import type { DirectorSheet, InstalledPack, PackIssue, ProjectMeta, ProjectSummary } from "@median/schema";
import type { RenderPlan } from "@median/engine";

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
  health: (): Promise<{ ok: boolean; version: string }> => fetch("/api/health").then(json),

  listProjects: (): Promise<{ projects: ProjectSummary[] }> => fetch("/api/projects").then(json),

  getProject: (id: string): Promise<{ project: ProjectMeta; sheet: DirectorSheet | null }> =>
    fetch(`/api/projects/${id}`).then(json),

  createProject: (input: { name: string; packId: string }): Promise<ProjectMeta> =>
    fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    }).then(json),

  deleteProject: (id: string): Promise<{ deleted: boolean }> =>
    fetch(`/api/projects/${id}`, { method: "DELETE" }).then(json),

  uploadSource: (id: string, kind: string, file: File): Promise<ProjectMeta> =>
    fetch(`/api/projects/${id}/source?kind=${encodeURIComponent(kind)}&filename=${encodeURIComponent(file.name)}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: file,
    }).then(json),

  getSheet: (id: string): Promise<{ sheet: DirectorSheet | null }> => fetch(`/api/projects/${id}/sheet`).then(json),

  putSheet: (id: string, sheet: DirectorSheet): Promise<{ sheet: DirectorSheet; issues: PackIssue[] }> =>
    fetch(`/api/projects/${id}/sheet`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(sheet),
    }).then(json),

  renderPlan: (id: string, mode: "proof" | "full"): Promise<RenderPlan> =>
    fetch(`/api/projects/${id}/render-plan?mode=${mode}`).then(json),

  listPacks: (): Promise<{ packs: InstalledPack[] }> => fetch("/api/packs").then(json),

  importPack: (sourcePath: string): Promise<InstalledPack> =>
    fetch("/api/packs/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sourcePath }),
    }).then(json),

  settings: (): Promise<StudioSettingsView> => fetch("/api/settings").then(json),
};
