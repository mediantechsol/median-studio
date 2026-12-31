import type { DirectorSheet } from "@median/schema";
import { drawFrame, type FrameState } from "./engine.js";

export interface RenderOptions {
  sheet: DirectorSheet;
  state: FrameState;
  canvas: HTMLCanvasElement;
  audioUrl: string;
  /** Pack id, so the sheet's SFX can be loaded from the pack's own assets. */
  packId: string;
  fromSec: number;
  toSec: number;
  fps: number;
  onProgress: (fraction: number) => void;
  signal?: AbortSignal;
}

export interface RenderResult {
  blob: Blob;
  mimeType: string;
  extension: "mp4" | "webm";
  durationSec: number;
}

const CANDIDATES = [
  // Real MP4 needs H.264; a bare "video/mp4" can hide VP9 and produce a file
  // Instagram rejects, so it is deliberately not offered.
  { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" as const },
  { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" as const },
  { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" as const },
  { mimeType: "video/webm", extension: "webm" as const },
];

/**
 * Picks the container the browser can actually record in.
 *
 * `isTypeSupported` can answer yes for H.264 in a build whose native recorder
 * then refuses to start, so the chosen format is confirmed by constructing the
 * recorder and stepping to the next candidate when that throws.
 */
function startRecorder(stream: MediaStream): { recorder: MediaRecorder; format: { mimeType: string; extension: "mp4" | "webm" } } {
  let lastError: unknown = null;
  for (const candidate of [...CANDIDATES, { mimeType: "", extension: "webm" as const }]) {
    if (candidate.mimeType && typeof MediaRecorder !== "undefined" && !MediaRecorder.isTypeSupported(candidate.mimeType)) continue;
    try {
      const recorder = new MediaRecorder(
        stream,
        candidate.mimeType ? { mimeType: candidate.mimeType, videoBitsPerSecond: 8_000_000 } : undefined,
      );
      return { recorder, format: { mimeType: candidate.mimeType, extension: candidate.extension } };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("تعذّر تشغيل المسجّل في هذا المتصفح");
}

/**
 * Records the reel in the browser: the canvas draws each frame from the sheet's
 * own timings while the voice-over plays, and MediaRecorder muxes picture and
 * sound into one file. No server compute, no headless browser.
 */
export async function renderReel(options: RenderOptions): Promise<RenderResult> {
  const { sheet, state, canvas, audioUrl, packId, fromSec, toSec, fps, onProgress, signal } = options;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("تعذّر تجهيز لوحة الرسم");

  const audio = new Audio();
  audio.src = audioUrl;
  audio.preload = "auto";
  await new Promise<void>((resolve, reject) => {
    audio.addEventListener("canplay", () => resolve(), { once: true });
    audio.addEventListener("error", () => reject(new Error("تعذّر تحميل التعليق الصوتي")), { once: true });
    audio.load();
  });

  const audioContext = new AudioContext();
  const destination = audioContext.createMediaStreamDestination();
  const source = audioContext.createMediaElementSource(audio);
  source.connect(destination);
  source.connect(audioContext.destination);
  await audioContext.resume();

  // Sound effects sit under the voice-over, per the skill's 10–18 dB rule.
  const sfxNodes: Array<{ start: number; source: AudioBufferSourceNode }> = [];
  const effects = sheet.scenes.flatMap((scene) => scene.sfx.map((fx) => ({ fx, scene })));
  const decoded = await Promise.all(
    effects.map(async ({ fx }) => {
      try {
        const response = await fetch(`/api/packs/${packId}/file?path=${encodeURIComponent(`assets/sfx/${fx.file}`)}`);
        if (!response.ok) return null;
        const buffer = await audioContext.decodeAudioData(await response.arrayBuffer());
        return { fx, buffer };
      } catch {
        return null;
      }
    }),
  );

  const stream = canvas.captureStream(fps);
  for (const track of destination.stream.getAudioTracks()) stream.addTrack(track);

  const { recorder, format } = startRecorder(stream);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };

  const finished = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  audio.currentTime = fromSec;
  recorder.start(250);
  await audio.play();

  const startedAt = audioContext.currentTime;
  for (const entry of decoded) {
    if (!entry) continue;
    const at = entry.fx.atSec;
    if (at < fromSec || at > toSec) continue;
    const gain = audioContext.createGain();
    gain.gain.value = Math.pow(10, -Math.abs(entry.fx.levelDb) / 20) * 2.2;
    const source = audioContext.createBufferSource();
    source.buffer = entry.buffer;
    source.connect(gain);
    gain.connect(destination);
    source.start(startedAt + Math.max(0, at - fromSec));
    sfxNodes.push({ start: at, source });
  }

  const duration = Math.max(0.2, toSec - fromSec);
  let stopped = false;

  await new Promise<void>((resolve) => {
    const tick = (): void => {
      if (stopped) return;
      const time = Math.max(fromSec, Math.min(toSec, audio.currentTime || fromSec));
      drawFrame(context, state, time);
      onProgress(Math.min(1, (time - fromSec) / duration));
      if (signal?.aborted || audio.ended || audio.currentTime >= toSec) {
        stopped = true;
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  audio.pause();
  for (const node of sfxNodes) {
    try {
      node.source.stop();
    } catch {
      // already finished
    }
  }
  recorder.stop();
  await finished;
  stream.getTracks().forEach((track) => track.stop());
  await audioContext.close();

  return {
    blob: new Blob(chunks, { type: format.mimeType || "video/webm" }),
    mimeType: format.mimeType || "video/webm",
    extension: format.extension,
    durationSec: duration,
  };
}

/** Draws a still of the sheet so the panel shows what will be rendered. */
export function drawStill(canvas: HTMLCanvasElement, state: FrameState, time: number): void {
  const context = canvas.getContext("2d");
  if (context) drawFrame(context, state, time);
}
