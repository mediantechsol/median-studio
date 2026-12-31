/**
 * scenes2.js — S08..S30, transcribed from the director sheet §5.
 * Same contract as scenes.js: motion only from MotionLib + STYLE, layout/copy from the sheet.
 * Lottie icons are rendered as local SVG line equivalents (declared deviation, skill §9).
 */
(function () {
  "use strict";
  const H = window.__H, tl = window.__tl, ML = H.ML, S = H.S, B = H.B, NS = H.NS;
  const W = H.W, Hh = H.H, col = H.col;
  const stage = document.getElementById("stage");
  const F = { black: 900, semibold: 600, medium: 500 };
  const GAP = 0.16, OPEN = 0.24, BLUR = 28;

  function mk(n) {
    const d = document.createElement("div");
    d.className = "scene"; d.id = "scene" + n;
    d.style.visibility = "hidden"; d.style.opacity = "0";
    d.style.zIndex = String(70 - n);
    stage.insertBefore(d, document.getElementById("vignette"));
    return d;
  }
  function line(parent, spec) {
    const l = H.makeLine(parent, spec);
    H.sequenceLine(tl, l, spec);
    return l;
  }
  function seq(spec) { spec.times = spec.times; return spec; }

  // ---------- tiny SVG line-icon set (local equivalents of the sheet's Lottie icons) ----------
  const ICONS = {
    zap: "M13 2 L5 13 h5 l-1 9 8-12 h-5 z",
    search: "M11 4 a7 7 0 1 0 0 14 a7 7 0 1 0 0-14 M16 16 l5 5",
    x: "M7 7 l10 10 M17 7 l-10 10",
    cloud: "M7 18 a4 4 0 0 1 0-8 a5 5 0 0 1 9.6-1.5 A4.2 4.2 0 0 1 18 18 z M12 15 v-5 M9.5 12 l2.5-2.5 2.5 2.5",
    alert: "M12 3 L22 20 H2 z M12 9 v5 M12 17 v.5",
    mic: "M12 3 a3 3 0 0 1 3 3 v5 a3 3 0 0 1-6 0 V6 a3 3 0 0 1 3-3 M6 11 a6 6 0 0 0 12 0 M12 17 v4",
    clip: "M9 4 h6 v3 H9 z M7 6 h2 M17 6 h2 a1 1 0 0 1 1 1 v13 a1 1 0 0 1-1 1 H6 a1 1 0 0 1-1-1 V7 a1 1 0 0 1 1-1 h2",
    camera: "M3 8 h4 l2-2 h6 l2 2 h4 v11 H3 z M12 11 a3.5 3.5 0 1 0 0 7 a3.5 3.5 0 1 0 0-7",
    check: "M4 13 l5 5 L20 6",
    phone: "M8 2 h8 a2 2 0 0 1 2 2 v16 a2 2 0 0 1-2 2 H8 a2 2 0 0 1-2-2 V4 a2 2 0 0 1 2-2 M10 19 h4",
    lock: "M6 11 h12 v9 H6 z M9 11 V7 a3 3 0 0 1 6 0 v4",
    shield: "M12 3 l8 3 v6 c0 5-4 8-8 9 -4-1-8-4-8-9 V6 z",
    wifi: "M3 9 a13 13 0 0 1 18 0 M6.5 12.5 a8 8 0 0 1 11 0 M10 16 a3.5 3.5 0 0 1 4 0 M12 20 v.5 M3 3 l18 18"
  };
  function icon(parent, name, size, color, w) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", size); svg.setAttribute("height", size);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.style.cssText = "position:absolute;overflow:visible";
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", ICONS[name]);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", col(color));
    p.setAttribute("stroke-width", w || 1.6);
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    svg.appendChild(p);
    parent.appendChild(svg);
    return p;
  }
  function box(parent, css) {
    const d = document.createElement("div");
    d.style.cssText = css; parent.appendChild(d); return d;
  }
  function svgLayer(parent) {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("width", W); s.setAttribute("height", Hh);
    s.style.cssText = "position:absolute;inset:0;overflow:visible";
    parent.appendChild(s); return s;
  }
  const L = (top, size, weight, color, words, times) =>
    ({ id: "l" + Math.random().toString(36).slice(2, 8), top: top, size: size, weight: weight, color: color, words: words, times: times });

  // ================= S08 : four receipts =================
  const s08 = mk(8);
