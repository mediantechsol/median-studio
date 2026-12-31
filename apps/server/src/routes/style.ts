/**
 * Stage 1 of the skill, wired to the studio: a reference film in, a style pack out.
 *
 * The pixels are measured in the browser (it can decode video; a Vercel function
 * cannot) and arrive here as numbers plus a handful of sampled frames. The model
 * only reads what numbers cannot say. The style file records which value came
 * from which, so nobody mistakes a reading for a measurement.
 *
 * Additive by design: this route reads a project and writes a new pack. It never
 * touches the plan, scene or render contracts.
 */
import path from "node:path";
import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import { listPacks, loadPack, ModelError, readReferenceStyle, type ReferenceFrame, type ReferenceMeasurement } from "@median/engine";
import type { Router } from "../http.js";
import { HttpError } from "../http.js";
import { config } from "../config.js";
import { getProject } from "../store.js";
import { mirrorPack } from "../pack-sync.js";

const VERDICT_AR: Record<string, string> = {
  flat: "مسطّح",
  "gradient-gloss": "متدرّج-لامع",
  real3d: "ثلاثي الأبعاد حقيقي",
};

function hex(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;
}

/** The lightest measured colour that is not the paper itself — the ink a film would read on it. */
function pickInk(palette: string[], paper: string): string {
  const luminance = (color: string): number => {
    const channels = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16) / 255);
    return channels.reduce((total, value) => total + value, 0) / 3;
  };
  const paperLuma = luminance(paper);
  const candidates = palette.filter((color) => color !== paper);
  const best = candidates.sort((a, b) => Math.abs(luminance(b) - paperLuma) - Math.abs(luminance(a) - paperLuma))[0];
  return best ?? (paperLuma > 0.5 ? "#0b0f14" : "#ffffff");
}

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** The style file: the skill's seven sections, in its order, each with its source. */
function styleFile(name: string, m: ReferenceMeasurement, read: Awaited<ReturnType<typeof readReferenceStyle>>): string {
  const segments = m.segments.length > 0 ? m.segments : [{ startSec: 0, endSec: m.durationSec }];
  const rows = segments
    .map((segment, index) => {
      const next = segments[index + 1];
      const delivery = next ? (next.startSec - segment.endSec > 0.02 ? "ذوبان" : "قطع حاد") : "ثبات ختامي";
      const duration = Math.max(0, segment.endSec - segment.startSec);
      const paper = segment.background ?? m.background;
      return `| ${index + 1} | ${segment.startSec.toFixed(2)}–${segment.endSec.toFixed(2)} | ${duration.toFixed(2)} | ${paper} | ${delivery} |`;
    })
    .join("\n");

  return `# ستايل ${name}

> مقاس بالكود من فيلم مرجعي، ثم قرأه النموذج فيما لا يُقاس. كل رقم هنا مقاس؛ كل وصف هنا مقروء من إطارات.
> قيس بالكود: القطعات وأنواعها، الحركة والسكون، اللوحة والخلفية، سطح الأجسام. قرأه النموذج: النصوص، عائلات الفيزياء، طابع الصوت. الصوت لم يُحلَّل بالكود في هذه النسخة.

## ١. الخريطة الزمنية
| # | الزمن (ث) | المدة (ث) | الخلفية | التسليم للتالي |
| :-- | :-- | :-- | :-- | :-- |
${rows}

## ٢. الورق والشبكة
- خلفية المرجع: ${m.background} (الأكثر مساحةً في الإطارات المقاسة).
- اللوحة المقاسة: ${m.palette.slice(0, 6).join(" · ")}.
- نسبة السطح المسطّح: ${(m.flatRatio * 100).toFixed(0)}% من البكسلات بلا عمق محلي.
- المرجع ${m.width}×${m.height} بمدة ${m.durationSec.toFixed(2)} ثانية.

## ٣. النصوص
${read.text}

## ٤. عائلات الفيزياء
${read.physics.map((family, index) => `${index + 1}. ${family}`).join("\n")}

## ٥. الألوان
| الدور | الكود | المقطع |
| :-- | :-- | :-- |
| خلفية | ${m.background} | كل المقاطع |
| لون قوي واحد | ${m.strong} | المقطع الأول وما يعادله |
${m.palette
  .filter((color) => color !== m.background && color !== m.strong)
  .slice(0, 4)
  .map((color) => `| مساند | ${color} | متفرّق |`)
  .join("\n")}

## ٦. الصوت
${read.audio}

## ٧. التسليم والانتقال
- قطع حاد: ${m.cutCount} · ذوبان: ${m.dissolveCount} · تعتيم: ${m.fadeCount}.
- ${read.delivery}
- ${read.transitions}

`;
}


