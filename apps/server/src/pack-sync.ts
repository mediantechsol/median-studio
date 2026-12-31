/**
 * Keeps installed packs in the database as well as on disk.
 *
 * The hosted deployment's filesystem belongs to one instance, so a pack that
 * was created or uploaded on one instance is invisible on the next. Every pack
 * is mirrored into `pack_files`, and an instance that is missing one rebuilds
 * it from the database before it serves a request.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { dbEnabled, dbListPackFiles, dbListPackIds, dbPutPackFile } from "./db.js";
import { mimeFor } from "./store.js";

const SKIP_DIRS = new Set([".git", "node_modules"]);

async function walk(root: string, relative = ""): Promise<string[]> {
  const dir = path.join(root, relative);
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const files: string[] = [];
  for (const entry of entries) {
    const next = relative ? path.join(relative, entry.name) : entry.name;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      files.push(...(await walk(root, next)));
    } else if (entry.isFile()) {
      files.push(next);
    }
  }
  return files;
}

/** Copies a pack folder into the database, one row per file. */
export async function mirrorPack(packId: string): Promise<void> {
  if (!dbEnabled()) return;
  const dir = path.join(config.packsDir, packId);
  const files = await walk(dir);
  for (const relative of files) {
    const bytes = await fs.readFile(path.join(dir, relative)).catch(() => null);
    if (!bytes) continue;
    await dbPutPackFile({
      pack_id: packId,
      path: relative.split(path.sep).join("/"),
      mime: mimeFor(relative),
      data: bytes.toString("base64"),
      bytes: bytes.length,
    });
  }
}

/** Writes one pack from the database back onto this instance's disk. */
export async function restorePack(packId: string): Promise<boolean> {
  if (!dbEnabled()) return false;
  const rows = await dbListPackFiles(packId);
  if (rows.length === 0) return false;
  const dir = path.join(config.packsDir, packId);
  for (const row of rows) {
    const target = path.join(dir, row.path);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, Buffer.from(row.data, "base64"));
  }
  return true;
}

let hydration: Promise<void> | null = null;

/** Restores every pack the database knows about that this instance lacks. */
export function hydratePacks(): Promise<void> {
  if (!dbEnabled()) return Promise.resolve();
  if (!hydration) {
    hydration = (async () => {
      const ids = await dbListPackIds();
      for (const id of ids) {
        const manifest = path.join(config.packsDir, id, "pack.json");
        const present = await fs
          .stat(manifest)
          .then(() => true)
          .catch(() => false);
        if (!present) await restorePack(id);
      }
    })().catch((error: unknown) => {
      hydration = null;
      console.error("pack hydration failed:", error);
    });
  }
  return hydration;
}
