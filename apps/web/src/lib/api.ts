import type { DirectorSheet, InstalledPack, PackIssue, ProjectMeta, ProjectSummary } from "@median/schema";
import type { RenderPlan } from "@median/engine";
import { modelHeaders } from "./models.js";

const json = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({ error: response.statusText }))) as { error?: string };
    throw new Error(detail.error ?? `request failed: ${response.status}`);
  }
  return (await response.json()) as T;
};

export interface StudioSettingsView {
  settings: {
    locale: "ar" | "en";
    models: Array<{ task: "analyze" | "sheet" | "transcribe" | "voice"; provider: string; model: string }>;
  };
  dataDir: string;
  packsDir: string;
  keyState: Record<string, { envVar: string; configured: boolean }>;
}

export const api = {
  health: (): Promise<{ ok: boolean; version: string }> => fetch("/api/health").then((r) => json<{ ok: boolean; version: string }>(r)),

  listProjects: (): Promise<{ projects: ProjectSummary[] }> => fetch("/api/projects").then((r) => json<{ projects: ProjectSummary[] }>(r)),

  getProject: (id: string): Promise<{ project: ProjectMeta; sheet: DirectorSheet | null }> =>
    fetch(`/api/projects/${id}`).then((r) => json<{ project: ProjectMeta; sheet: DirectorSheet | null }>(r)),

  createProject: (input: { name: string; packId: string; canvas?: { width: number; height: number; fps: number } }): Promise<ProjectMeta> =>
    fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }).then((r) => json<ProjectMeta>(r)),

  renameProject: (id: string, name: string): Promise<ProjectMeta> =>
    fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    }).then((r) => json<ProjectMeta>(r)),

  deleteProject: (id: string): Promise<{ deleted: boolean }> =>
    fetch(`/api/projects/${id}`, { method: "DELETE" }).then((r) => json<{ deleted: boolean }>(r)),

  uploadSource: (id: string, kind: string, file: File): Promise<ProjectMeta> =>
    fetch(`/api/projects/${id}/source?kind=${encodeURIComponent(kind)}&filename=${encodeURIComponent(file.name)}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: file,
    }).then((r) => json<ProjectMeta>(r)),

  getSheet: (id: string): Promise<{ sheet: DirectorSheet | null }> => fetch(`/api/projects/${id}/sheet`).then((r) => json<{ sheet: DirectorSheet | null }>(r)),

  putSheet: (id: string, sheet: DirectorSheet): Promise<{ sheet: DirectorSheet; issues: PackIssue[] }> =>
    fetch(`/api/projects/${id}/sheet`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(sheet),
    }).then((r) => json<{ sheet: DirectorSheet; issues: PackIssue[] }>(r)),

  renderPlan: (id: string, mode: "proof" | "full"): Promise<RenderPlan> =>
    fetch(`/api/projects/${id}/render-plan?mode=${mode}`).then((r) => json<RenderPlan>(r)),

  listPacks: (): Promise<{ packs: InstalledPack[] }> => fetch("/api/packs").then((r) => json<{ packs: InstalledPack[] }>(r)),

  importPack: (sourcePath: string): Promise<InstalledPack> =>
    fetch("/api/packs/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sourcePath }),
    }).then((r) => json<InstalledPack>(r)),

  settings: (): Promise<StudioSettingsView> => fetch("/api/settings").then((r) => json<StudioSettingsView>(r)),

  getPack: (id: string): Promise<InstalledPack> => fetch(`/api/packs/${id}`).then((r) => json<InstalledPack>(r)),

  getTranscript: (id: string): Promise<{ transcript: StoredTranscript | null }> =>
    fetch(`/api/projects/${id}/transcript`).then((r) => json<{ transcript: StoredTranscript | null }>(r)),

  transcribe: (id: string): Promise<StoredTranscript> =>
    fetch(`/api/projects/${id}/transcribe`, { method: "POST", headers: modelHeaders() }).then((r) => json<StoredTranscript>(r)),

  extractStyle: (
    id: string,
    body: { name?: string; measurement: unknown; frames: Array<{ mimeType: string; data: string }> },
  ): Promise<{ pack: InstalledPack; styleId: string }> =>
    fetch(`/api/projects/${id}/style/extract`, {
      method: "POST",
      headers: { "content-type": "application/json", ...modelHeaders() },
      body: JSON.stringify(body),
    }).then((r) => json<{ pack: InstalledPack; styleId: string }>(r)),

  generateSheet: (id: string): Promise<{ sheet: DirectorSheet; issues: PackIssue[] }> =>
    fetch(`/api/projects/${id}/sheet/generate`, { method: "POST", headers: modelHeaders() }).then((r) =>
      json<{ sheet: DirectorSheet; issues: PackIssue[] }>(r),
    ),

  sourceUrl: (id: string, kind: string): string => `/api/projects/${id}/source/${kind}`,

  createPack: (input: {
    name: string;
    canvas: { width: number; height: number; fps: number };
    colors: { accent: string; paper: string; ink: string };
    heroPx: number;
    entrySec: number;
    fonts: Array<{ filename: string; data: string }>;
    sfx: Array<{ filename: string; data: string }>;
  }): Promise<InstalledPack> =>
    fetch("/api/packs/create", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }).then((r) => json<InstalledPack>(r)),

  uploadPack: (file: File): Promise<InstalledPack> =>
    fetch(`/api/packs/upload?filename=${encodeURIComponent(file.name)}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: file,
    }).then((r) => json<InstalledPack>(r)),

  packArchiveUrl: (id: string): string => `/api/packs/${id}/archive`,

  renderLocal: (
    id: string,
    options: { mode?: "proof" | "full"; scenes?: number } = {},
  ): Promise<{ renderId: string; status: string; durationSec: number }> =>
    fetch(`/api/projects/${id}/render-local`, {
      method: "POST",
      headers: { "content-type": "application/json", ...modelHeaders() },
      body: JSON.stringify(options),
    }).then((r) =>
      json<{ renderId: string; status: string; durationSec: number }>(r),
    ),

  localRenders: (id: string): Promise<{ renders: LocalRenderRow[] }> =>
    fetch(`/api/projects/${id}/renders-local`).then((r) => json<{ renders: LocalRenderRow[] }>(r)),

  localRenderUrl: (id: string, renderId: string): string => `/api/projects/${id}/render-file/${renderId}`,

  cancelLocalRender: (id: string, renderId: string): Promise<{ canceled: boolean; status: string }> =>
    fetch(`/api/projects/${id}/renders-local/${renderId}/cancel`, { method: "POST" }).then((r) =>
      json<{ canceled: boolean; status: string }>(r),
    ),

  extractStyleFromReference: (body: {
    name?: string;
    basePackId?: string;
    measurement: unknown;
    frames: Array<{ mimeType: string; data: string }>;
  }): Promise<{ pack: InstalledPack; styleId: string }> =>
    fetch("/api/style/extract", {
      method: "POST",
      headers: { "content-type": "application/json", ...modelHeaders() },
      body: JSON.stringify(body),
    }).then((r) => json<{ pack: InstalledPack; styleId: string }>(r)),

  deletePack: (id: string): Promise<{ deleted: boolean }> =>
    fetch(`/api/packs/${id}`, { method: "DELETE" }).then((r) => json<{ deleted: boolean }>(r)),
};

export interface LocalRenderRow {
  renderId: string;
  status: "running" | "ready" | "failed";
  mode?: "proof" | "full";
  bytes: number | null;
  durationSec: number;
  log: string;
  phase?: "scenes" | "stage" | "capture" | "encode" | "done";
  done?: number;
  total?: number;
  startedAt?: string;
  finishedAt?: string | null;
}

export interface StoredTranscript {
  transcript: string;
  words: Array<{ text: string; startSec: number; endSec: number }>;
  model: string;
  createdAt: string;
}
