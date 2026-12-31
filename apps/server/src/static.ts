import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import type { ServerResponse } from "node:http";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

/** Serves the built web app, falling back to index.html for client routes. */
export async function serveStatic(root: string, pathname: string, res: ServerResponse): Promise<boolean> {
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\//, "");
  const candidate = path.resolve(root, relative);
  if (!candidate.startsWith(path.resolve(root))) return false;

  const tryFiles = [candidate, path.join(root, "index.html")];
  for (const file of tryFiles) {
    try {
      const stat = await fs.stat(file);
      if (!stat.isFile()) continue;
      res.writeHead(200, {
        "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
        "content-length": stat.size,
        "cache-control": file.endsWith("index.html") ? "no-store" : "public, max-age=3600",
      });
      createReadStream(file).pipe(res);
      return true;
    } catch {
      continue;
    }
  }
  return false;
}
