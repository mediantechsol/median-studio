/**
 * Director sheet — the contract between director and implementer (skill §3).
 * One sheet per video, versioned, stored next to the project.
 */

export type PhysicsFamily = "physical" | "graphic" | "morph";
export type TransitionKind = "cut" | "whip" | "dissolve";

export interface SheetWord {
  text: string;
  startSec: number;
  endSec: number;
}

export interface SheetElement {
  /** Name of the motion-library function that drives it. */
  name: string;
  family: PhysicsFamily;
}

export interface SheetSfx {
  file: string;
  atSec: number;
  /** dB under the voice-over. */
  levelDb: number;
  trimSec?: number;
}

export interface SheetGap {
  startSec: number;
  endSec: number;
}

export interface SheetScene {
  id: string;
  index: number;
  startSec: number;
  endSec: number;
  /** On-screen text, at most three words per line, exactly as drawn. */
  onScreenText: string[];
  /** Object + action + visible result. "Text + shape" is not an idea. */
  idea: { object: string; action: string; result: string };
  storyObject: string;
  elements: SheetElement[];
  /** One hex code: the single strong color of the scene. */
  accentColor: string;
  words: SheetWord[];
  silentGaps: SheetGap[];
  sfx: SheetSfx[];
  transition: { out: TransitionKind; durationSec: number };
}

export interface MusicDecision {
  use: boolean;
  track?: string;
  source?: string;
  license?: string;
  trimSec?: number;
}

export interface DirectorSheet {
  version: number;
  createdAt: string;
  updatedAt: string;
  scenes: SheetScene[];
  music: MusicDecision;
  /** Whisper words the director flagged for review before implementation. */
  lowConfidenceWords: string[];
}
