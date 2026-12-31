import { useEffect, useState } from "react";
import { api, type StudioSettingsView } from "../lib/api.js";
import { useI18n } from "../i18n/index.js";
import { Button, Card, CardHead, Chip, Notice } from "../ui/primitives.js";

const TASKS = ["analyze", "sheet", "transcribe", "voice"] as const;

export function SettingsPage(): JSX.Element {
  const { t, locale, setLocale } = useI18n();
  const [view, setView] = useState<StudioSettingsView | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        <CardHead title={t("settings.models")} />
        <div className="card-body">
          {view === null ? (
            <p className="hint">{t("common.loading")}</p>
          ) : (
            <div className="table">
              <div className="table-head">
                <span>{t("settings.task")}</span>
                <span>{t("settings.provider")}</span>
                <span>{t("settings.model")}</span>
                <span>{t("settings.key")}</span>
              </div>
              {TASKS.map((task) => {
                const model = view.settings.models.find((entry) => entry.task === task);
                const key = model ? view.keyState[model.provider] : undefined;
                return (
                  <div className="table-row" key={task}>
                    <span style={{ color: "var(--text-strong)", fontWeight: 500 }}>{t(`settings.task.${task}`)}</span>
                    <span className="ltr" style={{ justifySelf: "start" }}>{model?.provider ?? t("common.none")}</span>
                    <span className="ltr" style={{ justifySelf: "start" }}>{model?.model ?? "—"}</span>
                    <span style={{ display: "flex", gap: "var(--s-2)", alignItems: "center", flexWrap: "wrap" }}>
                      <Chip tone={key?.configured ? "success" : "neutral"} dot>
                        {key?.configured ? t("settings.keySet") : t("settings.keyMissing")}
                      </Chip>
                      {key?.envVar ? <code className="mono">{key.envVar}</code> : null}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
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
