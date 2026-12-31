// apps/server/src/http.ts
var route = (method, pathname, handler2) => {
  const keys = [];
  const pattern = new RegExp(
    `^${pathname.replace(/:[a-zA-Z]+/g, (match) => {
      keys.push(match.slice(1));
      return "([^/]+)";
    })}$`
  );
  return { method, pattern, keys, handler: handler2 };
};
var Router = class {
  routes = [];
  get(pathname, handler2) {
    this.routes.push(route("GET", pathname, handler2));
    return this;
  }
  post(pathname, handler2) {
    this.routes.push(route("POST", pathname, handler2));
    return this;
  }
  put(pathname, handler2) {
    this.routes.push(route("PUT", pathname, handler2));
    return this;
  }
  patch(pathname, handler2) {
    this.routes.push(route("PATCH", pathname, handler2));
    return this;
  }
  delete(pathname, handler2) {
    this.routes.push(route("DELETE", pathname, handler2));
    return this;
  }
  match(method, pathname) {
    for (const candidate of this.routes) {
      if (candidate.method !== method) continue;
      const found = candidate.pattern.exec(pathname);
      if (!found) continue;
      const params = {};
      candidate.keys.forEach((key, index) => {
        params[key] = decodeURIComponent(found[index + 1] ?? "");
      });
      return { handler: candidate.handler, params };
    }
    return null;
  }
};
function createCtx(req, res, url, params, preBody) {
  const raw = async () => {
    if (preBody) return preBody;
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      const buffer = chunk;
      size += buffer.length;
      chunks.push(buffer);
    }
    if (size === 0) return Buffer.alloc(0);
    return Buffer.concat(chunks);
  };
  return {
    req,
    res,
    url,
    params,
    query: url.searchParams,
    body: async () => {
      const buffer = await raw();
      if (buffer.length === 0) return {};
      return JSON.parse(buffer.toString("utf8"));
    },
    raw,
    send: (status, payload) => {
      const text = JSON.stringify(payload);
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(text);
    },
    sendText: (status, text, type = "text/plain; charset=utf-8") => {
      res.writeHead(status, { "content-type": type });
      res.end(text);
    }
  };
}
var HttpError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.name = "HttpError";
  }
};

// apps/server/src/routes/packs.ts
import path6 from "node:path";

