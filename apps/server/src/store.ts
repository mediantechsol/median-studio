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
import {
  dbDeleteDoc,
  dbDeleteSources,
  dbEnabled,
  dbGetDoc,
  dbGetSetting,
  dbGetSource,
  dbListDocs,
  dbPutDoc,
  dbPutSetting,
  dbPutSource,
} from "./db.js";

/**
 * Document tables in Postgres. The hosted deployment keeps its data here
 * because its filesystem is per-instance scratch space; the same interface
 * falls back to files for local development.
 */
const T_PROJECTS = "ms_projects";
const T_SHEETS = "ms_sheets";
const T_TRANSCRIPTS = "ms_transcripts";
const T_SETTINGS = "studio";

async function saveMeta(meta: ProjectMeta): Promise<void> {
  if (dbEnabled()) {
    await dbPutDoc(T_PROJECTS, meta.id, meta);
    return;
  }
  await writeJson(path.join(projectPath(meta.id), META), meta);
}

const META = "project.json";
const SHEET = "sheet/director-sheet.json";

const projectPath = (id: string): string => path.join(projectsDir(), id);

export async function ensureDataDirs(): Promise<void> {
  await fs.mkdir(projectsDir(), { recursive: true });
}

export async function listProjects(): Promise<ProjectSummary[]> {
  if (dbEnabled()) {
    const [metas, sheets] = await Promise.all([
      dbListDocs<ProjectMeta>(T_PROJECTS),
      dbListDocs<DirectorSheet>(T_SHEETS),
    ]);
    const counts = new Map(sheets.map((row) => [row.project_id, row.data?.scenes?.length ?? 0]));
    return metas
      .map((row) => ({ ...row.data, sceneCount: counts.get(row.project_id) ?? 0 }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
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
    if (dbEnabled()) {
      const meta = await dbGetDoc<ProjectMeta>(T_PROJECTS, id);
      if (meta) return meta;
      throw new Error("missing");
    }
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
  if (!dbEnabled()) {
    const dir = projectPath(id);
    for (const sub of ["source", "sheet", "renders", "exports", "work"]) {
      await fs.mkdir(path.join(dir, sub), { recursive: true });
    }
  }
  await saveMeta(meta);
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
  await saveMeta(next);
  return next;
}

export async function deleteProject(id: string): Promise<void> {
  if (dbEnabled()) {
    await Promise.all([
      dbDeleteDoc(T_PROJECTS, id),
      dbDeleteDoc(T_SHEETS, id),
      dbDeleteDoc(T_TRANSCRIPTS, id),
      dbDeleteSources(id),
    ]);
    return;
  }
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
  const addedAt = new Date().toISOString();
  const asset: SourceAsset = { kind, filename: safeName, bytes: bytes.length, addedAt };

  if (dbEnabled()) {
    await dbPutSource(id, {
      kind,
      filename: safeName,
      mime: mimeFor(safeName),
      data: bytes.toString("base64"),
      bytes: bytes.length,
      added_at: addedAt,
    });
  } else {
    const dir = path.join(projectPath(id), "source");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, `${kind}-${safeName}`), bytes);
  }
  const sources = [...meta.sources.filter((source) => source.kind !== kind), asset];
  const status: ProjectStatus = sources.some((source) => source.kind === "voiceover") ? "source_ready" : meta.status;
  const next: ProjectMeta = { ...meta, sources, status, updatedAt: new Date().toISOString() };
  await saveMeta(next);
  return next;
}

export async function readSheetOrNull(id: string): Promise<DirectorSheet | null> {
  if (dbEnabled()) return dbGetDoc<DirectorSheet>(T_SHEETS, id);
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
  if (dbEnabled()) await dbPutDoc(T_SHEETS, id, next);
  else await writeJson(path.join(projectPath(id), SHEET), next);
  const status: ProjectStatus = meta.status === "draft" ? "sheet_ready" : meta.status;
  await saveMeta({ ...meta, sheetVersion: next.version, status, updatedAt: now });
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
  if (dbEnabled()) return dbGetDoc<StoredTranscript>(T_TRANSCRIPTS, id);
  try {
    return await readJson<StoredTranscript>(path.join(projectPath(id), TRANSCRIPT));
  } catch {
    return null;
  }
}

export async function writeTranscript(id: string, value: StoredTranscript): Promise<StoredTranscript> {
  if (dbEnabled()) await dbPutDoc(T_TRANSCRIPTS, id, value);
  else await writeJson(path.join(projectPath(id), TRANSCRIPT), value);
  const meta = await getProject(id);
  await saveMeta({
    ...meta,
    transcript: { wordCount: value.words.length, model: value.model, createdAt: value.createdAt },
    updatedAt: new Date().toISOString(),
  });
  return value;
}

const MIME_BY_EXT: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".pdf": "application/pdf",
  ".json": "application/json",
};

export const mimeFor = (name: string): string => MIME_BY_EXT[path.extname(name).toLowerCase()] ?? "application/octet-stream";

export interface SourceBytes {
  bytes: Buffer;
  mime: string;
  filename: string;
}

/** The uploaded bytes of one source kind, from the database or the local files. */
export async function readSource(id: string, kind: SourceKind): Promise<SourceBytes | null> {
  if (dbEnabled()) {
    const row = await dbGetSource(id, kind);
    if (!row) return null;
    return { bytes: Buffer.from(row.data, "base64"), mime: row.mime || mimeFor(row.filename), filename: row.filename };
  }
  const file = await sourcePath(id, kind);
  if (!file) return null;
  return { bytes: await fs.readFile(file), mime: mimeFor(file), filename: path.basename(file) };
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
  if (dbEnabled()) return (await dbGetSetting<StudioSettings>(T_SETTINGS)) ?? defaultSettings;
  try {
    return await readJson<StudioSettings>(settingsFile());
  } catch {
    return defaultSettings;
  }
}

export async function writeSettings(next: StudioSettings): Promise<StudioSettings> {
  if (dbEnabled()) await dbPutSetting(T_SETTINGS, next);
  else await writeJson(settingsFile(), next);
  return next;
}
