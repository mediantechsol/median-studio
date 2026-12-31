import { existsSync, promises as fs } from "node:fs";
import path from "node:path";
import {
  PACK_FORMAT_VERSION,
  validateManifest,
  type InstalledPack,
  type PackIssue,
  type PackMount,
  type StylePackManifest,
} from "@median/schema";
import { exists, measureTree, readJson, writeJson } from "./fs.js";

const MANIFEST = "pack.json";

export class PackError extends Error {
  constructor(message: string, readonly issues: PackIssue[] = []) {
    super(message);
    this.name = "PackError";
  }
}

/** Reads `pack.json` from a pack folder. */
export async function readManifest(packDir: string): Promise<StylePackManifest> {
  const file = path.join(packDir, MANIFEST);
  if (!(await exists(file))) throw new PackError(`no ${MANIFEST} in ${packDir}`);
  return readJson<StylePackManifest>(file);
}

/** Loads one installed pack with its validation issues. */
export async function loadPack(packDir: string): Promise<InstalledPack> {
  const manifest = await readManifest(packDir);
  const issues = validateManifest(manifest, (relative) => {
    try {
      return requireExists(path.join(packDir, relative));
    } catch {
      return false;
    }
  });
  const { sizeBytes, fileCount } = await measureTree(packDir);
  return { ...manifest, dir: packDir, sizeBytes, fileCount, issues };
}

/** Loads every pack under a packs root, sorted by name. */
export async function listPacks(packsRoot: string): Promise<InstalledPack[]> {
  if (!(await exists(packsRoot))) return [];
  const entries = await fs.readdir(packsRoot, { withFileTypes: true });
  const packs: InstalledPack[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const dir = path.join(packsRoot, entry.name);
    if (!(await exists(path.join(dir, MANIFEST)))) continue;
    try {
      packs.push(await loadPack(dir));
    } catch {
      // A broken pack must not take the library down; it is reported by the import path.
    }
  }
  return packs.sort((a, b) => a.name.localeCompare(b.name, "ar"));
}

/**
 * Installs a pack folder into the packs root.
 * When the folder has no `pack.json` the layout is detected from the files the
 * Montage Skill mandates, so existing packs install without hand editing.
 */
export async function importPack(sourceDir: string, packsRoot: string): Promise<InstalledPack> {
  if (!(await exists(sourceDir))) throw new PackError(`source folder not found: ${sourceDir}`);

  const detected = !(await exists(path.join(sourceDir, MANIFEST)));
  const manifest = detected ? await detectManifest(sourceDir) : await readManifest(sourceDir);

  const target = path.join(packsRoot, manifest.id);
  if (path.resolve(target) !== path.resolve(sourceDir)) {
    await fs.rm(target, { recursive: true, force: true });
    await fs.cp(sourceDir, target, { recursive: true, dereference: true });
  }
  // A hand-built pack gets its manifest written once, so every later load is a plain read.
  if (detected) await writeJson(path.join(target, MANIFEST), manifest);

  const installed = await loadPack(target);
  if (installed.issues.length > 0) {
    throw new PackError(`pack "${manifest.id}" is incomplete`, installed.issues);
  }
  await writeManifestDoc(installed);
  return installed;
}

/** Derives a manifest from a pack built by hand (the two packs we already have). */
export async function detectManifest(packDir: string): Promise<StylePackManifest> {
  const issues: PackIssue[] = [];
  const pick = async (pattern: RegExp, dir: string, code: string): Promise<string> => {
    const full = path.join(packDir, dir);
    const entries = (await exists(full)) ? await fs.readdir(full) : [];
    const hit = entries.find((name) => pattern.test(name));
    if (!hit) {
      issues.push({ code, message: `nothing matching ${pattern} in ${dir}/`, path: dir });
      return "";
    }
    return path.join(dir, hit);
  };

  const specPath = await pick(/\.md$/, "styles", "pack.detect.spec");
  const constantsPath = await pick(/\.constants\.js$/, "styles", "pack.detect.constants");
  const stagePath = await pick(/^page\.html$/, "engine", "pack.detect.stage");
  const renderPath = await pick(/^render\.mjs$/, "engine", "pack.detect.render");
  const audioPath = await pick(/^build_audio\.py$/, "engine", "pack.detect.audio");
  const motionLibPath = (await exists(path.join(packDir, "engine/lib/motion-lib.js")))
    ? "engine/lib/motion-lib.js"
    : (await exists(path.join(packDir, "engine/motion-lib.js")))
      ? "engine/motion-lib.js"
      : "";

  const fontsDir = path.join(packDir, "fonts");
  const fonts = (await exists(fontsDir))
    ? (await fs.readdir(fontsDir)).filter((f) => /\.(otf|ttf|woff2?)$/i.test(f)).map((f) => path.join("fonts", f))
    : [];

  const sfx = await listFiles(path.join(packDir, "assets/sfx"), "assets/sfx");
  const brand = await listFiles(path.join(packDir, "assets/brand"), "assets/brand");
  const audio = await listFiles(path.join(packDir, "assets/audio"), "assets/audio");

  const styleName = specPath ? path.basename(specPath, ".md") : path.basename(packDir);
  const displayName = await readPackTitle(packDir, styleName);
  const mounts = await detectMounts(packDir, stagePath);
  const canvas = await detectCanvas(path.join(packDir, stagePath));

  if (issues.length > 0) throw new PackError(`could not read the pack layout in ${packDir}`, issues);

  const id = (styleName || path.basename(packDir)).replace(/[^a-z0-9-]+/gi, "-").toLowerCase();

  return {
    formatVersion: PACK_FORMAT_VERSION,
    id,
    name: displayName,
    version: "1.0.0",
    createdAt: new Date().toISOString(),
    style: { name: styleName, specPath, constantsPath },
    canvas,
    engine: motionLibPath
      ? { stagePath, renderPath, audioPath, motionLibPath }
      : { stagePath, renderPath, audioPath },
    mounts,
    fonts,
    assets: { sfx, brand, audio },
    examples: await listFiles(path.join(packDir, "engine/reference"), "engine/reference"),
    notes: "manifest detected from an existing pack layout",
  };
}

