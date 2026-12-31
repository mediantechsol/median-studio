import type { PackIssue, StylePackManifest } from "./pack.js";
import type { DirectorSheet, SheetScene } from "./sheet.js";

/** Existence probe injected by the caller so this module stays dependency-free. */
export type Exists = (relativePath: string) => boolean;

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Checks a pack manifest against the files it claims.
 * Returns issues; an empty list means the pack can run.
 */
export function validateManifest(manifest: StylePackManifest, exists: Exists): PackIssue[] {
  const issues: PackIssue[] = [];
  const need = (code: string, message: string, path?: string): void => {
    issues.push(path === undefined ? { code, message } : { code, message, path });
  };

  if (manifest.formatVersion !== 1) need("pack.format", "unsupported pack format version");
  if (!manifest.id.trim()) need("pack.id", "pack id is empty");
  if (manifest.canvas.width <= 0 || manifest.canvas.height <= 0 || manifest.canvas.fps <= 0) {
    need("pack.canvas", "canvas width, height and fps must be positive");
  }

  const required: Array<[string, string]> = [
    ["style.specPath", manifest.style.specPath],
    ["style.constantsPath", manifest.style.constantsPath],
  ];
  // A pack the studio's canvas renderer draws has no stage of its own.
  if (!manifest.capabilities?.canvasRenderer) {
    required.push(
      ["engine.stagePath", manifest.engine.stagePath],
      ["engine.renderPath", manifest.engine.renderPath],
      ["engine.audioPath", manifest.engine.audioPath],
    );
  }
  if (manifest.engine.motionLibPath) required.push(["engine.motionLibPath", manifest.engine.motionLibPath]);

  for (const [field, path] of required) {
    if (!path) need("pack.missing-field", `${field} is required`, field);
    else if (!exists(path)) need("pack.missing-file", `${field} points at a missing file`, path);
  }

  for (const font of manifest.fonts) {
    if (!exists(font)) need("pack.missing-file", "font file is missing", font);
  }
  for (const mount of manifest.mounts) {
    if (!exists(mount.source)) need("pack.missing-file", "mount source is missing", mount.source);
  }

  return issues;
}

/**
 * Checks a director sheet against the skill's non-negotiables (§3, §4, §7).
 * The studio surfaces these before a render, so a thin idea is caught here.
 */
export function validateSheet(sheet: DirectorSheet): PackIssue[] {
  const issues: PackIssue[] = [];
  const push = (code: string, message: string, sceneId?: string): void => {
    issues.push(sceneId === undefined ? { code, message } : { code, message, path: sceneId });
  };

  if (sheet.scenes.length === 0) push("sheet.empty", "the sheet has no scenes");

  const sorted = [...sheet.scenes].sort((a, b) => a.index - b.index);
  sorted.forEach((scene, position) => {
    if (scene.index !== position + 1) push("sheet.order", "scene indexes must be contiguous from 1", scene.id);
    if (scene.endSec <= scene.startSec) push("sheet.time", "scene end must be after its start", scene.id);
    if (scene.onScreenText.some((line) => line.trim().split(/\s+/).length > 3)) {
      push("sheet.text", "on-screen text allows at most three words per line", scene.id);
    }
    if (!HEX.test(scene.accentColor)) push("sheet.color", "accentColor must be a single #rrggbb value", scene.id);
    if (!scene.idea.object.trim() || !scene.idea.action.trim() || !scene.idea.result.trim()) {
      push("sheet.idea", "idea needs an object, an action and a visible result", scene.id);
    }
    if (scene.elements.length === 0) push("sheet.elements", "scene has no elements", scene.id);
    if (scene.sfx.some((fx) => fx.levelDb < 10 || fx.levelDb > 18)) {
      push("sheet.sfx", "SFX must sit 10–18 dB under the voice-over", scene.id);
    }
    const previous = sorted[position - 1];
    if (previous && Math.abs(previous.endSec - scene.startSec) > 0.034) {
      push("sheet.gap", "scene start must meet the previous scene end (±1 frame)", scene.id);
    }
  });

  return issues;
}

/** Convenience for the UI: is this scene idea strong enough to implement? */
export function isIdeaThin(scene: SheetScene): boolean {
  return scene.idea.object.trim().length === 0 || scene.idea.result.trim().length === 0;
}
