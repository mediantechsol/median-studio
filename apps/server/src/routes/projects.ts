import path from "node:path";
import {
  buildRenderPlan,
  listPacks,
  loadPack,
  readJson,
} from "@median/engine";
import { validateSheet, type DirectorSheet, type SourceKind } from "@median/schema";
import type { Router } from "../http.js";
import { HttpError } from "../http.js";
import { config } from "../config.js";
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  projectDir,
  readSheetOrNull,
  saveSource,
  updateProject,
  writeSheet,
} from "../store.js";

const KINDS: SourceKind[] = ["voiceover", "reference", "music", "brand"];

export function registerProjectRoutes(router: Router): void {
  router.get("/api/projects", async ({ send }) => {
    send(200, { projects: await listProjects() });
  });

  router.post("/api/projects", async ({ body, send }) => {
    const input = await body<{ name?: string; packId?: string; canvas?: { width: number; height: number; fps: number } }>();
    const packs = await listPacks(config.packsDir);
    const pack = packs.find((candidate) => candidate.id === input.packId) ?? packs[0];
    if (!pack) throw new HttpError(409, "no style pack installed yet — import one first");
    const canvas =
      input.canvas && input.canvas.width > 0 && input.canvas.height > 0
        ? { width: Math.round(input.canvas.width), height: Math.round(input.canvas.height), fps: pack.canvas.fps }
        : pack.canvas;
    const project = await createProject({
      name: input.name ?? "",
      packId: pack.id,
      packVersion: pack.version,
      canvas,
    });
    send(201, project);
  });

  router.get("/api/projects/:id", async ({ params, send }) => {
    const id = params.id ?? "";
    const [project, sheet] = await Promise.all([getProject(id), readSheetOrNull(id)]);
    send(200, { project, sheet });
  });

  router.patch("/api/projects/:id", async ({ params, body, send }) => {
    const patch = await body<{ name?: string }>();
    send(200, await updateProject(params.id ?? "", patch));
  });

  router.delete("/api/projects/:id", async ({ params, send }) => {
    await deleteProject(params.id ?? "");
    send(200, { deleted: true });
  });

  router.post("/api/projects/:id/source", async ({ params, query, raw, send }) => {
    const kind = (query.get("kind") ?? "voiceover") as SourceKind;
    if (!KINDS.includes(kind)) throw new HttpError(400, `unknown source kind: ${kind}`);
    const filename = query.get("filename") ?? `${kind}.bin`;
    const bytes = await raw();
    if (bytes.length === 0) throw new HttpError(400, "empty upload");
    if (bytes.length > config.maxUploadBytes) throw new HttpError(413, "file is larger than the upload limit");
    send(200, await saveSource(params.id ?? "", kind, filename, bytes));
  });

  router.get("/api/projects/:id/sheet", async ({ params, send }) => {
    const sheet = await readSheetOrNull(params.id ?? "");
    send(200, { sheet });
  });

  router.put("/api/projects/:id/sheet", async ({ params, body, send }) => {
    const sheet = await body<DirectorSheet>();
    const issues = validateSheet(sheet);
    const saved = await writeSheet(params.id ?? "", sheet);
    send(200, { sheet: saved, issues });
  });

  router.get("/api/projects/:id/render-plan", async ({ params, query, send }) => {
    const id = params.id ?? "";
    const project = await getProject(id);
    const pack = await loadPack(path.join(config.packsDir, project.packId));
    const mode = (query.get("mode") ?? "proof") === "full" ? "full" : "proof";
    const sheet = await readSheetOrNull(id);
    const durationSec = sheet?.scenes.at(-1)?.endSec ?? config.proofDefaultSeconds;
    const plan = buildRenderPlan({
      pack,
      project,
      mode,
      runDir: path.join(projectDir(id), "work", "run"),
      projectDir: projectDir(id),
      durationSec,
      httpPort: 8791,
      proofRange: { fromSec: 0, toSec: Math.min(config.proofDefaultSeconds, durationSec) },
    });
    send(200, plan);
  });
}