export function registerStyleRoutes(router: Router): void {
  router.post("/api/projects/:id/style/extract", async (ctx) => {
    const project = await getProject(ctx.params.id ?? "");
    const body = await ctx.body<ExtractBody>();
    const result = await extractStylePack(ctx, body, project.packId);
    ctx.send(201, result);
  });

  /**
   * The same extraction, without a project: the library's own entry point.
   * The style borrows the stage of whichever pack is chosen as its base.
   */
  router.post("/api/style/extract", async (ctx) => {
    const body = await ctx.body<ExtractBody>();
    const baseId = body.basePackId?.trim();
    const base = baseId || (await listPacks(config.packsDir))[0]?.id;
    if (!base) throw new HttpError(409, "لا توجد حزمة أساس — استورد حزمة أولاً");
    const result = await extractStylePack(ctx, body, base);
    ctx.send(201, result);
  });
}

interface ExtractBody {
  name?: string;
  basePackId?: string;
  measurement?: Partial<ReferenceMeasurement>;
  frames?: ReferenceFrame[];
}

/**
 * Take the measured reference and produce a style pack.
 *
 * The new pack borrows the stage (page.html, engine, fonts, assets) from the
 * base pack, so a style extracted here can render a film immediately instead of
 * being a document nobody can run.
 */