tl.set(document.getElementById("scene7"), { autoAlpha: 0, immediateRender: false }, 17.45);
  tl.set(s08, { autoAlpha: 1, immediateRender: false }, 17.45);
  const receipts = [
    { t: 17.45, label: "كهرباء", icon: "zap", w: 520, y: 380 },
    { t: 18.24, label: "بقالة", icon: "clip", w: 620, y: 570 },
    { t: 19.06, label: "تحويلة محفظة", icon: "phone", w: 720, y: 760 },
    { t: 20.34, label: "كاش جيبك", icon: "check", w: 600, y: 950 }
  ];
  receipts.forEach((r) => {
    const strip = box(s08, "position:absolute;left:" + ((W - r.w) / 2) + "px;top:" + r.y +
      "px;width:" + r.w + "px;height:120px;background:#fff;border:3px solid " + B.purple +
      ";border-radius:16px;overflow:hidden");
    const lab = box(strip, "position:absolute;right:34px;top:0;height:120px;display:flex;align-items:center;" +
      "font-size:58px;font-weight:600;color:" + B.ink);
    lab.textContent = r.label;
    const ic = box(strip, "position:absolute;left:34px;top:36px;width:48px;height:48px");
    icon(ic, r.icon, 48, "purple", 1.7);
    tl.fromTo(strip, { width: 8, opacity: 0 }, { width: r.w, opacity: 1, duration: 0.34, ease: S.easings.graphicOut }, r.t);
  });
  ML.whipExit(tl, s08, 21.37);
  tl.set(s08, { autoAlpha: 0, immediateRender: false }, 21.55);

  // ================= S09 : the receipts fly =================
  const s09 = mk(9);
  tl.set(s09, { autoAlpha: 1, immediateRender: false }, 21.55);
  line(s09, L(320, 126, F.black, "charcoal", ["وكل", "وحدة", "تطير"], [21.40, 22.04, 22.46]));
  line(s09, L(500, 74, F.semibold, "inkSoft", ["بدون", "ما", "تلاحظ"], [22.82, 23.14, 23.30]));
  const dots = [0, 1, 2, 3].map((i) => {
    const d = box(s09, "position:absolute;left:" + (250 + i * 150) + "px;top:900px;width:44px;height:44px;border-radius:50%;background:" + B.charcoal + ";opacity:0");
    tl.fromTo(d, { opacity: 0, scale: 0 }, { opacity: 1, scale: 1, duration: 0.2, ease: S.easings.graphicOut }, 21.60 + i * 0.05);
    tl.to(d, { x: (i % 2 ? 1 : -1) * 1400, duration: 0.42, ease: S.easings.whipIn }, 22.46 + i * 0.05);
    return d;
  });
  tl.set(s09, { autoAlpha: 0, immediateRender: false }, 24.05);

  // ================= S10 : the pause =================
  const s10 = mk(10);
  tl.set(s10, { autoAlpha: 1, immediateRender: false }, 24.05);
  line(s10, L(330, 74, F.semibold, "inkSoft", ["وفجأة", "تتذكر:"], [23.96, 24.66]));
  line(s10, L(470, 126, F.black, "purple", ["لحظة!"], [25.12]));
  const pulse = box(s10, "position:absolute;left:490px;top:800px;width:100px;height:100px;border-radius:50%;background:" + B.purple);
  ML.elasticPop(tl, pulse, 24.10);
  const pulseArc = svgLayer(s10);
  const pc = document.createElementNS(NS, "circle");
  pc.setAttribute("cx", 540); pc.setAttribute("cy", 850); pc.setAttribute("r", 210);
  pc.setAttribute("fill", "none"); pc.setAttribute("stroke", B.purple); pc.setAttribute("stroke-width", 4);
  pulseArc.appendChild(pc);
  ML.strokeDraw(tl, pc, 25.12, 0.42);
  ML.whipExit(tl, s10, 26.17);
  tl.set(s10, { autoAlpha: 0, immediateRender: false }, 26.35);

  // ================= S11 : two arrows, two weeks =================
  const s11 = mk(11);
  tl.set(s11, { autoAlpha: 1, immediateRender: false }, 26.35);
  line(s11, L(300, 126, F.black, "ink", ["شخص", "أخذ", "مبلغ"], [26.64, 26.98, 27.50]));
  line(s11, L(470, 74, F.semibold, "inkSoft", ["قبل", "أسبوعين"], [27.84, 28.06]));
  line(s11, L(640, 126, F.black, "charcoal", ["وإلا", "عليّ", "باقي؟"], [28.64, 29.28, 29.88]));
  const ar = svgLayer(s11);
  const a1 = document.createElementNS(NS, "path");
  a1.setAttribute("d", "M 220 1330 H 860 M 800 1280 L 860 1330 L 800 1380");
  a1.setAttribute("fill", "none"); a1.setAttribute("stroke", B.charcoal); a1.setAttribute("stroke-width", 5);
  const a2 = document.createElementNS(NS, "path");
  a2.setAttribute("d", "M 860 1470 H 220 M 280 1420 L 220 1470 L 280 1520");
  a2.setAttribute("fill", "none"); a2.setAttribute("stroke", B.inkSoft); a2.setAttribute("stroke-width", 5);
  ar.appendChild(a1); ar.appendChild(a2);
  ML.strokeDraw(tl, a1, 27.84, 0.36);
  ML.strokeDraw(tl, a2, 29.28, 0.36);
  ML.whipExit(tl, s11, 30.47);
  tl.set(s11, { autoAlpha: 0, immediateRender: false }, 30.65);

  // ================= S12 : scrolling messages, search to x =================
  const s12 = mk(12);
  tl.set(s12, { autoAlpha: 1, immediateRender: false }, 30.65);
  line(s12, L(300, 126, F.black, "ink", ["تقلّب", "في"], [30.42, 31.12]));
  line(s12, L(470, 74, F.semibold, "inkSoft", ["رسائل", "الواتساب"], [31.60, 31.96]));
  line(s12, L(640, 126, F.black, "charcoal", ["ولا", "تلاقي", "أثر"], [32.50, 32.94, 33.32]));
  const bubbles = [0, 1, 2].map((i) => {
    const b = box(s12, "position:absolute;left:" + (200 + i * 90) + "px;top:" + (1330 + i * 90) + "px;width:520px;height:70px;border-radius:35px;background:" + B.inkMuted + ";opacity:0");
    tl.fromTo(b, { opacity: 0, y: 120 }, { opacity: 1, y: 0, duration: 0.24, ease: S.easings.graphicOut }, 31.20 + i * 0.22);
    tl.to(b, { y: -420, duration: 0.5, ease: S.easings.whipIn }, 32.50 + i * 0.06);
    return b;
  });
  const si = box(s12, "position:absolute;left:490px;top:1120px;width:100px;height:100px;opacity:0");
  const sp = icon(si, "search", 100, "charcoal", 1.6);
  tl.fromTo(si, { opacity: 0 }, { opacity: 1, duration: 0.12 }, 32.50);
  const sx = box(s12, "position:absolute;left:490px;top:1120px;width:100px;height:100px;opacity:0");
  icon(sx, "x", 100, "charcoal", 1.6);
  tl.fromTo(sx, { opacity: 0 }, { opacity: 1, duration: 0.10 }, 33.32);
  tl.to(si, { opacity: 0, duration: 0.10 }, 33.32);
  tl.set(s12, { autoAlpha: 0, immediateRender: false }, 33.90);

  // ================= S13 : a thin phone outline =================
  const s13 = mk(13);
  tl.set(s13, { autoAlpha: 1, immediateRender: false }, 33.90);
  line(s13, L(300, 126, F.black, "ink", ["مرة", "فكرت"], [33.70, 34.32]));
  line(s13, L(470, 74, F.semibold, "inkSoft", ["تجرب", "تطبيق"], [34.82, 35.06]));
  const ph = svgLayer(s13);
  const phRect = document.createElementNS(NS, "rect");
  phRect.setAttribute("x", 400); phRect.setAttribute("y", 700);
  phRect.setAttribute("width", 280); phRect.setAttribute("height", 560); phRect.setAttribute("rx", 40);
  phRect.setAttribute("fill", "none"); phRect.setAttribute("stroke", B.charcoal); phRect.setAttribute("stroke-width", 5);
  ph.appendChild(phRect);
  ML.strokeDraw(tl, phRect, 34.20, 0.55);
  tl.set(s13, { autoAlpha: 0, immediateRender: false }, 35.75);

  // ================= S14 : the grid closes in =================
  const s14 = mk(14);
  tl.set(s14, { autoAlpha: 1, immediateRender: false }, 35.75);
  line(s14, L(280, 126, F.black, "ink", ["يحوّل", "حياتك"], [36.28, 36.74]));
  line(s14, L(450, 126, F.black, "ink", ["لجداول", "محاسب"], [37.26, 37.70]));
  line(s14, L(640, 126, F.black, "charcoal", ["تطفّش"], [38.26]));
  const gr = svgLayer(s14);
  for (let i = 0; i < 6; i++) {
    const ln = document.createElementNS(NS, "line");
    ln.setAttribute("x1", 180); ln.setAttribute("x2", 900);
    ln.setAttribute("y1", 880 + i * 70); ln.setAttribute("y2", 880 + i * 70);
    ln.setAttribute("stroke", B.inkSoft); ln.setAttribute("stroke-width", 2);
    gr.appendChild(ln);
    tl.fromTo(ln, { opacity: 0 }, { opacity: 0.9, duration: 0.18 }, 36.10 + i * 0.12);
  }
  for (let i = 0; i < 5; i++) {
    const ln = document.createElementNS(NS, "line");
    ln.setAttribute("x1", 180 + i * 180); ln.setAttribute("x2", 180 + i * 180);
    ln.setAttribute("y1", 880); ln.setAttribute("y2", 1230);
    ln.setAttribute("stroke", B.inkSoft); ln.setAttribute("stroke-width", 2);
    gr.appendChild(ln);
    tl.fromTo(ln, { opacity: 0 }, { opacity: 0.9, duration: 0.18 }, 37.10 + i * 0.1);
  }
  ML.whipExit(tl, s14, 38.87);
  tl.set(s14, { autoAlpha: 0, immediateRender: false }, 39.05);

  // ================= S15 : it all goes up =================
  const s15 = mk(15);
  tl.set(s15, { autoAlpha: 1, immediateRender: false }, 39.05);
  line(s15, L(280, 126, F.black, "ink", ["ترفع", "كل", "تفاصيل"], [39.66, 40.10, 40.78]));
  line(s15, L(450, 126, F.black, "ink", ["فلوسك", "على", "خادم"], [41.42, 41.70, 41.92]));
  line(s15, L(640, 74, F.semibold, "inkSoft", ["ما", "تعرف", "مين", "يشوفه"], [42.10, 42.40, 42.68, 42.90]));
  const cl = box(s15, "position:absolute;left:440px;top:900px;width:200px;height:200px;opacity:0");
  icon(cl, "cloud", 200, "charcoal", 1.4);
  tl.fromTo(cl, { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.34, ease: S.easings.graphicOut }, 41.42);
  const al = box(s15, "position:absolute;left:500px;top:1180px;width:80px;height:80px;opacity:0");
  icon(al, "alert", 80, "charcoal", 1.6);
  tl.fromTo(al, { opacity: 0 }, { opacity: 1, duration: 0.14 }, 42.10);
  tl.set(s15, { autoAlpha: 0, immediateRender: false }, 43.20);

  // ================= S16 : closed =================
  const s16 = mk(16);
  tl.set(s16, { autoAlpha: 1, immediateRender: false }, 43.20);
  line(s16, L(360, 126, F.black, "ink", ["وقفلت"], [43.10]));
  line(s16, L(530, 126, F.black, "ink", ["على", "طول"], [43.88, 44.04]));
  const pl = box(s16, "position:absolute;left:0;top:0;width:540px;height:1920px;background:" + B.charcoal);
  const pr = box(s16, "position:absolute;left:540px;top:0;width:540px;height:1920px;background:" + B.charcoal);
  // the words land first, then the shutters slam: 43.20-44.10 reads, 44.10-44.42 closes
  tl.fromTo(pl, { x: -560 }, { x: 0, duration: 0.32, ease: S.easings.graphicOut }, 44.10);
  tl.fromTo(pr, { x: 560 }, { x: 0, duration: 0.32, ease: S.easings.graphicOut }, 44.10);
  tl.set(s16, { autoAlpha: 0, immediateRender: false }, 44.55);

  // ================= S17 : Malio is born =================
  const s17 = mk(17);
  tl.set(s17, { autoAlpha: 1, immediateRender: false }, 44.55);
  line(s17, L(300, 74, F.semibold, "inkSoft", ["هنا", "بالضبط"], [44.42, 44.90]));
  line(s17, L(430, 126, F.black, "purple", ["انولد", "ماليو"], [45.52, 46.08]));
  const logo17 = box(s17, "position:absolute;left:390px;top:780px;width:300px;height:300px;opacity:0;" +
    "background-image:url("../../assets/brand/mark-purple.png');background-size:contain;background-repeat:no-repeat");
  ML.elasticPop(tl, logo17, 45.52);
  ML.projectileImpact(tl, logo17, null, logo17, 46.08);
  ML.whipExit(tl, s17, 46.82);
  tl.set(s17, { autoAlpha: 0, immediateRender: false }, 47.00);

  // ================= S18 : the mascot arrives =================
  const s18 = mk(18);
  tl.set(s18, { autoAlpha: 1, immediateRender: false }, 47.00);
  line(s18, L(300, 126, F.black, "ink", ["مو", "عشان", "يعقّدك"], [46.84, 47.34, 47.62]));
  line(s18, L(470, 74, F.semibold, "inkSoft", ["بقيود", "وحسابات"], [48.10, 48.56]));
  const cons = [0, 1, 2].map((i) => box(s18, "position:absolute;left:120px;top:" + (820 + i * 130) + "px;width:840px;height:4px;background:" + B.inkMuted));
  const m18 = box(s18, "position:absolute;left:330px;top:900px;width:420px;height:420px;opacity:0;" +
    "background-image:url("../../assets/brand/mascot34.png');background-size:contain;background-repeat:no-repeat");
  ML.squashSettle(tl, m18, 47.34);
  cons.forEach((c, i) => tl.to(c, { x: -1200, duration: 0.34, ease: S.easings.whipIn }, 48.10 + i * 0.04));
  tl.set(s18, { autoAlpha: 0, immediateRender: false }, 49.40);

  // ================= S19 : three questions =================
  const s19 = mk(19);
  tl.set(s19, { autoAlpha: 1, immediateRender: false }, 49.40);
  line(s19, L(300, 126, F.black, "ink", ["بس", "عشان", "يرتبلك"], [49.26, 49.94, 50.50]));
  line(s19, L(470, 74, F.semibold, "inkSoft", ["الثلاث", "أسئلة"], [50.92, 51.74]));
  line(s19, L(600, 74, F.semibold, "inkSoft", ["اللي", "في", "بالك"], [52.30, 52.45, 52.60]));
  const m19 = box(s19, "position:absolute;left:90px;top:820px;width:380px;height:380px;opacity:0;" +
    "background-image:url("../../assets/brand/mascot-point.png');background-size:contain;background-repeat:no-repeat");
  ML.squashSettle(tl, m19, 49.40);
  const cnt = box(s19, "position:absolute;left:660px;top:900px;font-size:143px;font-weight:900;color:" + B.ink + ";font-variant-numeric:tabular-nums;opacity:0");
  cnt.textContent = "01";
  ML.counterRun(tl, cnt, 3, 50.50, (n) => String(Math.round(n)).padStart(2, "0"));
  [0, 1, 2].forEach((i) => {
    const d = box(s19, "position:absolute;left:" + (700 + i * 70) + "px;top:1120px;width:34px;height:34px;border-radius:50%;border:4px solid " + B.inkSoft + ";opacity:0");
    tl.fromTo(d, { opacity: 0 }, { opacity: 1, duration: 0.14 }, 50.50 + i * 0.2);
  });
  ML.whipExit(tl, s19, 52.72);
  tl.set(s19, { autoAlpha: 0, immediateRender: false }, 52.90);

  // ================= S20 / S21 : the three framed questions =================
  function framedBlock(parent, top, label, at) {
    const bw = 820, bh = 190;
    const f = box(parent, "position:absolute;left:" + ((W - bw) / 2) + "px;top:" + top + "px;width:" + bw + "px;height:" + bh + "px");
    const sv = document.createElementNS(NS, "svg");
    sv.setAttribute("width", bw); sv.setAttribute("height", bh);
    sv.style.cssText = "position:absolute;inset:0;overflow:visible";
    const rect = document.createElementNS(NS, "rect");
    rect.setAttribute("x", 2); rect.setAttribute("y", 2); rect.setAttribute("width", bw - 4); rect.setAttribute("height", bh - 4);
    rect.setAttribute("fill", "none"); rect.setAttribute("stroke", B.purple);
    rect.setAttribute("stroke-width", 3); rect.setAttribute("stroke-dasharray", "10 8");
    sv.appendChild(rect);
    const lab = document.createElement("div");
    lab.style.cssText = "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:64px;font-weight:600;color:" + B.ink;
    lab.textContent = label;
    f.appendChild(sv); f.appendChild(lab);
    tl.fromTo(f, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.20, ease: S.easings.graphicOut }, at);
    return f;
  }
  const s20 = mk(20);
  tl.set(s20, { autoAlpha: 1, immediateRender: false }, 52.90);
  framedBlock(s20, 520, "١) كم معك الآن؟", 52.90);
  framedBlock(s20, 800, "٢) وين راح الباقي؟", 53.98);
  tl.set(s20, { autoAlpha: 0, immediateRender: false }, 55.35);
  const s21 = mk(21);
  tl.set(s21, { autoAlpha: 1, immediateRender: false }, 55.35);
  framedBlock(s21, 520, "٣) من له عندك؟", 55.14);
  framedBlock(s21, 800, "ومن لك عنده؟", 56.44);
  const ar21 = svgLayer(s21);
  const q1 = document.createElementNS(NS, "path");
  q1.setAttribute("d", "M 700 1180 H 880 M 830 1140 L 880 1180 L 830 1220");
  q1.setAttribute("fill", "none"); q1.setAttribute("stroke", B.purple); q1.setAttribute("stroke-width", 4);
  const q2 = document.createElementNS(NS, "path");
  q2.setAttribute("d", "M 380 1240 H 200 M 250 1200 L 200 1240 L 250 1280");
  q2.setAttribute("fill", "none"); q2.setAttribute("stroke", B.inkSoft); q2.setAttribute("stroke-width", 4);
  ar21.appendChild(q1); ar21.appendChild(q2);
  ML.strokeDraw(tl, q1, 55.92, 0.3);
  ML.strokeDraw(tl, q2, 57.12, 0.3);
  ML.whipExit(tl, s21, 57.47);
  tl.set(s21, { autoAlpha: 0, immediateRender: false }, 57.65);

  // ================= S22 : three accounts side by side =================
  const s22 = mk(22);
  tl.set(s22, { autoAlpha: 1, immediateRender: false }, 57.65);
  line(s22, L(300, 126, F.black, "ink", ["كل", "حساب", "وعملته"], [57.58, 57.94, 58.40]));
  line(s22, L(470, 126, F.black, "purple", ["جنب", "بعض"], [58.82, 59.12]));
  const cur = [
    { code: "YER", label: "يمني", at: 59.46, strong: false },
    { code: "SAR", label: "سعودي", at: 60.14, strong: true },
    { code: "USD", label: "دولار", at: 60.72, strong: false }
  ];
  cur.forEach((c, i) => {
    const x = 190 + i * 250;
    const card = box(s22, "position:absolute;left:" + x + "px;top:780px;width:220px;height:330px;border-radius:26px;background:#fff;" +
      "border:3px solid " + (c.strong ? B.purple : B.inkMuted) + ";opacity:0;overflow:hidden");
    const head = box(card, "position:absolute;left:0;top:0;width:100%;height:86px;background:" + (c.strong ? B.purple : B.inkMuted) +
      ";display:flex;align-items:center;justify-content:center;color:#fff;font-size:40px;font-weight:700");
    head.textContent = c.code;
    const lab = box(card, "position:absolute;left:0;top:110px;width:100%;text-align:center;font-size:44px;font-weight:600;color:" + B.ink);
    lab.textContent = c.label;
    tl.fromTo(card, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.26, ease: S.easings.graphicOut }, c.at);
  });
  ML.whipExit(tl, s22, 61.22);
  tl.set(s22, { autoAlpha: 0, immediateRender: false }, 61.40);

  // ================= S23 : don't type it =================
  const s23 = mk(23);
  tl.set(s23, { autoAlpha: 1, immediateRender: false }, 61.40);
  line(s23, L(300, 126, F.black, "ink", ["وإذا", "مستعجل"], [61.34, 61.76]));
  line(s23, L(470, 126, F.black, "charcoal", ["لا", "تكتب", "كل", "تفصيلة"], [62.32, 62.66, 62.96, 63.14]));
  const inp = box(s23, "position:absolute;left:200px;top:820px;width:680px;height:110px;border-radius:18px;border:3px solid " + B.inkMuted + ";opacity:0");
  tl.fromTo(inp, { opacity: 0 }, { opacity: 1, duration: 0.2 }, 61.40);
  const strike = svgLayer(s23);
  const sp2 = document.createElementNS(NS, "path");
  sp2.setAttribute("d", "M 210 920 L 870 830");
  sp2.setAttribute("fill", "none"); sp2.setAttribute("stroke", B.purple); sp2.setAttribute("stroke-width", 7);
  strike.appendChild(sp2);
  ML.strokeDraw(tl, sp2, 62.55, 0.24);
  tl.set(s23, { autoAlpha: 0, immediateRender: false }, 63.75);

  // ================= S24 : three fast inputs =================
  const s24 = mk(24);
  tl.set(s24, { autoAlpha: 1, immediateRender: false }, 63.75);
  line(s24, L(300, 126, F.black, "ink", ["قولها", "بصوتك"], [63.72, 64.26]));
  line(s24, L(470, 126, F.black, "ink", ["الصق", "الرسالة"], [65.14, 65.46]));
  line(s24, L(640, 126, F.black, "ink", ["صوّر", "الإيصال"], [66.34, 66.60]));
  [["mic", 63.75], ["clip", 65.14], ["camera", 66.34]].forEach(([nm, at], i) => {
    const c = box(s24, "position:absolute;left:" + (140 + i * 280) + "px;top:1000px;width:180px;height:180px;border-radius:50%;border:5px solid " + B.mascot + ";opacity:0");
    const ic = box(c, "position:absolute;left:40px;top:40px;width:100px;height:100px");
    icon(ic, nm, 100, "mascot", 1.6);
    tl.fromTo(c, { opacity: 0, scale: 0.86 }, { opacity: 1, scale: 1, duration: 0.22, ease: S.easings.reboundOut }, at);
  });
  ML.whipExit(tl, s24, 67.07);
  tl.set(s24, { autoAlpha: 0, immediateRender: false }, 67.25);

  // ================= S25 : review and save =================
  const s25 = mk(25);
  tl.set(s25, { autoAlpha: 1, immediateRender: false }, 67.25);
  line(s25, L(300, 126, F.black, "ink", ["تراجعها", "بنظرة"], [67.14, 68.04]));
  line(s25, L(470, 126, F.black, "ink", ["وتحفظ"], [69.00]));
  const rc = box(s25, "position:absolute;left:200px;top:800px;width:680px;height:300px;border-radius:26px;background:#fff;border:3px solid " + B.mascot + ";opacity:0");
  tl.fromTo(rc, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.24, ease: S.easings.graphicOut }, 67.40);
  const ck = box(rc, "position:absolute;left:250px;top:70px;width:160px;height:160px;opacity:0");
  icon(ck, "check", 160, "mascot", 2.2);
  tl.fromTo(ck, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.24, ease: S.easings.reboundOut }, 69.00);
  const m25 = box(s25, "position:absolute;left:620px;top:1150px;width:360px;height:360px;opacity:0;" +
    "background-image:url("../../assets/brand/mascot-thumbsup.png');background-size:contain;background-repeat:no-repeat");
  ML.squashSettle(tl, m25, 69.00);
  tl.set(s25, { autoAlpha: 0, immediateRender: false }, 69.70);

  // ================= S26 : it stays on the phone =================
  const s26 = mk(26);
  tl.set(s26, { autoAlpha: 1, immediateRender: false }, 69.70);
  line(s26, L(280, 126, F.black, "ink", ["والأهم", "من", "كله"], [69.62, 70.10, 70.58]));
  line(s26, L(450, 126, F.black, "ink", ["بياناتك", "ما", "تطلع"], [71.12, 71.84, 72.04]));
  line(s26, L(620, 126, F.black, "purple", ["من", "جوالك", "أبداً"], [72.54, 72.90, 73.12]));
  const sm = box(s26, "position:absolute;left:490px;top:840px;width:100px;height:100px;opacity:0");
  icon(sm, "phone", 100, "purple", 1.5);
  tl.fromTo(sm, { opacity: 0 }, { opacity: 1, duration: 0.18 }, 71.12);
  const r26 = svgLayer(s26);
  const rmask = document.createElementNS(NS, "mask"); rmask.setAttribute("id", "m26");
  const mp = document.createElementNS(NS, "circle");
  mp.setAttribute("cx", 540); mp.setAttribute("cy", 890); mp.setAttribute("r", 170);
  mp.setAttribute("fill", "none"); mp.setAttribute("stroke", "#fff"); mp.setAttribute("stroke-width", 12);
  rmask.appendChild(mp);
  const defs = document.createElementNS(NS, "defs"); defs.appendChild(rmask); r26.appendChild(defs);
  const ring = document.createElementNS(NS, "circle");
  ring.setAttribute("cx", 540); ring.setAttribute("cy", 890); ring.setAttribute("r", 170);
  ring.setAttribute("fill", "none"); ring.setAttribute("stroke", B.purple); ring.setAttribute("stroke-width", 4);
  ring.setAttribute("stroke-dasharray", "12 10"); ring.setAttribute("mask", "url(#m26)");
  r26.appendChild(ring);
  ML.dashedStrokeDraw(tl, mp, 71.12, 0.42);
  const lk = box(s26, "position:absolute;left:505px;top:735px;width:70px;height:70px;opacity:0");
  icon(lk, "lock", 70, "purple", 1.8);
  ML.gravityDrop(tl, lk, null, 73.05);
  tl.set(s26, { autoAlpha: 0, immediateRender: false }, 73.68);

  // ================= S27 : no server =================
  const s27 = mk(27);
  tl.set(s27, { autoAlpha: 1, immediateRender: false }, 73.68);
  line(s27, L(300, 126, F.black, "ink", ["لا", "خادم", "يتابعك"], [73.50, 74.02, 74.42]));
  line(s27, L(470, 126, F.black, "ink", ["ويشتغل", "بدون", "إنترنت"], [74.96, 75.60, 76.14]));
  const cl27 = box(s27, "position:absolute;left:430px;top:800px;width:220px;height:220px;opacity:0");
  icon(cl27, "cloud", 220, "inkSoft", 1.3);
  tl.fromTo(cl27, { opacity: 0 }, { opacity: 1, duration: 0.2 }, 73.68);
  const st27 = svgLayer(s27);
  const sline = document.createElementNS(NS, "path");
  sline.setAttribute("d", "M 420 1010 L 660 810");
  sline.setAttribute("fill", "none"); sline.setAttribute("stroke", B.purple); sline.setAttribute("stroke-width", 7);
  st27.appendChild(sline);
  ML.strokeDraw(tl, sline, 74.42, 0.24);
  const sh = box(s27, "position:absolute;left:470px;top:830px;width:140px;height:140px;opacity:0");
  icon(sh, "shield", 140, "purple", 1.6);
  tl.fromTo(sh, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.24, ease: S.easings.reboundOut }, 74.42);
  const wf = box(s27, "position:absolute;left:500px;top:1180px;width:80px;height:80px;opacity:0");
  icon(wf, "wifi", 80, "purple", 1.6);
  tl.fromTo(wf, { opacity: 0 }, { opacity: 1, duration: 0.14 }, 76.14);
  ML.whipExit(tl, s27, 77.07);
  tl.set(s27, { autoAlpha: 0, immediateRender: false }, 77.25);

  // ================= S28 : the promise =================
  const s28 = mk(28);
  tl.set(s28, { autoAlpha: 1, immediateRender: false }, 77.25);
  line(s28, L(300, 74, F.semibold, "inkSoft", ["آخر", "الشهر", "الجاي"], [77.06, 77.64, 77.96]));
  line(s28, L(400, 126, F.black, "ink", ["ما", "رح", "تخمّن"], [78.40, 78.80, 79.00]));
  line(s28, L(570, 126, F.black, "purple", ["وين", "راحت", "فلوسك"], [79.76, 80.10, 80.40]));
  const arc28 = svgLayer(s28);
  const a28 = document.createElementNS(NS, "path");
  a28.setAttribute("d", "M 240 1300 A 300 300 0 1 1 840 1300");
  a28.setAttribute("fill", "none"); a28.setAttribute("stroke", B.purple); a28.setAttribute("stroke-width", 4);
  arc28.appendChild(a28);
  ML.strokeDraw(tl, a28, 77.60, 0.9);
  tl.set(s28, { autoAlpha: 0, immediateRender: false }, 80.45);

  // ================= S29 : the mascot waves =================
  const s29 = mk(29);
  tl.set(s29, { autoAlpha: 1, immediateRender: false }, 80.45);
  line(s29, L(300, 126, F.black, "ink", ["رح", "تشوفها"], [80.40, 80.84]));
  line(s29, L(470, 126, F.black, "mascot", ["قدامك", "بهدوء"], [81.30, 81.96]));
  const m29 = box(s29, "position:absolute;left:330px;top:820px;width:420px;height:420px;opacity:0;" +
    "background-image:url("../../assets/brand/mascot-wave.png');background-size:contain;background-repeat:no-repeat");
  ML.squashSettle(tl, m29, 80.45);
  tl.to(m29, { y: -70, duration: 1.4, ease: S.easings.linear }, 81.30);
  tl.set(s29, { autoAlpha: 0, immediateRender: false }, 82.85);

  // ================= S30 : signature =================
  const s30 = mk(30);
  tl.set(s30, { autoAlpha: 1, immediateRender: false }, 82.85);
  const logo30 = box(s30, "position:absolute;left:390px;top:760px;width:300px;height:300px;opacity:0;" +
    "background-image:url("../../assets/brand/mark-purple.png');background-size:contain;background-repeat:no-repeat");
  ML.elasticPop(tl, logo30, 82.85);
  line(s30, L(1150, 126, F.black, "ink", ["ماليو"], [83.00]));

  window.__finish(84.16);
})();
