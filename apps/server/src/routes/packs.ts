import path from "node:path";
import { importPack, listPacks, loadPack, PackError } from "@median/engine";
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
