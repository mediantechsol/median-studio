/** Model settings live in the browser: the key never sits on the server. */
export interface ModelSettings {
  provider: "gemini";
  model: string;
  apiKey: string;
}

const KEY = "median-studio.model";

const DEFAULTS: ModelSettings = { provider: "gemini", model: "gemini-3.5-flash-lite", apiKey: "" };

export function readModelSettings(): ModelSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<ModelSettings>) };
  } catch {
    return DEFAULTS;
  }
}

export function writeModelSettings(next: ModelSettings): void {
  localStorage.setItem(KEY, JSON.stringify(next));
}

/** Headers the studio sends so the server can call the model on the user's key. */
export function modelHeaders(): Record<string, string> {
  const settings = readModelSettings();
  return settings.apiKey ? { "x-model-key": settings.apiKey, "x-model-name": settings.model } : { "x-model-name": settings.model };
}
