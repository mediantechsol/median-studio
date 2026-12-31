import { useCallback, useEffect, useRef, useState } from "react";
import type { DirectorSheet, PackIssue, ProjectMeta } from "@median/schema";
import type { RenderPlan } from "@median/engine";
import { api } from "../lib/api.js";
import { formatBytes, formatDate } from "../lib/format.js";
import { useI18n } from "../i18n/index.js";
import { Button, Card, CardHead, Chip, EmptyState, Notice, Tabs } from "../ui/primitives.js";
import { Icon } from "../ui/Icon.js";

type TabId = "source" | "sheet" | "proof" | "render";

const STATUS_TONE = {
  draft: "neutral",
  source_ready: "brand",
  sheet_ready: "brand",
  proof_ready: "warning",
  rendered: "success",
} as const;

export function ProjectPage({ id, navigate }: { id: string; navigate: (to: string) => void }): JSX.Element {
  const { t } = useI18n();
  const [project, setProject] = useState<ProjectMeta | null>(null);
  const [sheet, setSheet] = useState<DirectorSheet | null>(null);
  const [tab, setTab] = useState<TabId>(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    return requested === "sheet" || requested === "proof" || requested === "render" ? requested : "source";
  });
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<PackIssue[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await api.getProject(id);
      setProject(data.project);
      setSheet(data.sheet);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="page">
        <Notice tone="danger">{error}</Notice>
        <Button variant="secondary" icon="back" onClick={() => navigate("/")}>
          {t("common.back")}
        </Button>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="page">
        <Card className="card-pad">{t("common.loading")}</Card>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="crumbs">
        <a href="/" onClick={(event) => { event.preventDefault(); navigate("/"); }}>
          {t("nav.projects")}
        </a>
        <Icon name="back" size={14} />
        <span>{project.name}</span>
      </div>

      <header className="page-head">
        <div>
          <h1 className="page-title">{project.name}</h1>
          <p className="page-sub">
            <span className="ltr">{project.packId}</span> ·{" "}
            <span className="ltr">
              {project.canvas.width}×{project.canvas.height} @ {project.canvas.fps}fps
            </span>{" "}
            · {formatDate(project.updatedAt)}
          </p>
        </div>
        <div className="page-actions">
          <Chip tone={STATUS_TONE[project.status]} dot>
            {t(`status.${project.status}`)}
          </Chip>
        </div>
      </header>

      <Tabs<TabId>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "source", label: t("project.tabs.source") },
          { id: "sheet", label: t("project.tabs.sheet") },
          { id: "proof", label: t("project.tabs.proof") },
          { id: "render", label: t("project.tabs.render") },
        ]}
      />

      {tab === "source" ? <SourceTab project={project} onChanged={load} /> : null}
      {tab === "sheet" ? (
        <SheetTab
          project={project}
          sheet={sheet}
          issues={issues}
          onSaved={(next, nextIssues) => {
            setSheet(next);
            setIssues(nextIssues);
            void load();
          }}
        />
      ) : null}
      {tab === "proof" ? <PlanTab projectId={project.id} mode="proof" /> : null}
      {tab === "render" ? <PlanTab projectId={project.id} mode="full" /> : null}
    </div>
  );
}

