import type { ReactElement } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DirectorSheet, PackIssue, ProjectMeta } from "@median/schema";
import type { RenderPlan } from "@median/engine";
import { api, type StoredTranscript } from "../lib/api.js";
import { formatBytes, formatDate } from "../lib/format.js";
import { measureReference } from "../lib/reference-metrics.js";
import { useI18n } from "../i18n/index.js";
import { Button, Card, CardHead, Chip, EmptyState, Modal, Notice, Tabs } from "../ui/primitives.js";
import { RenderPanel } from "./RenderPanel.js";
import { Icon } from "../ui/Icon.js";

type TabId = "source" | "sheet" | "proof" | "render";

const STATUS_TONE = {
  draft: "neutral",
  source_ready: "brand",
  sheet_ready: "brand",
  proof_ready: "warning",
  rendered: "success",
} as const;

export function ProjectPage({ id, navigate }: { id: string; navigate: (to: string) => void }): ReactElement {
  const { t } = useI18n();
  const [project, setProject] = useState<ProjectMeta | null>(null);
  const [sheet, setSheet] = useState<DirectorSheet | null>(null);
  const [tab, setTab] = useState<TabId>(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    return requested === "sheet" || requested === "proof" || requested === "render" ? requested : "source";
  });
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<PackIssue[]>([]);
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const [draftName, setDraftName] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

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
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setDraftName(project.name);
              setDialog("rename");
            }}
          >
            إعادة تسمية
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setConfirmText("");
              setDialog("delete");
            }}
          >
            حذف
          </Button>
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

      {actionError ? <Notice tone="danger">{actionError}</Notice> : null}

      {dialog === "rename" ? (
        <Modal
          title="إعادة تسمية المشروع"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {t("common.cancel")}
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  void (async () => {
                    try {
                      await api.renameProject(project.id, draftName.trim() || project.name);
                      setDialog(null);
                      await load();
                    } catch (cause) {
                      setActionError(cause instanceof Error ? cause.message : String(cause));
                    }
                  })();
                }}
              >
                {t("common.save")}
              </Button>
            </>
          }
        >
          <input className="input" value={draftName} autoFocus onChange={(event) => setDraftName(event.target.value)} />
        </Modal>
      ) : null}

      {dialog === "delete" ? (
        <Modal
          title="حذف المشروع"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                disabled={confirmText.trim() !== project.name}
                onClick={() => {
                  void (async () => {
                    try {
                      await api.deleteProject(project.id);
                      navigate("/");
                    } catch (cause) {
                      setActionError(cause instanceof Error ? cause.message : String(cause));
                    }
                  })();
                }}
              >
                {t("common.delete")}
              </Button>
            </>
          }
        >
          <p className="hint">
            هذا يحذف المشروع بكل ملفاته: الصوت، الورقة، والرندرات. اكتب اسم المشروع للتأكيد:
            <strong style={{ display: "block", marginTop: "var(--s-2)", color: "var(--text-strong)" }}>{project.name}</strong>
          </p>
          <input className="input" value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder={project.name} />
        </Modal>
      ) : null}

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
      {tab === "proof" ? <RenderPanel project={project} sheet={sheet} mode="proof" /> : null}
      {tab === "render" ? <RenderPanel project={project} sheet={sheet} mode="full" /> : null}
    </div>
  );
}

