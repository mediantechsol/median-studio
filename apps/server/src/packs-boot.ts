import { promises as fs } from "node:fs";
import path from "node:path";
import { exists } from "@median/engine";
import { config } from "./config.js";

/**
 * Hosted deployments start with an empty writable packs folder. The packs that
 * ship with the build are copied in once, so the library is never empty and
 * installed packs survive next to the project data.
 */
export async function seedBundledPacks(): Promise<void> {
  if (config.packsDir === config.bundledPacksDir) return;
  if (!(await exists(config.bundledPacksDir))) return;
  await fs.mkdir(config.packsDir, { recursive: true });
  const entries = await fs.readdir(config.bundledPacksDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const target = path.join(config.packsDir, entry.name);
    if (await exists(target)) continue;
    await fs.cp(path.join(config.bundledPacksDir, entry.name), target, { recursive: true, dereference: true });
  }
}
