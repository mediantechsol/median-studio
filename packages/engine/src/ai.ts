/**
 * Model layer: one provider interface, Gemini first.
 *
 * Keys never live in the repo. They arrive per request from the studio's
 * settings (the browser keeps them) or from the deployment environment.
 */
import type { DirectorSheet, InstalledPack, SheetScene, SheetWord } from "@median/schema";

export interface ModelConfig {
  apiKey: string;
  /** e.g. gemini-3.5-flash-lite */
  model: string;
  baseUrl?: string;
}

export class ModelError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
    this.name = "ModelError";
  }
}

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiPart {
  text?: string;
  inline_data?: { mime_type: string; data: string };
}

async function callGemini(config: ModelConfig, parts: GeminiPart[], schema: unknown, temperature = 0): Promise<string> {
  const url = `${config.baseUrl ?? ENDPOINT}/${config.model}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature, responseMimeType: "application/json", responseSchema: schema },
    }),
  });
  const payload = (await response.json()) as {
    error?: { message?: string; code?: number };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (!response.ok || payload.error) {
    throw new ModelError(payload.error?.message ?? `model call failed (${response.status})`, response.status === 200 ? 502 : response.status);
  }
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  if (!text.trim()) throw new ModelError("the model returned an empty answer");
  return text;
}

const TRANSCRIBE_SCHEMA = {
  type: "object",
  properties: {
    transcript: { type: "string" },
    words: {
      type: "array",
      items: {
        type: "object",
        properties: { text: { type: "string" }, startSec: { type: "number" }, endSec: { type: "number" } },
        required: ["text", "startSec", "endSec"],
      },
    },
  },
  required: ["transcript", "words"],
};

/** Word-level transcription in the spoken language, timing accurate to ~50ms. */
export async function transcribeAudio(
  config: ModelConfig,
  audio: Buffer,
  mimeType: string,
): Promise<{ transcript: string; words: SheetWord[] }> {
  const text = await callGemini(
    config,
    [
      {
        text:
          "فرّغ هذا المقطع الصوتي حرفياً كما هو منطوق، بنفس اللغة واللهجة، بلا تصحيح ولا ترجمة. " +
          "أعطني النص الكامل، وتوقيت بداية ونهاية كل كلمة بالثواني بثلاث مراتب عشرية، بترتيب الكلام.",
      },
      { inline_data: { mime_type: mimeType, data: audio.toString("base64") } },
    ],
    TRANSCRIBE_SCHEMA,
  );
  const parsed = JSON.parse(text) as { transcript?: string; words?: SheetWord[] };
  const words = (parsed.words ?? [])
    .map((word) => ({ text: word.text.trim(), startSec: word.startSec, endSec: word.endSec }))
    .filter((word) => word.text.length > 0 && Number.isFinite(word.startSec) && Number.isFinite(word.endSec));
  if (words.length === 0) throw new ModelError("لم يُعثر على كلام في المقطع الصوتي");
  return { transcript: parsed.transcript?.trim() ?? words.map((word) => word.text).join(" "), words };
}

const SHEET_SCHEMA = {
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
          transition: { type: "string" },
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
          "transition",
        ],
      },
    },
  },
  required: ["music", "scenes"],
};

/** The primitives the studio's renderer can actually draw today. */
export const ELEMENT_VOCABULARY = [
  "card — بطاقة مستديرة لامعة تدخل بحركة فيزيائية",
  "stack — ثلاث بطاقات تتراص وتنفصل",
  "coin — قرص عملة يهبط ويرتد",
  "wallet — محفظة تُفتح وتُفرغ",
  "bar — عمود/شريط يُرسم من الصفر",
  "divider — خط ينقسم بين عنصرين",
  "counter — رقم يتصاعد أمام العين",
  "pill — كبسولة نص صغيرة",
  "arrow — سهم/مبلغ ينتقل من موضع إلى موضع",
  "sparkle — بريق يلمع عند لحظة التأكيد",
] as const;

export interface SheetRequest {
  words: SheetWord[];
  transcript: string;
  durationSec: number;
  pack: InstalledPack;
  palette: string[];
  sfxFiles: string[];
}

const SCENE_HINT = `قواعد إلزامية:
- المشاهد متصلة زمنياً بلا فراغات: بداية كل مشهد = نهاية السابق، والأخير ينتهي عند مدة الصوت.
- مدة المشهد بين 2 و4.5 ثانية.
- onScreenText: سطر إلى سطرين، كل سطر 1–3 كلمات فقط، مكتوب حرفياً كما سيُرسم، ومأخوذ من كلمات ذلك الجزء من الصوت.
- الفكرة بصيغة كائن + فعل + نتيجة مرئية، لا "نص + شكل".
- element من القائمة المتاحة فقط، وsecondElement اختياري من نفس القائمة.
- accentColor واحد لكل مشهد من ألوان الحزمة.
- sfx من ملفات الحزمة المتاحة، أو "" إن لم يناسب.
- transition واحدة من: cut أو whip أو dissolve.`;

/** Builds a director sheet from the transcript, constrained to what the renderer can draw. */
export async function generateSheet(config: ModelConfig, request: SheetRequest): Promise<DirectorSheet> {
  const { words, durationSec, pack, palette, sfxFiles } = request;
  const lines = words.map((word) => `${word.startSec.toFixed(2)}-${word.endSec.toFixed(2)} ${word.text}`).join("\n");
  const text = await callGemini(
    config,
    [
      {
        text: [
          `أنت مخرج موشن جرافيك عربي. عندك تعليق صوتي مدته ${durationSec.toFixed(2)} ثانية، وكلماته بتوقيتها.`,
          `اسم الستايل: ${pack.style.name}. ألوانه المتاحة: ${palette.join(", ")}.`,
          `مؤثرات صوتية متاحة: ${sfxFiles.join(", ") || "لا شيء"}.`,
          "",
          "الكلمات بتوقيتها:",
          lines,
          "",
          "العناصر التي يستطيع المنفّذ رسمها (استخدم أسماءها فقط):",
          ELEMENT_VOCABULARY.join("\n"),
          "",
          SCENE_HINT,
          "",
          "أخرج JSON فقط حسب المخطط.",
        ].join("\n"),
      },
    ],
    SHEET_SCHEMA,
    0.7,
  );

  const parsed = JSON.parse(text) as {
    music?: boolean;
    scenes?: Array<{
      startSec: number;
      endSec: number;
      onScreenText: string[];
      ideaObject: string;
      ideaAction: string;
      ideaResult: string;
      storyObject: string;
      element: string;
      secondElement?: string;
      accentColor: string;
      sfx: string;
      transition: string;
    }>;
  };

  const raw = (parsed.scenes ?? []).filter((scene) => Number.isFinite(scene.startSec) && scene.endSec > scene.startSec);
  if (raw.length === 0) throw new ModelError("النموذج لم يُخرج مشاهد صالحة");

  const allowed = new Set<string>(ELEMENT_VOCABULARY.map((entry) => entry.split(" — ")[0] ?? ""));
  const transitions = new Set(["cut", "whip", "dissolve"]);
  const now = new Date().toISOString();

  const scenes: SheetScene[] = raw.map((scene, index) => {
    const startSec = index === 0 ? 0 : scene.startSec;
    const endSec = index === raw.length - 1 ? durationSec : scene.endSec;
    const elements = [scene.element, scene.secondElement]
      .filter((name): name is string => Boolean(name) && allowed.has(name as string))
      .map((name) => ({ name, family: "physical" as const }));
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
        out: transitions.has(scene.transition) ? (scene.transition as "cut" | "whip" | "dissolve") : "cut",
        durationSec: scene.transition === "cut" ? 0 : 0.24,
      },
    };
  });

  // Contiguity is a hard rule in the skill; repair small model drift here.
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
    lowConfidenceWords: [],
  };
}

/** Pulls the hex palette out of a pack's constants module, without executing it. */
export function extractPalette(constantsSource: string): string[] {
  const found = new Set<string>();
  for (const match of constantsSource.matchAll(/#[0-9a-fA-F]{6}\b/g)) found.add(match[0].toLowerCase());
  const neutrals = new Set(["#ffffff", "#000000", "#fefefe", "#111111"]);
  return [...found].filter((color) => !neutrals.has(color)).slice(0, 12);
}

/**
 * Stage 1 of the skill: read a reference film's style.
 *
 * The numbers come from code (the browser samples frames and measures cuts,
 * motion, palette and surface); the model only reads what pixels cannot say —
 * text behaviour, physics families, sound character. Both are written into the
 * style file, and the file says which is which.
 */
export interface ReferenceMeasurement {
  durationSec: number;
  width: number;
  height: number;
  cutCount: number;
  dissolveCount: number;
  fadeCount: number;
  staticRatio: number;
  movingPixelRatio: number;
  motionEnergy: number;
  palette: string[];
  background: string;
  strong: string;
  flatRatio: number;
  specularRatio: number;
  objectVerdict: "flat" | "gradient-gloss" | "real3d";
  segments: Array<{ startSec: number; endSec: number; background?: string }>;
}

export interface ReferenceFrame {
  mimeType: string;
  data: string;
}

export interface ReferenceStyleRead {
  liveliness: string;
  transitions: string;
  objectCeiling: string;
  text: string;
  physics: string[];
  audio: string;
  delivery: string;
}

const REFERENCE_SCHEMA = {
  type: "object",
  properties: {
    liveliness: { type: "string" },
    transitions: { type: "string" },
    objectCeiling: { type: "string" },
    text: { type: "string" },
    physics: { type: "array", items: { type: "string" } },
    audio: { type: "string" },
    delivery: { type: "string" },
  },
  required: ["liveliness", "transitions", "objectCeiling", "text", "physics", "audio", "delivery"],
};

/** One model call over sampled frames plus the code measurements. */
export async function readReferenceStyle(
  config: ModelConfig,
  measurement: ReferenceMeasurement,
  frames: ReferenceFrame[],
): Promise<ReferenceStyleRead> {
  const brief = `قياسات بالكود لهذا المرجع:
- المدة ${measurement.durationSec.toFixed(2)} ثانية، ${measurement.width}×${measurement.height}.
- القطعات: ${measurement.cutCount} قطع حاد، ${measurement.dissolveCount} ذوبان، ${measurement.fadeCount} تعتيم.
- حركة البكسل: ${(measurement.movingPixelRatio * 100).toFixed(1)}% من البكسلات تتغير بين الإطارات، طاقة الحركة ${measurement.motionEnergy.toFixed(2)} من ٢٥٥، ونسبة الإطارات الساكنة ${(measurement.staticRatio * 100).toFixed(0)}%.
- الخلفية ${measurement.background}، اللون القوي ${measurement.strong}، لوحة ${measurement.palette.slice(0, 6).join(", ")}.
- السطح: مسطّح ${(measurement.flatRatio * 100).toFixed(0)}%، بريق ${(measurement.specularRatio * 100).toFixed(1)}%، والحكم ${measurement.objectVerdict}.`;

  const parts: GeminiPart[] = [
    {
      text: `أنت تقرأ ستايل فيلم مرجعي من إطارات مأخوذة منه ومن قياسات كود. أجب بالعربية فقط.
اكتب ما تراه في الإطارات نفسها. ممنوع ذكر موضوع الفيلم أو أي نص أو اسم ظاهر فيه؛ القارئ لا يجب أن يعرف عن ماذا كان الفيلم.
${brief}

املأ:
- liveliness: هل الخلفية ساكنة أم فيها عناصر حيّة؟ ما نوعها (أقواس/هالات/جزيئات/ضجيج/تدرّج متحرك)، سرعتها، شفافيتها، وهل تستمر عبر القطع. إن كانت ساكنة اكتب «ساكنة» صراحة.
- transitions: صنّف الانتقالات ومددها ومواضعها بالنسبة لبنية الفيلم.
- objectCeiling: صنّف الأجسام: مسطّح، أو متدرّج-لامع، أو ثلاثي الأبعاد حقيقي، وأين يظهر كل نوع.
- text: مقاسات النصوص ووزنها وآلية دخولها وخروجها كما تراها.
- physics: ثلاث عائلات حركة مختلفة على الأقل، لكل واحدة سلوكها ومداها وارتدادها.
- audio: ما يوحي به الفيلم صوتياً (كثافة، نبض، فجوات). اكتب «لم يُحلَّل الصوت بالكود» في آخر الجملة.
- delivery: عدد القطع الحاد مقابل الذوبان، ومدة الثبات الختامي.`,
    },
    ...frames.map((frame) => ({ inline_data: { mime_type: frame.mimeType, data: frame.data } })),
  ];
  const text = await callGemini(config, parts, REFERENCE_SCHEMA, 0.2);
  return JSON.parse(text) as ReferenceStyleRead;
}