function SourceTab({ project, onChanged }: { project: ProjectMeta; onChanged: () => Promise<void> }): JSX.Element {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (kind: "voiceover" | "reference", file: File | undefined): Promise<void> => {
    if (!file) return;
    setBusy(kind);
    setError(null);
    try {
      await api.uploadSource(project.id, kind, file);
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Card>
        <CardHead title={t("source.title")} />
        <div className="card-body grid" style={{ gap: "var(--s-4)" }}>
          <Dropzone
            kind="voiceover"
            title={t("source.vo")}
            hint={t("source.voHint")}
            busy={busy === "voiceover"}
            onFile={(file) => void upload("voiceover", file)}
          />
          <Dropzone
            kind="reference"
            title={t("source.reference")}
            hint={t("source.referenceHint")}
            busy={busy === "reference"}
            onFile={(file) => void upload("reference", file)}
          />
        </div>
      </Card>

      <Card>
        <CardHead title={t("source.files")} />
        <div className="card-body">
          {project.sources.length === 0 ? (
            <p className="hint">{t("source.empty")}</p>
          ) : (
            project.sources.map((source) => (
              <div className="list-row" key={`${source.kind}-${source.filename}`}>
                <span style={{ display: "flex", gap: "var(--s-3)", alignItems: "center" }}>
                  <Icon name={source.kind === "voiceover" ? "mic" : "image"} size={16} />
                  <span style={{ color: "var(--text-strong)" }}>{source.filename}</span>
                </span>
                <span style={{ display: "flex", gap: "var(--s-3)", alignItems: "center" }}>
                  <Chip tone="neutral">{t(`source.kind.${source.kind}`)}</Chip>
                  <span className="hint ltr">{formatBytes(source.bytes)}</span>
                </span>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}

function Dropzone({
  kind,
  title,
  hint,
  busy,
  onFile,
}: {
  kind: "voiceover" | "reference";
  title: string;
  hint: string;
  busy: boolean;
  onFile: (file: File | undefined) => void;
}): JSX.Element {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <div
      className="dropzone"
      data-over={over}
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") input.current?.click();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onFile(event.dataTransfer.files[0]);
      }}
    >
      <Icon name={kind === "voiceover" ? "mic" : "image"} size={20} />
      <div style={{ flex: 1 }}>
        <div className="dropzone-title">{title}</div>
        <div className="dropzone-sub">{busy ? t("source.uploading") : hint}</div>
      </div>
      <Button variant="secondary" size="sm" icon="upload" disabled={busy}>
        {t("source.upload")}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        accept={kind === "voiceover" ? "audio/*" : "video/*"}
        onChange={(event) => onFile(event.target.files?.[0])}
      />
    </div>
  );
}

function SheetTab({
  project,
  sheet,
  issues,
  onSaved,
}: {
  project: ProjectMeta;
  sheet: DirectorSheet | null;
  issues: PackIssue[];
  onSaved: (sheet: DirectorSheet, issues: PackIssue[]) => void;
}): JSX.Element {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const createDraft = async (): Promise<void> => {
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const draft: DirectorSheet = {
        version: 1,
        createdAt: now,
        updatedAt: now,
        lowConfidenceWords: [],
        music: { use: false },
        scenes: [1, 2, 3].map((index) => ({
          id: `S${String(index).padStart(2, "0")}`,
          index,
          startSec: (index - 1) * 4,
          endSec: index * 4,
          onScreenText: ["نص المشهد"],
          idea: { object: "كائن القصة", action: "الفعل", result: "النتيجة المرئية" },
          storyObject: "كائن القصة",
          elements: [{ name: "cardEnter", family: "graphic" }],
          accentColor: "#3CA9FF",
          words: [],
          silentGaps: [],
          sfx: [],
          transition: { out: "cut", durationSec: 0 },
        })),
      };
      const saved = await api.putSheet(project.id, draft);
      onSaved(saved.sheet, saved.issues);
    } finally {
      setBusy(false);
    }
  };

  if (!sheet) {
    return (
      <EmptyState
        icon="file"
        title={t("sheet.empty.title")}
        body={t("sheet.empty.body")}
        action={
          <Button variant="primary" icon="plus" onClick={() => void createDraft()} disabled={busy}>
            {t("sheet.create")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
      <Card>
        <CardHead
          title={t("sheet.scenes")}
          action={<Chip tone="brand">{t("sheet.version", { n: sheet.version })}</Chip>}
        />
        <div>
          {sheet.scenes.map((scene) => (
            <div className="scene" key={scene.id}>
              <div>
                <div className="scene-id">{scene.id}</div>
                <div className="scene-time">
                  {scene.startSec.toFixed(2)}–{scene.endSec.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="scene-text">{scene.onScreenText.join(" ")}</div>
                <div className="scene-idea">
                  {scene.idea.object} · {scene.idea.action} · {scene.idea.result}
                </div>
                <div className="scene-tags">
                  {scene.elements.map((element) => (
                    <Chip key={`${scene.id}-${element.name}`} tone="neutral">
                      {element.name}
                    </Chip>
                  ))}
                  <Chip tone="neutral">{t("sheet.words", { n: scene.words.length })}</Chip>
                  <Chip tone="neutral">{t("sheet.sfx", { n: scene.sfx.length })}</Chip>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--s-2)" }}>
                <span
                  aria-label={scene.accentColor}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 6,
                    background: scene.accentColor,
                    border: "1px solid var(--line)",
                  }}
                />
                <span className="scene-time">{scene.transition.out}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHead title={t("sheet.issues")} />
        <div className="card-body">
          {issues.length === 0 ? (
            <div style={{ display: "flex", gap: "var(--s-2)", alignItems: "center", color: "var(--success-500)" }}>
              <Icon name="check" size={16} />
              {t("sheet.issuesNone")}
            </div>
          ) : (
            <div className="grid" style={{ gap: "var(--s-2)" }}>
              {issues.map((issue, index) => (
                <div className="notice notice-warn" key={`${issue.code}-${index}`}>
                  <Icon name="alert" size={16} />
                  <span>
                    {issue.message}
                    {issue.path ? ` — ${issue.path}` : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function PlanTab({ projectId, mode }: { projectId: string; mode: "proof" | "full" }): JSX.Element {
  const { t } = useI18n();
  const [plan, setPlan] = useState<RenderPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .renderPlan(projectId, mode)
      .then((result) => {
        if (alive) setPlan(result);
      })
      .catch((cause: unknown) => {
        if (alive) setError(cause instanceof Error ? cause.message : String(cause));
      });
    return () => {
      alive = false;
    };
  }, [projectId, mode]);

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!plan) return <Card className="card-pad">{t("common.loading")}</Card>;

  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
      <Card>
        <CardHead
          title={mode === "proof" ? t("plan.proof") : t("plan.full")}
          action={
            <Chip tone="neutral">
              <span className="ltr">{t("plan.frames", { from: plan.fromFrame, to: plan.toFrame })}</span>
            </Chip>
          }
        />
        <div className="card-body">
          <p className="hint" style={{ marginBottom: "var(--s-4)" }}>
            {mode === "proof" ? t("plan.proofHint") : t("plan.fullHint")}
          </p>
          {plan.steps.map((step, index) => (
            <div className="plan-step" key={step.id}>
              <span className="plan-index">{index + 1}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: "var(--fs-13)", fontWeight: 600, color: "var(--text-strong)" }}>
                  {step.title}
                </div>
                <div className="plan-cmd">{`${step.command} ${step.args.join(" ")}`}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHead title={plan.blockers.length === 0 ? t("plan.noBlockers") : t("plan.blockers")} />
        <div className="card-body grid" style={{ gap: "var(--s-2)" }}>
          {plan.blockers.length === 0 ? (
            <div style={{ display: "flex", gap: "var(--s-2)", alignItems: "center", color: "var(--success-500)" }}>
              <Icon name="check" size={16} />
              {t("plan.noBlockers")}
            </div>
          ) : (
            plan.blockers.map((blocker) => (
              <div className="notice notice-warn" key={blocker}>
                <Icon name="alert" size={16} />
                <span>{blocker}</span>
              </div>
            ))
          )}
          <div>
            <Button variant="primary" icon="play" disabled>
              {t("plan.run")}
            </Button>
            <span className="hint" style={{ marginInlineStart: "var(--s-3)" }}>
              {t("plan.runSoon")}
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
}
