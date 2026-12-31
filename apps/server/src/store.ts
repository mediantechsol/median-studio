import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  DirectorSheet,
  PackCanvas,
  ProjectMeta,
  ProjectStatus,
  ProjectSummary,
  SourceAsset,
  SourceKind,
} from "@median/schema";
import { readJson, writeJson } from "@median/engine";
import { projectsDir, settingsFile } from "./config.js";
import { HttpError } from "./http.js";

const META = "project.json";
const SHEET = "sheet/director-sheet.json";

const projectPath = (id: string): string => path.join(projectsDir(), id);

export async function ensureDataDirs(): Promise<void> {
  await fs.mkdir(projectsDir(), { recursive: true });
}

export async function listProjects(): Promise<ProjectSummary[]> {
  await ensureDataDirs();
  const entries = await fs.readdir(projectsDir(), { withFileTypes: true });
  const projects: ProjectSummary[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const meta = await readJson<ProjectMeta>(path.join(projectPath(entry.name), META));
      const sheet = await readSheetOrNull(entry.name);
      projects.push({ ...meta, sceneCount: sheet?.scenes.length ?? 0 });
    } catch {
      // An unreadable project is skipped rather than breaking the list.
    }
  }
  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProject(id: string): Promise<ProjectMeta> {
  try {
    return await readJson<ProjectMeta>(path.join(projectPath(id), META));
  } catch {
    throw new HttpError(404, `project not found: ${id}`);
  }
}

export async function createProject(input: {
  name: string;
  packId: string;
  packVersion: string;
  canvas: PackCanvas;
}): Promise<ProjectMeta> {
  const id = randomUUID();
  const now = new Date().toISOString();
  const meta: ProjectMeta = {
    id,
    name: input.name.trim() || "مشروع بلا اسم",
    createdAt: now,
    updatedAt: now,
    packId: input.packId,
    packVersion: input.packVersion,
    canvas: input.canvas,
    status: "draft",
    sources: [],
    sheetVersion: 0,
    renders: [],
  };
  const dir = projectPath(id);
  for (const sub of ["source", "sheet", "renders", "exports", "work"]) {
    await fs.mkdir(path.join(dir, sub), { recursive: true });
  }
  await writeJson(path.join(dir, META), meta);
  return meta;
}

export async function updateProject(id: string, patch: Partial<Pick<ProjectMeta, "name" | "status">>): Promise<ProjectMeta> {
  const meta = await getProject(id);
  const next: ProjectMeta = {
    ...meta,
    ...(patch.name === undefined ? {} : { name: patch.name }),
    ...(patch.status === undefined ? {} : { status: patch.status }),
    updatedAt: new Date().toISOString(),
  };
  await writeJson(path.join(projectPath(id), META), next);
  return next;
}

export async function deleteProject(id: string): Promise<void> {
  await fs.rm(projectPath(id), { recursive: true, force: true });
}

export async function saveSource(
  id: string,
  kind: SourceKind,
  filename: string,
  bytes: Buffer,
): Promise<ProjectMeta> {
  const meta = await getProject(id);
  const safeName = path.basename(filename).replace(/[^\w.\-\u0600-\u06FF]+/g, "-");
  const target = path.join(projectPath(id), "source", `${kind}-${safeName}`);
  await fs.writeFile(target, bytes);

  const asset: SourceAsset = {
    kind,
    filename: safeName,
    bytes: bytes.length,
    addedAt: new Date().toISOString(),
  };
  const sources = [...meta.sources.filter((source) => source.kind !== kind), asset];
  const status: ProjectStatus = sources.some((source) => source.kind === "voiceover") ? "source_ready" : meta.status;
  const next: ProjectMeta = { ...meta, sources, status, updatedAt: new Date().toISOString() };
  await writeJson(path.join(projectPath(id), META), next);
  return next;
}

export async function readSheetOrNull(id: string): Promise<DirectorSheet | null> {
  try {
    return await readJson<DirectorSheet>(path.join(projectPath(id), SHEET));
  } catch {
    return null;
  }
}

export async function readSheet(id: string): Promise<DirectorSheet> {
  const sheet = await readSheetOrNull(id);
  if (!sheet) throw new HttpError(404, "this project has no director sheet yet");
  return sheet;
}

export async function writeSheet(id: string, sheet: DirectorSheet): Promise<DirectorSheet> {
  const meta = await getProject(id);
  const now = new Date().toISOString();
  const next: DirectorSheet = { ...sheet, updatedAt: now };
  await writeJson(path.join(projectPath(id), SHEET), next);
  const status: ProjectStatus = meta.status === "draft" ? "sheet_ready" : meta.status;
  await writeJson(path.join(projectPath(id), META), {
    ...meta,
    sheetVersion: next.version,
    status,
    updatedAt: now,
  } satisfies ProjectMeta);
  return next;
}

const TRANSCRIPT = "work/transcript.json";

export interface StoredTranscript {
  transcript: string;
  words: Array<{ text: string; startSec: number; endSec: number }>;
  model: string;
  createdAt: string;
}

export async function readTranscript(id: string): Promise<StoredTranscript | null> {
  try {
    return await readJson<StoredTranscript>(path.join(projectPath(id), TRANSCRIPT));
  } catch {
    return null;
  }
}

export async function writeTranscript(id: string, value: StoredTranscript): Promise<StoredTranscript> {
  await writeJson(path.join(projectPath(id), TRANSCRIPT), value);
  const meta = await getProject(id);
  await writeJson(path.join(projectPath(id), META), {
    ...meta,
    transcript: { wordCount: value.words.length, model: value.model, createdAt: value.createdAt },
    updatedAt: new Date().toISOString(),
  } satisfies ProjectMeta);
  return value;
}

/** Absolute path of an uploaded source file, or null when it was never uploaded. */
export async function sourcePath(id: string, kind: SourceKind): Promise<string | null> {
  const dir = path.join(projectPath(id), "source");
  try {
    const files = await fs.readdir(dir);
    const match = files.find((name) => name.startsWith(`${kind}-`));
    return match ? path.join(dir, match) : null;
  } catch {
    return null;
  }
}

export const projectDir = projectPath;

export interface StudioSettings {
  locale: "ar" | "en";
  /** Provider per task. Keys are read from the environment, never stored here. */
  models: Array<{ task: "analyze" | "sheet" | "transcribe" | "voice"; provider: string; model: string }>;
}

const defaultSettings: StudioSettings = {
  locale: "ar",
  models: [
    { task: "analyze", provider: "free.ai", model: "vision-default" },
    { task: "sheet", provider: "free.ai", model: "text-default" },
    { task: "transcribe", provider: "local-whisper", model: "medium" },
    { task: "voice", provider: "elevenlabs", model: "multilingual-v2" },
  ],
};

export async function readSettings(): Promise<StudioSettings> {
  try {
    return await readJson<StudioSettings>(settingsFile());
  } catch {
    return defaultSettings;
  }
}

export async function writeSettings(next: StudioSettings): Promise<StudioSettings> {
  await writeJson(settingsFile(), next);
  return next;
}