/**
 * A stage page references its styles relatively. When those references point
 * outside the folder the page lives in, the run directory needs a mount.
 */
async function detectMounts(packDir: string, stagePath: string): Promise<PackMount[]> {
  const stageFile = path.join(packDir, stagePath);
  if (!(await exists(stageFile))) return [];
  const html = await fs.readFile(stageFile, "utf8");
  const stageDir = path.posix.dirname(stagePath);
  const mounts: PackMount[] = [];
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? "");
  for (const ref of refs) {
    if (/^(https?:)?\/\//.test(ref) || ref.startsWith("data:")) continue;
    const resolved = path.posix.normalize(path.posix.join(stageDir, ref));
    if (!(await exists(path.join(packDir, resolved)))) {
      const root = ref.replace(/^(\.\.\/)+/, "").split("/")[0];
      if (root && (await exists(path.join(packDir, root)))) {
        const target = path.posix.join(stageDir, root);
        if (!mounts.some((m) => m.target === target)) mounts.push({ source: root, target });
      }
    }
  }
  return mounts;
}

async function detectCanvas(stageFile: string): Promise<{ width: number; height: number; fps: number }> {
  const fallback = { width: 1080, height: 1920, fps: 30 };
  if (!(await exists(stageFile))) return fallback;
  const html = await fs.readFile(stageFile, "utf8");
  const w = /width:\s*(\d+)px/.exec(html)?.[1];
  const h = /height:\s*(\d+)px/.exec(html)?.[1];
  return {
    width: w ? Number(w) : fallback.width,
    height: h ? Number(h) : fallback.height,
    fps: fallback.fps,
  };
}

/** A pack's README heading is its human name; the style file name is the machine one. */
async function readPackTitle(packDir: string, fallback: string): Promise<string> {
  const readme = path.join(packDir, "README-PACK.md");
  if (!(await exists(readme))) return fallback;
  const first = (await fs.readFile(readme, "utf8")).split("\n").find((line) => line.startsWith("# "));
  return first ? first.replace(/^#\s+/, "").trim() : fallback;
}

async function listFiles(dir: string, prefix: string): Promise<string[]> {
  if (!(await exists(dir))) return [];
  return (await fs.readdir(dir))
    .filter((name) => !name.startsWith("."))
    .map((name) => path.posix.join(prefix, name));
}

/** Writes the human-readable manifest the skill requires next to `pack.json`. */
export async function writeManifestDoc(pack: InstalledPack): Promise<void> {
  const rows: string[] = [];
  const walk = async (relative: string): Promise<void> => {
    const full = path.join(pack.dir, relative);
    const entries = await fs.readdir(full, { withFileTypes: true });
    for (const entry of entries) {
      const next = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) await walk(next);
      else rows.push(`| \`${next}\` | ${(await fs.stat(path.join(pack.dir, next))).size} |`);
    }
  };
  await walk(".");
  const body = [
    `# بيان الحزمة — ${pack.name}`,
    "",
    `- المعرّف: \`${pack.id}\` · الإصدار: \`${pack.version}\` · صيغة: \`${pack.formatVersion}\``,
    `- الستايل: \`${pack.style.name}\``,
    `- المسرح: \`${pack.engine.stagePath}\` · ${pack.canvas.width}×${pack.canvas.height} @ ${pack.canvas.fps}fps`,
    `- عدد الملفات: ${pack.fileCount} · الحجم: ${(pack.sizeBytes / 1024 / 1024).toFixed(2)} م.ب`,
    "",
    "| الملف | البايت |",
    "| :--- | ---: |",
    ...rows.sort(),
    "",
  ].join("\n");
  await fs.writeFile(path.join(pack.dir, "pack-manifest.md"), body, "utf8");
}

function requireExists(file: string): boolean {
  return existsSync(file);
}
