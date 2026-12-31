import path from "node:path";
import type { InstalledPack, ProjectMeta } from "@median/schema";

export type RenderMode = "proof" | "full";

export interface PlanStep {
  id: string;
  title: string;
  /** Executable to run. */
  command: string;
  args: string[];
  /** Directory the command runs in. */
  cwd: string;
  /** Seconds this step is expected to take, for the progress bar. */
  estimateSec?: number;
}

export interface RenderPlan {
  mode: RenderMode;
  packId: string;
  canvas: { width: number; height: number; fps: number };
  fromFrame: number;
  toFrame: number;
  steps: PlanStep[];
  /** Things the plan cannot do yet, surfaced instead of failing silently. */
  blockers: string[];
}

export interface PlanInput {
  pack: InstalledPack;
  project: ProjectMeta;
  mode: RenderMode;
  /** Run directory already materialized by the engine. */
  runDir: string;
  /** Project folder on disk. */
  projectDir: string;
  /** Proof clips stop at a scene boundary; full renders cover the whole sheet. */
  proofRange?: { fromSec: number; toSec: number };
  durationSec: number;
  httpPort: number;
}

const PROOF_WIDTH = 540;

/**
 * Assembles the exact command sequence for a render, in the order the skill
 * fixes: frames → audio mix → mux → report. Nothing runs here; the executor
 * takes this plan, which keeps the pipeline testable without a browser.
 */
export function buildRenderPlan(input: PlanInput): RenderPlan {
  const { pack, mode, runDir, projectDir, durationSec, project } = input;
  const blockers: string[] = [];
  const fps = pack.canvas.fps;
  const totalFrames = Math.max(1, Math.round(durationSec * fps));

  const fromSec = mode === "proof" ? (input.proofRange?.fromSec ?? 0) : 0;
  const toSec = mode === "proof" ? (input.proofRange?.toSec ?? Math.min(20, durationSec)) : durationSec;
  const fromFrame = Math.round(fromSec * fps);
  const toFrame = Math.min(totalFrames, Math.round(toSec * fps));

  const framesDir = path.join(projectDir, "renders", mode, "frames");
  const mixFile = path.join(projectDir, "renders", mode, "mix.wav");
  const videoFile = path.join(projectDir, "renders", mode, "video.mp4");
  const outputFile = path.join(projectDir, "exports", `${mode}.mp4`);

  if (!pack.engine.stagePath) blockers.push("الحزمة بلا مسرح رندر");
  if (project.sources.every((source) => source.kind !== "voiceover")) blockers.push("لا يوجد تعليق صوتي مرفوع");

  const steps: PlanStep[] = [
    {
      id: "serve",
      title: "خدمة مجلد التشغيل محلياً",
      command: "python3",
      args: ["-m", "http.server", String(input.httpPort), "--bind", "127.0.0.1", "--directory", runDir],
      cwd: runDir,
    },
    {
      id: "frames",
      title: `تصوير الإطارات ${fromFrame}–${toFrame}`,
      command: "node",
      args: [
        pack.engine.renderPath,
        `--from=${fromFrame}`,
        `--to=${toFrame}`,
        `--out=${framesDir}`,
        `--fps=${fps}`,
      ],
      cwd: runDir,
      estimateSec: Math.round(((toFrame - fromFrame) * 0.22) | 0),
    },
    {
      id: "audio",
      title: "بناء المزيج الصوتي",
      command: "python3",
      args: [pack.engine.audioPath],
      cwd: path.join(projectDir, "work"),
    },
    {
      id: "video",
      title: "تجميع الفيديو",
      command: "ffmpeg",
      args: [
        "-y",
        "-framerate",
        String(fps),
        "-i",
        path.join(framesDir, "f_%05d.png"),
        "-c:v",
        "libx264",
        "-preset",
        mode === "proof" ? "veryfast" : "medium",
        "-crf",
        mode === "proof" ? "28" : "19",
        "-vf",
        mode === "proof" ? `scale=${PROOF_WIDTH}:-2` : "scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-pix_fmt",
        "yuv420p",
        videoFile,
      ],
      cwd: runDir,
    },
    {
      id: "mux",
      title: "دمج الصوت مع الصورة",
      command: "ffmpeg",
      args: ["-y", "-i", videoFile, "-i", mixFile, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", outputFile],
      cwd: runDir,
    },
  ];

  return {
    mode,
    packId: pack.id,
    canvas: pack.canvas,
    fromFrame,
    toFrame,
    steps,
    blockers,
  };
}
