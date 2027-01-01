/**
 * Renders one film on a GitHub runner: the pack's real stage, frame by frame.
 *
 * The payload (from repository_dispatch) carries the AI-written scene code, the
 * pack id, the audio URL and the canvas. The stage is served over HTTP because
 * the pack's page loads its own scripts and fonts by relative path.
 */
import { createServer } from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import puppeteer from "puppeteer-core";

const payload = JSON.parse(process.env.PAYLOAD ?? "{}");

/**
 * The publish step reads $PAYLOAD, but a step's env does not reach the next
 * step. Hand it over the way Actions expects: append to GITHUB_ENV, so the
 * step that pushes the MP4 sees the same payload this step rendered from.
 */
if (process.env.GITHUB_ENV) {
  const line = JSON.stringify(payload);
  if (!line.includes("\n")) await fs.appendFile(process.env.GITHUB_ENV, `PAYLOAD=${line}\n`);
}
const {
  renderId,
  projectId,
  packId,
  studioOrigin,
  scenesCode: providedScenes,
  audioUrl,
  width = 1080,
  height = 1920,
  fps = 30,
  from = 0,
  to = -1,
  durationSec = 0,
  sceneLimit = 0,
} = payload;

/**
 * The model key for the studio's plan/scene routes. On a device there is no
 * dispatch payload and no server environment to inherit, so the studio hands
 * the key down; CI keeps using the repository secret.
 */
const modelKey = process.env.MODEL_KEY || process.env.GEMINI_API_KEY || "";
const modelName = process.env.MODEL_NAME || process.env.GEMINI_MODEL || "";
const modelHeaders = modelKey
  ? { "x-model-key": modelKey, ...(modelName ? { "x-model-name": modelName } : {}) }
  : {};

/**
 * Progress the studio can draw. One line per update on stdout; the studio
 * parses these out of the log and never shows them as log text.
 */
const emit = (update) => console.log(`PROGRESS ${JSON.stringify(update)}`);

if (!renderId || !packId || (!providedScenes && !projectId)) {
  console.error("payload missing renderId/packId and either scenesCode or projectId");
  process.exit(2);
}

/**
 * The film's scene code. When the dispatch carries it, use it. Otherwise ask
 * the studio scene by scene: the generation is the slow part, and the studio's
 * function cannot hold a request open for a whole film.
 */
/**
 * A body that is empty or not JSON is a deploy rolling under us or a function
 * that hit its time limit, never a real answer. Say which, instead of letting
 * JSON.parse throw "Unexpected end of JSON input" with no context.
 */