// packages/engine/src/fs.ts
import { promises as fs } from "node:fs";
import path from "node:path";
async function exists(absolutePath) {
  try {
    await fs.access(absolutePath);
    return true;
  } catch {
    return false;
  }
}
async function readJson(file) {
  return JSON.parse(await fs.readFile(file, "utf8"));
}
async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}
`, "utf8");
}
async function measureTree(dir) {
  let sizeBytes = 0;
  let fileCount = 0;
  const walk = async (current) => {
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

// packages/engine/src/pack-store.ts
import { existsSync, promises as fs2 } from "node:fs";
import path2 from "node:path";

// packages/schema/src/pack.ts
var PACK_FORMAT_VERSION = 1;

// packages/schema/src/validate.ts
var HEX = /^#[0-9a-fA-F]{6}$/;
function validateManifest(manifest, exists2) {
  const issues = [];
  const need = (code, message, path9) => {
    issues.push(path9 === void 0 ? { code, message } : { code, message, path: path9 });
  };
  if (manifest.formatVersion !== 1) need("pack.format", "unsupported pack format version");
  if (!manifest.id.trim()) need("pack.id", "pack id is empty");
  if (manifest.canvas.width <= 0 || manifest.canvas.height <= 0 || manifest.canvas.fps <= 0) {
    need("pack.canvas", "canvas width, height and fps must be positive");
  }
  const required = [
    ["style.specPath", manifest.style.specPath],
    ["style.constantsPath", manifest.style.constantsPath],
    ["engine.stagePath", manifest.engine.stagePath],
    ["engine.renderPath", manifest.engine.renderPath],
    ["engine.audioPath", manifest.engine.audioPath]
  ];
  if (manifest.engine.motionLibPath) required.push(["engine.motionLibPath", manifest.engine.motionLibPath]);
  for (const [field, path9] of required) {
    if (!path9) need("pack.missing-field", `${field} is required`, field);
    else if (!exists2(path9)) need("pack.missing-file", `${field} points at a missing file`, path9);
  }
  for (const font of manifest.fonts) {
    if (!exists2(font)) need("pack.missing-file", "font file is missing", font);
  }
  for (const mount of manifest.mounts) {
    if (!exists2(mount.source)) need("pack.missing-file", "mount source is missing", mount.source);
  }
  return issues;
}
function validateSheet(sheet) {
  const issues = [];
  const push = (code, message, sceneId) => {
    issues.push(sceneId === void 0 ? { code, message } : { code, message, path: sceneId });
  };
  if (sheet.scenes.length === 0) push("sheet.empty", "the sheet has no scenes");
  const sorted = [...sheet.scenes].sort((a, b) => a.index - b.index);
  sorted.forEach((scene, position) => {
    if (scene.index !== position + 1) push("sheet.order", "scene indexes must be contiguous from 1", scene.id);
    if (scene.endSec <= scene.startSec) push("sheet.time", "scene end must be after its start", scene.id);
    if (scene.onScreenText.some((line) => line.trim().split(/\s+/).length > 3)) {
      push("sheet.text", "on-screen text allows at most three words per line", scene.id);
    }
    if (!HEX.test(scene.accentColor)) push("sheet.color", "accentColor must be a single #rrggbb value", scene.id);
    if (!scene.idea.object.trim() || !scene.idea.action.trim() || !scene.idea.result.trim()) {
      push("sheet.idea", "idea needs an object, an action and a visible result", scene.id);
    }
    if (scene.elements.length === 0) push("sheet.elements", "scene has no elements", scene.id);
    if (scene.sfx.some((fx) => fx.levelDb < 10 || fx.levelDb > 18)) {
      push("sheet.sfx", "SFX must sit 10\u201318 dB under the voice-over", scene.id);
    }
    const previous = sorted[position - 1];
    if (previous && Math.abs(previous.endSec - scene.startSec) > 0.034) {
      push("sheet.gap", "scene start must meet the previous scene end (\xB11 frame)", scene.id);
    }
  });
  return issues;
}

// packages/engine/src/pack-store.ts
var MANIFEST = "pack.json";
var PackError = class extends Error {
  constructor(message, issues = []) {
    super(message);
    this.issues = issues;
    this.name = "PackError";
  }
};
async function readManifest(packDir) {
  const file = path2.join(packDir, MANIFEST);
  if (!await exists(file)) throw new PackError(`no ${MANIFEST} in ${packDir}`);
  return readJson(file);
}
async function loadPack(packDir) {
  const manifest = await readManifest(packDir);
  const issues = validateManifest(manifest, (relative) => {
    try {
      return requireExists(path2.join(packDir, relative));
    } catch {
      return false;
    }
  });
  const { sizeBytes, fileCount } = await measureTree(packDir);
  return { ...manifest, dir: packDir, sizeBytes, fileCount, issues };
}
async function listPacks(packsRoot) {
  if (!await exists(packsRoot)) return [];
  const entries = await fs2.readdir(packsRoot, { withFileTypes: true });
  const packs = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const dir = path2.join(packsRoot, entry.name);
    if (!await exists(path2.join(dir, MANIFEST))) continue;
    try {
      packs.push(await loadPack(dir));
    } catch {
    }
  }
  return packs.sort((a, b) => a.name.localeCompare(b.name, "ar"));
}
async function importPack(sourceDir, packsRoot) {
  if (!await exists(sourceDir)) throw new PackError(`source folder not found: ${sourceDir}`);
  const detected = !await exists(path2.join(sourceDir, MANIFEST));
  const manifest = detected ? await detectManifest(sourceDir) : await readManifest(sourceDir);
  const target = path2.join(packsRoot, manifest.id);
  if (path2.resolve(target) !== path2.resolve(sourceDir)) {
    await fs2.rm(target, { recursive: true, force: true });
    await fs2.cp(sourceDir, target, { recursive: true, dereference: true });
  }
  if (detected) await writeJson(path2.join(target, MANIFEST), manifest);
  const installed = await loadPack(target);
  if (installed.issues.length > 0) {
    throw new PackError(`pack "${manifest.id}" is incomplete`, installed.issues);
  }
  await writeManifestDoc(installed);
  return installed;
}
async function detectManifest(packDir) {
  const issues = [];
  const pick = async (pattern, dir, code) => {
    const full = path2.join(packDir, dir);
    const entries = await exists(full) ? await fs2.readdir(full) : [];
    const hit = entries.find((name) => pattern.test(name));
    if (!hit) {
      issues.push({ code, message: `nothing matching ${pattern} in ${dir}/`, path: dir });
      return "";
    }
    return path2.join(dir, hit);
  };
  const specPath = await pick(/\.md$/, "styles", "pack.detect.spec");
  const constantsPath = await pick(/\.constants\.js$/, "styles", "pack.detect.constants");
  const stagePath = await pick(/^page\.html$/, "engine", "pack.detect.stage");
  const renderPath = await pick(/^render\.mjs$/, "engine", "pack.detect.render");
  const audioPath = await pick(/^build_audio\.py$/, "engine", "pack.detect.audio");
  const motionLibPath = await exists(path2.join(packDir, "engine/lib/motion-lib.js")) ? "engine/lib/motion-lib.js" : await exists(path2.join(packDir, "engine/motion-lib.js")) ? "engine/motion-lib.js" : "";
  const fontsDir = path2.join(packDir, "fonts");
  const fonts = await exists(fontsDir) ? (await fs2.readdir(fontsDir)).filter((f) => /\.(otf|ttf|woff2?)$/i.test(f)).map((f) => path2.join("fonts", f)) : [];
  const sfx = await listFiles(path2.join(packDir, "assets/sfx"), "assets/sfx");
  const brand = await listFiles(path2.join(packDir, "assets/brand"), "assets/brand");
  const audio = await listFiles(path2.join(packDir, "assets/audio"), "assets/audio");
  const styleName = specPath ? path2.basename(specPath, ".md") : path2.basename(packDir);
  const displayName = await readPackTitle(packDir, styleName);
  const mounts = await detectMounts(packDir, stagePath);
  const canvas = await detectCanvas(path2.join(packDir, stagePath));
  if (issues.length > 0) throw new PackError(`could not read the pack layout in ${packDir}`, issues);
  const id = (styleName || path2.basename(packDir)).replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
  return {
    formatVersion: PACK_FORMAT_VERSION,
    id,
    name: displayName,
    version: "1.0.0",
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    style: { name: styleName, specPath, constantsPath },
    canvas,
    engine: motionLibPath ? { stagePath, renderPath, audioPath, motionLibPath } : { stagePath, renderPath, audioPath },
    mounts,
    fonts,
    assets: { sfx, brand, audio },
    examples: await listFiles(path2.join(packDir, "engine/reference"), "engine/reference"),
    notes: "manifest detected from an existing pack layout"
  };
}
async function detectMounts(packDir, stagePath) {
  const stageFile = path2.join(packDir, stagePath);
  if (!await exists(stageFile)) return [];
  const html = await fs2.readFile(stageFile, "utf8");
  const stageDir = path2.posix.dirname(stagePath);
  const mounts = [];
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? "");
  for (const ref of refs) {
    if (/^(https?:)?\/\//.test(ref) || ref.startsWith("data:")) continue;
    const resolved = path2.posix.normalize(path2.posix.join(stageDir, ref));
    if (!await exists(path2.join(packDir, resolved))) {
      const root = ref.replace(/^(\.\.\/)+/, "").split("/")[0];
      if (root && await exists(path2.join(packDir, root))) {
        const target = path2.posix.join(stageDir, root);
        if (!mounts.some((m) => m.target === target)) mounts.push({ source: root, target });
      }
    }
  }
  return mounts;
}
async function detectCanvas(stageFile) {
  const fallback = { width: 1080, height: 1920, fps: 30 };
  if (!await exists(stageFile)) return fallback;
  const html = await fs2.readFile(stageFile, "utf8");
  const w = /width:\s*(\d+)px/.exec(html)?.[1];
  const h = /height:\s*(\d+)px/.exec(html)?.[1];
  return {
    width: w ? Number(w) : fallback.width,
    height: h ? Number(h) : fallback.height,
    fps: fallback.fps
  };
}
async function readPackTitle(packDir, fallback) {
  const readme = path2.join(packDir, "README-PACK.md");
  if (!await exists(readme)) return fallback;
  const first = (await fs2.readFile(readme, "utf8")).split("\n").find((line) => line.startsWith("# "));
  return first ? first.replace(/^#\s+/, "").trim() : fallback;
}
async function listFiles(dir, prefix) {
  if (!await exists(dir)) return [];
  return (await fs2.readdir(dir)).filter((name) => !name.startsWith(".")).map((name) => path2.posix.join(prefix, name));
}
async function writeManifestDoc(pack) {
  const rows = [];
  const walk = async (relative) => {
    const full = path2.join(pack.dir, relative);
    const entries = await fs2.readdir(full, { withFileTypes: true });
    for (const entry of entries) {
      const next = path2.posix.join(relative, entry.name);
      if (entry.isDirectory()) await walk(next);
      else rows.push(`| \`${next}\` | ${(await fs2.stat(path2.join(pack.dir, next))).size} |`);
    }
  };
  await walk(".");
  const body = [
    `# \u0628\u064A\u0627\u0646 \u0627\u0644\u062D\u0632\u0645\u0629 \u2014 ${pack.name}`,
    "",
    `- \u0627\u0644\u0645\u0639\u0631\u0651\u0641: \`${pack.id}\` \xB7 \u0627\u0644\u0625\u0635\u062F\u0627\u0631: \`${pack.version}\` \xB7 \u0635\u064A\u063A\u0629: \`${pack.formatVersion}\``,
    `- \u0627\u0644\u0633\u062A\u0627\u064A\u0644: \`${pack.style.name}\``,
    `- \u0627\u0644\u0645\u0633\u0631\u062D: \`${pack.engine.stagePath}\` \xB7 ${pack.canvas.width}\xD7${pack.canvas.height} @ ${pack.canvas.fps}fps`,
    `- \u0639\u062F\u062F \u0627\u0644\u0645\u0644\u0641\u0627\u062A: ${pack.fileCount} \xB7 \u0627\u0644\u062D\u062C\u0645: ${(pack.sizeBytes / 1024 / 1024).toFixed(2)} \u0645.\u0628`,
    "",
    "| \u0627\u0644\u0645\u0644\u0641 | \u0627\u0644\u0628\u0627\u064A\u062A |",
    "| :--- | ---: |",
    ...rows.sort(),
    ""
  ].join("\n");
  await fs2.writeFile(path2.join(pack.dir, "pack-manifest.md"), body, "utf8");
}
function requireExists(file) {
  return existsSync(file);
}

