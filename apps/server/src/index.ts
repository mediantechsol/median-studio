import { createServer } from "node:http";
import { Router, createCtx, HttpError } from "./http.js";
import { serveStatic } from "./static.js";
import { config } from "./config.js";
import { ensureDataDirs } from "./store.js";
import { seedBundledPacks } from "./packs-boot.js";
import { hydratePacks } from "./pack-sync.js";
import { registerPackRoutes } from "./routes/packs.js";
import { registerProjectRoutes } from "./routes/projects.js";
import { registerSettingsRoutes } from "./routes/settings.js";
import { registerAiRoutes } from "./routes/ai.js";
import { registerWorkerRoutes } from "./routes/worker.js";
import { registerStyleRoutes } from "./routes/style.js";
import { registerLocalRenderRoutes } from "./routes/local-render.js";

const router = new Router();
router.get("/api/health", ({ send }) => send(200, { ok: true, service: "median-studio", version: "0.1.0" }));
registerPackRoutes(router);
registerProjectRoutes(router);
registerSettingsRoutes(router);
registerAiRoutes(router);
registerWorkerRoutes(router);
registerStyleRoutes(router);
registerLocalRenderRoutes(router);

await ensureDataDirs();
await seedBundledPacks();
await hydratePacks();

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname.startsWith("/api/")) {
    const matched = router.match(req.method ?? "GET", pathname);
    if (!matched) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: `no route for ${req.method} ${pathname}` }));
      return;
    }
    try {
      await matched.handler(createCtx(req, res, url, matched.params));
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      const message = error instanceof Error ? error.message : "unexpected error";
      if (status === 500) console.error(`${req.method} ${pathname} failed:`, error);
      if (!res.headersSent) {
        res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: message }));
      }
    }
    return;
  }

  if (!(await serveStatic(config.webDist, pathname, res))) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found — build the web app first (npm run build)");
  }
});

server.listen(config.port, () => {
  console.log(`median-studio api on http://localhost:${config.port}`);
  console.log(`packs: ${config.packsDir}`);
  console.log(`data:  ${config.dataDir}`);
});
