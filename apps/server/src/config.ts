import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, "../../..");

/** Everything the studio reads or writes is resolved from here. */
export const config = {
  port: Number(process.env.PORT ?? 8787),
  packsDir: process.env.PACKS_DIR ?? path.join(REPO_ROOT, "packs"),
  dataDir: process.env.DATA_DIR ?? path.join(REPO_ROOT, "data"),
  webDist: path.join(REPO_ROOT, "apps/web/dist"),
  proofDefaultSeconds: 15,
  maxUploadBytes: 200 * 1024 * 1024,
} as const;

export const projectsDir = (): string => path.join(config.dataDir, "projects");
export const settingsFile = (): string => path.join(config.dataDir, "settings.json");
