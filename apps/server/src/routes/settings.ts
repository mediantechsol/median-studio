import type { Router } from "../http.js";
import { readSettings, writeSettings, type StudioSettings } from "../store.js";
import { config } from "../config.js";

/** Environment variables the studio expects per provider. Names only, never values. */
const KEY_ENV: Record<string, string> = {
  "free.ai": "FREE_AI_API_KEY",
  elevenlabs: "ELEVENLABS_API_KEY",
  openai: "OPENAI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  "local-whisper": "",
  gemini: "GEMINI_API_KEY",
};

export function registerSettingsRoutes(router: Router): void {
  router.get("/api/settings", async ({ send }) => {
    const settings = await readSettings();
    send(200, {
      settings,
      dataDir: config.dataDir,
      packsDir: config.packsDir,
      keyState: Object.fromEntries(
        Object.entries(KEY_ENV).map(([provider, variable]) => [
          provider,
          { envVar: variable, configured: variable !== "" && Boolean(process.env[variable]) },
        ]),
      ),
    });
  });

  router.put("/api/settings", async ({ body, send }) => {
    send(200, await writeSettings(await body<StudioSettings>()));
  });
}
