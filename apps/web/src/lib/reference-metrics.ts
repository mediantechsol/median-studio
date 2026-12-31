/**
 * Measuring a reference film in the browser.
 *
 * A Vercel function has no decoder, so the reference video is sampled here:
 * fixed-rate frames through a small canvas, then arithmetic on the pixels. What
 * comes out are numbers — cut count and type, how much of the picture moves,
 * the palette, how flat or glossy the surfaces are — never an impression.
 *
 * Deliberately small: 160px-wide grayscale samples are enough for motion and
 * cuts, and a 6 fps sample over a two-minute film is ~700 frames, which a phone
 * finishes in a couple of seconds.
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

export interface ReferenceFrames {
  measurement: ReferenceMeasurement;
  /** Up to nine JPEG frames, base64 without the data: prefix. */
  frames: Array<{ mimeType: string; data: string }>;
}

/** Typed index reads: the pixel loops are hot and every index is in range by construction. */
const at = (values: ArrayLike<number>, index: number): number => values[index] as number;

const SAMPLE_WIDTH = 160;
const SAMPLE_FPS = 6;
const CUT_DIFF = 16; // mean |ΔL| across the frame that counts as a change of shot
const MOVE_PIXEL = 24; // per-pixel change that counts as a moving pixel

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

function saturation(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

async function seek(video: HTMLVideoElement, timeSec: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const done = (): void => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.addEventListener("error", () => reject(new Error("تعذّرت قراءة فيديو المرجع")), { once: true });
    video.currentTime = Math.min(timeSec, Math.max(0, (video.duration || timeSec) - 0.02));
  });
}

