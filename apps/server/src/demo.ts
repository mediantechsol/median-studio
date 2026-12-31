/**
 * Demo seed for a hosted instance.
 *
 * Vercel has no persistent disk, so a cold instance starts empty. This writes
 * one clearly-labelled demo project so the hosted URL shows the real product
 * instead of an empty state. Turn it off with SEED_DEMO=0.
 */
import { createProject, listProjects, saveSource, writeSheet } from "./store.js";
import type { DirectorSheet } from "@median/schema";
import { listPacks } from "@median/engine";
import { config } from "./config.js";

/** A short silent voice-over so the demo project behaves like a real one. */
function silentWav(seconds: number, sampleRate = 8000): Buffer {
  const samples = seconds * sampleRate;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  return buffer;
}

const demoSheet = (): DirectorSheet => {
  const now = new Date().toISOString();
  const scenes = [
    {
      onScreenText: ["الفلوس اختفت"],
      idea: { object: "المحفظة", action: "تفرغ أمام العين", result: "يبقى إطارها فارغاً" },
      elements: [{ name: "walletOpen", family: "physical" as const }],
      accentColor: "#3CA9FF",
      words: [
        { text: "الفلوس", startSec: 0.4, endSec: 0.9 },
        { text: "اختفت", startSec: 0.9, endSec: 1.6 },
      ],
      sfx: [{ file: "whoosh-short.mp3", atSec: 0.4, levelDb: 14 }],
    },
    {
      onScreenText: ["كل حساب وعملته"],
      idea: { object: "ثلاث بطاقات عملات", action: "تنفصل بخط", result: "تبقى جنباً إلى جنب" },
      elements: [
        { name: "cardStagger", family: "physical" as const },
        { name: "dividerDraw", family: "graphic" as const },
      ],
      accentColor: "#0078D6",
      words: [{ text: "كل حساب", startSec: 4.2, endSec: 4.9 }],
      sfx: [{ file: "pop.mp3", atSec: 4.2, levelDb: 16 }],
    },
    {
      onScreenText: ["تحويلة"],
      idea: { object: "مبلغ", action: "ينتقل بين بطاقتين", result: "يبقى مكانه فارغاً" },
      elements: [{ name: "amountMove", family: "graphic" as const }],
      accentColor: "#005BA3",
      words: [{ text: "تحويلة", startSec: 8.3, endSec: 9.1 }],
      sfx: [{ file: "chime.mp3", atSec: 8.3, levelDb: 12 }],
    },
  ];

  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    lowConfidenceWords: [],
    music: { use: true, track: "Minimal Techno 01", source: "Mixkit", license: "Mixkit Stock Music Free" },
    scenes: scenes.map((scene, index) => ({
      id: `S${String(index + 1).padStart(2, "0")}`,
      index: index + 1,
      startSec: index * 4,
      endSec: (index + 1) * 4,
      onScreenText: scene.onScreenText,
      idea: scene.idea,
      storyObject: "المحفظة",
      elements: scene.elements,
      accentColor: scene.accentColor,
      words: scene.words,
      silentGaps: [],
      sfx: scene.sfx,
      transition: { out: index === 2 ? ("cut" as const) : ("whip" as const), durationSec: index === 2 ? 0 : 0.24 },
    })),
  };
};

let seeding: Promise<void> | null = null;

export function ensureDemoProject(): Promise<void> {
  if (process.env.SEED_DEMO === "0") return Promise.resolve();
  if (!seeding) {
    seeding = (async () => {
      const existing = await listProjects();
      if (existing.length > 0) return;
      const packs = await listPacks(config.packsDir);
      const pack = packs.find((candidate) => candidate.assets.sfx.length > 0) ?? packs[0];
      if (!pack) {
        // No packs installed yet: retry on the next request instead of
        // remembering a failed seed for the life of this instance.
        seeding = null;
        return;
      }
      const project = await createProject({
        name: "مشروع تجريبي — إعلان ماليو",
        packId: pack.id,
        packVersion: pack.version,
        canvas: pack.canvas,
      });
      await saveSource(project.id, "voiceover", "demo-voiceover.wav", silentWav(12));
      await writeSheet(project.id, demoSheet());
    })().catch((error: unknown) => {
      console.error("demo seed failed:", error);
    });
  }
  return seeding;
}
