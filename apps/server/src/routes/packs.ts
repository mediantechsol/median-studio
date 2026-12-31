import path from "node:path";
import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import { extractZip, findPackRoot, importPack, listPacks, loadPack, PackError, resolveInside, zipDirectory } from "@median/engine";
import type { Router } from "../http.js";
import { HttpError } from "../http.js";
import { config } from "../config.js";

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

  router.post("/api/packs/import", async ({ body, send }) => {
    const input = await body<{ sourcePath?: string }>();
    if (!input.sourcePath) throw new HttpError(400, "sourcePath is required");
    try {
      const pack = await importPack(input.sourcePath, config.packsDir);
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
