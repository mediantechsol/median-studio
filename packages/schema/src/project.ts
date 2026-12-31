import type { PackCanvas } from "./pack.js";

/** Where a project sits in the phase-1 flow. */
export type ProjectStatus =
  | "draft"
  | "source_ready"
  | "sheet_ready"
  | "proof_ready"
  | "rendered";

export type SourceKind = "voiceover" | "reference" | "music" | "brand";

export interface SourceAsset {
  kind: SourceKind;
  filename: string;
  bytes: number;
  addedAt: string;
  /** Seconds, once the engine has probed the file. */
  durationSec?: number;
}

export type RenderKind = "proof" | "full";
export type RenderStatus = "queued" | "running" | "done" | "failed";

export interface RenderRecord {
  id: string;
  kind: RenderKind;
  status: RenderStatus;
  createdAt: string;
  /** Output file, relative to the project folder. */
  outputPath?: string;
  error?: string;
}

/** `project.json` — everything the studio knows about one video. */
export interface ProjectMeta {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  packId: string;
  packVersion: string;
  canvas: PackCanvas;
  status: ProjectStatus;
  sources: SourceAsset[];
  sheetVersion: number;
  renders: RenderRecord[];
  /** Present once the voice-over has been transcribed. */
  transcript?: { wordCount: number; model: string; createdAt: string };
}

export interface ProjectSummary extends ProjectMeta {
  /** Number of scenes in the current sheet, 0 when there is none. */
  sceneCount: number;
}