function SourceTab({ project, onChanged }: { project: ProjectMeta; onChanged: () => Promise<void> }): ReactElement {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<StoredTranscript | null>(null);
  const hasVoice = project.sources.some((source) => source.kind === "voiceover");
  const hasReference = project.sources.some((source) => source.kind === "reference");
  const [extract, setExtract] = useState<{ ratio: number; stage: string } | null>(null);
  const [extractedStyle, setExtractedStyle] = useState<string | null>(null);

  useEffect(() => {
    api
      .getTranscript(project.id)
      .then((result) => setTranscript(result.transcript))
      .catch(() => setTranscript(null));
  }, [project.id]);

  const runTranscribe = async (): Promise<void> => {
    setBusy("transcribe");
    setError(null);
    try {
      const result = await api.transcribe(project.id);
      setTranscript(result);
      await onChanged();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(
        message.includes("مفتاح")
          ? "ما في مفتاح نموذج. افتح الإعدادات ← النماذج، أضف مفتاح Gemini (مجاني من AI Studio)، احفظ، وارجع هنا."
          : message,
      );
    } finally {
      setBusy(null);
    }
  };

  /**
   * Stage 1 from the interface: measure the reference here (only a browser can
   * decode it), then let the studio write the style pack from those numbers.
   */
  const runExtract = async (): Promise<void> => {
    setError(null);
    setExtractedStyle(null);
    setExtract({ ratio: 0, stage: "ننزّل المرجع" });
    try {
      const response = await fetch(`/api/projects/${project.id}/source/reference`);
      if (!response.ok) throw new Error("تعذّر تنزيل المرجع من الخادم");
      const blob = await response.blob();
      const file = new File([blob], "reference.mp4", { type: blob.type || "video/mp4" });
      setExtract({ ratio: 0, stage: "نقيس الإطارات" });
      const measured = await measureReference(file, (ratio) => setExtract({ ratio, stage: "نقيس الإطارات" }));
      setExtract({ ratio: 1, stage: "نقرأ الستايل من الإطارات" });
      const result = await api.extractStyle(project.id, {
        name: `ستايل ${project.name}`,
        measurement: measured.measurement,
        frames: measured.frames,
      });
      setExtractedStyle(result.pack.name);
      await onChanged();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message.includes("مفتاح") ? "ما في مفتاح نموذج. افتح الإعدادات ← النماذج وتحقق من مفتاح الخادم." : message);
    } finally {
      setExtract(null);
    }
  };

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
          {hasReference ? (
            <div className="list-row" style={{ borderTop: "1px solid var(--line)", paddingTop: "var(--s-3)" }}>
              <div>
                <div style={{ fontWeight: 600 }}>استخراج الستايل من المرجع</div>
                <span className="hint">
                  الكود يقيس القطعات والحركة واللوحة وسطح الأجسام، والنموذج يقرأ النصوص وعائلات الحركة. الناتج ستايل كامل على مسرح الحزمة الحالية.
                </span>
              </div>
              <Button variant="primary" size="sm" icon="spark" onClick={() => void runExtract()} disabled={extract !== null}>
                {extract ? `${extract.stage} ${Math.round(extract.ratio * 100)}%` : "استخرج الستايل"}
              </Button>
            </div>
          ) : null}
          {extractedStyle ? <Notice tone="info">حُفظ الستايل «{extractedStyle}» في مكتبة الستايلات.</Notice> : null}
        </div>
      </Card>

      <Card>
        <CardHead
          title="تفريغ الصوت"
          action={
            hasVoice ? (
              <Button variant="primary" size="sm" icon="spark" onClick={() => void runTranscribe()} disabled={busy === "transcribe"}>
                {busy === "transcribe" ? "جارٍ التفريغ…" : transcript ? "أعد التفريغ" : "فرّغ الصوت"}
              </Button>
            ) : null
          }
        />
        <div className="card-body">
          {!hasVoice ? (
            <p className="hint">ارفع التعليق الصوتي أولاً، ثم يُفرَّغ بتوقيت كل كلمة — وهو أساس الورقة والحركة.</p>
          ) : transcript ? (
            <div className="grid" style={{ gap: "var(--s-2)" }}>
              <div style={{ display: "flex", gap: "var(--s-2)", alignItems: "center", color: "var(--success-500)" }}>
                <Icon name="check" size={16} />
                <span>
                  {transcript.words.length} كلمة · <span className="ltr">{transcript.model}</span>
                </span>
              </div>
              <p style={{ color: "var(--text)", fontSize: "var(--fs-13)", lineHeight: 1.8 }}>{transcript.transcript}</p>
            </div>
          ) : (
            <p className="hint">لم يُفرَّغ بعد. التفريغ يقرأ الملف ويعيد كل كلمة بتوقيتها.</p>
          )}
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
}): ReactElement {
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
}): ReactElement {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DirectorSheet | null>(sheet);
  const [dirty, setDirty] = useState(false);
  const [sfxFiles, setSfxFiles] = useState<string[]>([]);
  const [elements, setElements] = useState<string[]>([]);

  useEffect(() => setDraft(sheet), [sheet]);

  useEffect(() => {
    api
      .getPack(project.packId)
      .then((pack) => setSfxFiles(pack.assets.sfx.map((file) => file.split("/").pop() ?? file)))
      .catch(() => setSfxFiles([]));
  }, [project.packId]);

  useEffect(() => {
    void import("../render/elements.js").then((module) => setElements([...module.ELEMENTS]));
  }, []);

  const update = (index: number, patch: Partial<DirectorSheet["scenes"][number]>): void => {
    setDraft((current) => {
      if (!current) return current;
      const scenes = current.scenes.map((scene, position) => (position === index ? { ...scene, ...patch } : scene));
      return { ...current, scenes };
    });
    setDirty(true);
  };

  const save = async (): Promise<void> => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.putSheet(project.id, { ...draft, version: draft.version + 1 });
      setDraft(result.sheet);
      setDirty(false);
      onSaved(result.sheet, result.issues);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const generate = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const result = await api.generateSheet(project.id);
      onSaved(result.sheet, result.issues);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message.includes("مفتاح") ? "ما في مفتاح نموذج. أضفه من الإعدادات ← النماذج." : message);
    } finally {
      setBusy(false);
    }
  };

  const createDraft = async (): Promise<void> => {
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const empty: DirectorSheet = {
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
          elements: [{ name: "card", family: "graphic" as const }],
          accentColor: "#3CA9FF",
          words: [],
          silentGaps: [],
          sfx: [],
          transition: { out: "cut" as const, durationSec: 0 },
        })),
      };
      const saved = await api.putSheet(project.id, empty);
      onSaved(saved.sheet, saved.issues);
    } finally {
      setBusy(false);
    }
  };

  if (!draft) {
    return (
      <EmptyState
        icon="file"
        title={t("sheet.empty.title")}
        body={t("sheet.empty.body")}
        action={
          <div style={{ display: "flex", gap: "var(--s-2)", flexWrap: "wrap", justifyContent: "center" }}>
            <Button variant="primary" icon="spark" onClick={() => void generate()} disabled={busy}>
              {busy ? "جارٍ بناء الورقة من صوتك…" : "أنشئ الورقة من الصوت"}
            </Button>
            <Button variant="secondary" icon="plus" onClick={() => void createDraft()} disabled={busy}>
              {t("sheet.create")}
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Card>
        <CardHead
          title={t("sheet.scenes")}
          action={
            <div style={{ display: "flex", gap: "var(--s-2)", alignItems: "center", flexWrap: "wrap" }}>
              <Chip tone="brand">{t("sheet.version", { n: draft.version })}</Chip>
              <Button variant="secondary" size="sm" icon="spark" onClick={() => void generate()} disabled={busy}>
                أعد البناء من الصوت
              </Button>
              <Button variant="primary" size="sm" icon="check" onClick={() => void save()} disabled={busy || !dirty}>
                حفظ التعديلات
              </Button>
            </div>
          }
        />
        <div>
          {draft.scenes.map((scene, index) => (
            <div className="scene" key={scene.id} style={{ gridTemplateColumns: "74px minmax(0,1fr)" }}>
              <div>
                <div className="scene-id">{scene.id}</div>
                <div className="scene-time">
                  {scene.startSec.toFixed(2)}–{scene.endSec.toFixed(2)}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-2)" }}>
                <div className="row" style={{ gap: "var(--s-2)" }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 160 }}
                    value={scene.onScreenText[0] ?? ""}
                    placeholder="السطر الأول"
                    onChange={(event) => update(index, { onScreenText: [event.target.value, scene.onScreenText[1] ?? ""] })}
                  />
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 160 }}
                    value={scene.onScreenText[1] ?? ""}
                    placeholder="السطر الثاني (اختياري)"
                    onChange={(event) => update(index, { onScreenText: [scene.onScreenText[0] ?? "", event.target.value] })}
                  />
                </div>
                <div className="row" style={{ gap: "var(--s-2)" }}>
                  <input
                    className="input"
                    type="number"
                    step="0.1"
                    style={{ width: 96 }}
                    value={scene.startSec}
                    onChange={(event) => update(index, { startSec: Number(event.target.value) })}
                  />
                  <input
                    className="input"
                    type="number"
                    step="0.1"
                    style={{ width: 96 }}
                    value={scene.endSec}
                    onChange={(event) => update(index, { endSec: Number(event.target.value) })}
                  />
                  <select
                    className="select"
                    style={{ width: 130 }}
                    value={scene.transition.out}
                    onChange={(event) =>
                      update(index, {
                        transition: {
                          out: event.target.value as "cut" | "whip" | "dissolve",
                          durationSec: event.target.value === "cut" ? 0 : 0.24,
                        },
                      })
                    }
                  >
                    <option value="cut">قطع</option>
                    <option value="whip">whip</option>
                    <option value="dissolve">ذوبان</option>
                  </select>
                  <select
                    className="select"
                    style={{ width: 150 }}
                    value={scene.elements[0]?.name ?? "card"}
                    onChange={(event) => update(index, { elements: [{ name: event.target.value, family: "physical" }] })}
                  >
                    {elements.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="color"
                    aria-label="لون المشهد"
                    style={{ width: 44, height: 38, border: "1px solid var(--line-strong)", borderRadius: 10, background: "var(--surface)" }}
                    value={scene.accentColor}
                    onChange={(event) => update(index, { accentColor: event.target.value })}
                  />
                  <select
                    className="select"
                    style={{ width: 160 }}
                    value={scene.sfx[0]?.file ?? ""}
                    onChange={(event) =>
                      update(index, {
                        sfx: event.target.value
                          ? [{ file: event.target.value, atSec: scene.startSec, levelDb: scene.sfx[0]?.levelDb ?? 14 }]
                          : [],
                      })
                    }
                  >
                    <option value="">بلا مؤثر</option>
                    {sfxFiles.map((file) => (
                      <option key={file} value={file}>
                        {file}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="row" style={{ gap: "var(--s-2)" }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 120 }}
                    value={scene.idea.object}
                    placeholder="الكائن"
                    onChange={(event) => update(index, { idea: { ...scene.idea, object: event.target.value } })}
                  />
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 120 }}
                    value={scene.idea.action}
                    placeholder="الفعل"
                    onChange={(event) => update(index, { idea: { ...scene.idea, action: event.target.value } })}
                  />
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 120 }}
                    value={scene.idea.result}
                    placeholder="النتيجة المرئية"
                    onChange={(event) => update(index, { idea: { ...scene.idea, result: event.target.value } })}
                  />
                </div>
                <div className="scene-tags">
                  <Chip tone="neutral">{t("sheet.words", { n: scene.words.length })}</Chip>
                  <Chip tone="neutral">{t("sheet.sfx", { n: scene.sfx.length })}</Chip>
                  {scene.words.slice(0, 6).map((word, wordIndex) => (
                    <Chip key={`${scene.id}-w${wordIndex}`} tone="neutral">
                      {word.text}
                    </Chip>
                  ))}
                </div>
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
              {issues.map((issue, position) => (
                <div className="notice notice-warn" key={`${issue.code}-${position}`}>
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
