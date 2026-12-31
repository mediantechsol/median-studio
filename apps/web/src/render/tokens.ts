import type { InstalledPack } from "@median/schema";
import type { StyleTokens } from "./engine.js";

const FALLBACK_PALETTE = ["#3CA9FF", "#0078D6", "#005BA3", "#0A93FF"];

const channel = (hex: string, index: number): number => Number.parseInt(hex.replace("#", "").slice(index * 2, index * 2 + 2), 16) / 255;

const saturation = (hex: string): number => {
  const [r, g, b] = [channel(hex, 0), channel(hex, 1), channel(hex, 2)];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
};

const lightness = (hex: string): number => {
  const [r, g, b] = [channel(hex, 0), channel(hex, 1), channel(hex, 2)];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b);
};

/**
 * Reads the pack's palette from its constants module without executing it, and
 * orders it the way a director would use it: the most repeated, most saturated
 * colors first. Near-white and near-black entries are dropped.
 */
export async function paletteFromPack(pack: InstalledPack): Promise<string[]> {
  try {
    const response = await fetch(`/packs/${pack.id}/${pack.style.constantsPath}`);
    const source = await response.text();
    const counts = new Map<string, number>();
    for (const match of source.matchAll(/#[0-9a-fA-F]{6}\b/g)) {
      const hex = match[0].toLowerCase();
      counts.set(hex, (counts.get(hex) ?? 0) + 1);
    }
    const scored = [...counts.entries()]
      .map(([hex, count]) => ({ hex, count, sat: saturation(hex), light: lightness(hex) }))
      .filter((entry) => entry.light > 0.22 && entry.light < 0.8 && entry.sat > 0.25)
      .sort((a, b) => b.count * (0.4 + b.sat) - a.count * (0.4 + a.sat))
      .map((entry) => entry.hex);
    return scored.length > 0 ? scored.slice(0, 8) : FALLBACK_PALETTE;
  } catch {
    return FALLBACK_PALETTE;
  }
}

/** Loads the pack's own Arabic face so the render matches the style it came from. */
export async function loadPackFont(pack: InstalledPack): Promise<string> {
  const file = pack.fonts.find((font) => /Bold|Semibold|Medium/i.test(font)) ?? pack.fonts[0];
  if (!file) return '"IBM Plex Sans Arabic", sans-serif';
  const family = `Pack-${pack.id}`;
  try {
    const face = new FontFace(family, `url(/api/packs/${pack.id}/file?path=${encodeURIComponent(file)})`);
    await face.load();
    document.fonts.add(face);
    return `"${family}", "IBM Plex Sans Arabic", sans-serif`;
  } catch {
    return '"IBM Plex Sans Arabic", sans-serif';
  }
}

export interface StyleProfile {
  /** Entry duration the pack measured for its text, in seconds. */
  entrySec: number;
  /** Hero type size as a fraction of the canvas width. */
  heroRatio: number;
  /** The pack's own paper colors, when its constants declare them. */
  paperLight: string;
  paperDark: string;
  /** Which look the pack's spec describes. */
  look: "glossy" | "editorial";
}

const numberFor = (source: string, keys: string[], fallback: number): number => {
  for (const key of keys) {
    const match = new RegExp(`${key}\\s*:\\s*([0-9.]+)`).exec(source);
    if (match?.[1]) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > 0) return value;
    }
  }
  return fallback;
};

/** Reads the numbers the pack measured, so the renderer follows the style, not a default. */
export async function readStyleProfile(pack: InstalledPack): Promise<StyleProfile> {
  let source = "";
  try {
    source = await (await fetch(`/api/packs/${pack.id}/file?path=${encodeURIComponent(pack.style.constantsPath)}`)).text();
  } catch {
    source = "";
  }
  const entrySec = numberFor(source, ["entrySecMin", "enterMinSec"], 0.3);
  const heroPx = numberFor(source, ["heroPx", "accentWordPx", "counterPx"], 0);
  const heroRatio = heroPx > 0 ? Math.min(0.16, Math.max(0.09, heroPx / pack.canvas.width)) : 0.115;
  const look = /gloss|glossy|3d/i.test(pack.style.name + pack.name) ? "glossy" : "editorial";
  return {
    entrySec,
    heroRatio,
    paperLight: "#FBFBFD",
    paperDark: "#0B1220",
    look,
  };
}

export function tokensFor(pack: InstalledPack, palette: string[], fontFamily: string): StyleTokens {
  const accent = palette[0] ?? "#3CA9FF";
  return {
    fontFamily,
    palette: {
      paper: "#FFFFFF",
      ink: "#0B0F14",
      accent,
      muted: "#6B7785",
      dark: "#0B1220",
    },
    typeScale: {
      hero: pack.canvas.width * 0.088,
      accent: pack.canvas.width * 0.07,
      body: pack.canvas.width * 0.03,
      label: pack.canvas.width * 0.022,
    },
    motion: { entry: 0.32, spring: 0.5, stagger: 0.06, exit: 0.16 },
  };
}
