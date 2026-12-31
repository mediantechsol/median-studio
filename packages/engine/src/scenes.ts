/**
 * Scene code: the AI writes the animation for each video.
 *
 * A pack ships a stage (`engine/page.html` + GSAP) that expects one file to
 * build the master timeline and call `window.__finish(duration)`. The montage
 * skill writes that file by hand per film; here the model writes it from the
 * director sheet and the pack's own measured constants, so the output follows
 * the style rather than a fixed interpreter.
 */
import type { DirectorSheet } from "@median/schema";
import { ModelError } from "./ai.js";

export interface SceneCodeInput {
  sheet: DirectorSheet;
  /** The pack's measured spec, markdown. */
  specSource: string;
  /** The pack's constants module (`window.STYLE` / `window.BRAND` / `SCENE_CFG`). */
  constantsSource: string;
  /** Optional motion library API the stage exposes. */
  motionLibSource?: string;
  canvas: { width: number; height: number; fps: number };
}

export interface SceneCodeResult {
  code: string;
  /** Seconds the timeline claims, read from `__finish(...)`. */
  durationSec: number;
}

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

const SYSTEM = [
  "أنت مخرج موشن جرافيكس تنفيذي في ميديان ستوديو.",
  "تكتب ملف scenes.js واحداً يُحمَّل داخل مسرح الحزمة (HTML + GSAP) ويرسم الفيلم كاملاً.",
  "",
  "العقد الملزم:",
  "- الملف IIFE عادي (لا import ولا export ولا require).",
  "- يقرأ القيم من window.STYLE وwindow.BRAND وwindow.SCENE_CFG إن وُجدت، ولا يُثبّت أرقام الستايل يدوياً.",
  "- يبني خطاً زمنياً واحداً بـGSAP: const tl = gsap.timeline({paused:true}).",
  "- المسرح لا يوفّر أي دالة جاهزة: الملف نفسه يعرّف العقد في آخره، خارج أي شرط أو حدث:",
  "    window.__seek = function (t) { tl.time(t, false); };",
  "    window.__duration = <مدة الفيلم بالثواني>;",
  "    window.__ready = true;",
  "    tl.time(0, false);",
  "- لا تستدعِ window.__finish ولا تفترض وجودها، ولا تعتمد على DOMContentLoaded أو onload.",
  "- لا شبكة: ممنوع fetch أو XMLHttpRequest أو import() أو document.write أو eval.",
  "- لا صوت: الصوت يُخلط خارجياً. اكتب الصورة فقط.",
  "- كل مشهد في الورقة له كتلة واضحة تبدأ وتنتهي عند توقيته (startSec/endSec)؛ النص الظاهر يظهر بكلمة كلمة بتوقيت الكلمات إن وُجد.",
  "- استخدم عناصر حقيقية مرسومة بـDOM/SVG (أشكال، كروت، خطوط، دوائر) كما تفعل الحزمة، لا نصوص فقط.",
  "- الاتجاه RTL والعربية: النصوص العربية كما هي في الورقة، بلا ترجمة ولا تحويل.",
  "",
  "أعِد الكود فقط، بلا شرح، داخل كتلة كود واحدة تبدأ بـ js.",
].join("\n");

