/**
 * Serverless entry point (Vercel Node runtime).
 *
 * The same router as the local server, without `listen`. Two hosting facts
 * shape this file: Vercel hands the body over already parsed, and the only
 * writable directory is /tmp.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import { Router, createCtx, HttpError } from "./http.js";
import { registerPackRoutes } from "./routes/packs.js";
import { registerProjectRoutes } from "./routes/projects.js";
import { registerSettingsRoutes } from "./routes/settings.js";
import { registerAiRoutes } from "./routes/ai.js";
import { registerWorkerRoutes } from "./routes/worker.js";
import { registerStyleRoutes } from "./routes/style.js";
import { config } from "./config.js";
import { ensureDemoProject } from "./demo.js";
import { hydratePacks } from "./pack-sync.js";
import { seedBundledPacks } from "./packs-boot.js";

// Read-only packs ship with the function; project data has to live in /tmp.
process.env.DATA_DIR ??= "/tmp/median-studio/data";
process.env.PACKS_DIR ??= `${process.cwd()}/packs`;

const router = new Router();
router.get("/api/health", ({ send }) => send(200, { ok: true, service: "median-studio", version: "0.1.0" }));
registerPackRoutes(router);
registerProjectRoutes(router);
registerSettingsRoutes(router);
registerAiRoutes(router);
registerWorkerRoutes(router);
registerStyleRoutes(router);

interface VercelRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[]>;
}

function preReadBody(req: VercelRequest): Buffer | undefined {
  const body = req.body;
  if (body === undefined || body === null) return undefined;
  if (Buffer.isBuffer(body)) return body;
  if (typeof body === "string") return Buffer.from(body);
  return Buffer.from(JSON.stringify(body));
}

export default async function handler(req: VercelRequest, res: ServerResponse): Promise<void> {
  const headerHost = req.headers.host ?? "localhost";
  const incoming = new URL(req.url ?? "/", `http://${headerHost}`);
  // The rewrite carries the original API path in __path so routing stays explicit.
  const rewritten = incoming.searchParams.get("__path");
  const pathname = rewritten ? `/api/${rewritten}` : incoming.pathname;
  const query = new URLSearchParams(incoming.searchParams);
  query.delete("__path");

  const url = new URL(`${pathname}${query.toString() ? `?${query}` : ""}`, `http://${headerHost}`);

  // Packs first: the demo project is built from one. Bundled packs are copied
  // once, then any pack the database knows and this instance lacks is restored.
  await seedBundledPacks();
  await hydratePacks();
  await ensureDemoProject();

  const matched = router.match(req.method ?? "GET", pathname);
  if (!matched) {
    res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: `no route for ${req.method} ${pathname}` }));
    return;
  }

  try {
    await matched.handler(createCtx(req, res, url, matched.params, preReadBody(req)));
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    const message = error instanceof Error ? error.message : "unexpected error";
    if (status === 500) console.error(`${req.method} ${pathname} failed:`, error);
    if (!res.headersSent) {
      res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: message }));
    }
  }
}

/** Exposed for the local smoke test and for anything that wants the router. */
export { router, config };
