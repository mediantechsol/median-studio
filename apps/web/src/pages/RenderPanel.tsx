import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import type { DirectorSheet, InstalledPack, ProjectMeta } from "@median/schema";
import { api } from "../lib/api.js";
import { useI18n } from "../i18n/index.js";
import { Button, Card, CardHead, Chip, Notice } from "../ui/primitives.js";
import { Icon } from "../ui/Icon.js";
import { drawFrame, type FrameState } from "../render/engine.js";
import { drawStill, renderReel, type RenderResult } from "../render/recorder.js";
import { loadPackFont, paletteFromPack, readStyleProfile, tokensFor } from "../render/tokens.js";
import { formatBytes, formatSeconds } from "../lib/format.js";
import type { LocalRenderRow } from "../lib/api.js";

/** What the worker is doing, in words he can read while it happens. */
const PHASE_LABEL: Record<string, string> = {
  scenes: "كتابة كود المشاهد",
  stage: "تجهيز المسرح",
  capture: "التصوير إطاراً بإطار",
  encode: "دمج الصوت والترميز",
  done: "تم",
};

/**
 * One number for the whole film, weighted by what actually takes the time:
 * writing the scene code is about as long as drawing the frames, and encoding
 * is short. A phase without a counter still moves the bar, so it never looks
 * frozen while the model is thinking.
 */
function overallProgress(row: { phase?: string; done?: number; total?: number }): number {
  const total = row.total ?? 0;
  const part = total > 0 ? Math.min(1, Math.max(0, (row.done ?? 0) / total)) : 0;
  switch (row.phase) {
    case "scenes":
      return 0.04 + part * 0.46;
    case "stage":
      return 0.52;
    case "capture":
      return 0.54 + part * 0.36;
    case "encode":
      return 0.92;
    case "done":
      return 1;
    default:
      return 0.02;
  }
}

/** "مشهد ٤ من ١٧" — the counter that tells him the job is alive. */
function phaseCounter(row: { phase?: string; done?: number; total?: number }): string {
  if (!row.total) return "";
  if (row.phase === "capture") return `إطار ${row.done ?? 0} من ${row.total}`;
  if (row.phase === "scenes") return `مشهد ${row.done ?? 0} من ${row.total}`;
  return "";
}

interface Props {
  project: ProjectMeta;
  /** The sheet the project page already loaded — never re-fetched here. */
  sheet: DirectorSheet | null;
  mode: "proof" | "full";
}

const PROOF_SECONDS = 15;
/** A proof is a short film from the real engine: the first few scenes. */
const PROOF_SCENES = 3;

