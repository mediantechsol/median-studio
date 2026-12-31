import path from "node:path";
import { promises as fs } from "node:fs";
import { extractPalette, generateSheet, transcribeAudio, ModelError } from "@median/engine";
import { validateSheet, type SourceKind } from "@median/schema";
import { listPacks, loadPack } from "@median/engine";
import type { Ctx, Router } from "../http.js";
import { HttpError } from "../http.js";
import { config } from "../config.js";
import { getProject, readSheetOrNull, readTranscript, sourcePath, writeSheet, writeTranscript } from "../store.js";

const MIME: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
};

/** The key comes from the studio settings (browser) or the deployment environment. */
function modelConfig(ctx: Ctx): { apiKey: string; model: string } {
  const headerKey = ctx.req.headers["x-model-key"];
  const headerModel = ctx.req.headers["x-model-name"];
  const apiKey = (typeof headerKey === "string" && headerKey.trim()) || process.env.GEMINI_API_KEY || "";
  const model = (typeof headerModel === "string" && headerModel.trim()) || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  if (!apiKey) throw new HttpError(412, "لا يوجد مفتاح نموذج. أضِفه من الإعدادات ← النماذج.");
  return { apiKey, model };
}

export function registerAiRoutes(router: Router): void {
  router.get("/api/projects/:id/source/:kind", async ({ params, res }) => {
    const file = await sourcePath(params.id ?? "", (params.kind ?? "voiceover") as SourceKind);
    if (!file) throw new HttpError(404, "لا يوجد ملف مرفوع من هذا النوع");
    const bytes = await fs.readFile(file);
    res.writeHead(200, {
      "content-type": MIME[path.extname(file)] ?? "application/octet-stream",
      "content-length": bytes.length,
      "cache-control": "no-store",
    });
    res.end(bytes);
  });

  router.get("/api/projects/:id/transcript", async ({ params, send }) => {
    send(200, { transcript: await readTranscript(params.id ?? "") });
  });

  router.post("/api/projects/:id/transcribe", async (ctx) => {
    const { params, send } = ctx;
    const id = params.id ?? "";
    const file = await sourcePath(id, "voiceover");
    if (!file) throw new HttpError(409, "ارفع التعليق الصوتي أولاً");
    const model = modelConfig(ctx);
    const audio = await fs.readFile(file);
    try {
      const result = await transcribeAudio(model, audio, MIME[path.extname(file)] ?? "audio/mpeg");
      const stored = await writeTranscript(id, {
        transcript: result.transcript,
        words: result.words,
        model: model.model,
        createdAt: new Date().toISOString(),
      });
      send(200, stored);
    } catch (error) {
      if (error instanceof ModelError) throw new HttpError(error.status === 400 ? 400 : 502, error.message);
      throw error as Error;
    }
  });

  router.post("/api/projects/:id/sheet/generate", async (ctx) => {
    const { params, send } = ctx;
    const id = params.id ?? "";
    const model = modelConfig(ctx);
    const transcript = await readTranscript(id);
    if (!transcript) throw new HttpError(409, "فرّغ الصوت أولاً — الورقة تُبنى من كلماته");

    const project = await getProject(id);
    const pack = await loadPack(path.join(config.packsDir, project.packId));
    const constantsFile = path.join(pack.dir, pack.style.constantsPath);
    const constantsSource = await fs.readFile(constantsFile, "utf8").catch(() => "");
    const palette = extractPalette(constantsSource);

    const durationSec = transcript.words.at(-1)?.endSec ?? 0;
    try {
      const sheet = await generateSheet(model, {
        words: transcript.words,
        transcript: transcript.transcript,
        durationSec,
        pack,
        palette: palette.length > 0 ? palette : ["#3CA9FF", "#0078D6", "#005BA3"],
        sfxFiles: pack.assets.sfx.map((file) => path.basename(file)),
      });
      const saved = await writeSheet(id, sheet);
      send(200, { sheet: saved, issues: validateSheet(saved) });
    } catch (error) {
      if (error instanceof ModelError) throw new HttpError(502, error.message);
      throw error as Error;
    }
  });

  router.get("/api/models", async ({ send }) => {
    send(200, {
      providers: [
        {
          id: "gemini",
          name: "Google Gemini",
          models: ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash"],
          tasks: ["transcribe", "sheet"],
          keyEnv: "GEMINI_API_KEY",
          keyConfigured: Boolean(process.env.GEMINI_API_KEY),
          keyUrl: "https://aistudio.google.com/apikey",
        },
      ],
    });
  });

  router.get("/api/projects/:id/sheet/current", async ({ params, send }) => {
    send(200, { sheet: await readSheetOrNull(params.id ?? "") });
  });

  void listPacks;
}
