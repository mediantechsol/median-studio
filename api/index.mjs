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
import path7 from "node:path";
import { promises as fs5 } from "node:fs";
import { randomUUID } from "node:crypto";

// packages/engine/src/fs.ts
import { promises as fs } from "node:fs";
import path from "node:path";
function resolveInside(base, relative) {
  const target = path.resolve(base, relative);
  const root = path.resolve(base);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error(`path escapes its base: ${relative}`);
  }
  return target;
}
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
  const need = (code, message, path12) => {
    issues.push(path12 === void 0 ? { code, message } : { code, message, path: path12 });
  };
  if (manifest.formatVersion !== 1) need("pack.format", "unsupported pack format version");
  if (!manifest.id.trim()) need("pack.id", "pack id is empty");
  if (manifest.canvas.width <= 0 || manifest.canvas.height <= 0 || manifest.canvas.fps <= 0) {
    need("pack.canvas", "canvas width, height and fps must be positive");
  }
  const required = [
    ["style.specPath", manifest.style.specPath],
    ["style.constantsPath", manifest.style.constantsPath]
  ];
  if (!manifest.capabilities?.canvasRenderer) {
    required.push(
      ["engine.stagePath", manifest.engine.stagePath],
      ["engine.renderPath", manifest.engine.renderPath],
      ["engine.audioPath", manifest.engine.audioPath]
    );
  }
  if (manifest.engine.motionLibPath) required.push(["engine.motionLibPath", manifest.engine.motionLibPath]);
  for (const [field, path12] of required) {
    if (!path12) need("pack.missing-field", `${field} is required`, field);
    else if (!exists2(path12)) need("pack.missing-file", `${field} points at a missing file`, path12);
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

// packages/engine/src/ai.ts
var ModelError = class extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
    this.name = "ModelError";
  }
};
var ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
async function callGemini(config2, parts, schema, temperature = 0) {
  const url = `${config2.baseUrl ?? ENDPOINT}/${config2.model}:generateContent?key=${encodeURIComponent(config2.apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature, responseMimeType: "application/json", responseSchema: schema }
    })
  });
  const payload = await response.json();
  if (!response.ok || payload.error) {
    throw new ModelError(payload.error?.message ?? `model call failed (${response.status})`, response.status === 200 ? 502 : response.status);
  }
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  if (!text.trim()) throw new ModelError("the model returned an empty answer");
  return text;
}
var TRANSCRIBE_SCHEMA = {
  type: "object",
  properties: {
    transcript: { type: "string" },
    words: {
      type: "array",
      items: {
        type: "object",
        properties: { text: { type: "string" }, startSec: { type: "number" }, endSec: { type: "number" } },
        required: ["text", "startSec", "endSec"]
      }
    }
  },
  required: ["transcript", "words"]
};
async function transcribeAudio(config2, audio, mimeType) {
  const text = await callGemini(
    config2,
    [
      {
        text: "\u0641\u0631\u0651\u063A \u0647\u0630\u0627 \u0627\u0644\u0645\u0642\u0637\u0639 \u0627\u0644\u0635\u0648\u062A\u064A \u062D\u0631\u0641\u064A\u0627\u064B \u0643\u0645\u0627 \u0647\u0648 \u0645\u0646\u0637\u0648\u0642\u060C \u0628\u0646\u0641\u0633 \u0627\u0644\u0644\u063A\u0629 \u0648\u0627\u0644\u0644\u0647\u062C\u0629\u060C \u0628\u0644\u0627 \u062A\u0635\u062D\u064A\u062D \u0648\u0644\u0627 \u062A\u0631\u062C\u0645\u0629. \u0623\u0639\u0637\u0646\u064A \u0627\u0644\u0646\u0635 \u0627\u0644\u0643\u0627\u0645\u0644\u060C \u0648\u062A\u0648\u0642\u064A\u062A \u0628\u062F\u0627\u064A\u0629 \u0648\u0646\u0647\u0627\u064A\u0629 \u0643\u0644 \u0643\u0644\u0645\u0629 \u0628\u0627\u0644\u062B\u0648\u0627\u0646\u064A \u0628\u062B\u0644\u0627\u062B \u0645\u0631\u0627\u062A\u0628 \u0639\u0634\u0631\u064A\u0629\u060C \u0628\u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0643\u0644\u0627\u0645."
      },
      { inline_data: { mime_type: mimeType, data: audio.toString("base64") } }
    ],
    TRANSCRIBE_SCHEMA
  );
  const parsed = JSON.parse(text);
  const words = (parsed.words ?? []).map((word) => ({ text: word.text.trim(), startSec: word.startSec, endSec: word.endSec })).filter((word) => word.text.length > 0 && Number.isFinite(word.startSec) && Number.isFinite(word.endSec));
  if (words.length === 0) throw new ModelError("\u0644\u0645 \u064A\u064F\u0639\u062B\u0631 \u0639\u0644\u0649 \u0643\u0644\u0627\u0645 \u0641\u064A \u0627\u0644\u0645\u0642\u0637\u0639 \u0627\u0644\u0635\u0648\u062A\u064A");
  return { transcript: parsed.transcript?.trim() ?? words.map((word) => word.text).join(" "), words };
}
var SHEET_SCHEMA = {
  type: "object",
  properties: {
    music: { type: "boolean" },
    scenes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          startSec: { type: "number" },
          endSec: { type: "number" },
          onScreenText: { type: "array", items: { type: "string" } },
          ideaObject: { type: "string" },
          ideaAction: { type: "string" },
          ideaResult: { type: "string" },
          storyObject: { type: "string" },
          element: { type: "string" },
          secondElement: { type: "string" },
          accentColor: { type: "string" },
          sfx: { type: "string" },
          transition: { type: "string" }
        },
        required: [
          "startSec",
          "endSec",
          "onScreenText",
          "ideaObject",
          "ideaAction",
          "ideaResult",
          "storyObject",
          "element",
          "accentColor",
          "sfx",
          "transition"
        ]
      }
    }
  },
  required: ["music", "scenes"]
};
var ELEMENT_VOCABULARY = [
  "card \u2014 \u0628\u0637\u0627\u0642\u0629 \u0645\u0633\u062A\u062F\u064A\u0631\u0629 \u0644\u0627\u0645\u0639\u0629 \u062A\u062F\u062E\u0644 \u0628\u062D\u0631\u0643\u0629 \u0641\u064A\u0632\u064A\u0627\u0626\u064A\u0629",
  "stack \u2014 \u062B\u0644\u0627\u062B \u0628\u0637\u0627\u0642\u0627\u062A \u062A\u062A\u0631\u0627\u0635 \u0648\u062A\u0646\u0641\u0635\u0644",
  "coin \u2014 \u0642\u0631\u0635 \u0639\u0645\u0644\u0629 \u064A\u0647\u0628\u0637 \u0648\u064A\u0631\u062A\u062F",
  "wallet \u2014 \u0645\u062D\u0641\u0638\u0629 \u062A\u064F\u0641\u062A\u062D \u0648\u062A\u064F\u0641\u0631\u063A",
  "bar \u2014 \u0639\u0645\u0648\u062F/\u0634\u0631\u064A\u0637 \u064A\u064F\u0631\u0633\u0645 \u0645\u0646 \u0627\u0644\u0635\u0641\u0631",
  "divider \u2014 \u062E\u0637 \u064A\u0646\u0642\u0633\u0645 \u0628\u064A\u0646 \u0639\u0646\u0635\u0631\u064A\u0646",
  "counter \u2014 \u0631\u0642\u0645 \u064A\u062A\u0635\u0627\u0639\u062F \u0623\u0645\u0627\u0645 \u0627\u0644\u0639\u064A\u0646",
  "pill \u2014 \u0643\u0628\u0633\u0648\u0644\u0629 \u0646\u0635 \u0635\u063A\u064A\u0631\u0629",
  "arrow \u2014 \u0633\u0647\u0645/\u0645\u0628\u0644\u063A \u064A\u0646\u062A\u0642\u0644 \u0645\u0646 \u0645\u0648\u0636\u0639 \u0625\u0644\u0649 \u0645\u0648\u0636\u0639",
  "sparkle \u2014 \u0628\u0631\u064A\u0642 \u064A\u0644\u0645\u0639 \u0639\u0646\u062F \u0644\u062D\u0638\u0629 \u0627\u0644\u062A\u0623\u0643\u064A\u062F"
];
var SCENE_HINT = `\u0642\u0648\u0627\u0639\u062F \u0625\u0644\u0632\u0627\u0645\u064A\u0629:
- \u0627\u0644\u0645\u0634\u0627\u0647\u062F \u0645\u062A\u0635\u0644\u0629 \u0632\u0645\u0646\u064A\u0627\u064B \u0628\u0644\u0627 \u0641\u0631\u0627\u063A\u0627\u062A: \u0628\u062F\u0627\u064A\u0629 \u0643\u0644 \u0645\u0634\u0647\u062F = \u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u0633\u0627\u0628\u0642\u060C \u0648\u0627\u0644\u0623\u062E\u064A\u0631 \u064A\u0646\u062A\u0647\u064A \u0639\u0646\u062F \u0645\u062F\u0629 \u0627\u0644\u0635\u0648\u062A.
- \u0645\u062F\u0629 \u0627\u0644\u0645\u0634\u0647\u062F \u0628\u064A\u0646 2 \u06484.5 \u062B\u0627\u0646\u064A\u0629.
- onScreenText: \u0633\u0637\u0631 \u0625\u0644\u0649 \u0633\u0637\u0631\u064A\u0646\u060C \u0643\u0644 \u0633\u0637\u0631 1\u20133 \u0643\u0644\u0645\u0627\u062A \u0641\u0642\u0637\u060C \u0645\u0643\u062A\u0648\u0628 \u062D\u0631\u0641\u064A\u0627\u064B \u0643\u0645\u0627 \u0633\u064A\u064F\u0631\u0633\u0645\u060C \u0648\u0645\u0623\u062E\u0648\u0630 \u0645\u0646 \u0643\u0644\u0645\u0627\u062A \u0630\u0644\u0643 \u0627\u0644\u062C\u0632\u0621 \u0645\u0646 \u0627\u0644\u0635\u0648\u062A.
- \u0627\u0644\u0641\u0643\u0631\u0629 \u0628\u0635\u064A\u063A\u0629 \u0643\u0627\u0626\u0646 + \u0641\u0639\u0644 + \u0646\u062A\u064A\u062C\u0629 \u0645\u0631\u0626\u064A\u0629\u060C \u0644\u0627 "\u0646\u0635 + \u0634\u0643\u0644".
- element \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629 \u0641\u0642\u0637\u060C \u0648secondElement \u0627\u062E\u062A\u064A\u0627\u0631\u064A \u0645\u0646 \u0646\u0641\u0633 \u0627\u0644\u0642\u0627\u0626\u0645\u0629.
- accentColor \u0648\u0627\u062D\u062F \u0644\u0643\u0644 \u0645\u0634\u0647\u062F \u0645\u0646 \u0623\u0644\u0648\u0627\u0646 \u0627\u0644\u062D\u0632\u0645\u0629.
- sfx \u0645\u0646 \u0645\u0644\u0641\u0627\u062A \u0627\u0644\u062D\u0632\u0645\u0629 \u0627\u0644\u0645\u062A\u0627\u062D\u0629\u060C \u0623\u0648 "" \u0625\u0646 \u0644\u0645 \u064A\u0646\u0627\u0633\u0628.
- transition \u0648\u0627\u062D\u062F\u0629 \u0645\u0646: cut \u0623\u0648 whip \u0623\u0648 dissolve.`;
async function generateSheet(config2, request) {
  const { words, durationSec, pack, palette, sfxFiles } = request;
  const lines = words.map((word) => `${word.startSec.toFixed(2)}-${word.endSec.toFixed(2)} ${word.text}`).join("\n");
  const text = await callGemini(
    config2,
    [
      {
        text: [
          `\u0623\u0646\u062A \u0645\u062E\u0631\u062C \u0645\u0648\u0634\u0646 \u062C\u0631\u0627\u0641\u064A\u0643 \u0639\u0631\u0628\u064A. \u0639\u0646\u062F\u0643 \u062A\u0639\u0644\u064A\u0642 \u0635\u0648\u062A\u064A \u0645\u062F\u062A\u0647 ${durationSec.toFixed(2)} \u062B\u0627\u0646\u064A\u0629\u060C \u0648\u0643\u0644\u0645\u0627\u062A\u0647 \u0628\u062A\u0648\u0642\u064A\u062A\u0647\u0627.`,
          `\u0627\u0633\u0645 \u0627\u0644\u0633\u062A\u0627\u064A\u0644: ${pack.style.name}. \u0623\u0644\u0648\u0627\u0646\u0647 \u0627\u0644\u0645\u062A\u0627\u062D\u0629: ${palette.join(", ")}.`,
          `\u0645\u0624\u062B\u0631\u0627\u062A \u0635\u0648\u062A\u064A\u0629 \u0645\u062A\u0627\u062D\u0629: ${sfxFiles.join(", ") || "\u0644\u0627 \u0634\u064A\u0621"}.`,
          "",
          "\u0627\u0644\u0643\u0644\u0645\u0627\u062A \u0628\u062A\u0648\u0642\u064A\u062A\u0647\u0627:",
          lines,
          "",
          "\u0627\u0644\u0639\u0646\u0627\u0635\u0631 \u0627\u0644\u062A\u064A \u064A\u0633\u062A\u0637\u064A\u0639 \u0627\u0644\u0645\u0646\u0641\u0651\u0630 \u0631\u0633\u0645\u0647\u0627 (\u0627\u0633\u062A\u062E\u062F\u0645 \u0623\u0633\u0645\u0627\u0621\u0647\u0627 \u0641\u0642\u0637):",
          ELEMENT_VOCABULARY.join("\n"),
          "",
          SCENE_HINT,
          "",
          "\u0623\u062E\u0631\u062C JSON \u0641\u0642\u0637 \u062D\u0633\u0628 \u0627\u0644\u0645\u062E\u0637\u0637."
        ].join("\n")
      }
    ],
    SHEET_SCHEMA,
    0.7
  );
  const parsed = JSON.parse(text);
  const raw = (parsed.scenes ?? []).filter((scene) => Number.isFinite(scene.startSec) && scene.endSec > scene.startSec);
  if (raw.length === 0) throw new ModelError("\u0627\u0644\u0646\u0645\u0648\u0630\u062C \u0644\u0645 \u064A\u064F\u062E\u0631\u062C \u0645\u0634\u0627\u0647\u062F \u0635\u0627\u0644\u062D\u0629");
  const allowed = new Set(ELEMENT_VOCABULARY.map((entry) => entry.split(" \u2014 ")[0] ?? ""));
  const transitions = /* @__PURE__ */ new Set(["cut", "whip", "dissolve"]);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const scenes = raw.map((scene, index) => {
    const startSec = index === 0 ? 0 : scene.startSec;
    const endSec = index === raw.length - 1 ? durationSec : scene.endSec;
    const elements = [scene.element, scene.secondElement].filter((name) => Boolean(name) && allowed.has(name)).map((name) => ({ name, family: "physical" }));
    const accent = palette.find((color) => color.toLowerCase() === (scene.accentColor ?? "").toLowerCase()) ?? palette[0] ?? "#3CA9FF";
    const wordsInScene = words.filter((word) => word.startSec >= startSec - 0.01 && word.endSec <= endSec + 0.01);
    return {
      id: `S${String(index + 1).padStart(2, "0")}`,
      index: index + 1,
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      onScreenText: scene.onScreenText.slice(0, 2).map((line) => line.trim()).filter(Boolean),
      idea: { object: scene.ideaObject, action: scene.ideaAction, result: scene.ideaResult },
      storyObject: scene.storyObject,
      elements: elements.length > 0 ? elements : [{ name: "card", family: "physical" }],
      accentColor: accent,
      words: wordsInScene,
      silentGaps: [],
      sfx: sfxFiles.includes(scene.sfx) ? [{ file: scene.sfx, atSec: Number(startSec.toFixed(2)), levelDb: 14 }] : [],
      transition: {
        out: transitions.has(scene.transition) ? scene.transition : "cut",
        durationSec: scene.transition === "cut" ? 0 : 0.24
      }
    };
  });
  for (let index = 1; index < scenes.length; index += 1) {
    const previous = scenes[index - 1];
    const current = scenes[index];
    if (previous && current) current.startSec = previous.endSec;
  }
  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    scenes,
    music: { use: parsed.music ?? false, track: "Minimal Techno 01", source: "Mixkit", license: "Mixkit Stock Music Free" },
    lowConfidenceWords: []
  };
}
function extractPalette(constantsSource) {
  const found = /* @__PURE__ */ new Set();
  for (const match of constantsSource.matchAll(/#[0-9a-fA-F]{6}\b/g)) found.add(match[0].toLowerCase());
  const neutrals = /* @__PURE__ */ new Set(["#ffffff", "#000000", "#fefefe", "#111111"]);
  return [...found].filter((color) => !neutrals.has(color)).slice(0, 12);
}

// packages/engine/src/archive.ts
import { promises as fs4 } from "node:fs";
import path5 from "node:path";

// node_modules/fflate/esm/index.mjs
import { createRequire } from "module";
var require2 = createRequire("/");
var _a;
var Worker;
var isMarkedAsUntransferable;
try {
  _a = require2("worker_threads"), Worker = _a.Worker, isMarkedAsUntransferable = _a.isMarkedAsUntransferable;
} catch (e) {
}
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i = 0; i < 31; ++i) {
    b[i] = start += 1 << eb[i - 1];
  }
  var r = new i32(b[30]);
  for (var i = 1; i < 30; ++i) {
    for (var j = b[i]; j < b[i + 1]; ++j) {
      r[j] = j - b[i] << 5 | i;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var x;
var i;
var hMap = function(cd, mb, r) {
  var s = cd.length;
  var i = 0;
  var l = new u16(mb);
  for (; i < s; ++i) {
    if (cd[i])
      ++l[cd[i] - 1];
  }
  var le = new u16(mb);
  for (i = 1; i < mb; ++i) {
    le[i] = le[i - 1] + l[i - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        var sv = i << 4 | cd[i];
        var r_1 = mb - cd[i];
        var v = le[cd[i] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
      }
    }
  }
  return co;
};
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flm = /* @__PURE__ */ hMap(flt, 9, 0);
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i = 1; i < a.length; ++i) {
    if (a[i] > m)
      m = a[i];
  }
  return m;
};
var bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  // determined by compression function
  "no callback",
  "invalid UTF-8 data",
  "invalid extra field",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data",
  // determined by unknown compression method
  "comment too long"
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0, tbts = sl * 8;
  var noBuf = !buf, fst = st.i;
  var resize = noBuf || fst != 2;
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  if (!sl || final && !lm)
    return noBuf ? new u8(0) : buf.subarray(0, st.b || 0);
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (fst)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, Math.min(t, s + buf.length - bt)), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i = 0; i < hcLen; ++i) {
          clt[clim[i]] = bits(dat, pos + i * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i = 0; i < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (fst)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (fst)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i = sym - 257, b = fleb[i];
          add = bits(dat, pos, (1 << b) - 1) + fl[i];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (fst)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final && (resize || bt < buf.length));
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var wbits = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
};
var wbits16 = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
  d[o + 2] |= v >> 16;
};
var hTree = function(d, mb) {
  var t = [];
  for (var i = 0; i < d.length; ++i) {
    if (d[i])
      t.push({ s: i, f: d[i] });
  }
  var s = t.length;
  var t2 = t.slice();
  if (s <= 1) {
    var c = s && t[0].s;
    var v = new u8(c + 1);
    v[c] = 1;
    return { t: v, l: 1 };
  }
  t.sort(function(a, b) {
    return a.f - b.f;
  });
  t.push({ s: -1, f: 25001 });
  var l = t[0], r = t[1], i0 = 0, i1 = 1, i2 = 2;
  t[0] = { s: -1, f: l.f + r.f, l, r };
  while (i1 != s - 1) {
    l = t[t[i0].f < t[i2].f ? i0++ : i2++];
    r = t[i0 != i1 && t[i0].f < t[i2].f ? i0++ : i2++];
    t[i1++] = { s: -1, f: l.f + r.f, l, r };
  }
  var maxSym = t2[0].s;
  for (var i = 1; i < s; ++i) {
    if (t2[i].s > maxSym)
      maxSym = t2[i].s;
  }
  var tr = new u16(maxSym + 1);
  var mbt = ln(t[i1 - 1], tr, 0);
  if (mbt > mb) {
    var i = 0, dt = 0;
    var lft = mbt - mb, cst = 1 << lft;
    t2.sort(function(a, b) {
      return tr[b.s] - tr[a.s] || a.f - b.f;
    });
    for (; i < s; ++i) {
      var i2_1 = t2[i].s;
      if (tr[i2_1] > mb) {
        dt += cst - (1 << mbt - tr[i2_1]);
        tr[i2_1] = mb;
      } else
        break;
    }
    dt >>= lft;
    while (dt > 0) {
      var i2_2 = t2[i].s;
      if (tr[i2_2] < mb)
        dt -= 1 << mb - tr[i2_2]++ - 1;
      else
        ++i;
    }
    for (; i >= 0 && dt; --i) {
      var i2_3 = t2[i].s;
      if (tr[i2_3] == mb) {
        --tr[i2_3];
        ++dt;
      }
    }
    mbt = mb;
  }
  return { t: new u8(tr), l: mbt };
};
var ln = function(n, l, d) {
  return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
};
var lc = function(c) {
  var s = c.length;
  while (s && !c[--s])
    ;
  var cl = new u16(++s);
  var cli = 0, cln = c[0], cls = 1;
  var w = function(v) {
    cl[cli++] = v;
  };
  for (var i = 1; i <= s; ++i) {
    if (c[i] == cln && i != s)
      ++cls;
    else {
      if (!cln && cls > 2) {
        for (; cls > 138; cls -= 138)
          w(32754);
        if (cls > 2) {
          w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
          cls = 0;
        }
      } else if (cls > 3) {
        w(cln), --cls;
        for (; cls > 6; cls -= 6)
          w(8304);
        if (cls > 2)
          w(cls - 3 << 5 | 8208), cls = 0;
      }
      while (cls--)
        w(cln);
      cls = 1;
      cln = c[i];
    }
  }
  return { c: cl.subarray(0, cli), n: s };
};
var clen = function(cf, cl) {
  var l = 0;
  for (var i = 0; i < cl.length; ++i)
    l += cf[i] * cl[i];
  return l;
};
var wfblk = function(out, pos, dat) {
  var s = dat.length;
  var o = shft(pos + 2);
  out[o] = s;
  out[o + 1] = s >> 8;
  out[o + 2] = out[o] ^ 255;
  out[o + 3] = out[o + 1] ^ 255;
  for (var i = 0; i < s; ++i)
    out[o + i + 4] = dat[i];
  return (o + 4 + s) * 8;
};
var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
  wbits(out, p++, final);
  ++lf[256];
  var _a2 = hTree(lf, 15), dlt = _a2.t, mlb = _a2.l;
  var _b2 = hTree(df, 15), ddt = _b2.t, mdb = _b2.l;
  var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
  var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
  var lcfreq = new u16(19);
  for (var i = 0; i < lclt.length; ++i)
    ++lcfreq[lclt[i] & 31];
  for (var i = 0; i < lcdt.length; ++i)
    ++lcfreq[lcdt[i] & 31];
  var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
  var nlcc = 19;
  for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
    ;
  var flen = bl + 5 << 3;
  var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
  var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
  if (bs >= 0 && flen <= ftlen && flen <= dtlen)
    return wfblk(out, p, dat.subarray(bs, bs + bl));
  var lm, ll, dm, dl;
  wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
  if (dtlen < ftlen) {
    lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
    var llm = hMap(lct, mlcb, 0);
    wbits(out, p, nlc - 257);
    wbits(out, p + 5, ndc - 1);
    wbits(out, p + 10, nlcc - 4);
    p += 14;
    for (var i = 0; i < nlcc; ++i)
      wbits(out, p + 3 * i, lct[clim[i]]);
    p += 3 * nlcc;
    var lcts = [lclt, lcdt];
    for (var it = 0; it < 2; ++it) {
      var clct = lcts[it];
      for (var i = 0; i < clct.length; ++i) {
        var len = clct[i] & 31;
        wbits(out, p, llm[len]), p += lct[len];
        if (len > 15)
          wbits(out, p, clct[i] >> 5 & 127), p += clct[i] >> 12;
      }
    }
  } else {
    lm = flm, ll = flt, dm = fdm, dl = fdt;
  }
  for (var i = 0; i < li; ++i) {
    var sym = syms[i];
    if (sym > 255) {
      var len = sym >> 18 & 31;
      wbits16(out, p, lm[len + 257]), p += ll[len + 257];
      if (len > 7)
        wbits(out, p, sym >> 23 & 31), p += fleb[len];
      var dst = sym & 31;
      wbits16(out, p, dm[dst]), p += dl[dst];
      if (dst > 3)
        wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
    } else {
      wbits16(out, p, lm[sym]), p += ll[sym];
    }
  }
  wbits16(out, p, lm[256]);
  return p + ll[256];
};
var deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
var et = /* @__PURE__ */ new u8(0);
var dflt = function(dat, lvl, plvl, pre, post, st) {
  var s = st.z == null ? dat.length : st.z;
  var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
  var w = o.subarray(pre, o.length - post);
  var lst = st.l;
  var pos = (st.r || 0) & 7, wi = st.w || 0;
  if (lvl) {
    if (pos)
      w[0] = st.r >> 3;
    var opt = deo[lvl - 1];
    var n = opt >> 13, c = opt & 8191;
    var msk_1 = (1 << plvl) - 1;
    var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
    var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
    var hsh = function(i2) {
      return (dat[i2] ^ dat[i2 + 1] << bs1_1 ^ dat[i2 + 2] << bs2_1) & msk_1;
    };
    var syms = new i32(25e3);
    var lf = new u16(288), df = new u16(32);
    var lc_1 = 0, eb = 0, i = st.i || 0, li = 0, bs = wi;
    for (; i + 2 < s; ++i) {
      var hv = hsh(i);
      var imod = i & 32767, pimod = head[hv];
      prev[imod] = pimod;
      head[hv] = imod;
      if (wi <= i) {
        var rem = s - i;
        if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
          pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i - bs, pos);
          li = lc_1 = eb = 0, bs = i;
          for (var j = 0; j < 286; ++j)
            lf[j] = 0;
          for (var j = 0; j < 30; ++j)
            df[j] = 0;
        }
        var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
        if (rem > 2 && hv == hsh(i - dif)) {
          var maxn = Math.min(n, rem) - 1;
          var maxd = Math.min(32767, i);
          var ml = Math.min(258, rem);
          while (dif <= maxd && --ch_1 && imod != pimod) {
            if (dat[i + l] == dat[i + l - dif]) {
              var nl = 0;
              for (; nl < ml && dat[i + nl] == dat[i + nl - dif]; ++nl)
                ;
              if (nl > l) {
                l = nl, d = dif;
                if (nl > maxn)
                  break;
                var mmd = Math.min(dif, nl - 2);
                var md = 0;
                for (var j = 0; j < mmd; ++j) {
                  var ti = i - dif + j & 32767;
                  var pti = prev[ti];
                  var cd = ti - pti & 32767;
                  if (cd > md)
                    md = cd, pimod = ti;
                }
              }
            }
            imod = pimod, pimod = prev[imod];
            dif += imod - pimod & 32767;
          }
        }
        if (d) {
          syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
          var lin = revfl[l] & 31, din = revfd[d] & 31;
          eb += fleb[lin] + fdeb[din];
          ++lf[257 + lin];
          ++df[din];
          wi = i + l;
          ++lc_1;
        } else {
          syms[li++] = dat[i];
          ++lf[dat[i]];
        }
      }
    }
    for (i = Math.max(i, wi); i < s; ++i) {
      syms[li++] = dat[i];
      ++lf[dat[i]];
    }
    pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i - bs, pos);
    if (!lst) {
      st.r = pos & 7 | w[pos / 8 | 0] << 3;
      pos -= 7;
      st.h = head, st.p = prev, st.i = i;
    }
  } else {
    var z = Math.max(s, wi + lst);
    for (var i = wi; i < z; i += 65535) {
      var e = i + 65535;
      if (e >= s) {
        w[pos / 8 | 0] = lst;
        e = s;
      }
      pos = wfblk(w, pos + 1, dat.subarray(i, e));
    }
    st.i = s;
  }
  return slc(o, 0, pre + shft(pos) + post);
};
var crct = /* @__PURE__ */ function() {
  var t = new Int32Array(256);
  for (var i = 0; i < 256; ++i) {
    var c = i, k = 9;
    while (--k)
      c = (c & 1 && -306674912) ^ c >>> 1;
    t[i] = c;
  }
  return t;
}();
var crc = function() {
  var c = -1;
  return {
    p: function(d) {
      var cr = c;
      for (var i = 0; i < d.length; ++i)
        cr = crct[cr & 255 ^ d[i]] ^ cr >>> 8;
      c = cr;
    },
    d: function() {
      return ~c;
    }
  };
};
var dopt = function(dat, opt, pre, post, st) {
  if (!st) {
    st = { l: 1 };
    if (opt.dictionary) {
      var dict = opt.dictionary.subarray(-32768);
      var newDat = new u8(dict.length + dat.length);
      newDat.set(dict);
      newDat.set(dat, dict.length);
      dat = newDat;
      st.w = dict.length;
    }
  }
  return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
};
var mrg = function(a, b) {
  var o = {};
  for (var k in a)
    o[k] = a[k];
  for (var k in b)
    o[k] = b[k];
  return o;
};
var b2 = function(d, b) {
  return d[b] | d[b + 1] << 8;
};
var b4 = function(d, b) {
  return (d[b] | d[b + 1] << 8 | d[b + 2] << 16 | d[b + 3] << 24) >>> 0;
};
var b8 = function(d, b) {
  return b4(d, b) + b4(d, b + 4) * 4294967296;
};
var wbytes = function(d, b, v) {
  for (; v; ++b)
    d[b] = v, v >>>= 8;
};
var wbytes8 = function(d, b, v) {
  for (; v; ++b)
    v -= d[b] = v % 256, v /= 256;
};
function deflateSync(data, opts) {
  return dopt(data, opts || {}, 0, 0);
}
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
var fltn = function(d, p, t, o) {
  for (var k in d) {
    var val = d[k], n = p + k, op = o;
    if (Array.isArray(val))
      op = mrg(o, val[1]), val = val[0];
    if (ArrayBuffer.isView(val))
      t[n] = [val, op];
    else {
      t[n += "/"] = [new u8(0), op];
      fltn(val, n, t, o);
    }
  }
};
var te = typeof TextEncoder != "undefined" && /* @__PURE__ */ new TextEncoder();
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}
var dutf8 = function(d) {
  for (var r = "", i = 0; ; ) {
    var c = d[i++];
    var eb = (c > 127) + (c > 223) + (c > 239);
    if (i + eb > d.length)
      return { s: r, r: slc(d, i - 1) };
    if (!eb)
      r += String.fromCharCode(c);
    else if (eb == 3) {
      c = ((c & 15) << 18 | (d[i++] & 63) << 12 | (d[i++] & 63) << 6 | d[i++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
    } else if (eb & 1)
      r += String.fromCharCode((c & 31) << 6 | d[i++] & 63);
    else
      r += String.fromCharCode((c & 15) << 12 | (d[i++] & 63) << 6 | d[i++] & 63);
  }
};
function strToU8(str, latin1) {
  if (latin1) {
    var ar_1 = new u8(str.length);
    for (var i = 0; i < str.length; ++i)
      ar_1[i] = str.charCodeAt(i);
    return ar_1;
  }
  if (te)
    return te.encode(str);
  var l = str.length;
  var ar = new u8(str.length + (str.length >> 1));
  var ai = 0;
  var w = function(v) {
    ar[ai++] = v;
  };
  for (var i = 0; i < l; ++i) {
    if (ai + 5 > ar.length) {
      var n = new u8(ai + 8 + (l - i << 1));
      n.set(ar);
      ar = n;
    }
    var c = str.charCodeAt(i);
    if (c < 128 || latin1)
      w(c);
    else if (c < 2048)
      w(192 | c >> 6), w(128 | c & 63);
    else if (c > 55295 && c < 57344)
      c = 65536 + ((c & 1023) << 10) | str.charCodeAt(++i) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
    else
      w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
  }
  return slc(ar, 0, ai);
}
function strFromU8(dat, latin1) {
  if (latin1) {
    var r = "";
    for (var i = 0; i < dat.length; i += 16384)
      r += String.fromCharCode.apply(null, dat.subarray(i, i + 16384));
    return r;
  } else if (td) {
    return td.decode(dat);
  } else {
    var _a2 = dutf8(dat), s = _a2.s, r = _a2.r;
    if (r.length)
      err(8);
    return s;
  }
}
var slzh = function(d, b) {
  return b + 30 + b2(d, b + 26) + b2(d, b + 28);
};
var dzs = function(d, u, c) {
  return u ? strFromU8(d) : c ? c(d) : strFromU8(d, true);
};
var rzd = function(e) {
  return new Date((e >> 25) + 1980, (e >> 21 & 15) - 1, e >> 16 & 31, e >> 11 & 31, e >> 5 & 63, (e & 31) << 1);
};
var zh = function(d, b, c) {
  var fnl = b2(d, b + 28), efl = b2(d, b + 30), fn = dzs(d.subarray(b + 46, b + 46 + fnl), b2(d, b + 8) & 2048, c), es = b + 46 + fnl;
  var _a2 = z64hs(d, es, efl, b4(d, b + 20), b4(d, b + 24), b4(d, b + 42)), sc = _a2[0], su = _a2[1], off = _a2[2];
  return [b2(d, b + 10), rzd(b4(d, b + 12)), sc, su, fn, es + efl + b2(d, b + 32), b4(d, b + 38), off];
};
var z64hs = function(d, b, l, sc, su, off) {
  var nsc = sc == 4294967295, nsu = su == 4294967295, noff = off == 4294967295, e = b + l;
  var nf = nsc + nsu + noff;
  if (nf) {
    for (; b + 4 < e; b += 4 + b2(d, b + 2)) {
      if (b2(d, b) == 1) {
        return [
          nsc ? b8(d, b + 4 + 8 * nsu) : sc,
          nsu ? b8(d, b + 4) : su,
          noff ? b8(d, b + 4 + 8 * (nsu + nsc)) : off,
          1
        ];
      }
    }
  }
  return [sc, su, off, 0];
};
var exfl = function(ex) {
  var le = 0;
  if (ex) {
    for (var k in ex) {
      var l = ex[k].length;
      le += l + 4;
    }
  }
  if (le > 65535)
    err(9);
  return le;
};
var z64es = function(su, sc, lh) {
  return Math.max(su, sc, lh) > 4294967295 ? lh < 0 ? 20 : 28 : 0;
};
var wzh = function(d, b, f, fn, u, c, ce, co) {
  var fl2 = fn.length, col = co && co.length;
  var ex = f.extra, su = f.size;
  if (ex && ex[1])
    err(9);
  wbytes(d, b, ce >= 0 ? 33639248 : 67324752), b += 4;
  if (ce >= 0)
    d[b++] = 20, d[b++] = f.os;
  d[b] = 20, b += 2;
  d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
  d[b++] = f.compression, d[b++] = f.compression >> 8;
  var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
  if (y < 0 || y > 119)
    err(10);
  wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
  if (c >= 0) {
    var z64s = z64es(su, c, ce);
    if (z64s) {
      var z64e = new u8(z64s - 4);
      ex = mrg(ex || {}, { 1: z64e });
      wbytes8(z64e, 0, su);
      wbytes8(z64e, 8, c);
      if (ce >= 0) {
        wbytes8(z64e, 16, ce);
        ce = 4294967295;
      }
      su = c = 4294967295;
    }
    wbytes(d, b, f.crc);
    wbytes(d, b + 4, c);
    wbytes(d, b + 8, su);
  }
  wbytes(d, b + 12, fl2);
  wbytes(d, b + 14, exfl(ex)), b += 16;
  if (ce >= 0) {
    wbytes(d, b, col);
    wbytes(d, b + 6, f.attrs);
    wbytes(d, b + 10, ce), b += 14;
  }
  d.set(fn, b);
  b += fl2;
  for (var k in ex) {
    var exf = ex[k], l = exf.length;
    wbytes(d, b, +k);
    wbytes(d, b + 2, l);
    d.set(exf, b + 4), b += 4 + l;
  }
  if (col)
    d.set(co, b), b += col;
  return b;
};
var zfl = function(c, e) {
  return c > 65535 || e > 4294967295 ? 98 : 22;
};
var wzf = function(o, b, p, c, d, e) {
  if (c > 65535 || e > 4294967295) {
    wbytes(o, b, 101075792);
    o[b + 4] = 44;
    o[b + 12] = o[b + 14] = 45;
    wbytes8(o, b + 24, c);
    wbytes8(o, b + 32, c);
    wbytes8(o, b + 40, d);
    wbytes8(o, b + 48, e);
    wbytes(o, b + 56, 117853008);
    wbytes8(o, b + 64, b + p);
    o[b + 72] = 1;
    c = 65535, d = e = 4294967295, b += 76;
  }
  wbytes(o, b, 101010256);
  wbytes(o, b + 8, c);
  wbytes(o, b + 10, c);
  wbytes(o, b + 12, d);
  wbytes(o, b + 16, e);
};
function zipSync(data, opts) {
  if (!opts)
    opts = {};
  var r = /* @__PURE__ */ Object.create(null);
  var files = [];
  fltn(data, "", r, opts);
  var o = 0;
  var tot = 0;
  for (var fn in r) {
    var _a2 = r[fn], file = _a2[0], p = _a2[1];
    var compression = p.level == 0 ? 0 : 8;
    var f = strToU8(fn), s = f.length;
    var com = p.comment, m = com && strToU8(com), ms = m ? m.length : 0;
    var exl = exfl(p.extra);
    if (s > 65535)
      err(11);
    if (ms > 65535)
      err(15);
    var d = compression ? deflateSync(file, p) : file, l = d.length;
    var c = crc();
    c.p(file);
    files.push(mrg(p, {
      size: file.length,
      crc: c.d(),
      c: d,
      f,
      m,
      u: s != fn.length || m && com.length != ms,
      o,
      compression
    }));
    var linc = 30 + s + exl + z64es(file.length, l, -1) + l;
    tot += linc + 46 + s + exl + z64es(file.length, l, o) + ms;
    o += linc;
  }
  var out = new u8(tot + zfl(files.length, o)), oe = o, cdl = tot - o;
  for (var i = 0; i < files.length; ++i) {
    var f = files[i];
    out.set(f.c, wzh(out, f.o, f, f.f, f.u, f.c.length, -1));
    o = wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m);
  }
  wzf(out, o, 0, files.length, cdl, oe);
  return out;
}
function unzipSync(data, opts) {
  var files = /* @__PURE__ */ Object.create(null);
  var l = data.length;
  var e = l - 22;
  for (; b4(data, e) != 101010256; --e) {
    if (e < 0 || l - e > 65558)
      err(13);
  }
  ;
  var c = b2(data, e + 8);
  var o = b4(data, e + 16);
  if (b4(data, e - 20) == 117853008) {
    var ze = b8(data, e - 12);
    if (b4(data, ze) == 101075792) {
      c = b4(data, ze + 32);
      o = b8(data, ze + 48);
    }
  }
  if (!c)
    return files;
  var fltr = opts && opts.filter;
  var fnd = opts && opts.filenameDecoder;
  for (var i = 0; i < c; ++i) {
    var _a2 = zh(data, o, fnd), c_1 = _a2[0], mtm = _a2[1], sc = _a2[2], su = _a2[3], fn = _a2[4], no = _a2[5], ea = _a2[6], off = _a2[7], b = slzh(data, off);
    o = no;
    if (o > l || b + sc > l || c_1 == 8 && su > sc * 1032)
      err(13);
    if (!fltr || fltr({
      name: fn,
      compression: c_1,
      mtime: mtm,
      attrs: ea,
      size: sc,
      originalSize: su
    })) {
      if (!c_1)
        files[fn] = slc(data, b, b + sc);
      else if (c_1 == 8)
        files[fn] = inflateSync(data.subarray(b, b + sc), { out: new u8(su) });
      else
        err(14, "unknown compression type " + c_1);
    }
  }
  return files;
}

// packages/engine/src/archive.ts
async function extractZip(bytes, target) {
  const entries = unzipSync(bytes);
  await fs4.mkdir(target, { recursive: true });
  for (const [name, data] of Object.entries(entries)) {
    const destination = path5.resolve(target, name);
    if (!destination.startsWith(path5.resolve(target) + path5.sep)) continue;
    if (name.endsWith("/")) {
      await fs4.mkdir(destination, { recursive: true });
      continue;
    }
    await fs4.mkdir(path5.dirname(destination), { recursive: true });
    await fs4.writeFile(destination, data);
  }
}
async function findPackRoot(dir) {
  if (await exists(path5.join(dir, "pack.json"))) return dir;
  if (await exists(path5.join(dir, "styles"))) return dir;
  const entries = await fs4.readdir(dir, { withFileTypes: true });
  const directories = entries.filter((entry) => entry.isDirectory());
  if (directories.length === 1) {
    const nested = path5.join(dir, directories[0]?.name ?? "");
    if (await exists(path5.join(nested, "pack.json"))) return nested;
    if (await exists(path5.join(nested, "styles"))) return nested;
  }
  return dir;
}
async function zipDirectory(dir) {
  const files = {};
  const walk = async (current, prefix) => {
    for (const entry of await fs4.readdir(current, { withFileTypes: true })) {
      const next = path5.join(current, entry.name);
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(next, relative);
      else if (entry.isFile()) files[relative] = new Uint8Array(await fs4.readFile(next));
    }
  };
  await walk(dir, "");
  return zipSync(files, { level: 6 });
}

// apps/server/src/config.ts
import { existsSync as existsSync2, readFileSync } from "node:fs";
import path6 from "node:path";
import { fileURLToPath } from "node:url";
function findRepoRoot(start) {
  let current = start;
  for (let depth = 0; depth < 8; depth += 1) {
    const candidate = path6.join(current, "package.json");
    if (existsSync2(candidate)) {
      try {
        const parsed = JSON.parse(readFileSync(candidate, "utf8"));
        if (parsed.name === "median-studio") return current;
      } catch {
      }
    }
    const parent = path6.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return process.cwd();
}
var here = path6.dirname(fileURLToPath(import.meta.url));
var REPO_ROOT = findRepoRoot(here);
var SERVERLESS = process.env.VERCEL === "1";
var config = {
  port: Number(process.env.PORT ?? 8787),
  /**
   * On a hosted deployment the repo is read-only, so installed packs live next
   * to the project data; the bundled packs are copied there on first boot.
   */
  packsDir: process.env.PACKS_DIR ?? (SERVERLESS ? path6.join(process.env.DATA_DIR ?? "/tmp/median-studio/data", "packs") : path6.join(REPO_ROOT, "packs")),
  bundledPacksDir: path6.join(REPO_ROOT, "packs"),
  dataDir: process.env.DATA_DIR ?? (SERVERLESS ? "/tmp/median-studio/data" : path6.join(REPO_ROOT, "data")),
  webDist: path6.join(REPO_ROOT, "apps/web/dist"),
  proofDefaultSeconds: 15,
  maxUploadBytes: 4 * 1024 * 1024
};
var projectsDir = () => path6.join(config.dataDir, "projects");
var settingsFile = () => path6.join(config.dataDir, "settings.json");

// apps/server/src/routes/packs.ts
function registerPackRoutes(router2) {
  router2.get("/api/packs", async ({ send }) => {
    const packs = await listPacks(config.packsDir);
    send(200, {
      packs: packs.map(({ dir, ...rest }) => rest)
    });
  });
  router2.get("/api/packs/:id", async ({ params, send }) => {
    const pack = await loadPack(path7.join(config.packsDir, params.id ?? ""));
    const { dir, ...rest } = pack;
    send(200, rest);
  });
  router2.get("/api/packs/:id/file", async ({ params, query, res }) => {
    const relative = query.get("path") ?? "";
    const packDir = path7.join(config.packsDir, params.id ?? "");
    const file = resolveInside(packDir, relative);
    const bytes = await fs5.readFile(file).catch(() => null);
    if (!bytes) throw new HttpError(404, "\u0645\u0644\u0641 \u0627\u0644\u062D\u0632\u0645\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
    const type = relative.endsWith(".otf") ? "font/otf" : relative.endsWith(".ttf") ? "font/ttf" : relative.endsWith(".woff2") ? "font/woff2" : relative.endsWith(".woff") ? "font/woff" : relative.endsWith(".mp3") ? "audio/mpeg" : relative.endsWith(".js") ? "text/javascript; charset=utf-8" : relative.endsWith(".md") ? "text/markdown; charset=utf-8" : "application/octet-stream";
    res.writeHead(200, { "content-type": type, "content-length": bytes.length, "cache-control": "public, max-age=600" });
    res.end(bytes);
  });
  router2.get("/api/packs/:id/archive", async ({ params, res }) => {
    const packDir = path7.join(config.packsDir, params.id ?? "");
    if (!await fs5.stat(packDir).catch(() => null)) throw new HttpError(404, "\u0627\u0644\u062D\u0632\u0645\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
    const bytes = await zipDirectory(packDir);
    res.writeHead(200, {
      "content-type": "application/zip",
      "content-length": bytes.length,
      "content-disposition": `attachment; filename="${params.id}.zip"`
    });
    res.end(Buffer.from(bytes));
  });
  router2.post("/api/packs/upload", async ({ query, raw, send }) => {
    const bytes = await raw();
    if (bytes.length === 0) throw new HttpError(400, "\u0627\u0644\u0645\u0644\u0641 \u0641\u0627\u0636\u064A");
    if (bytes.length > 40 * 1024 * 1024) throw new HttpError(413, "\u0627\u0644\u062D\u0632\u0645\u0629 \u0623\u0643\u0628\u0631 \u0645\u0646 40 \u0645\u064A\u062C\u0627");
    const staging = path7.join(config.dataDir, "tmp", `pack-${randomUUID()}`);
    try {
      await extractZip(new Uint8Array(bytes), staging);
      const root = await findPackRoot(staging);
      const pack = await importPack(root, config.packsDir);
      const { dir, ...rest } = pack;
      send(201, rest);
    } catch (error) {
      if (error instanceof PackError) {
        send(422, { error: error.message, issues: error.issues });
        return;
      }
      throw error;
    } finally {
      await fs5.rm(staging, { recursive: true, force: true });
    }
  });
  router2.post("/api/packs/create", async ({ body, send }) => {
    const input = await body();
    const name = (input.name ?? "").trim();
    if (!name) throw new HttpError(400, "\u0627\u0633\u0645 \u0627\u0644\u0633\u062A\u0627\u064A\u0644 \u0645\u0637\u0644\u0648\u0628");
    const canvas = {
      width: Math.round(input.canvas?.width ?? 1080),
      height: Math.round(input.canvas?.height ?? 1920),
      fps: Math.round(input.canvas?.fps ?? 30)
    };
    if (canvas.width <= 0 || canvas.height <= 0 || canvas.fps <= 0) throw new HttpError(400, "\u0645\u0642\u0627\u0633 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D");
    const hex = (value, fallback) => /^#[0-9a-fA-F]{6}$/.test(value ?? "") ? value.toLowerCase() : fallback;
    const colors = {
      accent: hex(input.colors?.accent, "#3CA9FF"),
      paper: hex(input.colors?.paper, "#FFFFFF"),
      ink: hex(input.colors?.ink, "#0B0F14")
    };
    const heroPx = Math.min(canvas.width * 0.2, Math.max(canvas.width * 0.04, Math.round(input.heroPx ?? canvas.width * 0.088)));
    const entrySec = Math.min(2, Math.max(0.05, Number(input.entrySec ?? 0.3)));
    const id = `studio-${randomUUID().slice(0, 8)}`;
    const dir = path7.join(config.packsDir, id);
    const specPath = `styles/${id}.md`;
    const constantsPath = `styles/${id}.constants.js`;
    const safeName = (value) => path7.basename(value ?? "").replace(/[^\w.\-]+/g, "-").replace(/^-+/, "") || "asset.bin";
    const fonts = [];
    const sfx = [];
    await fs5.mkdir(path7.join(dir, "styles"), { recursive: true });
    await fs5.mkdir(path7.join(dir, "fonts"), { recursive: true });
    await fs5.mkdir(path7.join(dir, "assets", "sfx"), { recursive: true });
    for (const font of input.fonts ?? []) {
      if (!font.data) continue;
      const filename = safeName(font.filename);
      if (!/\.(otf|ttf|woff2?)$/i.test(filename)) continue;
      await fs5.writeFile(path7.join(dir, "fonts", filename), Buffer.from(font.data, "base64"));
      fonts.push(`fonts/${filename}`);
    }
    for (const effect of input.sfx ?? []) {
      if (!effect.data) continue;
      const filename = safeName(effect.filename);
      if (!/\.(mp3|wav|m4a|ogg)$/i.test(filename)) continue;
      await fs5.writeFile(path7.join(dir, "assets", "sfx", filename), Buffer.from(effect.data, "base64"));
      sfx.push(`assets/sfx/${filename}`);
    }
    const constants = `// Generated by Median Studio \u2014 the values this pack renders with.
window.STYLE = {
  styleName: ${JSON.stringify(name)},
  palette: {
    accent: ${JSON.stringify(colors.accent)},
    paper: ${JSON.stringify(colors.paper)},
    ink: ${JSON.stringify(colors.ink)},
  },
  heroPx: ${heroPx},
  entrySecMin: ${entrySec},
};
`;
    await fs5.writeFile(path7.join(dir, constantsPath), constants);
    const spec = `# \u0633\u062A\u0627\u064A\u0644 ${name}

## \u0661. \u0627\u0644\u0647\u0648\u064A\u0629
\u0633\u062A\u0627\u064A\u0644 \u0623\u064F\u0646\u0634\u0626 \u062F\u0627\u062E\u0644 \u0645\u064A\u062F\u064A\u0627\u0646 \u0633\u062A\u0648\u062F\u064A\u0648 \u0645\u0646 \u0642\u064A\u0645 \u0645\u062E\u062A\u0627\u0631\u0629\u060C \u0644\u0627 \u0645\u0642\u0627\u0633\u0627\u064B \u0645\u0646 \u0645\u0631\u062C\u0639 \u0628\u0635\u0631\u064A.

## \u0662. \u0627\u0644\u0644\u0648\u062D\u0629
- \u062E\u0644\u0641\u064A\u0629: ${colors.paper}
- \u062D\u0628\u0631: ${colors.ink}
- \u0644\u0648\u0646 \u0645\u0645\u064A\u0632: ${colors.accent}

## \u0663. \u0627\u0644\u0645\u0642\u0627\u0633
${canvas.width}\xD7${canvas.height} \u0628\u0645\u0639\u062F\u0644 ${canvas.fps} \u0625\u0637\u0627\u0631\u0627\u064B \u0641\u064A \u0627\u0644\u062B\u0627\u0646\u064A\u0629.

## \u0664. \u0627\u0644\u0637\u0628\u0627\u0639\u0629
\u0645\u0642\u0627\u0633 \u0627\u0644\u0639\u0646\u0648\u0627\u0646 ${heroPx} \u0628\u0643\u0633\u0644 (${(heroPx / canvas.width).toFixed(3)} \u0645\u0646 \u0627\u0644\u0639\u0631\u0636).
${fonts.length > 0 ? `\u0627\u0644\u062E\u0637\u0648\u0637: ${fonts.join(", ")}` : "\u0628\u0644\u0627 \u062E\u0637 \u0645\u0631\u0641\u0648\u0639 \u2014 \u064A\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0627\u0633\u062A\u0648\u062F\u064A\u0648 \u062E\u0637 \u0627\u0644\u0647\u0648\u064A\u0629."}

## \u0665. \u0627\u0644\u062D\u0631\u0643\u0629
\u0645\u062F\u0629 \u0627\u0644\u062F\u062E\u0648\u0644 \u0627\u0644\u062F\u0646\u064A\u0627 ${entrySec} \u062B\u0627\u0646\u064A\u0629.

## \u0666. \u0627\u0644\u0635\u0648\u062A
${sfx.length > 0 ? `\u0627\u0644\u0645\u0624\u062B\u0631\u0627\u062A: ${sfx.join(", ")}` : "\u0628\u0644\u0627 \u0645\u0624\u062B\u0631\u0627\u062A \u0645\u0631\u0641\u0648\u0639\u0629."}

## \u0667. \u0645\u0627 \u0644\u0627 \u064A\u0641\u0639\u0644\u0647
\u0644\u0627 \u064A\u0637\u0627\u0628\u0642 \u0641\u064A\u0644\u0645\u0627\u064B \u0645\u0631\u062C\u0639\u064A\u0627\u064B\u061B \u0642\u064A\u0645\u0647 \u0645\u062E\u062A\u0627\u0631\u0629 \u0644\u0627 \u0645\u0642\u0627\u0633\u0629.
`;
    await fs5.writeFile(path7.join(dir, specPath), spec);
    const manifest = {
      formatVersion: 1,
      id,
      name,
      version: "1.0.0",
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      style: { name: id, specPath, constantsPath },
      canvas,
      engine: { stagePath: "", renderPath: "", audioPath: "" },
      mounts: [],
      fonts,
      assets: { sfx, brand: [], audio: [] },
      examples: [],
      capabilities: { canvasRenderer: true },
      notes: "\u0623\u064F\u0646\u0634\u0626 \u0645\u0646 \u0648\u0627\u062C\u0647\u0629 \u0645\u064A\u062F\u064A\u0627\u0646 \u0633\u062A\u0648\u062F\u064A\u0648."
    };
    await fs5.writeFile(path7.join(dir, "pack.json"), `${JSON.stringify(manifest, null, 2)}
`);
    const pack = await loadPack(dir);
    const { dir: _dir, ...rest } = pack;
    send(201, rest);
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
import path9 from "node:path";

// apps/server/src/store.ts
import { promises as fs6 } from "node:fs";
import path8 from "node:path";
import { randomUUID as randomUUID2 } from "node:crypto";

// apps/server/src/db.ts
function dbConfig() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_KEY?.trim();
  return url && key ? { url, key } : null;
}
var dbEnabled = () => dbConfig() !== null;
async function call(path12, init = {}) {
  const cfg = dbConfig();
  if (!cfg) throw new Error("database is not configured");
  const headers = {
    apikey: cfg.key,
    authorization: `Bearer ${cfg.key}`,
    "content-type": "application/json",
    ...init.prefer ? { prefer: init.prefer } : {}
  };
  const response = await fetch(`${cfg.url}/rest/v1/${path12}`, { ...init, headers });
  const text = await response.text();
  if (!response.ok) throw new Error(`supabase ${response.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}
async function selectOne(table, filter) {
  const rows = await call(`${table}?${filter}&limit=1`);
  const row = rows?.[0];
  return row ? row.data ?? null : null;
}
async function upsert(table, row, onConflict) {
  await call(`${table}?on_conflict=${onConflict}`, {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: JSON.stringify(row)
  });
}
async function remove(table, filter) {
  await call(`${table}?${filter}`, { method: "DELETE", prefer: "return=minimal" });
}
var eq = (value) => `eq.${encodeURIComponent(value)}`;
async function dbGetDoc(table, projectId) {
  return selectOne(table, `project_id=${eq(projectId)}`);
}
async function dbPutDoc(table, projectId, data) {
  await upsert(
    table,
    { project_id: projectId, data, updated_at: (/* @__PURE__ */ new Date()).toISOString() },
    "project_id"
  );
}
async function dbDeleteDoc(table, projectId) {
  await remove(table, `project_id=${eq(projectId)}`);
}
async function dbListDocs(table) {
  const rows = await call(`${table}?select=project_id,data`);
  return (rows ?? []).map((row) => ({ project_id: String(row.project_id), data: row.data }));
}
async function dbPutSource(projectId, row) {
  await upsert(
    "ms_sources",
    {
      project_id: projectId,
      kind: row.kind,
      filename: row.filename,
      mime: row.mime,
      data: row.data,
      bytes: row.bytes,
      added_at: row.added_at
    },
    "project_id,kind"
  );
}
async function dbGetSource(projectId, kind) {
  const rows = await call(`ms_sources?project_id=${eq(projectId)}&kind=${eq(kind)}&limit=1`);
  const row = rows?.[0];
  if (!row) return null;
  return {
    kind: String(row.kind),
    filename: String(row.filename),
    mime: String(row.mime),
    data: String(row.data),
    bytes: Number(row.bytes),
    added_at: String(row.added_at)
  };
}
async function dbDeleteSources(projectId) {
  await remove("ms_sources", `project_id=${eq(projectId)}`);
}
async function dbGetSetting(key) {
  const rows = await call(`ms_settings?key=${eq(key)}&limit=1`);
  return rows?.[0] ? rows[0].data ?? null : null;
}
async function dbPutSetting(key, data) {
  await upsert("ms_settings", { key, data, updated_at: (/* @__PURE__ */ new Date()).toISOString() }, "key");
}

// apps/server/src/store.ts
var T_PROJECTS = "ms_projects";
var T_SHEETS = "ms_sheets";
var T_TRANSCRIPTS = "ms_transcripts";
var T_SETTINGS = "studio";
async function saveMeta(meta) {
  if (dbEnabled()) {
    await dbPutDoc(T_PROJECTS, meta.id, meta);
    return;
  }
  await writeJson(path8.join(projectPath(meta.id), META), meta);
}
var META = "project.json";
var SHEET = "sheet/director-sheet.json";
var projectPath = (id) => path8.join(projectsDir(), id);
async function ensureDataDirs() {
  await fs6.mkdir(projectsDir(), { recursive: true });
}
async function listProjects() {
  if (dbEnabled()) {
    const [metas, sheets] = await Promise.all([
      dbListDocs(T_PROJECTS),
      dbListDocs(T_SHEETS)
    ]);
    const counts = new Map(sheets.map((row) => [row.project_id, row.data?.scenes?.length ?? 0]));
    return metas.map((row) => ({ ...row.data, sceneCount: counts.get(row.project_id) ?? 0 })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  await ensureDataDirs();
  const entries = await fs6.readdir(projectsDir(), { withFileTypes: true });
  const projects = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const meta = await readJson(path8.join(projectPath(entry.name), META));
      const sheet = await readSheetOrNull(entry.name);
      projects.push({ ...meta, sceneCount: sheet?.scenes.length ?? 0 });
    } catch {
    }
  }
  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
async function getProject(id) {
  try {
    if (dbEnabled()) {
      const meta = await dbGetDoc(T_PROJECTS, id);
      if (meta) return meta;
      throw new Error("missing");
    }
    return await readJson(path8.join(projectPath(id), META));
  } catch {
    throw new HttpError(404, `project not found: ${id}`);
  }
}
async function createProject(input) {
  const id = randomUUID2();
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
  if (!dbEnabled()) {
    const dir = projectPath(id);
    for (const sub of ["source", "sheet", "renders", "exports", "work"]) {
      await fs6.mkdir(path8.join(dir, sub), { recursive: true });
    }
  }
  await saveMeta(meta);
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
  await saveMeta(next);
  return next;
}
async function deleteProject(id) {
  if (dbEnabled()) {
    await Promise.all([
      dbDeleteDoc(T_PROJECTS, id),
      dbDeleteDoc(T_SHEETS, id),
      dbDeleteDoc(T_TRANSCRIPTS, id),
      dbDeleteSources(id)
    ]);
    return;
  }
  await fs6.rm(projectPath(id), { recursive: true, force: true });
}
async function saveSource(id, kind, filename, bytes) {
  const meta = await getProject(id);
  const safeName = path8.basename(filename).replace(/[^\w.\-\u0600-\u06FF]+/g, "-");
  const addedAt = (/* @__PURE__ */ new Date()).toISOString();
  const asset = { kind, filename: safeName, bytes: bytes.length, addedAt };
  if (dbEnabled()) {
    await dbPutSource(id, {
      kind,
      filename: safeName,
      mime: mimeFor(safeName),
      data: bytes.toString("base64"),
      bytes: bytes.length,
      added_at: addedAt
    });
  } else {
    const dir = path8.join(projectPath(id), "source");
    await fs6.mkdir(dir, { recursive: true });
    await fs6.writeFile(path8.join(dir, `${kind}-${safeName}`), bytes);
  }
  const sources = [...meta.sources.filter((source) => source.kind !== kind), asset];
  const status = sources.some((source) => source.kind === "voiceover") ? "source_ready" : meta.status;
  const next = { ...meta, sources, status, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  await saveMeta(next);
  return next;
}
async function readSheetOrNull(id) {
  if (dbEnabled()) return dbGetDoc(T_SHEETS, id);
  try {
    return await readJson(path8.join(projectPath(id), SHEET));
  } catch {
    return null;
  }
}
async function writeSheet(id, sheet) {
  const meta = await getProject(id);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const next = { ...sheet, updatedAt: now };
  if (dbEnabled()) await dbPutDoc(T_SHEETS, id, next);
  else await writeJson(path8.join(projectPath(id), SHEET), next);
  const status = meta.status === "draft" ? "sheet_ready" : meta.status;
  await saveMeta({ ...meta, sheetVersion: next.version, status, updatedAt: now });
  return next;
}
var TRANSCRIPT = "work/transcript.json";
async function readTranscript(id) {
  if (dbEnabled()) return dbGetDoc(T_TRANSCRIPTS, id);
  try {
    return await readJson(path8.join(projectPath(id), TRANSCRIPT));
  } catch {
    return null;
  }
}
async function writeTranscript(id, value) {
  if (dbEnabled()) await dbPutDoc(T_TRANSCRIPTS, id, value);
  else await writeJson(path8.join(projectPath(id), TRANSCRIPT), value);
  const meta = await getProject(id);
  await saveMeta({
    ...meta,
    transcript: { wordCount: value.words.length, model: value.model, createdAt: value.createdAt },
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  });
  return value;
}
var MIME_BY_EXT = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".pdf": "application/pdf",
  ".json": "application/json"
};
var mimeFor = (name) => MIME_BY_EXT[path8.extname(name).toLowerCase()] ?? "application/octet-stream";
async function readSource(id, kind) {
  if (dbEnabled()) {
    const row = await dbGetSource(id, kind);
    if (!row) return null;
    return { bytes: Buffer.from(row.data, "base64"), mime: row.mime || mimeFor(row.filename), filename: row.filename };
  }
  const file = await sourcePath(id, kind);
  if (!file) return null;
  return { bytes: await fs6.readFile(file), mime: mimeFor(file), filename: path8.basename(file) };
}
async function sourcePath(id, kind) {
  const dir = path8.join(projectPath(id), "source");
  try {
    const files = await fs6.readdir(dir);
    const match = files.find((name) => name.startsWith(`${kind}-`));
    return match ? path8.join(dir, match) : null;
  } catch {
    return null;
  }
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
  if (dbEnabled()) return await dbGetSetting(T_SETTINGS) ?? defaultSettings;
  try {
    return await readJson(settingsFile());
  } catch {
    return defaultSettings;
  }
}
async function writeSettings(next) {
  if (dbEnabled()) await dbPutSetting(T_SETTINGS, next);
  else await writeJson(settingsFile(), next);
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
    const canvas = input.canvas && input.canvas.width > 0 && input.canvas.height > 0 ? { width: Math.round(input.canvas.width), height: Math.round(input.canvas.height), fps: pack.canvas.fps } : pack.canvas;
    const project = await createProject({
      name: input.name ?? "",
      packId: pack.id,
      packVersion: pack.version,
      canvas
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
    const pack = await loadPack(path9.join(config.packsDir, project.packId));
    const mode = (query.get("mode") ?? "proof") === "full" ? "full" : "proof";
    const sheet = await readSheetOrNull(id);
    const durationSec = sheet?.scenes.at(-1)?.endSec ?? config.proofDefaultSeconds;
    const plan = buildRenderPlan({
      pack,
      project,
      mode,
      runDir: path9.join(projectDir(id), "work", "run"),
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
  "local-whisper": "",
  gemini: "GEMINI_API_KEY"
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

// apps/server/src/routes/ai.ts
import path10 from "node:path";
import { promises as fs7 } from "node:fs";
function modelConfig(ctx) {
  const headerKey = ctx.req.headers["x-model-key"];
  const headerModel = ctx.req.headers["x-model-name"];
  const apiKey = typeof headerKey === "string" && headerKey.trim() || process.env.GEMINI_API_KEY || "";
  const model = typeof headerModel === "string" && headerModel.trim() || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  if (!apiKey) throw new HttpError(412, "\u0644\u0627 \u064A\u0648\u062C\u062F \u0645\u0641\u062A\u0627\u062D \u0646\u0645\u0648\u0630\u062C. \u0623\u0636\u0650\u0641\u0647 \u0645\u0646 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u2190 \u0627\u0644\u0646\u0645\u0627\u0630\u062C.");
  return { apiKey, model };
}
function registerAiRoutes(router2) {
  router2.get("/api/projects/:id/source/:kind", async ({ params, res }) => {
    const source = await readSource(params.id ?? "", params.kind ?? "voiceover");
    if (!source) throw new HttpError(404, "\u0644\u0627 \u064A\u0648\u062C\u062F \u0645\u0644\u0641 \u0645\u0631\u0641\u0648\u0639 \u0645\u0646 \u0647\u0630\u0627 \u0627\u0644\u0646\u0648\u0639");
    const bytes = source.bytes;
    res.writeHead(200, {
      "content-type": source.mime,
      "content-length": bytes.length,
      "cache-control": "no-store"
    });
    res.end(bytes);
  });
  router2.get("/api/projects/:id/transcript", async ({ params, send }) => {
    send(200, { transcript: await readTranscript(params.id ?? "") });
  });
  router2.post("/api/projects/:id/transcribe", async (ctx) => {
    const { params, send } = ctx;
    const id = params.id ?? "";
    const source = await readSource(id, "voiceover");
    if (!source) throw new HttpError(409, "\u0627\u0631\u0641\u0639 \u0627\u0644\u062A\u0639\u0644\u064A\u0642 \u0627\u0644\u0635\u0648\u062A\u064A \u0623\u0648\u0644\u0627\u064B");
    const model = modelConfig(ctx);
    const audio = source.bytes;
    try {
      const result = await transcribeAudio(model, audio, source.mime);
      const stored = await writeTranscript(id, {
        transcript: result.transcript,
        words: result.words,
        model: model.model,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
      send(200, stored);
    } catch (error) {
      if (error instanceof ModelError) throw new HttpError(error.status === 400 ? 400 : 502, error.message);
      throw error;
    }
  });
  router2.post("/api/projects/:id/sheet/generate", async (ctx) => {
    const { params, send } = ctx;
    const id = params.id ?? "";
    const model = modelConfig(ctx);
    const transcript = await readTranscript(id);
    if (!transcript) throw new HttpError(409, "\u0641\u0631\u0651\u063A \u0627\u0644\u0635\u0648\u062A \u0623\u0648\u0644\u0627\u064B \u2014 \u0627\u0644\u0648\u0631\u0642\u0629 \u062A\u064F\u0628\u0646\u0649 \u0645\u0646 \u0643\u0644\u0645\u0627\u062A\u0647");
    const project = await getProject(id);
    const pack = await loadPack(path10.join(config.packsDir, project.packId));
    const constantsFile = path10.join(pack.dir, pack.style.constantsPath);
    const constantsSource = await fs7.readFile(constantsFile, "utf8").catch(() => "");
    const palette = extractPalette(constantsSource);
    const durationSec = transcript.words.at(-1)?.endSec ?? 0;
    try {
      const sheet = await generateSheet(model, {
        words: transcript.words,
        transcript: transcript.transcript,
        durationSec,
        pack,
        palette: palette.length > 0 ? palette : ["#3CA9FF", "#0078D6", "#005BA3"],
        sfxFiles: pack.assets.sfx.map((file) => path10.basename(file))
      });
      const saved = await writeSheet(id, sheet);
      send(200, { sheet: saved, issues: validateSheet(saved) });
    } catch (error) {
      if (error instanceof ModelError) throw new HttpError(502, error.message);
      throw error;
    }
  });
  router2.get("/api/models", async ({ send }) => {
    send(200, {
      providers: [
        {
          id: "gemini",
          name: "Google Gemini",
          models: ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash"],
          tasks: ["transcribe", "sheet"],
          keyEnv: "GEMINI_API_KEY",
          keyConfigured: Boolean(process.env.GEMINI_API_KEY),
          keyUrl: "https://aistudio.google.com/apikey"
        }
      ]
    });
  });
  router2.get("/api/projects/:id/sheet/current", async ({ params, send }) => {
    send(200, { sheet: await readSheetOrNull(params.id ?? "") });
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
      if (!pack) {
        seeding = null;
        return;
      }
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

// apps/server/src/packs-boot.ts
import { promises as fs8 } from "node:fs";
import path11 from "node:path";
async function seedBundledPacks() {
  if (config.packsDir === config.bundledPacksDir) return;
  if (!await exists(config.bundledPacksDir)) return;
  await fs8.mkdir(config.packsDir, { recursive: true });
  const entries = await fs8.readdir(config.bundledPacksDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const target = path11.join(config.packsDir, entry.name);
    if (await exists(target)) continue;
    await fs8.cp(path11.join(config.bundledPacksDir, entry.name), target, { recursive: true, dereference: true });
  }
}

// apps/server/src/lambda.ts
process.env.DATA_DIR ??= "/tmp/median-studio/data";
process.env.PACKS_DIR ??= `${process.cwd()}/packs`;
var router = new Router();
router.get("/api/health", ({ send }) => send(200, { ok: true, service: "median-studio", version: "0.1.0" }));
registerPackRoutes(router);
registerProjectRoutes(router);
registerSettingsRoutes(router);
registerAiRoutes(router);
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
  await seedBundledPacks();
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