/** Sample the video and reduce it to measurements. */
export async function measureReference(file: File, onProgress?: (ratio: number) => void): Promise<ReferenceFrames> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  await new Promise<void>((resolve, reject) => {
    video.addEventListener("loadeddata", () => resolve(), { once: true });
    video.addEventListener("error", () => reject(new Error("الملف ليس فيديو يمكن للمتصفح قراءته")), { once: true });
  });

  const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
  if (durationSec <= 0) {
    URL.revokeObjectURL(url);
    throw new Error("مدة الفيديو غير معروفة");
  }

  const width = SAMPLE_WIDTH;
  const height = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * SAMPLE_WIDTH));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    URL.revokeObjectURL(url);
    throw new Error("المتصفح لم يعطِ لوحة رسم للقياس");
  }

  const times: number[] = [];
  for (let t = 0; t < durationSec; t += 1 / SAMPLE_FPS) times.push(t);

  const grays: Uint8ClampedArray[] = [];
  const diffs: number[] = [];
  const movedShares: number[] = [];
  const bins = new Map<string, number>();
  let flatPixels = 0;
  let specularPixels = 0;
  let sampledPixels = 0;
  const frameCanvases: Array<{ atSec: number; url: string }> = [];
  const wanted = new Set([0.08, 0.3, 0.5, 0.7, 0.9].map((r) => Math.round(r * durationSec)));

  for (let index = 0; index < times.length; index += 1) {
    await seek(video, at(times, index));
    ctx.drawImage(video, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;
    const gray = new Uint8ClampedArray(width * height);
    for (let p = 0, q = 0; p < data.length; p += 4, q += 1) {
      gray[q] = (at(data, p) * 0.299 + at(data, p + 1) * 0.587 + at(data, p + 2) * 0.114) | 0;
      if (index % 6 === 0) {
        const key = `${at(data, p) >> 4},${at(data, p + 1) >> 4},${at(data, p + 2) >> 4}`;
        bins.set(key, (bins.get(key) ?? 0) + 1);
      }
    }

    // Surfaces: a pixel whose neighbours barely differ is flat; a very bright
    // pixel next to a much darker one is a highlight (the gloss signature).
    for (let y = 1; y < height - 1; y += 2) {
      for (let x = 1; x < width - 1; x += 2) {
        const g = at(gray, y * width + x);
        const right = at(gray, y * width + x + 1);
        const down = at(gray, (y + 1) * width + x);
        sampledPixels += 1;
        if (Math.abs(g - right) < 3 && Math.abs(g - down) < 3) flatPixels += 1;
        if (g > 240 && (g - right > 50 || g - down > 50)) specularPixels += 1;
      }
    }

    const previous = grays[grays.length - 1];
    if (previous) {
      let total = 0;
      let moved = 0;
      for (let q = 0; q < gray.length; q += 1) {
        const delta = Math.abs(at(gray, q) - at(previous, q));
        total += delta;
        if (delta > MOVE_PIXEL) moved += 1;
      }
      diffs.push(total / gray.length);
      movedShares.push(moved / gray.length);
    }
    grays.push(gray);

    const second = Math.round(at(times, index));
    if (wanted.has(second) && frameCanvases.every((frame) => Math.abs(frame.atSec - second) > 0.5)) {
      frameCanvases.push({ atSec: second, url: canvas.toDataURL("image/jpeg", 0.7) });
      wanted.delete(second);
    }

    if (onProgress && index % 12 === 0) onProgress(index / times.length);
  }

  // Cuts: a jump between two consecutive samples. A jump that keeps rising over
  // the next samples is a dissolve or a fade, not a cut.
  const cuts: Array<{ atSec: number; kind: "cut" | "dissolve" | "fade" }> = [];
  for (let i = 0; i < diffs.length; i += 1) {
    if (at(diffs, i) < CUT_DIFF) continue;
    const next = at(diffs, i + 1);
    const nextTwo = at(diffs, i + 2);
    const kind = next > CUT_DIFF * 0.5 && nextTwo > CUT_DIFF * 0.35 ? "dissolve" : at(diffs, i) > CUT_DIFF * 2.6 ? "cut" : "fade";
    const lastCut = cuts.length > 0 ? cuts[cuts.length - 1] : null;
    if (lastCut && (i + 1) / SAMPLE_FPS - lastCut.atSec < 0.34) continue;
    cuts.push({ atSec: (i + 1) / SAMPLE_FPS, kind });
  }

  const segments: Array<{ startSec: number; endSec: number; background?: string }> = [];
  let cursor = 0;
  for (const cut of cuts) {
    segments.push({ startSec: cursor, endSec: cut.atSec });
    cursor = cut.atSec;
  }
  segments.push({ startSec: cursor, endSec: durationSec });

  // Each shot's own paper: the dominant colour of a frame taken inside it.
  for (const segment of segments) {
    const atSec = segment.startSec + (segment.endSec - segment.startSec) / 2;
    await seek(video, atSec).catch(() => undefined);
    ctx.drawImage(video, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;
    const counts = new Map<string, number>();
    for (let p = 0; p < data.length; p += 4) {
      const key = `${at(data, p) >> 4},${at(data, p + 1) >> 4},${at(data, p + 2) >> 4}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const channels = top[0].split(",").map((v) => (Number(v) << 4) + 8);
      segment.background = toHex(at(channels, 0), at(channels, 1), at(channels, 2));
    }
  }
  URL.revokeObjectURL(url);

  const cutFrames = new Set(cuts.map((cut) => Math.round(cut.atSec * SAMPLE_FPS) - 1));
  const steady = diffs.filter((_, index) => !cutFrames.has(index) && !cutFrames.has(index + 1));
  const motionEnergy = steady.length > 0 ? steady.reduce((a, b) => a + b, 0) / steady.length : 0;
  const staticRatio = steady.length > 0 ? steady.filter((d) => d < 1).length / steady.length : 1;
  const steadyMoves = movedShares.filter((_, index) => !cutFrames.has(index) && !cutFrames.has(index + 1));
  const movingPixelRatio = steadyMoves.length > 0 ? steadyMoves.reduce((a, b) => a + b, 0) / steadyMoves.length : 0;

  const palette = [...bins.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24)
    .map(([key]) => {
      const channels = key.split(",").map((v) => (Number(v) << 4) + 8);
      return toHex(at(channels, 0), at(channels, 1), at(channels, 2));
    });
  const uniquePalette = [...new Set(palette)].slice(0, 6);
  const background = uniquePalette[0] ?? "#0b0f14";
  const strong =
    uniquePalette
      .slice(0, 6)
      .filter((color) => saturation(color) > 0.35)
      .sort((a, b) => saturation(b) - saturation(a))[0] ?? uniquePalette[1] ?? "#3ca9ff";

  const flatRatio = sampledPixels > 0 ? flatPixels / sampledPixels : 0;
  const specularRatio = sampledPixels > 0 ? specularPixels / sampledPixels : 0;
  // Flat: the picture is mostly one-tone regions. Real 3D needs both depth
  // (few flat regions) and highlights. Everything between is gradient-gloss.
  const objectVerdict: ReferenceMeasurement["objectVerdict"] =
    flatRatio > 0.82 ? "flat" : flatRatio < 0.35 && specularRatio > 0.012 ? "real3d" : "gradient-gloss";

  const measurement: ReferenceMeasurement = {
    durationSec,
    width: video.videoWidth || 1080,
    height: video.videoHeight || 1920,
    cutCount: cuts.filter((cut) => cut.kind === "cut").length,
    dissolveCount: cuts.filter((cut) => cut.kind === "dissolve").length,
    fadeCount: cuts.filter((cut) => cut.kind === "fade").length,
    staticRatio,
    movingPixelRatio,
    motionEnergy,
    palette: uniquePalette,
    background,
    strong,
    flatRatio,
    specularRatio,
    objectVerdict,
    segments,
  };

  const frames = frameCanvases
    .sort((a, b) => a.atSec - b.atSec)
    .slice(0, 9)
    .map((frame) => ({ mimeType: "image/jpeg", data: frame.url.split(",")[1] ?? "" }))
    .filter((frame) => frame.data.length > 0);

  onProgress?.(1);
  return { measurement, frames };
}
