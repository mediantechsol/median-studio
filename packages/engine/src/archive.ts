/** Pack archives: a pack leaves and enters the studio as one zip file. */
import { promises as fs } from "node:fs";
import path from "node:path";
import { unzipSync, zipSync } from "fflate";
import { exists } from "./fs.js";

/** Writes an unpacked archive to `target`, refusing paths that escape it. */
export async function extractZip(bytes: Uint8Array, target: string): Promise<void> {
  const entries = unzipSync(bytes);
  await fs.mkdir(target, { recursive: true });
  for (const [name, data] of Object.entries(entries)) {
    const destination = path.resolve(target, name);
    if (!destination.startsWith(path.resolve(target) + path.sep)) continue;
    if (name.endsWith("/")) {
      await fs.mkdir(destination, { recursive: true });
      continue;
    }
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, data);
  }
}

/**
 * Archives usually wrap the pack in one folder. Returns the directory that
 * actually holds `pack.json` (or the layout the importer detects).
 */
export async function findPackRoot(dir: string): Promise<string> {
  if (await exists(path.join(dir, "pack.json"))) return dir;
  if (await exists(path.join(dir, "styles"))) return dir;
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const directories = entries.filter((entry) => entry.isDirectory());
  if (directories.length === 1) {
    const nested = path.join(dir, directories[0]?.name ?? "");
    if (await exists(path.join(nested, "pack.json"))) return nested;
    if (await exists(path.join(nested, "styles"))) return nested;
  }
  return dir;
}

/** Zips a pack folder, keeping its relative layout. */
export async function zipDirectory(dir: string): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const walk = async (current: string, prefix: string): Promise<void> => {
    for (const entry of await fs.readdir(current, { withFileTypes: true })) {
      const next = path.join(current, entry.name);
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(next, relative);
      else if (entry.isFile()) files[relative] = new Uint8Array(await fs.readFile(next));
    }
  };
  await walk(dir, "");
  return zipSync(files, { level: 6 });
}
