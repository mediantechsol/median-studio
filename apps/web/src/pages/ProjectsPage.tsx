import type { ReactElement } from "react";
import { useCallback, useEffect, useState } from "react";
import type { InstalledPack, ProjectSummary } from "@median/schema";
import { api } from "../lib/api.js";
import { formatDate } from "../lib/format.js";
import { useI18n } from "../i18n/index.js";
import { Button, Card, Chip, EmptyState, Field, Modal, Notice } from "../ui/primitives.js";
import { Icon } from "../ui/Icon.js";

const STATUS_TONE = {
  draft: "neutral",
  source_ready: "brand",
  sheet_ready: "brand",
  proof_ready: "warning",
  rendered: "success",
} as const;

export function ProjectsPage({ navigate }: { navigate: (to: string) => void }): ReactElement {
  const { t } = useI18n();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [packs, setPacks] = useState<InstalledPack[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [packId, setPackId] = useState("");
  const [canvasKey, setCanvasKey] = useState("reel");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [projectList, packList] = await Promise.all([api.listProjects(), api.listPacks()]);
      setProjects(projectList.projects);
      setPacks(packList.packs);
      setPackId((current) => current || packList.packs[0]?.id || "");
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (): Promise<void> => {
    setBusy(true);
    try {
      const canvas =
        canvasKey === "landscape"
          ? { width: 1920, height: 1080, fps: 30 }
          : canvasKey === "square"
            ? { width: 1080, height: 1080, fps: 30 }
            : { width: 1080, height: 1920, fps: 30 };
      const project = await api.createProject({ name, packId, canvas });
      setCreating(false);
      setName("");
      navigate(`/projects/${project.id}`);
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
          <h1 className="page-title">{t("projects.title")}</h1>
          <p className="page-sub">{t("projects.sub")}</p>
        </div>
        <div className="page-actions">
          <Button variant="primary" icon="plus" onClick={() => setCreating(true)} disabled={packs.length === 0}>
            {t("projects.new")}
          </Button>
        </div>
      </header>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {projects === null ? (
        <Card className="card-pad">{t("common.loading")}</Card>
      ) : projects.length === 0 ? (
        <EmptyState
          icon="film"
          title={t("projects.empty.title")}
          body={t("projects.empty.body")}
          action={
            <Button variant="primary" icon="plus" onClick={() => setCreating(true)} disabled={packs.length === 0}>
              {t("projects.new")}
            </Button>
          }
        />
      ) : (
        <>
          <div className="project-meta">
            <Chip tone="neutral">{t("projects.count", { n: projects.length })}</Chip>
          </div>
          <div className="grid grid-cards">
            {projects.map((project) => (
              <button
                key={project.id}
                type="button"
                className="card project-card"
                onClick={() => navigate(`/projects/${project.id}`)}
              >
                <div className="project-meta">
                  <Chip tone={STATUS_TONE[project.status]} dot>
                    {t(`status.${project.status}`)}
                  </Chip>
                  <span className="ltr">
                    {project.canvas.width}×{project.canvas.height}
                  </span>
                </div>
                <span className="project-name">{project.name}</span>
                <div className="project-meta">
                  <span>{t("projects.card.pack", { name: project.packId })}</span>
                </div>
                <div className="project-foot">
                  <span className="hint">{formatDate(project.updatedAt)}</span>
                  <span className="hint">{t("projects.card.scenes", { n: project.sceneCount })}</span>
                  <Icon name="forward" size={16} />
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {creating ? (
        <Modal
          title={t("projects.new")}
          onClose={() => setCreating(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setCreating(false)}>
                {t("common.cancel")}
              </Button>
              <Button variant="primary" onClick={() => void create()} disabled={busy || packs.length === 0}>
                {t("common.create")}
              </Button>
            </>
          }
        >
          {packs.length === 0 ? (
            <Notice tone="warn">{t("projects.new.noPacks")}</Notice>
          ) : (
            <>
              <Field label={t("projects.new.name")}>
                <input
                  className="input"
                  value={name}
                  autoFocus
                  placeholder={t("projects.new.namePlaceholder")}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <Field label="المقاس">
                <select className="select" value={canvasKey} onChange={(event) => setCanvasKey(event.target.value)}>
                  <option value="reel">ريل — 1080×1920</option>
                  <option value="landscape">يوتيوب — 1920×1080</option>
                  <option value="square">مربع — 1080×1080</option>
                </select>
              </Field>
              <Field label={t("projects.new.pack")}>
                <select className="select" value={packId} onChange={(event) => setPackId(event.target.value)}>
                  {packs.map((pack) => (
                    <option key={pack.id} value={pack.id}>
                      {pack.name} — {pack.style.name}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
        </Modal>
      ) : null}
    </div>
  );
}