/** Deterministic syntax + contract check, run before anything is rendered. */
export function validateSceneCode(code: string): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!code.trim()) issues.push("الكود فارغ");
  for (const [name, pattern] of [
    ["window.__seek", /window\.__seek\s*=/],
    ["window.__duration", /window\.__duration\s*=/],
    ["window.__ready", /window\.__ready\s*=\s*true/],
  ] as Array<[string, RegExp]>) {
    if (!pattern.test(code)) issues.push(`لا يعرّف ${name}`);
  }
  if (/window\.__finish\s*\(/.test(code)) issues.push("يستدعي window.__finish وهي غير موجودة على المسرح");
  for (const banned of ["fetch(", "XMLHttpRequest", "import(", "document.write", "eval("]) {
    if (code.includes(banned)) issues.push(`يستخدم ${banned} وهو ممنوع`);
  }
  if (code.length > 400_000) issues.push("الكود أكبر من الحد");
  if (issues.length === 0) {
    try {
      // Compiles the source without running it: a syntax error is caught here.
      new Function(code);
    } catch (error) {
      issues.push(`خطأ نحوي: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { ok: issues.length === 0, issues };
}

function durationFromCode(code: string): number {
  const matches = [...code.matchAll(/window\.__duration\s*=\s*([0-9.]+)/g)];
  const last = matches.at(-1);
  const value = last ? Number(last[1]) : 0;
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function stripFence(text: string): string {
  const fenced = /```(?:js|javascript)?\s*\n([\s\S]*?)```/.exec(text);
  return (fenced?.[1] ?? text).trim();
}

async function generate(apiKey: string, model: string, prompt: string, temperature: number): Promise<string> {
  const url = `${ENDPOINT}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature, maxOutputTokens: 32768 },
    }),
  });
  const payload = (await response.json()) as {
    error?: { message?: string };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (!response.ok || payload.error) {
    throw new ModelError(payload.error?.message ?? `model call failed (${response.status})`, response.status);
  }
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  if (!text.trim()) throw new ModelError("النموذج أعاد إجابة فارغة");
  return text;
}

const endOfSheet = (sheet: DirectorSheet): number =>
  sheet.scenes.reduce((last, scene) => Math.max(last, scene.endSec), 0);

function promptFor(input: SceneCodeInput): string {
  const scenes = input.sheet.scenes
    .map(
      (scene) =>
        `#${scene.index} ${scene.startSec.toFixed(2)}–${scene.endSec.toFixed(2)}s | نص: ${JSON.stringify(scene.onScreenText)} | فكرة: ${scene.idea.object} / ${scene.idea.action} / ${scene.idea.result} | عناصر: ${scene.elements.map((el) => el.name).join(", ") || "اخترها"} | انتقال: ${scene.transition} | لون: ${scene.accentColor}`,
    )
    .join("\n");
  return `${SYSTEM}

## الحزمة
المقاس: ${input.canvas.width}×${input.canvas.height} عند ${input.canvas.fps} إطاراً.

### مواصفة الستايل
${input.specSource.slice(0, 12_000)}

### ثوابت الحزمة (window.STYLE / BRAND / SCENE_CFG)
\`\`\`js
${input.constantsSource.slice(0, 24_000)}
\`\`\`
${input.motionLibSource ? `\n### مكتبة الحركة المتاحة\n\`\`\`js\n${input.motionLibSource.slice(0, 12_000)}\n\`\`\`\n` : ""}
## ورقة الإخراج (${input.sheet.scenes.length} مشهداً، تنتهي عند ${endOfSheet(input.sheet).toFixed(2)}s)
${scenes}

اكتب scenes.js الآن.`;
}

/**
 * Asks the model for the scene file and rejects anything that would not run on
 * the stage. One repair round carries the validator's complaints back.
 */
export async function writeSceneCode(
  config: { apiKey: string; model: string },
  input: SceneCodeInput,
): Promise<SceneCodeResult> {
  const prompt = promptFor(input);
  let code = stripFence(await generate(config.apiKey, config.model, prompt, 0.7));
  let check = validateSceneCode(code);
  if (!check.ok) {
    const repair = `${prompt}\n\n## محاولتك السابقة رُفضت\n${check.issues.map((issue) => `- ${issue}`).join("\n")}\nأعِد كتابة الملف كاملاً بلا تكرار الخطأ.\n\n\`\`\`js\n${code.slice(0, 20_000)}\n\`\`\``;
    code = stripFence(await generate(config.apiKey, config.model, repair, 0.3));
    check = validateSceneCode(code);
  }
  if (!check.ok) throw new ModelError(`كود المشاهد لم يجتز الفحص: ${check.issues.join("؛ ")}`);
  return { code, durationSec: durationFromCode(code) };
}
