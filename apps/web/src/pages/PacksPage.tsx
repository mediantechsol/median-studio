import type { ReactElement } from "react";
import { useCallback, useEffect, useState } from "react";
import type { InstalledPack } from "@median/schema";
import { api } from "../lib/api.js";
import { formatBytes } from "../lib/format.js";
import { useI18n } from "../i18n/index.js";
import { Button, Card, Chip, EmptyState, Field, Modal, Notice } from "../ui/primitives.js";
import { Icon } from "../ui/Icon.js";

export function PacksPage(): ReactElement {
  const { t } = useI18n();
  const [packs, setPacks] = useState<InstalledPack[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await api.listPacks();
      setPacks(result.packs);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const install = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await api.importPack(path);
      setImporting(false);
      setPath("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">{t("packs.title")}</h1>
          <p className="page-sub">{t("packs.sub")}</p>
        </div>
        <div className="page-actions">
          <Button variant="primary" icon="plus" onClick={() => setImporting(true)}>
            {t("packs.import")}
          </Button>
        </div>
      </header>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {packs === null ? (
        <Card className="card-pad">{t("common.loading")}</Card>
      ) : packs.length === 0 ? (
        <EmptyState
          icon="layers"
          title={t("packs.empty.title")}
          body={t("packs.empty.body")}
          action={
            <Button variant="primary" icon="plus" onClick={() => setImporting(true)}>
              {t("packs.import")}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cards">
          {packs.map((pack) => (
            <Card key={pack.id} className="card-pad">
              <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--s-3)" }}>
                <div>
                  <div className="project-name">{pack.name}</div>
                  <div className="hint">
                    {t("packs.style")}: <span className="ltr">{pack.style.name}</span> ·{" "}
                    <span className="ltr">v{pack.version}</span>
                  </div>
                </div>
                <Chip tone={pack.issues.length === 0 ? "success" : "warning"} dot>
                  {pack.issues.length === 0 ? t("packs.ok") : t("packs.broken", { n: pack.issues.length })}
                </Chip>
              </div>

              <dl className="kv" style={{ marginTop: "var(--s-4)" }}>
                <dt>{t("packs.canvas")}</dt>
                <dd className="ltr">
                  {pack.canvas.width}×{pack.canvas.height} @ {pack.canvas.fps}fps
                </dd>
                <dt>{t("packs.fonts")}</dt>
                <dd>{pack.fonts.length}</dd>
                <dt>{t("packs.sfx")}</dt>
                <dd>{pack.assets.sfx.length}</dd>
                <dt>{t("packs.filesLabel")}</dt>
                <dd>
                  {pack.fileCount} {t("packs.filesSuffix")} · <span className="ltr">{formatBytes(pack.sizeBytes)}</span>
                </dd>
                <dt>{t("packs.stage")}</dt>
                <dd style={{ direction: "ltr", textAlign: "start" }}>{pack.engine.stagePath}</dd>
              </dl>

              {pack.issues.length > 0 ? (
                <div className="grid" style={{ gap: "var(--s-2)", marginTop: "var(--s-4)" }}>
                  {pack.issues.map((issue, index) => (
                    <div className="notice notice-warn" key={`${issue.code}-${index}`}>
                      <Icon name="alert" size={16} />
                      <span>{issue.message}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {importing ? (
        <Modal
          title={t("packs.import")}
          onClose={() => setImporting(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setImporting(false)}>
                {t("common.cancel")}
              </Button>
              <Button variant="primary" onClick={() => void install()} disabled={busy || path.trim().length === 0}>
                {t("packs.import")}
              </Button>
            </>
          }
        >
          <Field label={t("packs.importPath")} hint={t("packs.importHint")}>
            <input
              className="input"
              dir="ltr"
              value={path}
              autoFocus
              placeholder="/home/anas/packs/bariq-glossy"
              onChange={(event) => setPath(event.target.value)}
            />
          </Field>
        </Modal>
      ) : null}
    </div>
  );
}
