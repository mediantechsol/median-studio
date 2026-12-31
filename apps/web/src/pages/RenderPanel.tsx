import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import type { DirectorSheet, InstalledPack, ProjectMeta } from "@median/schema";
import { api } from "../lib/api.js";
import { useI18n } from "../i18n/index.js";
import { Button, Card, CardHead, Chip, Notice } from "../ui/primitives.js";
import { Icon } from "../ui/Icon.js";
import { drawFrame, type FrameState } from "../render/engine.js";
import { drawStill, renderReel, type RenderResult } from "../render/recorder.js";
import { loadPackFont, paletteFromPack, readStyleProfile, tokensFor } from "../render/tokens.js";
import { formatSeconds } from "../lib/format.js";

interface Props {
  project: ProjectMeta;
  /** The sheet the project page already loaded — never re-fetched here. */
  sheet: DirectorSheet | null;
  mode: "proof" | "full";
}

const PROOF_SECONDS = 15;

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
                ? "مقطع إثبات قصير بالصوت، يُسجَّل في متصفحك من نفس ورقة الإخراج قبل الالتزام بالكامل."
                : "الرندر الكامل: نفس المسار، لكل مدة التعليق الصوتي."}
            </p>
            <div className="project-meta">
              <span>{sheet.scenes.length} مشهد</span>
              <span className="ltr">{formatSeconds(duration)}</span>
              <span className="ltr">
                {state?.width}×{state?.height}
              </span>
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
              <div style={{ display: "flex", gap: "var(--s-2)", flexWrap: "wrap" }}>
                <Button variant="primary" icon="play" onClick={() => void start()}>
                  {mode === "proof" ? "شغّل الإثبات" : "شغّل الرندر الكامل"}
                </Button>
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
    </div>
  );
}

void drawStill;
