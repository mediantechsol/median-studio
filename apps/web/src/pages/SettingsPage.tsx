import type { ReactElement } from "react";
import { useEffect, useState } from "react";
import { api, type StudioSettingsView } from "../lib/api.js";
import { readModelSettings, writeModelSettings, type ModelSettings } from "../lib/models.js";
import { useI18n } from "../i18n/index.js";
import { Button, Card, CardHead, Chip, Notice } from "../ui/primitives.js";

const TASKS = ["analyze", "sheet", "transcribe", "voice"] as const;

// Only models this key actually answers for; gemini-2.5-flash is closed to new
// accounts, so offering it would be a control that cannot work.
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-3.8-flash"];

export function SettingsPage(): ReactElement {
  const { t, locale, setLocale } = useI18n();
  const [view, setView] = useState<StudioSettingsView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<ModelSettings>(readModelSettings);
  const [saved, setSaved] = useState(false);

  const saveModel = (): void => {
    writeModelSettings(model);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1600);
  };

  useEffect(() => {
    api
      .settings()
      .then(setView)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
  }, []);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">{t("settings.title")}</h1>
          <p className="page-sub">{t("settings.modelsHint")}</p>
        </div>
      </header>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      <Card>
        <CardHead title={t("settings.language")} />
        <div className="card-body">
          <div className="row">
            <Button
              variant={locale === "ar" ? "primary" : "secondary"}
              onClick={() => setLocale("ar")}
            >
              العربية
            </Button>
            <Button
              variant={locale === "en" ? "primary" : "secondary"}
              onClick={() => setLocale("en")}
            >
              English
            </Button>
          </div>
          <p className="hint" style={{ marginTop: "var(--s-3)" }}>
            {t("settings.languageHint")}
          </p>
        </div>
      </Card>

      <Card>
        <CardHead
          title={t("settings.models")}
          action={saved ? <Chip tone="success" dot>{t("settings.saved")}</Chip> : null}
        />
        <div className="card-body grid" style={{ gap: "var(--s-4)" }}>
          <div className="row">
            <div className="field" style={{ flex: 1, minWidth: 220 }}>
              <span className="label">النموذج</span>
              <select
                className="select"
                value={model.model}
                onChange={(event) => setModel({ ...model, model: event.target.value })}
              >
                {MODELS.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <Button variant="primary" onClick={saveModel}>
              {t("common.save")}
            </Button>
          </div>
          {/*
            The server holds the key, so this is an override for people who want
            to spend their own quota. Collapsed and empty by default: nothing
            here is required to use the studio.
          */}
          <details style={{ borderTop: "1px solid var(--line)", paddingTop: "var(--s-3)" }}>
            <summary style={{ cursor: "pointer", fontSize: 14, color: "var(--ink-2)" }}>
              مفتاح خاص (اختياري) — يتجاوز مفتاح الخادم
              {model.apiKey.trim() ? " · مضبوط في هذا المتصفح" : ""}
            </summary>
            <div className="field" style={{ marginTop: "var(--s-3)" }}>
              <input
                className="input"
                type="password"
                dir="ltr"
                placeholder="AIza… (اتركه فارغاً لاستخدام مفتاح الخادم)"
                value={model.apiKey}
                onChange={(event) => setModel({ ...model, apiKey: event.target.value })}
              />
              <span className="hint">
                يُحفظ في متصفحك فقط ويُرسل مع طلباتك عندما يُملأ. اتركه فارغاً ويعمل كل شيء بمفتاح الخادم. مفتاح مجاني من{" "}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                  AI Studio
                </a>
                .
              </span>
            </div>
          </details>
          <div className="list-row" style={{ borderTop: "1px solid var(--line)", paddingTop: "var(--s-3)" }}>
            <span className="hint">حالة المفتاح على الخادم</span>
            <span>
              {view === null ? (
                <span className="hint">…</span>
              ) : view.keyState.gemini?.configured ? (
                <Chip tone="success" dot>
                  مضبوط في البيئة — لا تحتاج إدخال مفتاح
                </Chip>
              ) : (
                <Chip tone="warning" dot>
                  غير مضبوط على الخادم — أدخل مفتاحاً في الأعلى
                </Chip>
              )}
            </span>
          </div>
        </div>
      </Card>

      <Card>
        <CardHead title={t("settings.paths")} />
        <div className="card-body">
          <dl className="kv">
            <dt>{t("settings.dataDir")}</dt>
            <dd style={{ direction: "ltr", textAlign: "start" }}>{view?.dataDir ?? "—"}</dd>
            <dt>{t("settings.packsDir")}</dt>
            <dd style={{ direction: "ltr", textAlign: "start" }}>{view?.packsDir ?? "—"}</dd>
          </dl>
        </div>
      </Card>
    </div>
  );
}
