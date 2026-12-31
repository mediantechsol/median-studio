import { readFileSync, writeFileSync } from "node:fs";
import { writeSceneCode, writeSceneCodePerScene, validateSceneCode } from "./packages/engine/src/scenes.js";
import type { DirectorSheet } from "./packages/schema/src/index.js";

const key = readFileSync("/home/sandbox/.vault/malio-synthetic-gemini-api-key-free-project-23f3c2/password", "utf8").trim();
const sheet = JSON.parse(readFileSync("/tmp/bench-sheet.json", "utf8")) as DirectorSheet;
const packId = process.argv[2] ?? "bariq-glossy";
const read = (p: string): string => readFileSync(`packs/${packId}/${p}`, "utf8");
const example = (() => {
  try {
    return read("engine/scenes.js").slice(0, 6000);
  } catch {
    return read("engine/reference/scenes.js").slice(0, 6000);
  }
})();

const input = {
  sheet,
  specSource: read(`styles/${packId}.md`),
  constantsSource: read(`styles/${packId}.constants.js`),
  motionLibSource: example,
  canvas: { width: 1080, height: 1920, fps: 30 },
};
const config = { apiKey: key, model: process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite" };

const started = Date.now();
const result = process.env.PER_SCENE === "1"
  ? await writeSceneCodePerScene(config, input, 5)
  : await writeSceneCode(config, input);
const check = validateSceneCode(result.code);
console.log(JSON.stringify({ ms: Date.now() - started, ok: check.ok, issues: check.issues, bytes: result.code.length, durationSec: result.durationSec }));
writeFileSync("/tmp/scenes-code.js", result.code);
writeFileSync("/tmp/payload.json", JSON.stringify({
  renderId: "local-test", packId, scenesCode: result.code,
  width: 1080, height: 1920, fps: 30, from: 0, to: Number(process.env.FRAMES ?? 90), durationSec: result.durationSec,
}));
