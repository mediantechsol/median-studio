/**
 * The external render worker.
 *
 * A Vercel function has no Chrome and no ffmpeg, so the full film is rendered
 * where they exist: the AI writes the scene code here, the studio records the
 * job, and a GitHub Actions run draws the pack's real stage frame by frame and
 * publishes the MP4 to the `renders` branch.
 */
import { randomUUID } from "node:crypto";
import type { Router } from "../http.js";
import { HttpError } from "../http.js";
import { readSheet, getProject, readSource } from "../store.js";
import { dbEnabled, dbListRenders, dbPutRender, type RenderRow } from "../db.js";
import { writeSceneBlock, validateSceneBlock, validateSceneCode, planScenes, type ScenePlan, type ScenePlanItem } from "@median/engine";
import { loadPack } from "@median/engine";
import { config } from "../config.js";
import path from "node:path";
import { promises as fs } from "node:fs";

const REPO = process.env.GITHUB_REPO ?? "mediantechsol/median-studio";
const WORKFLOW_BRANCH = process.env.RENDERS_BRANCH ?? "renders";

function githubToken(): string {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) throw new HttpError(412, "GITHUB_TOKEN غير مضبوط على الخادم");
  return token;
}

function modelConfig(ctx: { req: { headers: Record<string, string | string[] | undefined> } }): { apiKey: string; model: string } {
  const headerKey = ctx.req.headers["x-model-key"];
  const apiKey = (typeof headerKey === "string" && headerKey.trim()) || process.env.GEMINI_API_KEY || "";
  if (!apiKey) throw new HttpError(412, "لا يوجد مفتاح نموذج. أضِفه من الإعدادات ← النماذج.");
  const headerModel = ctx.req.headers["x-model-name"];
  const model = (typeof headerModel === "string" && headerModel.trim()) || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  return { apiKey, model };
}

/** The MP4 the worker published, when it is already on the renders branch. */
async function publishedUrl(renderId: string): Promise<string | null> {
  const response = await fetch(`https://api.github.com/repos/${REPO}/contents/renders/${renderId}.mp4?ref=${WORKFLOW_BRANCH}`, {
    headers: { authorization: `Bearer ${githubToken()}`, accept: "application/vnd.github+json" },
  });
  if (response.status === 404) return null;
  if (!response.ok) return null;
  const payload = (await response.json()) as { download_url?: string; size?: number };
  return payload.download_url ?? null;
}

/** The sheet, the pack's measured values and the canvas a scene is written against. */
async function sceneInput(project: { id: string; packId: string; canvas: { width: number; height: number; fps: number } }, sheet: Awaited<ReturnType<typeof readSheet>>) {
  const pack = await loadPack(path.join(config.packsDir, project.packId));
  const read = async (relative: string): Promise<string> => {
    const bytes = await fs.readFile(path.join(config.packsDir, project.packId, relative)).catch(() => null);
    return bytes ? bytes.toString("utf8") : "";
  };
  return {
    sheet,
    specSource: await read(pack.style.specPath),
    constantsSource: await read(pack.style.constantsPath),
    motionLibSource: pack.engine.motionLibPath ? await read(pack.engine.motionLibPath) : undefined,
    canvas: project.canvas,
  };
}

