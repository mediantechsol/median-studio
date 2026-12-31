/**
 * scenes.js — Stage 3 execution, S01..S07, transcribed from the director sheet §5.
 * Motion comes only from MotionLib + STYLE constants; layout/copy/timing from SCENE_CFG.
 */
(function () {
  "use strict";
  const S = window.STYLE, B = window.BRAND, C = window.SCENE_CFG;
  const W = S.meta.width, H = S.meta.height;
  const NS = "http://www.w3.org/2000/svg";
  const col = (t) => B[t] || t;

  let seq = 0;
  function makeBlur() {
    const id = "wblur" + (seq++);
    const f = document.createElementNS(NS, "filter");
    f.setAttribute("id", id);
    f.setAttribute("x", "-50%"); f.setAttribute("y", "-50%");
    f.setAttribute("width", "200%"); f.setAttribute("height", "200%");
    const g = document.createElementNS(NS, "feGaussianBlur");
    g.setAttribute("stdDeviation", "0,0");
    f.appendChild(g);
    document.getElementById("filterdefs").appendChild(f);
    return { id, blurEl: g };
  }

  function makeLine(parent, spec) {
    const d = document.createElement("div");
    d.className = "line";
    d.id = spec.id;
    d.style.top = spec.top + "px";
    if (spec.width) { d.style.width = spec.width + "px"; d.style.left = "0px"; }
    d.style.fontSize = spec.size + "px";
    d.style.fontWeight = spec.weight;
    d.style.color = col(spec.color);
    d.style.gap = (spec.size * C.wordGapRatio).toFixed(1) + "px";
    d.style.lineHeight = String(S.typography.lineHeightTight);
    const words = [], blurs = [];
    spec.words.forEach((w) => {
      const s = document.createElement("span");
      s.className = "w";
      s.textContent = w;
      s.style.opacity = "0";
      const bf = makeBlur();
      s.style.filter = "url(#" + bf.id + ")";
      d.appendChild(s);
      words.push(s); blurs.push(bf.blurEl);
    });
    parent.appendChild(d);
    return { el: d, words, blurs };
  }

  function sequenceLine(tl, line, spec) {
    line.words.forEach((el, i) => {
      window.MotionLib.textOpen(tl, el, spec.times[i], {
        rtl: true, duration: C.textOpenDur,
        filterBlurEl: line.blurs[i], blurPeak: C.blurPeak,
      });
    });
  }

  // ---------- paper ----------
  const paperBase = document.getElementById("paperBase");
  const paperGrid = document.getElementById("paperGrid");
  window.MotionLib.applyPaperPhase(paperBase, 1);
  window.MotionLib.applyPaperPhase(paperGrid, 1);
  paperGrid.style.backgroundColor = "transparent";

  document.getElementById("vignette").style.background =
    "radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) " + S.paper.vignetteInnerStopPct +
    "%, rgba(0,0,0," + S.paper.vignetteEdgeAlpha + ") 100%)";
  const grain = document.getElementById("grain");
  grain.style.opacity = String(S.paper.grainOpacity);
  grain.style.backgroundImage =
    "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'>" +
    "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/>" +
    "</filter><rect width='180' height='180' filter='url(%23n)'/></svg>\")";

  // ---------- S01 ----------
  const s1 = document.getElementById("scene1");
  const cd = C.s01.card;
  const card = document.createElement("div");
  card.className = "card";
  card.style.left = cd.left + "px";
  card.style.top = cd.top + "px";
  card.style.width = cd.w + "px";
  card.style.height = S.physics.container.startHeightPx + "px";
  card.style.borderRadius = cd.radius + "px";
  card.style.background = B.purple;
  card.style.direction = "rtl";
  card.style.boxShadow = "0 30px 70px rgba(107,33,168,0.20)";
  s1.appendChild(card);
  const s1lines = C.s01.lines.map((sp) => makeLine(card, sp));

  const dotWrap = document.createElement("div");
  dotWrap.style.cssText = "position:absolute;left:" + ((W - C.s01.dot.d) / 2) + "px;top:" + C.s01.dot.startTop + "px";
  const dot = document.createElement("div");
  dot.style.cssText = "width:" + C.s01.dot.d + "px;height:" + C.s01.dot.d + "px;border-radius:50%;background:" +
    col(C.s01.dot.color) + ";opacity:0";
  const dotShadow = document.createElement("div");
  dotShadow.style.cssText = "position:absolute;left:0;top:" + C.s01.dot.d + "px;width:" + C.s01.dot.d +
    "px;height:26px;border-radius:50%;background:rgba(107,33,168,0.30);filter:blur(" +
    S.physics.drop.shadowBlurPx + "px);opacity:0";
  dotWrap.appendChild(dotShadow); dotWrap.appendChild(dot);
  s1.appendChild(dotWrap);

  // ---------- S02 ----------
  const s2 = document.getElementById("scene2");
  const s2lines = C.s02.lines.map((sp) => makeLine(s2, sp));
  const arc = C.s02.arc;
  const arcWrap = document.createElement("div");
  arcWrap.style.cssText = "position:absolute;left:" + ((W - arc.size) / 2) + "px;top:" + arc.top + "px";
  const asvg = document.createElementNS(NS, "svg");
  asvg.setAttribute("width", arc.size); asvg.setAttribute("height", arc.size);
  const adefs = document.createElementNS(NS, "defs");
  const amask = document.createElementNS(NS, "mask");
  amask.setAttribute("id", "arcmask");
  const aMaskPath = document.createElementNS(NS, "circle");
  [["cx", arc.size / 2], ["cy", arc.size / 2], ["r", arc.size / 2 - 8]].forEach(([k, v]) => aMaskPath.setAttribute(k, v));
  aMaskPath.setAttribute("fill", "none"); aMaskPath.setAttribute("stroke", "#fff");
  aMaskPath.setAttribute("stroke-width", 14);
  amask.appendChild(aMaskPath); adefs.appendChild(amask); asvg.appendChild(adefs);
  const arcCircle = document.createElementNS(NS, "circle");
  [["cx", arc.size / 2], ["cy", arc.size / 2], ["r", arc.size / 2 - 8]].forEach(([k, v]) => arcCircle.setAttribute(k, v));
  arcCircle.setAttribute("fill", "none");
  arcCircle.setAttribute("stroke", col(arc.color));
  arcCircle.setAttribute("stroke-width", arc.strokeW);
  arcCircle.setAttribute("stroke-dasharray", arc.dash + " " + arc.gap);
  arcCircle.setAttribute("mask", "url(#arcmask)");
  asvg.appendChild(arcCircle);
  arcWrap.appendChild(asvg);
  s2.appendChild(arcWrap);

  // ---------- S03 ----------
  const s3 = document.getElementById("scene3");
  const s3lines = C.s03.lines.map((sp) => makeLine(s3, sp));
  const barsCfg = C.s03.bars;
  const barsTotal = barsCfg.w * 2 + barsCfg.gap;
  const barsSvg = document.createElementNS(NS, "svg");
  barsSvg.setAttribute("width", W); barsSvg.setAttribute("height", H);
  barsSvg.style.cssText = "position:absolute;inset:0";
  const barRects = barsCfg.items.map((b, i) => {
    const r = document.createElementNS(NS, "rect");
    const x = (W - barsTotal) / 2 + i * (barsCfg.w + barsCfg.gap);
    r.setAttribute("x", x); r.setAttribute("width", barsCfg.w);
    r.setAttribute("y", barsCfg.baselineY); r.setAttribute("height", 0);
    r.setAttribute("fill", col(b.color));
    r.setAttribute("rx", 8);
    barsSvg.appendChild(r);
    return r;
  });
  s3.appendChild(barsSvg);

  // ---------- S04 ----------
  const s4 = document.getElementById("scene4");
  const s4lines = C.s04.lines.map((sp) => makeLine(s4, sp));
  const bd = C.s04.badge;
  const badge = document.createElement("div");
  badge.style.cssText = "position:absolute;left:" + ((W - bd.d) / 2) + "px;top:560px;width:" + bd.d +
    "px;height:" + bd.d + "px;border-radius:50%;background:" + col(bd.color) +
    ";display:flex;align-items:center;justify-content:center;color:#fff;font-size:56px;font-weight:700;opacity:0";
  badge.textContent = bd.label;
  const badgeShadow = document.createElement("div");
  badgeShadow.style.cssText = "position:absolute;left:" + ((W - bd.d) / 2) + "px;top:560px;width:" + bd.d +
    "px;height:28px;border-radius:50%;background:rgba(44,41,51,0.25);filter:blur(" + S.physics.drop.shadowBlurPx + "px);opacity:0";
  s4.appendChild(badgeShadow); s4.appendChild(badge);

  // ---------- S05 ----------
  const s5 = document.getElementById("scene5");
  const s5lines = C.s05.lines.map((sp) => makeLine(s5, sp));
  const ringCfg = C.s05.ring;
  const ringHost = document.createElement("div");
  ringHost.style.cssText = "position:absolute;left:0;top:0;width:" + W + "px;height:" + H + "px;pointer-events:none";
  const rsvg = document.createElementNS(NS, "svg");
  rsvg.setAttribute("width", W); rsvg.setAttribute("height", H);
  rsvg.style.cssText = "position:absolute;inset:0";
  const rdefs = document.createElementNS(NS, "defs");
  const rmask = document.createElementNS(NS, "mask");
  rmask.setAttribute("id", "ringmask");
  const rMaskPath = document.createElementNS(NS, "circle");
  rMaskPath.setAttribute("fill", "none"); rMaskPath.setAttribute("stroke", "#fff");
  rMaskPath.setAttribute("stroke-width", 14);
  rmask.appendChild(rMaskPath); rdefs.appendChild(rmask); rsvg.appendChild(rdefs);
  const ringCircle = document.createElementNS(NS, "circle");
  ringCircle.setAttribute("fill", "none");
  ringCircle.setAttribute("stroke", col(ringCfg.color));
  ringCircle.setAttribute("stroke-width", ringCfg.strokeW);
  ringCircle.setAttribute("mask", "url(#ringmask)");
  rsvg.appendChild(ringCircle);
  ringHost.appendChild(rsvg);
  s5.appendChild(ringHost);

  // ---------- S06 ----------
  const s6 = document.getElementById("scene6");
  const s6lines = C.s06.lines.map((sp) => makeLine(s6, sp));
  const bl = C.s06.blob;
  const blobWrap = document.createElement("div");
  blobWrap.style.cssText = "position:absolute;left:" + (bl.cx - bl.r * 1.3) + "px;top:" + (bl.cy - bl.r * 1.3) +
    "px;width:" + (bl.r * 2.6) + "px;height:" + (bl.r * 2.6) + "px";
  const bsvg = document.createElementNS(NS, "svg");
  bsvg.setAttribute("width", bl.r * 2.6); bsvg.setAttribute("height", bl.r * 2.6);
  bsvg.style.overflow = "visible";
  const bpath = document.createElementNS(NS, "path");
  bpath.setAttribute("fill", col(bl.color));
  bsvg.appendChild(bpath);
  blobWrap.appendChild(bsvg);
  s6.appendChild(blobWrap);

  const NPTS = 24;
  const cxb = bl.r * 1.3, cyb = bl.r * 1.3;
  const ptsA = [], ptsB = [];
  for (let i = 0; i < NPTS; i++) {
    const a = (i / NPTS) * Math.PI * 2 - Math.PI / 2;
    const wob = 1 + 0.045 * Math.sin(a * 3);           // near-round, fill ~0.79
    const notch = 1 - 0.30 * Math.pow(Math.abs(Math.sin(a * 1.5)), 2);  // eroded, fill ~0.48
    ptsA.push(cxb + Math.cos(a) * bl.r * wob, cyb + Math.sin(a) * bl.r * wob);
    ptsB.push(cxb + Math.cos(a) * bl.r * notch, cyb + Math.sin(a) * bl.r * notch);
  }
  const polyD = (pts) => {
    let d = "";
    for (let i = 0; i < pts.length; i += 2) d += (i === 0 ? "M" : "L") + pts[i].toFixed(1) + " " + pts[i + 1].toFixed(1) + " ";
    return d + "Z";
  };
  bpath.setAttribute("d", polyD(ptsA));

  // ---------- S07 ----------
  const s7 = document.getElementById("scene7");
  const s7lines = C.s07.lines.map((sp) => makeLine(s7, sp));
  const bk = C.s07.block;
  const block = document.createElement("div");
  block.style.cssText = "position:absolute;left:" + bk.left + "px;top:" + bk.top + "px;width:" + bk.w +
    "px;height:" + bk.h + "px;background:" + col(bk.color) + ";border-radius:18px;opacity:0";
  s7.insertBefore(block, s7.firstChild);
  const strikeSvg = document.createElementNS(NS, "svg");
  strikeSvg.setAttribute("width", W); strikeSvg.setAttribute("height", H);
  strikeSvg.style.cssText = "position:absolute;inset:0";
  const strikePath = document.createElementNS(NS, "path");
  strikePath.setAttribute("d", "M " + (bk.left + 20) + " " + (bk.top + bk.h - 20) + " L " + (bk.left + bk.w - 20) + " " + (bk.top + 20));
  strikePath.setAttribute("stroke", col(C.s07.strike.color));
  strikePath.setAttribute("stroke-width", C.s07.strike.strokeW);
  strikePath.setAttribute("stroke-linecap", "round");
  strikePath.setAttribute("fill", "none");
  strikeSvg.appendChild(strikePath);
  s7.appendChild(strikeSvg);

  [2, 3, 4, 5, 6, 7].forEach((n) => {
    const el = document.getElementById("scene" + n);
    el.style.visibility = "hidden"; el.style.opacity = "0";
  });
  // z-order: an exiting scene must paint above the one entering beneath it
  [1, 2, 3, 4, 5, 6, 7].forEach((n) => {
    document.getElementById("scene" + n).style.zIndex = String(100 - n * 10);
  });

  // ---------- timeline ----------
  const tl = window.gsap.timeline({ paused: true });
  const ML = window.MotionLib;

  // S01
  ML.containerGrow(tl, card, C.s01.card.growAt);
  s1lines.forEach((ln, i) => sequenceLine(tl, ln, C.s01.lines[i]));
  ML.gravityDrop(tl, dot, dotShadow, C.s01.dot.at);
  tl.to(card, { scale: C.s01.exitZoom, duration: C.s01.exitZoomDur, ease: S.easings.zoomTransition }, C.s01.exitZoomAt);
  tl.to([card, dotWrap], { y: -S.transitions.whipExitDistancePx, duration: C.s01.exitSlideDur, ease: S.easings.whipIn }, C.s01.exitSlideAt);
  tl.set(s1, { autoAlpha: 0, immediateRender: false }, C.s01.exitSlideAt + C.s01.exitSlideDur);

  // S02
  tl.set(s2, { autoAlpha: 1, immediateRender: false }, 2.62);
  s2lines.forEach((ln, i) => sequenceLine(tl, ln, C.s02.lines[i]));
  ML.dashedStrokeDraw(tl, aMaskPath, arc.at, arc.dur);
  ML.whipExit(tl, s2, C.s02.exitAt);
  tl.set(s2, { autoAlpha: 0, immediateRender: false }, C.s02.exitAt + 0.2);

  // S03
  tl.set(s3, { autoAlpha: 1, immediateRender: false }, 5.06);
  s3lines.forEach((ln, i) => sequenceLine(tl, ln, C.s03.lines[i]));
  barsCfg.items.forEach((b, i) => {
    const r = barRects[i];
    tl.fromTo(r, { attr: { y: barsCfg.baselineY, height: 0 } },
      { attr: { y: barsCfg.baselineY - b.h, height: b.h }, duration: b.dur, ease: S.easings.graphicOut }, b.at);
  });
  ML.whipExit(tl, s3, C.s03.exitAt);
  tl.set(s3, { autoAlpha: 0, immediateRender: false }, C.s03.exitAt + 0.2);

  // S04
  tl.set(s4, { autoAlpha: 1, immediateRender: false }, 8.90);
  s4lines.forEach((ln, i) => sequenceLine(tl, ln, C.s04.lines[i]));
  ML.gravityDrop(tl, badge, badgeShadow, bd.at);
  ML.whipExit(tl, s4, C.s04.exitAt);
  tl.set(s4, { autoAlpha: 0, immediateRender: false }, C.s04.exitAt + 0.2);

  // S05 + ring around the word تمام
  tl.set(s5, { autoAlpha: 1, immediateRender: false }, 10.45);
  s5lines.forEach((ln, i) => sequenceLine(tl, ln, C.s05.lines[i]));
  {
    const target = s5lines[1].words[1];      // "تمام"
    const box = target.getBoundingClientRect();
    const st = document.getElementById("stage").getBoundingClientRect();
    const cx = box.left - st.left + box.width / 2;
    const cy = box.top - st.top + box.height / 2;
    const rr = Math.max(box.width, box.height) / 2 * ringCfg.radiusFactor + 34;
    [ringCircle, rMaskPath].forEach((c) => {
      c.setAttribute("cx", cx); c.setAttribute("cy", cy); c.setAttribute("r", rr);
    });
    ML.dashedStrokeDraw(tl, rMaskPath, ringCfg.at, ringCfg.dur);
  }

  // hard switch to phase 2
  tl.set(paperBase, { backgroundColor: S.paper.phase2Hex }, C.s05.hardSwitchAt);
  tl.set(paperGrid, {
    backgroundImage:
      "linear-gradient(to right, rgba(0,0,0," + S.paper.gridLineAlphaOnGrey + ") " + S.paper.gridLineWidthPx + "px, transparent " + S.paper.gridLineWidthPx + "px)," +
      "linear-gradient(to bottom, rgba(0,0,0," + S.paper.gridLineAlphaOnGrey + ") " + S.paper.gridLineWidthPx + "px, transparent " + S.paper.gridLineWidthPx + "px)"
  }, C.s05.hardSwitchAt);
  tl.set([s1, s2, s3, s4, s5], { autoAlpha: 0, immediateRender: false }, C.s05.hardSwitchAt);

  // S06
  tl.set(s6, { autoAlpha: 1, immediateRender: false }, C.s05.hardSwitchAt);
  s6lines.forEach((ln, i) => sequenceLine(tl, ln, C.s06.lines[i]));
  ML.squashSettle(tl, blobWrap, bl.squashAt);
  ML.morphPath(tl, bpath, ptsA, ptsB, bl.morphAt, bl.morphDur, false);
  ML.whipExit(tl, s6, C.s06.exitAt);
  tl.set(s6, { autoAlpha: 0, immediateRender: false }, C.s06.exitAt + 0.2);

  // S07
  tl.set(s7, { autoAlpha: 1, immediateRender: false }, 15.30);
  s7lines.forEach((ln, i) => sequenceLine(tl, ln, C.s07.lines[i]));
  ML.squashSettle(tl, block, bk.squashAt);
  ML.strokeDraw(tl, strikePath, C.s07.strike.at, C.s07.strike.dur);

  // expose the master timeline + primitives so scenes2.js can append S08..S30
  window.__tl = tl;
  window.__H = { makeLine: makeLine, sequenceLine: sequenceLine, col: col, B: B, S: S, C: C, W: W, H: H, NS: NS, ML: ML };
  window.__finish = function (duration) {
    window.__seek = function (t) { tl.time(t, false); };
    window.__duration = duration;
    window.__ready = true;
    tl.time(0, false);
  };
})();
