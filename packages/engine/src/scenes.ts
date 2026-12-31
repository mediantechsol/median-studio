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
  /** Seconds the timeline claims, read from `__duration`. */
  durationSec: number;
  /** Scenes the model could not produce a valid block for; reported, not hidden. */
  failedScenes?: number[];
  /** The archetype and asset assignment the film was built from. */
  plan?: ScenePlan;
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
  "",
  "## قواعد الإخراج (تُفحص قبل القبول)",
  "1. لا تتكرر التركيبة: كل مشهد يستخدم نمطاً بصرياً مختلفاً عن جاره — نص ملء الشاشة، شقّ عمودي، دائرة تقتحم، عدّاد، كرت داخل كرت، مسح أفقي، تكبير عبر العنصر، شبكة تتحرك، ظلّ طويل، انزلاق طبقتين.",
  "2. الكاميرا لا تسكن: كل مشهد فيه حركة مستمرة على المسرح كله (تكبير بطيء، انزياح، دوران خفيف) — لا كرت ثابت في المنتصف مئة ثانية.",
  "3. الخلفية حيّة: عنصر متحرك واحد على الأقل في كل مشهد (شبكة تنجرف، تدرّج يتنفّس، أشكال عائمة، حبيبات تتحرك).",
  "4. الانتقال يتغيّر: whip، مسح، تكبير عبر، قطع حاد — لا قطع واحد لكل المشاهد.",
  "5. العنصر المميز (الأيقونة/الشكل) يتصرّف: يدخل بحركة، يتشكّل، يتضخّم، ينقسم — لا يظهر جاهزاً ساكناً.",
  "6. الكلمات تظهر بتوقيت التفريغ، وتُبرز الكلمة المنطوقة (لون/وزن/مقياس) لا مجرد ظهور.",
  "7. ممنوع أن يكون الفيلم كله نفس المسافة البصرية: بدّل بين القريب جداً والمتوسط والواسع.",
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
  if (/^\s*js\s*$/m.test(code)) issues.push("سطر js متبقٍ من كتلة الكود");
  // A scene that animates on the global gsap timeline renders one frozen frame
  // when the film is seeked, because seeking moves `tl`, not the global clock.
  const globalTween = /\bgsap\.(to|from|fromTo|set|timeline)\s*\(/.exec(code);
  if (globalTween) issues.push(`يحرّك بـgsap.${globalTween[1]} العالمي بدل إضافة الحركة إلى tl — الفيلم سيخرج ساكناً`);
  if (!/\btl\./.test(code)) issues.push("لا يضيف أي حركة إلى الخط الزمني tl");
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

/**
 * A single scene block, not a whole file.
 *
 * The seek contract belongs to the wrapper that assembles the film; a block that
 * defines its own __seek is a block with its own timeline, and a film built from
 * those renders one frozen frame. So a block is judged on what it must do —
 * animate on the `tl` it is handed — and never asked for the wrapper's contract.
 */
export function validateSceneBlock(code: string, index: number): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!code.trim()) issues.push("الكتلة فارغة");
  if (!new RegExp(`window\\.__SCENE_${index}\\s*=\\s*function`).test(code)) {
    issues.push(`لا تعرّف window.__SCENE_${index} = function`);
  }
  const globalTween = /\bgsap\.(to|from|fromTo|set|timeline)\s*\(/.exec(code);
  if (globalTween) issues.push(`تستخدم gsap.${globalTween[1]} العالمي بدل tl — الفيلم سيخرج ساكناً`);
  if (!/\btl\./.test(code)) issues.push("لا تضيف أي حركة إلى tl");
  if (/window\.__(seek|duration|ready)\s*=/.test(code)) {
    issues.push("تعيد تعريف عقد التشغيل (__seek/__duration/__ready) — الغلاف يملكه، اكتب المشهد فقط");
  }
  for (const banned of ["fetch(", "XMLHttpRequest", "import(", "document.write", "eval("]) {
    if (code.includes(banned)) issues.push(`تستخدم ${banned} وهو ممنوع`);
  }
  if (issues.length === 0) {
    try {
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
  if (fenced?.[1]) return fenced[1].trim();
  // No closing fence: drop any opening fence line, including one glued to code.
  return text
    .replace(/^\s*```[a-zA-Z]*\s*$/gm, "")
    .replace(/```[a-zA-Z]*/g, "")
    .replace(/^\s*js\s*$/gm, "")
    .trim();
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
    const message = payload.error?.message ?? `model call failed (${response.status})`;
    // The free tier allows a handful of requests a minute; wait it out instead
    // of failing a whole film because scene 12 came a second too early.
    const transient = response.status === 429 || response.status >= 500 || /quota|rate limit|high demand/i.test(message);
    if (transient) {
      const wait = Number(/retry in ([0-9.]+)s/i.exec(message)?.[1] ?? (response.status >= 500 ? 4 : 8));
      await new Promise((resolve) => setTimeout(resolve, Math.min(60, Math.ceil(wait) + 1) * 1000));
      throw new ModelError(message, response.status >= 500 ? 503 : 429);
    }
    throw new ModelError(message, response.status);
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

/** Strips planner noise from an asset name and keeps the word a scene must draw. */
function assetKey(name: string): string {
  const cleaned = name
    .replace(/^\s*(code|ready|needed)\s*:\s*/i, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[«»"'`]/g, "")
    .trim();
  const word = cleaned.split(/\s+/).find((part) => part.length >= 3) ?? cleaned;
  return word.toLowerCase();
}

/** The visual vocabulary a scene can be assigned. Adjacent scenes must differ. */
export const ARCHETYPES = [
  "full-bleed-type",
  "split-screen",
  "counter",
  "zoom-through",
  "wipe-reveal",
  "object-morph",
  "depth-push",
  "kinetic-grid",
  "card-stack",
  "underline-sweep",
] as const;

export interface PlannedAsset {
  name: string;
  /**
   * `code` is drawn in the scene by the model, `ready` ships with the pack, and
   * `needed` has no source yet — the skill's asset inventory calls that a
   * stopper, never an empty card.
   */
  status: "code" | "ready" | "needed";
}

export interface ScenePlanItem {
  index: number;
  /** Absolute start of the scene on the film's timeline. */
  startSec?: number;
  archetype: string;
  camera: string;
  transition: string;
  /** The scene's asset inventory rows (skill r3 §1-أ). */
  assets: PlannedAsset[];
  sfx: string | null;
}

export interface ScenePlan {
  scenes: ScenePlanItem[];
}

const PLAN_SYSTEM = [
  "أنت مخرج موشن جرافيكس. تُعِدّ خطة مشاهد قبل كتابة أي كود.",
  "لكل مشهد: نمط بصري من القائمة، حركة كاميرا، انتقال خروج، وجرد أصوله.",
  "جرد الأصول (نفس قاعدة المهارة r3 §1-أ): كل أيقونة وصورة وشعار ومؤثر يُعلَن مع حالته:",
  "- code: يُبنى بالكود (أشكال هندسية، تدرّجات، أيقونات SVG بسيطة).",
  "- ready: موجود في الحزمة (خط، لون، مؤثر صوتي مرفق).",
  "- needed: يحتاج أصلاً خارجياً غير موجود — هذا يوقف التنفيذ ولا يُملأ بفراغ.",
  "قواعد:",
  "- لا يتكرر النمط بين مشهدين متجاورين.",
  "- كل مشهد يعلن أصلاً واحداً على الأقل؛ كرت فارغ بلا عنصر مرفوض.",
  "- الأصل اسم وصفي قصير بالعربية أو الإنجليزية (مثال: ساعة، هاتف، سهم صاعد، claude-logo).",
  "- النمط من هذه القائمة حصراً: " + ARCHETYPES.join(", ") + ".",
  "أعِد JSON فقط.",
].join("\n");

/** One planning call for the whole film, so archetypes are assigned globally. */
export async function planScenes(
  config: { apiKey: string; model: string },
  input: SceneCodeInput,
): Promise<ScenePlan> {
  const lines = [...input.sheet.scenes]
    .sort((a, b) => a.index - b.index)
    .map(
      (scene) =>
        `#${scene.index} ${scene.startSec.toFixed(2)}–${scene.endSec.toFixed(2)}s | ${JSON.stringify(scene.onScreenText)} | ${scene.idea.object} / ${scene.idea.action} / ${scene.idea.result} | عناصر مقترحة: ${scene.elements.map((el) => el.name).join(", ") || "—"}`,
    )
    .join("\n");
  const prompt = `${PLAN_SYSTEM}\n\n## الحزمة\n${input.specSource.slice(0, 4000)}\n\n## المشاهد\n${lines}\n\nأعِد: {"scenes":[{"index":1,"archetype":"...","camera":"...","transition":"...","assets":["..."],"sfx":null}]}`;
  const text = stripFence(await generate(config.apiKey, config.model, prompt, 0.6));
  const parsed = JSON.parse(text) as ScenePlan;
  const seen = new Set<number>();
  const startOf = (index: number): number =>
    input.sheet.scenes.find((scene) => scene.index === index)?.startSec ?? 0;
  const scenes = (parsed.scenes ?? []).map((item) => {
    seen.add(Number(item.index));
    return {
      index: Number(item.index),
      startSec: startOf(Number(item.index)),
      archetype: ARCHETYPES.includes(item.archetype as (typeof ARCHETYPES)[number]) ? item.archetype : "depth-push",
      camera: String(item.camera ?? "push in"),
      transition: String(item.transition ?? "cut"),
      assets: Array.isArray(item.assets) && item.assets.length > 0
        ? item.assets.map((asset) => {
            const value = (typeof asset === "string" ? { name: asset, status: "code" } : asset) as {
              name?: unknown;
              status?: unknown;
            };
            const raw = String(value.name ?? "");
            const declared = String(value.status ?? "").toLowerCase();
            const status: PlannedAsset["status"] =
              declared === "ready" || declared === "needed"
                ? declared
                : /^\s*ready\s*:/i.test(raw)
                  ? "ready"
                  : /^\s*needed\s*:/i.test(raw)
                    ? "needed"
                    : "code";
            return { name: raw.replace(/^\s*(code|ready|needed)\s*:\s*/i, "").trim(), status };
          })
        : [{ name: "شكل هندسي", status: "code" as const }],
      sfx: item.sfx ? String(item.sfx) : null,
    };
  });
  // Any scene the planner skipped still needs an assignment.
  for (const scene of input.sheet.scenes) {
    if (!seen.has(scene.index)) {
      scenes.push({ index: scene.index, startSec: scene.startSec, archetype: "depth-push", camera: "slow push in", transition: scene.transition.out, assets: [{ name: "شكل هندسي", status: "code" }], sfx: null });
    }
  }
  // The plan describes the sheet's scenes and nothing else: an invented index
  // would ask the worker for a scene that does not exist and stop the film.
  const known = new Set(input.sheet.scenes.map((scene) => scene.index));
  const matched = scenes.filter((scene) => known.has(scene.index));
  const plan = (matched.length > 0 ? matched : [...input.sheet.scenes].map((scene) => ({
    index: scene.index,
    startSec: scene.startSec,
    archetype: "depth-push" as (typeof ARCHETYPES)[number],
    camera: "push in",
    transition: "cut",
    assets: [],
    sfx: null,
  }))).sort((a, b) => a.index - b.index);
  scenes.length = 0;
  scenes.push(...plan);
  // No two neighbouring scenes may share a pattern; the planner's repeats are
  // reassigned deterministically rather than accepted.
  scenes.sort((a, b) => a.index - b.index);
  for (let i = 1; i < scenes.length; i += 1) {
    const current = scenes[i];
    const previous = scenes[i - 1];
    if (!current || !previous || current.archetype !== previous.archetype) continue;
    const used = new Set(scenes.map((item) => item.archetype));
    const replacement = ARCHETYPES.find((candidate) => !used.has(candidate) && candidate !== previous.archetype)
      ?? ARCHETYPES.find((candidate) => candidate !== previous.archetype)
      ?? "depth-push";
    current.archetype = replacement;
  }
  return { scenes };
}

const SCENE_BLOCK_SYSTEM = [
  "أنت مخرج موشن جرافيكس تنفيذي في ميديان ستوديو.",
  "تكتب مشهداً واحداً فقط كدالة JS مستقلة تُضاف إلى خط زمني موجود.",
  "",
  "العقد:",
  "- الدالة: window.__SCENE_<INDEX> = function (tl, at, S, B) { ... };",
  "- tl خط GSAP زمني قائم، at ثانية بداية المشهد على الخط. كل الحركة تُضاف بإزاحات at + <ثانية داخل المشهد>.",
  "- S ثوابت الستايل، B لوحة العلامة. لا تُثبّت أرقاماً يدوياً إن كانت في S.",
  "- ابنِ عناصر DOM/SVG بنفسك وأضفها إلى document.getElementById('stage')، وأزل ما أضفته عند نهاية المشهد (tl.set أو onComplete) كي لا تتراكم.",
  "- حركة مستمرة: الكاميرا أو الخلفية تتحرك خلال المشهد كله، لا شيء ساكن.",
  "- كل قراءة من S محمية بقيمة بديلة: const v = (S.g && S.g.key) ?? <رقم معقول>; لا تقرأ مساراً غير مذكور في مفاتيح الثوابت.",
  "- لا تفترض عناصر جاهزة في الصفحة إلا stage؛ أنشئ كل ما تحتاجه بنفسك.",
  "- ممنوع fetch أو import() أو document.write أو eval. لا صوت.",
  "- ممنوع gsap.timeline أو gsap.to أو gsap.fromTo أو gsap.set. الحركة كلها عبر tl الممرَّر فقط، وإلا خرج الفيلم ساكناً.",
  "  مثال صحيح:",
  "  window.__SCENE_1 = function (tl, at, S, B) {",
  "    const stage = document.getElementById('stage');",
  "    const el = document.createElement('div');",
  "    el.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;font-size:120px;';",
  "    el.textContent = 'نص';",
  "    stage.appendChild(el);",
  "    tl.fromTo(el, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, at + 0.1);",
  "    tl.to(el, { opacity: 0, duration: 0.3 }, at + 1.6);",
  "  };",
  "",
  "أعِد الكود فقط داخل كتلة واحدة تبدأ بـ js.",
].join("\n");

/** The exact constant paths the pack defines, so the model stops inventing keys. */
function constantKeys(source: string): string {
  const paths = new Set<string>();
  for (const match of source.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*\{/g)) if (match[1]) paths.add(match[1]);
  for (const match of source.matchAll(/([A-Za-z_$][\w$]*)\s*:\s*(-?[0-9.]+)/g)) if (match[1]) paths.add(match[1]);
  return [...paths].slice(0, 120).join(", ");
}

function blockPrompt(input: SceneCodeInput, sceneIndex: number, neighbours: string, plan?: ScenePlanItem): string {
  const scene = input.sheet.scenes.find((candidate) => candidate.index === sceneIndex);
  if (!scene) throw new ModelError(`المشهد ${sceneIndex} غير موجود`);
  return `${SCENE_BLOCK_SYSTEM}

## الحزمة
المقاس ${input.canvas.width}×${input.canvas.height} عند ${input.canvas.fps} إطاراً.
### مفاتيح الثوابت الموجودة فعلاً (لا تخترع غيرها)
${constantKeys(input.constantsSource)}

### الثوابت
\`\`\`js
${input.constantsSource.slice(0, 18_000)}
\`\`\`
${input.motionLibSource ? `### أمثلة من تنفيذ الحزمة نفسها\n\`\`\`js\n${input.motionLibSource.slice(0, 8_000)}\n\`\`\`\n` : ""}
## المشهد المطلوب
رقمه ${scene.index} · من ${scene.startSec.toFixed(2)} إلى ${scene.endSec.toFixed(2)} (${(scene.endSec - scene.startSec).toFixed(2)} ثانية)
النص: ${JSON.stringify(scene.onScreenText)}
الفكرة: ${scene.idea.object} / ${scene.idea.action} / ${scene.idea.result}
العناصر: ${scene.elements.map((el) => el.name).join(", ") || "اخترها بنفسك"}
الانتقال المطلوب للخروج: ${scene.transition}
اللون: ${scene.accentColor}
الكلمات بتوقيتها: ${JSON.stringify(scene.words?.slice(0, 40) ?? [])}

## جيرانه (لتختلف التركيبة عنهم)
${neighbours}
${plan ? `
## تعيين هذا المشهد (ملزم)
- النمط البصري: ${plan.archetype}
- الكاميرا: ${plan.camera}
- الانتقال للخروج: ${plan.transition}
- جرد أصول المشهد: ${plan.assets.map((asset) => `${asset.name} (${asset.status})`).join(", ")}
  كل أصل حالته code يُرسم بيدك (SVG أو أشكال CSS) داخل المشهد ويُسمّى في الكود باسمه أعلاه.
  الأصل حالته ready يُقرأ من الحزمة إن لزم. لا شيء يُترك نائباً.
- كرت أو إطار فارغ بلا عنصر = عيب مرفوض.
${plan.sfx ? `- مؤثر صوتي مقترح (لا تشغّله، فقط اذكره في تعليق): ${plan.sfx}` : ""}
` : ""}

اكتب window.__SCENE_${scene.index} الآن.`;
}

/**
 * Keeps only the scene function the model was asked for: models like to return
 * a whole file, with their own IIFE and fences around a single block.
 */
function normalizeBlock(text: string, index: number): string {
  // Never take the first fenced capture: a model that writes two blocks would
  // be truncated mid-function. Strip fences everywhere, then slice this scene.
  const clean = text
    .replace(/^\s*```[a-zA-Z]*\s*$/gm, "")
    .replace(/```[a-zA-Z]*/g, "")
    .replace(/^\s*js\s*$/gm, "")
    .trim();
  const marker = new RegExp(`window\\.__SCENE_${index}\\s*=\\s*function`);
  const at = clean.search(marker);
  const out = at > 0 ? clean.slice(at) : clean;
  const next = /\n\s*window\.__SCENE_\d+\s*=/.exec(out.slice(1));
  let body = (next ? out.slice(0, next.index + 1) : out).trim();
  // Models wrap the block in their own IIFE; the wrapper's tail is unbalanced here.
  body = body.replace(/(\n\s*\}\)\s*\(\s*\)\s*;?\s*)+$/g, "").trim();
  if (!body.endsWith("};") && !body.endsWith("}")) body += "\n};";
  return rewriteToSharedTimeline(body);
}

/**
 * Makes a block animate on the film's timeline, whatever it tried to do.
 *
 * Models habitually open their own `gsap.timeline` and their own seek contract
 * inside the block. Removing the declaration is what makes their tweens land on
 * the `tl` the renderer seeks — the same edit a human would make, applied
 * deterministically instead of hoping the next sample complies.
 */
function rewriteToSharedTimeline(body: string): string {
  return body
    .replace(/^\s*(?:const|let|var)\s+tl\s*=\s*gsap\.timeline\([^;]*\);?\s*$/gm, "")
    .replace(/^\s*gsap\.set\(\s*document\.documentElement[^;]*;\s*$/gm, "")
    .replace(/^\s*window\.__(?:seek|duration|ready)\s*=[^;]*;?\s*$/gm, "")
    .replace(/^\s*tl\.time\([^)]*\);?\s*$/gm, "");
}

/**
 * Writes one scene block on its own. The CI worker calls this per scene so the
 * studio's function stays inside its request limit while the film is generated.
 */
export async function writeSceneBlock(
  config: { apiKey: string; model: string },
  input: SceneCodeInput,
  index: number,
  plan: ScenePlanItem,
  neighbours: string,
): Promise<string> {
  return sceneBlock(config, input, index, neighbours, plan);
}

/** Generates one scene block; a per-scene pass keeps compositions from collapsing into one pattern. */
async function sceneBlock(
  config: { apiKey: string; model: string },
  input: SceneCodeInput,
  index: number,
  neighbours: string,
  plan?: ScenePlanItem,
  repairNote?: string,
): Promise<string> {
  const base = blockPrompt(input, index, neighbours, plan);
  let note = repairNote;
  let text = "";
  // Two attempts: the first is the writing, the second is the repair. A scene
  // that fails the contract twice is a real failure, not something to ship.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const prompt = note ? `${base}\n\n## محاولتك السابقة رُفضت\n${note}\nأعِد الكتلة كاملة مع تنفيذ المطلوب حرفياً.` : base;
    text = normalizeBlock(await generate(config.apiKey, config.model, prompt, note ? 0.4 : 0.9), index);
    if (!new RegExp(`window\\.__SCENE_${index}\\s*=\\s*function`).test(text)) {
      note = `الكتلة لا تعرّف window.__SCENE_${index} = function.`;
      continue;
    }
    try {
      new Function(text);
    } catch (error) {
      const tail = text.slice(-120).replace(/\s+/g, " ");
      note = `خطأ نحوي: ${error instanceof Error ? error.message : String(error)} | نهاية الكتلة: ${tail}`;
      continue;
    }
    const check = validateSceneBlock(text, index);
    if (check.ok) return text;
    if (process.env.DEBUG_SCENE) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(`/tmp/rejected-scene-${index}-${attempt}.js`, text);
    }
    note = check.issues.join(" | ");
  }
  throw new ModelError(`كتلة المشهد ${index} لم تجتز العقد بعد محاولتين: ${note ?? "غير معروف"}`);
}

/**
 * Per-scene pass: every scene is written on its own, so consecutive scenes stop
 * sharing one composition, then the blocks are assembled into a single file.
 */
export async function writeSceneCodePerScene(
  config: { apiKey: string; model: string },
  input: SceneCodeInput,
  concurrency = 4,
): Promise<SceneCodeResult> {
  const scenes = [...input.sheet.scenes].sort((a, b) => a.index - b.index);
  const plan = await planScenes(config, input);
  // A row the inventory marks `needed` has no source: the film stops here.
  const missing = plan.scenes.flatMap((item) =>
    item.assets.filter((asset) => asset.status === "needed").map((asset) => `#${item.index} ${asset.name}`),
  );
  if (missing.length > 0) {
    throw new ModelError(`جرد الأصول يوقف التنفيذ — أصول بلا مصدر: ${missing.join(" · ")}`);
  }
  const planFor = (index: number): ScenePlanItem | undefined => plan.scenes.find((item) => item.index === index);
  const blocks = new Map<number, string>();
  const failed: number[] = [];
  const queue = [...scenes];
  const neighboursOf = (index: number): string => {
    const position = scenes.findIndex((scene) => scene.index === index);
    return scenes
      .slice(Math.max(0, position - 1), position + 2)
      .filter((scene) => scene.index !== index)
      .map((scene) => `#${scene.index}: ${scene.onScreenText.join(" / ")} — ${scene.transition}`)
      .join("\n");
  };
  const attempt = async (index: number): Promise<string> => {
    for (let tries = 0; ; tries += 1) {
      try {
        const item = planFor(index);
        const block = await sceneBlock(config, input, index, neighboursOf(index), item);
        // A declared title or caption is not an asset to gather: it is the text itself.
        const textOnly = /عنوان|نص|caption|title|headline|subtitle/i;
        const drawable = item ? item.assets.filter((asset) => asset.status === "code" && !textOnly.test(asset.name)) : [];
        const drawn = drawable.filter((asset) => block.toLowerCase().includes(assetKey(asset.name)));
        if (drawable.length > 0 && drawn.length === 0) {
          // One targeted retry naming exactly what was promised, then the stop.
          const note = `الأصول المعلنة ولم تُرسم: ${drawable.map((asset) => asset.name).join("، ")}. ارسم كل واحد منها داخل المشهد واذكر ${drawable.map((asset) => assetKey(asset.name)).join("، ")} نصاً في الكود.`;
          const retried = await sceneBlock(config, input, index, neighboursOf(index), item, note);
          const drawnAgain = drawable.filter((asset) => retried.toLowerCase().includes(assetKey(asset.name)));
          if (drawnAgain.length === 0) {
            throw new ModelError(`المشهد ${index} لم يرسم أي أصل من جرده بعد محاولتين (${drawable.map((asset) => asset.name).join(", ")})`);
          }
          return retried;
        }
        return block;
      } catch (error) {
        if (tries >= 6) throw error;
        if (error instanceof ModelError && (error.status === 429 || error.status === 503)) continue;
        throw error;
      }
    }
  };
  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, queue.length)) }, async () => {
    for (;;) {
      const scene = queue.shift();
      if (!scene) return;
      try {
        blocks.set(scene.index, await attempt(scene.index));
      } catch (error) {
        // One scene the model cannot write must not cost the whole film.
        failed.push(scene.index);
        console.error(`scene ${scene.index} skipped:`, error instanceof Error ? error.message : error);
      }
    }
  });
  await Promise.all(workers);

  if (failed.length > 0) {
    // The skill does not ship a film with a hole in it: a scene that could not
    // be produced stops the run instead of leaving a gap on screen.
    throw new ModelError(
      `توقف التنفيذ: ${failed.length} مشهد لم يُنتَج (${failed.sort((a, b) => a - b).join(", ")}). لا يُسلَّم فيلم بفجوة.`,
    );
  }

  const end = endOfSheet(input.sheet);
  // A scene that throws must not take the film down with it.
  const calls = scenes
    .map(
      (scene) =>
        `  try { if (typeof window.__SCENE_${scene.index} === "function") window.__SCENE_${scene.index}(tl, ${scene.startSec.toFixed(3)}, window.STYLE || {}, window.BRAND || {}); } catch (error) { console.warn("scene ${scene.index} failed:", error && error.message); }`,
    )
    .join("\n");
  const code = [
    "(function () {",
    '  "use strict";',
    "  const tl = gsap.timeline({ paused: true });",
    "  window.__tl = tl;",
    ...scenes.map((scene) => blocks.get(scene.index) ?? ""),
    calls,
    `  window.__seek = function (t) { tl.time(t, false); };`,
    `  window.__duration = ${end.toFixed(2)};`,
    "  window.__ready = true;",
    "  tl.time(0, false);",
    "})();",
  ].join("\n");
  const check = validateSceneCode(code);
  if (!check.ok) throw new ModelError(`الكود النهائي لم يجتز الفحص: ${check.issues.join("؛ ")}`);
  return { code, durationSec: end, failedScenes: failed, plan };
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
