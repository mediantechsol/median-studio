/**
 * Rendering on the machine that runs the studio.
 *
 * The cloud path dispatches a GitHub Actions job. On a phone (Termux) there is
 * no CI, no repository checkout to publish to, and no 60-second function limit:
 * the same worker script runs right here, draws with the local Chrome, encodes
 * with the local ffmpeg, and drops the MP4 into the studio's data folder.
 *
 * Renders stay on this device. Projects and sheets stay in Neon when it is
 * configured, so the same work appears on the phone and in the cloud.
 */
import path from "node:path";
import { promises as fs } from "node:fs";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Router } from "../http.js";
import { HttpError } from "../http.js";
import { config } from "../config.js";
import { getProject, readSheet, readSource } from "../store.js";

export type RenderPhase = "scenes" | "stage" | "capture" | "encode" | "done";

export interface LocalRender {
  renderId: string;
  projectId: string;
  status: "running" | "ready" | "failed";
  /** proof = the first few scenes through the same engine; full = the film. */
  mode?: "proof" | "full";
  file: string | null;
  bytes: number | null;
  durationSec: number;
  log: string;
  /** Where the worker is right now, and how far into that phase. */
  phase?: RenderPhase;
  done?: number;
  total?: number;
  startedAt: string;
  finishedAt: string | null;
  /** The worker process. A row is only "running" while this pid exists. */
  pid?: number;
}

const rendersDir = (): string => path.join(config.dataDir, "renders");
const indexFile = (): string => path.join(rendersDir(), "index.json");

