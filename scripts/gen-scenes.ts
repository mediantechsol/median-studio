import { readFileSync } from "node:fs";
import { writeSceneCode, validateSceneCode } from "./packages/engine/src/scenes.js";
import type { DirectorSheet } from "./packages/schema/src/index.js";

const key = readFileSync("/home/sandbox/.vault/malio-synthetic-gemini-api-key-free-project-23f3c2/password", "utf8").trim();
const sheet = JSON.parse(readFileSync("/tmp/sheet-demo.json", "utf8")) as DirectorSheet;
const spec = readFileSync("packs/editorial-grid/styles/editorial-grid.md", "utf8");
const constants = [
  readFileSync("packs/editorial-grid/styles/editorial-grid.constants.js", "utf8"),
  readFileSync("packs/editorial-grid/engine/scenes.constants.js", "utf8"),
].join("\n");
const motion = readFileSync("packs/editorial-grid/engine/lib/motion-lib.js", "utf8");

const started = Date.now();
const result = await writeSceneCode(
  { apiKey: key, model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite" },
  { sheet, specSource: spec, constantsSource: constants, motionLibSource: motion, canvas: { width: 1080, height: 1920, fps: 30 } },
);
const check = validateSceneCode(result.code);
console.log(JSON.stringify({
  ms: Date.now() - started,
  bytes: result.code.length,
  durationSec: result.durationSec,
  ok: check.ok,
  issues: check.issues,
  head: result.code.slice(0, 300),
}, null, 2));
