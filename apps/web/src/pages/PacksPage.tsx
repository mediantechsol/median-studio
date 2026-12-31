import type { ReactElement } from "react";
import { useCallback, useEffect, useState } from "react";
import type { InstalledPack } from "@median/schema";
import { api } from "../lib/api.js";
import { measureReference } from "../lib/reference-metrics.js";
import { formatBytes } from "../lib/format.js";
import { useI18n } from "../i18n/index.js";
import { useRef } from "react";
import { Button, Card, Chip, EmptyState, Notice } from "../ui/primitives.js";
import { Icon } from "../ui/Icon.js";

export function PacksPage(): ReactElement {
  const { t } = useI18n();
  const [packs, setPacks] = useState<InstalledPack[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [fromReference, setFromReference] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const upload = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await api.uploadPack(file);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  /** Two taps, because a pack holds work: the stage, the fonts, the assets. */
  const remove = async (id: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await api.deletePack(id);
      setConfirming(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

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

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">{t("packs.title")}</h1>
          <p className="page-sub">{t("packs.sub")}</p>
        </div>
        <div className="page-actions">
          <Button variant="primary" icon="plus" onClick={() => setCreating((open) => !open)}>
            ستايل جديد
          </Button>
          <Button variant="ghost" icon="spark" onClick={() => setFromReference((open) => !open)} disabled={busy}>
            ستايل جديد من مرجع
          </Button>
          <Button variant="ghost" icon="upload" onClick={() => fileInput.current?.click()} disabled={busy}>
            {busy ? "جارٍ التثبيت…" : t("packs.import")}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(event) => void upload(event.target.files?.[0])}
          />
        </div>
      </header>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {fromReference ? (
        <ExtractStyleCard
          packs={packs ?? []}
          onCancel={() => setFromReference(false)}
          onCreated={async () => {
            setFromReference(false);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}

      {creating ? (
        <CreatePackCard
          onCancel={() => setCreating(false)}
          onCreated={async () => {
            setCreating(false);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}

      {packs === null ? (
        <Card className="card-pad">{t("common.loading")}</Card>
      ) : packs.length === 0 ? (
        <EmptyState
          icon="layers"
          title={t("packs.empty.title")}
          body={t("packs.empty.body")}
          action={
            <Button variant="primary" icon="plus" onClick={() => fileInput.current?.click()} disabled={busy}>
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
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "var(--s-2)" }}>
                  <Chip tone={pack.issues.length === 0 ? "success" : "warning"} dot>
                    {pack.issues.length === 0 ? t("packs.ok") : t("packs.broken", { n: pack.issues.length })}
                  </Chip>
                  <a className="hint" href={api.packArchiveUrl(pack.id)} download={`${pack.id}.zip`}>
                    صدّر
                  </a>
                  {confirming === pack.id ? (
                    <div style={{ display: "flex", gap: "var(--s-2)", alignItems: "center" }}>
                      <Button variant="ghost" size="sm" onClick={() => void remove(pack.id)} disabled={busy}>
                        تأكيد الحذف
                      </Button>
                      <button className="hint" type="button" onClick={() => setConfirming(null)} style={{ background: "none", border: 0, cursor: "pointer" }}>
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      className="hint"
                      type="button"
                      onClick={() => setConfirming(pack.id)}
                      style={{ background: "none", border: 0, cursor: "pointer", color: "var(--danger, #d33)" }}
                    >
                      حذف
                    </button>
                  )}
                </div>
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
                <dd style={{ direction: "ltr", textAlign: "start" }}>
                  {pack.capabilities?.canvasRenderer ? "canvas (studio)" : pack.engine.stagePath}
                </dd>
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

    </div>
  );
}

const readAsBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("تعذّر قراءة الملف"));
    reader.readAsDataURL(file);
  });

const SIZES = [
  { id: "reel", label: "ريل 1080×1920", width: 1080, height: 1920 },
  { id: "square", label: "مربع 1080×1080", width: 1080, height: 1080 },
  { id: "youtube", label: "يوتيوب 1920×1080", width: 1920, height: 1080 },
] as const;

/** Creates a real pack from values entered here: manifest, constants, fonts and SFX. */
function CreatePackCard({
  onCancel,
  onCreated,
  onError,
}: {
  onCancel: () => void;
  onCreated: () => Promise<void>;
  onError: (message: string) => void;
}): ReactElement {
  const [name, setName] = useState("");
  const [sizeId, setSizeId] = useState<(typeof SIZES)[number]["id"]>("reel");
  const [accent, setAccent] = useState("#3CA9FF");
  const [paper, setPaper] = useState("#FFFFFF");
  const [ink, setInk] = useState("#0B0F14");
  const [heroPx, setHeroPx] = useState(95);
  const [entrySec, setEntrySec] = useState(0.3);
  const [fonts, setFonts] = useState<File[]>([]);
  const [sfx, setSfx] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const size = SIZES.find((entry) => entry.id === sizeId) ?? SIZES[0];

  const submit = async (): Promise<void> => {
    if (!name.trim()) {
      onError("اسم الستايل مطلوب");
      return;
    }
    setBusy(true);
    try {
      await api.createPack({
        name: name.trim(),
        canvas: { width: size.width, height: size.height, fps: 30 },
        colors: { accent, paper, ink },
        heroPx,
        entrySec,
        fonts: await Promise.all(fonts.map(async (file) => ({ filename: file.name, data: await readAsBase64(file) }))),
        sfx: await Promise.all(sfx.map(async (file) => ({ filename: file.name, data: await readAsBase64(file) }))),
      });
      await onCreated();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const field = { display: "grid", gap: "var(--s-2)" } as const;
  const label = { fontSize: 13, color: "var(--ink-2)" } as const;

  return (
    <div style={{ marginBottom: "var(--s-5)" }}>
    <Card className="card-pad">
      <div className="project-name" style={{ marginBottom: "var(--s-4)" }}>ستايل جديد</div>
      <div className="grid" style={{ gap: "var(--s-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <label style={field}>
          <span style={label}>الاسم</span>
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="مثال: ستايل ماليو الداكن" />
        </label>
        <label style={field}>
          <span style={label}>المقاس</span>
          <select className="input" value={sizeId} onChange={(event) => setSizeId(event.target.value as (typeof SIZES)[number]["id"])}>
            {SIZES.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.label}</option>
            ))}
          </select>
        </label>
        <label style={field}>
          <span style={label}>اللون المميز</span>
          <input className="input" type="color" value={accent} onChange={(event) => setAccent(event.target.value)} />
        </label>
        <label style={field}>
          <span style={label}>الخلفية</span>
          <input className="input" type="color" value={paper} onChange={(event) => setPaper(event.target.value)} />
        </label>
        <label style={field}>
          <span style={label}>لون النص</span>
          <input className="input" type="color" value={ink} onChange={(event) => setInk(event.target.value)} />
        </label>
        <label style={field}>
          <span style={label}>مقاس العنوان (بكسل)</span>
          <input className="input" type="number" min={40} max={size.width * 0.2} value={heroPx} onChange={(event) => setHeroPx(Number(event.target.value))} />
        </label>
        <label style={field}>
          <span style={label}>مدة دخول النص (ثانية)</span>
          <input className="input" type="number" step="0.05" min={0.05} max={2} value={entrySec} onChange={(event) => setEntrySec(Number(event.target.value))} />
        </label>
        <label style={field}>
          <span style={label}>خطوط (OTF/TTF/WOFF2)</span>
          <input className="input" type="file" multiple accept=".otf,.ttf,.woff,.woff2" onChange={(event) => setFonts(Array.from(event.target.files ?? []))} />
        </label>
        <label style={field}>
          <span style={label}>مؤثرات صوتية</span>
          <input className="input" type="file" multiple accept="audio/*" onChange={(event) => setSfx(Array.from(event.target.files ?? []))} />
        </label>
      </div>
      <div style={{ display: "flex", gap: "var(--s-3)", marginTop: "var(--s-4)" }}>
        <Button variant="primary" onClick={() => void submit()} disabled={busy}>
          {busy ? "جارٍ الإنشاء…" : "أنشئ الستايل"}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>إلغاء</Button>
      </div>
    </Card>
    </div>
  );
}

/**
 * Style from a reference film, in the library itself: pick the video, measure it
 * here (only a browser can decode it), and the studio writes the pack.
 */
function ExtractStyleCard({
  packs,
  onCancel,
  onCreated,
  onError,
}: {
  packs: InstalledPack[];
  onCancel: () => void;
  onCreated: () => Promise<void>;
  onError: (message: string) => void;
}): ReactElement {
  const [name, setName] = useState("");
  const [basePackId, setBasePackId] = useState(packs[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<{ ratio: number; stage: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    if (!file) {
      onError("اختر فيديو المرجع أولاً");
      return;
    }
    setBusy(true);
    onError("");
    try {
      setProgress({ ratio: 0, stage: "نقيس الإطارات" });
      const measured = await measureReference(file, (ratio) => setProgress({ ratio, stage: "نقيس الإطارات" }));
      setProgress({ ratio: 1, stage: "نقرأ الستايل من الإطارات" });
      await api.extractStyleFromReference({
        name: name.trim() || undefined,
        basePackId: basePackId || undefined,
        measurement: measured.measurement,
        frames: measured.frames,
      });
      await onCreated();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };

  return (
    <Card className="card-pad">
      <div className="grid" style={{ gap: "var(--s-3)" }}>
        <div>
          <div className="project-name">ستايل جديد من مرجع</div>
          <span className="hint">
            الكود يقيس القطعات والحركة واللوحة وسطح الأجسام من الفيديو، والنموذج يقرأ النصوص وعائلات الحركة. الناتج حزمة كاملة على مسرح الحزمة التي تختارها.
          </span>
        </div>
        <label className="field">
          <span className="label">فيديو المرجع</span>
          <input
            className="input"
            type="file"
            accept="video/*"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            disabled={busy}
          />
          {file ? (
            <span className="hint">
              {file.name} · {formatBytes(file.size)}
            </span>
          ) : null}
        </label>
        <label className="field">
          <span className="label">اسم الستايل</span>
          <input
            className="input"
            value={name}
            placeholder="اتركه فارغاً ويُسمّى بتاريخ اليوم"
            onChange={(event) => setName(event.target.value)}
            disabled={busy}
          />
        </label>
        <label className="field">
          <span className="label">مسرح الحزمة</span>
          <select className="select" value={basePackId} onChange={(event) => setBasePackId(event.target.value)} disabled={busy}>
            {packs.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.name}
              </option>
            ))}
          </select>
          <span className="hint">الستايل الجديد يستعير مسرح هذه الحزمة وخطوطها ومؤثراتها، فلا يخرج ملفاً لا يُرندر.</span>
        </label>
        <div style={{ display: "flex", gap: "var(--s-2)", alignItems: "center" }}>
          <Button variant="primary" icon="spark" onClick={() => void submit()} disabled={busy || !file}>
            {progress ? `${progress.stage} ${Math.round(progress.ratio * 100)}%` : busy ? "جارٍ الاستخراج…" : "استخرج الستايل"}
          </Button>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            إلغاء
          </Button>
        </div>
      </div>
    </Card>
  );
}
