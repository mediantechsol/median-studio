import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Finds the repository root by walking up from this module until it meets the
 * root package.json. Working from the module's own location keeps the same
 * answer for the dev server, the bundled function and a published build.
 */
function findRepoRoot(start: string): string {
  let current = start;
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path.join(current, "package.json");
    if (existsSync(candidate)) {
      try {
        const parsed = JSON.parse(readFileSync(candidate, "utf8")) as { name?: string };
        if (parsed.name === "median-studio") return current;
      } catch {
        // keep walking
      }
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return process.cwd();
}

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = findRepoRoot(here);

/** Vercel's filesystem is read-only except /tmp, and it marks itself with VERCEL=1. */
const SERVERLESS = process.env.VERCEL === "1";

/** Everything the studio reads or writes is resolved from here. */
export const config = {
  port: Number(process.env.PORT ?? 8787),
  /**
   * On a hosted deployment the repo is read-only, so installed packs live next
   * to the project data; the bundled packs are copied there on first boot.
   */
  packsDir:
    process.env.PACKS_DIR ?? (SERVERLESS ? path.join(process.env.DATA_DIR ?? "/tmp/median-studio/data", "packs") : path.join(REPO_ROOT, "packs")),
  bundledPacksDir: path.join(REPO_ROOT, "packs"),
  dataDir: process.env.DATA_DIR ?? (SERVERLESS ? "/tmp/median-studio/data" : path.join(REPO_ROOT, "data")),
  webDist: path.join(REPO_ROOT, "apps/web/dist"),
  proofDefaultSeconds: 15,
  maxUploadBytes: 4 * 1024 * 1024,
} as const;

export const projectsDir = (): string => path.join(config.dataDir, "projects");
export const settingsFile = (): string => path.join(config.dataDir, "settings.json");