async function readJson(response, label) {
  const text = await response.text();
  if (!text.trim()) throw new Error(`${label}: empty body (HTTP ${response.status}) — the function was redeployed or timed out`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${label}: not JSON (HTTP ${response.status}) ${text.slice(0, 160)}`);
  }
}

async function buildScenes() {
  if (providedScenes) return providedScenes;
  const origin = studioOrigin ?? "https://median-studio-sepia.vercel.app";
  // The plan is one long model call: retry it, because a deploy or a busy model
  // is a pause, not a reason to throw away the film.
  let plan = null;
  let planDetail = "";
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const planResponse = await fetch(`${origin}/api/projects/${projectId}/plan`, {
      method: "POST",
      headers: { "content-type": "application/json", ...modelHeaders },
      body: JSON.stringify({ limit: Number(sceneLimit) || 0 }),
    });
    if (planResponse.ok) {
      try {
        plan = await readJson(planResponse, "plan");
        break;
      } catch (error) {
        planDetail = error instanceof Error ? error.message : String(error);
      }
    } else {
      planDetail = `HTTP ${planResponse.status} ${(await planResponse.text()).slice(0, 160)}`;
    }
    console.log(`plan attempt ${attempt} failed: ${planDetail}`);
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 20000 * attempt));
  }
  if (!plan) throw new Error(`plan failed: ${planDetail}`);
  if (Number(sceneLimit) > 0) plan.scenes = plan.scenes.filter((item) => Number(item.index) <= Number(sceneLimit));
  if (plan.scenes.length === 0) throw new Error("الخطة رجعت بلا مشاهد داخل النطاق المطلوب");
  emit({ phase: "scenes", done: 0, total: plan.scenes.length });
  const blocks = [];
  const failed = [];
  for (const item of plan.scenes) {
    const neighbours = plan.scenes
      .filter((other) => other.index !== item.index && Math.abs(other.index - item.index) === 1)
      .map((other) => `#${other.index}: ${other.archetype}`)
      .join(" | ");
    // A busy model is a wait, not a dead film: retry this scene before failing.
    let response = null;
    let code = null;
    let detail = "";
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      response = await fetch(`${origin}/api/projects/${projectId}/scene`, {
        method: "POST",
        headers: { "content-type": "application/json", ...modelHeaders },
        body: JSON.stringify({ index: item.index, plan: item, neighbours }),
      });
      if (response.ok) {
        try {
          const parsed = await readJson(response, `scene ${item.index}`);
          code = parsed.code;
          break;
        } catch (error) {
          detail = error instanceof Error ? error.message : String(error);
          console.log(`scene ${item.index} attempt ${attempt} unreadable: ${detail}`);
          if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 15000 * attempt));
          continue;
        }
      }
      detail = await response.text();
      console.log(`scene ${item.index} attempt ${attempt} failed: ${detail.slice(0, 120)}`);
      if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 15000 * attempt));
    }
    if (!response || !response.ok || !code) {
      failed.push(`${item.index}: ${detail}`);
      continue;
    }
    blocks.push(code);
    console.log("scene", item.index, "written");
    emit({ phase: "scenes", done: blocks.length, total: plan.scenes.length });
  }
  if (failed.length > 0) throw new Error(`scenes failed: ${failed.join(" ; ")}`);
  const end = payload.durationSec;
  const starts = Object.fromEntries(plan.scenes.map((item) => [item.index, Number(item.startSec ?? 0)]));
  return [
    "(function () {",
    '  "use strict";',
    "  const tl = gsap.timeline({ paused: true });",
    "  window.__tl = tl;",
    ...blocks,
    `  const starts = ${JSON.stringify(starts)};`,
    "  Object.keys(starts).forEach(function (key) {",
    '    const fn = window["__SCENE_" + key];',
    '    if (typeof fn === "function") { try { fn(tl, starts[key], window.STYLE || {}, window.BRAND || {}); } catch (error) { console.warn("scene " + key + " failed", error); } }',
    "  });",
    "  window.__seek = function (t) { tl.time(t, false); };",
    `  window.__duration = ${Number(end) || 1};`,
    "  window.__ready = true;",
    "  tl.time(0, false);",
    "})();",
  ].join("\n");
}

const repo = process.cwd();
const packDir = path.join(repo, "packs", packId);
const outDir = path.join(repo, "out");
const framesDir = path.join(outDir, "frames");
await fs.rm(framesDir, { recursive: true, force: true });
await fs.mkdir(framesDir, { recursive: true });

// Each pack's stage loads its own scene file by a relative path. Read the page,
// find that script, and put the AI's file exactly where the stage expects it.
const scenesCode = await buildScenes();
const stageHtml = await fs.readFile(path.join(packDir, "engine", "page.html"), "utf8");
const scripts = [...stageHtml.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => match[1]);
const sceneScript = scripts.find((src) => /scenes?\.js$|scene.*\.js$/i.test(src) && !/lib\//.test(src));
if (!sceneScript) {
  console.error("no scene script found in the stage:", JSON.stringify(scripts));
  process.exit(3);
}
const scenePath = path.join(packDir, "engine", sceneScript);
await fs.mkdir(path.dirname(scenePath), { recursive: true });
await fs.writeFile(scenePath, scenesCode);
// A second scene file, when the pack has one, would append its own timeline.
for (const extra of scripts.filter((src) => /scenes2\.js$/i.test(src))) {
  await fs.rm(path.join(packDir, "engine", extra), { force: true });
}
console.log("scene file:", sceneScript);

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".otf": "font/otf", ".ttf": "font/ttf", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json" };

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const target = path.join(repo, decodeURIComponent(url.pathname));
  const bytes = await fs.readFile(target).catch(() => null);
  if (!bytes) {
    res.writeHead(404).end("not found");
    return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(target)] ?? "application/octet-stream" });
  res.end(bytes);
});
await new Promise((resolve) => server.listen(8791, "127.0.0.1", resolve));

