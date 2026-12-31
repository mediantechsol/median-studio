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
import path9 from "node:path";
import { promises as fs8 } from "node:fs";
import { randomUUID as randomUUID2 } from "node:crypto";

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
  const walk2 = async (current) => {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const next = path.join(current, entry.name);
      if (entry.isDirectory()) await walk2(next);
      else if (entry.isFile()) {
        const stat = await fs.stat(next);
        sizeBytes += stat.size;
        fileCount += 1;
      }
    }
  };
  await walk2(dir);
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
  const need = (code, message, path15) => {
    issues.push(path15 === void 0 ? { code, message } : { code, message, path: path15 });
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
  for (const [field, path15] of required) {
    if (!path15) need("pack.missing-field", `${field} is required`, field);
    else if (!exists2(path15)) need("pack.missing-file", `${field} points at a missing file`, path15);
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
  const sorted = [...sheet.scenes].sort((a2, b3) => a2.index - b3.index);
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
  return packs.sort((a2, b3) => a2.name.localeCompare(b3.name, "ar"));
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
  const h2 = /height:\s*(\d+)px/.exec(html)?.[1];
  return {
    width: w ? Number(w) : fallback.width,
    height: h2 ? Number(h2) : fallback.height,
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
  const walk2 = async (relative) => {
    const full = path2.join(pack.dir, relative);
    const entries = await fs2.readdir(full, { withFileTypes: true });
    for (const entry of entries) {
      const next = path2.posix.join(relative, entry.name);
      if (entry.isDirectory()) await walk2(next);
      else rows.push(`| \`${next}\` | ${(await fs2.stat(path2.join(pack.dir, next))).size} |`);
    }
  };
  await walk2(".");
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
var REFERENCE_SCHEMA = {
  type: "object",
  properties: {
    liveliness: { type: "string" },
    transitions: { type: "string" },
    objectCeiling: { type: "string" },
    text: { type: "string" },
    physics: { type: "array", items: { type: "string" } },
    audio: { type: "string" },
    delivery: { type: "string" }
  },
  required: ["liveliness", "transitions", "objectCeiling", "text", "physics", "audio", "delivery"]
};
async function readReferenceStyle(config2, measurement, frames) {
  const brief = `\u0642\u064A\u0627\u0633\u0627\u062A \u0628\u0627\u0644\u0643\u0648\u062F \u0644\u0647\u0630\u0627 \u0627\u0644\u0645\u0631\u062C\u0639:
- \u0627\u0644\u0645\u062F\u0629 ${measurement.durationSec.toFixed(2)} \u062B\u0627\u0646\u064A\u0629\u060C ${measurement.width}\xD7${measurement.height}.
- \u0627\u0644\u0642\u0637\u0639\u0627\u062A: ${measurement.cutCount} \u0642\u0637\u0639 \u062D\u0627\u062F\u060C ${measurement.dissolveCount} \u0630\u0648\u0628\u0627\u0646\u060C ${measurement.fadeCount} \u062A\u0639\u062A\u064A\u0645.
- \u062D\u0631\u0643\u0629 \u0627\u0644\u0628\u0643\u0633\u0644: ${(measurement.movingPixelRatio * 100).toFixed(1)}% \u0645\u0646 \u0627\u0644\u0628\u0643\u0633\u0644\u0627\u062A \u062A\u062A\u063A\u064A\u0631 \u0628\u064A\u0646 \u0627\u0644\u0625\u0637\u0627\u0631\u0627\u062A\u060C \u0637\u0627\u0642\u0629 \u0627\u0644\u062D\u0631\u0643\u0629 ${measurement.motionEnergy.toFixed(2)} \u0645\u0646 \u0662\u0665\u0665\u060C \u0648\u0646\u0633\u0628\u0629 \u0627\u0644\u0625\u0637\u0627\u0631\u0627\u062A \u0627\u0644\u0633\u0627\u0643\u0646\u0629 ${(measurement.staticRatio * 100).toFixed(0)}%.
- \u0627\u0644\u062E\u0644\u0641\u064A\u0629 ${measurement.background}\u060C \u0627\u0644\u0644\u0648\u0646 \u0627\u0644\u0642\u0648\u064A ${measurement.strong}\u060C \u0644\u0648\u062D\u0629 ${measurement.palette.slice(0, 6).join(", ")}.
- \u0627\u0644\u0633\u0637\u062D: \u0645\u0633\u0637\u0651\u062D ${(measurement.flatRatio * 100).toFixed(0)}%\u060C \u0628\u0631\u064A\u0642 ${(measurement.specularRatio * 100).toFixed(1)}%\u060C \u0648\u0627\u0644\u062D\u0643\u0645 ${measurement.objectVerdict}.`;
  const parts = [
    {
      text: `\u0623\u0646\u062A \u062A\u0642\u0631\u0623 \u0633\u062A\u0627\u064A\u0644 \u0641\u064A\u0644\u0645 \u0645\u0631\u062C\u0639\u064A \u0645\u0646 \u0625\u0637\u0627\u0631\u0627\u062A \u0645\u0623\u062E\u0648\u0630\u0629 \u0645\u0646\u0647 \u0648\u0645\u0646 \u0642\u064A\u0627\u0633\u0627\u062A \u0643\u0648\u062F. \u0623\u062C\u0628 \u0628\u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0641\u0642\u0637.
\u0627\u0643\u062A\u0628 \u0645\u0627 \u062A\u0631\u0627\u0647 \u0641\u064A \u0627\u0644\u0625\u0637\u0627\u0631\u0627\u062A \u0646\u0641\u0633\u0647\u0627. \u0645\u0645\u0646\u0648\u0639 \u0630\u0643\u0631 \u0645\u0648\u0636\u0648\u0639 \u0627\u0644\u0641\u064A\u0644\u0645 \u0623\u0648 \u0623\u064A \u0646\u0635 \u0623\u0648 \u0627\u0633\u0645 \u0638\u0627\u0647\u0631 \u0641\u064A\u0647\u061B \u0627\u0644\u0642\u0627\u0631\u0626 \u0644\u0627 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0639\u0631\u0641 \u0639\u0646 \u0645\u0627\u0630\u0627 \u0643\u0627\u0646 \u0627\u0644\u0641\u064A\u0644\u0645.
${brief}

\u0627\u0645\u0644\u0623:
- liveliness: \u0647\u0644 \u0627\u0644\u062E\u0644\u0641\u064A\u0629 \u0633\u0627\u0643\u0646\u0629 \u0623\u0645 \u0641\u064A\u0647\u0627 \u0639\u0646\u0627\u0635\u0631 \u062D\u064A\u0651\u0629\u061F \u0645\u0627 \u0646\u0648\u0639\u0647\u0627 (\u0623\u0642\u0648\u0627\u0633/\u0647\u0627\u0644\u0627\u062A/\u062C\u0632\u064A\u0626\u0627\u062A/\u0636\u062C\u064A\u062C/\u062A\u062F\u0631\u0651\u062C \u0645\u062A\u062D\u0631\u0643)\u060C \u0633\u0631\u0639\u062A\u0647\u0627\u060C \u0634\u0641\u0627\u0641\u064A\u062A\u0647\u0627\u060C \u0648\u0647\u0644 \u062A\u0633\u062A\u0645\u0631 \u0639\u0628\u0631 \u0627\u0644\u0642\u0637\u0639. \u0625\u0646 \u0643\u0627\u0646\u062A \u0633\u0627\u0643\u0646\u0629 \u0627\u0643\u062A\u0628 \xAB\u0633\u0627\u0643\u0646\u0629\xBB \u0635\u0631\u0627\u062D\u0629.
- transitions: \u0635\u0646\u0651\u0641 \u0627\u0644\u0627\u0646\u062A\u0642\u0627\u0644\u0627\u062A \u0648\u0645\u062F\u062F\u0647\u0627 \u0648\u0645\u0648\u0627\u0636\u0639\u0647\u0627 \u0628\u0627\u0644\u0646\u0633\u0628\u0629 \u0644\u0628\u0646\u064A\u0629 \u0627\u0644\u0641\u064A\u0644\u0645.
- objectCeiling: \u0635\u0646\u0651\u0641 \u0627\u0644\u0623\u062C\u0633\u0627\u0645: \u0645\u0633\u0637\u0651\u062D\u060C \u0623\u0648 \u0645\u062A\u062F\u0631\u0651\u062C-\u0644\u0627\u0645\u0639\u060C \u0623\u0648 \u062B\u0644\u0627\u062B\u064A \u0627\u0644\u0623\u0628\u0639\u0627\u062F \u062D\u0642\u064A\u0642\u064A\u060C \u0648\u0623\u064A\u0646 \u064A\u0638\u0647\u0631 \u0643\u0644 \u0646\u0648\u0639.
- text: \u0645\u0642\u0627\u0633\u0627\u062A \u0627\u0644\u0646\u0635\u0648\u0635 \u0648\u0648\u0632\u0646\u0647\u0627 \u0648\u0622\u0644\u064A\u0629 \u062F\u062E\u0648\u0644\u0647\u0627 \u0648\u062E\u0631\u0648\u062C\u0647\u0627 \u0643\u0645\u0627 \u062A\u0631\u0627\u0647\u0627.
- physics: \u062B\u0644\u0627\u062B \u0639\u0627\u0626\u0644\u0627\u062A \u062D\u0631\u0643\u0629 \u0645\u062E\u062A\u0644\u0641\u0629 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644\u060C \u0644\u0643\u0644 \u0648\u0627\u062D\u062F\u0629 \u0633\u0644\u0648\u0643\u0647\u0627 \u0648\u0645\u062F\u0627\u0647\u0627 \u0648\u0627\u0631\u062A\u062F\u0627\u062F\u0647\u0627.
- audio: \u0645\u0627 \u064A\u0648\u062D\u064A \u0628\u0647 \u0627\u0644\u0641\u064A\u0644\u0645 \u0635\u0648\u062A\u064A\u0627\u064B (\u0643\u062B\u0627\u0641\u0629\u060C \u0646\u0628\u0636\u060C \u0641\u062C\u0648\u0627\u062A). \u0627\u0643\u062A\u0628 \xAB\u0644\u0645 \u064A\u064F\u062D\u0644\u064E\u0651\u0644 \u0627\u0644\u0635\u0648\u062A \u0628\u0627\u0644\u0643\u0648\u062F\xBB \u0641\u064A \u0622\u062E\u0631 \u0627\u0644\u062C\u0645\u0644\u0629.
- delivery: \u0639\u062F\u062F \u0627\u0644\u0642\u0637\u0639 \u0627\u0644\u062D\u0627\u062F \u0645\u0642\u0627\u0628\u0644 \u0627\u0644\u0630\u0648\u0628\u0627\u0646\u060C \u0648\u0645\u062F\u0629 \u0627\u0644\u062B\u0628\u0627\u062A \u0627\u0644\u062E\u062A\u0627\u0645\u064A.`
    },
    ...frames.map((frame) => ({ inline_data: { mime_type: frame.mimeType, data: frame.data } }))
  ];
  const text = await callGemini(config2, parts, REFERENCE_SCHEMA, 0.2);
  return JSON.parse(text);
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
  var b3 = new u16(31);
  for (var i = 0; i < 31; ++i) {
    b3[i] = start += 1 << eb[i - 1];
  }
  var r = new i32(b3[30]);
  for (var i = 1; i < 30; ++i) {
    for (var j = b3[i]; j < b3[i + 1]; ++j) {
      r[j] = j - b3[i] << 5 | i;
    }
  }
  return { b: b3, r };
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
  x2 = (i & 43690) >> 1 | (i & 21845) << 1;
  x2 = (x2 & 52428) >> 2 | (x2 & 13107) << 2;
  x2 = (x2 & 61680) >> 4 | (x2 & 3855) << 4;
  rev[i] = ((x2 & 65280) >> 8 | (x2 & 255) << 8) >> 1;
}
var x2;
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
        var v2 = le[cd[i] - 1]++ << r_1;
        for (var m = v2 | (1 << r_1) - 1; v2 <= m; ++v2) {
          co[rev[v2] >> rvb] = sv;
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
var max = function(a2) {
  var m = a2[0];
  for (var i = 1; i < a2.length; ++i) {
    if (a2[i] > m)
      m = a2[i];
  }
  return m;
};
var bits = function(d2, p, m) {
  var o = p / 8 | 0;
  return (d2[o] | d2[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d2, p) {
  var o = p / 8 | 0;
  return (d2[o] | d2[o + 1] << 8 | d2[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v2, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v2.length)
    e = v2.length;
  return new u8(v2.subarray(s, e));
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
var err = function(ind, msg, nt2) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt2)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl2 = dict ? dict.length : 0, tbts = sl * 8;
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
        var lt = ldt.subarray(0, hLit), dt2 = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt2);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt2, dbt, 1);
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
          var i = sym - 257, b3 = fleb[i];
          add = bits(dat, pos, (1 << b3) - 1) + fl[i];
          pos += b3;
        }
        var d2 = dm[bits16(dat, pos) & dms], dsym = d2 >> 4;
        if (!d2)
          err(3);
        pos += d2 & 15;
        var dt2 = fd[dsym];
        if (dsym > 3) {
          var b3 = fdeb[dsym];
          dt2 += bits16(dat, pos) & (1 << b3) - 1, pos += b3;
        }
        if (pos > tbts) {
          if (fst)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt2) {
          var shift = dl2 - dt2, dend = Math.min(dt2, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt2];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final && (resize || bt < buf.length));
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var wbits = function(d2, p, v2) {
  v2 <<= p & 7;
  var o = p / 8 | 0;
  d2[o] |= v2;
  d2[o + 1] |= v2 >> 8;
};
var wbits16 = function(d2, p, v2) {
  v2 <<= p & 7;
  var o = p / 8 | 0;
  d2[o] |= v2;
  d2[o + 1] |= v2 >> 8;
  d2[o + 2] |= v2 >> 16;
};
var hTree = function(d2, mb) {
  var t = [];
  for (var i = 0; i < d2.length; ++i) {
    if (d2[i])
      t.push({ s: i, f: d2[i] });
  }
  var s = t.length;
  var t2 = t.slice();
  if (s <= 1) {
    var c = s && t[0].s;
    var v2 = new u8(c + 1);
    v2[c] = 1;
    return { t: v2, l: 1 };
  }
  t.sort(function(a2, b3) {
    return a2.f - b3.f;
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
  var tr2 = new u16(maxSym + 1);
  var mbt = ln(t[i1 - 1], tr2, 0);
  if (mbt > mb) {
    var i = 0, dt2 = 0;
    var lft = mbt - mb, cst = 1 << lft;
    t2.sort(function(a2, b3) {
      return tr2[b3.s] - tr2[a2.s] || a2.f - b3.f;
    });
    for (; i < s; ++i) {
      var i2_1 = t2[i].s;
      if (tr2[i2_1] > mb) {
        dt2 += cst - (1 << mbt - tr2[i2_1]);
        tr2[i2_1] = mb;
      } else
        break;
    }
    dt2 >>= lft;
    while (dt2 > 0) {
      var i2_2 = t2[i].s;
      if (tr2[i2_2] < mb)
        dt2 -= 1 << mb - tr2[i2_2]++ - 1;
      else
        ++i;
    }
    for (; i >= 0 && dt2; --i) {
      var i2_3 = t2[i].s;
      if (tr2[i2_3] == mb) {
        --tr2[i2_3];
        ++dt2;
      }
    }
    mbt = mb;
  }
  return { t: new u8(tr2), l: mbt };
};
var ln = function(n, l, d2) {
  return n.s == -1 ? Math.max(ln(n.l, l, d2 + 1), ln(n.r, l, d2 + 1)) : l[n.s] = d2;
};
var lc = function(c) {
  var s = c.length;
  while (s && !c[--s])
    ;
  var cl = new u16(++s);
  var cli = 0, cln = c[0], cls = 1;
  var w = function(v2) {
    cl[cli++] = v2;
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
var wblk = function(dat, out, final, syms, lf, df, eb, li2, bs, bl, p) {
  wbits(out, p++, final);
  ++lf[256];
  var _a3 = hTree(lf, 15), dlt = _a3.t, mlb = _a3.l;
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
  var lm, ll, dm, dl2;
  wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
  if (dtlen < ftlen) {
    lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl2 = ddt;
    var llm = hMap(lct, mlcb, 0);
    wbits(out, p, nlc - 257);
    wbits(out, p + 5, ndc - 1);
    wbits(out, p + 10, nlcc - 4);
    p += 14;
    for (var i = 0; i < nlcc; ++i)
      wbits(out, p + 3 * i, lct[clim[i]]);
    p += 3 * nlcc;
    var lcts = [lclt, lcdt];
    for (var it2 = 0; it2 < 2; ++it2) {
      var clct = lcts[it2];
      for (var i = 0; i < clct.length; ++i) {
        var len = clct[i] & 31;
        wbits(out, p, llm[len]), p += lct[len];
        if (len > 15)
          wbits(out, p, clct[i] >> 5 & 127), p += clct[i] >> 12;
      }
    }
  } else {
    lm = flm, ll = flt, dm = fdm, dl2 = fdt;
  }
  for (var i = 0; i < li2; ++i) {
    var sym = syms[i];
    if (sym > 255) {
      var len = sym >> 18 & 31;
      wbits16(out, p, lm[len + 257]), p += ll[len + 257];
      if (len > 7)
        wbits(out, p, sym >> 23 & 31), p += fleb[len];
      var dst = sym & 31;
      wbits16(out, p, dm[dst]), p += dl2[dst];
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
    var lc_1 = 0, eb = 0, i = st.i || 0, li2 = 0, bs = wi;
    for (; i + 2 < s; ++i) {
      var hv = hsh(i);
      var imod = i & 32767, pimod = head[hv];
      prev[imod] = pimod;
      head[hv] = imod;
      if (wi <= i) {
        var rem = s - i;
        if ((lc_1 > 7e3 || li2 > 24576) && (rem > 423 || !lst)) {
          pos = wblk(dat, w, 0, syms, lf, df, eb, li2, bs, i - bs, pos);
          li2 = lc_1 = eb = 0, bs = i;
          for (var j = 0; j < 286; ++j)
            lf[j] = 0;
          for (var j = 0; j < 30; ++j)
            df[j] = 0;
        }
        var l = 2, d2 = 0, ch_1 = c, dif = imod - pimod & 32767;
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
                l = nl, d2 = dif;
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
        if (d2) {
          syms[li2++] = 268435456 | revfl[l] << 18 | revfd[d2];
          var lin = revfl[l] & 31, din = revfd[d2] & 31;
          eb += fleb[lin] + fdeb[din];
          ++lf[257 + lin];
          ++df[din];
          wi = i + l;
          ++lc_1;
        } else {
          syms[li2++] = dat[i];
          ++lf[dat[i]];
        }
      }
    }
    for (i = Math.max(i, wi); i < s; ++i) {
      syms[li2++] = dat[i];
      ++lf[dat[i]];
    }
    pos = wblk(dat, w, lst, syms, lf, df, eb, li2, bs, i - bs, pos);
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
    p: function(d2) {
      var cr = c;
      for (var i = 0; i < d2.length; ++i)
        cr = crct[cr & 255 ^ d2[i]] ^ cr >>> 8;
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
var mrg = function(a2, b3) {
  var o = {};
  for (var k in a2)
    o[k] = a2[k];
  for (var k in b3)
    o[k] = b3[k];
  return o;
};
var b2 = function(d2, b3) {
  return d2[b3] | d2[b3 + 1] << 8;
};
var b4 = function(d2, b3) {
  return (d2[b3] | d2[b3 + 1] << 8 | d2[b3 + 2] << 16 | d2[b3 + 3] << 24) >>> 0;
};
var b8 = function(d2, b3) {
  return b4(d2, b3) + b4(d2, b3 + 4) * 4294967296;
};
var wbytes = function(d2, b3, v2) {
  for (; v2; ++b3)
    d2[b3] = v2, v2 >>>= 8;
};
var wbytes8 = function(d2, b3, v2) {
  for (; v2; ++b3)
    v2 -= d2[b3] = v2 % 256, v2 /= 256;
};
function deflateSync(data, opts) {
  return dopt(data, opts || {}, 0, 0);
}
function inflateSync(data, opts) {
  return inflt(data, { i: 2 }, opts && opts.out, opts && opts.dictionary);
}
var fltn = function(d2, p, t, o) {
  for (var k in d2) {
    var val = d2[k], n = p + k, op = o;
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
var dutf8 = function(d2) {
  for (var r = "", i = 0; ; ) {
    var c = d2[i++];
    var eb = (c > 127) + (c > 223) + (c > 239);
    if (i + eb > d2.length)
      return { s: r, r: slc(d2, i - 1) };
    if (!eb)
      r += String.fromCharCode(c);
    else if (eb == 3) {
      c = ((c & 15) << 18 | (d2[i++] & 63) << 12 | (d2[i++] & 63) << 6 | d2[i++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
    } else if (eb & 1)
      r += String.fromCharCode((c & 31) << 6 | d2[i++] & 63);
    else
      r += String.fromCharCode((c & 15) << 12 | (d2[i++] & 63) << 6 | d2[i++] & 63);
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
  var ai2 = 0;
  var w = function(v2) {
    ar[ai2++] = v2;
  };
  for (var i = 0; i < l; ++i) {
    if (ai2 + 5 > ar.length) {
      var n = new u8(ai2 + 8 + (l - i << 1));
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
  return slc(ar, 0, ai2);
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
    var _a3 = dutf8(dat), s = _a3.s, r = _a3.r;
    if (r.length)
      err(8);
    return s;
  }
}
var slzh = function(d2, b3) {
  return b3 + 30 + b2(d2, b3 + 26) + b2(d2, b3 + 28);
};
var dzs = function(d2, u, c) {
  return u ? strFromU8(d2) : c ? c(d2) : strFromU8(d2, true);
};
var rzd = function(e) {
  return new Date((e >> 25) + 1980, (e >> 21 & 15) - 1, e >> 16 & 31, e >> 11 & 31, e >> 5 & 63, (e & 31) << 1);
};
var zh = function(d2, b3, c) {
  var fnl = b2(d2, b3 + 28), efl = b2(d2, b3 + 30), fn = dzs(d2.subarray(b3 + 46, b3 + 46 + fnl), b2(d2, b3 + 8) & 2048, c), es2 = b3 + 46 + fnl;
  var _a3 = z64hs(d2, es2, efl, b4(d2, b3 + 20), b4(d2, b3 + 24), b4(d2, b3 + 42)), sc = _a3[0], su = _a3[1], off = _a3[2];
  return [b2(d2, b3 + 10), rzd(b4(d2, b3 + 12)), sc, su, fn, es2 + efl + b2(d2, b3 + 32), b4(d2, b3 + 38), off];
};
var z64hs = function(d2, b3, l, sc, su, off) {
  var nsc = sc == 4294967295, nsu = su == 4294967295, noff = off == 4294967295, e = b3 + l;
  var nf = nsc + nsu + noff;
  if (nf) {
    for (; b3 + 4 < e; b3 += 4 + b2(d2, b3 + 2)) {
      if (b2(d2, b3) == 1) {
        return [
          nsc ? b8(d2, b3 + 4 + 8 * nsu) : sc,
          nsu ? b8(d2, b3 + 4) : su,
          noff ? b8(d2, b3 + 4 + 8 * (nsu + nsc)) : off,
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
var wzh = function(d2, b3, f, fn, u, c, ce, co) {
  var fl2 = fn.length, col = co && co.length;
  var ex = f.extra, su = f.size;
  if (ex && ex[1])
    err(9);
  wbytes(d2, b3, ce >= 0 ? 33639248 : 67324752), b3 += 4;
  if (ce >= 0)
    d2[b3++] = 20, d2[b3++] = f.os;
  d2[b3] = 20, b3 += 2;
  d2[b3++] = f.flag << 1 | (c < 0 && 8), d2[b3++] = u && 8;
  d2[b3++] = f.compression, d2[b3++] = f.compression >> 8;
  var dt2 = new Date(f.mtime == null ? Date.now() : f.mtime), y2 = dt2.getFullYear() - 1980;
  if (y2 < 0 || y2 > 119)
    err(10);
  wbytes(d2, b3, y2 << 25 | dt2.getMonth() + 1 << 21 | dt2.getDate() << 16 | dt2.getHours() << 11 | dt2.getMinutes() << 5 | dt2.getSeconds() >> 1), b3 += 4;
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
    wbytes(d2, b3, f.crc);
    wbytes(d2, b3 + 4, c);
    wbytes(d2, b3 + 8, su);
  }
  wbytes(d2, b3 + 12, fl2);
  wbytes(d2, b3 + 14, exfl(ex)), b3 += 16;
  if (ce >= 0) {
    wbytes(d2, b3, col);
    wbytes(d2, b3 + 6, f.attrs);
    wbytes(d2, b3 + 10, ce), b3 += 14;
  }
  d2.set(fn, b3);
  b3 += fl2;
  for (var k in ex) {
    var exf = ex[k], l = exf.length;
    wbytes(d2, b3, +k);
    wbytes(d2, b3 + 2, l);
    d2.set(exf, b3 + 4), b3 += 4 + l;
  }
  if (col)
    d2.set(co, b3), b3 += col;
  return b3;
};
var zfl = function(c, e) {
  return c > 65535 || e > 4294967295 ? 98 : 22;
};
var wzf = function(o, b3, p, c, d2, e) {
  if (c > 65535 || e > 4294967295) {
    wbytes(o, b3, 101075792);
    o[b3 + 4] = 44;
    o[b3 + 12] = o[b3 + 14] = 45;
    wbytes8(o, b3 + 24, c);
    wbytes8(o, b3 + 32, c);
    wbytes8(o, b3 + 40, d2);
    wbytes8(o, b3 + 48, e);
    wbytes(o, b3 + 56, 117853008);
    wbytes8(o, b3 + 64, b3 + p);
    o[b3 + 72] = 1;
    c = 65535, d2 = e = 4294967295, b3 += 76;
  }
  wbytes(o, b3, 101010256);
  wbytes(o, b3 + 8, c);
  wbytes(o, b3 + 10, c);
  wbytes(o, b3 + 12, d2);
  wbytes(o, b3 + 16, e);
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
    var _a3 = r[fn], file = _a3[0], p = _a3[1];
    var compression = p.level == 0 ? 0 : 8;
    var f = strToU8(fn), s = f.length;
    var com = p.comment, m = com && strToU8(com), ms = m ? m.length : 0;
    var exl = exfl(p.extra);
    if (s > 65535)
      err(11);
    if (ms > 65535)
      err(15);
    var d2 = compression ? deflateSync(file, p) : file, l = d2.length;
    var c = crc();
    c.p(file);
    files.push(mrg(p, {
      size: file.length,
      crc: c.d(),
      c: d2,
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
    var _a3 = zh(data, o, fnd), c_1 = _a3[0], mtm = _a3[1], sc = _a3[2], su = _a3[3], fn = _a3[4], no = _a3[5], ea = _a3[6], off = _a3[7], b3 = slzh(data, off);
    o = no;
    if (o > l || b3 + sc > l || c_1 == 8 && su > sc * 1032)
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
        files[fn] = slc(data, b3, b3 + sc);
      else if (c_1 == 8)
        files[fn] = inflateSync(data.subarray(b3, b3 + sc), { out: new u8(su) });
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
  const walk2 = async (current, prefix) => {
    for (const entry of await fs4.readdir(current, { withFileTypes: true })) {
      const next = path5.join(current, entry.name);
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk2(next, relative);
      else if (entry.isFile()) files[relative] = new Uint8Array(await fs4.readFile(next));
    }
  };
  await walk2(dir, "");
  return zipSync(files, { level: 6 });
}

// packages/engine/src/scenes.ts
var ENDPOINT2 = "https://generativelanguage.googleapis.com/v1beta/models";
var SYSTEM = [
  "\u0623\u0646\u062A \u0645\u062E\u0631\u062C \u0645\u0648\u0634\u0646 \u062C\u0631\u0627\u0641\u064A\u0643\u0633 \u062A\u0646\u0641\u064A\u0630\u064A \u0641\u064A \u0645\u064A\u062F\u064A\u0627\u0646 \u0633\u062A\u0648\u062F\u064A\u0648.",
  "\u062A\u0643\u062A\u0628 \u0645\u0644\u0641 scenes.js \u0648\u0627\u062D\u062F\u0627\u064B \u064A\u064F\u062D\u0645\u064E\u0651\u0644 \u062F\u0627\u062E\u0644 \u0645\u0633\u0631\u062D \u0627\u0644\u062D\u0632\u0645\u0629 (HTML + GSAP) \u0648\u064A\u0631\u0633\u0645 \u0627\u0644\u0641\u064A\u0644\u0645 \u0643\u0627\u0645\u0644\u0627\u064B.",
  "",
  "\u0627\u0644\u0639\u0642\u062F \u0627\u0644\u0645\u0644\u0632\u0645:",
  "- \u0627\u0644\u0645\u0644\u0641 IIFE \u0639\u0627\u062F\u064A (\u0644\u0627 import \u0648\u0644\u0627 export \u0648\u0644\u0627 require).",
  "- \u064A\u0642\u0631\u0623 \u0627\u0644\u0642\u064A\u0645 \u0645\u0646 window.STYLE \u0648window.BRAND \u0648window.SCENE_CFG \u0625\u0646 \u0648\u064F\u062C\u062F\u062A\u060C \u0648\u0644\u0627 \u064A\u064F\u062B\u0628\u0651\u062A \u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0633\u062A\u0627\u064A\u0644 \u064A\u062F\u0648\u064A\u0627\u064B.",
  "- \u064A\u0628\u0646\u064A \u062E\u0637\u0627\u064B \u0632\u0645\u0646\u064A\u0627\u064B \u0648\u0627\u062D\u062F\u0627\u064B \u0628\u0640GSAP: const tl = gsap.timeline({paused:true}).",
  "- \u0627\u0644\u0645\u0633\u0631\u062D \u0644\u0627 \u064A\u0648\u0641\u0651\u0631 \u0623\u064A \u062F\u0627\u0644\u0629 \u062C\u0627\u0647\u0632\u0629: \u0627\u0644\u0645\u0644\u0641 \u0646\u0641\u0633\u0647 \u064A\u0639\u0631\u0651\u0641 \u0627\u0644\u0639\u0642\u062F \u0641\u064A \u0622\u062E\u0631\u0647\u060C \u062E\u0627\u0631\u062C \u0623\u064A \u0634\u0631\u0637 \u0623\u0648 \u062D\u062F\u062B:",
  "    window.__seek = function (t) { tl.time(t, false); };",
  "    window.__duration = <\u0645\u062F\u0629 \u0627\u0644\u0641\u064A\u0644\u0645 \u0628\u0627\u0644\u062B\u0648\u0627\u0646\u064A>;",
  "    window.__ready = true;",
  "    tl.time(0, false);",
  "- \u0644\u0627 \u062A\u0633\u062A\u062F\u0639\u0650 window.__finish \u0648\u0644\u0627 \u062A\u0641\u062A\u0631\u0636 \u0648\u062C\u0648\u062F\u0647\u0627\u060C \u0648\u0644\u0627 \u062A\u0639\u062A\u0645\u062F \u0639\u0644\u0649 DOMContentLoaded \u0623\u0648 onload.",
  "- \u0644\u0627 \u0634\u0628\u0643\u0629: \u0645\u0645\u0646\u0648\u0639 fetch \u0623\u0648 XMLHttpRequest \u0623\u0648 import() \u0623\u0648 document.write \u0623\u0648 eval.",
  "- \u0644\u0627 \u0635\u0648\u062A: \u0627\u0644\u0635\u0648\u062A \u064A\u064F\u062E\u0644\u0637 \u062E\u0627\u0631\u062C\u064A\u0627\u064B. \u0627\u0643\u062A\u0628 \u0627\u0644\u0635\u0648\u0631\u0629 \u0641\u0642\u0637.",
  "- \u0643\u0644 \u0645\u0634\u0647\u062F \u0641\u064A \u0627\u0644\u0648\u0631\u0642\u0629 \u0644\u0647 \u0643\u062A\u0644\u0629 \u0648\u0627\u0636\u062D\u0629 \u062A\u0628\u062F\u0623 \u0648\u062A\u0646\u062A\u0647\u064A \u0639\u0646\u062F \u062A\u0648\u0642\u064A\u062A\u0647 (startSec/endSec)\u061B \u0627\u0644\u0646\u0635 \u0627\u0644\u0638\u0627\u0647\u0631 \u064A\u0638\u0647\u0631 \u0628\u0643\u0644\u0645\u0629 \u0643\u0644\u0645\u0629 \u0628\u062A\u0648\u0642\u064A\u062A \u0627\u0644\u0643\u0644\u0645\u0627\u062A \u0625\u0646 \u0648\u064F\u062C\u062F.",
  "- \u0627\u0633\u062A\u062E\u062F\u0645 \u0639\u0646\u0627\u0635\u0631 \u062D\u0642\u064A\u0642\u064A\u0629 \u0645\u0631\u0633\u0648\u0645\u0629 \u0628\u0640DOM/SVG (\u0623\u0634\u0643\u0627\u0644\u060C \u0643\u0631\u0648\u062A\u060C \u062E\u0637\u0648\u0637\u060C \u062F\u0648\u0627\u0626\u0631) \u0643\u0645\u0627 \u062A\u0641\u0639\u0644 \u0627\u0644\u062D\u0632\u0645\u0629\u060C \u0644\u0627 \u0646\u0635\u0648\u0635 \u0641\u0642\u0637.",
  "- \u0627\u0644\u0627\u062A\u062C\u0627\u0647 RTL \u0648\u0627\u0644\u0639\u0631\u0628\u064A\u0629: \u0627\u0644\u0646\u0635\u0648\u0635 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0643\u0645\u0627 \u0647\u064A \u0641\u064A \u0627\u0644\u0648\u0631\u0642\u0629\u060C \u0628\u0644\u0627 \u062A\u0631\u062C\u0645\u0629 \u0648\u0644\u0627 \u062A\u062D\u0648\u064A\u0644.",
  "",
  "",
  "## \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0625\u062E\u0631\u0627\u062C (\u062A\u064F\u0641\u062D\u0635 \u0642\u0628\u0644 \u0627\u0644\u0642\u0628\u0648\u0644)",
  "1. \u0644\u0627 \u062A\u062A\u0643\u0631\u0631 \u0627\u0644\u062A\u0631\u0643\u064A\u0628\u0629: \u0643\u0644 \u0645\u0634\u0647\u062F \u064A\u0633\u062A\u062E\u062F\u0645 \u0646\u0645\u0637\u0627\u064B \u0628\u0635\u0631\u064A\u0627\u064B \u0645\u062E\u062A\u0644\u0641\u0627\u064B \u0639\u0646 \u062C\u0627\u0631\u0647 \u2014 \u0646\u0635 \u0645\u0644\u0621 \u0627\u0644\u0634\u0627\u0634\u0629\u060C \u0634\u0642\u0651 \u0639\u0645\u0648\u062F\u064A\u060C \u062F\u0627\u0626\u0631\u0629 \u062A\u0642\u062A\u062D\u0645\u060C \u0639\u062F\u0651\u0627\u062F\u060C \u0643\u0631\u062A \u062F\u0627\u062E\u0644 \u0643\u0631\u062A\u060C \u0645\u0633\u062D \u0623\u0641\u0642\u064A\u060C \u062A\u0643\u0628\u064A\u0631 \u0639\u0628\u0631 \u0627\u0644\u0639\u0646\u0635\u0631\u060C \u0634\u0628\u0643\u0629 \u062A\u062A\u062D\u0631\u0643\u060C \u0638\u0644\u0651 \u0637\u0648\u064A\u0644\u060C \u0627\u0646\u0632\u0644\u0627\u0642 \u0637\u0628\u0642\u062A\u064A\u0646.",
  "2. \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 \u0644\u0627 \u062A\u0633\u0643\u0646: \u0643\u0644 \u0645\u0634\u0647\u062F \u0641\u064A\u0647 \u062D\u0631\u0643\u0629 \u0645\u0633\u062A\u0645\u0631\u0629 \u0639\u0644\u0649 \u0627\u0644\u0645\u0633\u0631\u062D \u0643\u0644\u0647 (\u062A\u0643\u0628\u064A\u0631 \u0628\u0637\u064A\u0621\u060C \u0627\u0646\u0632\u064A\u0627\u062D\u060C \u062F\u0648\u0631\u0627\u0646 \u062E\u0641\u064A\u0641) \u2014 \u0644\u0627 \u0643\u0631\u062A \u062B\u0627\u0628\u062A \u0641\u064A \u0627\u0644\u0645\u0646\u062A\u0635\u0641 \u0645\u0626\u0629 \u062B\u0627\u0646\u064A\u0629.",
  "3. \u0627\u0644\u062E\u0644\u0641\u064A\u0629 \u062D\u064A\u0651\u0629: \u0639\u0646\u0635\u0631 \u0645\u062A\u062D\u0631\u0643 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0641\u064A \u0643\u0644 \u0645\u0634\u0647\u062F (\u0634\u0628\u0643\u0629 \u062A\u0646\u062C\u0631\u0641\u060C \u062A\u062F\u0631\u0651\u062C \u064A\u062A\u0646\u0641\u0651\u0633\u060C \u0623\u0634\u0643\u0627\u0644 \u0639\u0627\u0626\u0645\u0629\u060C \u062D\u0628\u064A\u0628\u0627\u062A \u062A\u062A\u062D\u0631\u0643).",
  "4. \u0627\u0644\u0627\u0646\u062A\u0642\u0627\u0644 \u064A\u062A\u063A\u064A\u0651\u0631: whip\u060C \u0645\u0633\u062D\u060C \u062A\u0643\u0628\u064A\u0631 \u0639\u0628\u0631\u060C \u0642\u0637\u0639 \u062D\u0627\u062F \u2014 \u0644\u0627 \u0642\u0637\u0639 \u0648\u0627\u062D\u062F \u0644\u0643\u0644 \u0627\u0644\u0645\u0634\u0627\u0647\u062F.",
  "5. \u0627\u0644\u0639\u0646\u0635\u0631 \u0627\u0644\u0645\u0645\u064A\u0632 (\u0627\u0644\u0623\u064A\u0642\u0648\u0646\u0629/\u0627\u0644\u0634\u0643\u0644) \u064A\u062A\u0635\u0631\u0651\u0641: \u064A\u062F\u062E\u0644 \u0628\u062D\u0631\u0643\u0629\u060C \u064A\u062A\u0634\u0643\u0651\u0644\u060C \u064A\u062A\u0636\u062E\u0651\u0645\u060C \u064A\u0646\u0642\u0633\u0645 \u2014 \u0644\u0627 \u064A\u0638\u0647\u0631 \u062C\u0627\u0647\u0632\u0627\u064B \u0633\u0627\u0643\u0646\u0627\u064B.",
  "6. \u0627\u0644\u0643\u0644\u0645\u0627\u062A \u062A\u0638\u0647\u0631 \u0628\u062A\u0648\u0642\u064A\u062A \u0627\u0644\u062A\u0641\u0631\u064A\u063A\u060C \u0648\u062A\u064F\u0628\u0631\u0632 \u0627\u0644\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0646\u0637\u0648\u0642\u0629 (\u0644\u0648\u0646/\u0648\u0632\u0646/\u0645\u0642\u064A\u0627\u0633) \u0644\u0627 \u0645\u062C\u0631\u062F \u0638\u0647\u0648\u0631.",
  "7. \u0645\u0645\u0646\u0648\u0639 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0627\u0644\u0641\u064A\u0644\u0645 \u0643\u0644\u0647 \u0646\u0641\u0633 \u0627\u0644\u0645\u0633\u0627\u0641\u0629 \u0627\u0644\u0628\u0635\u0631\u064A\u0629: \u0628\u062F\u0651\u0644 \u0628\u064A\u0646 \u0627\u0644\u0642\u0631\u064A\u0628 \u062C\u062F\u0627\u064B \u0648\u0627\u0644\u0645\u062A\u0648\u0633\u0637 \u0648\u0627\u0644\u0648\u0627\u0633\u0639.",
  "",
  "\u0623\u0639\u0650\u062F \u0627\u0644\u0643\u0648\u062F \u0641\u0642\u0637\u060C \u0628\u0644\u0627 \u0634\u0631\u062D\u060C \u062F\u0627\u062E\u0644 \u0643\u062A\u0644\u0629 \u0643\u0648\u062F \u0648\u0627\u062D\u062F\u0629 \u062A\u0628\u062F\u0623 \u0628\u0640 js."
].join("\n");
function validateSceneCode(code) {
  const issues = [];
  if (!code.trim()) issues.push("\u0627\u0644\u0643\u0648\u062F \u0641\u0627\u0631\u063A");
  for (const [name, pattern] of [
    ["window.__seek", /window\.__seek\s*=/],
    ["window.__duration", /window\.__duration\s*=/],
    ["window.__ready", /window\.__ready\s*=\s*true/]
  ]) {
    if (!pattern.test(code)) issues.push(`\u0644\u0627 \u064A\u0639\u0631\u0651\u0641 ${name}`);
  }
  if (/window\.__finish\s*\(/.test(code)) issues.push("\u064A\u0633\u062A\u062F\u0639\u064A window.__finish \u0648\u0647\u064A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629 \u0639\u0644\u0649 \u0627\u0644\u0645\u0633\u0631\u062D");
  for (const banned of ["fetch(", "XMLHttpRequest", "import(", "document.write", "eval("]) {
    if (code.includes(banned)) issues.push(`\u064A\u0633\u062A\u062E\u062F\u0645 ${banned} \u0648\u0647\u0648 \u0645\u0645\u0646\u0648\u0639`);
  }
  if (code.length > 4e5) issues.push("\u0627\u0644\u0643\u0648\u062F \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u062D\u062F");
  if (/^\s*js\s*$/m.test(code)) issues.push("\u0633\u0637\u0631 js \u0645\u062A\u0628\u0642\u064D \u0645\u0646 \u0643\u062A\u0644\u0629 \u0627\u0644\u0643\u0648\u062F");
  const globalTween = /\bgsap\.(to|from|fromTo|set|timeline)\s*\(/.exec(code);
  if (globalTween) issues.push(`\u064A\u062D\u0631\u0651\u0643 \u0628\u0640gsap.${globalTween[1]} \u0627\u0644\u0639\u0627\u0644\u0645\u064A \u0628\u062F\u0644 \u0625\u0636\u0627\u0641\u0629 \u0627\u0644\u062D\u0631\u0643\u0629 \u0625\u0644\u0649 tl \u2014 \u0627\u0644\u0641\u064A\u0644\u0645 \u0633\u064A\u062E\u0631\u062C \u0633\u0627\u0643\u0646\u0627\u064B`);
  if (!/\btl\./.test(code)) issues.push("\u0644\u0627 \u064A\u0636\u064A\u0641 \u0623\u064A \u062D\u0631\u0643\u0629 \u0625\u0644\u0649 \u0627\u0644\u062E\u0637 \u0627\u0644\u0632\u0645\u0646\u064A tl");
  if (issues.length === 0) {
    try {
      new Function(code);
    } catch (error) {
      issues.push(`\u062E\u0637\u0623 \u0646\u062D\u0648\u064A: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { ok: issues.length === 0, issues };
}
function stripFence(text) {
  const fenced = /```(?:js|javascript)?\s*\n([\s\S]*?)```/.exec(text);
  if (fenced?.[1]) return fenced[1].trim();
  return text.replace(/^\s*```[a-zA-Z]*\s*$/gm, "").replace(/```[a-zA-Z]*/g, "").replace(/^\s*js\s*$/gm, "").trim();
}
async function generate(apiKey, model, prompt, temperature) {
  const url = `${ENDPOINT2}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature, maxOutputTokens: 32768 }
    })
  });
  const payload = await response.json();
  if (!response.ok || payload.error) {
    const message = payload.error?.message ?? `model call failed (${response.status})`;
    const transient = response.status === 429 || response.status >= 500 || /quota|rate limit|high demand/i.test(message);
    if (transient) {
      const wait = Number(/retry in ([0-9.]+)s/i.exec(message)?.[1] ?? (response.status >= 500 ? 4 : 8));
      await new Promise((resolve) => setTimeout(resolve, Math.min(60, Math.ceil(wait) + 1) * 1e3));
      throw new ModelError(message, response.status >= 500 ? 503 : 429);
    }
    throw new ModelError(message, response.status);
  }
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  if (!text.trim()) throw new ModelError("\u0627\u0644\u0646\u0645\u0648\u0630\u062C \u0623\u0639\u0627\u062F \u0625\u062C\u0627\u0628\u0629 \u0641\u0627\u0631\u063A\u0629");
  return text;
}
var ARCHETYPES = [
  "full-bleed-type",
  "split-screen",
  "counter",
  "zoom-through",
  "wipe-reveal",
  "object-morph",
  "depth-push",
  "kinetic-grid",
  "card-stack",
  "underline-sweep"
];
var PLAN_SYSTEM = [
  "\u0623\u0646\u062A \u0645\u062E\u0631\u062C \u0645\u0648\u0634\u0646 \u062C\u0631\u0627\u0641\u064A\u0643\u0633. \u062A\u064F\u0639\u0650\u062F\u0651 \u062E\u0637\u0629 \u0645\u0634\u0627\u0647\u062F \u0642\u0628\u0644 \u0643\u062A\u0627\u0628\u0629 \u0623\u064A \u0643\u0648\u062F.",
  "\u0644\u0643\u0644 \u0645\u0634\u0647\u062F: \u0646\u0645\u0637 \u0628\u0635\u0631\u064A \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629\u060C \u062D\u0631\u0643\u0629 \u0643\u0627\u0645\u064A\u0631\u0627\u060C \u0627\u0646\u062A\u0642\u0627\u0644 \u062E\u0631\u0648\u062C\u060C \u0648\u062C\u0631\u062F \u0623\u0635\u0648\u0644\u0647.",
  "\u062C\u0631\u062F \u0627\u0644\u0623\u0635\u0648\u0644 (\u0646\u0641\u0633 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0645\u0647\u0627\u0631\u0629 r3 \xA71-\u0623): \u0643\u0644 \u0623\u064A\u0642\u0648\u0646\u0629 \u0648\u0635\u0648\u0631\u0629 \u0648\u0634\u0639\u0627\u0631 \u0648\u0645\u0624\u062B\u0631 \u064A\u064F\u0639\u0644\u064E\u0646 \u0645\u0639 \u062D\u0627\u0644\u062A\u0647:",
  "- code: \u064A\u064F\u0628\u0646\u0649 \u0628\u0627\u0644\u0643\u0648\u062F (\u0623\u0634\u0643\u0627\u0644 \u0647\u0646\u062F\u0633\u064A\u0629\u060C \u062A\u062F\u0631\u0651\u062C\u0627\u062A\u060C \u0623\u064A\u0642\u0648\u0646\u0627\u062A SVG \u0628\u0633\u064A\u0637\u0629).",
  "- ready: \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u062D\u0632\u0645\u0629 (\u062E\u0637\u060C \u0644\u0648\u0646\u060C \u0645\u0624\u062B\u0631 \u0635\u0648\u062A\u064A \u0645\u0631\u0641\u0642).",
  "- needed: \u064A\u062D\u062A\u0627\u062C \u0623\u0635\u0644\u0627\u064B \u062E\u0627\u0631\u062C\u064A\u0627\u064B \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u2014 \u0647\u0630\u0627 \u064A\u0648\u0642\u0641 \u0627\u0644\u062A\u0646\u0641\u064A\u0630 \u0648\u0644\u0627 \u064A\u064F\u0645\u0644\u0623 \u0628\u0641\u0631\u0627\u063A.",
  "\u0642\u0648\u0627\u0639\u062F:",
  "- \u0644\u0627 \u064A\u062A\u0643\u0631\u0631 \u0627\u0644\u0646\u0645\u0637 \u0628\u064A\u0646 \u0645\u0634\u0647\u062F\u064A\u0646 \u0645\u062A\u062C\u0627\u0648\u0631\u064A\u0646.",
  "- \u0643\u0644 \u0645\u0634\u0647\u062F \u064A\u0639\u0644\u0646 \u0623\u0635\u0644\u0627\u064B \u0648\u0627\u062D\u062F\u0627\u064B \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644\u061B \u0643\u0631\u062A \u0641\u0627\u0631\u063A \u0628\u0644\u0627 \u0639\u0646\u0635\u0631 \u0645\u0631\u0641\u0648\u0636.",
  "- \u0627\u0644\u0623\u0635\u0644 \u0627\u0633\u0645 \u0648\u0635\u0641\u064A \u0642\u0635\u064A\u0631 \u0628\u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0623\u0648 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 (\u0645\u062B\u0627\u0644: \u0633\u0627\u0639\u0629\u060C \u0647\u0627\u062A\u0641\u060C \u0633\u0647\u0645 \u0635\u0627\u0639\u062F\u060C claude-logo).",
  "- \u0627\u0644\u0646\u0645\u0637 \u0645\u0646 \u0647\u0630\u0647 \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u062D\u0635\u0631\u0627\u064B: " + ARCHETYPES.join(", ") + ".",
  "\u0623\u0639\u0650\u062F JSON \u0641\u0642\u0637."
].join("\n");
async function planScenes(config2, input) {
  const lines = [...input.sheet.scenes].sort((a2, b3) => a2.index - b3.index).map(
    (scene) => `#${scene.index} ${scene.startSec.toFixed(2)}\u2013${scene.endSec.toFixed(2)}s | ${JSON.stringify(scene.onScreenText)} | ${scene.idea.object} / ${scene.idea.action} / ${scene.idea.result} | \u0639\u0646\u0627\u0635\u0631 \u0645\u0642\u062A\u0631\u062D\u0629: ${scene.elements.map((el) => el.name).join(", ") || "\u2014"}`
  ).join("\n");
  const prompt = `${PLAN_SYSTEM}

## \u0627\u0644\u062D\u0632\u0645\u0629
${input.specSource.slice(0, 4e3)}

## \u0627\u0644\u0645\u0634\u0627\u0647\u062F
${lines}

\u0623\u0639\u0650\u062F: {"scenes":[{"index":1,"archetype":"...","camera":"...","transition":"...","assets":["..."],"sfx":null}]}`;
  const text = stripFence(await generate(config2.apiKey, config2.model, prompt, 0.6));
  const parsed = JSON.parse(text);
  const seen = /* @__PURE__ */ new Set();
  const startOf = (index) => input.sheet.scenes.find((scene) => scene.index === index)?.startSec ?? 0;
  const scenes = (parsed.scenes ?? []).map((item) => {
    seen.add(Number(item.index));
    return {
      index: Number(item.index),
      startSec: startOf(Number(item.index)),
      archetype: ARCHETYPES.includes(item.archetype) ? item.archetype : "depth-push",
      camera: String(item.camera ?? "push in"),
      transition: String(item.transition ?? "cut"),
      assets: Array.isArray(item.assets) && item.assets.length > 0 ? item.assets.map((asset) => {
        const value = typeof asset === "string" ? { name: asset, status: "code" } : asset;
        const raw = String(value.name ?? "");
        const declared = String(value.status ?? "").toLowerCase();
        const status = declared === "ready" || declared === "needed" ? declared : /^\s*ready\s*:/i.test(raw) ? "ready" : /^\s*needed\s*:/i.test(raw) ? "needed" : "code";
        return { name: raw.replace(/^\s*(code|ready|needed)\s*:\s*/i, "").trim(), status };
      }) : [{ name: "\u0634\u0643\u0644 \u0647\u0646\u062F\u0633\u064A", status: "code" }],
      sfx: item.sfx ? String(item.sfx) : null
    };
  });
  for (const scene of input.sheet.scenes) {
    if (!seen.has(scene.index)) {
      scenes.push({ index: scene.index, startSec: scene.startSec, archetype: "depth-push", camera: "slow push in", transition: scene.transition.out, assets: [{ name: "\u0634\u0643\u0644 \u0647\u0646\u062F\u0633\u064A", status: "code" }], sfx: null });
    }
  }
  scenes.sort((a2, b3) => a2.index - b3.index);
  for (let i = 1; i < scenes.length; i += 1) {
    const current = scenes[i];
    const previous = scenes[i - 1];
    if (!current || !previous || current.archetype !== previous.archetype) continue;
    const used = new Set(scenes.map((item) => item.archetype));
    const replacement = ARCHETYPES.find((candidate) => !used.has(candidate) && candidate !== previous.archetype) ?? ARCHETYPES.find((candidate) => candidate !== previous.archetype) ?? "depth-push";
    current.archetype = replacement;
  }
  return { scenes };
}
var SCENE_BLOCK_SYSTEM = [
  "\u0623\u0646\u062A \u0645\u062E\u0631\u062C \u0645\u0648\u0634\u0646 \u062C\u0631\u0627\u0641\u064A\u0643\u0633 \u062A\u0646\u0641\u064A\u0630\u064A \u0641\u064A \u0645\u064A\u062F\u064A\u0627\u0646 \u0633\u062A\u0648\u062F\u064A\u0648.",
  "\u062A\u0643\u062A\u0628 \u0645\u0634\u0647\u062F\u0627\u064B \u0648\u0627\u062D\u062F\u0627\u064B \u0641\u0642\u0637 \u0643\u062F\u0627\u0644\u0629 JS \u0645\u0633\u062A\u0642\u0644\u0629 \u062A\u064F\u0636\u0627\u0641 \u0625\u0644\u0649 \u062E\u0637 \u0632\u0645\u0646\u064A \u0645\u0648\u062C\u0648\u062F.",
  "",
  "\u0627\u0644\u0639\u0642\u062F:",
  "- \u0627\u0644\u062F\u0627\u0644\u0629: window.__SCENE_<INDEX> = function (tl, at, S, B) { ... };",
  "- tl \u062E\u0637 GSAP \u0632\u0645\u0646\u064A \u0642\u0627\u0626\u0645\u060C at \u062B\u0627\u0646\u064A\u0629 \u0628\u062F\u0627\u064A\u0629 \u0627\u0644\u0645\u0634\u0647\u062F \u0639\u0644\u0649 \u0627\u0644\u062E\u0637. \u0643\u0644 \u0627\u0644\u062D\u0631\u0643\u0629 \u062A\u064F\u0636\u0627\u0641 \u0628\u0625\u0632\u0627\u062D\u0627\u062A at + <\u062B\u0627\u0646\u064A\u0629 \u062F\u0627\u062E\u0644 \u0627\u0644\u0645\u0634\u0647\u062F>.",
  "- S \u062B\u0648\u0627\u0628\u062A \u0627\u0644\u0633\u062A\u0627\u064A\u0644\u060C B \u0644\u0648\u062D\u0629 \u0627\u0644\u0639\u0644\u0627\u0645\u0629. \u0644\u0627 \u062A\u064F\u062B\u0628\u0651\u062A \u0623\u0631\u0642\u0627\u0645\u0627\u064B \u064A\u062F\u0648\u064A\u0627\u064B \u0625\u0646 \u0643\u0627\u0646\u062A \u0641\u064A S.",
  "- \u0627\u0628\u0646\u0650 \u0639\u0646\u0627\u0635\u0631 DOM/SVG \u0628\u0646\u0641\u0633\u0643 \u0648\u0623\u0636\u0641\u0647\u0627 \u0625\u0644\u0649 document.getElementById('stage')\u060C \u0648\u0623\u0632\u0644 \u0645\u0627 \u0623\u0636\u0641\u062A\u0647 \u0639\u0646\u062F \u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u0645\u0634\u0647\u062F (tl.set \u0623\u0648 onComplete) \u0643\u064A \u0644\u0627 \u062A\u062A\u0631\u0627\u0643\u0645.",
  "- \u062D\u0631\u0643\u0629 \u0645\u0633\u062A\u0645\u0631\u0629: \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627 \u0623\u0648 \u0627\u0644\u062E\u0644\u0641\u064A\u0629 \u062A\u062A\u062D\u0631\u0643 \u062E\u0644\u0627\u0644 \u0627\u0644\u0645\u0634\u0647\u062F \u0643\u0644\u0647\u060C \u0644\u0627 \u0634\u064A\u0621 \u0633\u0627\u0643\u0646.",
  "- \u0643\u0644 \u0642\u0631\u0627\u0621\u0629 \u0645\u0646 S \u0645\u062D\u0645\u064A\u0629 \u0628\u0642\u064A\u0645\u0629 \u0628\u062F\u064A\u0644\u0629: const v = (S.g && S.g.key) ?? <\u0631\u0642\u0645 \u0645\u0639\u0642\u0648\u0644>; \u0644\u0627 \u062A\u0642\u0631\u0623 \u0645\u0633\u0627\u0631\u0627\u064B \u063A\u064A\u0631 \u0645\u0630\u0643\u0648\u0631 \u0641\u064A \u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u062B\u0648\u0627\u0628\u062A.",
  "- \u0644\u0627 \u062A\u0641\u062A\u0631\u0636 \u0639\u0646\u0627\u0635\u0631 \u062C\u0627\u0647\u0632\u0629 \u0641\u064A \u0627\u0644\u0635\u0641\u062D\u0629 \u0625\u0644\u0627 stage\u061B \u0623\u0646\u0634\u0626 \u0643\u0644 \u0645\u0627 \u062A\u062D\u062A\u0627\u062C\u0647 \u0628\u0646\u0641\u0633\u0643.",
  "- \u0645\u0645\u0646\u0648\u0639 fetch \u0623\u0648 import() \u0623\u0648 document.write \u0623\u0648 eval. \u0644\u0627 \u0635\u0648\u062A.",
  "",
  "\u0623\u0639\u0650\u062F \u0627\u0644\u0643\u0648\u062F \u0641\u0642\u0637 \u062F\u0627\u062E\u0644 \u0643\u062A\u0644\u0629 \u0648\u0627\u062D\u062F\u0629 \u062A\u0628\u062F\u0623 \u0628\u0640 js."
].join("\n");
function constantKeys(source) {
  const paths = /* @__PURE__ */ new Set();
  for (const match of source.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*\{/g)) if (match[1]) paths.add(match[1]);
  for (const match of source.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*(-?[0-9.]+)/g)) if (match[1]) paths.add(match[1]);
  return [...paths].slice(0, 120).join(", ");
}
function blockPrompt(input, sceneIndex, neighbours, plan) {
  const scene = input.sheet.scenes.find((candidate) => candidate.index === sceneIndex);
  if (!scene) throw new ModelError(`\u0627\u0644\u0645\u0634\u0647\u062F ${sceneIndex} \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F`);
  return `${SCENE_BLOCK_SYSTEM}

## \u0627\u0644\u062D\u0632\u0645\u0629
\u0627\u0644\u0645\u0642\u0627\u0633 ${input.canvas.width}\xD7${input.canvas.height} \u0639\u0646\u062F ${input.canvas.fps} \u0625\u0637\u0627\u0631\u0627\u064B.
### \u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u062B\u0648\u0627\u0628\u062A \u0627\u0644\u0645\u0648\u062C\u0648\u062F\u0629 \u0641\u0639\u0644\u0627\u064B (\u0644\u0627 \u062A\u062E\u062A\u0631\u0639 \u063A\u064A\u0631\u0647\u0627)
${constantKeys(input.constantsSource)}

### \u0627\u0644\u062B\u0648\u0627\u0628\u062A
\`\`\`js
${input.constantsSource.slice(0, 18e3)}
\`\`\`
${input.motionLibSource ? `### \u0623\u0645\u062B\u0644\u0629 \u0645\u0646 \u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u062D\u0632\u0645\u0629 \u0646\u0641\u0633\u0647\u0627
\`\`\`js
${input.motionLibSource.slice(0, 8e3)}
\`\`\`
` : ""}
## \u0627\u0644\u0645\u0634\u0647\u062F \u0627\u0644\u0645\u0637\u0644\u0648\u0628
\u0631\u0642\u0645\u0647 ${scene.index} \xB7 \u0645\u0646 ${scene.startSec.toFixed(2)} \u0625\u0644\u0649 ${scene.endSec.toFixed(2)} (${(scene.endSec - scene.startSec).toFixed(2)} \u062B\u0627\u0646\u064A\u0629)
\u0627\u0644\u0646\u0635: ${JSON.stringify(scene.onScreenText)}
\u0627\u0644\u0641\u0643\u0631\u0629: ${scene.idea.object} / ${scene.idea.action} / ${scene.idea.result}
\u0627\u0644\u0639\u0646\u0627\u0635\u0631: ${scene.elements.map((el) => el.name).join(", ") || "\u0627\u062E\u062A\u0631\u0647\u0627 \u0628\u0646\u0641\u0633\u0643"}
\u0627\u0644\u0627\u0646\u062A\u0642\u0627\u0644 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0644\u0644\u062E\u0631\u0648\u062C: ${scene.transition}
\u0627\u0644\u0644\u0648\u0646: ${scene.accentColor}
\u0627\u0644\u0643\u0644\u0645\u0627\u062A \u0628\u062A\u0648\u0642\u064A\u062A\u0647\u0627: ${JSON.stringify(scene.words?.slice(0, 40) ?? [])}

## \u062C\u064A\u0631\u0627\u0646\u0647 (\u0644\u062A\u062E\u062A\u0644\u0641 \u0627\u0644\u062A\u0631\u0643\u064A\u0628\u0629 \u0639\u0646\u0647\u0645)
${neighbours}
${plan ? `
## \u062A\u0639\u064A\u064A\u0646 \u0647\u0630\u0627 \u0627\u0644\u0645\u0634\u0647\u062F (\u0645\u0644\u0632\u0645)
- \u0627\u0644\u0646\u0645\u0637 \u0627\u0644\u0628\u0635\u0631\u064A: ${plan.archetype}
- \u0627\u0644\u0643\u0627\u0645\u064A\u0631\u0627: ${plan.camera}
- \u0627\u0644\u0627\u0646\u062A\u0642\u0627\u0644 \u0644\u0644\u062E\u0631\u0648\u062C: ${plan.transition}
- \u062C\u0631\u062F \u0623\u0635\u0648\u0644 \u0627\u0644\u0645\u0634\u0647\u062F: ${plan.assets.map((asset) => `${asset.name} (${asset.status})`).join(", ")}
  \u0643\u0644 \u0623\u0635\u0644 \u062D\u0627\u0644\u062A\u0647 code \u064A\u064F\u0631\u0633\u0645 \u0628\u064A\u062F\u0643 (SVG \u0623\u0648 \u0623\u0634\u0643\u0627\u0644 CSS) \u062F\u0627\u062E\u0644 \u0627\u0644\u0645\u0634\u0647\u062F \u0648\u064A\u064F\u0633\u0645\u0651\u0649 \u0641\u064A \u0627\u0644\u0643\u0648\u062F \u0628\u0627\u0633\u0645\u0647 \u0623\u0639\u0644\u0627\u0647.
  \u0627\u0644\u0623\u0635\u0644 \u062D\u0627\u0644\u062A\u0647 ready \u064A\u064F\u0642\u0631\u0623 \u0645\u0646 \u0627\u0644\u062D\u0632\u0645\u0629 \u0625\u0646 \u0644\u0632\u0645. \u0644\u0627 \u0634\u064A\u0621 \u064A\u064F\u062A\u0631\u0643 \u0646\u0627\u0626\u0628\u0627\u064B.
- \u0643\u0631\u062A \u0623\u0648 \u0625\u0637\u0627\u0631 \u0641\u0627\u0631\u063A \u0628\u0644\u0627 \u0639\u0646\u0635\u0631 = \u0639\u064A\u0628 \u0645\u0631\u0641\u0648\u0636.
${plan.sfx ? `- \u0645\u0624\u062B\u0631 \u0635\u0648\u062A\u064A \u0645\u0642\u062A\u0631\u062D (\u0644\u0627 \u062A\u0634\u063A\u0651\u0644\u0647\u060C \u0641\u0642\u0637 \u0627\u0630\u0643\u0631\u0647 \u0641\u064A \u062A\u0639\u0644\u064A\u0642): ${plan.sfx}` : ""}
` : ""}

\u0627\u0643\u062A\u0628 window.__SCENE_${scene.index} \u0627\u0644\u0622\u0646.`;
}
function normalizeBlock(text, index) {
  const clean = text.replace(/^\s*```[a-zA-Z]*\s*$/gm, "").replace(/```[a-zA-Z]*/g, "").replace(/^\s*js\s*$/gm, "").trim();
  const marker = new RegExp(`window\\.__SCENE_${index}\\s*=\\s*function`);
  const at = clean.search(marker);
  const out = at > 0 ? clean.slice(at) : clean;
  const next = /\n\s*window\.__SCENE_\d+\s*=/.exec(out.slice(1));
  let body = (next ? out.slice(0, next.index + 1) : out).trim();
  body = body.replace(/(\n\s*\}\)\s*\(\s*\)\s*;?\s*)+$/g, "").trim();
  if (!body.endsWith("};") && !body.endsWith("}")) body += "\n};";
  return body;
}
async function writeSceneBlock(config2, input, index, plan, neighbours) {
  return sceneBlock(config2, input, index, neighbours, plan);
}
async function sceneBlock(config2, input, index, neighbours, plan, repairNote) {
  const base = blockPrompt(input, index, neighbours, plan);
  const prompt = repairNote ? `${base}

## \u0645\u062D\u0627\u0648\u0644\u062A\u0643 \u0627\u0644\u0633\u0627\u0628\u0642\u0629 \u0631\u064F\u0641\u0636\u062A
${repairNote}
\u0623\u0639\u0650\u062F \u0627\u0644\u0643\u062A\u0644\u0629 \u0643\u0627\u0645\u0644\u0629 \u0645\u0639 \u062A\u0646\u0641\u064A\u0630 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u062D\u0631\u0641\u064A\u0627\u064B.` : base;
  const text = normalizeBlock(await generate(config2.apiKey, config2.model, prompt, repairNote ? 0.4 : 0.9), index);
  if (!new RegExp(`window\\.__SCENE_${index}\\s*=\\s*function`).test(text)) {
    throw new ModelError(`\u0643\u062A\u0644\u0629 \u0627\u0644\u0645\u0634\u0647\u062F ${index} \u0644\u0627 \u062A\u0639\u0631\u0651\u0641 \u062F\u0627\u0644\u062A\u0647\u0627`);
  }
  try {
    new Function(text);
  } catch (error) {
    const tail = text.slice(-120).replace(/\s+/g, " ");
    throw new ModelError(`\u0643\u062A\u0644\u0629 \u0627\u0644\u0645\u0634\u0647\u062F ${index} \u0641\u064A\u0647\u0627 \u062E\u0637\u0623 \u0646\u062D\u0648\u064A: ${error instanceof Error ? error.message : String(error)} | \u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u0643\u062A\u0644\u0629: ${tail}`);
  }
  return text;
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

// apps/server/src/store.ts
import { promises as fs6 } from "node:fs";
import path7 from "node:path";
import { randomUUID } from "node:crypto";

// node_modules/@neondatabase/serverless/index.mjs
var Ro = Object.create;
var Ie = Object.defineProperty;
var Lo = Object.getOwnPropertyDescriptor;
var Bo = Object.getOwnPropertyNames;
var Fo = Object.getPrototypeOf;
var Mo = Object.prototype.hasOwnProperty;
var ko = (r, e, t) => e in r ? Ie(r, e, { enumerable: true, configurable: true, writable: true, value: t }) : r[e] = t;
var a = (r, e) => Ie(r, "name", { value: e, configurable: true });
var K = (r, e, t) => () => {
  if (t) throw t[0];
  try {
    return r && (e = r(r = 0)), e;
  } catch (n) {
    throw t = [n], n;
  }
};
var T = (r, e) => () => {
  try {
    return e || r((e = { exports: {} }).exports, e), e.exports;
  } catch (t) {
    throw e = 0, t;
  }
};
var se = (r, e) => {
  for (var t in e) Ie(r, t, { get: e[t], enumerable: true });
};
var Dn = (r, e, t, n) => {
  if (e && typeof e == "object" || typeof e == "function") for (let i of Bo(e)) !Mo.call(r, i) && i !== t && Ie(r, i, { get: () => e[i], enumerable: !(n = Lo(e, i)) || n.enumerable });
  return r;
};
var we = (r, e, t) => (t = r != null ? Ro(Fo(r)) : {}, Dn(e || !r || !r.__esModule ? Ie(t, "default", { value: r, enumerable: true }) : t, r));
var O = (r) => Dn(Ie({}, "__esModule", { value: true }), r);
var E = (r, e, t) => ko(r, typeof e != "symbol" ? e + "" : e, t);
var Nn = T((lt) => {
  "use strict";
  h();
  lt.byteLength = Uo;
  lt.toByteArray = Qo;
  lt.fromByteArray = Wo;
  var le = [], X = [], Oo = typeof Uint8Array < "u" ? Uint8Array : Array, qt = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  for (Ae = 0, Qn = qt.length; Ae < Qn; ++Ae) le[Ae] = qt[Ae], X[qt.charCodeAt(Ae)] = Ae;
  var Ae, Qn;
  X[45] = 62;
  X[95] = 63;
  function qn(r) {
    var e = r.length;
    if (e % 4 > 0) throw new Error("Invalid string. Length must be a multiple of 4");
    var t = r.indexOf("=");
    t === -1 && (t = e);
    var n = t === e ? 0 : 4 - t % 4;
    return [t, n];
  }
  a(qn, "getLens");
  function Uo(r) {
    var e = qn(r), t = e[0], n = e[1];
    return (t + n) * 3 / 4 - n;
  }
  a(Uo, "byteLength");
  function Do(r, e, t) {
    return (e + t) * 3 / 4 - t;
  }
  a(Do, "_byteLength");
  function Qo(r) {
    var e, t = qn(r), n = t[0], i = t[1], s = new Oo(Do(r, n, i)), o = 0, u = i > 0 ? n - 4 : n, c;
    for (c = 0; c < u; c += 4) e = X[r.charCodeAt(c)] << 18 | X[r.charCodeAt(c + 1)] << 12 | X[r.charCodeAt(c + 2)] << 6 | X[r.charCodeAt(
      c + 3
    )], s[o++] = e >> 16 & 255, s[o++] = e >> 8 & 255, s[o++] = e & 255;
    return i === 2 && (e = X[r.charCodeAt(c)] << 2 | X[r.charCodeAt(
      c + 1
    )] >> 4, s[o++] = e & 255), i === 1 && (e = X[r.charCodeAt(c)] << 10 | X[r.charCodeAt(c + 1)] << 4 | X[r.charCodeAt(c + 2)] >> 2, s[o++] = e >> 8 & 255, s[o++] = e & 255), s;
  }
  a(Qo, "toByteArray");
  function qo(r) {
    return le[r >> 18 & 63] + le[r >> 12 & 63] + le[r >> 6 & 63] + le[r & 63];
  }
  a(qo, "tripletToBase64");
  function No(r, e, t) {
    for (var n, i = [], s = e; s < t; s += 3) n = (r[s] << 16 & 16711680) + (r[s + 1] << 8 & 65280) + (r[s + 2] & 255), i.push(qo(n));
    return i.join("");
  }
  a(No, "encodeChunk");
  function Wo(r) {
    for (var e, t = r.length, n = t % 3, i = [], s = 16383, o = 0, u = t - n; o < u; o += s) i.push(No(r, o, o + s > u ? u : o + s));
    return n === 1 ? (e = r[t - 1], i.push(le[e >> 2] + le[e << 4 & 63] + "==")) : n === 2 && (e = (r[t - 2] << 8) + r[t - 1], i.push(le[e >> 10] + le[e >> 4 & 63] + le[e << 2 & 63] + "=")), i.join("");
  }
  a(Wo, "fromByteArray");
});
var Wn = T((Nt) => {
  h();
  Nt.read = function(r, e, t, n, i) {
    var s, o, u = i * 8 - n - 1, c = (1 << u) - 1, l = c >> 1, f = -7, m = t ? i - 1 : 0, g = t ? -1 : 1, w = r[e + m];
    for (m += g, s = w & (1 << -f) - 1, w >>= -f, f += u; f > 0; s = s * 256 + r[e + m], m += g, f -= 8) ;
    for (o = s & (1 << -f) - 1, s >>= -f, f += n; f > 0; o = o * 256 + r[e + m], m += g, f -= 8) ;
    if (s === 0) s = 1 - l;
    else {
      if (s === c) return o ? NaN : (w ? -1 : 1) * (1 / 0);
      o = o + Math.pow(2, n), s = s - l;
    }
    return (w ? -1 : 1) * o * Math.pow(2, s - n);
  };
  Nt.write = function(r, e, t, n, i, s) {
    var o, u, c, l = s * 8 - i - 1, f = (1 << l) - 1, m = f >> 1, g = i === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, w = n ? 0 : s - 1, S = n ? 1 : -1, k = e < 0 || e === 0 && 1 / e < 0 ? 1 : 0;
    for (e = Math.abs(e), isNaN(e) || e === 1 / 0 ? (u = isNaN(e) ? 1 : 0, o = f) : (o = Math.floor(Math.log(e) / Math.LN2), e * (c = Math.pow(2, -o)) < 1 && (o--, c *= 2), o + m >= 1 ? e += g / c : e += g * Math.pow(2, 1 - m), e * c >= 2 && (o++, c /= 2), o + m >= f ? (u = 0, o = f) : o + m >= 1 ? (u = (e * c - 1) * Math.pow(2, i), o = o + m) : (u = e * Math.pow(2, m - 1) * Math.pow(2, i), o = 0)); i >= 8; r[t + w] = u & 255, w += S, u /= 256, i -= 8) ;
    for (o = o << i | u, l += i; l > 0; r[t + w] = o & 255, w += S, o /= 256, l -= 8) ;
    r[t + w - S] |= k * 128;
  };
});
var si = T((Be) => {
  "use strict";
  h();
  var Wt = Nn(), Re = Wn(), Hn = typeof Symbol == "function" && typeof Symbol.for == "function" ? Symbol.for("nodejs.util.inspect.custom") : null;
  Be.Buffer = p;
  Be.SlowBuffer = Vo;
  Be.INSPECT_MAX_BYTES = 50;
  var ft = 2147483647;
  Be.kMaxLength = ft;
  p.TYPED_ARRAY_SUPPORT = Ho();
  !p.TYPED_ARRAY_SUPPORT && typeof console < "u" && typeof console.error == "function" && console.error("This browser lacks typed array (Uint8Array) support which is required by `buffer` v5.x. Use `buffer` v4.x if you require old browser support.");
  function Ho() {
    try {
      let r = new Uint8Array(1), e = { foo: a(function() {
        return 42;
      }, "foo") };
      return Object.setPrototypeOf(e, Uint8Array.prototype), Object.setPrototypeOf(r, e), r.foo() === 42;
    } catch {
      return false;
    }
  }
  a(Ho, "typedArraySupport");
  Object.defineProperty(p.prototype, "parent", { enumerable: true, get: a(function() {
    if (p.isBuffer(this)) return this.buffer;
  }, "get") });
  Object.defineProperty(p.prototype, "offset", { enumerable: true, get: a(function() {
    if (p.isBuffer(
      this
    )) return this.byteOffset;
  }, "get") });
  function pe(r) {
    if (r > ft) throw new RangeError('The value "' + r + '" is invalid for option "size"');
    let e = new Uint8Array(r);
    return Object.setPrototypeOf(e, p.prototype), e;
  }
  a(pe, "createBuffer");
  function p(r, e, t) {
    if (typeof r == "number") {
      if (typeof e == "string") throw new TypeError(
        'The "string" argument must be of type string. Received type number'
      );
      return Gt(r);
    }
    return Kn(r, e, t);
  }
  a(p, "Buffer");
  p.poolSize = 8192;
  function Kn(r, e, t) {
    if (typeof r == "string") return $o(r, e);
    if (ArrayBuffer.isView(r)) return Go(r);
    if (r == null) throw new TypeError("The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof r);
    if (fe(r, ArrayBuffer) || r && fe(r.buffer, ArrayBuffer) || typeof SharedArrayBuffer < "u" && (fe(r, SharedArrayBuffer) || r && fe(
      r.buffer,
      SharedArrayBuffer
    ))) return jt(r, e, t);
    if (typeof r == "number") throw new TypeError('The "value" argument must not be of type number. Received type number');
    let n = r.valueOf && r.valueOf();
    if (n != null && n !== r) return p.from(n, e, t);
    let i = Ko(r);
    if (i) return i;
    if (typeof Symbol < "u" && Symbol.toPrimitive != null && typeof r[Symbol.toPrimitive] == "function") return p.from(r[Symbol.toPrimitive]("string"), e, t);
    throw new TypeError("The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof r);
  }
  a(Kn, "from");
  p.from = function(r, e, t) {
    return Kn(r, e, t);
  };
  Object.setPrototypeOf(
    p.prototype,
    Uint8Array.prototype
  );
  Object.setPrototypeOf(p, Uint8Array);
  function Vn(r) {
    if (typeof r != "number") throw new TypeError(
      '"size" argument must be of type number'
    );
    if (r < 0) throw new RangeError('The value "' + r + '" is invalid for option "size"');
  }
  a(Vn, "assertSize");
  function jo(r, e, t) {
    return Vn(r), r <= 0 ? pe(r) : e !== void 0 ? typeof t == "string" ? pe(r).fill(e, t) : pe(r).fill(e) : pe(r);
  }
  a(jo, "alloc");
  p.alloc = function(r, e, t) {
    return jo(r, e, t);
  };
  function Gt(r) {
    return Vn(r), pe(r < 0 ? 0 : Kt(r) | 0);
  }
  a(Gt, "allocUnsafe");
  p.allocUnsafe = function(r) {
    return Gt(
      r
    );
  };
  p.allocUnsafeSlow = function(r) {
    return Gt(r);
  };
  function $o(r, e) {
    if ((typeof e != "string" || e === "") && (e = "utf8"), !p.isEncoding(e)) throw new TypeError("Unknown encoding: " + e);
    let t = zn(r, e) | 0, n = pe(t), i = n.write(
      r,
      e
    );
    return i !== t && (n = n.slice(0, i)), n;
  }
  a($o, "fromString");
  function Ht(r) {
    let e = r.length < 0 ? 0 : Kt(r.length) | 0, t = pe(e);
    for (let n = 0; n < e; n += 1) t[n] = r[n] & 255;
    return t;
  }
  a(Ht, "fromArrayLike");
  function Go(r) {
    if (fe(r, Uint8Array)) {
      let e = new Uint8Array(r);
      return jt(e.buffer, e.byteOffset, e.byteLength);
    }
    return Ht(r);
  }
  a(Go, "fromArrayView");
  function jt(r, e, t) {
    if (e < 0 || r.byteLength < e) throw new RangeError('"offset" is outside of buffer bounds');
    if (r.byteLength < e + (t || 0)) throw new RangeError('"length" is outside of buffer bounds');
    let n;
    return e === void 0 && t === void 0 ? n = new Uint8Array(r) : t === void 0 ? n = new Uint8Array(r, e) : n = new Uint8Array(
      r,
      e,
      t
    ), Object.setPrototypeOf(n, p.prototype), n;
  }
  a(jt, "fromArrayBuffer");
  function Ko(r) {
    if (p.isBuffer(r)) {
      let e = Kt(r.length) | 0, t = pe(e);
      return t.length === 0 || r.copy(t, 0, 0, e), t;
    }
    if (r.length !== void 0) return typeof r.length != "number" || zt(r.length) ? pe(0) : Ht(r);
    if (r.type === "Buffer" && Array.isArray(r.data)) return Ht(r.data);
  }
  a(Ko, "fromObject");
  function Kt(r) {
    if (r >= ft) throw new RangeError("Attempt to allocate Buffer larger than maximum size: 0x" + ft.toString(16) + " bytes");
    return r | 0;
  }
  a(Kt, "checked");
  function Vo(r) {
    return +r != r && (r = 0), p.alloc(+r);
  }
  a(Vo, "SlowBuffer");
  p.isBuffer = a(function(e) {
    return e != null && e._isBuffer === true && e !== p.prototype;
  }, "isBuffer");
  p.compare = a(function(e, t) {
    if (fe(e, Uint8Array) && (e = p.from(e, e.offset, e.byteLength)), fe(t, Uint8Array) && (t = p.from(t, t.offset, t.byteLength)), !p.isBuffer(e) || !p.isBuffer(t)) throw new TypeError(
      'The "buf1", "buf2" arguments must be one of type Buffer or Uint8Array'
    );
    if (e === t) return 0;
    let n = e.length, i = t.length;
    for (let s = 0, o = Math.min(n, i); s < o; ++s) if (e[s] !== t[s]) {
      n = e[s], i = t[s];
      break;
    }
    return n < i ? -1 : i < n ? 1 : 0;
  }, "compare");
  p.isEncoding = a(function(e) {
    switch (String(e).toLowerCase()) {
      case "hex":
      case "utf8":
      case "utf-8":
      case "ascii":
      case "latin1":
      case "binary":
      case "base64":
      case "ucs2":
      case "ucs-2":
      case "utf16le":
      case "utf-16le":
        return true;
      default:
        return false;
    }
  }, "isEncoding");
  p.concat = a(function(e, t) {
    if (!Array.isArray(e)) throw new TypeError(
      '"list" argument must be an Array of Buffers'
    );
    if (e.length === 0) return p.alloc(0);
    let n;
    if (t === void 0)
      for (t = 0, n = 0; n < e.length; ++n) t += e[n].length;
    let i = p.allocUnsafe(t), s = 0;
    for (n = 0; n < e.length; ++n) {
      let o = e[n];
      if (fe(o, Uint8Array)) s + o.length > i.length ? (p.isBuffer(o) || (o = p.from(o)), o.copy(i, s)) : Uint8Array.prototype.set.call(i, o, s);
      else if (p.isBuffer(o)) o.copy(i, s);
      else throw new TypeError('"list" argument must be an Array of Buffers');
      s += o.length;
    }
    return i;
  }, "concat");
  function zn(r, e) {
    if (p.isBuffer(r)) return r.length;
    if (ArrayBuffer.isView(r) || fe(r, ArrayBuffer)) return r.byteLength;
    if (typeof r != "string") throw new TypeError(
      'The "string" argument must be one of type string, Buffer, or ArrayBuffer. Received type ' + typeof r
    );
    let t = r.length, n = arguments.length > 2 && arguments[2] === true;
    if (!n && t === 0) return 0;
    let i = false;
    for (; ; ) switch (e) {
      case "ascii":
      case "latin1":
      case "binary":
        return t;
      case "utf8":
      case "utf-8":
        return $t(r).length;
      case "ucs2":
      case "ucs-2":
      case "utf16le":
      case "utf-16le":
        return t * 2;
      case "hex":
        return t >>> 1;
      case "base64":
        return ii(r).length;
      default:
        if (i) return n ? -1 : $t(r).length;
        e = ("" + e).toLowerCase(), i = true;
    }
  }
  a(zn, "byteLength");
  p.byteLength = zn;
  function zo(r, e, t) {
    let n = false;
    if ((e === void 0 || e < 0) && (e = 0), e > this.length || ((t === void 0 || t > this.length) && (t = this.length), t <= 0) || (t >>>= 0, e >>>= 0, t <= e)) return "";
    for (r || (r = "utf8"); ; ) switch (r) {
      case "hex":
        return sa(this, e, t);
      case "utf8":
      case "utf-8":
        return Zn(this, e, t);
      case "ascii":
        return na(this, e, t);
      case "latin1":
      case "binary":
        return ia(
          this,
          e,
          t
        );
      case "base64":
        return ta(this, e, t);
      case "ucs2":
      case "ucs-2":
      case "utf16le":
      case "utf-16le":
        return oa(
          this,
          e,
          t
        );
      default:
        if (n) throw new TypeError("Unknown encoding: " + r);
        r = (r + "").toLowerCase(), n = true;
    }
  }
  a(
    zo,
    "slowToString"
  );
  p.prototype._isBuffer = true;
  function Ce(r, e, t) {
    let n = r[e];
    r[e] = r[t], r[t] = n;
  }
  a(Ce, "swap");
  p.prototype.swap16 = a(function() {
    let e = this.length;
    if (e % 2 !== 0) throw new RangeError("Buffer size must be a multiple of 16-bits");
    for (let t = 0; t < e; t += 2) Ce(this, t, t + 1);
    return this;
  }, "swap16");
  p.prototype.swap32 = a(function() {
    let e = this.length;
    if (e % 4 !== 0) throw new RangeError("Buffer size must be a multiple of 32-bits");
    for (let t = 0; t < e; t += 4) Ce(this, t, t + 3), Ce(this, t + 1, t + 2);
    return this;
  }, "swap32");
  p.prototype.swap64 = a(
    function() {
      let e = this.length;
      if (e % 8 !== 0) throw new RangeError("Buffer size must be a multiple of 64-bits");
      for (let t = 0; t < e; t += 8) Ce(this, t, t + 7), Ce(this, t + 1, t + 6), Ce(this, t + 2, t + 5), Ce(this, t + 3, t + 4);
      return this;
    },
    "swap64"
  );
  p.prototype.toString = a(function() {
    let e = this.length;
    return e === 0 ? "" : arguments.length === 0 ? Zn(
      this,
      0,
      e
    ) : zo.apply(this, arguments);
  }, "toString");
  p.prototype.toLocaleString = p.prototype.toString;
  p.prototype.equals = a(function(e) {
    if (!p.isBuffer(e)) throw new TypeError("Argument must be a Buffer");
    return this === e ? true : p.compare(this, e) === 0;
  }, "equals");
  p.prototype.inspect = a(function() {
    let e = "", t = Be.INSPECT_MAX_BYTES;
    return e = this.toString("hex", 0, t).replace(/(.{2})/g, "$1 ").trim(), this.length > t && (e += " ... "), "<Buffer " + e + ">";
  }, "inspect");
  Hn && (p.prototype[Hn] = p.prototype.inspect);
  p.prototype.compare = a(function(e, t, n, i, s) {
    if (fe(e, Uint8Array) && (e = p.from(e, e.offset, e.byteLength)), !p.isBuffer(e)) throw new TypeError('The "target" argument must be one of type Buffer or Uint8Array. Received type ' + typeof e);
    if (t === void 0 && (t = 0), n === void 0 && (n = e ? e.length : 0), i === void 0 && (i = 0), s === void 0 && (s = this.length), t < 0 || n > e.length || i < 0 || s > this.length) throw new RangeError("out of range index");
    if (i >= s && t >= n) return 0;
    if (i >= s) return -1;
    if (t >= n) return 1;
    if (t >>>= 0, n >>>= 0, i >>>= 0, s >>>= 0, this === e) return 0;
    let o = s - i, u = n - t, c = Math.min(o, u), l = this.slice(
      i,
      s
    ), f = e.slice(t, n);
    for (let m = 0; m < c; ++m) if (l[m] !== f[m]) {
      o = l[m], u = f[m];
      break;
    }
    return o < u ? -1 : u < o ? 1 : 0;
  }, "compare");
  function Yn(r, e, t, n, i) {
    if (r.length === 0) return -1;
    if (typeof t == "string" ? (n = t, t = 0) : t > 2147483647 ? t = 2147483647 : t < -2147483648 && (t = -2147483648), t = +t, zt(t) && (t = i ? 0 : r.length - 1), t < 0 && (t = r.length + t), t >= r.length) {
      if (i) return -1;
      t = r.length - 1;
    } else if (t < 0) if (i) t = 0;
    else return -1;
    if (typeof e == "string" && (e = p.from(
      e,
      n
    )), p.isBuffer(e)) return e.length === 0 ? -1 : jn(r, e, t, n, i);
    if (typeof e == "number") return e = e & 255, typeof Uint8Array.prototype.indexOf == "function" ? i ? Uint8Array.prototype.indexOf.call(r, e, t) : Uint8Array.prototype.lastIndexOf.call(r, e, t) : jn(r, [e], t, n, i);
    throw new TypeError("val must be string, number or Buffer");
  }
  a(Yn, "bidirectionalIndexOf");
  function jn(r, e, t, n, i) {
    let s = 1, o = r.length, u = e.length;
    if (n !== void 0 && (n = String(n).toLowerCase(), n === "ucs2" || n === "ucs-2" || n === "utf16le" || n === "utf-16le")) {
      if (r.length < 2 || e.length < 2) return -1;
      s = 2, o /= 2, u /= 2, t /= 2;
    }
    function c(f, m) {
      return s === 1 ? f[m] : f.readUInt16BE(m * s);
    }
    a(c, "read");
    let l;
    if (i) {
      let f = -1;
      for (l = t; l < o; l++) if (c(r, l) === c(e, f === -1 ? 0 : l - f)) {
        if (f === -1 && (f = l), l - f + 1 === u) return f * s;
      } else f !== -1 && (l -= l - f), f = -1;
    } else for (t + u > o && (t = o - u), l = t; l >= 0; l--) {
      let f = true;
      for (let m = 0; m < u; m++) if (c(r, l + m) !== c(e, m)) {
        f = false;
        break;
      }
      if (f) return l;
    }
    return -1;
  }
  a(jn, "arrayIndexOf");
  p.prototype.includes = a(function(e, t, n) {
    return this.indexOf(
      e,
      t,
      n
    ) !== -1;
  }, "includes");
  p.prototype.indexOf = a(function(e, t, n) {
    return Yn(this, e, t, n, true);
  }, "indexOf");
  p.prototype.lastIndexOf = a(function(e, t, n) {
    return Yn(this, e, t, n, false);
  }, "lastIndexOf");
  function Yo(r, e, t, n) {
    t = Number(t) || 0;
    let i = r.length - t;
    n ? (n = Number(n), n > i && (n = i)) : n = i;
    let s = e.length;
    n > s / 2 && (n = s / 2);
    let o;
    for (o = 0; o < n; ++o) {
      let u = parseInt(e.substr(o * 2, 2), 16);
      if (zt(u)) return o;
      r[t + o] = u;
    }
    return o;
  }
  a(Yo, "hexWrite");
  function Zo(r, e, t, n) {
    return ht($t(e, r.length - t), r, t, n);
  }
  a(Zo, "utf8Write");
  function Jo(r, e, t, n) {
    return ht(la(e), r, t, n);
  }
  a(
    Jo,
    "asciiWrite"
  );
  function Xo(r, e, t, n) {
    return ht(ii(e), r, t, n);
  }
  a(Xo, "base64Write");
  function ea(r, e, t, n) {
    return ht(
      fa(e, r.length - t),
      r,
      t,
      n
    );
  }
  a(ea, "ucs2Write");
  p.prototype.write = a(function(e, t, n, i) {
    if (t === void 0) i = "utf8", n = this.length, t = 0;
    else if (n === void 0 && typeof t == "string") i = t, n = this.length, t = 0;
    else if (isFinite(t))
      t = t >>> 0, isFinite(n) ? (n = n >>> 0, i === void 0 && (i = "utf8")) : (i = n, n = void 0);
    else throw new Error("Buffer.write(string, encoding, offset[, length]) is no longer supported");
    let s = this.length - t;
    if ((n === void 0 || n > s) && (n = s), e.length > 0 && (n < 0 || t < 0) || t > this.length) throw new RangeError("Attempt to write outside buffer bounds");
    i || (i = "utf8");
    let o = false;
    for (; ; ) switch (i) {
      case "hex":
        return Yo(this, e, t, n);
      case "utf8":
      case "utf-8":
        return Zo(this, e, t, n);
      case "ascii":
      case "latin1":
      case "binary":
        return Jo(this, e, t, n);
      case "base64":
        return Xo(this, e, t, n);
      case "ucs2":
      case "ucs-2":
      case "utf16le":
      case "utf-16le":
        return ea(this, e, t, n);
      default:
        if (o) throw new TypeError("Unknown encoding: " + i);
        i = ("" + i).toLowerCase(), o = true;
    }
  }, "write");
  p.prototype.toJSON = a(function() {
    return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
  }, "toJSON");
  function ta(r, e, t) {
    return e === 0 && t === r.length ? Wt.fromByteArray(r) : Wt.fromByteArray(r.slice(e, t));
  }
  a(ta, "base64Slice");
  function Zn(r, e, t) {
    t = Math.min(r.length, t);
    let n = [], i = e;
    for (; i < t; ) {
      let s = r[i], o = null, u = s > 239 ? 4 : s > 223 ? 3 : s > 191 ? 2 : 1;
      if (i + u <= t) {
        let c, l, f, m;
        switch (u) {
          case 1:
            s < 128 && (o = s);
            break;
          case 2:
            c = r[i + 1], (c & 192) === 128 && (m = (s & 31) << 6 | c & 63, m > 127 && (o = m));
            break;
          case 3:
            c = r[i + 1], l = r[i + 2], (c & 192) === 128 && (l & 192) === 128 && (m = (s & 15) << 12 | (c & 63) << 6 | l & 63, m > 2047 && (m < 55296 || m > 57343) && (o = m));
            break;
          case 4:
            c = r[i + 1], l = r[i + 2], f = r[i + 3], (c & 192) === 128 && (l & 192) === 128 && (f & 192) === 128 && (m = (s & 15) << 18 | (c & 63) << 12 | (l & 63) << 6 | f & 63, m > 65535 && m < 1114112 && (o = m));
        }
      }
      o === null ? (o = 65533, u = 1) : o > 65535 && (o -= 65536, n.push(o >>> 10 & 1023 | 55296), o = 56320 | o & 1023), n.push(o), i += u;
    }
    return ra(n);
  }
  a(Zn, "utf8Slice");
  var $n = 4096;
  function ra(r) {
    let e = r.length;
    if (e <= $n) return String.fromCharCode.apply(String, r);
    let t = "", n = 0;
    for (; n < e; ) t += String.fromCharCode.apply(String, r.slice(n, n += $n));
    return t;
  }
  a(ra, "decodeCodePointsArray");
  function na(r, e, t) {
    let n = "";
    t = Math.min(r.length, t);
    for (let i = e; i < t; ++i) n += String.fromCharCode(r[i] & 127);
    return n;
  }
  a(na, "asciiSlice");
  function ia(r, e, t) {
    let n = "";
    t = Math.min(r.length, t);
    for (let i = e; i < t; ++i) n += String.fromCharCode(r[i]);
    return n;
  }
  a(ia, "latin1Slice");
  function sa(r, e, t) {
    let n = r.length;
    (!e || e < 0) && (e = 0), (!t || t < 0 || t > n) && (t = n);
    let i = "";
    for (let s = e; s < t; ++s) i += ha[r[s]];
    return i;
  }
  a(sa, "hexSlice");
  function oa(r, e, t) {
    let n = r.slice(e, t), i = "";
    for (let s = 0; s < n.length - 1; s += 2) i += String.fromCharCode(n[s] + n[s + 1] * 256);
    return i;
  }
  a(oa, "utf16leSlice");
  p.prototype.slice = a(function(e, t) {
    let n = this.length;
    e = ~~e, t = t === void 0 ? n : ~~t, e < 0 ? (e += n, e < 0 && (e = 0)) : e > n && (e = n), t < 0 ? (t += n, t < 0 && (t = 0)) : t > n && (t = n), t < e && (t = e);
    let i = this.subarray(e, t);
    return Object.setPrototypeOf(i, p.prototype), i;
  }, "slice");
  function U(r, e, t) {
    if (r % 1 !== 0 || r < 0) throw new RangeError("offset is not uint");
    if (r + e > t) throw new RangeError("Trying to access beyond buffer length");
  }
  a(U, "checkOffset");
  p.prototype.readUintLE = p.prototype.readUIntLE = a(
    function(e, t, n) {
      e = e >>> 0, t = t >>> 0, n || U(e, t, this.length);
      let i = this[e], s = 1, o = 0;
      for (; ++o < t && (s *= 256); ) i += this[e + o] * s;
      return i;
    },
    "readUIntLE"
  );
  p.prototype.readUintBE = p.prototype.readUIntBE = a(function(e, t, n) {
    e = e >>> 0, t = t >>> 0, n || U(
      e,
      t,
      this.length
    );
    let i = this[e + --t], s = 1;
    for (; t > 0 && (s *= 256); ) i += this[e + --t] * s;
    return i;
  }, "readUIntBE");
  p.prototype.readUint8 = p.prototype.readUInt8 = a(
    function(e, t) {
      return e = e >>> 0, t || U(e, 1, this.length), this[e];
    },
    "readUInt8"
  );
  p.prototype.readUint16LE = p.prototype.readUInt16LE = a(function(e, t) {
    return e = e >>> 0, t || U(
      e,
      2,
      this.length
    ), this[e] | this[e + 1] << 8;
  }, "readUInt16LE");
  p.prototype.readUint16BE = p.prototype.readUInt16BE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 2, this.length), this[e] << 8 | this[e + 1];
  }, "readUInt16BE");
  p.prototype.readUint32LE = p.prototype.readUInt32LE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 4, this.length), (this[e] | this[e + 1] << 8 | this[e + 2] << 16) + this[e + 3] * 16777216;
  }, "readUInt32LE");
  p.prototype.readUint32BE = p.prototype.readUInt32BE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 4, this.length), this[e] * 16777216 + (this[e + 1] << 16 | this[e + 2] << 8 | this[e + 3]);
  }, "readUInt32BE");
  p.prototype.readBigUInt64LE = be(a(function(e) {
    e = e >>> 0, Le(e, "offset");
    let t = this[e], n = this[e + 7];
    (t === void 0 || n === void 0) && We(e, this.length - 8);
    let i = t + this[++e] * 2 ** 8 + this[++e] * 2 ** 16 + this[++e] * 2 ** 24, s = this[++e] + this[++e] * 2 ** 8 + this[++e] * 2 ** 16 + n * 2 ** 24;
    return BigInt(i) + (BigInt(s) << BigInt(32));
  }, "readBigUInt64LE"));
  p.prototype.readBigUInt64BE = be(a(function(e) {
    e = e >>> 0, Le(e, "offset");
    let t = this[e], n = this[e + 7];
    (t === void 0 || n === void 0) && We(e, this.length - 8);
    let i = t * 2 ** 24 + this[++e] * 2 ** 16 + this[++e] * 2 ** 8 + this[++e], s = this[++e] * 2 ** 24 + this[++e] * 2 ** 16 + this[++e] * 2 ** 8 + n;
    return (BigInt(i) << BigInt(
      32
    )) + BigInt(s);
  }, "readBigUInt64BE"));
  p.prototype.readIntLE = a(function(e, t, n) {
    e = e >>> 0, t = t >>> 0, n || U(
      e,
      t,
      this.length
    );
    let i = this[e], s = 1, o = 0;
    for (; ++o < t && (s *= 256); ) i += this[e + o] * s;
    return s *= 128, i >= s && (i -= Math.pow(2, 8 * t)), i;
  }, "readIntLE");
  p.prototype.readIntBE = a(function(e, t, n) {
    e = e >>> 0, t = t >>> 0, n || U(e, t, this.length);
    let i = t, s = 1, o = this[e + --i];
    for (; i > 0 && (s *= 256); ) o += this[e + --i] * s;
    return s *= 128, o >= s && (o -= Math.pow(2, 8 * t)), o;
  }, "readIntBE");
  p.prototype.readInt8 = a(function(e, t) {
    return e = e >>> 0, t || U(e, 1, this.length), this[e] & 128 ? (255 - this[e] + 1) * -1 : this[e];
  }, "readInt8");
  p.prototype.readInt16LE = a(function(e, t) {
    e = e >>> 0, t || U(
      e,
      2,
      this.length
    );
    let n = this[e] | this[e + 1] << 8;
    return n & 32768 ? n | 4294901760 : n;
  }, "readInt16LE");
  p.prototype.readInt16BE = a(function(e, t) {
    e = e >>> 0, t || U(e, 2, this.length);
    let n = this[e + 1] | this[e] << 8;
    return n & 32768 ? n | 4294901760 : n;
  }, "readInt16BE");
  p.prototype.readInt32LE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 4, this.length), this[e] | this[e + 1] << 8 | this[e + 2] << 16 | this[e + 3] << 24;
  }, "readInt32LE");
  p.prototype.readInt32BE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 4, this.length), this[e] << 24 | this[e + 1] << 16 | this[e + 2] << 8 | this[e + 3];
  }, "readInt32BE");
  p.prototype.readBigInt64LE = be(a(function(e) {
    e = e >>> 0, Le(e, "offset");
    let t = this[e], n = this[e + 7];
    (t === void 0 || n === void 0) && We(e, this.length - 8);
    let i = this[e + 4] + this[e + 5] * 2 ** 8 + this[e + 6] * 2 ** 16 + (n << 24);
    return (BigInt(i) << BigInt(
      32
    )) + BigInt(t + this[++e] * 2 ** 8 + this[++e] * 2 ** 16 + this[++e] * 2 ** 24);
  }, "readBigInt64LE"));
  p.prototype.readBigInt64BE = be(a(function(e) {
    e = e >>> 0, Le(e, "offset");
    let t = this[e], n = this[e + 7];
    (t === void 0 || n === void 0) && We(e, this.length - 8);
    let i = (t << 24) + this[++e] * 2 ** 16 + this[++e] * 2 ** 8 + this[++e];
    return (BigInt(i) << BigInt(32)) + BigInt(
      this[++e] * 2 ** 24 + this[++e] * 2 ** 16 + this[++e] * 2 ** 8 + n
    );
  }, "readBigInt64BE"));
  p.prototype.readFloatLE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 4, this.length), Re.read(this, e, true, 23, 4);
  }, "readFloatLE");
  p.prototype.readFloatBE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 4, this.length), Re.read(this, e, false, 23, 4);
  }, "readFloatBE");
  p.prototype.readDoubleLE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 8, this.length), Re.read(this, e, true, 52, 8);
  }, "readDoubleLE");
  p.prototype.readDoubleBE = a(function(e, t) {
    return e = e >>> 0, t || U(e, 8, this.length), Re.read(
      this,
      e,
      false,
      52,
      8
    );
  }, "readDoubleBE");
  function V(r, e, t, n, i, s) {
    if (!p.isBuffer(r)) throw new TypeError('"buffer" argument must be a Buffer instance');
    if (e > i || e < s) throw new RangeError('"value" argument is out of bounds');
    if (t + n > r.length) throw new RangeError("Index out of range");
  }
  a(V, "checkInt");
  p.prototype.writeUintLE = p.prototype.writeUIntLE = a(function(e, t, n, i) {
    if (e = +e, t = t >>> 0, n = n >>> 0, !i) {
      let u = Math.pow(2, 8 * n) - 1;
      V(
        this,
        e,
        t,
        n,
        u,
        0
      );
    }
    let s = 1, o = 0;
    for (this[t] = e & 255; ++o < n && (s *= 256); ) this[t + o] = e / s & 255;
    return t + n;
  }, "writeUIntLE");
  p.prototype.writeUintBE = p.prototype.writeUIntBE = a(function(e, t, n, i) {
    if (e = +e, t = t >>> 0, n = n >>> 0, !i) {
      let u = Math.pow(2, 8 * n) - 1;
      V(this, e, t, n, u, 0);
    }
    let s = n - 1, o = 1;
    for (this[t + s] = e & 255; --s >= 0 && (o *= 256); ) this[t + s] = e / o & 255;
    return t + n;
  }, "writeUIntBE");
  p.prototype.writeUint8 = p.prototype.writeUInt8 = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(this, e, t, 1, 255, 0), this[t] = e & 255, t + 1;
  }, "writeUInt8");
  p.prototype.writeUint16LE = p.prototype.writeUInt16LE = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(this, e, t, 2, 65535, 0), this[t] = e & 255, this[t + 1] = e >>> 8, t + 2;
  }, "writeUInt16LE");
  p.prototype.writeUint16BE = p.prototype.writeUInt16BE = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(this, e, t, 2, 65535, 0), this[t] = e >>> 8, this[t + 1] = e & 255, t + 2;
  }, "writeUInt16BE");
  p.prototype.writeUint32LE = p.prototype.writeUInt32LE = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(
      this,
      e,
      t,
      4,
      4294967295,
      0
    ), this[t + 3] = e >>> 24, this[t + 2] = e >>> 16, this[t + 1] = e >>> 8, this[t] = e & 255, t + 4;
  }, "writeUInt32LE");
  p.prototype.writeUint32BE = p.prototype.writeUInt32BE = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(
      this,
      e,
      t,
      4,
      4294967295,
      0
    ), this[t] = e >>> 24, this[t + 1] = e >>> 16, this[t + 2] = e >>> 8, this[t + 3] = e & 255, t + 4;
  }, "writeUInt32BE");
  function Jn(r, e, t, n, i) {
    ni(e, n, i, r, t, 7);
    let s = Number(e & BigInt(4294967295));
    r[t++] = s, s = s >> 8, r[t++] = s, s = s >> 8, r[t++] = s, s = s >> 8, r[t++] = s;
    let o = Number(e >> BigInt(32) & BigInt(4294967295));
    return r[t++] = o, o = o >> 8, r[t++] = o, o = o >> 8, r[t++] = o, o = o >> 8, r[t++] = o, t;
  }
  a(Jn, "wrtBigUInt64LE");
  function Xn(r, e, t, n, i) {
    ni(e, n, i, r, t, 7);
    let s = Number(e & BigInt(4294967295));
    r[t + 7] = s, s = s >> 8, r[t + 6] = s, s = s >> 8, r[t + 5] = s, s = s >> 8, r[t + 4] = s;
    let o = Number(e >> BigInt(32) & BigInt(4294967295));
    return r[t + 3] = o, o = o >> 8, r[t + 2] = o, o = o >> 8, r[t + 1] = o, o = o >> 8, r[t] = o, t + 8;
  }
  a(Xn, "wrtBigUInt64BE");
  p.prototype.writeBigUInt64LE = be(a(function(e, t = 0) {
    return Jn(this, e, t, BigInt(0), BigInt("0xffffffffffffffff"));
  }, "writeBigUInt64LE"));
  p.prototype.writeBigUInt64BE = be(a(function(e, t = 0) {
    return Xn(this, e, t, BigInt(0), BigInt(
      "0xffffffffffffffff"
    ));
  }, "writeBigUInt64BE"));
  p.prototype.writeIntLE = a(function(e, t, n, i) {
    if (e = +e, t = t >>> 0, !i) {
      let c = Math.pow(2, 8 * n - 1);
      V(this, e, t, n, c - 1, -c);
    }
    let s = 0, o = 1, u = 0;
    for (this[t] = e & 255; ++s < n && (o *= 256); )
      e < 0 && u === 0 && this[t + s - 1] !== 0 && (u = 1), this[t + s] = (e / o >> 0) - u & 255;
    return t + n;
  }, "writeIntLE");
  p.prototype.writeIntBE = a(function(e, t, n, i) {
    if (e = +e, t = t >>> 0, !i) {
      let c = Math.pow(2, 8 * n - 1);
      V(this, e, t, n, c - 1, -c);
    }
    let s = n - 1, o = 1, u = 0;
    for (this[t + s] = e & 255; --s >= 0 && (o *= 256); ) e < 0 && u === 0 && this[t + s + 1] !== 0 && (u = 1), this[t + s] = (e / o >> 0) - u & 255;
    return t + n;
  }, "writeIntBE");
  p.prototype.writeInt8 = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(this, e, t, 1, 127, -128), e < 0 && (e = 255 + e + 1), this[t] = e & 255, t + 1;
  }, "writeInt8");
  p.prototype.writeInt16LE = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(this, e, t, 2, 32767, -32768), this[t] = e & 255, this[t + 1] = e >>> 8, t + 2;
  }, "writeInt16LE");
  p.prototype.writeInt16BE = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(this, e, t, 2, 32767, -32768), this[t] = e >>> 8, this[t + 1] = e & 255, t + 2;
  }, "writeInt16BE");
  p.prototype.writeInt32LE = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(
      this,
      e,
      t,
      4,
      2147483647,
      -2147483648
    ), this[t] = e & 255, this[t + 1] = e >>> 8, this[t + 2] = e >>> 16, this[t + 3] = e >>> 24, t + 4;
  }, "writeInt32LE");
  p.prototype.writeInt32BE = a(function(e, t, n) {
    return e = +e, t = t >>> 0, n || V(
      this,
      e,
      t,
      4,
      2147483647,
      -2147483648
    ), e < 0 && (e = 4294967295 + e + 1), this[t] = e >>> 24, this[t + 1] = e >>> 16, this[t + 2] = e >>> 8, this[t + 3] = e & 255, t + 4;
  }, "writeInt32BE");
  p.prototype.writeBigInt64LE = be(a(function(e, t = 0) {
    return Jn(this, e, t, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
  }, "writeBigInt64LE"));
  p.prototype.writeBigInt64BE = be(
    a(function(e, t = 0) {
      return Xn(this, e, t, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
    }, "writeBigInt64BE")
  );
  function ei(r, e, t, n, i, s) {
    if (t + n > r.length) throw new RangeError("Index out of range");
    if (t < 0) throw new RangeError("Index out of range");
  }
  a(ei, "checkIEEE754");
  function ti(r, e, t, n, i) {
    return e = +e, t = t >>> 0, i || ei(r, e, t, 4, 34028234663852886e22, -34028234663852886e22), Re.write(r, e, t, n, 23, 4), t + 4;
  }
  a(
    ti,
    "writeFloat"
  );
  p.prototype.writeFloatLE = a(function(e, t, n) {
    return ti(this, e, t, true, n);
  }, "writeFloatLE");
  p.prototype.writeFloatBE = a(function(e, t, n) {
    return ti(this, e, t, false, n);
  }, "writeFloatBE");
  function ri(r, e, t, n, i) {
    return e = +e, t = t >>> 0, i || ei(r, e, t, 8, 17976931348623157e292, -17976931348623157e292), Re.write(
      r,
      e,
      t,
      n,
      52,
      8
    ), t + 8;
  }
  a(ri, "writeDouble");
  p.prototype.writeDoubleLE = a(function(e, t, n) {
    return ri(this, e, t, true, n);
  }, "writeDoubleLE");
  p.prototype.writeDoubleBE = a(function(e, t, n) {
    return ri(this, e, t, false, n);
  }, "writeDoubleBE");
  p.prototype.copy = a(function(e, t, n, i) {
    if (!p.isBuffer(e)) throw new TypeError("argument should be a Buffer");
    if (n || (n = 0), !i && i !== 0 && (i = this.length), t >= e.length && (t = e.length), t || (t = 0), i > 0 && i < n && (i = n), i === n || e.length === 0 || this.length === 0) return 0;
    if (t < 0) throw new RangeError("targetStart out of bounds");
    if (n < 0 || n >= this.length) throw new RangeError("Index out of range");
    if (i < 0) throw new RangeError("sourceEnd out of bounds");
    i > this.length && (i = this.length), e.length - t < i - n && (i = e.length - t + n);
    let s = i - n;
    return this === e && typeof Uint8Array.prototype.copyWithin == "function" ? this.copyWithin(t, n, i) : Uint8Array.prototype.set.call(e, this.subarray(n, i), t), s;
  }, "copy");
  p.prototype.fill = a(function(e, t, n, i) {
    if (typeof e == "string") {
      if (typeof t == "string" ? (i = t, t = 0, n = this.length) : typeof n == "string" && (i = n, n = this.length), i !== void 0 && typeof i != "string") throw new TypeError("encoding must be a string");
      if (typeof i == "string" && !p.isEncoding(i)) throw new TypeError(
        "Unknown encoding: " + i
      );
      if (e.length === 1) {
        let o = e.charCodeAt(0);
        (i === "utf8" && o < 128 || i === "latin1") && (e = o);
      }
    } else typeof e == "number" ? e = e & 255 : typeof e == "boolean" && (e = Number(e));
    if (t < 0 || this.length < t || this.length < n) throw new RangeError("Out of range index");
    if (n <= t) return this;
    t = t >>> 0, n = n === void 0 ? this.length : n >>> 0, e || (e = 0);
    let s;
    if (typeof e == "number") for (s = t; s < n; ++s) this[s] = e;
    else {
      let o = p.isBuffer(e) ? e : p.from(
        e,
        i
      ), u = o.length;
      if (u === 0) throw new TypeError('The value "' + e + '" is invalid for argument "value"');
      for (s = 0; s < n - t; ++s) this[s + t] = o[s % u];
    }
    return this;
  }, "fill");
  var Pe = {};
  function Vt(r, e, t) {
    var n;
    Pe[r] = (n = class extends t {
      constructor() {
        super(), Object.defineProperty(this, "message", { value: e.apply(this, arguments), writable: true, configurable: true }), this.name = `${this.name} [${r}]`, this.stack, delete this.name;
      }
      get code() {
        return r;
      }
      set code(s) {
        Object.defineProperty(
          this,
          "code",
          { configurable: true, enumerable: true, value: s, writable: true }
        );
      }
      toString() {
        return `${this.name} [${r}]: ${this.message}`;
      }
    }, a(n, "NodeError"), n);
  }
  a(Vt, "E");
  Vt("ERR_BUFFER_OUT_OF_BOUNDS", function(r) {
    return r ? `${r} is outside of buffer bounds` : "Attempt to access memory outside buffer bounds";
  }, RangeError);
  Vt(
    "ERR_INVALID_ARG_TYPE",
    function(r, e) {
      return `The "${r}" argument must be of type number. Received type ${typeof e}`;
    },
    TypeError
  );
  Vt("ERR_OUT_OF_RANGE", function(r, e, t) {
    let n = `The value of "${r}" is out of range.`, i = t;
    return Number.isInteger(t) && Math.abs(t) > 2 ** 32 ? i = Gn(String(t)) : typeof t == "bigint" && (i = String(
      t
    ), (t > BigInt(2) ** BigInt(32) || t < -(BigInt(2) ** BigInt(32))) && (i = Gn(i)), i += "n"), n += ` It must be ${e}. Received ${i}`, n;
  }, RangeError);
  function Gn(r) {
    let e = "", t = r.length, n = r[0] === "-" ? 1 : 0;
    for (; t >= n + 4; t -= 3) e = `_${r.slice(t - 3, t)}${e}`;
    return `${r.slice(0, t)}${e}`;
  }
  a(Gn, "addNumericalSeparator");
  function aa(r, e, t) {
    Le(e, "offset"), (r[e] === void 0 || r[e + t] === void 0) && We(e, r.length - (t + 1));
  }
  a(aa, "checkBounds");
  function ni(r, e, t, n, i, s) {
    if (r > t || r < e) {
      let o = typeof e == "bigint" ? "n" : "", u;
      throw s > 3 ? e === 0 || e === BigInt(0) ? u = `>= 0${o} and < 2${o} ** ${(s + 1) * 8}${o}` : u = `>= -(2${o} ** ${(s + 1) * 8 - 1}${o}) and < 2 ** ${(s + 1) * 8 - 1}${o}` : u = `>= ${e}${o} and <= ${t}${o}`, new Pe.ERR_OUT_OF_RANGE("value", u, r);
    }
    aa(n, i, s);
  }
  a(ni, "checkIntBI");
  function Le(r, e) {
    if (typeof r != "number") throw new Pe.ERR_INVALID_ARG_TYPE(e, "number", r);
  }
  a(Le, "validateNumber");
  function We(r, e, t) {
    throw Math.floor(r) !== r ? (Le(r, t), new Pe.ERR_OUT_OF_RANGE(t || "offset", "an integer", r)) : e < 0 ? new Pe.ERR_BUFFER_OUT_OF_BOUNDS() : new Pe.ERR_OUT_OF_RANGE(t || "offset", `>= ${t ? 1 : 0} and <= ${e}`, r);
  }
  a(We, "boundsError");
  var ua = /[^+/0-9A-Za-z-_]/g;
  function ca(r) {
    if (r = r.split("=")[0], r = r.trim().replace(ua, ""), r.length < 2) return "";
    for (; r.length % 4 !== 0; ) r = r + "=";
    return r;
  }
  a(ca, "base64clean");
  function $t(r, e) {
    e = e || 1 / 0;
    let t, n = r.length, i = null, s = [];
    for (let o = 0; o < n; ++o) {
      if (t = r.charCodeAt(o), t > 55295 && t < 57344) {
        if (!i) {
          if (t > 56319) {
            (e -= 3) > -1 && s.push(239, 191, 189);
            continue;
          } else if (o + 1 === n) {
            (e -= 3) > -1 && s.push(239, 191, 189);
            continue;
          }
          i = t;
          continue;
        }
        if (t < 56320) {
          (e -= 3) > -1 && s.push(239, 191, 189), i = t;
          continue;
        }
        t = (i - 55296 << 10 | t - 56320) + 65536;
      } else i && (e -= 3) > -1 && s.push(239, 191, 189);
      if (i = null, t < 128) {
        if ((e -= 1) < 0) break;
        s.push(t);
      } else if (t < 2048) {
        if ((e -= 2) < 0) break;
        s.push(t >> 6 | 192, t & 63 | 128);
      } else if (t < 65536) {
        if ((e -= 3) < 0) break;
        s.push(t >> 12 | 224, t >> 6 & 63 | 128, t & 63 | 128);
      } else if (t < 1114112) {
        if ((e -= 4) < 0) break;
        s.push(t >> 18 | 240, t >> 12 & 63 | 128, t >> 6 & 63 | 128, t & 63 | 128);
      } else throw new Error("Invalid code point");
    }
    return s;
  }
  a($t, "utf8ToBytes");
  function la(r) {
    let e = [];
    for (let t = 0; t < r.length; ++t) e.push(r.charCodeAt(t) & 255);
    return e;
  }
  a(
    la,
    "asciiToBytes"
  );
  function fa(r, e) {
    let t, n, i, s = [];
    for (let o = 0; o < r.length && !((e -= 2) < 0); ++o) t = r.charCodeAt(
      o
    ), n = t >> 8, i = t % 256, s.push(i), s.push(n);
    return s;
  }
  a(fa, "utf16leToBytes");
  function ii(r) {
    return Wt.toByteArray(
      ca(r)
    );
  }
  a(ii, "base64ToBytes");
  function ht(r, e, t, n) {
    let i;
    for (i = 0; i < n && !(i + t >= e.length || i >= r.length); ++i)
      e[i + t] = r[i];
    return i;
  }
  a(ht, "blitBuffer");
  function fe(r, e) {
    return r instanceof e || r != null && r.constructor != null && r.constructor.name != null && r.constructor.name === e.name;
  }
  a(fe, "isInstance");
  function zt(r) {
    return r !== r;
  }
  a(zt, "numberIsNaN");
  var ha = function() {
    let r = "0123456789abcdef", e = new Array(256);
    for (let t = 0; t < 16; ++t) {
      let n = t * 16;
      for (let i = 0; i < 16; ++i) e[n + i] = r[t] + r[i];
    }
    return e;
  }();
  function be(r) {
    return typeof BigInt > "u" ? pa : r;
  }
  a(be, "defineBigIntMethod");
  function pa() {
    throw new Error("BigInt not supported");
  }
  a(pa, "BufferBigIntNotDefined");
});
var b;
var x;
var v;
var d;
var y;
var h = K(() => {
  "use strict";
  b = globalThis, x = globalThis.setImmediate ?? ((r) => setTimeout(r, 0)), v = globalThis.clearImmediate ?? ((r) => clearTimeout(r)), d = typeof globalThis.Buffer == "function" && typeof globalThis.Buffer.allocUnsafe == "function" ? globalThis.Buffer : si().Buffer, y = globalThis.process ?? {};
  y.env ?? (y.env = {});
  try {
    y.nextTick(() => {
    });
  } catch {
    let e = Promise.resolve();
    y.nextTick = e.then.bind(e);
  }
});
var ve = T((Af, Xt) => {
  "use strict";
  h();
  var Fe = typeof Reflect == "object" ? Reflect : null, yi = Fe && typeof Fe.apply == "function" ? Fe.apply : a(function(e, t, n) {
    return Function.prototype.apply.call(e, t, n);
  }, "ReflectApply"), bt;
  Fe && typeof Fe.ownKeys == "function" ? bt = Fe.ownKeys : Object.getOwnPropertySymbols ? bt = a(function(e) {
    return Object.getOwnPropertyNames(e).concat(Object.getOwnPropertySymbols(e));
  }, "ReflectOwnKeys") : bt = a(function(e) {
    return Object.getOwnPropertyNames(e);
  }, "ReflectOwnKeys");
  function Pa(r) {
    console && console.warn && console.warn(r);
  }
  a(
    Pa,
    "ProcessEmitWarning"
  );
  var gi = Number.isNaN || a(function(e) {
    return e !== e;
  }, "NumberIsNaN");
  function P() {
    P.init.call(this);
  }
  a(P, "EventEmitter");
  Xt.exports = P;
  Xt.exports.once = Fa;
  P.EventEmitter = P;
  P.prototype._events = void 0;
  P.prototype._eventsCount = 0;
  P.prototype._maxListeners = void 0;
  var mi = 10;
  function xt(r) {
    if (typeof r != "function") throw new TypeError('The "listener" argument must be of type Function. Received type ' + typeof r);
  }
  a(xt, "checkListener");
  Object.defineProperty(P, "defaultMaxListeners", { enumerable: true, get: a(function() {
    return mi;
  }, "get"), set: a(
    function(r) {
      if (typeof r != "number" || r < 0 || gi(r)) throw new RangeError('The value of "defaultMaxListeners" is out of range. It must be a non-negative number. Received ' + r + ".");
      mi = r;
    },
    "set"
  ) });
  P.init = function() {
    (this._events === void 0 || this._events === Object.getPrototypeOf(this)._events) && (this._events = /* @__PURE__ */ Object.create(null), this._eventsCount = 0), this._maxListeners = this._maxListeners || void 0;
  };
  P.prototype.setMaxListeners = a(function(e) {
    if (typeof e != "number" || e < 0 || gi(e)) throw new RangeError('The value of "n" is out of range. It must be a non-negative number. Received ' + e + ".");
    return this._maxListeners = e, this;
  }, "setMaxListeners");
  function wi(r) {
    return r._maxListeners === void 0 ? P.defaultMaxListeners : r._maxListeners;
  }
  a(wi, "_getMaxListeners");
  P.prototype.getMaxListeners = a(function() {
    return wi(this);
  }, "getMaxListeners");
  P.prototype.emit = a(function(e) {
    for (var t = [], n = 1; n < arguments.length; n++) t.push(arguments[n]);
    var i = e === "error", s = this._events;
    if (s !== void 0) i = i && s.error === void 0;
    else if (!i) return false;
    if (i) {
      var o;
      if (t.length > 0 && (o = t[0]), o instanceof Error) throw o;
      var u = new Error("Unhandled error." + (o ? " (" + o.message + ")" : ""));
      throw u.context = o, u;
    }
    var c = s[e];
    if (c === void 0) return false;
    if (typeof c == "function") yi(c, this, t);
    else for (var l = c.length, f = Ei(c, l), n = 0; n < l; ++n) yi(f[n], this, t);
    return true;
  }, "emit");
  function bi(r, e, t, n) {
    var i, s, o;
    if (xt(
      t
    ), s = r._events, s === void 0 ? (s = r._events = /* @__PURE__ */ Object.create(null), r._eventsCount = 0) : (s.newListener !== void 0 && (r.emit("newListener", e, t.listener ? t.listener : t), s = r._events), o = s[e]), o === void 0) o = s[e] = t, ++r._eventsCount;
    else if (typeof o == "function" ? o = s[e] = n ? [t, o] : [o, t] : n ? o.unshift(t) : o.push(t), i = wi(r), i > 0 && o.length > i && !o.warned) {
      o.warned = true;
      var u = new Error("Possible EventEmitter memory leak detected. " + o.length + " " + String(e) + " listeners added. Use emitter.setMaxListeners() to increase limit");
      u.name = "MaxListenersExceededWarning", u.emitter = r, u.type = e, u.count = o.length, Pa(u);
    }
    return r;
  }
  a(bi, "_addListener");
  P.prototype.addListener = a(function(e, t) {
    return bi(this, e, t, false);
  }, "addListener");
  P.prototype.on = P.prototype.addListener;
  P.prototype.prependListener = a(function(e, t) {
    return bi(this, e, t, true);
  }, "prependListener");
  function Ra() {
    if (!this.fired) return this.target.removeListener(this.type, this.wrapFn), this.fired = true, arguments.length === 0 ? this.listener.call(this.target) : this.listener.apply(this.target, arguments);
  }
  a(Ra, "onceWrapper");
  function xi(r, e, t) {
    var n = {
      fired: false,
      wrapFn: void 0,
      target: r,
      type: e,
      listener: t
    }, i = Ra.bind(n);
    return i.listener = t, n.wrapFn = i, i;
  }
  a(xi, "_onceWrap");
  P.prototype.once = a(function(e, t) {
    return xt(t), this.on(e, xi(this, e, t)), this;
  }, "once");
  P.prototype.prependOnceListener = a(function(e, t) {
    return xt(t), this.prependListener(e, xi(this, e, t)), this;
  }, "prependOnceListener");
  P.prototype.removeListener = a(function(e, t) {
    var n, i, s, o, u;
    if (xt(t), i = this._events, i === void 0) return this;
    if (n = i[e], n === void 0) return this;
    if (n === t || n.listener === t) --this._eventsCount === 0 ? this._events = /* @__PURE__ */ Object.create(null) : (delete i[e], i.removeListener && this.emit("removeListener", e, n.listener || t));
    else if (typeof n != "function") {
      for (s = -1, o = n.length - 1; o >= 0; o--) if (n[o] === t || n[o].listener === t) {
        u = n[o].listener, s = o;
        break;
      }
      if (s < 0) return this;
      s === 0 ? n.shift() : La(n, s), n.length === 1 && (i[e] = n[0]), i.removeListener !== void 0 && this.emit("removeListener", e, u || t);
    }
    return this;
  }, "removeListener");
  P.prototype.off = P.prototype.removeListener;
  P.prototype.removeAllListeners = a(function(e) {
    var t, n, i;
    if (n = this._events, n === void 0) return this;
    if (n.removeListener === void 0) return arguments.length === 0 ? (this._events = /* @__PURE__ */ Object.create(null), this._eventsCount = 0) : n[e] !== void 0 && (--this._eventsCount === 0 ? this._events = /* @__PURE__ */ Object.create(null) : delete n[e]), this;
    if (arguments.length === 0) {
      var s = Object.keys(n), o;
      for (i = 0; i < s.length; ++i) o = s[i], o !== "removeListener" && this.removeAllListeners(
        o
      );
      return this.removeAllListeners("removeListener"), this._events = /* @__PURE__ */ Object.create(null), this._eventsCount = 0, this;
    }
    if (t = n[e], typeof t == "function") this.removeListener(e, t);
    else if (t !== void 0) for (i = t.length - 1; i >= 0; i--) this.removeListener(e, t[i]);
    return this;
  }, "removeAllListeners");
  function vi(r, e, t) {
    var n = r._events;
    if (n === void 0) return [];
    var i = n[e];
    return i === void 0 ? [] : typeof i == "function" ? t ? [i.listener || i] : [i] : t ? Ba(i) : Ei(i, i.length);
  }
  a(vi, "_listeners");
  P.prototype.listeners = a(function(e) {
    return vi(this, e, true);
  }, "listeners");
  P.prototype.rawListeners = a(function(e) {
    return vi(this, e, false);
  }, "rawListeners");
  P.listenerCount = function(r, e) {
    return typeof r.listenerCount == "function" ? r.listenerCount(e) : Si.call(r, e);
  };
  P.prototype.listenerCount = Si;
  function Si(r) {
    var e = this._events;
    if (e !== void 0) {
      var t = e[r];
      if (typeof t == "function")
        return 1;
      if (t !== void 0) return t.length;
    }
    return 0;
  }
  a(Si, "listenerCount");
  P.prototype.eventNames = a(function() {
    return this._eventsCount > 0 ? bt(this._events) : [];
  }, "eventNames");
  function Ei(r, e) {
    for (var t = new Array(e), n = 0; n < e; ++n) t[n] = r[n];
    return t;
  }
  a(Ei, "arrayClone");
  function La(r, e) {
    for (; e + 1 < r.length; e++) r[e] = r[e + 1];
    r.pop();
  }
  a(La, "spliceOne");
  function Ba(r) {
    for (var e = new Array(r.length), t = 0; t < e.length; ++t) e[t] = r[t].listener || r[t];
    return e;
  }
  a(Ba, "unwrapListeners");
  function Fa(r, e) {
    return new Promise(function(t, n) {
      function i(o) {
        r.removeListener(e, s), n(o);
      }
      a(i, "errorListener");
      function s() {
        typeof r.removeListener == "function" && r.removeListener("error", i), t([].slice.call(arguments));
      }
      a(s, "resolver"), Ai(r, e, s, { once: true }), e !== "error" && Ma(r, i, { once: true });
    });
  }
  a(Fa, "once");
  function Ma(r, e, t) {
    typeof r.on == "function" && Ai(r, "error", e, t);
  }
  a(
    Ma,
    "addErrorHandlerIfEventEmitter"
  );
  function Ai(r, e, t, n) {
    if (typeof r.on == "function") n.once ? r.once(e, t) : r.on(e, t);
    else if (typeof r.addEventListener == "function") r.addEventListener(e, a(function i(s) {
      n.once && r.removeEventListener(e, i), t(s);
    }, "wrapListener"));
    else throw new TypeError('The "emitter" argument must be of type EventEmitter. Received type ' + typeof r);
  }
  a(Ai, "eventTargetAgnosticAddListener");
});
var Ti = {};
se(Ti, { Socket: () => de, isIP: () => ka });
function ka(r) {
  return 0;
}
var _i;
var Ci;
var A;
var de;
var Ge = K(() => {
  "use strict";
  h();
  _i = we(ve(), 1);
  a(ka, "isIP");
  Ci = /^[^.]+\./, A = class A2 extends _i.EventEmitter {
    constructor() {
      super(...arguments);
      E(this, "opts", {});
      E(this, "connecting", false);
      E(this, "pending", true);
      E(
        this,
        "writable",
        true
      );
      E(this, "encrypted", false);
      E(this, "authorized", false);
      E(this, "destroyed", false);
      E(this, "ws", null);
      E(this, "writeBuffer");
      E(this, "tlsState", 0);
      E(this, "tlsRead");
      E(this, "tlsWrite");
    }
    static get poolQueryViaFetch() {
      return A2.opts.poolQueryViaFetch ?? A2.defaults.poolQueryViaFetch;
    }
    static set poolQueryViaFetch(t) {
      A2.opts.poolQueryViaFetch = t;
    }
    static get fetchEndpoint() {
      return A2.opts.fetchEndpoint ?? A2.defaults.fetchEndpoint;
    }
    static set fetchEndpoint(t) {
      A2.opts.fetchEndpoint = t;
    }
    static get fetchConnectionCache() {
      return true;
    }
    static set fetchConnectionCache(t) {
      console.warn("The `fetchConnectionCache` option is deprecated (now always `true`)");
    }
    static get fetchFunction() {
      return A2.opts.fetchFunction ?? A2.defaults.fetchFunction;
    }
    static set fetchFunction(t) {
      A2.opts.fetchFunction = t;
    }
    static get webSocketConstructor() {
      return A2.opts.webSocketConstructor ?? A2.defaults.webSocketConstructor;
    }
    static set webSocketConstructor(t) {
      A2.opts.webSocketConstructor = t;
    }
    get webSocketConstructor() {
      return this.opts.webSocketConstructor ?? A2.webSocketConstructor;
    }
    set webSocketConstructor(t) {
      this.opts.webSocketConstructor = t;
    }
    static get wsProxy() {
      return A2.opts.wsProxy ?? A2.defaults.wsProxy;
    }
    static set wsProxy(t) {
      A2.opts.wsProxy = t;
    }
    get wsProxy() {
      return this.opts.wsProxy ?? A2.wsProxy;
    }
    set wsProxy(t) {
      this.opts.wsProxy = t;
    }
    static get coalesceWrites() {
      return A2.opts.coalesceWrites ?? A2.defaults.coalesceWrites;
    }
    static set coalesceWrites(t) {
      A2.opts.coalesceWrites = t;
    }
    get coalesceWrites() {
      return this.opts.coalesceWrites ?? A2.coalesceWrites;
    }
    set coalesceWrites(t) {
      this.opts.coalesceWrites = t;
    }
    static get useSecureWebSocket() {
      return A2.opts.useSecureWebSocket ?? A2.defaults.useSecureWebSocket;
    }
    static set useSecureWebSocket(t) {
      A2.opts.useSecureWebSocket = t;
    }
    get useSecureWebSocket() {
      return this.opts.useSecureWebSocket ?? A2.useSecureWebSocket;
    }
    set useSecureWebSocket(t) {
      this.opts.useSecureWebSocket = t;
    }
    static get forceDisablePgSSL() {
      return A2.opts.forceDisablePgSSL ?? A2.defaults.forceDisablePgSSL;
    }
    static set forceDisablePgSSL(t) {
      A2.opts.forceDisablePgSSL = t;
    }
    get forceDisablePgSSL() {
      return this.opts.forceDisablePgSSL ?? A2.forceDisablePgSSL;
    }
    set forceDisablePgSSL(t) {
      this.opts.forceDisablePgSSL = t;
    }
    static get disableSNI() {
      return A2.opts.disableSNI ?? A2.defaults.disableSNI;
    }
    static set disableSNI(t) {
      A2.opts.disableSNI = t;
    }
    get disableSNI() {
      return this.opts.disableSNI ?? A2.disableSNI;
    }
    set disableSNI(t) {
      this.opts.disableSNI = t;
    }
    static get disableWarningInBrowsers() {
      return A2.opts.disableWarningInBrowsers ?? A2.defaults.disableWarningInBrowsers;
    }
    static set disableWarningInBrowsers(t) {
      A2.opts.disableWarningInBrowsers = t;
    }
    get disableWarningInBrowsers() {
      return this.opts.disableWarningInBrowsers ?? A2.disableWarningInBrowsers;
    }
    set disableWarningInBrowsers(t) {
      this.opts.disableWarningInBrowsers = t;
    }
    static get pipelineConnect() {
      return A2.opts.pipelineConnect ?? A2.defaults.pipelineConnect;
    }
    static set pipelineConnect(t) {
      A2.opts.pipelineConnect = t;
    }
    get pipelineConnect() {
      return this.opts.pipelineConnect ?? A2.pipelineConnect;
    }
    set pipelineConnect(t) {
      this.opts.pipelineConnect = t;
    }
    static get subtls() {
      return A2.opts.subtls ?? A2.defaults.subtls;
    }
    static set subtls(t) {
      A2.opts.subtls = t;
    }
    get subtls() {
      return this.opts.subtls ?? A2.subtls;
    }
    set subtls(t) {
      this.opts.subtls = t;
    }
    static get pipelineTLS() {
      return A2.opts.pipelineTLS ?? A2.defaults.pipelineTLS;
    }
    static set pipelineTLS(t) {
      A2.opts.pipelineTLS = t;
    }
    get pipelineTLS() {
      return this.opts.pipelineTLS ?? A2.pipelineTLS;
    }
    set pipelineTLS(t) {
      this.opts.pipelineTLS = t;
    }
    static get rootCerts() {
      return A2.opts.rootCerts ?? A2.defaults.rootCerts;
    }
    static set rootCerts(t) {
      A2.opts.rootCerts = t;
    }
    get rootCerts() {
      return this.opts.rootCerts ?? A2.rootCerts;
    }
    set rootCerts(t) {
      this.opts.rootCerts = t;
    }
    wsProxyAddrForHost(t, n) {
      let i = this.wsProxy;
      if (i === void 0) throw new Error("No WebSocket proxy is configured. Please see https://github.com/neondatabase/serverless/blob/main/CONFIG.md#wsproxy-string--host-string-port-number--string--string");
      return typeof i == "function" ? i(t, n) : `${i}?address=${t}:${n}`;
    }
    setNoDelay() {
      return this;
    }
    setKeepAlive() {
      return this;
    }
    ref() {
      return this;
    }
    unref() {
      return this;
    }
    connect(t, n, i) {
      this.connecting = true, i && this.once("connect", i);
      let s = a(() => {
        this.connecting = false, this.pending = false, this.emit("connect"), this.emit("ready");
      }, "handleWebSocketOpen"), o = a((c, l = false) => {
        c.binaryType = "arraybuffer", c.addEventListener("error", (f) => {
          this.emit("error", f), this.emit("close");
        }), c.addEventListener("message", (f) => {
          if (this.tlsState === 0) {
            let m = d.from(f.data);
            this.emit("data", m);
          }
        }), c.addEventListener("close", () => {
          this.destroyed = true, this.emit("close");
        }), l ? s() : c.addEventListener("open", s);
      }, "configureWebSocket"), u;
      try {
        u = this.wsProxyAddrForHost(n, typeof t == "string" ? parseInt(t, 10) : t);
      } catch (c) {
        this.emit("error", c), this.emit("close");
        return;
      }
      try {
        let l = (this.useSecureWebSocket ? "wss:" : "ws:") + "//" + u;
        if (this.webSocketConstructor !== void 0) this.ws = new this.webSocketConstructor(l), o(this.ws);
        else try {
          this.ws = new WebSocket(l), o(this.ws);
        } catch {
          this.ws = new __unstable_WebSocket(l), o(
            this.ws
          );
        }
      } catch (c) {
        let f = (this.useSecureWebSocket ? "https:" : "http:") + "//" + u;
        fetch(f, { headers: { Upgrade: "websocket" } }).then((m) => {
          if (this.ws = m.webSocket, this.ws == null) throw c;
          this.ws.accept(), o(this.ws, true);
        }).catch((m) => {
          this.emit("error", new Error(`All attempts to open a WebSocket to connect to the database failed. Please refer to https://github.com/neondatabase/serverless/blob/main/CONFIG.md#websocketconstructor-typeof-websocket--undefined. Details: ${m}`)), this.emit("close");
        });
      }
    }
    async startTls(t) {
      if (this.subtls === void 0) throw new Error("For Postgres SSL connections, you must set `neonConfig.subtls` to the subtls library. See https://github.com/neondatabase/serverless/blob/main/CONFIG.md for more information.");
      this.tlsState = 1;
      let n = await this.subtls.TrustedCert.databaseFromPEM(this.rootCerts), i = new this.subtls.WebSocketReadQueue(this.ws), s = i.read.bind(i), o = this.rawWrite.bind(this), { read: u, write: c } = await this.subtls.startTls(t, n, s, o, { useSNI: !this.disableSNI, expectPreData: this.pipelineTLS ? new Uint8Array([83]) : void 0 });
      this.tlsRead = u, this.tlsWrite = c, this.tlsState = 2, this.encrypted = true, this.authorized = true, this.emit(
        "secureConnection",
        this
      ), this.tlsReadLoop().catch((l) => {
        this.destroyed || (this.destroyed = true, this.emit("error", l), this.ws?.close());
      });
    }
    async tlsReadLoop() {
      for (; ; ) {
        let t = await this.tlsRead();
        if (t === void 0) break;
        {
          let n = d.from(t);
          this.emit("data", n);
        }
      }
    }
    rawWrite(t) {
      if (!this.coalesceWrites) {
        this.ws && this.ws.send(t);
        return;
      }
      if (this.writeBuffer === void 0) this.writeBuffer = t, setTimeout(() => {
        this.ws && this.ws.send(this.writeBuffer), this.writeBuffer = void 0;
      }, 0);
      else {
        let n = new Uint8Array(this.writeBuffer.length + t.length);
        n.set(this.writeBuffer), n.set(t, this.writeBuffer.length), this.writeBuffer = n;
      }
    }
    write(t, n = "utf8", i = (s) => {
    }) {
      return t.length === 0 ? (i(), true) : (typeof t == "string" && (t = d.from(t, n)), this.tlsState === 0 ? (this.rawWrite(t), i()) : this.tlsState === 1 ? this.once("secureConnection", () => {
        this.write(t, n, i);
      }) : (this.tlsWrite(t), i()), true);
    }
    end(t = d.alloc(0), n = "utf8", i = () => {
    }) {
      return this.write(t, n, () => {
        this.ws?.close(), i();
      }), this;
    }
    destroy() {
      return this.destroyed = true, this.end();
    }
  };
  a(A, "Socket"), E(A, "defaults", {
    poolQueryViaFetch: false,
    fetchEndpoint: a((t, n, i) => {
      let s;
      return i?.jwtAuth ? s = t.replace(Ci, "apiauth.") : s = t.replace(Ci, "api."), "https://" + s + "/sql";
    }, "fetchEndpoint"),
    fetchConnectionCache: true,
    fetchFunction: void 0,
    webSocketConstructor: void 0,
    wsProxy: a((t) => t + "/v2", "wsProxy"),
    useSecureWebSocket: true,
    forceDisablePgSSL: true,
    coalesceWrites: true,
    pipelineConnect: "password",
    subtls: void 0,
    rootCerts: "",
    pipelineTLS: false,
    disableSNI: false,
    disableWarningInBrowsers: false
  }), E(A, "opts", {});
  de = A;
});
var tr = T((Ii) => {
  "use strict";
  h();
  Ii.parse = function(r, e) {
    return new er(r, e).parse();
  };
  var St = class St2 {
    constructor(e, t) {
      this.source = e, this.transform = t || Oa, this.position = 0, this.entries = [], this.recorded = [], this.dimension = 0;
    }
    isEof() {
      return this.position >= this.source.length;
    }
    nextCharacter() {
      var e = this.source[this.position++];
      return e === "\\" ? { value: this.source[this.position++], escaped: true } : { value: e, escaped: false };
    }
    record(e) {
      this.recorded.push(
        e
      );
    }
    newEntry(e) {
      var t;
      (this.recorded.length > 0 || e) && (t = this.recorded.join(""), t === "NULL" && !e && (t = null), t !== null && (t = this.transform(t)), this.entries.push(t), this.recorded = []);
    }
    consumeDimensions() {
      if (this.source[0] === "[") for (; !this.isEof(); ) {
        var e = this.nextCharacter();
        if (e.value === "=") break;
      }
    }
    parse(e) {
      var t, n, i;
      for (this.consumeDimensions(); !this.isEof(); ) if (t = this.nextCharacter(), t.value === "{" && !i) this.dimension++, this.dimension > 1 && (n = new St2(this.source.substr(this.position - 1), this.transform), this.entries.push(n.parse(
        true
      )), this.position += n.position - 2);
      else if (t.value === "}" && !i) {
        if (this.dimension--, !this.dimension && (this.newEntry(), e)) return this.entries;
      } else t.value === '"' && !t.escaped ? (i && this.newEntry(true), i = !i) : t.value === "," && !i ? this.newEntry() : this.record(t.value);
      if (this.dimension !== 0) throw new Error("array dimension not balanced");
      return this.entries;
    }
  };
  a(St, "ArrayParser");
  var er = St;
  function Oa(r) {
    return r;
  }
  a(Oa, "identity");
});
var rr = T((Mf, Pi) => {
  h();
  var Ua = tr();
  Pi.exports = { create: a(function(r, e) {
    return { parse: a(function() {
      return Ua.parse(r, e);
    }, "parse") };
  }, "create") };
});
var Bi = T((Uf, Li) => {
  "use strict";
  h();
  var Da = /(\d{1,})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(\.\d{1,})?.*?( BC)?$/, Qa = /^(\d{1,})-(\d{2})-(\d{2})( BC)?$/, qa = /([Z+-])(\d{2})?:?(\d{2})?:?(\d{2})?/, Na = /^-?infinity$/;
  Li.exports = a(function(e) {
    if (Na.test(e)) return Number(e.replace("i", "I"));
    var t = Da.exec(e);
    if (!t) return Wa(
      e
    ) || null;
    var n = !!t[8], i = parseInt(t[1], 10);
    n && (i = Ri(i));
    var s = parseInt(t[2], 10) - 1, o = t[3], u = parseInt(
      t[4],
      10
    ), c = parseInt(t[5], 10), l = parseInt(t[6], 10), f = t[7];
    f = f ? 1e3 * parseFloat(f) : 0;
    var m, g = Ha(e);
    return g != null ? (m = new Date(Date.UTC(i, s, o, u, c, l, f)), nr(i) && m.setUTCFullYear(i), g !== 0 && m.setTime(m.getTime() - g)) : (m = new Date(i, s, o, u, c, l, f), nr(i) && m.setFullYear(i)), m;
  }, "parseDate");
  function Wa(r) {
    var e = Qa.exec(r);
    if (e) {
      var t = parseInt(e[1], 10), n = !!e[4];
      n && (t = Ri(t));
      var i = parseInt(e[2], 10) - 1, s = e[3], o = new Date(t, i, s);
      return nr(
        t
      ) && o.setFullYear(t), o;
    }
  }
  a(Wa, "getDate");
  function Ha(r) {
    if (r.endsWith("+00")) return 0;
    var e = qa.exec(r.split(" ")[1]);
    if (e) {
      var t = e[1];
      if (t === "Z") return 0;
      var n = t === "-" ? -1 : 1, i = parseInt(e[2], 10) * 3600 + parseInt(
        e[3] || 0,
        10
      ) * 60 + parseInt(e[4] || 0, 10);
      return i * n * 1e3;
    }
  }
  a(Ha, "timeZoneOffset");
  function Ri(r) {
    return -(r - 1);
  }
  a(Ri, "bcYearToNegativeYear");
  function nr(r) {
    return r >= 0 && r < 100;
  }
  a(nr, "is0To99");
});
var Mi = T((qf, Fi) => {
  h();
  Fi.exports = $a;
  var ja = Object.prototype.hasOwnProperty;
  function $a(r) {
    for (var e = 1; e < arguments.length; e++) {
      var t = arguments[e];
      for (var n in t) ja.call(t, n) && (r[n] = t[n]);
    }
    return r;
  }
  a($a, "extend");
});
var Ui = T((Hf, Oi) => {
  "use strict";
  h();
  var Ga = Mi();
  Oi.exports = Me;
  function Me(r) {
    if (!(this instanceof Me))
      return new Me(r);
    Ga(this, iu(r));
  }
  a(Me, "PostgresInterval");
  var Ka = [
    "seconds",
    "minutes",
    "hours",
    "days",
    "months",
    "years"
  ];
  Me.prototype.toPostgres = function() {
    var r = Ka.filter(this.hasOwnProperty, this);
    return this.milliseconds && r.indexOf("seconds") < 0 && r.push("seconds"), r.length === 0 ? "0" : r.map(function(e) {
      var t = this[e] || 0;
      return e === "seconds" && this.milliseconds && (t = (t + this.milliseconds / 1e3).toFixed(6).replace(
        /\.?0+$/,
        ""
      )), t + " " + e;
    }, this).join(" ");
  };
  var Va = { years: "Y", months: "M", days: "D", hours: "H", minutes: "M", seconds: "S" }, za = ["years", "months", "days"], Ya = ["hours", "minutes", "seconds"];
  Me.prototype.toISOString = Me.prototype.toISO = function() {
    var r = za.map(t, this).join(""), e = Ya.map(t, this).join("");
    return "P" + r + "T" + e;
    function t(n) {
      var i = this[n] || 0;
      return n === "seconds" && this.milliseconds && (i = (i + this.milliseconds / 1e3).toFixed(6).replace(
        /0+$/,
        ""
      )), i + Va[n];
    }
  };
  var ir = "([+-]?\\d+)", Za = ir + "\\s+years?", Ja = ir + "\\s+mons?", Xa = ir + "\\s+days?", eu = "([+-])?([\\d]*):(\\d\\d):(\\d\\d)\\.?(\\d{1,6})?", tu = new RegExp([Za, Ja, Xa, eu].map(function(r) {
    return "(" + r + ")?";
  }).join("\\s*")), ki = { years: 2, months: 4, days: 6, hours: 9, minutes: 10, seconds: 11, milliseconds: 12 }, ru = ["hours", "minutes", "seconds", "milliseconds"];
  function nu(r) {
    var e = r + "000000".slice(r.length);
    return parseInt(
      e,
      10
    ) / 1e3;
  }
  a(nu, "parseMilliseconds");
  function iu(r) {
    if (!r) return {};
    var e = tu.exec(r), t = e[8] === "-";
    return Object.keys(ki).reduce(function(n, i) {
      var s = ki[i], o = e[s];
      return !o || (o = i === "milliseconds" ? nu(o) : parseInt(o, 10), !o) || (t && ~ru.indexOf(i) && (o *= -1), n[i] = o), n;
    }, {});
  }
  a(iu, "parse");
});
var qi = T((Gf, Qi) => {
  "use strict";
  h();
  var Di = d.from || d;
  Qi.exports = a(function(e) {
    if (/^\\x/.test(e)) return Di(
      e.substr(2),
      "hex"
    );
    for (var t = "", n = 0; n < e.length; ) if (e[n] !== "\\") t += e[n], ++n;
    else if (/[0-7]{3}/.test(e.substr(n + 1, 3))) t += String.fromCharCode(parseInt(e.substr(n + 1, 3), 8)), n += 4;
    else {
      for (var i = 1; n + i < e.length && e[n + i] === "\\"; ) i++;
      for (var s = 0; s < Math.floor(i / 2); ++s) t += "\\";
      n += Math.floor(i / 2) * 2;
    }
    return Di(t, "binary");
  }, "parseBytea");
});
var Ki = T((zf, Gi) => {
  h();
  var Ke = tr(), Ve = rr(), Et = Bi(), Wi = Ui(), Hi = qi();
  function At(r) {
    return a(function(t) {
      return t === null ? t : r(t);
    }, "nullAllowed");
  }
  a(At, "allowNull");
  function ji(r) {
    return r === null ? r : r === "TRUE" || r === "t" || r === "true" || r === "y" || r === "yes" || r === "on" || r === "1";
  }
  a(ji, "parseBool");
  function su(r) {
    return r ? Ke.parse(r, ji) : null;
  }
  a(su, "parseBoolArray");
  function ou(r) {
    return parseInt(r, 10);
  }
  a(ou, "parseBaseTenInt");
  function sr(r) {
    return r ? Ke.parse(r, At(ou)) : null;
  }
  a(sr, "parseIntegerArray");
  function au(r) {
    return r ? Ke.parse(r, At(function(e) {
      return $i(e).trim();
    })) : null;
  }
  a(au, "parseBigIntegerArray");
  var uu = a(function(r) {
    if (!r) return null;
    var e = Ve.create(r, function(t) {
      return t !== null && (t = cr(t)), t;
    });
    return e.parse();
  }, "parsePointArray"), or = a(function(r) {
    if (!r) return null;
    var e = Ve.create(r, function(t) {
      return t !== null && (t = parseFloat(t)), t;
    });
    return e.parse();
  }, "parseFloatArray"), ee = a(function(r) {
    if (!r) return null;
    var e = Ve.create(r);
    return e.parse();
  }, "parseStringArray"), ar = a(function(r) {
    if (!r) return null;
    var e = Ve.create(
      r,
      function(t) {
        return t !== null && (t = Et(t)), t;
      }
    );
    return e.parse();
  }, "parseDateArray"), cu = a(function(r) {
    if (!r)
      return null;
    var e = Ve.create(r, function(t) {
      return t !== null && (t = Wi(t)), t;
    });
    return e.parse();
  }, "parseIntervalArray"), lu = a(function(r) {
    return r ? Ke.parse(r, At(Hi)) : null;
  }, "parseByteAArray"), ur = a(function(r) {
    return parseInt(r, 10);
  }, "parseInteger"), $i = a(function(r) {
    var e = String(r);
    return /^\d+$/.test(e) ? e : r;
  }, "parseBigInteger"), Ni = a(function(r) {
    return r ? Ke.parse(r, At(JSON.parse)) : null;
  }, "parseJsonArray"), cr = a(
    function(r) {
      return r[0] !== "(" ? null : (r = r.substring(1, r.length - 1).split(","), { x: parseFloat(r[0]), y: parseFloat(
        r[1]
      ) });
    },
    "parsePoint"
  ), fu = a(function(r) {
    if (r[0] !== "<" && r[1] !== "(") return null;
    for (var e = "(", t = "", n = false, i = 2; i < r.length - 1; i++) {
      if (n || (e += r[i]), r[i] === ")") {
        n = true;
        continue;
      } else if (!n) continue;
      r[i] !== "," && (t += r[i]);
    }
    var s = cr(e);
    return s.radius = parseFloat(t), s;
  }, "parseCircle"), hu = a(function(r) {
    r(20, $i), r(21, ur), r(23, ur), r(26, ur), r(700, parseFloat), r(701, parseFloat), r(16, ji), r(1082, Et), r(1114, Et), r(1184, Et), r(
      600,
      cr
    ), r(651, ee), r(718, fu), r(1e3, su), r(1001, lu), r(1005, sr), r(1007, sr), r(1028, sr), r(1016, au), r(1017, uu), r(1021, or), r(1022, or), r(1231, or), r(1014, ee), r(1015, ee), r(1008, ee), r(1009, ee), r(1040, ee), r(1041, ee), r(
      1115,
      ar
    ), r(1182, ar), r(1185, ar), r(1186, Wi), r(1187, cu), r(17, Hi), r(114, JSON.parse.bind(JSON)), r(3802, JSON.parse.bind(JSON)), r(199, Ni), r(3807, Ni), r(3907, ee), r(2951, ee), r(791, ee), r(1183, ee), r(1270, ee);
  }, "init");
  Gi.exports = { init: hu };
});
var zi = T((Jf, Vi) => {
  "use strict";
  h();
  var z = 1e6;
  function pu(r) {
    var e = r.readInt32BE(0), t = r.readUInt32BE(
      4
    ), n = "";
    e < 0 && (e = ~e + (t === 0), t = ~t + 1 >>> 0, n = "-");
    var i = "", s, o, u, c, l, f;
    {
      if (s = e % z, e = e / z >>> 0, o = 4294967296 * s + t, t = o / z >>> 0, u = "" + (o - z * t), t === 0 && e === 0) return n + u + i;
      for (c = "", l = 6 - u.length, f = 0; f < l; f++) c += "0";
      i = c + u + i;
    }
    {
      if (s = e % z, e = e / z >>> 0, o = 4294967296 * s + t, t = o / z >>> 0, u = "" + (o - z * t), t === 0 && e === 0) return n + u + i;
      for (c = "", l = 6 - u.length, f = 0; f < l; f++) c += "0";
      i = c + u + i;
    }
    {
      if (s = e % z, e = e / z >>> 0, o = 4294967296 * s + t, t = o / z >>> 0, u = "" + (o - z * t), t === 0 && e === 0) return n + u + i;
      for (c = "", l = 6 - u.length, f = 0; f < l; f++) c += "0";
      i = c + u + i;
    }
    return s = e % z, o = 4294967296 * s + t, u = "" + o % z, n + u + i;
  }
  a(pu, "readInt8");
  Vi.exports = pu;
});
var es = T((th, Xi) => {
  h();
  var du = zi(), B = a(function(r, e, t, n, i) {
    t = t || 0, n = n || false, i = i || function(w, S, k) {
      return w * Math.pow(2, k) + S;
    };
    var s = t >> 3, o = a(function(w) {
      return n ? ~w & 255 : w;
    }, "inv"), u = 255, c = 8 - t % 8;
    e < c && (u = 255 << 8 - e & 255, c = e), t && (u = u >> t % 8);
    var l = 0;
    t % 8 + e >= 8 && (l = i(0, o(r[s]) & u, c));
    for (var f = e + t >> 3, m = s + 1; m < f; m++) l = i(l, o(
      r[m]
    ), 8);
    var g = (e + t) % 8;
    return g > 0 && (l = i(l, o(r[f]) >> 8 - g, g)), l;
  }, "parseBits"), Ji = a(function(r, e, t) {
    var n = Math.pow(2, t - 1) - 1, i = B(r, 1), s = B(r, t, 1);
    if (s === 0) return 0;
    var o = 1, u = a(function(l, f, m) {
      l === 0 && (l = 1);
      for (var g = 1; g <= m; g++) o /= 2, (f & 1 << m - g) > 0 && (l += o);
      return l;
    }, "parsePrecisionBits"), c = B(r, e, t + 1, false, u);
    return s == Math.pow(
      2,
      t + 1
    ) - 1 ? c === 0 ? i === 0 ? 1 / 0 : -1 / 0 : NaN : (i === 0 ? 1 : -1) * Math.pow(2, s - n) * c;
  }, "parseFloatFromBits"), yu = a(function(r) {
    return B(r, 1) == 1 ? -1 * (B(r, 15, 1, true) + 1) : B(r, 15, 1);
  }, "parseInt16"), Yi = a(function(r) {
    return B(r, 1) == 1 ? -1 * (B(
      r,
      31,
      1,
      true
    ) + 1) : B(r, 31, 1);
  }, "parseInt32"), mu = a(function(r) {
    return Ji(r, 23, 8);
  }, "parseFloat32"), gu = a(function(r) {
    return Ji(r, 52, 11);
  }, "parseFloat64"), wu = a(function(r) {
    var e = B(r, 16, 32);
    if (e == 49152) return NaN;
    for (var t = Math.pow(1e4, B(r, 16, 16)), n = 0, i = [], s = B(r, 16), o = 0; o < s; o++) n += B(r, 16, 64 + 16 * o) * t, t /= 1e4;
    var u = Math.pow(10, B(
      r,
      16,
      48
    ));
    return (e === 0 ? 1 : -1) * Math.round(n * u) / u;
  }, "parseNumeric"), Zi = a(function(r, e) {
    var t = B(e, 1), n = B(
      e,
      63,
      1
    ), i = new Date((t === 0 ? 1 : -1) * n / 1e3 + 9466848e5);
    return r || i.setTime(i.getTime() + i.getTimezoneOffset() * 6e4), i.usec = n % 1e3, i.getMicroSeconds = function() {
      return this.usec;
    }, i.setMicroSeconds = function(s) {
      this.usec = s;
    }, i.getUTCMicroSeconds = function() {
      return this.usec;
    }, i;
  }, "parseDate"), ze = a(
    function(r) {
      for (var e = B(
        r,
        32
      ), t = B(r, 32, 32), n = B(r, 32, 64), i = 96, s = [], o = 0; o < e; o++) s[o] = B(r, 32, i), i += 32, i += 32;
      var u = a(function(l) {
        var f = B(r, 32, i);
        if (i += 32, f == 4294967295) return null;
        var m;
        if (l == 23 || l == 20) return m = B(r, f * 8, i), i += f * 8, m;
        if (l == 25) return m = r.toString(this.encoding, i >> 3, (i += f << 3) >> 3), m;
        console.log("ERROR: ElementType not implemented: " + l);
      }, "parseElement"), c = a(function(l, f) {
        var m = [], g;
        if (l.length > 1) {
          var w = l.shift();
          for (g = 0; g < w; g++) m[g] = c(l, f);
          l.unshift(w);
        } else for (g = 0; g < l[0]; g++) m[g] = u(f);
        return m;
      }, "parse");
      return c(s, n);
    },
    "parseArray"
  ), bu = a(function(r) {
    return r.toString("utf8");
  }, "parseText"), xu = a(function(r) {
    return r === null ? null : B(r, 8) > 0;
  }, "parseBool"), vu = a(function(r) {
    r(20, du), r(21, yu), r(23, Yi), r(26, Yi), r(1700, wu), r(700, mu), r(701, gu), r(16, xu), r(1114, Zi.bind(null, false)), r(1184, Zi.bind(null, true)), r(1e3, ze), r(1007, ze), r(1016, ze), r(1008, ze), r(1009, ze), r(25, bu);
  }, "init");
  Xi.exports = { init: vu };
});
var rs = T((ih, ts) => {
  h();
  ts.exports = {
    BOOL: 16,
    BYTEA: 17,
    CHAR: 18,
    INT8: 20,
    INT2: 21,
    INT4: 23,
    REGPROC: 24,
    TEXT: 25,
    OID: 26,
    TID: 27,
    XID: 28,
    CID: 29,
    JSON: 114,
    XML: 142,
    PG_NODE_TREE: 194,
    SMGR: 210,
    PATH: 602,
    POLYGON: 604,
    CIDR: 650,
    FLOAT4: 700,
    FLOAT8: 701,
    ABSTIME: 702,
    RELTIME: 703,
    TINTERVAL: 704,
    CIRCLE: 718,
    MACADDR8: 774,
    MONEY: 790,
    MACADDR: 829,
    INET: 869,
    ACLITEM: 1033,
    BPCHAR: 1042,
    VARCHAR: 1043,
    DATE: 1082,
    TIME: 1083,
    TIMESTAMP: 1114,
    TIMESTAMPTZ: 1184,
    INTERVAL: 1186,
    TIMETZ: 1266,
    BIT: 1560,
    VARBIT: 1562,
    NUMERIC: 1700,
    REFCURSOR: 1790,
    REGPROCEDURE: 2202,
    REGOPER: 2203,
    REGOPERATOR: 2204,
    REGCLASS: 2205,
    REGTYPE: 2206,
    UUID: 2950,
    TXID_SNAPSHOT: 2970,
    PG_LSN: 3220,
    PG_NDISTINCT: 3361,
    PG_DEPENDENCIES: 3402,
    TSVECTOR: 3614,
    TSQUERY: 3615,
    GTSVECTOR: 3642,
    REGCONFIG: 3734,
    REGDICTIONARY: 3769,
    JSONB: 3802,
    REGNAMESPACE: 4089,
    REGROLE: 4096
  };
});
var Je = T((Ze) => {
  h();
  var Su = Ki(), Eu = es(), Au = rr(), Cu = rs();
  Ze.getTypeParser = _u;
  Ze.setTypeParser = Tu;
  Ze.arrayParser = Au;
  Ze.builtins = Cu;
  var Ye = { text: {}, binary: {} };
  function ns(r) {
    return String(r);
  }
  a(ns, "noParse");
  function _u(r, e) {
    return e = e || "text", Ye[e] && Ye[e][r] || ns;
  }
  a(_u, "getTypeParser");
  function Tu(r, e, t) {
    typeof e == "function" && (t = e, e = "text"), Ye[e][r] = t;
  }
  a(Tu, "setTypeParser");
  Su.init(function(r, e) {
    Ye.text[r] = e;
  });
  Eu.init(function(r, e) {
    Ye.binary[r] = e;
  });
});
var _t = T((ch, is) => {
  "use strict";
  h();
  var Iu = Je();
  function Ct(r) {
    this._types = r || Iu, this.text = {}, this.binary = {};
  }
  a(Ct, "TypeOverrides");
  Ct.prototype.getOverrides = function(r) {
    switch (r) {
      case "text":
        return this.text;
      case "binary":
        return this.binary;
      default:
        return {};
    }
  };
  Ct.prototype.setTypeParser = function(r, e, t) {
    typeof e == "function" && (t = e, e = "text"), this.getOverrides(e)[r] = t;
  };
  Ct.prototype.getTypeParser = function(r, e) {
    return e = e || "text", this.getOverrides(e)[r] || this._types.getTypeParser(r, e);
  };
  is.exports = Ct;
});
function Xe(r) {
  let e = 1779033703, t = 3144134277, n = 1013904242, i = 2773480762, s = 1359893119, o = 2600822924, u = 528734635, c = 1541459225, l = 0, f = 0, m = [
    1116352408,
    1899447441,
    3049323471,
    3921009573,
    961987163,
    1508970993,
    2453635748,
    2870763221,
    3624381080,
    310598401,
    607225278,
    1426881987,
    1925078388,
    2162078206,
    2614888103,
    3248222580,
    3835390401,
    4022224774,
    264347078,
    604807628,
    770255983,
    1249150122,
    1555081692,
    1996064986,
    2554220882,
    2821834349,
    2952996808,
    3210313671,
    3336571891,
    3584528711,
    113926993,
    338241895,
    666307205,
    773529912,
    1294757372,
    1396182291,
    1695183700,
    1986661051,
    2177026350,
    2456956037,
    2730485921,
    2820302411,
    3259730800,
    3345764771,
    3516065817,
    3600352804,
    4094571909,
    275423344,
    430227734,
    506948616,
    659060556,
    883997877,
    958139571,
    1322822218,
    1537002063,
    1747873779,
    1955562222,
    2024104815,
    2227730452,
    2361852424,
    2428436474,
    2756734187,
    3204031479,
    3329325298
  ], g = a((I, C) => I >>> C | I << 32 - C, "rrot"), w = new Uint32Array(64), S = new Uint8Array(64), k = a(() => {
    for (let R = 0, $ = 0; R < 16; R++, $ += 4) w[R] = S[$] << 24 | S[$ + 1] << 16 | S[$ + 2] << 8 | S[$ + 3];
    for (let R = 16; R < 64; R++) {
      let $ = g(w[R - 15], 7) ^ g(w[R - 15], 18) ^ w[R - 15] >>> 3, Ee = g(
        w[R - 2],
        17
      ) ^ g(w[R - 2], 19) ^ w[R - 2] >>> 10;
      w[R] = w[R - 16] + $ + w[R - 7] + Ee | 0;
    }
    let I = e, C = t, re = n, ne = i, j = s, oe = o, ae = u, me = c;
    for (let R = 0; R < 64; R++) {
      let $ = g(j, 6) ^ g(j, 11) ^ g(j, 25), Ee = j & oe ^ ~j & ae, ue = me + $ + Ee + m[R] + w[R] | 0, Te = g(I, 2) ^ g(
        I,
        13
      ) ^ g(I, 22), ce = I & C ^ I & re ^ C & re, G = Te + ce | 0;
      me = ae, ae = oe, oe = j, j = ne + ue | 0, ne = re, re = C, C = I, I = ue + G | 0;
    }
    e = e + I | 0, t = t + C | 0, n = n + re | 0, i = i + ne | 0, s = s + j | 0, o = o + oe | 0, u = u + ae | 0, c = c + me | 0, f = 0;
  }, "process"), Q = a(
    (I) => {
      typeof I == "string" && (I = new TextEncoder().encode(I));
      for (let C = 0; C < I.length; C++) S[f++] = I[C], f === 64 && k();
      l += I.length;
    },
    "add"
  ), he = a(() => {
    if (S[f++] = 128, f == 64 && k(), f + 8 > 64) {
      for (; f < 64; ) S[f++] = 0;
      k();
    }
    for (; f < 58; ) S[f++] = 0;
    let I = l * 8;
    S[f++] = I / 1099511627776 & 255, S[f++] = I / 4294967296 & 255, S[f++] = I >>> 24, S[f++] = I >>> 16 & 255, S[f++] = I >>> 8 & 255, S[f++] = I & 255, k();
    let C = new Uint8Array(32);
    return C[0] = e >>> 24, C[1] = e >>> 16 & 255, C[2] = e >>> 8 & 255, C[3] = e & 255, C[4] = t >>> 24, C[5] = t >>> 16 & 255, C[6] = t >>> 8 & 255, C[7] = t & 255, C[8] = n >>> 24, C[9] = n >>> 16 & 255, C[10] = n >>> 8 & 255, C[11] = n & 255, C[12] = i >>> 24, C[13] = i >>> 16 & 255, C[14] = i >>> 8 & 255, C[15] = i & 255, C[16] = s >>> 24, C[17] = s >>> 16 & 255, C[18] = s >>> 8 & 255, C[19] = s & 255, C[20] = o >>> 24, C[21] = o >>> 16 & 255, C[22] = o >>> 8 & 255, C[23] = o & 255, C[24] = u >>> 24, C[25] = u >>> 16 & 255, C[26] = u >>> 8 & 255, C[27] = u & 255, C[28] = c >>> 24, C[29] = c >>> 16 & 255, C[30] = c >>> 8 & 255, C[31] = c & 255, C;
  }, "digest");
  return r === void 0 ? { add: Q, digest: he } : (Q(r), he());
}
var ss = K(() => {
  "use strict";
  h();
  a(Xe, "sha256");
});
var M;
var et2;
var os = K(() => {
  "use strict";
  h();
  M = class M2 {
    constructor() {
      E(this, "_dataLength", 0);
      E(this, "_bufferLength", 0);
      E(this, "_state", new Int32Array(4));
      E(this, "_buffer", new ArrayBuffer(68));
      E(this, "_buffer8");
      E(this, "_buffer32");
      this._buffer8 = new Uint8Array(this._buffer, 0, 68), this._buffer32 = new Uint32Array(this._buffer, 0, 17), this.start();
    }
    static hashByteArray(e, t = false) {
      return this.onePassHasher.start().appendByteArray(
        e
      ).end(t);
    }
    static hashStr(e, t = false) {
      return this.onePassHasher.start().appendStr(e).end(t);
    }
    static hashAsciiStr(e, t = false) {
      return this.onePassHasher.start().appendAsciiStr(e).end(t);
    }
    static _hex(e) {
      let t = M2.hexChars, n = M2.hexOut, i, s, o, u;
      for (u = 0; u < 4; u += 1) for (s = u * 8, i = e[u], o = 0; o < 8; o += 2) n[s + 1 + o] = t.charAt(i & 15), i >>>= 4, n[s + 0 + o] = t.charAt(
        i & 15
      ), i >>>= 4;
      return n.join("");
    }
    static _md5cycle(e, t) {
      let n = e[0], i = e[1], s = e[2], o = e[3];
      n += (i & s | ~i & o) + t[0] - 680876936 | 0, n = (n << 7 | n >>> 25) + i | 0, o += (n & i | ~n & s) + t[1] - 389564586 | 0, o = (o << 12 | o >>> 20) + n | 0, s += (o & n | ~o & i) + t[2] + 606105819 | 0, s = (s << 17 | s >>> 15) + o | 0, i += (s & o | ~s & n) + t[3] - 1044525330 | 0, i = (i << 22 | i >>> 10) + s | 0, n += (i & s | ~i & o) + t[4] - 176418897 | 0, n = (n << 7 | n >>> 25) + i | 0, o += (n & i | ~n & s) + t[5] + 1200080426 | 0, o = (o << 12 | o >>> 20) + n | 0, s += (o & n | ~o & i) + t[6] - 1473231341 | 0, s = (s << 17 | s >>> 15) + o | 0, i += (s & o | ~s & n) + t[7] - 45705983 | 0, i = (i << 22 | i >>> 10) + s | 0, n += (i & s | ~i & o) + t[8] + 1770035416 | 0, n = (n << 7 | n >>> 25) + i | 0, o += (n & i | ~n & s) + t[9] - 1958414417 | 0, o = (o << 12 | o >>> 20) + n | 0, s += (o & n | ~o & i) + t[10] - 42063 | 0, s = (s << 17 | s >>> 15) + o | 0, i += (s & o | ~s & n) + t[11] - 1990404162 | 0, i = (i << 22 | i >>> 10) + s | 0, n += (i & s | ~i & o) + t[12] + 1804603682 | 0, n = (n << 7 | n >>> 25) + i | 0, o += (n & i | ~n & s) + t[13] - 40341101 | 0, o = (o << 12 | o >>> 20) + n | 0, s += (o & n | ~o & i) + t[14] - 1502002290 | 0, s = (s << 17 | s >>> 15) + o | 0, i += (s & o | ~s & n) + t[15] + 1236535329 | 0, i = (i << 22 | i >>> 10) + s | 0, n += (i & o | s & ~o) + t[1] - 165796510 | 0, n = (n << 5 | n >>> 27) + i | 0, o += (n & s | i & ~s) + t[6] - 1069501632 | 0, o = (o << 9 | o >>> 23) + n | 0, s += (o & i | n & ~i) + t[11] + 643717713 | 0, s = (s << 14 | s >>> 18) + o | 0, i += (s & n | o & ~n) + t[0] - 373897302 | 0, i = (i << 20 | i >>> 12) + s | 0, n += (i & o | s & ~o) + t[5] - 701558691 | 0, n = (n << 5 | n >>> 27) + i | 0, o += (n & s | i & ~s) + t[10] + 38016083 | 0, o = (o << 9 | o >>> 23) + n | 0, s += (o & i | n & ~i) + t[15] - 660478335 | 0, s = (s << 14 | s >>> 18) + o | 0, i += (s & n | o & ~n) + t[4] - 405537848 | 0, i = (i << 20 | i >>> 12) + s | 0, n += (i & o | s & ~o) + t[9] + 568446438 | 0, n = (n << 5 | n >>> 27) + i | 0, o += (n & s | i & ~s) + t[14] - 1019803690 | 0, o = (o << 9 | o >>> 23) + n | 0, s += (o & i | n & ~i) + t[3] - 187363961 | 0, s = (s << 14 | s >>> 18) + o | 0, i += (s & n | o & ~n) + t[8] + 1163531501 | 0, i = (i << 20 | i >>> 12) + s | 0, n += (i & o | s & ~o) + t[13] - 1444681467 | 0, n = (n << 5 | n >>> 27) + i | 0, o += (n & s | i & ~s) + t[2] - 51403784 | 0, o = (o << 9 | o >>> 23) + n | 0, s += (o & i | n & ~i) + t[7] + 1735328473 | 0, s = (s << 14 | s >>> 18) + o | 0, i += (s & n | o & ~n) + t[12] - 1926607734 | 0, i = (i << 20 | i >>> 12) + s | 0, n += (i ^ s ^ o) + t[5] - 378558 | 0, n = (n << 4 | n >>> 28) + i | 0, o += (n ^ i ^ s) + t[8] - 2022574463 | 0, o = (o << 11 | o >>> 21) + n | 0, s += (o ^ n ^ i) + t[11] + 1839030562 | 0, s = (s << 16 | s >>> 16) + o | 0, i += (s ^ o ^ n) + t[14] - 35309556 | 0, i = (i << 23 | i >>> 9) + s | 0, n += (i ^ s ^ o) + t[1] - 1530992060 | 0, n = (n << 4 | n >>> 28) + i | 0, o += (n ^ i ^ s) + t[4] + 1272893353 | 0, o = (o << 11 | o >>> 21) + n | 0, s += (o ^ n ^ i) + t[7] - 155497632 | 0, s = (s << 16 | s >>> 16) + o | 0, i += (s ^ o ^ n) + t[10] - 1094730640 | 0, i = (i << 23 | i >>> 9) + s | 0, n += (i ^ s ^ o) + t[13] + 681279174 | 0, n = (n << 4 | n >>> 28) + i | 0, o += (n ^ i ^ s) + t[0] - 358537222 | 0, o = (o << 11 | o >>> 21) + n | 0, s += (o ^ n ^ i) + t[3] - 722521979 | 0, s = (s << 16 | s >>> 16) + o | 0, i += (s ^ o ^ n) + t[6] + 76029189 | 0, i = (i << 23 | i >>> 9) + s | 0, n += (i ^ s ^ o) + t[9] - 640364487 | 0, n = (n << 4 | n >>> 28) + i | 0, o += (n ^ i ^ s) + t[12] - 421815835 | 0, o = (o << 11 | o >>> 21) + n | 0, s += (o ^ n ^ i) + t[15] + 530742520 | 0, s = (s << 16 | s >>> 16) + o | 0, i += (s ^ o ^ n) + t[2] - 995338651 | 0, i = (i << 23 | i >>> 9) + s | 0, n += (s ^ (i | ~o)) + t[0] - 198630844 | 0, n = (n << 6 | n >>> 26) + i | 0, o += (i ^ (n | ~s)) + t[7] + 1126891415 | 0, o = (o << 10 | o >>> 22) + n | 0, s += (n ^ (o | ~i)) + t[14] - 1416354905 | 0, s = (s << 15 | s >>> 17) + o | 0, i += (o ^ (s | ~n)) + t[5] - 57434055 | 0, i = (i << 21 | i >>> 11) + s | 0, n += (s ^ (i | ~o)) + t[12] + 1700485571 | 0, n = (n << 6 | n >>> 26) + i | 0, o += (i ^ (n | ~s)) + t[3] - 1894986606 | 0, o = (o << 10 | o >>> 22) + n | 0, s += (n ^ (o | ~i)) + t[10] - 1051523 | 0, s = (s << 15 | s >>> 17) + o | 0, i += (o ^ (s | ~n)) + t[1] - 2054922799 | 0, i = (i << 21 | i >>> 11) + s | 0, n += (s ^ (i | ~o)) + t[8] + 1873313359 | 0, n = (n << 6 | n >>> 26) + i | 0, o += (i ^ (n | ~s)) + t[15] - 30611744 | 0, o = (o << 10 | o >>> 22) + n | 0, s += (n ^ (o | ~i)) + t[6] - 1560198380 | 0, s = (s << 15 | s >>> 17) + o | 0, i += (o ^ (s | ~n)) + t[13] + 1309151649 | 0, i = (i << 21 | i >>> 11) + s | 0, n += (s ^ (i | ~o)) + t[4] - 145523070 | 0, n = (n << 6 | n >>> 26) + i | 0, o += (i ^ (n | ~s)) + t[11] - 1120210379 | 0, o = (o << 10 | o >>> 22) + n | 0, s += (n ^ (o | ~i)) + t[2] + 718787259 | 0, s = (s << 15 | s >>> 17) + o | 0, i += (o ^ (s | ~n)) + t[9] - 343485551 | 0, i = (i << 21 | i >>> 11) + s | 0, e[0] = n + e[0] | 0, e[1] = i + e[1] | 0, e[2] = s + e[2] | 0, e[3] = o + e[3] | 0;
    }
    start() {
      return this._dataLength = 0, this._bufferLength = 0, this._state.set(M2.stateIdentity), this;
    }
    appendStr(e) {
      let t = this._buffer8, n = this._buffer32, i = this._bufferLength, s, o;
      for (o = 0; o < e.length; o += 1) {
        if (s = e.charCodeAt(o), s < 128) t[i++] = s;
        else if (s < 2048) t[i++] = (s >>> 6) + 192, t[i++] = s & 63 | 128;
        else if (s < 55296 || s > 56319) t[i++] = (s >>> 12) + 224, t[i++] = s >>> 6 & 63 | 128, t[i++] = s & 63 | 128;
        else {
          if (s = (s - 55296) * 1024 + (e.charCodeAt(++o) - 56320) + 65536, s > 1114111) throw new Error(
            "Unicode standard supports code points up to U+10FFFF"
          );
          t[i++] = (s >>> 18) + 240, t[i++] = s >>> 12 & 63 | 128, t[i++] = s >>> 6 & 63 | 128, t[i++] = s & 63 | 128;
        }
        i >= 64 && (this._dataLength += 64, M2._md5cycle(this._state, n), i -= 64, n[0] = n[16]);
      }
      return this._bufferLength = i, this;
    }
    appendAsciiStr(e) {
      let t = this._buffer8, n = this._buffer32, i = this._bufferLength, s, o = 0;
      for (; ; ) {
        for (s = Math.min(e.length - o, 64 - i); s--; ) t[i++] = e.charCodeAt(o++);
        if (i < 64) break;
        this._dataLength += 64, M2._md5cycle(this._state, n), i = 0;
      }
      return this._bufferLength = i, this;
    }
    appendByteArray(e) {
      let t = this._buffer8, n = this._buffer32, i = this._bufferLength, s, o = 0;
      for (; ; ) {
        for (s = Math.min(e.length - o, 64 - i); s--; ) t[i++] = e[o++];
        if (i < 64) break;
        this._dataLength += 64, M2._md5cycle(this._state, n), i = 0;
      }
      return this._bufferLength = i, this;
    }
    getState() {
      let e = this._state;
      return { buffer: String.fromCharCode.apply(null, Array.from(this._buffer8)), buflen: this._bufferLength, length: this._dataLength, state: [e[0], e[1], e[2], e[3]] };
    }
    setState(e) {
      let t = e.buffer, n = e.state, i = this._state, s;
      for (this._dataLength = e.length, this._bufferLength = e.buflen, i[0] = n[0], i[1] = n[1], i[2] = n[2], i[3] = n[3], s = 0; s < t.length; s += 1) this._buffer8[s] = t.charCodeAt(s);
    }
    end(e = false) {
      let t = this._bufferLength, n = this._buffer8, i = this._buffer32, s = (t >> 2) + 1;
      this._dataLength += t;
      let o = this._dataLength * 8;
      if (n[t] = 128, n[t + 1] = n[t + 2] = n[t + 3] = 0, i.set(M2.buffer32Identity.subarray(s), s), t > 55 && (M2._md5cycle(this._state, i), i.set(M2.buffer32Identity)), o <= 4294967295) i[14] = o;
      else {
        let u = o.toString(16).match(/(.*?)(.{0,8})$/);
        if (u === null) return;
        let c = parseInt(
          u[2],
          16
        ), l = parseInt(u[1], 16) || 0;
        i[14] = c, i[15] = l;
      }
      return M2._md5cycle(this._state, i), e ? this._state : M2._hex(
        this._state
      );
    }
  };
  a(M, "Md5"), E(M, "stateIdentity", new Int32Array([1732584193, -271733879, -1732584194, 271733878])), E(M, "buffer32Identity", new Int32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), E(M, "hexChars", "0123456789abcdef"), E(M, "hexOut", []), E(M, "onePassHasher", new M());
  et2 = M;
});
var lr = {};
se(lr, { createHash: () => Ru, createHmac: () => Lu, randomBytes: () => Pu });
function Pu(r) {
  return crypto.getRandomValues(d.alloc(r));
}
function Ru(r) {
  if (r === "sha256") return { update: a(function(e) {
    return { digest: a(
      function() {
        return d.from(Xe(e));
      },
      "digest"
    ) };
  }, "update") };
  if (r === "md5") return { update: a(function(e) {
    return {
      digest: a(function() {
        return typeof e == "string" ? et2.hashStr(e) : et2.hashByteArray(e);
      }, "digest")
    };
  }, "update") };
  throw new Error(`Hash type '${r}' not supported`);
}
function Lu(r, e) {
  if (r !== "sha256") throw new Error(`Only sha256 is supported (requested: '${r}')`);
  return { update: a(function(t) {
    return { digest: a(
      function() {
        typeof e == "string" && (e = new TextEncoder().encode(e)), typeof t == "string" && (t = new TextEncoder().encode(
          t
        ));
        let n = e.length;
        if (n > 64) e = Xe(e);
        else if (n < 64) {
          let c = new Uint8Array(64);
          c.set(e), e = c;
        }
        let i = new Uint8Array(
          64
        ), s = new Uint8Array(64);
        for (let c = 0; c < 64; c++) i[c] = 54 ^ e[c], s[c] = 92 ^ e[c];
        let o = new Uint8Array(t.length + 64);
        o.set(i, 0), o.set(t, 64);
        let u = new Uint8Array(96);
        return u.set(s, 0), u.set(Xe(o), 64), d.from(Xe(u));
      },
      "digest"
    ) };
  }, "update") };
}
var fr = K(() => {
  "use strict";
  h();
  ss();
  os();
  a(Pu, "randomBytes");
  a(Ru, "createHash");
  a(Lu, "createHmac");
});
var tt = T((Sh, hr) => {
  "use strict";
  h();
  hr.exports = {
    host: "localhost",
    user: y.platform === "win32" ? y.env.USERNAME : y.env.USER,
    database: void 0,
    password: null,
    connectionString: void 0,
    port: 5432,
    rows: 0,
    binary: false,
    max: 10,
    idleTimeoutMillis: 3e4,
    client_encoding: "",
    ssl: false,
    application_name: void 0,
    fallback_application_name: void 0,
    options: void 0,
    parseInputDatesAsUTC: false,
    statement_timeout: false,
    lock_timeout: false,
    idle_in_transaction_session_timeout: false,
    query_timeout: false,
    connect_timeout: 0,
    keepalives: 1,
    keepalives_idle: 0
  };
  var ke = Je(), Bu = ke.getTypeParser(20, "text"), Fu = ke.getTypeParser(
    1016,
    "text"
  );
  hr.exports.__defineSetter__("parseInt8", function(r) {
    ke.setTypeParser(20, "text", r ? ke.getTypeParser(
      23,
      "text"
    ) : Bu), ke.setTypeParser(1016, "text", r ? ke.getTypeParser(1007, "text") : Fu);
  });
});
var rt = T((Ah, us) => {
  "use strict";
  h();
  var Mu = (fr(), O(lr)), ku = tt();
  function Ou(r) {
    var e = r.replace(
      /\\/g,
      "\\\\"
    ).replace(/"/g, '\\"');
    return '"' + e + '"';
  }
  a(Ou, "escapeElement");
  function as(r) {
    for (var e = "{", t = 0; t < r.length; t++) t > 0 && (e = e + ","), r[t] === null || typeof r[t] > "u" ? e = e + "NULL" : Array.isArray(r[t]) ? e = e + as(r[t]) : r[t] instanceof d ? e += "\\\\x" + r[t].toString("hex") : e += Ou(Tt(r[t]));
    return e = e + "}", e;
  }
  a(as, "arrayString");
  var Tt = a(function(r, e) {
    if (r == null) return null;
    if (r instanceof d) return r;
    if (ArrayBuffer.isView(r)) {
      var t = d.from(r.buffer, r.byteOffset, r.byteLength);
      return t.length === r.byteLength ? t : t.slice(r.byteOffset, r.byteOffset + r.byteLength);
    }
    return r instanceof Date ? ku.parseInputDatesAsUTC ? Qu(r) : Du(r) : Array.isArray(r) ? as(r) : typeof r == "object" ? Uu(r, e) : r.toString();
  }, "prepareValue");
  function Uu(r, e) {
    if (r && typeof r.toPostgres == "function") {
      if (e = e || [], e.indexOf(r) !== -1) throw new Error('circular reference detected while preparing "' + r + '" for query');
      return e.push(r), Tt(r.toPostgres(Tt), e);
    }
    return JSON.stringify(r);
  }
  a(Uu, "prepareObject");
  function W(r, e) {
    for (r = "" + r; r.length < e; ) r = "0" + r;
    return r;
  }
  a(W, "pad");
  function Du(r) {
    var e = -r.getTimezoneOffset(), t = r.getFullYear(), n = t < 1;
    n && (t = Math.abs(t) + 1);
    var i = W(t, 4) + "-" + W(r.getMonth() + 1, 2) + "-" + W(r.getDate(), 2) + "T" + W(
      r.getHours(),
      2
    ) + ":" + W(r.getMinutes(), 2) + ":" + W(r.getSeconds(), 2) + "." + W(r.getMilliseconds(), 3);
    return e < 0 ? (i += "-", e *= -1) : i += "+", i += W(Math.floor(e / 60), 2) + ":" + W(e % 60, 2), n && (i += " BC"), i;
  }
  a(Du, "dateToString");
  function Qu(r) {
    var e = r.getUTCFullYear(), t = e < 1;
    t && (e = Math.abs(e) + 1);
    var n = W(e, 4) + "-" + W(r.getUTCMonth() + 1, 2) + "-" + W(r.getUTCDate(), 2) + "T" + W(r.getUTCHours(), 2) + ":" + W(r.getUTCMinutes(), 2) + ":" + W(r.getUTCSeconds(), 2) + "." + W(
      r.getUTCMilliseconds(),
      3
    );
    return n += "+00:00", t && (n += " BC"), n;
  }
  a(Qu, "dateToStringUTC");
  function qu(r, e, t) {
    return r = typeof r == "string" ? { text: r } : r, e && (typeof e == "function" ? r.callback = e : r.values = e), t && (r.callback = t), r;
  }
  a(qu, "normalizeQueryConfig");
  var pr = a(function(r) {
    return Mu.createHash("md5").update(r, "utf-8").digest("hex");
  }, "md5"), Nu = a(
    function(r, e, t) {
      var n = pr(e + r), i = pr(d.concat([d.from(n), t]));
      return "md5" + i;
    },
    "postgresMd5PasswordHash"
  );
  us.exports = {
    prepareValue: a(function(e) {
      return Tt(e);
    }, "prepareValueWrapper"),
    normalizeQueryConfig: qu,
    postgresMd5PasswordHash: Nu,
    md5: pr
  };
});
var nt = {};
se(nt, { default: () => ju });
var ju;
var it = K(() => {
  "use strict";
  h();
  ju = {};
});
var xs = T((qh, bs) => {
  "use strict";
  h();
  var dr = (fr(), O(lr));
  function $u(r) {
    if (r.indexOf("SCRAM-SHA-256") === -1) throw new Error("SASL: Only mechanism SCRAM-SHA-256 is currently supported");
    let e = dr.randomBytes(
      18
    ).toString("base64");
    return { mechanism: "SCRAM-SHA-256", clientNonce: e, response: "n,,n=*,r=" + e, message: "SASLInitialResponse" };
  }
  a($u, "startSession");
  function Gu(r, e, t) {
    if (r.message !== "SASLInitialResponse") throw new Error(
      "SASL: Last message was not SASLInitialResponse"
    );
    if (typeof e != "string") throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string");
    if (typeof t != "string") throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: serverData must be a string");
    let n = zu(t);
    if (n.nonce.startsWith(r.clientNonce)) {
      if (n.nonce.length === r.clientNonce.length) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce is too short");
    } else throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce does not start with client nonce");
    var i = d.from(n.salt, "base64"), s = Ju(e, i, n.iteration), o = Oe(s, "Client Key"), u = Zu(
      o
    ), c = "n=*,r=" + r.clientNonce, l = "r=" + n.nonce + ",s=" + n.salt + ",i=" + n.iteration, f = "c=biws,r=" + n.nonce, m = c + "," + l + "," + f, g = Oe(u, m), w = ws(o, g), S = w.toString("base64"), k = Oe(s, "Server Key"), Q = Oe(k, m);
    r.message = "SASLResponse", r.serverSignature = Q.toString("base64"), r.response = f + ",p=" + S;
  }
  a(Gu, "continueSession");
  function Ku(r, e) {
    if (r.message !== "SASLResponse") throw new Error("SASL: Last message was not SASLResponse");
    if (typeof e != "string") throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: serverData must be a string");
    let { serverSignature: t } = Yu(
      e
    );
    if (t !== r.serverSignature) throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature does not match");
  }
  a(Ku, "finalizeSession");
  function Vu(r) {
    if (typeof r != "string") throw new TypeError("SASL: text must be a string");
    return r.split("").map((e, t) => r.charCodeAt(t)).every((e) => e >= 33 && e <= 43 || e >= 45 && e <= 126);
  }
  a(Vu, "isPrintableChars");
  function ms(r) {
    return /^(?:[a-zA-Z0-9+/]{4})*(?:[a-zA-Z0-9+/]{2}==|[a-zA-Z0-9+/]{3}=)?$/.test(r);
  }
  a(ms, "isBase64");
  function gs(r) {
    if (typeof r != "string") throw new TypeError("SASL: attribute pairs text must be a string");
    return new Map(r.split(",").map((e) => {
      if (!/^.=/.test(e)) throw new Error("SASL: Invalid attribute pair entry");
      let t = e[0], n = e.substring(2);
      return [t, n];
    }));
  }
  a(gs, "parseAttributePairs");
  function zu(r) {
    let e = gs(r), t = e.get("r");
    if (t) {
      if (!Vu(t)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: nonce must only contain printable characters");
    } else throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: nonce missing");
    let n = e.get("s");
    if (n) {
      if (!ms(n)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: salt must be base64");
    } else throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: salt missing");
    let i = e.get("i");
    if (i) {
      if (!/^[1-9][0-9]*$/.test(i)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: invalid iteration count");
    } else throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: iteration missing");
    let s = parseInt(i, 10);
    return { nonce: t, salt: n, iteration: s };
  }
  a(zu, "parseServerFirstMessage");
  function Yu(r) {
    let t = gs(r).get("v");
    if (t) {
      if (!ms(t)) throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature must be base64");
    } else throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature is missing");
    return { serverSignature: t };
  }
  a(Yu, "parseServerFinalMessage");
  function ws(r, e) {
    if (!d.isBuffer(r)) throw new TypeError("first argument must be a Buffer");
    if (!d.isBuffer(e)) throw new TypeError(
      "second argument must be a Buffer"
    );
    if (r.length !== e.length) throw new Error("Buffer lengths must match");
    if (r.length === 0) throw new Error("Buffers cannot be empty");
    return d.from(r.map((t, n) => r[n] ^ e[n]));
  }
  a(ws, "xorBuffers");
  function Zu(r) {
    return dr.createHash("sha256").update(r).digest();
  }
  a(Zu, "sha256");
  function Oe(r, e) {
    return dr.createHmac("sha256", r).update(e).digest();
  }
  a(Oe, "hmacSha256");
  function Ju(r, e, t) {
    for (var n = Oe(
      r,
      d.concat([e, d.from([0, 0, 0, 1])])
    ), i = n, s = 0; s < t - 1; s++) n = Oe(r, n), i = ws(i, n);
    return i;
  }
  a(Ju, "Hi");
  bs.exports = { startSession: $u, continueSession: Gu, finalizeSession: Ku };
});
var yr = {};
se(yr, { join: () => Xu });
function Xu(...r) {
  return r.join("/");
}
var mr = K(() => {
  "use strict";
  h();
  a(
    Xu,
    "join"
  );
});
var gr = {};
se(gr, { stat: () => ec2 });
function ec2(r, e) {
  e(new Error("No filesystem"));
}
var wr = K(() => {
  "use strict";
  h();
  a(ec2, "stat");
});
var br = {};
se(br, { default: () => tc });
var tc;
var xr = K(() => {
  "use strict";
  h();
  tc = {};
});
var vs = {};
se(vs, { StringDecoder: () => vr });
var Sr;
var vr;
var Ss = K(() => {
  "use strict";
  h();
  Sr = class Sr {
    constructor(e) {
      E(this, "td");
      this.td = new TextDecoder(e);
    }
    write(e) {
      return this.td.decode(e, { stream: true });
    }
    end(e) {
      return this.td.decode(e);
    }
  };
  a(Sr, "StringDecoder");
  vr = Sr;
});
var _s = T((Yh, Cs) => {
  "use strict";
  h();
  var { Transform: rc } = (xr(), O(br)), { StringDecoder: nc } = (Ss(), O(vs)), Se = Symbol(
    "last"
  ), It = Symbol("decoder");
  function ic(r, e, t) {
    let n;
    if (this.overflow) {
      if (n = this[It].write(r).split(
        this.matcher
      ), n.length === 1) return t();
      n.shift(), this.overflow = false;
    } else this[Se] += this[It].write(r), n = this[Se].split(this.matcher);
    this[Se] = n.pop();
    for (let i = 0; i < n.length; i++) try {
      As(this, this.mapper(n[i]));
    } catch (s) {
      return t(s);
    }
    if (this.overflow = this[Se].length > this.maxLength, this.overflow && !this.skipOverflow) {
      t(new Error(
        "maximum buffer reached"
      ));
      return;
    }
    t();
  }
  a(ic, "transform");
  function sc(r) {
    if (this[Se] += this[It].end(), this[Se])
      try {
        As(this, this.mapper(this[Se]));
      } catch (e) {
        return r(e);
      }
    r();
  }
  a(sc, "flush");
  function As(r, e) {
    e !== void 0 && r.push(e);
  }
  a(As, "push");
  function Es(r) {
    return r;
  }
  a(Es, "noop");
  function oc(r, e, t) {
    switch (r = r || /\r?\n/, e = e || Es, t = t || {}, arguments.length) {
      case 1:
        typeof r == "function" ? (e = r, r = /\r?\n/) : typeof r == "object" && !(r instanceof RegExp) && !r[Symbol.split] && (t = r, r = /\r?\n/);
        break;
      case 2:
        typeof r == "function" ? (t = e, e = r, r = /\r?\n/) : typeof e == "object" && (t = e, e = Es);
    }
    t = Object.assign({}, t), t.autoDestroy = true, t.transform = ic, t.flush = sc, t.readableObjectMode = true;
    let n = new rc(t);
    return n[Se] = "", n[It] = new nc("utf8"), n.matcher = r, n.mapper = e, n.maxLength = t.maxLength, n.skipOverflow = t.skipOverflow || false, n.overflow = false, n._destroy = function(i, s) {
      this._writableState.errorEmitted = false, s(i);
    }, n;
  }
  a(oc, "split");
  Cs.exports = oc;
});
var Ps = T((Xh, ye) => {
  "use strict";
  h();
  var Ts = (mr(), O(yr)), ac = (xr(), O(br)).Stream, uc = _s(), Is = (it(), O(nt)), cc = 5432, Pt = y.platform === "win32", st = y.stderr, lc2 = 56, fc = 7, hc = 61440, pc = 32768;
  function dc(r) {
    return (r & hc) == pc;
  }
  a(dc, "isRegFile");
  var Ue = ["host", "port", "database", "user", "password"], Er = Ue.length, yc = Ue[Er - 1];
  function Ar() {
    var r = st instanceof ac && st.writable === true;
    if (r) {
      var e = Array.prototype.slice.call(arguments).concat(`
`);
      st.write(Is.format.apply(Is, e));
    }
  }
  a(Ar, "warn");
  Object.defineProperty(ye.exports, "isWin", { get: a(function() {
    return Pt;
  }, "get"), set: a(function(r) {
    Pt = r;
  }, "set") });
  ye.exports.warnTo = function(r) {
    var e = st;
    return st = r, e;
  };
  ye.exports.getFileName = function(r) {
    var e = r || y.env, t = e.PGPASSFILE || (Pt ? Ts.join(e.APPDATA || "./", "postgresql", "pgpass.conf") : Ts.join(e.HOME || "./", ".pgpass"));
    return t;
  };
  ye.exports.usePgPass = function(r, e) {
    return Object.prototype.hasOwnProperty.call(y.env, "PGPASSWORD") ? false : Pt ? true : (e = e || "<unkn>", dc(r.mode) ? r.mode & (lc2 | fc) ? (Ar('WARNING: password file "%s" has group or world access; permissions should be u=rw (0600) or less', e), false) : true : (Ar('WARNING: password file "%s" is not a plain file', e), false));
  };
  var mc = ye.exports.match = function(r, e) {
    return Ue.slice(0, -1).reduce(function(t, n, i) {
      return i == 1 && Number(r[n] || cc) === Number(
        e[n]
      ) ? t && true : t && (e[n] === "*" || e[n] === r[n]);
    }, true);
  };
  ye.exports.getPassword = function(r, e, t) {
    var n, i = e.pipe(
      uc()
    );
    function s(c) {
      var l = gc(c);
      l && wc(l) && mc(r, l) && (n = l[yc], i.end());
    }
    a(s, "onLine");
    var o = a(function() {
      e.destroy(), t(n);
    }, "onEnd"), u = a(function(c) {
      e.destroy(), Ar("WARNING: error on reading file: %s", c), t(
        void 0
      );
    }, "onErr");
    e.on("error", u), i.on("data", s).on("end", o).on("error", u);
  };
  var gc = ye.exports.parseLine = function(r) {
    if (r.length < 11 || r.match(/^\s+#/)) return null;
    for (var e = "", t = "", n = 0, i = 0, s = 0, o = {}, u = false, c = a(
      function(f, m, g) {
        var w = r.substring(m, g);
        Object.hasOwnProperty.call(y.env, "PGPASS_NO_DEESCAPE") || (w = w.replace(/\\([:\\])/g, "$1")), o[Ue[f]] = w;
      },
      "addToObj"
    ), l = 0; l < r.length - 1; l += 1) {
      if (e = r.charAt(l + 1), t = r.charAt(
        l
      ), u = n == Er - 1, u) {
        c(n, i);
        break;
      }
      l >= 0 && e == ":" && t !== "\\" && (c(n, i, l + 1), i = l + 2, n += 1);
    }
    return o = Object.keys(o).length === Er ? o : null, o;
  }, wc = ye.exports.isValidEntry = function(r) {
    for (var e = { 0: function(o) {
      return o.length > 0;
    }, 1: function(o) {
      return o === "*" ? true : (o = Number(o), isFinite(o) && o > 0 && o < 9007199254740992 && Math.floor(o) === o);
    }, 2: function(o) {
      return o.length > 0;
    }, 3: function(o) {
      return o.length > 0;
    }, 4: function(o) {
      return o.length > 0;
    } }, t = 0; t < Ue.length; t += 1) {
      var n = e[t], i = r[Ue[t]] || "", s = n(i);
      if (!s) return false;
    }
    return true;
  };
});
var Ls = T((np, Cr) => {
  "use strict";
  h();
  var rp = (mr(), O(yr)), Rs = (wr(), O(gr)), Rt = Ps();
  Cr.exports = function(r, e) {
    var t = Rt.getFileName();
    Rs.stat(t, function(n, i) {
      if (n || !Rt.usePgPass(i, t)) return e(void 0);
      var s = Rs.createReadStream(
        t
      );
      Rt.getPassword(r, s, e);
    });
  };
  Cr.exports.warnTo = Rt.warnTo;
});
var Bs = {};
se(Bs, { default: () => bc });
var bc;
var Fs = K(() => {
  "use strict";
  h();
  bc = {};
});
var Ms = {};
se(Ms, { parse: () => xc });
function xc(r, e = false) {
  let { protocol: t } = new URL(r), n = "http:" + r.substring(
    t.length
  ), { username: i, password: s, host: o, hostname: u, port: c, pathname: l, search: f, searchParams: m, hash: g } = new URL(
    n
  );
  s = decodeURIComponent(s), i = decodeURIComponent(i), l = decodeURIComponent(l);
  let w = i + ":" + s, S = e ? Object.fromEntries(m.entries()) : f;
  return {
    href: r,
    protocol: t,
    auth: w,
    username: i,
    password: s,
    host: o,
    hostname: u,
    port: c,
    pathname: l,
    search: f,
    query: S,
    hash: g
  };
}
var ks = K(() => {
  "use strict";
  h();
  a(xc, "parse");
});
var Ir = T((up, Os) => {
  "use strict";
  h();
  var vc = (ks(), O(Ms)), _r = (wr(), O(gr));
  function Tr(r) {
    if (r.charAt(0) === "/") {
      var t = r.split(" ");
      return { host: t[0], database: t[1] };
    }
    var e = vc.parse(/ |%[^a-f0-9]|%[a-f0-9][^a-f0-9]/i.test(r) ? encodeURI(r).replace(/\%25(\d\d)/g, "%$1") : r, true), t = e.query;
    for (var n in t) Array.isArray(t[n]) && (t[n] = t[n][t[n].length - 1]);
    var i = (e.auth || ":").split(":");
    if (t.user = i[0], t.password = i.splice(1).join(
      ":"
    ), t.port = e.port, e.protocol == "socket:") return t.host = decodeURI(e.pathname), t.database = e.query.db, t.client_encoding = e.query.encoding, t;
    t.host || (t.host = e.hostname);
    var s = e.pathname;
    if (!t.host && s && /^%2f/i.test(s)) {
      var o = s.split("/");
      t.host = decodeURIComponent(o[0]), s = o.splice(1).join("/");
    }
    switch (s && s.charAt(
      0
    ) === "/" && (s = s.slice(1) || null), t.database = s && decodeURI(s), (t.ssl === "true" || t.ssl === "1") && (t.ssl = true), t.ssl === "0" && (t.ssl = false), (t.sslcert || t.sslkey || t.sslrootcert || t.sslmode) && (t.ssl = {}), t.sslcert && (t.ssl.cert = _r.readFileSync(t.sslcert).toString()), t.sslkey && (t.ssl.key = _r.readFileSync(t.sslkey).toString()), t.sslrootcert && (t.ssl.ca = _r.readFileSync(t.sslrootcert).toString()), t.sslmode) {
      case "disable": {
        t.ssl = false;
        break;
      }
      case "prefer":
      case "require":
      case "verify-ca":
      case "verify-full":
        break;
      case "no-verify": {
        t.ssl.rejectUnauthorized = false;
        break;
      }
    }
    return t;
  }
  a(Tr, "parse");
  Os.exports = Tr;
  Tr.parse = Tr;
});
var Lt = T((fp, Qs) => {
  "use strict";
  h();
  var Sc = (Fs(), O(Bs)), Ds = tt(), Us = Ir().parse, H = a(function(r, e, t) {
    return t === void 0 ? t = y.env["PG" + r.toUpperCase()] : t === false || (t = y.env[t]), e[r] || t || Ds[r];
  }, "val"), Ec = a(function() {
    switch (y.env.PGSSLMODE) {
      case "disable":
        return false;
      case "prefer":
      case "require":
      case "verify-ca":
      case "verify-full":
        return true;
      case "no-verify":
        return { rejectUnauthorized: false };
    }
    return Ds.ssl;
  }, "readSSLConfigFromEnvironment"), De = a(function(r) {
    return "'" + ("" + r).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
  }, "quoteParamValue"), te2 = a(function(r, e, t) {
    var n = e[t];
    n != null && r.push(t + "=" + De(n));
  }, "add"), Rr = class Rr {
    constructor(e) {
      e = typeof e == "string" ? Us(e) : e || {}, e.connectionString && (e = Object.assign({}, e, Us(e.connectionString))), this.user = H("user", e), this.database = H("database", e), this.database === void 0 && (this.database = this.user), this.port = parseInt(H("port", e), 10), this.host = H("host", e), Object.defineProperty(this, "password", {
        configurable: true,
        enumerable: false,
        writable: true,
        value: H("password", e)
      }), this.binary = H("binary", e), this.options = H("options", e), this.ssl = typeof e.ssl > "u" ? Ec() : e.ssl, typeof this.ssl == "string" && this.ssl === "true" && (this.ssl = true), this.ssl === "no-verify" && (this.ssl = { rejectUnauthorized: false }), this.ssl && this.ssl.key && Object.defineProperty(this.ssl, "key", { enumerable: false }), this.client_encoding = H("client_encoding", e), this.replication = H("replication", e), this.isDomainSocket = !(this.host || "").indexOf("/"), this.application_name = H("application_name", e, "PGAPPNAME"), this.fallback_application_name = H("fallback_application_name", e, false), this.statement_timeout = H("statement_timeout", e, false), this.lock_timeout = H("lock_timeout", e, false), this.idle_in_transaction_session_timeout = H("idle_in_transaction_session_timeout", e, false), this.query_timeout = H("query_timeout", e, false), e.connectionTimeoutMillis === void 0 ? this.connect_timeout = y.env.PGCONNECT_TIMEOUT || 0 : this.connect_timeout = Math.floor(e.connectionTimeoutMillis / 1e3), e.keepAlive === false ? this.keepalives = 0 : e.keepAlive === true && (this.keepalives = 1), typeof e.keepAliveInitialDelayMillis == "number" && (this.keepalives_idle = Math.floor(e.keepAliveInitialDelayMillis / 1e3));
    }
    getLibpqConnectionString(e) {
      var t = [];
      te2(t, this, "user"), te2(t, this, "password"), te2(t, this, "port"), te2(t, this, "application_name"), te2(
        t,
        this,
        "fallback_application_name"
      ), te2(t, this, "connect_timeout"), te2(t, this, "options");
      var n = typeof this.ssl == "object" ? this.ssl : this.ssl ? { sslmode: this.ssl } : {};
      if (te2(t, n, "sslmode"), te2(t, n, "sslca"), te2(t, n, "sslkey"), te2(t, n, "sslcert"), te2(t, n, "sslrootcert"), this.database && t.push("dbname=" + De(this.database)), this.replication && t.push("replication=" + De(this.replication)), this.host && t.push("host=" + De(this.host)), this.isDomainSocket) return e(null, t.join(" "));
      this.client_encoding && t.push("client_encoding=" + De(this.client_encoding)), Sc.lookup(this.host, function(i, s) {
        return i ? e(i, null) : (t.push("hostaddr=" + De(s)), e(null, t.join(" ")));
      });
    }
  };
  a(Rr, "ConnectionParameters");
  var Pr = Rr;
  Qs.exports = Pr;
});
var Ws = T((dp, Ns) => {
  "use strict";
  h();
  var Ac = Je(), qs = /^([A-Za-z]+)(?: (\d+))?(?: (\d+))?/, Br = class Br {
    constructor(e, t) {
      this.command = null, this.rowCount = null, this.oid = null, this.rows = [], this.fields = [], this._parsers = void 0, this._types = t, this.RowCtor = null, this.rowAsArray = e === "array", this.rowAsArray && (this.parseRow = this._parseRowAsArray);
    }
    addCommandComplete(e) {
      var t;
      e.text ? t = qs.exec(e.text) : t = qs.exec(e.command), t && (this.command = t[1], t[3] ? (this.oid = parseInt(
        t[2],
        10
      ), this.rowCount = parseInt(t[3], 10)) : t[2] && (this.rowCount = parseInt(t[2], 10)));
    }
    _parseRowAsArray(e) {
      for (var t = new Array(
        e.length
      ), n = 0, i = e.length; n < i; n++) {
        var s = e[n];
        s !== null ? t[n] = this._parsers[n](s) : t[n] = null;
      }
      return t;
    }
    parseRow(e) {
      for (var t = {}, n = 0, i = e.length; n < i; n++) {
        var s = e[n], o = this.fields[n].name;
        s !== null ? t[o] = this._parsers[n](
          s
        ) : t[o] = null;
      }
      return t;
    }
    addRow(e) {
      this.rows.push(e);
    }
    addFields(e) {
      this.fields = e, this.fields.length && (this._parsers = new Array(e.length));
      for (var t = 0; t < e.length; t++) {
        var n = e[t];
        this._types ? this._parsers[t] = this._types.getTypeParser(n.dataTypeID, n.format || "text") : this._parsers[t] = Ac.getTypeParser(n.dataTypeID, n.format || "text");
      }
    }
  };
  a(Br, "Result");
  var Lr = Br;
  Ns.exports = Lr;
});
var Gs = T((gp, $s) => {
  "use strict";
  h();
  var { EventEmitter: Cc } = ve(), Hs = Ws(), js = rt(), Mr = class Mr extends Cc {
    constructor(e, t, n) {
      super(), e = js.normalizeQueryConfig(e, t, n), this.text = e.text, this.values = e.values, this.rows = e.rows, this.types = e.types, this.name = e.name, this.binary = e.binary, this.portal = e.portal || "", this.callback = e.callback, this._rowMode = e.rowMode, y.domain && e.callback && (this.callback = y.domain.bind(e.callback)), this._result = new Hs(this._rowMode, this.types), this._results = this._result, this.isPreparedStatement = false, this._canceledDueToError = false, this._promise = null;
    }
    requiresPreparation() {
      return this.name || this.rows ? true : !this.text || !this.values ? false : this.values.length > 0;
    }
    _checkForMultirow() {
      this._result.command && (Array.isArray(this._results) || (this._results = [this._result]), this._result = new Hs(this._rowMode, this.types), this._results.push(this._result));
    }
    handleRowDescription(e) {
      this._checkForMultirow(), this._result.addFields(e.fields), this._accumulateRows = this.callback || !this.listeners("row").length;
    }
    handleDataRow(e) {
      let t;
      if (!this._canceledDueToError) {
        try {
          t = this._result.parseRow(
            e.fields
          );
        } catch (n) {
          this._canceledDueToError = n;
          return;
        }
        this.emit("row", t, this._result), this._accumulateRows && this._result.addRow(t);
      }
    }
    handleCommandComplete(e, t) {
      this._checkForMultirow(), this._result.addCommandComplete(
        e
      ), this.rows && t.sync();
    }
    handleEmptyQuery(e) {
      this.rows && e.sync();
    }
    handleError(e, t) {
      if (this._canceledDueToError && (e = this._canceledDueToError, this._canceledDueToError = false), this.callback) return this.callback(e);
      this.emit("error", e);
    }
    handleReadyForQuery(e) {
      if (this._canceledDueToError) return this.handleError(
        this._canceledDueToError,
        e
      );
      if (this.callback) try {
        this.callback(null, this._results);
      } catch (t) {
        y.nextTick(() => {
          throw t;
        });
      }
      this.emit(
        "end",
        this._results
      );
    }
    submit(e) {
      if (typeof this.text != "string" && typeof this.name != "string") return new Error(
        "A query must have either text or a name. Supplying neither is unsupported."
      );
      let t = e.parsedStatements[this.name];
      return this.text && t && this.text !== t ? new Error(`Prepared statements must be unique - '${this.name}' was used for a different statement`) : this.values && !Array.isArray(this.values) ? new Error("Query values must be an array") : (this.requiresPreparation() ? this.prepare(e) : e.query(this.text), null);
    }
    hasBeenParsed(e) {
      return this.name && e.parsedStatements[this.name];
    }
    handlePortalSuspended(e) {
      this._getRows(e, this.rows);
    }
    _getRows(e, t) {
      e.execute({ portal: this.portal, rows: t }), t ? e.flush() : e.sync();
    }
    prepare(e) {
      this.isPreparedStatement = true, this.hasBeenParsed(e) || e.parse({ text: this.text, name: this.name, types: this.types });
      try {
        e.bind({ portal: this.portal, statement: this.name, values: this.values, binary: this.binary, valueMapper: js.prepareValue });
      } catch (t) {
        this.handleError(t, e);
        return;
      }
      e.describe({ type: "P", name: this.portal || "" }), this._getRows(e, this.rows);
    }
    handleCopyInResponse(e) {
      e.sendCopyFail("No source stream defined");
    }
    handleCopyData(e, t) {
    }
  };
  a(Mr, "Query");
  var Fr = Mr;
  $s.exports = Fr;
});
var ln2 = T((_) => {
  "use strict";
  h();
  Object.defineProperty(_, "__esModule", { value: true });
  _.NoticeMessage = _.DataRowMessage = _.CommandCompleteMessage = _.ReadyForQueryMessage = _.NotificationResponseMessage = _.BackendKeyDataMessage = _.AuthenticationMD5Password = _.ParameterStatusMessage = _.ParameterDescriptionMessage = _.RowDescriptionMessage = _.Field = _.CopyResponse = _.CopyDataMessage = _.DatabaseError = _.copyDone = _.emptyQuery = _.replicationStart = _.portalSuspended = _.noData = _.closeComplete = _.bindComplete = _.parseComplete = void 0;
  _.parseComplete = { name: "parseComplete", length: 5 };
  _.bindComplete = { name: "bindComplete", length: 5 };
  _.closeComplete = { name: "closeComplete", length: 5 };
  _.noData = { name: "noData", length: 5 };
  _.portalSuspended = { name: "portalSuspended", length: 5 };
  _.replicationStart = { name: "replicationStart", length: 4 };
  _.emptyQuery = { name: "emptyQuery", length: 4 };
  _.copyDone = { name: "copyDone", length: 4 };
  var zr = class zr extends Error {
    constructor(e, t, n) {
      super(e), this.length = t, this.name = n;
    }
  };
  a(zr, "DatabaseError");
  var kr = zr;
  _.DatabaseError = kr;
  var Yr = class Yr {
    constructor(e, t) {
      this.length = e, this.chunk = t, this.name = "copyData";
    }
  };
  a(Yr, "CopyDataMessage");
  var Or = Yr;
  _.CopyDataMessage = Or;
  var Zr = class Zr {
    constructor(e, t, n, i) {
      this.length = e, this.name = t, this.binary = n, this.columnTypes = new Array(i);
    }
  };
  a(Zr, "CopyResponse");
  var Ur = Zr;
  _.CopyResponse = Ur;
  var Jr = class Jr {
    constructor(e, t, n, i, s, o, u) {
      this.name = e, this.tableID = t, this.columnID = n, this.dataTypeID = i, this.dataTypeSize = s, this.dataTypeModifier = o, this.format = u;
    }
  };
  a(Jr, "Field");
  var Dr = Jr;
  _.Field = Dr;
  var Xr = class Xr {
    constructor(e, t) {
      this.length = e, this.fieldCount = t, this.name = "rowDescription", this.fields = new Array(this.fieldCount);
    }
  };
  a(Xr, "RowDescriptionMessage");
  var Qr = Xr;
  _.RowDescriptionMessage = Qr;
  var en = class en {
    constructor(e, t) {
      this.length = e, this.parameterCount = t, this.name = "parameterDescription", this.dataTypeIDs = new Array(this.parameterCount);
    }
  };
  a(en, "ParameterDescriptionMessage");
  var qr = en;
  _.ParameterDescriptionMessage = qr;
  var tn = class tn {
    constructor(e, t, n) {
      this.length = e, this.parameterName = t, this.parameterValue = n, this.name = "parameterStatus";
    }
  };
  a(tn, "ParameterStatusMessage");
  var Nr = tn;
  _.ParameterStatusMessage = Nr;
  var rn = class rn {
    constructor(e, t) {
      this.length = e, this.salt = t, this.name = "authenticationMD5Password";
    }
  };
  a(rn, "AuthenticationMD5Password");
  var Wr = rn;
  _.AuthenticationMD5Password = Wr;
  var nn = class nn {
    constructor(e, t, n) {
      this.length = e, this.processID = t, this.secretKey = n, this.name = "backendKeyData";
    }
  };
  a(nn, "BackendKeyDataMessage");
  var Hr = nn;
  _.BackendKeyDataMessage = Hr;
  var sn = class sn {
    constructor(e, t, n, i) {
      this.length = e, this.processId = t, this.channel = n, this.payload = i, this.name = "notification";
    }
  };
  a(sn, "NotificationResponseMessage");
  var jr = sn;
  _.NotificationResponseMessage = jr;
  var on = class on {
    constructor(e, t) {
      this.length = e, this.status = t, this.name = "readyForQuery";
    }
  };
  a(on, "ReadyForQueryMessage");
  var $r = on;
  _.ReadyForQueryMessage = $r;
  var an = class an {
    constructor(e, t) {
      this.length = e, this.text = t, this.name = "commandComplete";
    }
  };
  a(an, "CommandCompleteMessage");
  var Gr = an;
  _.CommandCompleteMessage = Gr;
  var un = class un {
    constructor(e, t) {
      this.length = e, this.fields = t, this.name = "dataRow", this.fieldCount = t.length;
    }
  };
  a(un, "DataRowMessage");
  var Kr = un;
  _.DataRowMessage = Kr;
  var cn = class cn {
    constructor(e, t) {
      this.length = e, this.message = t, this.name = "notice";
    }
  };
  a(cn, "NoticeMessage");
  var Vr = cn;
  _.NoticeMessage = Vr;
});
var Ks = T((Bt) => {
  "use strict";
  h();
  Object.defineProperty(Bt, "__esModule", { value: true });
  Bt.Writer = void 0;
  var hn = class hn {
    constructor(e = 256) {
      this.size = e, this.offset = 5, this.headerPosition = 0, this.buffer = d.allocUnsafe(e);
    }
    ensure(e) {
      if (this.buffer.length - this.offset < e) {
        let n = this.buffer, i = n.length + (n.length >> 1) + e;
        this.buffer = d.allocUnsafe(i), n.copy(
          this.buffer
        );
      }
    }
    addInt32(e) {
      return this.ensure(4), this.buffer[this.offset++] = e >>> 24 & 255, this.buffer[this.offset++] = e >>> 16 & 255, this.buffer[this.offset++] = e >>> 8 & 255, this.buffer[this.offset++] = e >>> 0 & 255, this;
    }
    addInt16(e) {
      return this.ensure(2), this.buffer[this.offset++] = e >>> 8 & 255, this.buffer[this.offset++] = e >>> 0 & 255, this;
    }
    addCString(e) {
      if (!e) this.ensure(1);
      else {
        let t = d.byteLength(e);
        this.ensure(t + 1), this.buffer.write(e, this.offset, "utf-8"), this.offset += t;
      }
      return this.buffer[this.offset++] = 0, this;
    }
    addString(e = "") {
      let t = d.byteLength(e);
      return this.ensure(t), this.buffer.write(e, this.offset), this.offset += t, this;
    }
    addInt32PrefixedString(e) {
      let t = d.byteLength(e);
      this.ensure(4 + t);
      let n = this.buffer, i = this.offset;
      return n[i++] = t >>> 24 & 255, n[i++] = t >>> 16 & 255, n[i++] = t >>> 8 & 255, n[i++] = t >>> 0 & 255, n.write(e, i, "utf-8"), this.offset = i + t, this;
    }
    add(e) {
      return this.ensure(e.length), e.copy(this.buffer, this.offset), this.offset += e.length, this;
    }
    join(e) {
      if (e) {
        this.buffer[this.headerPosition] = e;
        let t = this.offset - (this.headerPosition + 1);
        this.buffer.writeInt32BE(t, this.headerPosition + 1);
      }
      return this.buffer.slice(e ? 0 : 5, this.offset);
    }
    flush(e) {
      let t = this.join(e);
      return this.offset = 5, this.headerPosition = 0, this.buffer = d.allocUnsafe(this.size), t;
    }
    clear() {
      this.offset = 5, this.headerPosition = 0;
    }
  };
  a(hn, "Writer");
  var fn = hn;
  Bt.Writer = fn;
});
var zs = T((Mt) => {
  "use strict";
  h();
  Object.defineProperty(Mt, "__esModule", { value: true });
  Mt.serialize = void 0;
  var pn = Ks(), L = new pn.Writer(), _c = a((r) => {
    L.addInt16(3).addInt16(0);
    for (let n of Object.keys(r)) L.addCString(
      n
    ).addCString(r[n]);
    L.addCString("client_encoding").addCString("UTF8");
    let e = L.addCString("").flush(), t = e.length + 4;
    return new pn.Writer().addInt32(t).add(e).flush();
  }, "startup"), Tc = a(() => {
    let r = d.allocUnsafe(
      8
    );
    return r.writeInt32BE(8, 0), r.writeInt32BE(80877103, 4), r;
  }, "requestSsl"), Ic = a((r) => L.addCString(r).flush(
    112
  ), "password"), Pc = a(function(r, e) {
    return L.addCString(r).addInt32PrefixedString(e), L.flush(112);
  }, "sendSASLInitialResponseMessage"), Rc = a(function(r) {
    return L.addString(r).flush(112);
  }, "sendSCRAMClientFinalMessage"), Lc = a((r) => L.addCString(r).flush(81), "query"), Vs = [], Bc = a((r) => {
    let e = r.name || "";
    e.length > 63 && (console.error("Warning! Postgres only supports 63 characters for query names."), console.error("You supplied %s (%s)", e, e.length), console.error("This can cause conflicts and silent errors executing queries"));
    let t = r.types || Vs, n = t.length, i = L.addCString(e).addCString(r.text).addInt16(n);
    for (let s = 0; s < n; s++) i.addInt32(t[s]);
    return L.flush(80);
  }, "parse"), Qe = new pn.Writer(), Fc = a(function(r, e) {
    for (let t = 0; t < r.length; t++) {
      let n = e ? e(r[t], t) : r[t];
      n == null ? (L.addInt16(0), Qe.addInt32(-1)) : n instanceof d ? (L.addInt16(
        1
      ), Qe.addInt32(n.length), Qe.add(n)) : (L.addInt16(0), Qe.addInt32PrefixedString(n));
    }
  }, "writeValues"), Mc = a(
    (r = {}) => {
      let e = r.portal || "", t = r.statement || "", n = r.binary || false, i = r.values || Vs, s = i.length;
      L.addCString(
        e
      ).addCString(t), L.addInt16(s);
      try {
        Fc(i, r.valueMapper);
      } catch (o) {
        throw L.clear(), Qe.clear(), o;
      }
      return L.addInt16(s), L.add(Qe.flush()), L.addInt16(1), L.addInt16(n ? 1 : 0), L.flush(66);
    },
    "bind"
  ), kc = d.from([
    69,
    0,
    0,
    0,
    9,
    0,
    0,
    0,
    0,
    0
  ]), Oc = a((r) => {
    if (!r || !r.portal && !r.rows) return kc;
    let e = r.portal || "", t = r.rows || 0, n = d.byteLength(
      e
    ), i = 4 + n + 1 + 4, s = d.allocUnsafe(1 + i);
    return s[0] = 69, s.writeInt32BE(i, 1), s.write(e, 5, "utf-8"), s[n + 5] = 0, s.writeUInt32BE(t, s.length - 4), s;
  }, "execute"), Uc = a((r, e) => {
    let t = d.allocUnsafe(16);
    return t.writeInt32BE(
      16,
      0
    ), t.writeInt16BE(1234, 4), t.writeInt16BE(5678, 6), t.writeInt32BE(r, 8), t.writeInt32BE(e, 12), t;
  }, "cancel"), dn = a((r, e) => {
    let n = 4 + d.byteLength(e) + 1, i = d.allocUnsafe(1 + n);
    return i[0] = r, i.writeInt32BE(n, 1), i.write(e, 5, "utf-8"), i[n] = 0, i;
  }, "cstringMessage"), Dc = L.addCString("P").flush(68), Qc = L.addCString("S").flush(68), qc = a((r) => r.name ? dn(68, `${r.type}${r.name || ""}`) : r.type === "P" ? Dc : Qc, "describe"), Nc = a((r) => {
    let e = `${r.type}${r.name || ""}`;
    return dn(67, e);
  }, "close"), Wc = a((r) => L.add(r).flush(100), "copyData"), Hc = a((r) => dn(
    102,
    r
  ), "copyFail"), Ft = a((r) => d.from([r, 0, 0, 0, 4]), "codeOnlyBuffer"), jc = Ft(72), $c = Ft(83), Gc = Ft(88), Kc = Ft(99), Vc = {
    startup: _c,
    password: Ic,
    requestSsl: Tc,
    sendSASLInitialResponseMessage: Pc,
    sendSCRAMClientFinalMessage: Rc,
    query: Lc,
    parse: Bc,
    bind: Mc,
    execute: Oc,
    describe: qc,
    close: Nc,
    flush: a(() => jc, "flush"),
    sync: a(() => $c, "sync"),
    end: a(() => Gc, "end"),
    copyData: Wc,
    copyDone: a(() => Kc, "copyDone"),
    copyFail: Hc,
    cancel: Uc
  };
  Mt.serialize = Vc;
});
var Ys = T((kt) => {
  "use strict";
  h();
  Object.defineProperty(kt, "__esModule", { value: true });
  kt.BufferReader = void 0;
  var mn = class mn {
    constructor(e = 0) {
      this.offset = e, this.buffer = d.allocUnsafe(0), this.encoding = "utf-8";
    }
    setBuffer(e, t) {
      this.offset = e, this.buffer = t;
    }
    int16() {
      let e = this.buffer.readInt16BE(this.offset);
      return this.offset += 2, e;
    }
    byte() {
      let e = this.buffer[this.offset];
      return this.offset++, e;
    }
    int32() {
      let e = this.buffer.readInt32BE(
        this.offset
      );
      return this.offset += 4, e;
    }
    uint32() {
      let e = this.buffer.readUInt32BE(this.offset);
      return this.offset += 4, e;
    }
    string(e) {
      let t = this.buffer.toString(this.encoding, this.offset, this.offset + e);
      return this.offset += e, t;
    }
    cstring() {
      let e = this.offset, t = e;
      for (; this.buffer[t++]; ) ;
      return this.offset = t, this.buffer.toString(this.encoding, e, t - 1);
    }
    bytes(e) {
      let t = this.buffer.slice(this.offset, this.offset + e);
      return this.offset += e, t;
    }
  };
  a(mn, "BufferReader");
  var yn = mn;
  kt.BufferReader = yn;
});
var eo = T((Ot) => {
  "use strict";
  h();
  Object.defineProperty(Ot, "__esModule", { value: true });
  Ot.Parser = void 0;
  var F = ln2(), zc = Ys(), wn = 1, Yc = 4, Zs = wn + Yc, Z = -1, gn = d.allocUnsafe(0), xn = class xn {
    constructor(e) {
      if (this.buffer = gn, this.bufferLength = 0, this.bufferOffset = 0, this.reader = new zc.BufferReader(), e?.mode === "binary") throw new Error(
        "Binary mode not supported yet"
      );
      this.mode = e?.mode || "text";
    }
    parse(e, t) {
      this.mergeBuffer(e);
      let n = this.bufferOffset + this.bufferLength, i = this.bufferOffset;
      for (; i + Zs <= n; ) {
        let s = this.buffer[i], o = this.buffer.readUInt32BE(i + wn), u = wn + o;
        if (u + i <= n) {
          let c = this.handlePacket(i + Zs, s, o, this.buffer);
          t(c), i += u;
        } else break;
      }
      i === n ? (this.buffer = gn, this.bufferLength = 0, this.bufferOffset = 0) : (this.bufferLength = n - i, this.bufferOffset = i);
    }
    mergeBuffer(e) {
      if (this.bufferLength > 0) {
        let t = this.bufferLength + e.byteLength;
        if (t + this.bufferOffset > this.buffer.byteLength) {
          let i;
          if (t <= this.buffer.byteLength && this.bufferOffset >= this.bufferLength) i = this.buffer;
          else {
            let s = this.buffer.byteLength * 2;
            for (; t >= s; ) s *= 2;
            i = d.allocUnsafe(s);
          }
          this.buffer.copy(i, 0, this.bufferOffset, this.bufferOffset + this.bufferLength), this.buffer = i, this.bufferOffset = 0;
        }
        e.copy(
          this.buffer,
          this.bufferOffset + this.bufferLength
        ), this.bufferLength = t;
      } else this.buffer = e, this.bufferOffset = 0, this.bufferLength = e.byteLength;
    }
    handlePacket(e, t, n, i) {
      let { reader: s } = this;
      s.setBuffer(e, i);
      let o;
      switch (t) {
        case 50:
          o = F.bindComplete;
          break;
        case 49:
          o = F.parseComplete;
          break;
        case 51:
          o = F.closeComplete;
          break;
        case 110:
          o = F.noData;
          break;
        case 115:
          o = F.portalSuspended;
          break;
        case 99:
          o = F.copyDone;
          break;
        case 87:
          o = F.replicationStart;
          break;
        case 73:
          o = F.emptyQuery;
          break;
        case 68:
          o = ol(s);
          break;
        case 67:
          o = Jc(s);
          break;
        case 90:
          o = Zc(s);
          break;
        case 65:
          o = rl(s);
          break;
        case 82:
          o = cl(s, n);
          break;
        case 83:
          o = al(s);
          break;
        case 75:
          o = ul(s);
          break;
        case 69:
          o = Js(s, "error");
          break;
        case 78:
          o = Js(s, "notice");
          break;
        case 84:
          o = nl(s);
          break;
        case 116:
          o = sl(s);
          break;
        case 71:
          o = el(
            s
          );
          break;
        case 72:
          o = tl(s);
          break;
        case 100:
          o = Xc(s, n);
          break;
        default:
          return new F.DatabaseError("received invalid response: " + t.toString(16), n, "error");
      }
      return s.setBuffer(0, gn), o.length = n, o;
    }
  };
  a(xn, "Parser");
  var bn = xn;
  Ot.Parser = bn;
  var Zc = a((r) => {
    let e = r.string(1);
    return new F.ReadyForQueryMessage(Z, e);
  }, "parseReadyForQueryMessage"), Jc = a((r) => {
    let e = r.cstring();
    return new F.CommandCompleteMessage(Z, e);
  }, "parseCommandCompleteMessage"), Xc = a((r, e) => {
    let t = r.bytes(e - 4);
    return new F.CopyDataMessage(Z, t);
  }, "parseCopyData"), el = a((r) => Xs(r, "copyInResponse"), "parseCopyInMessage"), tl = a((r) => Xs(r, "copyOutResponse"), "parseCopyOutMessage"), Xs = a((r, e) => {
    let t = r.byte() !== 0, n = r.int16(), i = new F.CopyResponse(Z, e, t, n);
    for (let s = 0; s < n; s++) i.columnTypes[s] = r.int16();
    return i;
  }, "parseCopyMessage"), rl = a((r) => {
    let e = r.int32(), t = r.cstring(), n = r.cstring();
    return new F.NotificationResponseMessage(Z, e, t, n);
  }, "parseNotificationMessage"), nl = a((r) => {
    let e = r.int16(), t = new F.RowDescriptionMessage(Z, e);
    for (let n = 0; n < e; n++) t.fields[n] = il(r);
    return t;
  }, "parseRowDescriptionMessage"), il = a((r) => {
    let e = r.cstring(), t = r.uint32(), n = r.int16(), i = r.uint32(), s = r.int16(), o = r.int32(), u = r.int16() === 0 ? "text" : "binary";
    return new F.Field(e, t, n, i, s, o, u);
  }, "parseField"), sl = a((r) => {
    let e = r.int16(), t = new F.ParameterDescriptionMessage(Z, e);
    for (let n = 0; n < e; n++) t.dataTypeIDs[n] = r.uint32();
    return t;
  }, "parseParameterDescriptionMessage"), ol = a((r) => {
    let e = r.int16(), t = new Array(e);
    for (let n = 0; n < e; n++) {
      let i = r.int32();
      t[n] = i === -1 ? null : r.string(i);
    }
    return new F.DataRowMessage(Z, t);
  }, "parseDataRowMessage"), al = a((r) => {
    let e = r.cstring(), t = r.cstring();
    return new F.ParameterStatusMessage(Z, e, t);
  }, "parseParameterStatusMessage"), ul = a((r) => {
    let e = r.int32(), t = r.int32();
    return new F.BackendKeyDataMessage(
      Z,
      e,
      t
    );
  }, "parseBackendKeyData"), cl = a((r, e) => {
    let t = r.int32(), n = { name: "authenticationOk", length: e };
    switch (t) {
      case 0:
        break;
      case 3:
        n.length === 8 && (n.name = "authenticationCleartextPassword");
        break;
      case 5:
        if (n.length === 12) {
          n.name = "authenticationMD5Password";
          let i = r.bytes(4);
          return new F.AuthenticationMD5Password(Z, i);
        }
        break;
      case 10:
        {
          n.name = "authenticationSASL", n.mechanisms = [];
          let i;
          do
            i = r.cstring(), i && n.mechanisms.push(i);
          while (i);
        }
        break;
      case 11:
        n.name = "authenticationSASLContinue", n.data = r.string(e - 8);
        break;
      case 12:
        n.name = "authenticationSASLFinal", n.data = r.string(e - 8);
        break;
      default:
        throw new Error("Unknown authenticationOk message type " + t);
    }
    return n;
  }, "parseAuthenticationResponse"), Js = a((r, e) => {
    let t = {}, n = r.string(1);
    for (; n !== "\0"; ) t[n] = r.cstring(), n = r.string(1);
    let i = t.M, s = e === "notice" ? new F.NoticeMessage(Z, i) : new F.DatabaseError(
      i,
      Z,
      e
    );
    return s.severity = t.S, s.code = t.C, s.detail = t.D, s.hint = t.H, s.position = t.P, s.internalPosition = t.p, s.internalQuery = t.q, s.where = t.W, s.schema = t.s, s.table = t.t, s.column = t.c, s.dataType = t.d, s.constraint = t.n, s.file = t.F, s.line = t.L, s.routine = t.R, s;
  }, "parseErrorMessage");
});
var vn = T((_e) => {
  "use strict";
  h();
  Object.defineProperty(_e, "__esModule", { value: true });
  _e.DatabaseError = _e.serialize = void 0;
  _e.parse = pl;
  var ll = ln2();
  Object.defineProperty(_e, "DatabaseError", { enumerable: true, get: a(
    function() {
      return ll.DatabaseError;
    },
    "get"
  ) });
  var fl2 = zs();
  Object.defineProperty(_e, "serialize", {
    enumerable: true,
    get: a(function() {
      return fl2.serialize;
    }, "get")
  });
  var hl = eo();
  function pl(r, e) {
    let t = new hl.Parser();
    return r.on("data", (n) => t.parse(n, e)), new Promise((n) => r.on("end", () => n()));
  }
  a(pl, "parse");
});
var to = {};
se(to, { connect: () => dl });
function dl({ socket: r, servername: e }) {
  return r.startTls(e), r;
}
var ro = K(
  () => {
    "use strict";
    h();
    a(dl, "connect");
  }
);
var An = T((qp, so) => {
  "use strict";
  h();
  var no = (Ge(), O(Ti)), yl = ve().EventEmitter, { parse: ml, serialize: D } = vn(), io = D.flush(), gl = D.sync(), wl = D.end(), En = class En extends yl {
    constructor(e) {
      super(), e = e || {}, this.stream = e.stream || new no.Socket(), this._keepAlive = e.keepAlive, this._keepAliveInitialDelayMillis = e.keepAliveInitialDelayMillis, this.lastBuffer = false, this.parsedStatements = {}, this.ssl = e.ssl || false, this._ending = false, this._emitMessage = false;
      var t = this;
      this.on("newListener", function(n) {
        n === "message" && (t._emitMessage = true);
      });
    }
    connect(e, t) {
      var n = this;
      this._connecting = true, this.stream.setNoDelay(true), this.stream.connect(e, t), this.stream.once("connect", function() {
        n._keepAlive && n.stream.setKeepAlive(true, n._keepAliveInitialDelayMillis), n.emit("connect");
      });
      let i = a(function(s) {
        n._ending && (s.code === "ECONNRESET" || s.code === "EPIPE") || n.emit("error", s);
      }, "reportStreamError");
      if (this.stream.on("error", i), this.stream.on("close", function() {
        n.emit("end");
      }), !this.ssl) return this.attachListeners(
        this.stream
      );
      this.stream.once("data", function(s) {
        var o = s.toString("utf8");
        switch (o) {
          case "S":
            break;
          case "N":
            return n.stream.end(), n.emit("error", new Error("The server does not support SSL connections"));
          default:
            return n.stream.end(), n.emit("error", new Error("There was an error establishing an SSL connection"));
        }
        var u = (ro(), O(to));
        let c = { socket: n.stream };
        n.ssl !== true && (Object.assign(c, n.ssl), "key" in n.ssl && (c.key = n.ssl.key)), no.isIP(t) === 0 && (c.servername = t);
        try {
          n.stream = u.connect(c);
        } catch (l) {
          return n.emit(
            "error",
            l
          );
        }
        n.attachListeners(n.stream), n.stream.on("error", i), n.emit("sslconnect");
      });
    }
    attachListeners(e) {
      e.on(
        "end",
        () => {
          this.emit("end");
        }
      ), ml(e, (t) => {
        var n = t.name === "error" ? "errorMessage" : t.name;
        this._emitMessage && this.emit("message", t), this.emit(n, t);
      });
    }
    requestSsl() {
      this.stream.write(D.requestSsl());
    }
    startup(e) {
      this.stream.write(D.startup(e));
    }
    cancel(e, t) {
      this._send(D.cancel(e, t));
    }
    password(e) {
      this._send(D.password(e));
    }
    sendSASLInitialResponseMessage(e, t) {
      this._send(D.sendSASLInitialResponseMessage(e, t));
    }
    sendSCRAMClientFinalMessage(e) {
      this._send(D.sendSCRAMClientFinalMessage(
        e
      ));
    }
    _send(e) {
      return this.stream.writable ? this.stream.write(e) : false;
    }
    query(e) {
      this._send(D.query(e));
    }
    parse(e) {
      this._send(D.parse(e));
    }
    bind(e) {
      this._send(D.bind(e));
    }
    execute(e) {
      this._send(D.execute(e));
    }
    flush() {
      this.stream.writable && this.stream.write(io);
    }
    sync() {
      this._ending = true, this._send(io), this._send(gl);
    }
    ref() {
      this.stream.ref();
    }
    unref() {
      this.stream.unref();
    }
    end() {
      if (this._ending = true, !this._connecting || !this.stream.writable) {
        this.stream.end();
        return;
      }
      return this.stream.write(wl, () => {
        this.stream.end();
      });
    }
    close(e) {
      this._send(D.close(e));
    }
    describe(e) {
      this._send(D.describe(e));
    }
    sendCopyFromChunk(e) {
      this._send(D.copyData(e));
    }
    endCopyFrom() {
      this._send(D.copyDone());
    }
    sendCopyFail(e) {
      this._send(D.copyFail(e));
    }
  };
  a(En, "Connection");
  var Sn = En;
  so.exports = Sn;
});
var uo = T((jp, ao) => {
  "use strict";
  h();
  var bl = ve().EventEmitter, Hp = (it(), O(nt)), xl = rt(), Cn = xs(), vl = Ls(), Sl = _t(), El = Lt(), oo = Gs(), Al = tt(), Cl = An(), _n = class _n extends bl {
    constructor(e) {
      super(), this.connectionParameters = new El(e), this.user = this.connectionParameters.user, this.database = this.connectionParameters.database, this.port = this.connectionParameters.port, this.host = this.connectionParameters.host, Object.defineProperty(
        this,
        "password",
        { configurable: true, enumerable: false, writable: true, value: this.connectionParameters.password }
      ), this.replication = this.connectionParameters.replication;
      var t = e || {};
      this._Promise = t.Promise || b.Promise, this._types = new Sl(t.types), this._ending = false, this._connecting = false, this._connected = false, this._connectionError = false, this._queryable = true, this.connection = t.connection || new Cl({ stream: t.stream, ssl: this.connectionParameters.ssl, keepAlive: t.keepAlive || false, keepAliveInitialDelayMillis: t.keepAliveInitialDelayMillis || 0, encoding: this.connectionParameters.client_encoding || "utf8" }), this.queryQueue = [], this.binary = t.binary || Al.binary, this.processID = null, this.secretKey = null, this.ssl = this.connectionParameters.ssl || false, this.ssl && this.ssl.key && Object.defineProperty(this.ssl, "key", { enumerable: false }), this._connectionTimeoutMillis = t.connectionTimeoutMillis || 0;
    }
    _errorAllQueries(e) {
      let t = a((n) => {
        y.nextTick(() => {
          n.handleError(e, this.connection);
        });
      }, "enqueueError");
      this.activeQuery && (t(this.activeQuery), this.activeQuery = null), this.queryQueue.forEach(t), this.queryQueue.length = 0;
    }
    _connect(e) {
      var t = this, n = this.connection;
      if (this._connectionCallback = e, this._connecting || this._connected) {
        let i = new Error("Client has already been connected. You cannot reuse a client.");
        y.nextTick(
          () => {
            e(i);
          }
        );
        return;
      }
      this._connecting = true, this.connectionTimeoutHandle, this._connectionTimeoutMillis > 0 && (this.connectionTimeoutHandle = setTimeout(() => {
        n._ending = true, n.stream.destroy(new Error("timeout expired"));
      }, this._connectionTimeoutMillis)), this.host && this.host.indexOf("/") === 0 ? n.connect(this.host + "/.s.PGSQL." + this.port) : n.connect(this.port, this.host), n.on("connect", function() {
        t.ssl ? n.requestSsl() : n.startup(t.getStartupConf());
      }), n.on("sslconnect", function() {
        n.startup(t.getStartupConf());
      }), this._attachListeners(
        n
      ), n.once("end", () => {
        let i = this._ending ? new Error("Connection terminated") : new Error("Connection terminated unexpectedly");
        clearTimeout(this.connectionTimeoutHandle), this._errorAllQueries(i), this._ending || (this._connecting && !this._connectionError ? this._connectionCallback ? this._connectionCallback(i) : this._handleErrorEvent(i) : this._connectionError || this._handleErrorEvent(i)), y.nextTick(() => {
          this.emit("end");
        });
      });
    }
    connect(e) {
      if (e) {
        this._connect(e);
        return;
      }
      return new this._Promise((t, n) => {
        this._connect((i) => {
          i ? n(i) : t();
        });
      });
    }
    _attachListeners(e) {
      e.on("authenticationCleartextPassword", this._handleAuthCleartextPassword.bind(this)), e.on("authenticationMD5Password", this._handleAuthMD5Password.bind(this)), e.on("authenticationSASL", this._handleAuthSASL.bind(this)), e.on("authenticationSASLContinue", this._handleAuthSASLContinue.bind(this)), e.on("authenticationSASLFinal", this._handleAuthSASLFinal.bind(this)), e.on("backendKeyData", this._handleBackendKeyData.bind(this)), e.on("error", this._handleErrorEvent.bind(this)), e.on("errorMessage", this._handleErrorMessage.bind(this)), e.on("readyForQuery", this._handleReadyForQuery.bind(this)), e.on("notice", this._handleNotice.bind(this)), e.on("rowDescription", this._handleRowDescription.bind(this)), e.on("dataRow", this._handleDataRow.bind(this)), e.on("portalSuspended", this._handlePortalSuspended.bind(
        this
      )), e.on("emptyQuery", this._handleEmptyQuery.bind(this)), e.on("commandComplete", this._handleCommandComplete.bind(this)), e.on("parseComplete", this._handleParseComplete.bind(this)), e.on("copyInResponse", this._handleCopyInResponse.bind(this)), e.on("copyData", this._handleCopyData.bind(this)), e.on("notification", this._handleNotification.bind(this));
    }
    _checkPgPass(e) {
      let t = this.connection;
      typeof this.password == "function" ? this._Promise.resolve().then(() => this.password()).then((n) => {
        if (n !== void 0) {
          if (typeof n != "string") {
            t.emit("error", new TypeError(
              "Password must be a string"
            ));
            return;
          }
          this.connectionParameters.password = this.password = n;
        } else this.connectionParameters.password = this.password = null;
        e();
      }).catch((n) => {
        t.emit("error", n);
      }) : this.password !== null ? e() : vl(
        this.connectionParameters,
        (n) => {
          n !== void 0 && (this.connectionParameters.password = this.password = n), e();
        }
      );
    }
    _handleAuthCleartextPassword(e) {
      this._checkPgPass(() => {
        this.connection.password(this.password);
      });
    }
    _handleAuthMD5Password(e) {
      this._checkPgPass(
        () => {
          let t = xl.postgresMd5PasswordHash(this.user, this.password, e.salt);
          this.connection.password(t);
        }
      );
    }
    _handleAuthSASL(e) {
      this._checkPgPass(() => {
        this.saslSession = Cn.startSession(e.mechanisms), this.connection.sendSASLInitialResponseMessage(
          this.saslSession.mechanism,
          this.saslSession.response
        );
      });
    }
    _handleAuthSASLContinue(e) {
      Cn.continueSession(
        this.saslSession,
        this.password,
        e.data
      ), this.connection.sendSCRAMClientFinalMessage(this.saslSession.response);
    }
    _handleAuthSASLFinal(e) {
      Cn.finalizeSession(this.saslSession, e.data), this.saslSession = null;
    }
    _handleBackendKeyData(e) {
      this.processID = e.processID, this.secretKey = e.secretKey;
    }
    _handleReadyForQuery(e) {
      this._connecting && (this._connecting = false, this._connected = true, clearTimeout(this.connectionTimeoutHandle), this._connectionCallback && (this._connectionCallback(null, this), this._connectionCallback = null), this.emit("connect"));
      let { activeQuery: t } = this;
      this.activeQuery = null, this.readyForQuery = true, t && t.handleReadyForQuery(this.connection), this._pulseQueryQueue();
    }
    _handleErrorWhileConnecting(e) {
      if (!this._connectionError) {
        if (this._connectionError = true, clearTimeout(this.connectionTimeoutHandle), this._connectionCallback) return this._connectionCallback(e);
        this.emit("error", e);
      }
    }
    _handleErrorEvent(e) {
      if (this._connecting) return this._handleErrorWhileConnecting(e);
      this._queryable = false, this._errorAllQueries(e), this.emit("error", e);
    }
    _handleErrorMessage(e) {
      if (this._connecting) return this._handleErrorWhileConnecting(e);
      let t = this.activeQuery;
      if (!t) {
        this._handleErrorEvent(e);
        return;
      }
      this.activeQuery = null, t.handleError(
        e,
        this.connection
      );
    }
    _handleRowDescription(e) {
      this.activeQuery.handleRowDescription(e);
    }
    _handleDataRow(e) {
      this.activeQuery.handleDataRow(e);
    }
    _handlePortalSuspended(e) {
      this.activeQuery.handlePortalSuspended(this.connection);
    }
    _handleEmptyQuery(e) {
      this.activeQuery.handleEmptyQuery(this.connection);
    }
    _handleCommandComplete(e) {
      this.activeQuery.handleCommandComplete(e, this.connection);
    }
    _handleParseComplete(e) {
      this.activeQuery.name && (this.connection.parsedStatements[this.activeQuery.name] = this.activeQuery.text);
    }
    _handleCopyInResponse(e) {
      this.activeQuery.handleCopyInResponse(this.connection);
    }
    _handleCopyData(e) {
      this.activeQuery.handleCopyData(
        e,
        this.connection
      );
    }
    _handleNotification(e) {
      this.emit("notification", e);
    }
    _handleNotice(e) {
      this.emit("notice", e);
    }
    getStartupConf() {
      var e = this.connectionParameters, t = { user: e.user, database: e.database }, n = e.application_name || e.fallback_application_name;
      return n && (t.application_name = n), e.replication && (t.replication = "" + e.replication), e.statement_timeout && (t.statement_timeout = String(parseInt(e.statement_timeout, 10))), e.lock_timeout && (t.lock_timeout = String(parseInt(e.lock_timeout, 10))), e.idle_in_transaction_session_timeout && (t.idle_in_transaction_session_timeout = String(parseInt(e.idle_in_transaction_session_timeout, 10))), e.options && (t.options = e.options), t;
    }
    cancel(e, t) {
      if (e.activeQuery === t) {
        var n = this.connection;
        this.host && this.host.indexOf("/") === 0 ? n.connect(this.host + "/.s.PGSQL." + this.port) : n.connect(this.port, this.host), n.on("connect", function() {
          n.cancel(
            e.processID,
            e.secretKey
          );
        });
      } else e.queryQueue.indexOf(t) !== -1 && e.queryQueue.splice(e.queryQueue.indexOf(t), 1);
    }
    setTypeParser(e, t, n) {
      return this._types.setTypeParser(e, t, n);
    }
    getTypeParser(e, t) {
      return this._types.getTypeParser(e, t);
    }
    escapeIdentifier(e) {
      return '"' + e.replace(/"/g, '""') + '"';
    }
    escapeLiteral(e) {
      for (var t = false, n = "'", i = 0; i < e.length; i++) {
        var s = e[i];
        s === "'" ? n += s + s : s === "\\" ? (n += s + s, t = true) : n += s;
      }
      return n += "'", t === true && (n = " E" + n), n;
    }
    _pulseQueryQueue() {
      if (this.readyForQuery === true) if (this.activeQuery = this.queryQueue.shift(), this.activeQuery) {
        this.readyForQuery = false, this.hasExecuted = true;
        let e = this.activeQuery.submit(this.connection);
        e && y.nextTick(() => {
          this.activeQuery.handleError(e, this.connection), this.readyForQuery = true, this._pulseQueryQueue();
        });
      } else this.hasExecuted && (this.activeQuery = null, this.emit("drain"));
    }
    query(e, t, n) {
      var i, s, o, u, c;
      if (e == null) throw new TypeError(
        "Client was passed a null or undefined query"
      );
      return typeof e.submit == "function" ? (o = e.query_timeout || this.connectionParameters.query_timeout, s = i = e, typeof t == "function" && (i.callback = i.callback || t)) : (o = this.connectionParameters.query_timeout, i = new oo(e, t, n), i.callback || (s = new this._Promise((l, f) => {
        i.callback = (m, g) => m ? f(m) : l(g);
      }))), o && (c = i.callback, u = setTimeout(() => {
        var l = new Error("Query read timeout");
        y.nextTick(
          () => {
            i.handleError(l, this.connection);
          }
        ), c(l), i.callback = () => {
        };
        var f = this.queryQueue.indexOf(i);
        f > -1 && this.queryQueue.splice(f, 1), this._pulseQueryQueue();
      }, o), i.callback = (l, f) => {
        clearTimeout(u), c(l, f);
      }), this.binary && !i.binary && (i.binary = true), i._result && !i._result._types && (i._result._types = this._types), this._queryable ? this._ending ? (y.nextTick(() => {
        i.handleError(new Error("Client was closed and is not queryable"), this.connection);
      }), s) : (this.queryQueue.push(i), this._pulseQueryQueue(), s) : (y.nextTick(() => {
        i.handleError(new Error("Client has encountered a connection error and is not queryable"), this.connection);
      }), s);
    }
    ref() {
      this.connection.ref();
    }
    unref() {
      this.connection.unref();
    }
    end(e) {
      if (this._ending = true, !this.connection._connecting) if (e) e();
      else return this._Promise.resolve();
      if (this.activeQuery || !this._queryable ? this.connection.stream.destroy() : this.connection.end(), e) this.connection.once("end", e);
      else return new this._Promise((t) => {
        this.connection.once("end", t);
      });
    }
  };
  a(_n, "Client");
  var Ut = _n;
  Ut.Query = oo;
  ao.exports = Ut;
});
var ho = T((Kp, fo) => {
  "use strict";
  h();
  var _l = ve().EventEmitter, co = a(function() {
  }, "NOOP"), lo = a((r, e) => {
    let t = r.findIndex(e);
    return t === -1 ? void 0 : r.splice(t, 1)[0];
  }, "removeWhere"), Pn = class Pn {
    constructor(e, t, n) {
      this.client = e, this.idleListener = t, this.timeoutId = n;
    }
  };
  a(Pn, "IdleItem");
  var Tn = Pn, Rn = class Rn {
    constructor(e) {
      this.callback = e;
    }
  };
  a(Rn, "PendingItem");
  var qe = Rn;
  function Tl() {
    throw new Error("Release called on client which has already been released to the pool.");
  }
  a(Tl, "throwOnDoubleRelease");
  function Dt(r, e) {
    if (e)
      return { callback: e, result: void 0 };
    let t, n, i = a(function(o, u) {
      o ? t(o) : n(u);
    }, "cb"), s = new r(function(o, u) {
      n = o, t = u;
    }).catch((o) => {
      throw Error.captureStackTrace(o), o;
    });
    return { callback: i, result: s };
  }
  a(Dt, "promisify");
  function Il(r, e) {
    return a(function t(n) {
      n.client = e, e.removeListener("error", t), e.on("error", () => {
        r.log(
          "additional client error after disconnection due to error",
          n
        );
      }), r._remove(e), r.emit("error", n, e);
    }, "idleListener");
  }
  a(Il, "makeIdleListener");
  var Ln = class Ln extends _l {
    constructor(e, t) {
      super(), this.options = Object.assign({}, e), e != null && "password" in e && Object.defineProperty(this.options, "password", {
        configurable: true,
        enumerable: false,
        writable: true,
        value: e.password
      }), e != null && e.ssl && e.ssl.key && Object.defineProperty(this.options.ssl, "key", { enumerable: false }), this.options.max = this.options.max || this.options.poolSize || 10, this.options.min = this.options.min || 0, this.options.maxUses = this.options.maxUses || 1 / 0, this.options.allowExitOnIdle = this.options.allowExitOnIdle || false, this.options.maxLifetimeSeconds = this.options.maxLifetimeSeconds || 0, this.log = this.options.log || function() {
      }, this.Client = this.options.Client || t || ot().Client, this.Promise = this.options.Promise || b.Promise, typeof this.options.idleTimeoutMillis > "u" && (this.options.idleTimeoutMillis = 1e4), this._clients = [], this._idle = [], this._expired = /* @__PURE__ */ new WeakSet(), this._pendingQueue = [], this._endCallback = void 0, this.ending = false, this.ended = false;
    }
    _isFull() {
      return this._clients.length >= this.options.max;
    }
    _isAboveMin() {
      return this._clients.length > this.options.min;
    }
    _pulseQueue() {
      if (this.log("pulse queue"), this.ended) {
        this.log("pulse queue ended");
        return;
      }
      if (this.ending) {
        this.log("pulse queue on ending"), this._idle.length && this._idle.slice().map((t) => {
          this._remove(t.client);
        }), this._clients.length || (this.ended = true, this._endCallback());
        return;
      }
      if (!this._pendingQueue.length) {
        this.log("no queued requests");
        return;
      }
      if (!this._idle.length && this._isFull()) return;
      let e = this._pendingQueue.shift();
      if (this._idle.length) {
        let t = this._idle.pop();
        clearTimeout(
          t.timeoutId
        );
        let n = t.client;
        n.ref && n.ref();
        let i = t.idleListener;
        return this._acquireClient(n, e, i, false);
      }
      if (!this._isFull()) return this.newClient(e);
      throw new Error("unexpected condition");
    }
    _remove(e) {
      let t = lo(
        this._idle,
        (n) => n.client === e
      );
      t !== void 0 && clearTimeout(t.timeoutId), this._clients = this._clients.filter(
        (n) => n !== e
      ), e.end(), this.emit("remove", e);
    }
    connect(e) {
      if (this.ending) {
        let i = new Error("Cannot use a pool after calling end on the pool");
        return e ? e(i) : this.Promise.reject(i);
      }
      let t = Dt(this.Promise, e), n = t.result;
      if (this._isFull() || this._idle.length) {
        if (this._idle.length && y.nextTick(() => this._pulseQueue()), !this.options.connectionTimeoutMillis) return this._pendingQueue.push(new qe(t.callback)), n;
        let i = a((u, c, l) => {
          clearTimeout(o), t.callback(u, c, l);
        }, "queueCallback"), s = new qe(i), o = setTimeout(() => {
          lo(
            this._pendingQueue,
            (u) => u.callback === i
          ), s.timedOut = true, t.callback(new Error("timeout exceeded when trying to connect"));
        }, this.options.connectionTimeoutMillis);
        return o.unref && o.unref(), this._pendingQueue.push(s), n;
      }
      return this.newClient(new qe(t.callback)), n;
    }
    newClient(e) {
      let t = new this.Client(this.options);
      this._clients.push(
        t
      );
      let n = Il(this, t);
      this.log("checking client timeout");
      let i, s = false;
      this.options.connectionTimeoutMillis && (i = setTimeout(() => {
        this.log("ending client due to timeout"), s = true, t.connection ? t.connection.stream.destroy() : t.end();
      }, this.options.connectionTimeoutMillis)), this.log("connecting new client"), t.connect((o) => {
        if (i && clearTimeout(i), t.on("error", n), o) this.log("client failed to connect", o), this._clients = this._clients.filter((u) => u !== t), s && (o = new Error("Connection terminated due to connection timeout", { cause: o })), this._pulseQueue(), e.timedOut || e.callback(o, void 0, co);
        else {
          if (this.log("new client connected"), this.options.maxLifetimeSeconds !== 0) {
            let u = setTimeout(() => {
              this.log("ending client due to expired lifetime"), this._expired.add(t), this._idle.findIndex((l) => l.client === t) !== -1 && this._acquireClient(
                t,
                new qe((l, f, m) => m()),
                n,
                false
              );
            }, this.options.maxLifetimeSeconds * 1e3);
            u.unref(), t.once("end", () => clearTimeout(u));
          }
          return this._acquireClient(t, e, n, true);
        }
      });
    }
    _acquireClient(e, t, n, i) {
      i && this.emit("connect", e), this.emit("acquire", e), e.release = this._releaseOnce(e, n), e.removeListener("error", n), t.timedOut ? i && this.options.verify ? this.options.verify(e, e.release) : e.release() : i && this.options.verify ? this.options.verify(e, (s) => {
        if (s) return e.release(s), t.callback(s, void 0, co);
        t.callback(void 0, e, e.release);
      }) : t.callback(void 0, e, e.release);
    }
    _releaseOnce(e, t) {
      let n = false;
      return (i) => {
        n && Tl(), n = true, this._release(e, t, i);
      };
    }
    _release(e, t, n) {
      if (e.on("error", t), e._poolUseCount = (e._poolUseCount || 0) + 1, this.emit("release", n, e), n || this.ending || !e._queryable || e._ending || e._poolUseCount >= this.options.maxUses) {
        e._poolUseCount >= this.options.maxUses && this.log("remove expended client"), this._remove(e), this._pulseQueue();
        return;
      }
      if (this._expired.has(e)) {
        this.log("remove expired client"), this._expired.delete(e), this._remove(e), this._pulseQueue();
        return;
      }
      let s;
      this.options.idleTimeoutMillis && this._isAboveMin() && (s = setTimeout(() => {
        this.log("remove idle client"), this._remove(e);
      }, this.options.idleTimeoutMillis), this.options.allowExitOnIdle && s.unref()), this.options.allowExitOnIdle && e.unref(), this._idle.push(new Tn(
        e,
        t,
        s
      )), this._pulseQueue();
    }
    query(e, t, n) {
      if (typeof e == "function") {
        let s = Dt(this.Promise, e);
        return x(function() {
          return s.callback(new Error("Passing a function as the first parameter to pool.query is not supported"));
        }), s.result;
      }
      typeof t == "function" && (n = t, t = void 0);
      let i = Dt(this.Promise, n);
      return n = i.callback, this.connect((s, o) => {
        if (s) return n(s);
        let u = false, c = a((l) => {
          u || (u = true, o.release(l), n(l));
        }, "onError");
        o.once("error", c), this.log("dispatching query");
        try {
          o.query(e, t, (l, f) => {
            if (this.log("query dispatched"), o.removeListener(
              "error",
              c
            ), !u) return u = true, o.release(l), l ? n(l) : n(void 0, f);
          });
        } catch (l) {
          return o.release(l), n(l);
        }
      }), i.result;
    }
    end(e) {
      if (this.log("ending"), this.ending) {
        let n = new Error("Called end on pool more than once");
        return e ? e(n) : this.Promise.reject(n);
      }
      this.ending = true;
      let t = Dt(this.Promise, e);
      return this._endCallback = t.callback, this._pulseQueue(), t.result;
    }
    get waitingCount() {
      return this._pendingQueue.length;
    }
    get idleCount() {
      return this._idle.length;
    }
    get expiredCount() {
      return this._clients.reduce((e, t) => e + (this._expired.has(t) ? 1 : 0), 0);
    }
    get totalCount() {
      return this._clients.length;
    }
  };
  a(Ln, "Pool");
  var In = Ln;
  fo.exports = In;
});
var po = {};
se(po, { default: () => Pl });
var Pl;
var yo = K(() => {
  "use strict";
  h();
  Pl = {};
});
var mo = T((Zp, Rl) => {
  Rl.exports = { name: "pg", version: "8.8.0", description: "PostgreSQL client - pure javascript & libpq with the same API", keywords: [
    "database",
    "libpq",
    "pg",
    "postgre",
    "postgres",
    "postgresql",
    "rdbms"
  ], homepage: "https://github.com/brianc/node-postgres", repository: { type: "git", url: "git://github.com/brianc/node-postgres.git", directory: "packages/pg" }, author: "Brian Carlson <brian.m.carlson@gmail.com>", main: "./lib", dependencies: { "buffer-writer": "2.0.0", "packet-reader": "1.0.0", "pg-connection-string": "^2.5.0", "pg-pool": "^3.5.2", "pg-protocol": "^1.5.0", "pg-types": "^2.1.0", pgpass: "1.x" }, devDependencies: {
    async: "2.6.4",
    bluebird: "3.5.2",
    co: "4.6.0",
    "pg-copy-streams": "0.3.0"
  }, peerDependencies: { "pg-native": ">=3.0.1" }, peerDependenciesMeta: { "pg-native": { optional: true } }, scripts: { test: "make test-all" }, files: ["lib", "SPONSORS.md"], license: "MIT", engines: { node: ">= 8.0.0" }, gitHead: "c99fb2c127ddf8d712500db2c7b9a5491a178655" };
});
var bo = T((Jp, wo) => {
  "use strict";
  h();
  var go = ve().EventEmitter, Ll = (it(), O(nt)), Bn = rt(), Ne = wo.exports = function(r, e, t) {
    go.call(this), r = Bn.normalizeQueryConfig(r, e, t), this.text = r.text, this.values = r.values, this.name = r.name, this.callback = r.callback, this.state = "new", this._arrayMode = r.rowMode === "array", this._emitRowEvents = false, this.on("newListener", function(n) {
      n === "row" && (this._emitRowEvents = true);
    }.bind(this));
  };
  Ll.inherits(Ne, go);
  var Bl = { sqlState: "code", statementPosition: "position", messagePrimary: "message", context: "where", schemaName: "schema", tableName: "table", columnName: "column", dataTypeName: "dataType", constraintName: "constraint", sourceFile: "file", sourceLine: "line", sourceFunction: "routine" };
  Ne.prototype.handleError = function(r) {
    var e = this.native.pq.resultErrorFields();
    if (e) for (var t in e) {
      var n = Bl[t] || t;
      r[n] = e[t];
    }
    this.callback ? this.callback(r) : this.emit("error", r), this.state = "error";
  };
  Ne.prototype.then = function(r, e) {
    return this._getPromise().then(
      r,
      e
    );
  };
  Ne.prototype.catch = function(r) {
    return this._getPromise().catch(r);
  };
  Ne.prototype._getPromise = function() {
    return this._promise ? this._promise : (this._promise = new Promise(function(r, e) {
      this._once("end", r), this._once("error", e);
    }.bind(this)), this._promise);
  };
  Ne.prototype.submit = function(r) {
    this.state = "running";
    var e = this;
    this.native = r.native, r.native.arrayMode = this._arrayMode;
    var t = a(function(s, o, u) {
      if (r.native.arrayMode = false, x(function() {
        e.emit("_done");
      }), s) return e.handleError(s);
      e._emitRowEvents && (u.length > 1 ? o.forEach(
        (c, l) => {
          c.forEach((f) => {
            e.emit("row", f, u[l]);
          });
        }
      ) : o.forEach(function(c) {
        e.emit("row", c, u);
      })), e.state = "end", e.emit("end", u), e.callback && e.callback(null, u);
    }, "after");
    if (y.domain && (t = y.domain.bind(t)), this.name) {
      this.name.length > 63 && (console.error("Warning! Postgres only supports 63 characters for query names."), console.error("You supplied %s (%s)", this.name, this.name.length), console.error("This can cause conflicts and silent errors executing queries"));
      var n = (this.values || []).map(Bn.prepareValue);
      if (r.namedQueries[this.name]) {
        if (this.text && r.namedQueries[this.name] !== this.text) {
          let s = new Error(`Prepared statements must be unique - '${this.name}' was used for a different statement`);
          return t(s);
        }
        return r.native.execute(this.name, n, t);
      }
      return r.native.prepare(this.name, this.text, n.length, function(s) {
        return s ? t(s) : (r.namedQueries[e.name] = e.text, e.native.execute(e.name, n, t));
      });
    } else if (this.values) {
      if (!Array.isArray(
        this.values
      )) {
        let s = new Error("Query values must be an array");
        return t(s);
      }
      var i = this.values.map(Bn.prepareValue);
      r.native.query(this.text, i, t);
    } else r.native.query(this.text, t);
  };
});
var Eo = T((rd, So) => {
  "use strict";
  h();
  var Fl = (yo(), O(po)), Ml = _t(), td2 = mo(), xo = ve().EventEmitter, kl = (it(), O(nt)), Ol = Lt(), vo = bo(), Y = So.exports = function(r) {
    xo.call(this), r = r || {}, this._Promise = r.Promise || b.Promise, this._types = new Ml(r.types), this.native = new Fl({ types: this._types }), this._queryQueue = [], this._ending = false, this._connecting = false, this._connected = false, this._queryable = true;
    var e = this.connectionParameters = new Ol(r);
    this.user = e.user, Object.defineProperty(this, "password", { configurable: true, enumerable: false, writable: true, value: e.password }), this.database = e.database, this.host = e.host, this.port = e.port, this.namedQueries = {};
  };
  Y.Query = vo;
  kl.inherits(Y, xo);
  Y.prototype._errorAllQueries = function(r) {
    let e = a((t) => {
      y.nextTick(() => {
        t.native = this.native, t.handleError(r);
      });
    }, "enqueueError");
    this._hasActiveQuery() && (e(this._activeQuery), this._activeQuery = null), this._queryQueue.forEach(e), this._queryQueue.length = 0;
  };
  Y.prototype._connect = function(r) {
    var e = this;
    if (this._connecting) {
      y.nextTick(() => r(new Error("Client has already been connected. You cannot reuse a client.")));
      return;
    }
    this._connecting = true, this.connectionParameters.getLibpqConnectionString(function(t, n) {
      if (t) return r(t);
      e.native.connect(n, function(i) {
        if (i) return e.native.end(), r(i);
        e._connected = true, e.native.on("error", function(s) {
          e._queryable = false, e._errorAllQueries(s), e.emit("error", s);
        }), e.native.on("notification", function(s) {
          e.emit("notification", { channel: s.relname, payload: s.extra });
        }), e.emit("connect"), e._pulseQueryQueue(true), r();
      });
    });
  };
  Y.prototype.connect = function(r) {
    if (r) {
      this._connect(r);
      return;
    }
    return new this._Promise((e, t) => {
      this._connect((n) => {
        n ? t(n) : e();
      });
    });
  };
  Y.prototype.query = function(r, e, t) {
    var n, i, s, o, u;
    if (r == null) throw new TypeError("Client was passed a null or undefined query");
    if (typeof r.submit == "function") s = r.query_timeout || this.connectionParameters.query_timeout, i = n = r, typeof e == "function" && (r.callback = e);
    else if (s = this.connectionParameters.query_timeout, n = new vo(r, e, t), !n.callback) {
      let c, l;
      i = new this._Promise((f, m) => {
        c = f, l = m;
      }), n.callback = (f, m) => f ? l(f) : c(m);
    }
    return s && (u = n.callback, o = setTimeout(() => {
      var c = new Error(
        "Query read timeout"
      );
      y.nextTick(() => {
        n.handleError(c, this.connection);
      }), u(c), n.callback = () => {
      };
      var l = this._queryQueue.indexOf(n);
      l > -1 && this._queryQueue.splice(l, 1), this._pulseQueryQueue();
    }, s), n.callback = (c, l) => {
      clearTimeout(o), u(c, l);
    }), this._queryable ? this._ending ? (n.native = this.native, y.nextTick(() => {
      n.handleError(
        new Error("Client was closed and is not queryable")
      );
    }), i) : (this._queryQueue.push(n), this._pulseQueryQueue(), i) : (n.native = this.native, y.nextTick(() => {
      n.handleError(new Error("Client has encountered a connection error and is not queryable"));
    }), i);
  };
  Y.prototype.end = function(r) {
    var e = this;
    this._ending = true, this._connected || this.once("connect", this.end.bind(this, r));
    var t;
    return r || (t = new this._Promise(function(n, i) {
      r = a((s) => s ? i(s) : n(), "cb");
    })), this.native.end(function() {
      e._errorAllQueries(new Error("Connection terminated")), y.nextTick(() => {
        e.emit("end"), r && r();
      });
    }), t;
  };
  Y.prototype._hasActiveQuery = function() {
    return this._activeQuery && this._activeQuery.state !== "error" && this._activeQuery.state !== "end";
  };
  Y.prototype._pulseQueryQueue = function(r) {
    if (this._connected && !this._hasActiveQuery()) {
      var e = this._queryQueue.shift();
      if (!e) {
        r || this.emit("drain");
        return;
      }
      this._activeQuery = e, e.submit(this);
      var t = this;
      e.once("_done", function() {
        t._pulseQueryQueue();
      });
    }
  };
  Y.prototype.cancel = function(r) {
    this._activeQuery === r ? this.native.cancel(function() {
    }) : this._queryQueue.indexOf(r) !== -1 && this._queryQueue.splice(this._queryQueue.indexOf(r), 1);
  };
  Y.prototype.ref = function() {
  };
  Y.prototype.unref = function() {
  };
  Y.prototype.setTypeParser = function(r, e, t) {
    return this._types.setTypeParser(
      r,
      e,
      t
    );
  };
  Y.prototype.getTypeParser = function(r, e) {
    return this._types.getTypeParser(r, e);
  };
});
var Fn = T((sd, Ao) => {
  "use strict";
  h();
  Ao.exports = Eo();
});
var ot = T((ad, at) => {
  "use strict";
  h();
  var Ul = uo(), Dl = tt(), Ql = An(), ql = ho(), { DatabaseError: Nl } = vn(), Wl = a(
    (r) => {
      var e;
      return e = class extends ql {
        constructor(n) {
          super(n, r);
        }
      }, a(e, "BoundPool"), e;
    },
    "poolFactory"
  ), Mn = a(
    function(r) {
      this.defaults = Dl, this.Client = r, this.Query = this.Client.Query, this.Pool = Wl(this.Client), this._pools = [], this.Connection = Ql, this.types = Je(), this.DatabaseError = Nl;
    },
    "PG"
  );
  typeof y.env.NODE_PG_FORCE_NATIVE < "u" ? at.exports = new Mn(Fn()) : (at.exports = new Mn(Ul), Object.defineProperty(at.exports, "native", {
    configurable: true,
    enumerable: false,
    get() {
      var r = null;
      try {
        r = new Mn(Fn());
      } catch (e) {
        if (e.code !== "MODULE_NOT_FOUND") throw e;
      }
      return Object.defineProperty(at.exports, "native", { value: r }), r;
    }
  }));
});
h();
h();
h();
var da = Object.defineProperty;
var ya = Object.defineProperties;
var ma = Object.getOwnPropertyDescriptors;
var oi = Object.getOwnPropertySymbols;
var ga = Object.prototype.hasOwnProperty;
var wa = Object.prototype.propertyIsEnumerable;
var ai = a(
  (r, e, t) => e in r ? da(r, e, { enumerable: true, configurable: true, writable: true, value: t }) : r[e] = t,
  "__defNormalProp"
);
var ba = a((r, e) => {
  for (var t in e || (e = {})) ga.call(e, t) && ai(r, t, e[t]);
  if (oi) for (var t of oi(e)) wa.call(e, t) && ai(r, t, e[t]);
  return r;
}, "__spreadValues");
var xa = a((r, e) => ya(r, ma(e)), "__spreadProps");
var va = 1008e3;
var ui = new Uint8Array(
  new Uint16Array([258]).buffer
)[0] === 2;
var Sa = new TextDecoder();
var Yt = new TextEncoder();
var pt = Yt.encode("0123456789abcdef");
var dt = Yt.encode("0123456789ABCDEF");
var Ea = Yt.encode("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/");
var ci = Ea.slice();
ci[62] = 45;
ci[63] = 95;
var He;
var yt;
function Aa(r, { alphabet: e, scratchArr: t } = {}) {
  if (!He) if (He = new Uint16Array(256), yt = new Uint16Array(256), ui) for (let S = 0; S < 256; S++) He[S] = pt[S & 15] << 8 | pt[S >>> 4], yt[S] = dt[S & 15] << 8 | dt[S >>> 4];
  else for (let S = 0; S < 256; S++) He[S] = pt[S & 15] | pt[S >>> 4] << 8, yt[S] = dt[S & 15] | dt[S >>> 4] << 8;
  r.byteOffset % 4 !== 0 && (r = new Uint8Array(r));
  let n = r.length, i = n >>> 1, s = n >>> 2, o = t || new Uint16Array(n), u = new Uint32Array(
    r.buffer,
    r.byteOffset,
    s
  ), c = new Uint32Array(o.buffer, o.byteOffset, i), l = e === "upper" ? yt : He, f = 0, m = 0, g;
  if (ui)
    for (; f < s; ) g = u[f++], c[m++] = l[g >>> 8 & 255] << 16 | l[g & 255], c[m++] = l[g >>> 24] << 16 | l[g >>> 16 & 255];
  else for (; f < s; )
    g = u[f++], c[m++] = l[g >>> 24] << 16 | l[g >>> 16 & 255], c[m++] = l[g >>> 8 & 255] << 16 | l[g & 255];
  for (f <<= 2; f < n; ) o[f] = l[r[f++]];
  return Sa.decode(o.subarray(0, n));
}
a(Aa, "_toHex");
function Ca(r, e = {}) {
  let t = "", n = r.length, i = va >>> 1, s = Math.ceil(n / i), o = new Uint16Array(s > 1 ? i : n), u = xa(ba({}, e), { scratchArr: o });
  for (let c = 0; c < s; c++) {
    let l = c * i, f = l + i;
    t += Aa(r.subarray(l, f), u);
  }
  return t;
}
a(Ca, "_toHexChunked");
function li(r, e = {}) {
  return e.alphabet !== "upper" && typeof r.toHex == "function" ? r.toHex() : Ca(r, e);
}
a(li, "toHex");
h();
h();
var Zt = class Zt2 {
  constructor(e, t, n) {
    E(this, "execute", e);
    E(this, "queryData", t);
    E(this, "opts", n);
  }
  then(e, t) {
    return this.execute(this.queryData, this.opts).then(e, t);
  }
  catch(e) {
    return this.execute(
      this.queryData,
      this.opts
    ).catch(e);
  }
  finally(e) {
    return this.execute(this.queryData, this.opts).finally(e);
  }
};
a(Zt, "NeonQueryPromise");
var xe = Zt;
var mt = class mt2 {
  constructor(e, t) {
    E(this, "strings", e);
    E(this, "values", t);
  }
  toParameterizedQuery(e = {
    query: "",
    params: []
  }) {
    let { strings: t, values: n } = this;
    for (let i = 0, s = t.length; i < s; i++) if (e.query += t[i], i < n.length) {
      let o = n[i];
      if (o instanceof $e) e.query += o.sql;
      else if (o instanceof xe) if (o.queryData instanceof mt2) o.queryData.toParameterizedQuery(e);
      else {
        if (o.queryData.params?.length) throw new Error("This query is not composable");
        e.query += o.queryData.query;
      }
      else {
        let { params: u } = e;
        u.push(o), e.query += "$" + u.length, (o instanceof d || ArrayBuffer.isView(o)) && (e.query += "::bytea");
      }
    }
    return e;
  }
};
a(mt, "SqlTemplate");
var je = mt;
var Jt = class Jt2 {
  constructor(e) {
    E(this, "sql", e);
  }
};
a(Jt, "UnsafeRawSql");
var $e = Jt;
h();
function gt() {
  typeof window < "u" && typeof document < "u" && typeof console < "u" && typeof console.warn == "function" && console.warn(`          
        ************************************************************
        *                                                          *
        *  WARNING: Running SQL directly from the browser can have *
        *  security implications. Even if your database is         *
        *  protected by Row-Level Security (RLS), use it at your   *
        *  own risk. This approach is great for fast prototyping,  *
        *  but ensure proper safeguards are in place to prevent    *
        *  misuse or execution of expensive SQL queries by your    *
        *  end users.                                              *
        *                                                          *
        *  If you've assessed the risks, suppress this message     *
        *  using the disableWarningInBrowsers configuration        *
        *  parameter.                                              *
        *                                                          *
        ************************************************************`);
}
a(gt, "warnIfBrowser");
h();
h();
var wt = class wt2 extends Error {
  constructor(t) {
    super(t);
    E(this, "name", "NeonDbError");
    E(this, "severity");
    E(this, "code");
    E(this, "detail");
    E(this, "hint");
    E(this, "position");
    E(this, "internalPosition");
    E(
      this,
      "internalQuery"
    );
    E(this, "where");
    E(this, "schema");
    E(this, "table");
    E(this, "column");
    E(this, "dataType");
    E(this, "constraint");
    E(this, "file");
    E(this, "line");
    E(this, "routine");
    E(this, "sourceError");
    "captureStackTrace" in Error && typeof Error.captureStackTrace == "function" && Error.captureStackTrace(this, wt2);
  }
};
a(
  wt,
  "NeonDbError"
);
var N = wt;
var fi = ["severity", "code", "detail", "hint", "position", "internalPosition", "internalQuery", "where", "schema", "table", "column", "dataType", "constraint", "file", "line", "routine"];
function hi(r, e) {
  let t, n;
  try {
    t = new URL(r).protocol, n = new URL("http:" + r.slice(t.length));
  } catch {
    throw new N(
      `Database connection string provided to neon() is not a valid URL (connection string: ${r})`
    );
  }
  let {
    username: i,
    hostname: s,
    pathname: o
  } = n;
  if (t !== "postgres:" && t !== "postgresql:" || e && (!i || !s || s === "-" || !o || o === "/")) throw new N(
    "Wrong URL scheme or missing user, host or database in connection parameters"
  );
  return n;
}
a(hi, "URLFromPgConnectionString");
function _a2(r) {
  return "postgresql:" + r.href.slice(r.protocol.length);
}
a(_a2, "pgConnectionStringFromURL");
var Ta = ["connectionString", "user", "username", "password", "host", "hostname", "port", "database"];
var Ia = { database: "pathname", user: "username", host: "hostname" };
function pi(...r) {
  let e = {};
  for (let t of r) e = t.connectionString !== void 0 ? t : { ...e, ...t };
  return e;
}
a(pi, "mergeConnectionParams");
async function di(r = "postgresql://-", e = {}, t = {}) {
  if (e.connectionString !== void 0 && (r = e.connectionString), typeof r == "function" && (r = await r()), typeof r != "string") throw new N("Connection string must be a string or a function resolving to one");
  if (e.user !== void 0 && e.username !== void 0) throw new N("Please specify one only of user and username");
  if (e.host !== void 0 && e.hostname !== void 0) throw new N("Please specify one only of host and hostname");
  let n = hi(r, false);
  await Promise.all(Ta.map(async (u) => {
    if (u === "connectionString") return;
    let c = e[u];
    if (typeof c == "function" && (c = await c()), c === void 0) return;
    if (typeof c != "string" && !(u === "port" && typeof c == "number")) {
      let f = u === "port" ? " or a number" : "";
      throw new N(`Connection parameter "${u}" must be a string${f} or a function resolving to one`);
    }
    let l = Ia[u] ?? u;
    n[l] = c;
  }));
  let { searchParams: i } = n;
  for (let u in t) i.has(u) || i.append(u, t[u]);
  let s = _a2(n), o = hi(s, true);
  return { resolvedConnectionString: s, resolvedURL: o };
}
a(di, "resolveConnectionParams");
Ge();
h();
var vt = "pkg:npm/%40neondatabase/serverless@1.2.2";
var ps = we(_t());
var ds = we(rt());
var cs = "transaction() expects an array of queries, or a function returning an array of queries";
function Wu(r) {
  return r instanceof d ? "\\x" + li(r) : r;
}
a(Wu, "encodeBuffersAsBytea");
function ls(r) {
  return typeof r != "string" ? r : String.prototype.toWellFormed ? r.toWellFormed() : r.replace(
    /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDBFF]|[\uDC00-\uDFFF]/g,
    (e) => e.length === 2 ? e : "\uFFFD"
  );
}
a(ls, "stringToWellFormed");
function fs5(r) {
  let { query: e, params: t } = r instanceof je ? r.toParameterizedQuery() : r;
  return { query: ls(e), params: t.map((n) => Wu(ls((0, ds.prepareValue)(n)))) };
}
a(
  fs5,
  "prepareQuery"
);
function ys(r, e = {}) {
  typeof r != "string" && (e = r ?? {}, r = void 0);
  let {
    arrayMode: t,
    fullResults: n,
    fetchOptions: i,
    isolationLevel: s,
    readOnly: o,
    deferrable: u,
    authToken: c,
    disableWarningInBrowsers: l
  } = e;
  function f(g, ...w) {
    if (!(Array.isArray(g) && Array.isArray(g.raw) && Array.isArray(w))) throw new Error('This function can now be called only as a tagged-template function: sql`SELECT ${value}`, not sql("SELECT $1", [value], options). For a conventional function call with value placeholders ($1, $2, etc.), use sql.query("SELECT $1", [value], options).');
    return new xe(m, new je(g, w));
  }
  a(f, "templateFn"), f.query = (g, w, S) => new xe(
    m,
    { query: g, params: w ?? [] },
    S
  ), f.unsafe = (g) => new $e(g), f.transaction = async (g, w) => {
    if (typeof g == "function" && (g = g(f)), !Array.isArray(g)) throw new Error(cs);
    g.forEach((Q) => {
      if (!(Q instanceof xe)) throw new Error(cs);
    });
    let S = g.map((Q) => Q.queryData), k = g.map((Q) => Q.opts ?? {});
    return m(S, k, w);
  };
  async function m(g, w, S) {
    let {
      fetchEndpoint: k,
      fetchFunction: Q
    } = de, he = Array.isArray(g) ? { queries: g.map((G) => fs5(G)) } : fs5(g), I = i ?? {}, C = t ?? false, re = n ?? false, ne = s, j = o, oe = u;
    S !== void 0 && (S.fetchOptions !== void 0 && (I = { ...I, ...S.fetchOptions }), S.arrayMode !== void 0 && (C = S.arrayMode), S.fullResults !== void 0 && (re = S.fullResults), S.isolationLevel !== void 0 && (ne = S.isolationLevel), S.readOnly !== void 0 && (j = S.readOnly), S.deferrable !== void 0 && (oe = S.deferrable)), w !== void 0 && !Array.isArray(
      w
    ) && w.fetchOptions !== void 0 && (I = { ...I, ...w.fetchOptions });
    let ae = c;
    !Array.isArray(w) && w?.authToken !== void 0 && (ae = w.authToken);
    let me = pi(e, S ?? {}, Array.isArray(w) || !w ? {} : w), { resolvedConnectionString: R, resolvedURL: $ } = await di(
      r,
      me,
      { application_name: vt }
    ), Ee = typeof k == "function" ? k($.hostname, $.port, { jwtAuth: ae !== void 0 }) : k, ue = {
      "Neon-Connection-String": R,
      "Neon-Raw-Text-Output": "true",
      "Neon-Array-Mode": "true"
    }, Te = await Hu(ae);
    Te && (ue.Authorization = `Bearer ${Te}`), Array.isArray(g) && (ne !== void 0 && (ue["Neon-Batch-Isolation-Level"] = ne), j !== void 0 && (ue["Neon-Batch-Read-Only"] = String(j)), oe !== void 0 && (ue["Neon-Batch-Deferrable"] = String(
      oe
    ))), l || de.disableWarningInBrowsers || gt();
    let ce;
    try {
      ce = await (Q ?? fetch)(Ee, { method: "POST", body: JSON.stringify(he), headers: ue, ...I });
    } catch (G) {
      let q = new N(`Error connecting to database: ${G}`);
      throw q.sourceError = G, q;
    }
    if (ce.ok) {
      let G = await ce.json();
      if (Array.isArray(g)) {
        let q = G.results;
        if (!Array.isArray(q)) throw new N(
          "Neon internal error: unexpected result format"
        );
        return q.map((ge, J) => {
          let ie = w[J] ?? {}, Qt = ie.arrayMode ?? C, Po = ie.fullResults ?? re;
          return hs(ge, { arrayMode: Qt, fullResults: Po, types: ie.types });
        });
      } else {
        let q = w ?? {}, ge = q.arrayMode ?? C, J = q.fullResults ?? re;
        return hs(G, { arrayMode: ge, fullResults: J, types: q.types });
      }
    } else {
      let { status: G } = ce;
      if (G === 400) {
        let q = await ce.json(), ge = new N(q.message);
        for (let J of fi) ge[J] = q[J] ?? void 0;
        throw ge;
      } else {
        let q = await ce.text();
        throw new N(`Server error (HTTP status ${G}): ${q}`);
      }
    }
  }
  return a(
    m,
    "execute"
  ), f;
}
a(ys, "neon");
function hs(r, { arrayMode: e, fullResults: t, types: n }) {
  let i = new ps.default(
    n
  ), s = r.fields.map((c) => c.name), o = r.fields.map((c) => i.getTypeParser(c.dataTypeID)), u = e === true ? r.rows.map((c) => c.map((l, f) => l === null ? null : o[f](l))) : r.rows.map((c) => Object.fromEntries(c.map((l, f) => [s[f], l === null ? null : o[f](l)])));
  return t ? (r.viaNeonFetch = true, r.rowAsArray = e, r.rows = u, r._parsers = o, r._types = i, r) : u;
}
a(hs, "processQueryResult");
async function Hu(r) {
  if (typeof r == "string") return r;
  if (typeof r == "function") try {
    return await Promise.resolve(r());
  } catch (e) {
    let t = new N("Error getting auth token.");
    throw e instanceof Error && (t = new N(`Error getting auth token: ${e.message}`)), t;
  }
}
a(Hu, "getAuthToken");
h();
h();
var _o = we(ot());
h();
var Co = we(ot());
var kn = class kn2 extends Co.Client {
  constructor(t) {
    let n = typeof t == "string" ? { connectionString: t } : {
      ...t,
      ...t && "password" in t ? { password: t.password } : {}
    };
    super({ fallback_application_name: vt, ...n });
    E(this, "config", t);
  }
  get neonConfig() {
    return this.connection.stream;
  }
  connect(t) {
    let { neonConfig: n } = this;
    n.forceDisablePgSSL && (this.ssl = this.connection.ssl = false), this.ssl && n.useSecureWebSocket && console.warn("SSL is enabled for both Postgres (e.g. ?sslmode=require in the connection string + forceDisablePgSSL = false) and the WebSocket tunnel (useSecureWebSocket = true). Double encryption will increase latency and CPU usage. It may be appropriate to disable SSL in the Postgres connection parameters or set forceDisablePgSSL = true.");
    let i = typeof this.config != "string" && this.config?.host !== void 0 || typeof this.config != "string" && this.config?.connectionString !== void 0 || y.env.PGHOST !== void 0, s = y.env.USER ?? y.env.USERNAME;
    if (!i && this.host === "localhost" && this.user === s && this.database === s && this.password === null) throw new Error(`No database host or connection string was set, and key parameters have default values (host: localhost, user: ${s}, db: ${s}, password: null). Is an environment variable missing? Alternatively, if you intended to connect with these parameters, please set the host to 'localhost' explicitly.`);
    let o = super.connect(
      t
    ), u = n.pipelineTLS && this.ssl, c = n.pipelineConnect === "password";
    if (!u && !n.pipelineConnect) return o;
    let l = this.connection;
    if (u && l.on("connect", () => l.stream.emit("data", "S")), c) {
      l.removeAllListeners("authenticationCleartextPassword"), l.removeAllListeners("readyForQuery"), l.once("readyForQuery", () => l.on("readyForQuery", this._handleReadyForQuery.bind(this)));
      let f = this.password, m = Promise.resolve(typeof f == "function" ? f() : f), g = this.ssl ? "sslconnect" : "connect";
      l.on(g, () => {
        this.neonConfig.disableWarningInBrowsers || gt(), m.then((w) => {
          this.password = w, this._handleAuthCleartextPassword(), this._handleReadyForQuery();
        }).catch(
          (w) => l.emit("error", w)
        );
      });
    }
    return o;
  }
  async _handleAuthSASLContinue(t) {
    if (typeof crypto > "u" || crypto.subtle === void 0 || crypto.subtle.importKey === void 0) throw new Error("Cannot use SASL auth when `crypto.subtle` is not defined");
    let n = crypto.subtle, i = this.saslSession, s = this.password, o = t.data;
    if (i.message !== "SASLInitialResponse" || typeof s != "string" || typeof o != "string") throw new Error("SASL: protocol error");
    let u = Object.fromEntries(o.split(",").map((J) => {
      if (!/^.=/.test(J)) throw new Error("SASL: Invalid attribute pair entry");
      let ie = J[0], Qt = J.substring(2);
      return [ie, Qt];
    })), c = u.r, l = u.s, f = u.i;
    if (!c || !/^[!-+--~]+$/.test(c))
      throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: nonce missing/unprintable");
    if (!l || !/^(?:[a-zA-Z0-9+/]{4})*(?:[a-zA-Z0-9+/]{2}==|[a-zA-Z0-9+/]{3}=)?$/.test(l)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: salt missing/not base64");
    if (!f || !/^[1-9][0-9]*$/.test(f)) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: missing/invalid iteration count");
    if (!c.startsWith(
      i.clientNonce
    )) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce does not start with client nonce");
    if (c.length === i.clientNonce.length) throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce is too short");
    let m = parseInt(f, 10), g = d.from(l, "base64"), w = new TextEncoder(), S = w.encode(s), k = await n.importKey("raw", S, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]), Q = new Uint8Array(await n.sign("HMAC", k, d.concat([g, d.from([0, 0, 0, 1])]))), he = Q;
    for (var I = 0; I < m - 1; I++) Q = new Uint8Array(await n.sign("HMAC", k, Q)), he = d.from(he.map((J, ie) => he[ie] ^ Q[ie]));
    let C = he, re = await n.importKey("raw", C, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]), ne = new Uint8Array(await n.sign("HMAC", re, w.encode("Client Key"))), j = await n.digest("SHA-256", ne), oe = "n=*,r=" + i.clientNonce, ae = "r=" + c + ",s=" + l + ",i=" + m, me = "c=biws,r=" + c, R = oe + "," + ae + "," + me, $ = await n.importKey("raw", j, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]);
    var Ee = new Uint8Array(await n.sign("HMAC", $, w.encode(R))), ue = d.from(ne.map((J, ie) => ne[ie] ^ Ee[ie])), Te = ue.toString("base64");
    let ce = await n.importKey("raw", C, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]), G = await n.sign("HMAC", ce, w.encode("Server Key")), q = await n.importKey("raw", G, { name: "HMAC", hash: { name: "SHA-256" } }, false, ["sign"]);
    var ge = d.from(await n.sign("HMAC", q, w.encode(R)));
    i.message = "SASLResponse", i.serverSignature = ge.toString("base64"), i.response = me + ",p=" + Te, this.connection.sendSCRAMClientFinalMessage(
      this.saslSession.response
    );
  }
};
a(kn, "NeonClient");
var ut = kn;
Ge();
var To = we(Lt());
var Hl = ["options", "application_name", "fallback_application_name", "replication", "statement_timeout", "lock_timeout", "idle_in_transaction_session_timeout", "query_timeout"];
var Un = class Un2 extends _o.Pool {
  constructor() {
    super(...arguments);
    E(this, "Client", ut);
    E(this, "hasFetchUnsupportedListeners", false);
    E(this, "addListener", this.on);
  }
  on(t, n) {
    return t !== "error" && (this.hasFetchUnsupportedListeners = true), super.on(t, n);
  }
  query(t, n, i) {
    if (!de.poolQueryViaFetch || this.hasFetchUnsupportedListeners || typeof t == "function") return super.query(
      t,
      n,
      i
    );
    let s;
    try {
      s = new To.default(this.options);
    } catch {
      return super.query(t, n, i);
    }
    if (Hl.some((c) => s[c]))
      return super.query(t, n, i);
    typeof n == "function" && (i = n, n = void 0);
    let o = a(async () => {
      let c = encodeURIComponent, l = encodeURI, f = `postgresql://${c(s.user)}@${c(s.host)}/${l(s.database)}`;
      return ys(f, { password: s.password ?? void 0, fullResults: true, arrayMode: t.rowMode === "array" }).query(typeof t == "string" ? t : t.text, n ?? t.values ?? [], { types: t.types ?? this.options?.types });
    }, "queryViaFetch"), u = new this.Promise((c) => c(o()));
    if (i) {
      u.then(
        (c) => i(void 0, c),
        (c) => i(c)
      );
      return;
    }
    return u;
  }
};
a(Un, "NeonPool");
Ge();
var ct = we(ot());
h();
var Io = we(Ir());
function jl(r) {
  return Object.entries(r).reduce((t, [n, i]) => (i != null && (t[n] = i), t), /* @__PURE__ */ Object.create(null));
}
a(jl, "toConnectionOptions");
function $l(r) {
  return Object.entries(r).reduce((t, [n, i]) => {
    if (n === "ssl") {
      let s = i;
      typeof s == "boolean" && (t[n] = s), typeof s == "object" && (t[n] = jl(s));
    } else if (i != null) if (n === "port") {
      if (i !== "") {
        let s = parseInt(i, 10);
        if (isNaN(s)) throw new Error(`Invalid ${n}: ${i}`);
        t[n] = s;
      }
    } else t[n] = i;
    return t;
  }, /* @__PURE__ */ Object.create(null));
}
a($l, "toClientConfig");
function Gl(r) {
  return $l((0, Io.parse)(r));
}
a(
  Gl,
  "parseIntoClientConfig"
);
var export_DatabaseError = ct.DatabaseError;
var export_defaults = ct.defaults;
var export_escapeIdentifier = ct.escapeIdentifier;
var export_escapeLiteral = ct.escapeLiteral;
var export_types = ct.types;

// apps/server/src/db.ts
var connectionString = () => process.env.DATABASE_URL?.trim() ?? "";
var dbEnabled = () => connectionString().length > 0;
var DOC_TABLES = ["projects", "sheets", "transcripts"];
function table(name) {
  const found = DOC_TABLES.find((candidate) => candidate === name);
  if (!found) throw new Error(`unknown document table: ${name}`);
  return found;
}
function client() {
  const url = connectionString();
  if (!url) throw new Error("DATABASE_URL is not set");
  return ys(url);
}
var schemaReady = null;
function ensureDbSchema() {
  if (!dbEnabled()) return Promise.resolve();
  if (!schemaReady) {
    const sql = client();
    schemaReady = (async () => {
      await sql.query(
        `create table if not exists projects (
           project_id text primary key,
           data jsonb not null,
           updated_at timestamptz not null default now()
         )`
      );
      await sql.query(
        `create table if not exists sheets (
           project_id text primary key,
           data jsonb not null,
           updated_at timestamptz not null default now()
         )`
      );
      await sql.query(
        `create table if not exists transcripts (
           project_id text primary key,
           data jsonb not null,
           updated_at timestamptz not null default now()
         )`
      );
      await sql.query(
        `create table if not exists settings (
           key text primary key,
           data jsonb not null,
           updated_at timestamptz not null default now()
         )`
      );
      await sql.query(
        `create table if not exists renders (
           render_id text primary key,
           project_id text not null,
           status text not null,
           scenes_code text,
           path text,
           duration_sec double precision,
           bytes bigint,
           log text,
           created_at timestamptz not null default now(),
           updated_at timestamptz not null default now()
         )`
      );
      await sql.query(
        `create table if not exists pack_files (
           pack_id text not null,
           path text not null,
           mime text not null,
           data text not null,
           bytes bigint not null,
           primary key (pack_id, path)
         )`
      );
      await sql.query(
        `create table if not exists sources (
           project_id text not null,
           kind text not null,
           filename text not null,
           mime text not null,
           data text not null,
           bytes bigint not null,
           added_at timestamptz not null default now(),
           primary key (project_id, kind)
         )`
      );
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}
async function dbGetDoc(name, projectId) {
  await ensureDbSchema();
  const rows = await client().query(`select data from ${table(name)} where project_id = $1 limit 1`, [
    projectId
  ]);
  const row = rows[0];
  return row ? row.data ?? null : null;
}
async function dbPutDoc(name, projectId, data) {
  await ensureDbSchema();
  await client().query(
    `insert into ${table(name)} (project_id, data, updated_at) values ($1, $2::jsonb, now())
     on conflict (project_id) do update set data = excluded.data, updated_at = now()`,
    [projectId, JSON.stringify(data)]
  );
}
async function dbDeleteDoc(name, projectId) {
  await ensureDbSchema();
  await client().query(`delete from ${table(name)} where project_id = $1`, [projectId]);
}
async function dbListDocs(name) {
  await ensureDbSchema();
  const rows = await client().query(`select project_id, data from ${table(name)}`);
  return rows.map((row) => ({ project_id: String(row.project_id), data: row.data }));
}
async function dbPutSource(projectId, row) {
  await ensureDbSchema();
  await client().query(
    `insert into sources (project_id, kind, filename, mime, data, bytes, added_at)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (project_id, kind) do update set
       filename = excluded.filename, mime = excluded.mime, data = excluded.data,
       bytes = excluded.bytes, added_at = excluded.added_at`,
    [projectId, row.kind, row.filename, row.mime, row.data, row.bytes, row.added_at]
  );
}
async function dbGetSource(projectId, kind) {
  await ensureDbSchema();
  const rows = await client().query(
    `select kind, filename, mime, data, bytes, added_at from sources where project_id = $1 and kind = $2 limit 1`,
    [projectId, kind]
  );
  const row = rows[0];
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
  await ensureDbSchema();
  await client().query(`delete from sources where project_id = $1`, [projectId]);
}
async function dbGetSetting(key) {
  await ensureDbSchema();
  const rows = await client().query(`select data from settings where key = $1 limit 1`, [key]);
  return rows[0] ? rows[0].data ?? null : null;
}
async function dbPutSetting(key, data) {
  await ensureDbSchema();
  await client().query(
    `insert into settings (key, data, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set data = excluded.data, updated_at = now()`,
    [key, JSON.stringify(data)]
  );
}
async function dbPutPackFile(row) {
  await ensureDbSchema();
  await client().query(
    `insert into pack_files (pack_id, path, mime, data, bytes) values ($1, $2, $3, $4, $5)
     on conflict (pack_id, path) do update set
       mime = excluded.mime, data = excluded.data, bytes = excluded.bytes`,
    [row.pack_id, row.path, row.mime, row.data, row.bytes]
  );
}
async function dbListPackIds() {
  await ensureDbSchema();
  const rows = await client().query(`select distinct pack_id from pack_files order by pack_id`);
  return rows.map((row) => String(row.pack_id));
}
async function dbListPackFiles(packId) {
  await ensureDbSchema();
  const rows = await client().query(`select pack_id, path, mime, data, bytes from pack_files where pack_id = $1`, [
    packId
  ]);
  return rows.map((row) => ({
    pack_id: String(row.pack_id),
    path: String(row.path),
    mime: String(row.mime),
    data: String(row.data),
    bytes: Number(row.bytes)
  }));
}
async function dbPutRender(row) {
  await ensureDbSchema();
  await client().query(
    `insert into renders (render_id, project_id, status, scenes_code, path, duration_sec, bytes, log, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, now())
     on conflict (render_id) do update set
       status = excluded.status, path = excluded.path, duration_sec = excluded.duration_sec,
       bytes = excluded.bytes, log = excluded.log, updated_at = now()`,
    [row.render_id, row.project_id, row.status, row.scenes_code, row.path, row.duration_sec, row.bytes, row.log]
  );
}
async function dbListRenders(projectId) {
  await ensureDbSchema();
  const rows = await client().query(
    `select render_id, project_id, status, scenes_code, path, duration_sec, bytes, log, created_at, updated_at
     from renders where project_id = $1 order by created_at desc limit 20`,
    [projectId]
  );
  return rows.map((row) => ({
    render_id: String(row.render_id),
    project_id: String(row.project_id),
    status: row.status,
    scenes_code: row.scenes_code ?? null,
    path: row.path ?? null,
    duration_sec: row.duration_sec === null ? null : Number(row.duration_sec),
    bytes: row.bytes === null ? null : Number(row.bytes),
    log: row.log ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  }));
}

// apps/server/src/store.ts
var T_PROJECTS = "projects";
var T_SHEETS = "sheets";
var T_TRANSCRIPTS = "transcripts";
var T_SETTINGS = "studio";
async function saveMeta(meta) {
  if (dbEnabled()) {
    await dbPutDoc(T_PROJECTS, meta.id, meta);
    return;
  }
  await writeJson(path7.join(projectPath(meta.id), META), meta);
}
var META = "project.json";
var SHEET = "sheet/director-sheet.json";
var projectPath = (id) => path7.join(projectsDir(), id);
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
    return metas.map((row) => ({ ...row.data, sceneCount: counts.get(row.project_id) ?? 0 })).sort((a2, b3) => b3.updatedAt.localeCompare(a2.updatedAt));
  }
  await ensureDataDirs();
  const entries = await fs6.readdir(projectsDir(), { withFileTypes: true });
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
  return projects.sort((a2, b3) => b3.updatedAt.localeCompare(a2.updatedAt));
}
async function getProject(id) {
  try {
    if (dbEnabled()) {
      const meta = await dbGetDoc(T_PROJECTS, id);
      if (meta) return meta;
      throw new Error("missing");
    }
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
  if (!dbEnabled()) {
    const dir = projectPath(id);
    for (const sub of ["source", "sheet", "renders", "exports", "work"]) {
      await fs6.mkdir(path7.join(dir, sub), { recursive: true });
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
  const safeName = path7.basename(filename).replace(/[^\w.\-\u0600-\u06FF]+/g, "-");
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
    const dir = path7.join(projectPath(id), "source");
    await fs6.mkdir(dir, { recursive: true });
    await fs6.writeFile(path7.join(dir, `${kind}-${safeName}`), bytes);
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
    return await readJson(path7.join(projectPath(id), SHEET));
  } catch {
    return null;
  }
}
async function readSheet(id) {
  const sheet = await readSheetOrNull(id);
  if (!sheet) throw new HttpError(404, "this project has no director sheet yet");
  return sheet;
}
async function writeSheet(id, sheet) {
  const meta = await getProject(id);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const next = { ...sheet, updatedAt: now };
  if (dbEnabled()) await dbPutDoc(T_SHEETS, id, next);
  else await writeJson(path7.join(projectPath(id), SHEET), next);
  const status = meta.status === "draft" ? "sheet_ready" : meta.status;
  await saveMeta({ ...meta, sheetVersion: next.version, status, updatedAt: now });
  return next;
}
var TRANSCRIPT = "work/transcript.json";
async function readTranscript(id) {
  if (dbEnabled()) return dbGetDoc(T_TRANSCRIPTS, id);
  try {
    return await readJson(path7.join(projectPath(id), TRANSCRIPT));
  } catch {
    return null;
  }
}
async function writeTranscript(id, value) {
  if (dbEnabled()) await dbPutDoc(T_TRANSCRIPTS, id, value);
  else await writeJson(path7.join(projectPath(id), TRANSCRIPT), value);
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
var mimeFor = (name) => MIME_BY_EXT[path7.extname(name).toLowerCase()] ?? "application/octet-stream";
async function readSource(id, kind) {
  if (dbEnabled()) {
    const row = await dbGetSource(id, kind);
    if (!row) return null;
    return { bytes: Buffer.from(row.data, "base64"), mime: row.mime || mimeFor(row.filename), filename: row.filename };
  }
  const file = await sourcePath(id, kind);
  if (!file) return null;
  return { bytes: await fs6.readFile(file), mime: mimeFor(file), filename: path7.basename(file) };
}
async function sourcePath(id, kind) {
  const dir = path7.join(projectPath(id), "source");
  try {
    const files = await fs6.readdir(dir);
    const match = files.find((name) => name.startsWith(`${kind}-`));
    return match ? path7.join(dir, match) : null;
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

// apps/server/src/pack-sync.ts
import { promises as fs7 } from "node:fs";
import path8 from "node:path";
var SKIP_DIRS = /* @__PURE__ */ new Set([".git", "node_modules"]);
async function walk(root, relative = "") {
  const dir = path8.join(root, relative);
  const entries = await fs7.readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const next = relative ? path8.join(relative, entry.name) : entry.name;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      files.push(...await walk(root, next));
    } else if (entry.isFile()) {
      files.push(next);
    }
  }
  return files;
}
async function mirrorPack(packId) {
  if (!dbEnabled()) return;
  const dir = path8.join(config.packsDir, packId);
  const files = await walk(dir);
  for (const relative of files) {
    const bytes = await fs7.readFile(path8.join(dir, relative)).catch(() => null);
    if (!bytes) continue;
    await dbPutPackFile({
      pack_id: packId,
      path: relative.split(path8.sep).join("/"),
      mime: mimeFor(relative),
      data: bytes.toString("base64"),
      bytes: bytes.length
    });
  }
}
async function restorePack(packId) {
  if (!dbEnabled()) return false;
  const rows = await dbListPackFiles(packId);
  if (rows.length === 0) return false;
  const dir = path8.join(config.packsDir, packId);
  for (const row of rows) {
    const target = path8.join(dir, row.path);
    await fs7.mkdir(path8.dirname(target), { recursive: true });
    await fs7.writeFile(target, Buffer.from(row.data, "base64"));
  }
  return true;
}
var hydration = null;
function hydratePacks() {
  if (!dbEnabled()) return Promise.resolve();
  if (!hydration) {
    hydration = (async () => {
      const ids = await dbListPackIds();
      for (const id of ids) {
        const manifest = path8.join(config.packsDir, id, "pack.json");
        const present = await fs7.stat(manifest).then(() => true).catch(() => false);
        if (!present) await restorePack(id);
      }
    })().catch((error) => {
      hydration = null;
      console.error("pack hydration failed:", error);
    });
  }
  return hydration;
}

// apps/server/src/routes/packs.ts
function registerPackRoutes(router2) {
  router2.get("/api/packs", async ({ send }) => {
    const packs = await listPacks(config.packsDir);
    send(200, {
      packs: packs.map(({ dir, ...rest }) => rest)
    });
  });
  router2.get("/api/packs/:id", async ({ params, send }) => {
    const pack = await loadPack(path9.join(config.packsDir, params.id ?? ""));
    const { dir, ...rest } = pack;
    send(200, rest);
  });
  router2.delete("/api/packs/:id", async ({ params, send }) => {
    const id = params.id ?? "";
    if (!id) throw new HttpError(400, "\u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u062D\u0632\u0645\u0629 \u0645\u0637\u0644\u0648\u0628");
    const projects = await listProjects();
    const used = projects.filter((project) => project.packId === id);
    if (used.length > 0) {
      throw new HttpError(409, `\u0627\u0644\u062D\u0632\u0645\u0629 \u0645\u0633\u062A\u062E\u062F\u0645\u0629 \u0641\u064A ${used.length} \u0645\u0634\u0631\u0648\u0639 \u2014 \u063A\u064A\u0651\u0631 \u062D\u0632\u0645\u062A\u0647\u0627 \u0623\u0648\u0644\u0627\u064B`);
    }
    await fs8.rm(path9.join(config.packsDir, id), { recursive: true, force: true });
    send(200, { deleted: true });
  });
  router2.get("/api/packs/:id/file", async ({ params, query, res }) => {
    const relative = query.get("path") ?? "";
    const packDir = path9.join(config.packsDir, params.id ?? "");
    const file = resolveInside(packDir, relative);
    const bytes = await fs8.readFile(file).catch(() => null);
    if (!bytes) throw new HttpError(404, "\u0645\u0644\u0641 \u0627\u0644\u062D\u0632\u0645\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
    const type = relative.endsWith(".otf") ? "font/otf" : relative.endsWith(".ttf") ? "font/ttf" : relative.endsWith(".woff2") ? "font/woff2" : relative.endsWith(".woff") ? "font/woff" : relative.endsWith(".mp3") ? "audio/mpeg" : relative.endsWith(".js") ? "text/javascript; charset=utf-8" : relative.endsWith(".md") ? "text/markdown; charset=utf-8" : "application/octet-stream";
    res.writeHead(200, { "content-type": type, "content-length": bytes.length, "cache-control": "public, max-age=600" });
    res.end(bytes);
  });
  router2.get("/api/packs/:id/archive", async ({ params, res }) => {
    const packDir = path9.join(config.packsDir, params.id ?? "");
    if (!await fs8.stat(packDir).catch(() => null)) throw new HttpError(404, "\u0627\u0644\u062D\u0632\u0645\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629");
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
    const staging = path9.join(config.dataDir, "tmp", `pack-${randomUUID2()}`);
    try {
      await extractZip(new Uint8Array(bytes), staging);
      const root = await findPackRoot(staging);
      const pack = await importPack(root, config.packsDir);
      await mirrorPack(pack.id);
      const { dir, ...rest } = pack;
      send(201, rest);
    } catch (error) {
      if (error instanceof PackError) {
        send(422, { error: error.message, issues: error.issues });
        return;
      }
      throw error;
    } finally {
      await fs8.rm(staging, { recursive: true, force: true });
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
    const hex2 = (value, fallback) => /^#[0-9a-fA-F]{6}$/.test(value ?? "") ? value.toLowerCase() : fallback;
    const colors = {
      accent: hex2(input.colors?.accent, "#3CA9FF"),
      paper: hex2(input.colors?.paper, "#FFFFFF"),
      ink: hex2(input.colors?.ink, "#0B0F14")
    };
    const heroPx = Math.min(canvas.width * 0.2, Math.max(canvas.width * 0.04, Math.round(input.heroPx ?? canvas.width * 0.088)));
    const entrySec = Math.min(2, Math.max(0.05, Number(input.entrySec ?? 0.3)));
    const id = `studio-${randomUUID2().slice(0, 8)}`;
    const dir = path9.join(config.packsDir, id);
    const specPath = `styles/${id}.md`;
    const constantsPath = `styles/${id}.constants.js`;
    const safeName = (value) => path9.basename(value ?? "").replace(/[^\w.\-]+/g, "-").replace(/^-+/, "") || "asset.bin";
    const fonts = [];
    const sfx = [];
    await fs8.mkdir(path9.join(dir, "styles"), { recursive: true });
    await fs8.mkdir(path9.join(dir, "fonts"), { recursive: true });
    await fs8.mkdir(path9.join(dir, "assets", "sfx"), { recursive: true });
    for (const font of input.fonts ?? []) {
      if (!font.data) continue;
      const filename = safeName(font.filename);
      if (!/\.(otf|ttf|woff2?)$/i.test(filename)) continue;
      await fs8.writeFile(path9.join(dir, "fonts", filename), Buffer.from(font.data, "base64"));
      fonts.push(`fonts/${filename}`);
    }
    for (const effect of input.sfx ?? []) {
      if (!effect.data) continue;
      const filename = safeName(effect.filename);
      if (!/\.(mp3|wav|m4a|ogg)$/i.test(filename)) continue;
      await fs8.writeFile(path9.join(dir, "assets", "sfx", filename), Buffer.from(effect.data, "base64"));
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
    await fs8.writeFile(path9.join(dir, constantsPath), constants);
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
    await fs8.writeFile(path9.join(dir, specPath), spec);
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
    await fs8.writeFile(path9.join(dir, "pack.json"), `${JSON.stringify(manifest, null, 2)}
`);
    await mirrorPack(id);
    const pack = await loadPack(dir);
    const { dir: _dir, ...rest } = pack;
    send(201, rest);
  });
  router2.post("/api/packs/import", async ({ body, send }) => {
    const input = await body();
    if (!input.sourcePath) throw new HttpError(400, "sourcePath is required");
    try {
      const pack = await importPack(input.sourcePath, config.packsDir);
      await mirrorPack(pack.id);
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
import path10 from "node:path";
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
    const pack = await loadPack(path10.join(config.packsDir, project.packId));
    const mode = (query.get("mode") ?? "proof") === "full" ? "full" : "proof";
    const sheet = await readSheetOrNull(id);
    const durationSec = sheet?.scenes.at(-1)?.endSec ?? config.proofDefaultSeconds;
    const plan = buildRenderPlan({
      pack,
      project,
      mode,
      runDir: path10.join(projectDir(id), "work", "run"),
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
import path11 from "node:path";
import { promises as fs9 } from "node:fs";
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
    const pack = await loadPack(path11.join(config.packsDir, project.packId));
    const constantsFile = path11.join(pack.dir, pack.style.constantsPath);
    const constantsSource = await fs9.readFile(constantsFile, "utf8").catch(() => "");
    const palette = extractPalette(constantsSource);
    const durationSec = transcript.words.at(-1)?.endSec ?? 0;
    try {
      const sheet = await generateSheet(model, {
        words: transcript.words,
        transcript: transcript.transcript,
        durationSec,
        pack,
        palette: palette.length > 0 ? palette : ["#3CA9FF", "#0078D6", "#005BA3"],
        sfxFiles: pack.assets.sfx.map((file) => path11.basename(file))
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
          models: ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-3.8-flash"],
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

// apps/server/src/routes/worker.ts
import { randomUUID as randomUUID3 } from "node:crypto";
import path12 from "node:path";
import { promises as fs10 } from "node:fs";
var REPO = process.env.GITHUB_REPO ?? "mediantechsol/median-studio";
var WORKFLOW_BRANCH = process.env.RENDERS_BRANCH ?? "renders";
function githubToken() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) throw new HttpError(412, "GITHUB_TOKEN \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637 \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645");
  return token;
}
function modelConfig2(ctx) {
  const headerKey = ctx.req.headers["x-model-key"];
  const apiKey = typeof headerKey === "string" && headerKey.trim() || process.env.GEMINI_API_KEY || "";
  if (!apiKey) throw new HttpError(412, "\u0644\u0627 \u064A\u0648\u062C\u062F \u0645\u0641\u062A\u0627\u062D \u0646\u0645\u0648\u0630\u062C. \u0623\u0636\u0650\u0641\u0647 \u0645\u0646 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u2190 \u0627\u0644\u0646\u0645\u0627\u0630\u062C.");
  const headerModel = ctx.req.headers["x-model-name"];
  const model = typeof headerModel === "string" && headerModel.trim() || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  return { apiKey, model };
}
async function publishedUrl(renderId) {
  const response = await fetch(`https://api.github.com/repos/${REPO}/contents/renders/${renderId}.mp4?ref=${WORKFLOW_BRANCH}`, {
    headers: { authorization: `Bearer ${githubToken()}`, accept: "application/vnd.github+json" }
  });
  if (response.status === 404) return null;
  if (!response.ok) return null;
  const payload = await response.json();
  return payload.download_url ?? null;
}
async function sceneInput(project, sheet) {
  const pack = await loadPack(path12.join(config.packsDir, project.packId));
  const read = async (relative) => {
    const bytes = await fs10.readFile(path12.join(config.packsDir, project.packId, relative)).catch(() => null);
    return bytes ? bytes.toString("utf8") : "";
  };
  return {
    sheet,
    specSource: await read(pack.style.specPath),
    constantsSource: await read(pack.style.constantsPath),
    motionLibSource: pack.engine.motionLibPath ? await read(pack.engine.motionLibPath) : void 0,
    canvas: project.canvas
  };
}
function registerWorkerRoutes(router2) {
  router2.post("/api/projects/:id/render", async (ctx) => {
    const { params, send } = ctx;
    const id = params.id ?? "";
    if (!dbEnabled()) throw new HttpError(503, "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637\u0629\u060C \u0641\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0633\u062C\u064A\u0644 \u0645\u0647\u0645\u0629 \u0631\u0646\u062F\u0631");
    const project = await getProject(id);
    const sheet = await readSheet(id);
    const source = await readSource(id, "voiceover");
    if (!source) throw new HttpError(409, "\u0627\u0631\u0641\u0639 \u0627\u0644\u062A\u0639\u0644\u064A\u0642 \u0627\u0644\u0635\u0648\u062A\u064A \u0623\u0648\u0644\u0627\u064B");
    const endSec = sheet.scenes.reduce((last, scene) => Math.max(last, scene.endSec), 0);
    const renderId = randomUUID3();
    const audioUrl = `${process.env.PUBLIC_ORIGIN ?? "https://median-studio-sepia.vercel.app"}/api/projects/${id}/source/voiceover`;
    const row = {
      render_id: renderId,
      project_id: id,
      status: "queued",
      scenes_code: null,
      path: null,
      duration_sec: endSec,
      bytes: null,
      log: null,
      created_at: (/* @__PURE__ */ new Date()).toISOString(),
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    await dbPutRender(row);
    const dispatch = await fetch(`https://api.github.com/repos/${REPO}/dispatches`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${githubToken()}`,
        accept: "application/vnd.github+json",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        event_type: "render-reel",
        client_payload: {
          renderId,
          projectId: id,
          packId: project.packId,
          studioOrigin: process.env.PUBLIC_ORIGIN ?? "https://median-studio-sepia.vercel.app",
          audioUrl,
          durationSec: endSec,
          width: project.canvas.width,
          height: project.canvas.height,
          fps: project.canvas.fps
        }
      })
    });
    if (!dispatch.ok) {
      const detail = await dispatch.text();
      await dbPutRender({ ...row, status: "failed", log: `dispatch ${dispatch.status}: ${detail.slice(0, 400)}` });
      throw new HttpError(502, `\u062A\u0639\u0630\u0651\u0631 \u0625\u0637\u0644\u0627\u0642 \u0627\u0644\u0639\u0627\u0645\u0644: ${dispatch.status}`);
    }
    send(201, { renderId, status: "queued", durationSec: endSec });
  });
  router2.post("/api/projects/:id/plan", async (ctx) => {
    const { params, send } = ctx;
    const id = params.id ?? "";
    const project = await getProject(id);
    const sheet = await readSheet(id);
    const input = await sceneInput(project, sheet);
    const plan = await planScenes(modelConfig2(ctx), input);
    send(200, plan);
  });
  router2.post("/api/projects/:id/scene", async (ctx) => {
    const { params, body, send } = ctx;
    const id = params.id ?? "";
    const request = await body();
    const index = Number(request.index ?? 0);
    if (!Number.isFinite(index) || index <= 0) throw new HttpError(400, "index \u0645\u0637\u0644\u0648\u0628");
    if (!request.plan) throw new HttpError(400, "plan \u0645\u0637\u0644\u0648\u0628");
    const project = await getProject(id);
    const sheet = await readSheet(id);
    const input = await sceneInput(project, sheet);
    const code = await writeSceneBlock(modelConfig2(ctx), input, index, request.plan, request.neighbours ?? "");
    const check = validateSceneCode(`(function(){const tl=gsap.timeline();window.__tl=tl;
${code}
window.__seek=function(){};window.__duration=1;window.__ready=true;})();`);
    if (!check.ok) throw new HttpError(422, check.issues.join("\u061B "));
    send(200, { index, code });
  });
  router2.get("/api/projects/:id/renders", async ({ params, send }) => {
    const id = params.id ?? "";
    if (!dbEnabled()) {
      send(200, { renders: [] });
      return;
    }
    const rows = await dbListRenders(id);
    const refreshed = [];
    for (const row of rows) {
      if (row.status === "queued" || row.status === "rendering") {
        const url = await publishedUrl(row.render_id).catch(() => null);
        if (url) {
          const next = { ...row, status: "ready", path: url };
          await dbPutRender(next);
          refreshed.push(next);
          continue;
        }
      }
      refreshed.push(row);
    }
    send(200, { renders: refreshed.map(({ scenes_code: _code, ...rest }) => rest) });
  });
}

// apps/server/src/routes/style.ts
import path13 from "node:path";
import { promises as fs11 } from "node:fs";
import { randomUUID as randomUUID4 } from "node:crypto";
function hex(value, fallback) {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;
}
function pickInk(palette, paper) {
  const luminance = (color) => {
    const channels = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16) / 255);
    return channels.reduce((total, value) => total + value, 0) / 3;
  };
  const paperLuma = luminance(paper);
  const candidates = palette.filter((color) => color !== paper);
  const best = candidates.sort((a2, b3) => Math.abs(luminance(b3) - paperLuma) - Math.abs(luminance(a2) - paperLuma))[0];
  return best ?? (paperLuma > 0.5 ? "#0b0f14" : "#ffffff");
}
function num(value, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
function styleFile(name, m, read) {
  const segments = m.segments.length > 0 ? m.segments : [{ startSec: 0, endSec: m.durationSec }];
  const rows = segments.map((segment, index) => {
    const next = segments[index + 1];
    const delivery = next ? next.startSec - segment.endSec > 0.02 ? "\u0630\u0648\u0628\u0627\u0646" : "\u0642\u0637\u0639 \u062D\u0627\u062F" : "\u062B\u0628\u0627\u062A \u062E\u062A\u0627\u0645\u064A";
    const duration = Math.max(0, segment.endSec - segment.startSec);
    const paper = segment.background ?? m.background;
    return `| ${index + 1} | ${segment.startSec.toFixed(2)}\u2013${segment.endSec.toFixed(2)} | ${duration.toFixed(2)} | ${paper} | ${delivery} |`;
  }).join("\n");
  return `# \u0633\u062A\u0627\u064A\u0644 ${name}

> \u0645\u0642\u0627\u0633 \u0628\u0627\u0644\u0643\u0648\u062F \u0645\u0646 \u0641\u064A\u0644\u0645 \u0645\u0631\u062C\u0639\u064A\u060C \u062B\u0645 \u0642\u0631\u0623\u0647 \u0627\u0644\u0646\u0645\u0648\u0630\u062C \u0641\u064A\u0645\u0627 \u0644\u0627 \u064A\u064F\u0642\u0627\u0633. \u0643\u0644 \u0631\u0642\u0645 \u0647\u0646\u0627 \u0645\u0642\u0627\u0633\u061B \u0643\u0644 \u0648\u0635\u0641 \u0647\u0646\u0627 \u0645\u0642\u0631\u0648\u0621 \u0645\u0646 \u0625\u0637\u0627\u0631\u0627\u062A.
> \u0642\u064A\u0633 \u0628\u0627\u0644\u0643\u0648\u062F: \u0627\u0644\u0642\u0637\u0639\u0627\u062A \u0648\u0623\u0646\u0648\u0627\u0639\u0647\u0627\u060C \u0627\u0644\u062D\u0631\u0643\u0629 \u0648\u0627\u0644\u0633\u0643\u0648\u0646\u060C \u0627\u0644\u0644\u0648\u062D\u0629 \u0648\u0627\u0644\u062E\u0644\u0641\u064A\u0629\u060C \u0633\u0637\u062D \u0627\u0644\u0623\u062C\u0633\u0627\u0645. \u0642\u0631\u0623\u0647 \u0627\u0644\u0646\u0645\u0648\u0630\u062C: \u0627\u0644\u0646\u0635\u0648\u0635\u060C \u0639\u0627\u0626\u0644\u0627\u062A \u0627\u0644\u0641\u064A\u0632\u064A\u0627\u0621\u060C \u0637\u0627\u0628\u0639 \u0627\u0644\u0635\u0648\u062A. \u0627\u0644\u0635\u0648\u062A \u0644\u0645 \u064A\u064F\u062D\u0644\u064E\u0651\u0644 \u0628\u0627\u0644\u0643\u0648\u062F \u0641\u064A \u0647\u0630\u0647 \u0627\u0644\u0646\u0633\u062E\u0629.

## \u0661. \u0627\u0644\u062E\u0631\u064A\u0637\u0629 \u0627\u0644\u0632\u0645\u0646\u064A\u0629
| # | \u0627\u0644\u0632\u0645\u0646 (\u062B) | \u0627\u0644\u0645\u062F\u0629 (\u062B) | \u0627\u0644\u062E\u0644\u0641\u064A\u0629 | \u0627\u0644\u062A\u0633\u0644\u064A\u0645 \u0644\u0644\u062A\u0627\u0644\u064A |
| :-- | :-- | :-- | :-- | :-- |
${rows}

## \u0662. \u0627\u0644\u0648\u0631\u0642 \u0648\u0627\u0644\u0634\u0628\u0643\u0629
- \u062E\u0644\u0641\u064A\u0629 \u0627\u0644\u0645\u0631\u062C\u0639: ${m.background} (\u0627\u0644\u0623\u0643\u062B\u0631 \u0645\u0633\u0627\u062D\u0629\u064B \u0641\u064A \u0627\u0644\u0625\u0637\u0627\u0631\u0627\u062A \u0627\u0644\u0645\u0642\u0627\u0633\u0629).
- \u0627\u0644\u0644\u0648\u062D\u0629 \u0627\u0644\u0645\u0642\u0627\u0633\u0629: ${m.palette.slice(0, 6).join(" \xB7 ")}.
- \u0646\u0633\u0628\u0629 \u0627\u0644\u0633\u0637\u062D \u0627\u0644\u0645\u0633\u0637\u0651\u062D: ${(m.flatRatio * 100).toFixed(0)}% \u0645\u0646 \u0627\u0644\u0628\u0643\u0633\u0644\u0627\u062A \u0628\u0644\u0627 \u0639\u0645\u0642 \u0645\u062D\u0644\u064A.
- \u0627\u0644\u0645\u0631\u062C\u0639 ${m.width}\xD7${m.height} \u0628\u0645\u062F\u0629 ${m.durationSec.toFixed(2)} \u062B\u0627\u0646\u064A\u0629.

## \u0663. \u0627\u0644\u0646\u0635\u0648\u0635
${read.text}

## \u0664. \u0639\u0627\u0626\u0644\u0627\u062A \u0627\u0644\u0641\u064A\u0632\u064A\u0627\u0621
${read.physics.map((family, index) => `${index + 1}. ${family}`).join("\n")}

## \u0665. \u0627\u0644\u0623\u0644\u0648\u0627\u0646
| \u0627\u0644\u062F\u0648\u0631 | \u0627\u0644\u0643\u0648\u062F | \u0627\u0644\u0645\u0642\u0637\u0639 |
| :-- | :-- | :-- |
| \u062E\u0644\u0641\u064A\u0629 | ${m.background} | \u0643\u0644 \u0627\u0644\u0645\u0642\u0627\u0637\u0639 |
| \u0644\u0648\u0646 \u0642\u0648\u064A \u0648\u0627\u062D\u062F | ${m.strong} | \u0627\u0644\u0645\u0642\u0637\u0639 \u0627\u0644\u0623\u0648\u0644 \u0648\u0645\u0627 \u064A\u0639\u0627\u062F\u0644\u0647 |
${m.palette.filter((color) => color !== m.background && color !== m.strong).slice(0, 4).map((color) => `| \u0645\u0633\u0627\u0646\u062F | ${color} | \u0645\u062A\u0641\u0631\u0651\u0642 |`).join("\n")}

## \u0666. \u0627\u0644\u0635\u0648\u062A
${read.audio}

## \u0667. \u0627\u0644\u062A\u0633\u0644\u064A\u0645 \u0648\u0627\u0644\u0627\u0646\u062A\u0642\u0627\u0644
- \u0642\u0637\u0639 \u062D\u0627\u062F: ${m.cutCount} \xB7 \u0630\u0648\u0628\u0627\u0646: ${m.dissolveCount} \xB7 \u062A\u0639\u062A\u064A\u0645: ${m.fadeCount}.
- ${read.delivery}
- ${read.transitions}

`;
}
function registerStyleRoutes(router2) {
  router2.post("/api/projects/:id/style/extract", async (ctx) => {
    const project = await getProject(ctx.params.id ?? "");
    const body = await ctx.body();
    const result = await extractStylePack(ctx, body, project.packId);
    ctx.send(201, result);
  });
  router2.post("/api/style/extract", async (ctx) => {
    const body = await ctx.body();
    const baseId = body.basePackId?.trim();
    const base = baseId || (await listPacks(config.packsDir))[0]?.id;
    if (!base) throw new HttpError(409, "\u0644\u0627 \u062A\u0648\u062C\u062F \u062D\u0632\u0645\u0629 \u0623\u0633\u0627\u0633 \u2014 \u0627\u0633\u062A\u0648\u0631\u062F \u062D\u0632\u0645\u0629 \u0623\u0648\u0644\u0627\u064B");
    const result = await extractStylePack(ctx, body, base);
    ctx.send(201, result);
  });
}
async function extractStylePack(ctx, body, projectPackId) {
  const raw = body.measurement;
  if (!raw || typeof raw !== "object") throw new HttpError(400, "\u0644\u0627 \u062A\u0648\u062C\u062F \u0642\u064A\u0627\u0633\u0627\u062A \u2014 \u0634\u063A\u0651\u0644 \u0627\u0644\u062A\u062D\u0644\u064A\u0644 \u0645\u0646 \u0627\u0644\u0648\u0627\u062C\u0647\u0629");
  const measurement = {
    durationSec: num(raw.durationSec, 0),
    width: Math.round(num(raw.width, 1080)),
    height: Math.round(num(raw.height, 1920)),
    cutCount: Math.round(num(raw.cutCount, 0)),
    dissolveCount: Math.round(num(raw.dissolveCount, 0)),
    fadeCount: Math.round(num(raw.fadeCount, 0)),
    staticRatio: num(raw.staticRatio, 0),
    movingPixelRatio: num(raw.movingPixelRatio, 0),
    motionEnergy: num(raw.motionEnergy, 0),
    palette: Array.isArray(raw.palette) ? raw.palette.filter((c) => typeof c === "string").slice(0, 8) : [],
    background: hex(raw.background, "#0b0f14"),
    strong: hex(raw.strong, "#3ca9ff"),
    flatRatio: num(raw.flatRatio, 0),
    specularRatio: num(raw.specularRatio, 0),
    objectVerdict: raw.objectVerdict === "flat" || raw.objectVerdict === "real3d" ? raw.objectVerdict : "gradient-gloss",
    segments: Array.isArray(raw.segments) ? raw.segments.filter((s) => Boolean(s) && typeof s.startSec === "number" && typeof s.endSec === "number").slice(0, 40).map((s) => ({ startSec: s.startSec, endSec: s.endSec, background: hex(s.background, hex(raw.background, "#0b0f14")) })) : []
  };
  if (measurement.durationSec <= 0) throw new HttpError(400, "\u0642\u064A\u0627\u0633\u0627\u062A \u0627\u0644\u0645\u0631\u062C\u0639 \u0646\u0627\u0642\u0635\u0629 (\u0627\u0644\u0645\u062F\u0629 \u0635\u0641\u0631)");
  const frames = (body.frames ?? []).filter((frame) => frame && typeof frame.data === "string").slice(0, 9);
  if (frames.length === 0) throw new HttpError(400, "\u0644\u0627 \u0625\u0637\u0627\u0631\u0627\u062A \u0645\u0631\u0633\u0644\u0629 \u0645\u0646 \u0627\u0644\u0645\u0631\u062C\u0639");
  const apiKey = String(ctx.req.headers["x-model-key"] ?? "").trim() || process.env.GEMINI_API_KEY || "";
  if (!apiKey) throw new HttpError(412, "\u0644\u0627 \u064A\u0648\u062C\u062F \u0645\u0641\u062A\u0627\u062D \u0646\u0645\u0648\u0630\u062C. \u0623\u0636\u0650\u0641\u0647 \u0645\u0646 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u2190 \u0627\u0644\u0646\u0645\u0627\u0630\u062C.");
  const model = String(ctx.req.headers["x-model-name"] ?? "").trim() || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  let read;
  try {
    read = await readReferenceStyle({ apiKey, model }, measurement, frames);
  } catch (error) {
    if (error instanceof ModelError) throw new HttpError(502, `\u062A\u0639\u0630\u0651\u0631\u062A \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0633\u062A\u0627\u064A\u0644: ${error.message}`);
    throw error;
  }
  const baseId = body.basePackId?.trim() || projectPackId;
  const baseDir = path13.join(config.packsDir, baseId);
  const base = await loadPack(baseDir).catch(() => {
    throw new HttpError(409, `\u0627\u0644\u062D\u0632\u0645\u0629 \u0627\u0644\u0623\u0633\u0627\u0633 ${baseId} \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629 \u2014 \u0627\u0633\u062A\u0648\u0631\u062F \u062D\u0632\u0645\u0629 \u0623\u0648\u0644\u0627\u064B`);
  });
  const styleId = `ref-${randomUUID4().slice(0, 8)}`;
  const dir = path13.join(config.packsDir, styleId);
  await fs11.cp(baseDir, dir, { recursive: true });
  await fs11.mkdir(path13.join(dir, "styles"), { recursive: true });
  const name = (body.name ?? "").trim() || `\u0633\u062A\u0627\u064A\u0644 \u0645\u0646 \u0645\u0631\u062C\u0639 ${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}`;
  const specPath = `styles/${styleId}.md`;
  const constantsPath = `styles/${styleId}.constants.js`;
  await fs11.writeFile(path13.join(dir, specPath), styleFile(name, measurement, read));
  const heroPx = Math.round(Math.min(measurement.width * 0.2, Math.max(measurement.width * 0.04, measurement.width * 0.088)));
  const entrySec = Math.min(2, Math.max(0.05, measurement.segments.length > 0 ? 0.3 : 0.3));
  const constants = `// Generated by Median Studio \u2014 measured from a reference film.
window.STYLE = {
  styleName: ${JSON.stringify(name)},
  palette: {
    accent: ${JSON.stringify(measurement.strong)},
    paper: ${JSON.stringify(measurement.background)},
    ink: ${JSON.stringify(pickInk(measurement.palette, measurement.background))},
  },
  heroPx: ${heroPx},
  entrySecMin: ${entrySec},
  cutRatio: ${JSON.stringify({
    hard: measurement.cutCount,
    dissolve: measurement.dissolveCount,
    fade: measurement.fadeCount
  })},
  motion: ${JSON.stringify({
    movingPixelRatio: Number(measurement.movingPixelRatio.toFixed(3)),
    energy: Number(measurement.motionEnergy.toFixed(2)),
    staticRatio: Number(measurement.staticRatio.toFixed(3))
  })},
  objectCeiling: ${JSON.stringify(measurement.objectVerdict)},
};
`;
  await fs11.writeFile(path13.join(dir, constantsPath), constants);
  const manifest = {
    ...JSON.parse(await fs11.readFile(path13.join(baseDir, "pack.json"), "utf8")),
    formatVersion: 1,
    id: styleId,
    name,
    version: "1.0.0",
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    style: { name: styleId, specPath, constantsPath },
    canvas: {
      width: measurement.width,
      height: measurement.height,
      fps: base.canvas?.fps ?? 30
    },
    notes: `\u0633\u062A\u0627\u064A\u0644 \u0645\u0642\u0627\u0633 \u0645\u0646 \u0645\u0631\u062C\u0639 \u0628\u0635\u0631\u064A \u062F\u0627\u062E\u0644 \u0645\u064A\u062F\u064A\u0627\u0646 \u0633\u062A\u0648\u062F\u064A\u0648\u060C \u0639\u0644\u0649 \u0645\u0633\u0631\u062D \u0627\u0644\u062D\u0632\u0645\u0629 ${baseId}.`
  };
  await fs11.writeFile(path13.join(dir, "pack.json"), `${JSON.stringify(manifest, null, 2)}
`);
  await mirrorPack(styleId);
  const pack = await loadPack(dir);
  const { dir: _dir, ...rest } = pack;
  return { pack: rest, styleId, read };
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
import { promises as fs12 } from "node:fs";
import path14 from "node:path";
async function seedBundledPacks() {
  if (config.packsDir === config.bundledPacksDir) return;
  if (!await exists(config.bundledPacksDir)) return;
  await fs12.mkdir(config.packsDir, { recursive: true });
  const entries = await fs12.readdir(config.bundledPacksDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const target = path14.join(config.packsDir, entry.name);
    if (await exists(target)) continue;
    await fs12.cp(path14.join(config.bundledPacksDir, entry.name), target, { recursive: true, dereference: true });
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
registerWorkerRoutes(router);
registerStyleRoutes(router);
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
export {
  config,
  handler as default,
  router
};
/*! Bundled license information:

@neondatabase/serverless/index.mjs:
  (*! Bundled license information:
  
  ieee754/index.js:
    (*! ieee754. BSD-3-Clause License. Feross Aboukhadijeh <https://feross.org/opensource> *)
  
  buffer/index.js:
    (*!
     * The buffer module from node.js, for the browser.
     *
     * @author   Feross Aboukhadijeh <https://feross.org>
     * @license  MIT
     *)
  *)
*/