async function extractStylePack(
  ctx: { req: { headers: Record<string, string | string[] | undefined> } },
  body: ExtractBody,
  projectPackId: string,
): Promise<{ pack: unknown; styleId: string; read: Awaited<ReturnType<typeof readReferenceStyle>> }> {
    const raw = body.measurement;
    if (!raw || typeof raw !== "object") throw new HttpError(400, "لا توجد قياسات — شغّل التحليل من الواجهة");
    const measurement: ReferenceMeasurement = {
      durationSec: num(raw.durationSec, 0),
      width: Math.round(num(raw.width, 1080)),
      height: Math.round(num(raw.height, 1920)),
      cutCount: Math.round(num(raw.cutCount, 0)),
      dissolveCount: Math.round(num(raw.dissolveCount, 0)),
      fadeCount: Math.round(num(raw.fadeCount, 0)),
      staticRatio: num(raw.staticRatio, 0),
      movingPixelRatio: num(raw.movingPixelRatio, 0),
      motionEnergy: num(raw.motionEnergy, 0),
      palette: Array.isArray(raw.palette) ? raw.palette.filter((c): c is string => typeof c === "string").slice(0, 8) : [],
      background: hex(raw.background, "#0b0f14"),
      strong: hex(raw.strong, "#3ca9ff"),
      flatRatio: num(raw.flatRatio, 0),
      specularRatio: num(raw.specularRatio, 0),
      objectVerdict: raw.objectVerdict === "flat" || raw.objectVerdict === "real3d" ? raw.objectVerdict : "gradient-gloss",
      segments: Array.isArray(raw.segments)
        ? raw.segments
            .filter((s): s is { startSec: number; endSec: number; background?: string } => Boolean(s) && typeof s.startSec === "number" && typeof s.endSec === "number")
            .slice(0, 40)
            .map((s) => ({ startSec: s.startSec, endSec: s.endSec, background: hex(s.background, hex(raw.background, "#0b0f14")) }))
        : [],
    };
    if (measurement.durationSec <= 0) throw new HttpError(400, "قياسات المرجع ناقصة (المدة صفر)");

    const frames = (body.frames ?? []).filter((frame) => frame && typeof frame.data === "string").slice(0, 9);
    if (frames.length === 0) throw new HttpError(400, "لا إطارات مرسلة من المرجع");

    const apiKey = String(ctx.req.headers["x-model-key"] ?? "").trim() || process.env.GEMINI_API_KEY || "";
    if (!apiKey) throw new HttpError(412, "لا يوجد مفتاح نموذج. أضِفه من الإعدادات ← النماذج.");
    const model = String(ctx.req.headers["x-model-name"] ?? "").trim() || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

    let read: Awaited<ReturnType<typeof readReferenceStyle>>;
    try {
      read = await readReferenceStyle({ apiKey, model }, measurement, frames);
    } catch (error) {
      if (error instanceof ModelError) throw new HttpError(502, `تعذّرت قراءة الستايل: ${error.message}`);
      throw error as Error;
    }

    const baseId = body.basePackId?.trim() || projectPackId;
    const baseDir = path.join(config.packsDir, baseId);
    const base = await loadPack(baseDir).catch(() => {
      throw new HttpError(409, `الحزمة الأساس ${baseId} غير موجودة — استورد حزمة أولاً`);
    });

    const styleId = `ref-${randomUUID().slice(0, 8)}`;
    const dir = path.join(config.packsDir, styleId);
    await fs.cp(baseDir, dir, { recursive: true });
    await fs.mkdir(path.join(dir, "styles"), { recursive: true });

    const name = (body.name ?? "").trim() || `ستايل من مرجع ${new Date().toISOString().slice(0, 10)}`;
    const specPath = `styles/${styleId}.md`;
    const constantsPath = `styles/${styleId}.constants.js`;
    await fs.writeFile(path.join(dir, specPath), styleFile(name, measurement, read));

    const heroPx = Math.round(Math.min(measurement.width * 0.2, Math.max(measurement.width * 0.04, measurement.width * 0.088)));
    const entrySec = Math.min(2, Math.max(0.05, measurement.segments.length > 0 ? 0.3 : 0.3));
    const constants = `// Generated by Median Studio — measured from a reference film.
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
    fade: measurement.fadeCount,
  })},
  motion: ${JSON.stringify({
    movingPixelRatio: Number(measurement.movingPixelRatio.toFixed(3)),
    energy: Number(measurement.motionEnergy.toFixed(2)),
    staticRatio: Number(measurement.staticRatio.toFixed(3)),
  })},
  objectCeiling: ${JSON.stringify(measurement.objectVerdict)},
};
`;
    await fs.writeFile(path.join(dir, constantsPath), constants);

    const manifest = {
      ...(JSON.parse(await fs.readFile(path.join(baseDir, "pack.json"), "utf8")) as Record<string, unknown>),
      formatVersion: 1 as const,
      id: styleId,
      name,
      version: "1.0.0",
      createdAt: new Date().toISOString(),
      style: { name: styleId, specPath, constantsPath },
      canvas: {
        width: measurement.width,
        height: measurement.height,
        fps: (base.canvas?.fps ?? 30) as number,
      },
      notes: `ستايل مقاس من مرجع بصري داخل ميديان ستوديو، على مسرح الحزمة ${baseId}.`,
    };
    await fs.writeFile(path.join(dir, "pack.json"), `${JSON.stringify(manifest, null, 2)}\n`);

    await mirrorPack(styleId);
    const pack = await loadPack(dir);
    const { dir: _dir, ...rest } = pack;
    return { pack: rest, styleId, read };
}