export function registerWorkerRoutes(router: Router): void {
  /** Starts a full render: AI scene code, then the worker job. */
  router.post("/api/projects/:id/render", async (ctx) => {
    const { params, send } = ctx;
    const id = params.id ?? "";
    if (!dbEnabled()) throw new HttpError(503, "قاعدة البيانات غير مضبوطة، فلا يمكن تسجيل مهمة رندر");
    const project = await getProject(id);
    const sheet = await readSheet(id);
    const source = await readSource(id, "voiceover");
    if (!source) throw new HttpError(409, "ارفع التعليق الصوتي أولاً");

    const endSec = sheet.scenes.reduce((last, scene) => Math.max(last, scene.endSec), 0);
    void modelConfig; // the worker holds the key; this route only queues the job

    const renderId = randomUUID();
    const audioUrl = `${process.env.PUBLIC_ORIGIN ?? "https://median-studio-sepia.vercel.app"}/api/projects/${id}/source/voiceover`;
    const row: RenderRow = {
      render_id: renderId,
      project_id: id,
      status: "queued",
      scenes_code: null,
      path: null,
      duration_sec: endSec,
      bytes: null,
      log: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    await dbPutRender(row);

    const dispatch = await fetch(`https://api.github.com/repos/${REPO}/dispatches`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${githubToken()}`,
        accept: "application/vnd.github+json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        event_type: "render-reel",
        client_payload: {
          renderId,
          projectId: id,
          packId: project.packId,
          studioOrigin: process.env.PUBLIC_ORIGIN ?? "https://median-studio-sepia.vercel.app",
          audioUrl,
          durationSec: endSec,
          width: project.canvas.width,
          height: project.canvas.height,
          fps: project.canvas.fps,
        },
      }),
    });
    if (!dispatch.ok) {
      const detail = await dispatch.text();
      await dbPutRender({ ...row, status: "failed", log: `dispatch ${dispatch.status}: ${detail.slice(0, 400)}` });
      throw new HttpError(502, `تعذّر إطلاق العامل: ${dispatch.status}`);
    }

    send(201, { renderId, status: "queued", durationSec: endSec });
  });

  /** The film's shot list: archetype and asset inventory per scene. */
  router.post("/api/projects/:id/plan", async (ctx) => {
    const { params, body, send } = ctx;
    const id = params.id ?? "";
    const project = await getProject(id);
    const sheet = await readSheet(id);
    // A proof renders the first few scenes only, through the same engine.
    const request = await body<{ limit?: number }>().catch(() => ({ limit: 0 }));
    const limit = Math.floor(Number(request?.limit ?? 0));
    const limited =
      Number.isFinite(limit) && limit > 0 && limit < sheet.scenes.length
        ? { ...sheet, scenes: sheet.scenes.slice(0, limit) }
        : sheet;
    const input = await sceneInput(project, limited);
    const plan = await planScenes(modelConfig(ctx), input);
    send(200, plan);
  });

  /**
   * One chunk of scene code. The CI worker asks for chunks so a full film can be
   * generated without any single request running past the function's limit.
   */
  router.post("/api/projects/:id/scene", async (ctx) => {
    const { params, body, send } = ctx;
    const id = params.id ?? "";
    const request = await body<{ index?: number; plan?: ScenePlanItem; neighbours?: string }>();
    const index = Number(request.index ?? 0);
    if (!Number.isFinite(index) || index <= 0) throw new HttpError(400, "index مطلوب");
    if (!request.plan) throw new HttpError(400, "plan مطلوب");
    const project = await getProject(id);
    const sheet = await readSheet(id);
    const input = await sceneInput(project, sheet);
    const code = await writeSceneBlock(modelConfig(ctx), input, index, request.plan, request.neighbours ?? "");
    // A block is judged as a block: the seek contract belongs to the file the
    // worker assembles, and a block that defines its own is the static-film bug.
    const check = validateSceneBlock(code, index);
    if (!check.ok) throw new HttpError(422, check.issues.join("؛ "));
    send(200, { index, code });
  });

  /** Job states for a project, refreshing the ones the worker has published. */
  router.get("/api/projects/:id/renders", async ({ params, send }) => {
    const id = params.id ?? "";
    if (!dbEnabled()) {
      send(200, { renders: [] });
      return;
    }
    const rows = await dbListRenders(id);
    const refreshed: RenderRow[] = [];
    for (const row of rows) {
      if (row.status === "queued" || row.status === "rendering") {
        const url = await publishedUrl(row.render_id).catch(() => null);
        if (url) {
          const next: RenderRow = { ...row, status: "ready", path: url };
          await dbPutRender(next);
          refreshed.push(next);
          continue;
        }
      }
      refreshed.push(row);
    }
    send(200, { renders: refreshed.map(({ scenes_code: _code, ...rest }) => rest) });
  });
}
