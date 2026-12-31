/**
 * Style pack manifest — the contract between a pack on disk and the studio.
 * A pack is a folder. `pack.json` declares where everything lives, so the
 * engine never guesses a layout and a pack stays valid after the product moves.
 */

export const PACK_FORMAT_VERSION = 1 as const;

/** A directory that must be visible at `target` inside the run directory. */
export interface PackMount {
  /** Path inside the pack, e.g. "styles". */
  source: string;
  /** Path inside the run directory the stage expects, e.g. "engine/styles". */
  target: string;
}

export interface PackCanvas {
  width: number;
  height: number;
  fps: number;
}

export interface PackStyleRefs {
  /** Measured style spec (the seven sections), markdown. */
  specPath: string;
  /** Motion constants module that defines `window.STYLE`. */
  constantsPath: string;
}

export interface PackEngineRefs {
  /** Render stage page (HTML). */
  stagePath: string;
  /** Deterministic frame renderer (node script). */
  renderPath: string;
  /** Audio mix builder (python script). */
  audioPath: string;
  /** Optional style-agnostic motion library. */
  motionLibPath?: string;
}

export interface PackAssets {
  sfx: string[];
  brand: string[];
  audio: string[];
}

export interface StylePackManifest {
  formatVersion: typeof PACK_FORMAT_VERSION;
  id: string;
  name: string;
  version: string;
  createdAt: string;
  style: PackStyleRefs & { name: string };
  canvas: PackCanvas;
  engine: PackEngineRefs;
  mounts: PackMount[];
  fonts: string[];
  assets: PackAssets;
  /** Example scenes shipped with the pack. Read as reference, never executed. */
  examples: string[];
  notes?: string;
}

/** A pack as the studio sees it: manifest plus its place on disk. */
export interface InstalledPack extends StylePackManifest {
  /** Absolute path of the pack folder. */
  dir: string;
  /** Bytes on disk. */
  sizeBytes: number;
  /** File count, for the library card. */
  fileCount: number;
  /** Validation problems found while loading. Empty means the pack is usable. */
  issues: PackIssue[];
}

export interface PackIssue {
  code: string;
  message: string;
  path?: string;
}
