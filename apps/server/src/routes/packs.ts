import path from "node:path";
import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import { extractZip, findPackRoot, importPack, listPacks, loadPack, PackError, resolveInside, zipDirectory } from "@median/engine";
import type { Router } from "../http.js";
import { HttpError } from "../http.js";
import { config } from "../config.js";
import { listProjects } from "../store.js";
import { mirrorPack } from "../pack-sync.js";

export function registerPackRoutes(router: Router): void {
  router.get("/api/packs", async ({ send }) => {
    const packs = await listPacks(config.packsDir);
    send(200, {
      packs: packs.map(({ dir, ...rest }) => rest),
    });
  });

  router.get("/api/packs/:id", async ({ params, send }) => {
    const pack = await loadPack(path.join(config.packsDir, params.id ?? ""));
    const { dir, ...rest } = pack;
    send(200, rest);
  });

  /**
   * Remove a pack. Refused while a project still renders with it, so a delete
   * can never leave a project pointing at a stage that is gone.
   */
  router.delete("/api/packs/:id", async ({ params, send }) => {
    const id = params.id ?? "";
    if (!id) throw new HttpError(400, "معرّف الحزمة مطلوب");
    const projects = await listProjects();
    const used = projects.filter((project) => project.packId === id);
    if (used.length > 0) {
      throw new HttpError(409, `الحزمة مستخدمة في ${used.length} مشروع — غيّر حزمتها أولاً`);
    }
    await fs.rm(path.join(config.packsDir, id), { recursive: true, force: true });
    send(200, { deleted: true });
  });

  /** A pack file the browser needs (font, constants, sfx) for rendering. */
  router.get("/api/packs/:id/file", async ({ params, query, res }) => {
    const relative = query.get("path") ?? "";
    const packDir = path.join(config.packsDir, params.id ?? "");
    const file = resolveInside(packDir, relative);
    const bytes = await fs.readFile(file).catch(() => null);
    if (!bytes) throw new HttpError(404, "ملف الحزمة غير موجود");
    const type = relative.endsWith(".otf")
      ? "font/otf"
      : relative.endsWith(".ttf")
        ? "font/ttf"
        : relative.endsWith(".woff2")
          ? "font/woff2"
          : relative.endsWith(".woff")
            ? "font/woff"
        : relative.endsWith(".mp3")
          ? "audio/mpeg"
          : relative.endsWith(".js")
            ? "text/javascript; charset=utf-8"
            : relative.endsWith(".md")
              ? "text/markdown; charset=utf-8"
              : "application/octet-stream";
    res.writeHead(200, { "content-type": type, "content-length": bytes.length, "cache-control": "public, max-age=600" });
    res.end(bytes);
  });

  /** Downloads a pack as one archive, the same format the importer accepts. */
  router.get("/api/packs/:id/archive", async ({ params, res }) => {
    const packDir = path.join(config.packsDir, params.id ?? "");
    if (!(await fs.stat(packDir).catch(() => null))) throw new HttpError(404, "الحزمة غير موجودة");
    const bytes = await zipDirectory(packDir);
    res.writeHead(200, {
      "content-type": "application/zip",
      "content-length": bytes.length,
      "content-disposition": `attachment; filename="${params.id}.zip"`,
    });
    res.end(Buffer.from(bytes));
  });

  /** Installs a pack uploaded from the browser as a .zip. */
  router.post("/api/packs/upload", async ({ query, raw, send }) => {
    const bytes = await raw();
    if (bytes.length === 0) throw new HttpError(400, "الملف فاضي");
    if (bytes.length > 40 * 1024 * 1024) throw new HttpError(413, "الحزمة أكبر من 40 ميجا");
    const staging = path.join(config.dataDir, "tmp", `pack-${randomUUID()}`);
    try {
      await extractZip(new Uint8Array(bytes), staging);
      const root = await findPackRoot(staging);
      const pack = await importPack(root, config.packsDir);
      await mirrorPack(pack.id);
      const { dir, ...rest } = pack;
      send(201, rest);
    } catch (error) {
      if (error instanceof PackError) {
        send(422, { error: error.message, issues: error.issues });
        return;
      }
      throw error as Error;
    } finally {
      await fs.rm(staging, { recursive: true, force: true });
    }
  });

  /**
   * Creates a style pack from values entered in the studio.
   *
   * A created pack is a real pack: manifest, constants module, measured spec,
   * the uploaded fonts and the uploaded sound effects. It renders through the
   * studio's canvas renderer, which its manifest declares, and it exports and
   * re-imports like any other pack.
   */
  router.post("/api/packs/create", async ({ body, send }) => {
    const input = await body<{
      name?: string;
      canvas?: { width?: number; height?: number; fps?: number };
      colors?: { accent?: string; paper?: string; ink?: string };
      heroPx?: number;
      entrySec?: number;
      fonts?: Array<{ filename?: string; data?: string }>;
      sfx?: Array<{ filename?: string; data?: string }>;
    }>();

    const name = (input.name ?? "").trim();
    if (!name) throw new HttpError(400, "اسم الستايل مطلوب");
    const canvas = {
      width: Math.round(input.canvas?.width ?? 1080),
      height: Math.round(input.canvas?.height ?? 1920),
      fps: Math.round(input.canvas?.fps ?? 30),
    };
    if (canvas.width <= 0 || canvas.height <= 0 || canvas.fps <= 0) throw new HttpError(400, "مقاس غير صالح");
    const hex = (value: string | undefined, fallback: string): string =>
      /^#[0-9a-fA-F]{6}$/.test(value ?? "") ? (value as string).toLowerCase() : fallback;
    const colors = {
      accent: hex(input.colors?.accent, "#3CA9FF"),
      paper: hex(input.colors?.paper, "#FFFFFF"),
      ink: hex(input.colors?.ink, "#0B0F14"),
    };
    const heroPx = Math.min(canvas.width * 0.2, Math.max(canvas.width * 0.04, Math.round(input.heroPx ?? canvas.width * 0.088)));
    const entrySec = Math.min(2, Math.max(0.05, Number(input.entrySec ?? 0.3)));

    const id = `studio-${randomUUID().slice(0, 8)}`;
    const dir = path.join(config.packsDir, id);
    const specPath = `styles/${id}.md`;
    const constantsPath = `styles/${id}.constants.js`;
    const safeName = (value: string | undefined): string =>
      path.basename(value ?? "").replace(/[^\w.\-]+/g, "-").replace(/^-+/, "") || "asset.bin";

    const fonts: string[] = [];
    const sfx: string[] = [];
    await fs.mkdir(path.join(dir, "styles"), { recursive: true });
    await fs.mkdir(path.join(dir, "fonts"), { recursive: true });
    await fs.mkdir(path.join(dir, "assets", "sfx"), { recursive: true });

    for (const font of input.fonts ?? []) {
      if (!font.data) continue;
      const filename = safeName(font.filename);
      if (!/\.(otf|ttf|woff2?)$/i.test(filename)) continue;
      await fs.writeFile(path.join(dir, "fonts", filename), Buffer.from(font.data, "base64"));
      fonts.push(`fonts/${filename}`);
    }
    for (const effect of input.sfx ?? []) {
      if (!effect.data) continue;
      const filename = safeName(effect.filename);
      if (!/\.(mp3|wav|m4a|ogg)$/i.test(filename)) continue;
      await fs.writeFile(path.join(dir, "assets", "sfx", filename), Buffer.from(effect.data, "base64"));
      sfx.push(`assets/sfx/${filename}`);
    }

    const constants = `// Generated by Median Studio — the values this pack renders with.
window.STYLE = {
  styleName: ${JSON.stringify(name)},
  palette: {
    accent: ${JSON.stringify(colors.accent)},
    paper: ${JSON.stringify(colors.paper)},
    ink: ${JSON.stringify(colors.ink)},
  },
  heroPx: ${heroPx},
  entrySecMin: ${entrySec},
};
`;
    await fs.writeFile(path.join(dir, constantsPath), constants);

    const spec = `# ستايل ${name}

## ١. الهوية
ستايل أُنشئ داخل ميديان ستوديو من قيم مختارة، لا مقاساً من مرجع بصري.

## ٢. اللوحة
- خلفية: ${colors.paper}
- حبر: ${colors.ink}
- لون مميز: ${colors.accent}

## ٣. المقاس
${canvas.width}×${canvas.height} بمعدل ${canvas.fps} إطاراً في الثانية.

## ٤. الطباعة
مقاس العنوان ${heroPx} بكسل (${(heroPx / canvas.width).toFixed(3)} من العرض).
${fonts.length > 0 ? `الخطوط: ${fonts.join(", ")}` : "بلا خط مرفوع — يستخدم الاستوديو خط الهوية."}

## ٥. الحركة
مدة الدخول الدنيا ${entrySec} ثانية.

## ٦. الصوت
${sfx.length > 0 ? `المؤثرات: ${sfx.join(", ")}` : "بلا مؤثرات مرفوعة."}

## ٧. ما لا يفعله
لا يطابق فيلماً مرجعياً؛ قيمه مختارة لا مقاسة.
`;
    await fs.writeFile(path.join(dir, specPath), spec);

    const manifest = {
      formatVersion: 1 as const,
      id,
      name,
      version: "1.0.0",
      createdAt: new Date().toISOString(),
      style: { name: id, specPath, constantsPath },
      canvas,
      engine: { stagePath: "", renderPath: "", audioPath: "" },
      mounts: [],
      fonts,
      assets: { sfx, brand: [], audio: [] },
      examples: [],
      capabilities: { canvasRenderer: true },
      notes: "أُنشئ من واجهة ميديان ستوديو.",
    };
    await fs.writeFile(path.join(dir, "pack.json"), `${JSON.stringify(manifest, null, 2)}\n`);

    await mirrorPack(id);
    const pack = await loadPack(dir);
    const { dir: _dir, ...rest } = pack;
    send(201, rest);
  });

  router.post("/api/packs/import", async ({ body, send }) => {
    const input = await body<{ sourcePath?: string }>();
    if (!input.sourcePath) throw new HttpError(400, "sourcePath is required");
    try {
      const pack = await importPack(input.sourcePath, config.packsDir);
      await mirrorPack(pack.id);
      const { dir, ...rest } = pack;
      send(201, rest);
    } catch (error) {
      if (error instanceof PackError) {
        send(422, { error: error.message, issues: error.issues });
        return;
      }
      throw error;
    }
  });
}