async function readIndex(): Promise<LocalRender[]> {
  const raw = await fs.readFile(indexFile(), "utf8").catch(() => "[]");
  try {
    const parsed = JSON.parse(raw) as LocalRender[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeIndex(rows: LocalRender[]): Promise<void> {
  await fs.mkdir(rendersDir(), { recursive: true });
  await fs.writeFile(indexFile(), `${JSON.stringify(rows, null, 2)}\n`);
}

async function patchRender(renderId: string, patch: Partial<LocalRender>): Promise<void> {
  const rows = await readIndex();
  const next = rows.map((row) => (row.renderId === renderId ? { ...row, ...patch } : row));
  await writeIndex(next);
}

/** A worker that is gone cannot be rendering, whatever the row still says. */
function processAlive(pid?: number): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const ORPHAN_NOTE = "توقف الرندر: العملية لم تعد تعمل (أُعيد تشغيل الخادم أو أُغلق تيرمكس).";

/**
 * Workers are children of this server: when it stops, they stop with it, and
 * a row left at "running" is a ghost that blocks the next render and lies to
 * the page. On boot nothing can be running, so every running row is orphaned.
 */
async function reapOrphans(): Promise<void> {
  const rows = await readIndex();
  let changed = false;
  const next = rows.map((row) => {
    if (row.status !== "running") return row;
    changed = true;
    return {
      ...row,
      status: "failed" as const,
      log: `${row.log}\n${ORPHAN_NOTE}`.trim(),
      finishedAt: new Date().toISOString(),
    };
  });
  if (changed) await writeIndex(next);
}

/** Rows whose worker died mid-run (killed by Android, crashed) stop lying. */
async function reapDeadWorkers(): Promise<void> {
  const rows = await readIndex();
  let changed = false;
  const next = rows.map((row) => {
    if (row.status !== "running") return row;
    if (row.pid) {
      if (processAlive(row.pid)) return row;
    } else {
      // Rows from before the pid was recorded: give a fresh one a moment to
      // pick its worker up, then treat it as gone.
      const age = Date.now() - Date.parse(row.startedAt ?? "");
      if (Number.isFinite(age) && age < 120_000) return row;
    }
    changed = true;
    return {
      ...row,
      status: "failed" as const,
      log: `${row.log}\n${ORPHAN_NOTE}`.trim(),
      finishedAt: new Date().toISOString(),
    };
  });
  if (changed) await writeIndex(next);
}

/** The browser the worker drives: whatever Chrome/Chromium this machine has. */
function chromePath(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/data/data/com.termux/files/usr/bin/chromium-browser",
  ].filter((value): value is string => Boolean(value));
  return candidates[0] as string;
}

export function registerLocalRenderRoutes(router: Router): void {
  // Boot is the one moment nothing can be running: clear rows a dead server left.
  void reapOrphans();
  /** Start a render here, on this device. */
  router.post("/api/projects/:id/render-local", async (ctx) => {
    const id = ctx.params.id ?? "";
    const project = await getProject(id);
    const sheet = await readSheet(id);
    const source = await readSource(id, "voiceover");
    if (!source) throw new HttpError(409, "ارفع التعليق الصوتي أولاً");

    // A proof is the same engine on the first few scenes: real generated code,
    // real Chrome, real ffmpeg — a short film he can judge, not a template.
    const request = await ctx.body<{ mode?: "proof" | "full"; scenes?: number }>().catch(() => ({}) as { mode?: "proof" | "full"; scenes?: number });
    const mode = request?.mode === "proof" ? "proof" : "full";
    const proofScenes = Math.min(Math.max(1, Math.floor(Number(request?.scenes ?? 3)) || 3), Math.max(1, sheet.scenes.length));
    const scenes = mode === "proof" ? sheet.scenes.slice(0, proofScenes) : sheet.scenes;
    const durationSec = scenes.at(-1)?.endSec ?? 0;
    if (durationSec <= 0) throw new HttpError(409, "ورقة الإخراج بلا مشاهد");

    // The worker asks the studio for the plan and for every scene, and those
    // routes need a model key. The browser holds it in its settings, so it
    // travels with this request and into the worker's environment — without
    // this the whole device path dies at the first model call.
    const headerKey = ctx.req.headers["x-model-key"];
    const headerModel = ctx.req.headers["x-model-name"];
    const modelKey = (typeof headerKey === "string" && headerKey.trim()) || process.env.GEMINI_API_KEY || "";
    const modelName = (typeof headerModel === "string" && headerModel.trim()) || process.env.GEMINI_MODEL || "";
    if (!modelKey) {
      throw new HttpError(412, "مفتاح النموذج مطلوب لمسار الجهاز: أضِفه من الإعدادات ← النماذج، أو ضعه في .env باسم GEMINI_API_KEY.");
    }

    const renderId = randomUUID();
    const row: LocalRender = {
      renderId,
      projectId: id,
      mode,
      status: "running",
      file: null,
      bytes: null,
      durationSec,
      log: "",
      startedAt: new Date().toISOString(),
      finishedAt: null,
    };
    await writeIndex([row, ...(await readIndex())]);

    const payload = {
      renderId,
      projectId: id,
      packId: project.packId,
      mode,
      sceneLimit: mode === "proof" ? proofScenes : 0,
      studioOrigin: `http://127.0.0.1:${config.port}`,
      audioUrl: `http://127.0.0.1:${config.port}/api/projects/${id}/source/voiceover`,
      durationSec,
      width: project.canvas.width,
      height: project.canvas.height,
      fps: project.canvas.fps,
    };

    const worker = path.join(process.cwd(), "scripts", "render-worker.mjs");
    const child = spawn(process.execPath, [worker], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PAYLOAD: JSON.stringify(payload),
        RENDER_OUT: rendersDir(),
        CHROME_PATH: chromePath(),
        MODEL_KEY: modelKey,
        MODEL_NAME: modelName,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let log = "";
    let pending = "";
    let lastWrite = 0;
    // One writer at a time: a progress line and the exit handler both rewrite
    // the same row, and read-modify-write races would drop the final status.
    let writing: Promise<void> = Promise.resolve();
    const save = (patch: Partial<LocalRender>): void => {
      writing = writing.then(() => patchRender(renderId, patch)).catch(() => undefined);
    };
    // Remember the process, so a worker that dies stops looking alive.
    save({ pid: child.pid });
    const onLine = (line: string): void => {
      if (!line.startsWith("PROGRESS ")) {
        log += `${line}\n`;
        if (log.length > 40_000) log = log.slice(-40_000);
        return;
      }
      try {
        const update = JSON.parse(line.slice("PROGRESS ".length)) as { phase?: RenderPhase; done?: number; total?: number };
        const now = Date.now();
        if (now - lastWrite < 1200) return;
        lastWrite = now;
        save({
          phase: update.phase,
          done: Number(update.done ?? 0),
          total: Number(update.total ?? 0),
        });
      } catch {
        // A malformed progress line is not worth failing a render over.
      }
    };
    const collect = (chunk: Buffer): void => {
      pending += chunk.toString();
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) onLine(line);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.on("exit", (code) => {
      void (async () => {
        const file = path.join(rendersDir(), `${renderId}.mp4`);
        const stat = await fs.stat(file).catch(() => null);
        if (pending) onLine(pending);
        await writing;
        await patchRender(renderId, {
          status: code === 0 && stat ? "ready" : "failed",
          phase: code === 0 && stat ? "done" : undefined,
          file: stat ? file : null,
          bytes: stat?.size ?? null,
          log: log.slice(-8000),
          finishedAt: new Date().toISOString(),
        });
      })();
    });

    ctx.send(202, { renderId, status: "running", durationSec });
  });

  /** The films this device has rendered for a project. */
  router.get("/api/projects/:id/renders-local", async ({ params, send }) => {
    await reapDeadWorkers();
    const rows = (await readIndex()).filter((row) => row.projectId === (params.id ?? ""));
    send(200, { renders: rows });
  });

  /** Stop a render that is still running, and say why in the row. */
  router.post("/api/projects/:id/renders-local/:renderId/cancel", async ({ params, send }) => {
    const rows = await readIndex();
    const row = rows.find((candidate) => candidate.renderId === (params.renderId ?? ""));
    if (!row) throw new HttpError(404, "الرندر غير موجود");
    if (row.status !== "running") {
      send(200, { canceled: false, status: row.status });
      return;
    }
    if (row.pid) {
      try {
        process.kill(row.pid, "SIGTERM");
      } catch {
        // Already gone; the row still needs to stop saying running.
      }
    }
    await patchRender(row.renderId, {
      status: "failed",
      log: `${row.log}\nأُلغي من الواجهة.`.trim(),
      finishedAt: new Date().toISOString(),
    });
    send(200, { canceled: true, status: "failed" });
  });

  /** The MP4 itself, streamed from the data folder. */
  router.get("/api/projects/:id/render-file/:renderId", async ({ params, res }) => {
    const rows = await readIndex();
    const row = rows.find((candidate) => candidate.renderId === (params.renderId ?? ""));
    if (!row || !row.file) throw new HttpError(404, "الرندر غير موجود");
    const bytes = await fs.readFile(row.file).catch(() => null);
    if (!bytes) throw new HttpError(404, "ملف الرندر غير موجود على هذا الجهاز");
    res.writeHead(200, { "content-type": "video/mp4", "content-length": String(bytes.length) });
    res.end(bytes);
  });
}
