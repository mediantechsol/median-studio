/**
 * motion-lib.js — Style-agnostic motion primitives driven 100% by window.STYLE
 * Engine: GSAP Core used strictly as a deterministic timeline scheduler.
 * Rule: ZERO hardcoded durations, distances, colors, or GSAP default easing strings.
 */
(function (global) {
  "use strict";

  function reqStyle() {
    if (!global.STYLE) throw new Error("window.STYLE (constants) must be loaded before motion-lib.js");
    return global.STYLE;
  }

  /** Build fixed editorial grid background CSS variables from constants */
  function applyPaperPhase(el, phase) {
    const S = reqStyle();
    const isGrey = phase === 2;
    const bg = isGrey ? S.paper.phase2Hex : S.paper.phase1Hex;
    const alpha = isGrey ? S.paper.gridLineAlphaOnGrey : S.paper.gridLineAlphaOnWhite;
    const lineColor = `rgba(0,0,0,${alpha})`;
    el.style.backgroundColor = bg;
    el.style.backgroundImage =
      `linear-gradient(to right, ${lineColor} ${S.paper.gridLineWidthPx}px, transparent ${S.paper.gridLineWidthPx}px),` +
      `linear-gradient(to bottom, ${lineColor} ${S.paper.gridLineWidthPx}px, transparent ${S.paper.gridLineWidthPx}px)`;
    el.style.backgroundSize = `${S.paper.gridSpacingXPx}px ${S.paper.gridSpacingYPx}px`;
  }

  /** Horizontal SVG directional blur (X axis only, Y=0) */
  function scheduleHorizBlur(tl, filterBlurEl, start, dur, peakStdX) {
    const S = reqStyle();
    if (!filterBlurEl) return;
    const p = { v: 0 };
    const upDur = dur * S.typography.dirBlurPeakFrac;
    const dnDur = dur - upDur;
    tl.to(p, {
      v: peakStdX,
      duration: upDur,
      ease: S.easings.graphicOut,
      onUpdate: () => filterBlurEl.setAttribute("stdDeviation", `${p.v.toFixed(1)},0`),
    }, start).to(p, {
      v: 0,
      duration: dnDur,
      ease: S.easings.gravityIn,
      onUpdate: () => filterBlurEl.setAttribute("stdDeviation", `${p.v.toFixed(1)},0`),
    }, start + upDur);
  }

  /** Text horizontal-open reveal (supports RTL & LTR without breaking Arabic shaping) */
  function textOpen(tl, target, start, opts) {
    const S = reqStyle();
    const o = opts || {};
    const dur = o.duration || S.typography.openDurationSec;
    const origin = o.rtl ? "right center" : "left center";
    tl.fromTo(
      target,
      { scaleX: S.typography.openStartScaleX, transformOrigin: origin },
      { scaleX: S.typography.openEndScaleX, duration: dur, ease: S.easings.textOpen },
      start
    );
    tl.fromTo(
      target,
      { opacity: 0 },
      { opacity: 1, duration: S.typography.opacitySnapSec, ease: S.easings.linear },
      start
    );
    if (o.filterBlurEl) {
      scheduleHorizBlur(tl, o.filterBlurEl, start, dur, o.blurPeak || S.typography.dirBlurPeakStdX);
    }
  }

  /** Word-by-word sequence helper synced to explicit timestamps or measured stagger */
  function textWordSequence(tl, wordEls, baseStart, opts) {
    const S = reqStyle();
    const o = opts || {};
    const times = o.times || null;
    const stagger = o.stagger || S.typography.wordStaggerSec;
    wordEls.forEach((el, i) => {
      const t = times ? times[i] : baseStart + i * stagger;
      textOpen(tl, el, t, {
        rtl: Boolean(o.rtl),
        duration: o.duration || S.typography.openDurationSec,
        filterBlurEl: o.blurEls ? o.blurEls[i] : null,
        blurPeak: o.blurPeak,
      });
    });
  }

  /** Physical family: vertical container grow from hairline with measured overshoot */
  function containerGrow(tl, el, start) {
    const S = reqStyle();
    const C = S.physics.container;
    tl.fromTo(
      el,
      { height: C.startHeightPx },
      { height: C.overshootPeakPx, duration: C.growDurationSec, ease: S.easings.cardGrow },
      start
    ).to(
      el,
      { height: C.targetHeightPx, duration: C.settleDurationSec, ease: S.easings.reboundOut },
      start + C.growDurationSec
    );
  }

  /** Physical family: gravity drop + measured bounce ratios + tracking shadow */
  function gravityDrop(tl, el, shadowEl, start) {
    const S = reqStyle();
    const D = S.physics.drop;
    const dist = D.dropDistancePx;
    const b1 = dist * D.bounce1Ratio;
    const b2 = dist * D.bounce2Ratio;

    tl.set(el, { opacity: 1, y: 0 }, start)
      .to(el, { y: dist, duration: D.dropDurationSec, ease: S.easings.gravityIn }, start)
      .to(el, { y: dist - b1, duration: D.bounce1DurationSec, ease: S.easings.reboundOut }, start + D.dropDurationSec)
      .to(el, { y: dist - b2, duration: D.bounce2DurationSec * 0.52, ease: S.easings.gravityIn }, start + D.dropDurationSec + D.bounce1DurationSec)
      .to(el, { y: dist - b2 * 1.12, duration: D.bounce2DurationSec * 0.48, ease: S.easings.reboundOut }, start + D.dropDurationSec + D.bounce1DurationSec + D.bounce2DurationSec * 0.52);

    if (shadowEl) {
      tl.fromTo(shadowEl, { opacity: 0, scale: D.shadowMinScale }, { opacity: D.shadowMaxOpacity, scale: 1.0, duration: D.dropDurationSec, ease: S.easings.gravityIn }, start)
        .to(shadowEl, { opacity: D.shadowMaxOpacity * 0.45, scale: D.shadowMinScale + 0.12, duration: D.bounce1DurationSec, ease: S.easings.reboundOut }, start + D.dropDurationSec)
        .to(shadowEl, { opacity: D.shadowMaxOpacity * 0.85, scale: 0.94, duration: D.bounce2DurationSec, ease: S.easings.gravityIn }, start + D.dropDurationSec + D.bounce1DurationSec);
    }
  }

  /** Physical family: squash-and-stretch settle */
  function squashSettle(tl, el, start) {
    const S = reqStyle();
    const Q = S.physics.squash;
    const d = Q.durationSec;
    tl.fromTo(
      el,
      { scaleX: Q.startScaleX, scaleY: Q.startScaleY, opacity: 0 },
      { scaleX: Q.midScaleX, scaleY: Q.midScaleY, opacity: 1, duration: d * 0.36, ease: S.easings.reboundOut },
      start
    ).to(
      el,
      { scaleX: Q.reboundScaleX, scaleY: Q.reboundScaleY, duration: d * 0.34, ease: S.easings.graphicOut },
      start + d * 0.36
    ).to(
      el,
      { scaleX: 1, scaleY: 1, duration: d * 0.30, ease: S.easings.reboundOut },
      start + d * 0.70
    );
  }

  /** Physical family: radial elastic pop (+28.9% overshoot, -10.8% dip, settle) */
  function elasticPop(tl, el, start) {
    const S = reqStyle();
    const E = S.physics.elasticPop;
    tl.fromTo(
      el,
      { scale: E.startScale, opacity: 0 },
      { scale: 1, opacity: 1, duration: E.settleTotalSec, ease: S.easings.elasticPop },
      start
    );
  }

  /** Physical family: fast incoming projectile + target wobble */
  function projectileImpact(tl, projEl, projBlurEl, targetEl, start) {
    const S = reqStyle();
    const E = S.physics.elasticPop;
    tl.fromTo(
      projEl,
      { x: E.projectileTravelPx, opacity: 0 },
      { x: 0, opacity: 1, duration: E.projectileDurationSec, ease: S.easings.gravityIn },
      start
    );
    scheduleHorizBlur(tl, projBlurEl, start, E.projectileDurationSec, E.projectileDirBlurX);
    const tImp = start + E.projectileDurationSec;
    const wd = E.impactWobbleSec;
    tl.to(targetEl, { rotation: E.impactWobbleDeg, duration: wd * 0.25, ease: S.easings.reboundOut }, tImp)
      .to(targetEl, { rotation: -E.impactWobbleDeg * 0.7, duration: wd * 0.30, ease: S.easings.morphInOut }, tImp + wd * 0.25)
      .to(targetEl, { rotation: 0, duration: wd * 0.45, ease: S.easings.reboundOut }, tImp + wd * 0.55);
  }

  /** Graphic family: linear bottom-up bar draw (ZERO bounce, exact baseline) */
  function barDraw(tl, rectEls, start) {
    const S = reqStyle();
    const B = S.graphic.bars;
    rectEls.forEach((el, i) => {
      const h = Math.round(B.maxHeightPx * B.relativeHeights[i]);
      const yTop = B.baselineYPx - h;
      tl.fromTo(
        el,
        { attr: { y: B.baselineYPx, height: 0 } },
        { attr: { y: yTop, height: h }, duration: B.durationsSec[i], ease: S.easings.graphicOut },
        start + B.staggersSec[i]
      );
    });
  }

  /** Graphic family: tabular ease-out counter + vertical rise */
  function counterRun(tl, el, targetVal, start, formatter) {
    const S = reqStyle();
    const C = S.graphic.counter;
    const obj = { v: 0 };
    const fmt = formatter || ((n) => Math.round(n).toLocaleString("en-US"));
    tl.fromTo(
      el,
      { y: C.risePx, scale: C.startScale, opacity: 0 },
      { y: 0, scale: C.endScale, opacity: 1, duration: C.riseDurationSec, ease: S.easings.counterOut },
      start
    );
    tl.to(
      obj,
      {
        v: targetVal,
        duration: C.countDurationSec,
        ease: S.easings.counterOut,
        onUpdate: () => { el.textContent = fmt(obj.v); },
      },
      start
    );
  }

  /** Graphic family: framed dashed block with 4 corner dots appearing 2 frames early */
  function framedBlockSequence(tl, boxEls, start) {
    const S = reqStyle();
    const F = S.graphic.framedBlocks;
    boxEls.forEach((box, i) => {
      const t = start + F.staggersSec[i];
      const dots = box.querySelectorAll(".fdot");
      const border = box.querySelector(".fborder");
      const label = box.querySelector(".flabel");
      tl.fromTo(dots, { opacity: 0, scale: 0 }, { opacity: 1, scale: 1, duration: F.dotLeadSec, ease: S.easings.reboundOut }, t - F.dotLeadSec);
      tl.fromTo(border, { opacity: 0, scale: F.enterScaleStart }, { opacity: 1, scale: 1, duration: F.enterDurationSec, ease: S.easings.graphicOut }, t);
      if (label) {
        tl.fromTo(label, { opacity: 0, scale: F.enterScaleStart }, { opacity: 1, scale: 1, duration: F.enterDurationSec, ease: S.easings.graphicOut }, t + F.dotLeadSec * 0.5);
      }
    });
  }

  /** Morph/velocity family: linear vertex interpolation between equal-length point arrays */
  function morphPath(tl, pathEl, ptsA, ptsB, start, dur, init) {
    const S = reqStyle();
    const state = { t: 0 };
    const render = (k) => {
      let d = "";
      for (let i = 0; i < ptsA.length; i += 2) {
        const x = ptsA[i] + (ptsB[i] - ptsA[i]) * k;
        const y = ptsA[i + 1] + (ptsB[i + 1] - ptsA[i + 1]) * k;
        d += (i === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1) + " ";
      }
      pathEl.setAttribute("d", d + "Z");
    };
    if (init !== false) render(0);
    tl.to(state, { t: 1, duration: dur, ease: S.easings.morphInOut, onUpdate: () => render(state.t) }, start);
  }

  /** Velocity-coupled radial blur (blurred when fast, sharp on settle) */
  function velocityBlur(tl, filterBlurEl, start, dur) {
    const S = reqStyle();
    const M = S.morph;
    const p = { v: M.blurPeakStdPx };
    filterBlurEl.setAttribute("stdDeviation", String(M.blurPeakStdPx));
    tl.to(p, {
      v: M.blurLowSpeedStdPx,
      duration: dur,
      ease: S.easings.velocityBlurCurve,
      onUpdate: () => filterBlurEl.setAttribute("stdDeviation", p.v.toFixed(1)),
    }, start);
  }

  /** Standard fast whip exit (ease-in, faster than entrance) */
  function whipExit(tl, el, start) {
    const S = reqStyle();
    const T = S.transitions;
    tl.to(el, { y: -T.whipExitDistancePx, duration: T.whipExitDurationSec, ease: S.easings.whipIn }, start);
  }

  /** Deterministic SVG stroke draw */
  function strokeDraw(tl, pathEl, start, dur) {
    const S = reqStyle();
    const len = pathEl.getTotalLength();
    pathEl.style.strokeDasharray = `${len}`;
    pathEl.style.strokeDashoffset = `${len}`;
    tl.to(pathEl, { strokeDashoffset: 0, duration: dur, ease: S.easings.linear }, start);
  }

  /** Dashed SVG stroke draw via white mask reveal (preserves original stroke-dasharray!) */
  function dashedStrokeDraw(tl, maskPathEl, start, dur) {
    const S = reqStyle();
    const len = maskPathEl.getTotalLength();
    maskPathEl.style.strokeDasharray = `${len}`;
    maskPathEl.style.strokeDashoffset = `${len}`;
    tl.to(maskPathEl, { strokeDashoffset: 0, duration: dur, ease: S.easings.linear }, start);
  }

  global.MotionLib = {
    applyPaperPhase,
    scheduleHorizBlur,
    textOpen,
    textWordSequence,
    containerGrow,
    gravityDrop,
    squashSettle,
    elasticPop,
    projectileImpact,
    barDraw,
    counterRun,
    framedBlockSequence,
    morphPath,
    velocityBlur,
    whipExit,
    strokeDraw,
    dashedStrokeDraw,
  };
})(window);