emit({ phase: "stage", done: 0, total: 1 });
const chrome = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";
const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: "new",
  // --disable-dev-shm-usage matters on Android, where /dev/shm is tiny and
  // Chrome dies mid-render without it. Harmless everywhere else.
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none", "--disable-lcd-text"],
});
const page = await browser.newPage();
page.on("console", (message) => console.log("page:", message.text()));
page.on("pageerror", (error) => console.error("page error:", error.message));
await page.setViewport({ width, height, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:8791/packs/${packId}/engine/page.html`, { waitUntil: "networkidle0", timeout: 120000 });
await page.evaluate(() => document.fonts.ready);
try {
  await page.waitForFunction("window.__ready === true", { timeout: 30000 });
} catch (error) {
  // The scene file built a timeline but never announced it. Close it here so a
  // missing call costs a diagnostic line, not the whole render.
  const state = await page.evaluate(() => ({
    hasTimeline: typeof window.__tl === "object" && window.__tl !== null,
    hasSeek: typeof window.__seek === "function",
    scenes: ["scene1", "scene2", "scene3", "scene4", "scene5", "scene6", "scene7"].map(
      (id) => (document.getElementById(id)?.childElementCount ?? -1),
    ),
  }));
  console.error("stage never signalled ready:", JSON.stringify(state));
  if (state.hasTimeline) {
    // The scene file built a timeline but never exposed the seek contract.
    await page.evaluate((d) => {
      const tl = window.__tl;
      window.__seek = (t) => tl.time(t, false);
      window.__duration = d;
      window.__ready = true;
      tl.time(0, false);
    }, durationSec || 1);
  } else {
    throw error;
  }
}
await page.waitForFunction("window.__ready === true", { timeout: 15000 });
const duration = await page.evaluate(() => window.__duration);
const total = Math.round(fps * duration);
const last = to < 0 ? total : Math.min(to, total);

for (let i = from; i < last; i += 1) {
  await page.evaluate((t) => window.__seek(t), i / fps);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.screenshot({ path: path.join(framesDir, `f_${String(i).padStart(5, "0")}.png`), clip: { x: 0, y: 0, width, height } });
  if (i % 60 === 0) emit({ phase: "capture", done: i - from, total: Math.max(1, last - from) });
}
await browser.close();
server.close();

// Three frames from across the film. If nothing differs, the scenes are not
// driving the timeline: that is an empty film, and an empty film never ships.
const probe = [0, Math.floor(last / 2), Math.max(0, last - 1)]
  .map((i) => path.join(framesDir, `f_${String(i).padStart(5, "0")}.png`))
  .filter((file) => existsSync(file));
if (probe.length >= 2) {
  const digests = new Set(probe.map((file) => createHash("sha1").update(readFileSync(file)).digest("hex")));
  if (digests.size === 1) {
    throw new Error("الفيلم ساكن: الإطارات الأولى والوسطى والأخيرة متطابقة — المشاهد لا تحرّك الخط الزمني");
  }
}

// Audio: the film's voice-over, fetched from the studio.
const voPath = path.join(outDir, "vo.bin");
if (audioUrl) {
  const response = await fetch(audioUrl);
  if (!response.ok) throw new Error(`audio fetch failed: ${response.status}`);
  await fs.writeFile(voPath, Buffer.from(await response.arrayBuffer()));
}

const run = (args) =>
  new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args[0]} exited ${code}`))));
  });

// The runner image does not always carry ffmpeg on PATH; install it here so the
// job does not need a workflow edit (that file needs the workflows scope).
async function ensureFfmpeg() {
  const probe = await new Promise((resolve) => {
    const child = spawn("ffmpeg", ["-version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("exit", (code) => resolve(code === 0));
  });
  if (probe) return;
  console.log("ffmpeg missing, installing");
  await run(["sudo", "apt-get", "update", "-qq"]);
  await run(["sudo", "apt-get", "install", "-y", "-qq", "ffmpeg"]);
}

// On a phone (or any machine running the studio itself) the film belongs in the
// studio's data folder, not in a repo checkout that will be thrown away.
emit({ phase: "encode", done: 0, total: 1 });
const localOut = process.env.RENDER_OUT;
if (localOut) await fs.mkdir(localOut, { recursive: true });
const out = localOut ? path.join(localOut, `${renderId}.mp4`) : path.join(outDir, `${renderId}.mp4`);
const videoArgs = ["-y", "-framerate", String(fps), "-i", path.join(framesDir, "f_%05d.png")];
if (audioUrl) videoArgs.push("-i", voPath);
videoArgs.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium");
// The film is as long as the sheet says. -shortest would cut it to the
// voice-over, which is shorter than the film whenever the sheet has silence.
if (audioUrl) videoArgs.push("-c:a", "aac", "-b:a", "192k");
videoArgs.push("-t", String(duration));
videoArgs.push(out);
await ensureFfmpeg();
await run(["ffmpeg", ...videoArgs]);
console.log("rendered", out);
