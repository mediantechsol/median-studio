import { promises as fs } from "node:fs";
import path from "node:path";

/** Joins a base directory with a relative path and refuses to escape it. */
export function resolveInside(base: string, relative: string): string {
  const target = path.resolve(base, relative);
  const root = path.resolve(base);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error(`path escapes its base: ${relative}`);
  }
  return target;
}

export async function exists(absolutePath: string): Promise<boolean> {
  try {
    await fs.access(absolutePath);
    return true;
  } catch {
    return false;
  }
}

export async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await fs.readFile(file, "utf8")) as T;
}

export async function writeJson(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

/** Recursive size and file count, used by the style library cards. */
export async function measureTree(dir: string): Promise<{ sizeBytes: number; fileCount: number }> {
  let sizeBytes = 0;
  let fileCount = 0;
  const walk = async (current: string): Promise<void> => {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const next = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(next);
      else if (entry.isFile()) {
        const stat = await fs.stat(next);
        sizeBytes += stat.size;
        fileCount += 1;
      }
    }
  };
  await walk(dir);
  return { sizeBytes, fileCount };
}