// packages/engine/src/layout.ts
import { promises as fs3 } from "node:fs";
import path3 from "node:path";

// packages/engine/src/render-plan.ts
import path4 from "node:path";
var PROOF_WIDTH = 540;
function buildRenderPlan(input) {
  const { pack, mode, runDir, projectDir: projectDir2, durationSec, project } = input;
  const blockers = [];
  const fps = pack.canvas.fps;
  const totalFrames = Math.max(1, Math.round(durationSec * fps));
  const fromSec = mode === "proof" ? input.proofRange?.fromSec ?? 0 : 0;
  const toSec = mode === "proof" ? input.proofRange?.toSec ?? Math.min(20, durationSec) : durationSec;
  const fromFrame = Math.round(fromSec * fps);
  const toFrame = Math.min(totalFrames, Math.round(toSec * fps));
  const framesDir = path4.join(projectDir2, "renders", mode, "frames");
  const mixFile = path4.join(projectDir2, "renders", mode, "mix.wav");
  const videoFile = path4.join(projectDir2, "renders", mode, "video.mp4");
  const outputFile = path4.join(projectDir2, "exports", `${mode}.mp4`);
  if (!pack.engine.stagePath) blockers.push("\u0627\u0644\u062D\u0632\u0645\u0629 \u0628\u0644\u0627 \u0645\u0633\u0631\u062D \u0631\u0646\u062F\u0631");
  if (project.sources.every((source) => source.kind !== "voiceover")) blockers.push("\u0644\u0627 \u064A\u0648\u062C\u062F \u062A\u0639\u0644\u064A\u0642 \u0635\u0648\u062A\u064A \u0645\u0631\u0641\u0648\u0639");
  const steps = [
    {
      id: "serve",
      title: "\u062E\u062F\u0645\u0629 \u0645\u062C\u0644\u062F \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0645\u062D\u0644\u064A\u0627\u064B",
      command: "python3",
      args: ["-m", "http.server", String(input.httpPort), "--bind", "127.0.0.1", "--directory", runDir],
      cwd: runDir
    },
    {
      id: "frames",
      title: `\u062A\u0635\u0648\u064A\u0631 \u0627\u0644\u0625\u0637\u0627\u0631\u0627\u062A ${fromFrame}\u2013${toFrame}`,
      command: "node",
      args: [
        pack.engine.renderPath,
        `--from=${fromFrame}`,
        `--to=${toFrame}`,
        `--out=${framesDir}`,
        `--fps=${fps}`
      ],
      cwd: runDir,
      estimateSec: Math.round((toFrame - fromFrame) * 0.22 | 0)
    },
    {
      id: "audio",
      title: "\u0628\u0646\u0627\u0621 \u0627\u0644\u0645\u0632\u064A\u062C \u0627\u0644\u0635\u0648\u062A\u064A",
      command: "python3",
      args: [pack.engine.audioPath],
      cwd: path4.join(projectDir2, "work")
    },
    {
      id: "video",
      title: "\u062A\u062C\u0645\u064A\u0639 \u0627\u0644\u0641\u064A\u062F\u064A\u0648",
      command: "ffmpeg",
      args: [
        "-y",
        "-framerate",
        String(fps),
        "-i",
        path4.join(framesDir, "f_%05d.png"),
        "-c:v",
        "libx264",
        "-preset",
        mode === "proof" ? "veryfast" : "medium",
        "-crf",
        mode === "proof" ? "28" : "19",
        "-vf",
        mode === "proof" ? `scale=${PROOF_WIDTH}:-2` : "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-pix_fmt",
        "yuv420p",
        videoFile
      ],
      cwd: runDir
    },
    {
      id: "mux",
      title: "\u062F\u0645\u062C \u0627\u0644\u0635\u0648\u062A \u0645\u0639 \u0627\u0644\u0635\u0648\u0631\u0629",
      command: "ffmpeg",
      args: ["-y", "-i", videoFile, "-i", mixFile, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", outputFile],
      cwd: runDir
    }
  ];
  return {
    mode,
    packId: pack.id,
    canvas: pack.canvas,
    fromFrame,
    toFrame,
    steps,
    blockers
  };
}

// apps/server/src/config.ts
import { existsSync as existsSync2, readFileSync } from "node:fs";
import path5 from "node:path";
import { fileURLToPath } from "node:url";
function findRepoRoot(start) {
  let current = start;
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path5.join(current, "package.json");
    if (existsSync2(candidate)) {
      try {
        const parsed = JSON.parse(readFileSync(candidate, "utf8"));
        if (parsed.name === "median-studio") return current;
      } catch {
      }
    }
    const parent = path5.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return process.cwd();
}
var here = path5.dirname(fileURLToPath(import.meta.url));
var REPO_ROOT = findRepoRoot(here);
var SERVERLESS = process.env.VERCEL === "1";
var config = {
  port: Number(process.env.PORT ?? 8787),
  packsDir: process.env.PACKS_DIR ?? path5.join(REPO_ROOT, "packs"),
  dataDir: process.env.DATA_DIR ?? (SERVERLESS ? "/tmp/median-studio/data" : path5.join(REPO_ROOT, "data")),
  webDist: path5.join(REPO_ROOT, "apps/web/dist"),
  proofDefaultSeconds: 15,
  maxUploadBytes: 4 * 1024 * 1024
};
var projectsDir = () => path5.join(config.dataDir, "projects");
var settingsFile = () => path5.join(config.dataDir, "settings.json");

// apps/server/src/routes/packs.ts
function registerPackRoutes(router2) {
  router2.get("/api/packs", async ({ send }) => {
    const packs = await listPacks(config.packsDir);
    send(200, {
      packs: packs.map(({ dir, ...rest }) => rest)
    });
  });
  router2.get("/api/packs/:id", async ({ params, send }) => {
    const pack = await loadPack(path6.join(config.packsDir, params.id ?? ""));
    const { dir, ...rest } = pack;
    send(200, rest);
  });
  router2.post("/api/packs/import", async ({ body, send }) => {
    const input = await body();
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

// apps/server/src/routes/projects.ts
import path8 from "node:path";

// apps/server/src/store.ts
import { promises as fs4 } from "node:fs";
import path7 from "node:path";
import { randomUUID } from "node:crypto";
var META = "project.json";
var SHEET = "sheet/director-sheet.json";
var projectPath = (id) => path7.join(projectsDir(), id);
async function ensureDataDirs() {
  await fs4.mkdir(projectsDir(), { recursive: true });
}
async function listProjects() {
  await ensureDataDirs();
  const entries = await fs4.readdir(projectsDir(), { withFileTypes: true });
  const projects = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const meta = await readJson(path7.join(projectPath(entry.name), META));
      const sheet = await readSheetOrNull(entry.name);
      projects.push({ ...meta, sceneCount: sheet?.scenes.length ?? 0 });
    } catch {
    }
  }
  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
async function getProject(id) {
  try {
    return await readJson(path7.join(projectPath(id), META));
  } catch {
    throw new HttpError(404, `project not found: ${id}`);
  }
}
async function createProject(input) {
  const id = randomUUID();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const meta = {
    id,
    name: input.name.trim() || "\u0645\u0634\u0631\u0648\u0639 \u0628\u0644\u0627 \u0627\u0633\u0645",
    createdAt: now,
    updatedAt: now,
    packId: input.packId,
    packVersion: input.packVersion,
    canvas: input.canvas,
    status: "draft",
    sources: [],
    sheetVersion: 0,
    renders: []
  };
  const dir = projectPath(id);
  for (const sub of ["source", "sheet", "renders", "exports", "work"]) {
    await fs4.mkdir(path7.join(dir, sub), { recursive: true });
  }
  await writeJson(path7.join(dir, META), meta);
  return meta;
}
async function updateProject(id, patch) {
  const meta = await getProject(id);
  const next = {
    ...meta,
    ...patch.name === void 0 ? {} : { name: patch.name },
    ...patch.status === void 0 ? {} : { status: patch.status },
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  await writeJson(path7.join(projectPath(id), META), next);
  return next;
}
async function deleteProject(id) {
  await fs4.rm(projectPath(id), { recursive: true, force: true });
}
async function saveSource(id, kind, filename, bytes) {
  const meta = await getProject(id);
  const safeName = path7.basename(filename).replace(/[^\w.\-\u0600-\u06FF]+/g, "-");
  const target = path7.join(projectPath(id), "source", `${kind}-${safeName}`);
  await fs4.writeFile(target, bytes);
  const asset = {
    kind,
    filename: safeName,
    bytes: bytes.length,
    addedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const sources = [...meta.sources.filter((source) => source.kind !== kind), asset];
  const status = sources.some((source) => source.kind === "voiceover") ? "source_ready" : meta.status;
  const next = { ...meta, sources, status, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  await writeJson(path7.join(projectPath(id), META), next);
  return next;
}
async function readSheetOrNull(id) {
  try {
    return await readJson(path7.join(projectPath(id), SHEET));
  } catch {
    return null;
  }
}
async function writeSheet(id, sheet) {
  const meta = await getProject(id);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const next = { ...sheet, updatedAt: now };
  await writeJson(path7.join(projectPath(id), SHEET), next);
  const status = meta.status === "draft" ? "sheet_ready" : meta.status;
  await writeJson(path7.join(projectPath(id), META), {
    ...meta,
    sheetVersion: next.version,
    status,
    updatedAt: now
  });
  return next;
}
var projectDir = projectPath;
var defaultSettings = {
  locale: "ar",
  models: [
    { task: "analyze", provider: "free.ai", model: "vision-default" },
    { task: "sheet", provider: "free.ai", model: "text-default" },
    { task: "transcribe", provider: "local-whisper", model: "medium" },
    { task: "voice", provider: "elevenlabs", model: "multilingual-v2" }
  ]
};
async function readSettings() {
  try {
    return await readJson(settingsFile());
  } catch {
    return defaultSettings;
  }
}
async function writeSettings(next) {
  await writeJson(settingsFile(), next);
  return next;
}

// apps/server/src/routes/projects.ts
var KINDS = ["voiceover", "reference", "music", "brand"];
function registerProjectRoutes(router2) {
  router2.get("/api/projects", async ({ send }) => {
    send(200, { projects: await listProjects() });
  });
  router2.post("/api/projects", async ({ body, send }) => {
    const input = await body();
    const packs = await listPacks(config.packsDir);
    const pack = packs.find((candidate) => candidate.id === input.packId) ?? packs[0];
    if (!pack) throw new HttpError(409, "no style pack installed yet \u2014 import one first");
    const project = await createProject({
      name: input.name ?? "",
      packId: pack.id,
      packVersion: pack.version,
      canvas: pack.canvas
    });
    send(201, project);
  });
  router2.get("/api/projects/:id", async ({ params, send }) => {
    const id = params.id ?? "";
    const [project, sheet] = await Promise.all([getProject(id), readSheetOrNull(id)]);
    send(200, { project, sheet });
  });
  router2.patch("/api/projects/:id", async ({ params, body, send }) => {
    const patch = await body();
    send(200, await updateProject(params.id ?? "", patch));
  });
  router2.delete("/api/projects/:id", async ({ params, send }) => {
    await deleteProject(params.id ?? "");
    send(200, { deleted: true });
  });
  router2.post("/api/projects/:id/source", async ({ params, query, raw, send }) => {
    const kind = query.get("kind") ?? "voiceover";
    if (!KINDS.includes(kind)) throw new HttpError(400, `unknown source kind: ${kind}`);
    const filename = query.get("filename") ?? `${kind}.bin`;
    const bytes = await raw();
    if (bytes.length === 0) throw new HttpError(400, "empty upload");
    if (bytes.length > config.maxUploadBytes) throw new HttpError(413, "file is larger than the upload limit");
    send(200, await saveSource(params.id ?? "", kind, filename, bytes));
  });
  router2.get("/api/projects/:id/sheet", async ({ params, send }) => {
    const sheet = await readSheetOrNull(params.id ?? "");
    send(200, { sheet });
  });
  router2.put("/api/projects/:id/sheet", async ({ params, body, send }) => {
    const sheet = await body();
    const issues = validateSheet(sheet);
    const saved = await writeSheet(params.id ?? "", sheet);
    send(200, { sheet: saved, issues });
  });
  router2.get("/api/projects/:id/render-plan", async ({ params, query, send }) => {
    const id = params.id ?? "";
    const project = await getProject(id);
    const pack = await loadPack(path8.join(config.packsDir, project.packId));
    const mode = (query.get("mode") ?? "proof") === "full" ? "full" : "proof";
    const sheet = await readSheetOrNull(id);
    const durationSec = sheet?.scenes.at(-1)?.endSec ?? config.proofDefaultSeconds;
    const plan = buildRenderPlan({
      pack,
      project,
      mode,
      runDir: path8.join(projectDir(id), "work", "run"),
      projectDir: projectDir(id),
      durationSec,
      httpPort: 8791,
      proofRange: { fromSec: 0, toSec: Math.min(config.proofDefaultSeconds, durationSec) }
    });
    send(200, plan);
  });
}

// apps/server/src/routes/settings.ts
var KEY_ENV = {
  "free.ai": "FREE_AI_API_KEY",
  elevenlabs: "ELEVENLABS_API_KEY",
  openai: "OPENAI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  "local-whisper": ""
};
function registerSettingsRoutes(router2) {
  router2.get("/api/settings", async ({ send }) => {
    const settings = await readSettings();
    send(200, {
      settings,
      dataDir: config.dataDir,
      packsDir: config.packsDir,
      keyState: Object.fromEntries(
        Object.entries(KEY_ENV).map(([provider, variable]) => [
          provider,
          { envVar: variable, configured: variable !== "" && Boolean(process.env[variable]) }
        ])
      )
    });
  });
  router2.put("/api/settings", async ({ body, send }) => {
    send(200, await writeSettings(await body()));
  });
}

// apps/server/src/demo.ts
function silentWav(seconds, sampleRate = 8e3) {
  const samples = seconds * sampleRate;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  return buffer;
}
var demoSheet = () => {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const scenes = [
    {
      onScreenText: ["\u0627\u0644\u0641\u0644\u0648\u0633 \u0627\u062E\u062A\u0641\u062A"],
      idea: { object: "\u0627\u0644\u0645\u062D\u0641\u0638\u0629", action: "\u062A\u0641\u0631\u063A \u0623\u0645\u0627\u0645 \u0627\u0644\u0639\u064A\u0646", result: "\u064A\u0628\u0642\u0649 \u0625\u0637\u0627\u0631\u0647\u0627 \u0641\u0627\u0631\u063A\u0627\u064B" },
      elements: [{ name: "walletOpen", family: "physical" }],
      accentColor: "#3CA9FF",
      words: [
        { text: "\u0627\u0644\u0641\u0644\u0648\u0633", startSec: 0.4, endSec: 0.9 },
        { text: "\u0627\u062E\u062A\u0641\u062A", startSec: 0.9, endSec: 1.6 }
      ],
      sfx: [{ file: "whoosh-short.mp3", atSec: 0.4, levelDb: 14 }]
    },
    {
      onScreenText: ["\u0643\u0644 \u062D\u0633\u0627\u0628 \u0648\u0639\u0645\u0644\u062A\u0647"],
      idea: { object: "\u062B\u0644\u0627\u062B \u0628\u0637\u0627\u0642\u0627\u062A \u0639\u0645\u0644\u0627\u062A", action: "\u062A\u0646\u0641\u0635\u0644 \u0628\u062E\u0637", result: "\u062A\u0628\u0642\u0649 \u062C\u0646\u0628\u0627\u064B \u0625\u0644\u0649 \u062C\u0646\u0628" },
      elements: [
        { name: "cardStagger", family: "physical" },
        { name: "dividerDraw", family: "graphic" }
      ],
      accentColor: "#0078D6",
      words: [{ text: "\u0643\u0644 \u062D\u0633\u0627\u0628", startSec: 4.2, endSec: 4.9 }],
      sfx: [{ file: "pop.mp3", atSec: 4.2, levelDb: 16 }]
    },
    {
      onScreenText: ["\u062A\u062D\u0648\u064A\u0644\u0629"],
      idea: { object: "\u0645\u0628\u0644\u063A", action: "\u064A\u0646\u062A\u0642\u0644 \u0628\u064A\u0646 \u0628\u0637\u0627\u0642\u062A\u064A\u0646", result: "\u064A\u0628\u0642\u0649 \u0645\u0643\u0627\u0646\u0647 \u0641\u0627\u0631\u063A\u0627\u064B" },
      elements: [{ name: "amountMove", family: "graphic" }],
      accentColor: "#005BA3",
      words: [{ text: "\u062A\u062D\u0648\u064A\u0644\u0629", startSec: 8.3, endSec: 9.1 }],
      sfx: [{ file: "chime.mp3", atSec: 8.3, levelDb: 12 }]
    }
  ];
  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    lowConfidenceWords: [],
    music: { use: true, track: "Minimal Techno 01", source: "Mixkit", license: "Mixkit Stock Music Free" },
    scenes: scenes.map((scene, index) => ({
      id: `S${String(index + 1).padStart(2, "0")}`,
      index: index + 1,
      startSec: index * 4,
      endSec: (index + 1) * 4,
      onScreenText: scene.onScreenText,
      idea: scene.idea,
      storyObject: "\u0627\u0644\u0645\u062D\u0641\u0638\u0629",
      elements: scene.elements,
      accentColor: scene.accentColor,
      words: scene.words,
      silentGaps: [],
      sfx: scene.sfx,
      transition: { out: index === 2 ? "cut" : "whip", durationSec: index === 2 ? 0 : 0.24 }
    }))
  };
};
var seeding = null;
function ensureDemoProject() {
  if (process.env.SEED_DEMO === "0") return Promise.resolve();
  if (!seeding) {
    seeding = (async () => {
      const existing = await listProjects();
      if (existing.length > 0) return;
      const packs = await listPacks(config.packsDir);
      const pack = packs.find((candidate) => candidate.assets.sfx.length > 0) ?? packs[0];
      if (!pack) return;
      const project = await createProject({
        name: "\u0645\u0634\u0631\u0648\u0639 \u062A\u062C\u0631\u064A\u0628\u064A \u2014 \u0625\u0639\u0644\u0627\u0646 \u0645\u0627\u0644\u064A\u0648",
        packId: pack.id,
        packVersion: pack.version,
        canvas: pack.canvas
      });
      await saveSource(project.id, "voiceover", "demo-voiceover.wav", silentWav(12));
      await writeSheet(project.id, demoSheet());
    })().catch((error) => {
      console.error("demo seed failed:", error);
    });
  }
  return seeding;
}

// apps/server/src/lambda.ts
process.env.DATA_DIR ??= "/tmp/median-studio/data";
process.env.PACKS_DIR ??= `${process.cwd()}/packs`;
var router = new Router();
router.get("/api/health", ({ send }) => send(200, { ok: true, service: "median-studio", version: "0.1.0" }));
registerPackRoutes(router);
registerProjectRoutes(router);
registerSettingsRoutes(router);
function preReadBody(req) {
  const body = req.body;
  if (body === void 0 || body === null) return void 0;
  if (Buffer.isBuffer(body)) return body;
  if (typeof body === "string") return Buffer.from(body);
  return Buffer.from(JSON.stringify(body));
}
async function handler(req, res) {
  const headerHost = req.headers.host ?? "localhost";
  const incoming = new URL(req.url ?? "/", `http://${headerHost}`);
  const rewritten = incoming.searchParams.get("__path");
  const pathname = rewritten ? `/api/${rewritten}` : incoming.pathname;
  const query = new URLSearchParams(incoming.searchParams);
  query.delete("__path");
  const url = new URL(`${pathname}${query.toString() ? `?${query}` : ""}`, `http://${headerHost}`);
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
export {
  config,
  handler as default,
  router
};