export function RenderPanel({ project, sheet: initialSheet, mode }: Props): ReactElement {
  const { t } = useI18n();
  const [sheet, setSheet] = useState<DirectorSheet | null>(null);
  const [pack, setPack] = useState<InstalledPack | null>(null);
  const [state, setState] = useState<FrameState | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const range = useMemo(() => {
    const to = mode === "proof" ? Math.min(PROOF_SECONDS, duration || PROOF_SECONDS) : duration;
    return { fromSec: 0, toSec: to };
  }, [mode, duration]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const packData = await api.getPack(project.packId);
        if (!alive) return;
        setPack(packData);
        const loaded = initialSheet;
        if (!loaded) {
          setReady(true);
          return;
        }
        setSheet(loaded);
        const [palette, fontFamily, profile] = await Promise.all([
          paletteFromPack(packData),
          loadPackFont(packData),
          readStyleProfile(packData),
        ]);
        const tokens = {
          ...tokensFor(packData, palette, fontFamily),
          look: profile.look,
          heroRatio: profile.heroRatio,
          paperLight: profile.paperLight,
          paperDark: profile.paperDark,
        };
        const hasVoice = project.sources.some((source) => source.kind === "voiceover");
        let measured = loaded.scenes.at(-1)?.endSec ?? 0;
        if (hasVoice) {
          const url = api.sourceUrl(project.id, "voiceover");
          setAudioUrl(url);
          measured = await new Promise<number>((resolve) => {
            const probe = new Audio(url);
            probe.addEventListener("loadedmetadata", () => resolve(probe.duration || measured), { once: true });
            probe.addEventListener("error", () => resolve(measured), { once: true });
          });
        }
        if (!alive) return;
        setDuration(measured);
        const canvas = project.canvas;
        const scale = mode === "proof" ? 720 / Math.min(canvas.width, canvas.height) : 1;
        const resolution = {
          width: Math.round((canvas.width * scale) / 2) * 2,
          height: Math.round((canvas.height * scale) / 2) * 2,
        };
        setState({ width: resolution.width, height: resolution.height, tokens, sheet: loaded });
        setReady(true);
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : String(cause));
      }
    })();
    return () => {
      alive = false;
    };
  }, [project.id, project.packId, project.sources, mode, initialSheet]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !state || !sheet) return;
    canvas.width = state.width;
    canvas.height = state.height;
    const context = canvas.getContext("2d");
    if (context) drawFrame(context, state, Math.min(1.2, (sheet.scenes[0]?.endSec ?? 2) / 2));
  }, [state, sheet]);

  const start = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !state || !audioUrl) return;
    setError(null);
    setResult(null);
    setProgress(0);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const output = await renderReel({
        sheet: state.sheet,
        state,
        canvas,
        audioUrl,
        packId: project.packId,
        fromSec: range.fromSec,
        toSec: range.toSec,
        fps: 30,
        onProgress: setProgress,
        signal: controller.signal,
      });
      setResult(output);
      setProgress(1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setProgress(null);
    }
  }, [audioUrl, range, state]);

  const [device, setDevice] = useState<LocalRenderRow | null>(null);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [history, setHistory] = useState<LocalRenderRow[]>([]);

  const refreshHistory = useCallback(async (): Promise<void> => {
    try {
      const { renders } = await api.localRenders(project.id);
      setHistory(renders.slice(0, 6));
    } catch {
      // History is context, never a reason to fail the panel.
    }
  }, [project.id]);

  /**
   * Follows one render to its end. Also used when the page is opened while a
   * render is already running — otherwise he has to stare at the screen to
   * know the job is alive.
   */
  const track = useCallback(
    async (renderId: string, durationSec: number): Promise<void> => {
      setDevice({ renderId, status: "running", bytes: null, log: "", durationSec });
      for (let attempt = 0; attempt < 900; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const { renders } = await api.localRenders(project.id);
        const row = renders.find((entry) => entry.renderId === renderId);
        if (!row) continue;
        setDevice(row);
        if (row.status !== "running") {
          void refreshHistory();
          return;
        }
      }
    },
    [project.id, refreshHistory],
  );

  const cancelRender = useCallback(
    async (renderId: string): Promise<void> => {
      try {
        await api.cancelLocalRender(project.id, renderId);
      } catch {
        // The row is reaped by the server either way.
      }
      setDevice(null);
      void refreshHistory();
    },
    [project.id, refreshHistory],
  );

  const resumed = useRef(false);
  useEffect(() => {
    void (async () => {
      await refreshHistory();
      if (resumed.current) return;
      const running = (await api.localRenders(project.id).catch(() => ({ renders: [] as LocalRenderRow[] }))).renders.find(
        (row) => row.status === "running",
      );
      if (running) {
        resumed.current = true;
        void track(running.renderId, running.durationSec);
      }
    })();
  }, [project.id, refreshHistory, track]);

  /**
   * The same film, rendered by this machine instead of CI: the worker script
   * runs next to the server, with the local Chrome and ffmpeg. On a phone that
   * is the only path there is.
   */
  const renderOnDevice = async (): Promise<void> => {
    setDeviceBusy(true);
    setError(null);
    try {
      const started = await api.renderLocal(project.id, mode === "proof" ? { mode: "proof", scenes: PROOF_SCENES } : { mode: "full" });
      await track(started.renderId, started.durationSec);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setDeviceBusy(false);
    }
  };

  const stop = (): void => {
    abortRef.current?.abort();
    setProgress(null);
  };

  const downloadUrl = useMemo(() => (result ? URL.createObjectURL(result.blob) : null), [result]);

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!ready) return <Card className="card-pad">{t("common.loading")}</Card>;
  if (!sheet) {
    return (
      <Notice tone="warn">
        ما في ورقة إخراج بعد. أنشئ الورقة من تبويب «ورقة الإخراج» أولاً — الرندر يقرأ منها.
      </Notice>
    );
  }
  if (!audioUrl) {
    return <Notice tone="warn">ارفع التعليق الصوتي أولاً — الصوت هو ما يُبنى عليه الفيديو.</Notice>;
  }

  const rendering = progress !== null && progress < 1;

  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
      <Card>
        <CardHead
          title={mode === "proof" ? t("plan.proof") : t("plan.full")}
          action={
            <Chip tone="brand">
              <span className="ltr">
                {formatSeconds(range.fromSec)}–{formatSeconds(range.toSec)}
              </span>
            </Chip>
          }
        />
        <div className="card-body" style={{ display: "flex", gap: "var(--s-5)", flexWrap: "wrap", alignItems: "flex-start" }}>
          <canvas
            ref={canvasRef}
            style={{
              width: 216,
              aspectRatio: `${state?.width ?? 9} / ${state?.height ?? 16}`,
              borderRadius: "var(--r-md)",
              border: "1px solid var(--line)",
              background: "#fff",
            }}
          />
          <div style={{ flex: 1, minWidth: 240, display: "flex", flexDirection: "column", gap: "var(--s-3)" }}>
            <p className="hint">
              {mode === "proof"
                ? `إثبات حقيقي من نفس محرك الذكاء: أول ${PROOF_SCENES} مشاهد فقط — كود مولّد فعلاً، Chrome و ffmpeg على هذا الجهاز، فيلم قصير تحكم عليه قبل الالتزام بالكامل.`
                : "الرندر الكامل: نفس المحرك، لكل مشاهد الورقة وكل مدة التعليق الصوتي."}
            </p>
            <div className="project-meta">
              <span>{sheet.scenes.length} مشهد</span>
              <span className="ltr">{formatSeconds(duration)}</span>
              <span className="ltr">
                {project.canvas.width}×{project.canvas.height}
              </span>
            </div>
            <div style={{ display: "flex", gap: "var(--s-2)", alignItems: "center", flexWrap: "wrap", borderTop: "1px solid var(--line)", paddingTop: "var(--s-3)" }}>
              <Button variant="primary" icon="play" onClick={() => void renderOnDevice()} disabled={deviceBusy || device?.status === "running"}>
                {device?.status === "running"
                  ? "جارٍ الرندر على هذا الجهاز…"
                  : mode === "proof"
                    ? `إثبات على الجهاز · ${PROOF_SCENES} مشاهد (محرك الذكاء)`
                    : "ارندر الفيلم على هذا الجهاز (محرك الذكاء)"}
              </Button>
              {device?.status === "ready" ? (
                <a className="btn btn-secondary" href={api.localRenderUrl(project.id, device.renderId)} download={`${project.name}.mp4`}>
                  نزّل الفيلم ({formatBytes(device.bytes ?? 0)})
                </a>
              ) : null}
              {device?.status === "failed" ? <span className="hint">فشل الرندر — افتح السجل في نهاية الصفحة.</span> : null}
              {(device?.status === "running" ? device : history.find((row) => row.status === "running")) ? (
                (() => {
                  const live = device?.status === "running" ? device : (history.find((row) => row.status === "running") as LocalRenderRow);
                  return (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "var(--s-2)", width: "100%" }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>
                          {PHASE_LABEL[live.phase ?? ""] ?? "جارٍ التحضير"}
                          {phaseCounter(live) ? ` · ${phaseCounter(live)}` : ""}
                        </span>
                        <span className="ltr" style={{ fontSize: 13, fontWeight: 700 }}>
                          {Math.round(overallProgress(live) * 100)}%
                        </span>
                      </div>
                      <div style={{ height: 10, background: "var(--ink-100)", borderRadius: 99, overflow: "hidden", width: "100%" }}>
                        <div
                          style={{
                            height: "100%",
                            width: `${Math.round(overallProgress(live) * 100)}%`,
                            background: "var(--brand-600)",
                            transition: "width 600ms ease",
                          }}
                        />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--s-2)", width: "100%" }}>
                        <span className="hint">الرندر يعمل في الخلفية على هذا الجهاز. لا تسحب تيرمكس من قائمة التطبيقات قبل أن ينتهي.</span>
                        <Button variant="secondary" size="sm" onClick={() => void cancelRender(live.renderId)}>
                          إلغاء
                        </Button>
                      </div>
                    </>
                  );
                })()
              ) : null}
              <span className="hint">يفتح Chrome المحلي و ffmpeg على نفس الجهاز، ويكتب الفيلم في مجلد البيانات. لا يحتاج إنترنت بعد التوليد.</span>
            </div>

            {rendering ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--s-2)" }}>
                <div style={{ height: 8, background: "var(--ink-100)", borderRadius: 99, overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.round((progress ?? 0) * 100)}%`,
                      background: "var(--brand-600)",
                      transition: "width 120ms linear",
                    }}
                  />
                </div>
                <div className="hint">جارٍ التسجيل… {Math.round((progress ?? 0) * 100)}%</div>
                <Button variant="secondary" size="sm" onClick={stop}>
                  إيقاف
                </Button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: "var(--s-2)", flexWrap: "wrap", alignItems: "center" }}>
                <Button variant="secondary" icon="play" onClick={() => void start()}>
                  {mode === "proof" ? "تسجيل سريع في المتصفح (قالب المعاينة)" : "تسجيل سريع في المتصفح (قالب المعاينة)"}
                </Button>
                <span className="hint">
                  هذا التسجيل يرسم بقوالب المعاينة الثابتة، ما يشغّل محرك الذكاء — للمقارنة السريعة فقط. الفيلم الحقيقي من الزر الأزرق فوق.
                </span>
                {downloadUrl && result ? (
                  <a className="btn btn-secondary" href={downloadUrl} download={`${project.name}-${mode}.${result.extension}`}>
                    <Icon name="upload" size={16} />
                    نزّل الملف ({result.extension.toUpperCase()})
                  </a>
                ) : null}
              </div>
            )}
            {result ? (
              <div className="grid" style={{ gap: "var(--s-2)" }}>
                <video src={downloadUrl ?? undefined} controls style={{ width: "100%", borderRadius: "var(--r-md)", background: "#000" }} />
                <span className="hint">
                  جاهز: {result.extension.toUpperCase()} · {Math.round(result.blob.size / 1024)} كيلو ·{" "}
                  <span className="ltr">{formatSeconds(result.durationSec)}</span>
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </Card>

      {history.length > 0 ? (
        <Card>
          <CardHead
            title="رندرات هذا المشروع على الجهاز"
            action={<Chip tone="neutral">{history.length}</Chip>}
          />
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: "var(--s-2)" }}>
            {history.map((row) => (
              <div
                key={row.renderId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "var(--s-3)",
                  padding: "var(--s-2) 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <span className="ltr" style={{ fontSize: 12, opacity: 0.7 }}>
                  {row.startedAt ? new Date(row.startedAt).toLocaleString("ar") : row.renderId.slice(0, 8)}
                </span>
                <span style={{ fontSize: 13 }}>
                  {row.mode === "proof" ? "إثبات · " : ""}
                  {row.status === "ready" ? "جاهز" : row.status === "failed" ? "فشل" : `يعمل · ${PHASE_LABEL[row.phase ?? ""] ?? ""}`}
                  {row.status === "ready" && row.bytes ? ` · ${formatBytes(row.bytes)}` : ""}
                </span>
                {row.status === "ready" ? (
                  <a className="btn btn-secondary" href={api.localRenderUrl(project.id, row.renderId)} download={`${project.name}.mp4`}>
                    نزّل
                  </a>
                ) : row.status === "running" ? (
                  <span style={{ display: "flex", alignItems: "center", gap: "var(--s-2)" }}>
                    <span className="ltr" style={{ fontSize: 12, fontWeight: 700 }}>
                      {Math.round(overallProgress(row) * 100)}%
                    </span>
                    <Button variant="secondary" size="sm" onClick={() => void cancelRender(row.renderId)}>
                      إلغاء
                    </Button>
                  </span>
                ) : (
                  <span className="hint">افتح السجل</span>
                )}
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

void drawStill;
