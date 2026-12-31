/**
 * Frame renderer.
 *
 * The studio draws scenes on a canvas instead of rasterizing DOM: the same
 * numbers that drive the pack's HTML stage (measured palette, type scale,
 * easings, entry durations) drive this renderer, so a proof comes out of the
 * browser without a headless Chrome on the server.
 */
import type { DirectorSheet, SheetScene } from "@median/schema";

export interface StyleTokens {
  fontFamily: string;
  look?: "glossy" | "editorial";
  heroRatio?: number;
  paperLight?: string;
  paperDark?: string;
  palette: { paper: string; ink: string; accent: string; muted: string; dark: string };
  typeScale: { hero: number; accent: number; body: number; label: number };
  motion: { entry: number; spring: number; stagger: number; exit: number };
}

const FALLBACK: StyleTokens = {
  fontFamily: '"IBM Plex Sans Arabic", sans-serif',
  palette: { paper: "#FFFFFF", ink: "#0B0F14", accent: "#3CA9FF", muted: "#6B7785", dark: "#0E1520" },
  typeScale: { hero: 0.11, accent: 0.085, body: 0.032, label: 0.024 },
  motion: { entry: 0.34, spring: 0.5, stagger: 0.06, exit: 0.18 },
};

const easeOut = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const spring = (t: number): number => {
  if (t >= 1) return 1;
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

export interface FrameState {
  width: number;
  height: number;
  tokens: StyleTokens;
  sheet: DirectorSheet;
}

export const sceneAt = (sheet: DirectorSheet, time: number): SheetScene | null =>
  sheet.scenes.find((scene) => time >= scene.startSec && time < scene.endSec) ??
  sheet.scenes[sheet.scenes.length - 1] ??
  null;

const hexToRgba = (hex: string, alpha: number): string => {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const int = Number.parseInt(full, 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const mixWithWhite = (hex: string, amount: number): string => {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const int = Number.parseInt(full, 16);
  const parts = [(int >> 16) & 255, (int >> 8) & 255, int & 255].map((c) => Math.round(c + (255 - c) * amount));
  return `#${parts.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
};

const luminance = (hex: string): number => {
  const value = hex.replace("#", "");
  const int = Number.parseInt(value.length === 3 ? value.split("").map((c) => c + c).join("") : value, 16);
  return (0.2126 * ((int >> 16) & 255) + 0.7152 * ((int >> 8) & 255) + 0.0722 * (int & 255)) / 255;
};

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** One glossy object with a soft ground shadow, in the pack's accent color. */
function glossy(
  ctx: CanvasRenderingContext2D,
  kind: string,
  cx: number,
  cy: number,
  size: number,
  color: string,
  progress: number,
  phase: number,
): void {
  const scale = spring(progress);
  if (scale <= 0.001) return;
  const float = Math.sin(phase * Math.PI * 2) * size * 0.012;
  ctx.save();
  ctx.translate(cx, cy + float);
  ctx.scale(scale, scale);
  ctx.shadowColor = hexToRgba("#0B0F14", 0.18);
  ctx.shadowBlur = size * 0.22;
  ctx.shadowOffsetY = size * 0.09;

  const gradient = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  gradient.addColorStop(0, hexToRgba(color, 1));
  gradient.addColorStop(1, hexToRgba(color, 0.78));

  if (kind === "coin") {
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = hexToRgba("#FFFFFF", 0.55);
    ctx.lineWidth = size * 0.02;
    ctx.beginPath();
    ctx.arc(0, 0, size / 2 - size * 0.035, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === "wallet") {
    roundedRect(ctx, -size * 0.46, -size * 0.3, size * 0.92, size * 0.6, size * 0.09);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.fillStyle = hexToRgba("#FFFFFF", 0.35);
    roundedRect(ctx, -size * 0.46, -size * 0.3, size * 0.92, size * 0.16, size * 0.08);
    ctx.fill();
    ctx.strokeStyle = hexToRgba("#FFFFFF", 0.5);
    ctx.lineWidth = size * 0.012;
    roundedRect(ctx, -size * 0.12, -size * 0.04, size * 0.24, size * 0.08, size * 0.04);
    ctx.stroke();
  } else if (kind === "stack") {
    for (let index = 2; index >= 0; index -= 1) {
      const offset = index * size * 0.06;
      roundedRect(ctx, -size * 0.3 + offset, -size * 0.2 - offset, size * 0.6, size * 0.4, size * 0.07);
      ctx.fillStyle = hexToRgba(color, 0.9 - index * 0.18);
      ctx.fill();
    }
  } else if (kind === "pill") {
    roundedRect(ctx, -size * 0.42, -size * 0.12, size * 0.84, size * 0.24, size * 0.12);
    ctx.fillStyle = gradient;
    ctx.fill();
  } else if (kind === "arrow") {
    ctx.strokeStyle = color;
    ctx.lineWidth = size * 0.05;
    ctx.lineCap = "round";
    const travel = easeOut(progress);
    ctx.beginPath();
    ctx.moveTo(-size * 0.4, 0);
    ctx.lineTo(-size * 0.4 + size * 0.7 * travel, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(size * 0.3 * travel - size * 0.4 + size * 0.08, -size * 0.09);
    ctx.lineTo(size * 0.3 * travel - size * 0.4 + size * 0.18, 0);
    ctx.lineTo(size * 0.3 * travel - size * 0.4 + size * 0.08, size * 0.09);
    ctx.stroke();
  } else if (kind === "sparkle") {
    ctx.strokeStyle = hexToRgba(color, 0.9);
    ctx.lineWidth = size * 0.035;
    ctx.lineCap = "round";
    for (let index = 0; index < 4; index += 1) {
      const angle = (Math.PI / 2) * index + phase * Math.PI;
      const inner = size * 0.12 * scale;
      const outer = size * 0.34 * scale;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      ctx.stroke();
    }
  } else if (kind === "bar" || kind === "divider") {
    ctx.shadowColor = "transparent";
    ctx.fillStyle = hexToRgba(color, 1);
    const width = size * 0.8 * easeOut(progress);
    roundedRect(ctx, -width / 2, kind === "bar" ? -size * 0.35 : -size * 0.02, width, kind === "bar" ? size * 0.7 : size * 0.04, size * 0.03);
    ctx.fill();
  } else {
    roundedRect(ctx, -size * 0.42, -size * 0.28, size * 0.84, size * 0.56, size * 0.08);
    ctx.fillStyle = gradient;
    ctx.fill();
  }
  ctx.restore();
}

/** Draws the frame at `time` seconds. Pure: same input, same pixels. */
export function drawFrame(ctx: CanvasRenderingContext2D, state: FrameState, time: number): void {
  const { width, height, tokens, sheet } = state;
  const scene = sceneAt(sheet, time);
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const raw = scene?.accentColor ?? tokens.palette.accent;
  // A measured accent can be very dark; lift it so it reads on paper.
  const accent = luminance(raw) < 0.18 ? mixWithWhite(raw, 0.35) : raw;
  const paper = tokens.paperLight ?? tokens.palette.paper;
  const ink = tokens.palette.ink;

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  // Soft field of light behind the object, so the frame never reads flat.
  const glow = ctx.createRadialGradient(width / 2, height * 0.38, 0, width / 2, height * 0.38, width * 1.05);
  glow.addColorStop(0, hexToRgba(accent, 0.2));
  glow.addColorStop(0.55, hexToRgba(accent, 0.07));
  glow.addColorStop(1, hexToRgba(accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  if (tokens.look === "editorial") {
    ctx.strokeStyle = hexToRgba(ink, 0.05);
    ctx.lineWidth = Math.max(1, width * 0.0015);
    const step = width / 8;
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  if (!scene) {
    ctx.restore();
    return;
  }

  const local = Math.max(0, time - scene.startSec);
  const sceneDuration = Math.max(0.001, scene.endSec - scene.startSec);

  const landscape = width > height;
  const square = Math.abs(width - height) < width * 0.08;
  // Portrait stacks object over text; landscape puts them side by side.
  const objectSize = landscape ? Math.min(width * 0.3, height * 0.42) : Math.min(width * 0.6, height * 0.26);
  const objectY = landscape ? height * 0.5 : square ? height * 0.36 : height * 0.33;
  const textCenterX = landscape ? width * 0.66 : width / 2;
  const objectProgress = easeOut(Math.min(1, local / Math.max(0.2, tokens.motion.entry * 2)));
  const phase = (local / Math.max(0.8, sceneDuration)) % 1;

  scene.elements.slice(0, 2).forEach((element, index) => {
    const baseX = landscape ? width * 0.28 : width / 2;
    const offset = scene.elements.length > 1 ? (index === 0 ? -width * 0.06 : width * 0.06) : 0;
    glossy(
      ctx,
      element.name,
      baseX + offset,
      objectY + (index === 1 ? objectSize * 0.18 : 0),
      objectSize * (index === 1 ? 0.7 : 1),
      accent,
      objectProgress,
      phase + index * 0.25,
    );
  });

  // Text: word by word on the transcript's own timing.
  const lines = scene.onScreenText.slice(0, 2);
  const heroSize = landscape
    ? Math.min(width * 0.062, height * 0.115)
    : Math.min(width * (tokens.heroRatio ?? 0.115), height * 0.075);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  let cursorY = landscape ? height * 0.42 : square ? height * 0.62 : height * 0.635;
  lines.forEach((line, lineIndex) => {
    const words = line.split(/\s+/).filter(Boolean);
    const size = lineIndex === 0 ? heroSize : heroSize * 0.62;
    ctx.font = `700 ${size}px ${tokens.fontFamily}`;
    const gap = size * 0.18;
    const widths = words.map((word) => ctx.measureText(word).width);
    const total = widths.reduce((sum, value) => sum + value, 0) + gap * Math.max(0, words.length - 1);
    let cursorX = textCenterX + total / 2;
    words.forEach((word, wordIndex) => {
      const timing = scene.words[Math.min(wordIndex + lineIndex * 3, scene.words.length - 1)];
      const wordStart = timing ? timing.startSec - scene.startSec : local * 0.5 + wordIndex * 0.08;
      const appear = Math.min(1, Math.max(0, (local - wordStart) / Math.max(0.12, tokens.motion.entry * 0.6)));
      const eased = easeOut(appear);
      const w = widths[wordIndex] ?? 0;
      cursorX -= w;
      ctx.save();
      ctx.globalAlpha = eased;
      ctx.translate(cursorX + w / 2, cursorY + (1 - eased) * size * 0.35);
      ctx.fillStyle = ink;
      ctx.fillText(word, 0, 0);
      ctx.restore();
      cursorX -= gap;
    });
    cursorY += size * 1.15;
  });

  // Accent underline draws under the last line, the style's own gesture.
  const underlineProgress = easeOut(Math.min(1, Math.max(0, (local - 0.3) / 0.55)));
  if (underlineProgress > 0) {
    const lineWidth = width * 0.34 * underlineProgress;
    ctx.fillStyle = accent;
    const underlineY = cursorY + heroSize * 0.06;
    roundedRect(ctx, textCenterX - lineWidth / 2, underlineY, lineWidth, Math.max(4, height * 0.005), 99);
    ctx.fill();
  }

  // Idle life: a progress dot that keeps the frame from freezing.
  const pulse = 0.5 + 0.5 * Math.sin(local * Math.PI * 1.4);
  ctx.fillStyle = hexToRgba(accent, 0.25 + 0.35 * pulse);
  ctx.beginPath();
  ctx.arc(textCenterX, height * (landscape ? 0.86 : 0.9), width * 0.012 * (0.85 + 0.3 * pulse), 0, Math.PI * 2);
  ctx.fill();

  // Transitions between scenes.
  const remaining = scene.endSec - time;
  if (scene.transition.out === "whip" && remaining < scene.transition.durationSec) {
    const p = 1 - remaining / Math.max(0.001, scene.transition.durationSec);
    ctx.fillStyle = hexToRgba(ink, 0.12 * easeInOut(p));
    ctx.fillRect(0, 0, width, height);
    const shift = easeInOut(p) * width * 0.35;
    ctx.fillStyle = hexToRgba(paper, 0.9 * p);
    ctx.fillRect(0, 0, shift, height);
  } else if (scene.transition.out === "dissolve" && remaining < scene.transition.durationSec) {
    const p = 1 - remaining / Math.max(0.001, scene.transition.durationSec);
    ctx.fillStyle = hexToRgba(paper, easeInOut(p));
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}
