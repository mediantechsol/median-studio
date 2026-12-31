/**
 * scenes.js — BARIQ / gloss3d, S01..S30. Motion from STYLE constants only.
 */
(function () {
  "use strict";
  const S = window.STYLE, T = S.type, P = S.palette, E = S.easings;
  const W = S.meta.width, H = S.meta.height, NS = "http://www.w3.org/2000/svg";
  const stage = document.getElementById("stage");
  const bgEl = document.getElementById("bg"), glowEl = document.getElementById("glow");
  const tl = window.gsap.timeline({ paused: true });
  const gs = window.gsap;

  function scene(n) {
    const d = document.createElement("div");
    d.className = "scene"; d.id = "sc" + n;
    d.style.visibility = "hidden"; d.style.opacity = "0"; d.style.zIndex = String(200 - n);
    stage.insertBefore(d, document.getElementById("vignette"));
    return d;
  }
  function line(parent, top, size, weight, color, words, times) {
    const d = document.createElement("div");
    d.className = "line"; d.style.top = top + "px"; d.style.fontSize = size + "px";
    d.style.fontWeight = weight; d.style.color = color;
    d.style.gap = (size * 0.16).toFixed(1) + "px";
    const els = words.map((w) => {
      const s = document.createElement("span"); s.className = "w"; s.textContent = w;
      s.style.opacity = "0"; d.appendChild(s); return s;
    });
    parent.appendChild(d);
    els.forEach((el, i) => {
      tl.fromTo(el, { opacity: 0, y: T.entryRisePx }, { opacity: 1, y: 0, duration: 0.14, ease: E.textIn }, times[i]);
    });
    return d;
  }
  function box(parent, css) { const d = document.createElement("div"); d.style.cssText = css; parent.appendChild(d); return d; }
  function star(parent, size, x, y, grad, op) {
    const sv = document.createElementNS(NS, "svg");
    sv.setAttribute("width", size); sv.setAttribute("height", size);
    sv.setAttribute("viewBox", "0 0 100 100");
    sv.style.cssText = "position:absolute;left:" + x + "px;top:" + y + "px;overflow:visible";
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", "M50 2 C56 34 66 44 98 50 C66 56 56 66 50 98 C44 66 34 56 2 50 C34 44 44 34 50 2 Z");
    p.setAttribute("fill", "url(#" + (grad || "gs") + ")");
    if (op) p.setAttribute("opacity", op);
    sv.appendChild(p); parent.appendChild(sv); return sv;
  }
  function pill(parent, text, x, y, w, size) {
    const d = box(parent, "position:absolute;left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + S.physics.pill.heightPx +
      "px;border-radius:" + S.physics.pill.radiusPx + "px;background:url(#gp);background:linear-gradient(180deg,#5C44C8,#4028A8 55%,#2E1B7A);" +
      "display:flex;align-items:center;justify-content:center;color:#fff;font-size:" + size + "px;font-weight:700;" +
      "box-shadow:0 18px 40px rgba(64,40,168,.35), inset 0 2px 0 rgba(255,255,255,.45)");
    d.textContent = text; return d;
  }
  function shadow(parent, x, y, w, h) {
    return box(parent, "position:absolute;left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + h +
      "px;border-radius:50%;background:rgba(30,16,80,.18);filter:blur(" + S.physics.object.shadowBlurPx + "px)");
  }
  function setBg(t, mode) {
    if (mode === "dark") {
      tl.set(bgEl, { backgroundColor: P.dark }, t);
      tl.set(glowEl, { opacity: S.bg.glowOpacity }, t);
    } else if (mode === "lav") {
      tl.set(bgEl, { backgroundColor: P.lavender }, t);
      tl.set(glowEl, { opacity: 0 }, t);
    } else {
      tl.set(bgEl, { backgroundColor: P.paper }, t);
      tl.set(glowEl, { opacity: 0 }, t);
    }
  }
  const inOut = (el, at, dur, from) => {
    tl.fromTo(el, { opacity: 0, scale: from || 0.6 }, { opacity: 1, scale: 1, duration: dur || 0.4, ease: E.objectGrow }, at);
  };
  function brandRow(parent, top, size, src, word, color, at) {
    const d = document.createElement("div");
    d.style.cssText = "position:absolute;left:0;right:0;top:" + top + "px;display:flex;align-items:center;justify-content:center;gap:30px;opacity:0";
    const img = document.createElement("img");
    img.src = src; img.style.cssText = "width:" + size + "px;height:" + size + "px;display:block";
    const sp = document.createElement("span");
    sp.textContent = word;
    sp.style.cssText = "font-size:" + size + "px;font-weight:" + T.heroWeight + ";color:" + color + ";line-height:1";
    d.appendChild(img); d.appendChild(sp); parent.appendChild(d);
    tl.fromTo(d, { opacity: 0, y: 22, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.18, ease: E.textIn }, at);
    return d;
  }

  // ============ S01 0.00-3.70 dark : end of manual editing ============
  const s1 = scene(1); setBg(0.001, "dark"); tl.set(s1, { autoAlpha: 1 }, 0.001);
  line(s1, 540, T.heroPx, T.heroWeight, P.paper, ["وداعاً"], [0.00]);
  const sub1a = line(s1, 790, T.accentPx, T.heroWeight, "rgba(255,255,255,.92)", ["للمونتاج", "اليدوي"], [0.66, 1.22]);
  const sub1b = brandRow(s1, 760, 128, "assets/brand/claude-orange.svg", "كلاود", P.lavender, 1.72);
  tl.to(sub1a, { opacity: 0, duration: 0.10 }, 1.58);
  const strip1 = box(s1, "position:absolute;left:140px;top:1000px;width:800px;height:120px;display:flex;gap:14px");
  [0, 1, 2, 3].forEach((i) => {
    const b = box(strip1, "position:relative;width:190px;height:120px;border-radius:26px;background:linear-gradient(180deg,#5C44C8,#4028A8 60%,#2E1B7A);" +
      "box-shadow:0 14px 30px rgba(20,8,60,.45), inset 0 2px 0 rgba(255,255,255,.4)");
    inOut(b, 0.12 + i * 0.10, 0.36);
  });
  tl.to(strip1, { scaleY: 0.10, duration: 0.40, ease: E.spread }, 2.90);
  tl.to(strip1, { opacity: 0, duration: 0.18 }, 3.44);
  tl.set(s1, { autoAlpha: 0 }, 3.70);

  // ============ S02 3.70-5.42 dark : hello, you are the designer ============
  const s2 = scene(2); tl.set(s2, { autoAlpha: 1 }, 3.70);
  const bub = box(s2, "position:absolute;left:290px;top:760px;width:500px;height:300px;border-radius:64px 64px 64px 12px;" +
    "background:linear-gradient(180deg,#5C44C8,#4028A8 60%,#2E1B7A);box-shadow:0 30px 60px rgba(20,8,60,.5), inset 0 2px 0 rgba(255,255,255,.45)");
  inOut(bub, 3.74, 0.34);
  line(s2, 520, T.heroPx, T.heroWeight, P.paper, ["أهلاً"], [3.76]);
  brandRow(s2, 1100, 128, "assets/brand/antigravity-mark.svg", "انتجرافتي", P.lavender, 4.70);
  tl.to(bub, { opacity: 0, scale: 0.86, duration: 0.34, ease: E.textIn }, 4.94);
  tl.set(s2, { autoAlpha: 0 }, 5.42);

  // ============ S03 5.42-9.72 white : you built an ad from zero ============
  const s3 = scene(3); setBg(5.42, "white"); tl.set(s3, { autoAlpha: 1 }, 5.42);
  const st3 = star(s3, 300, 390, 1300, "gs"); inOut(st3, 5.50, 0.45, 0.3);
  line(s3, 300, T.heroPx, T.heroWeight, P.ink, ["الليلة"], [5.82]);
  line(s3, 600, T.accentPx, T.heroWeight, P.ink, ["بنيت", "إعلان", "كامل"], [6.32, 6.64, 7.00]);
  line(s3, 800, T.accentPx, T.heroWeight, P.purple, ["من", "الصفر"], [7.56, 7.68]);
  line(s3, 1020, 128, T.subWeight, P.ink, ["ولنفذها", "مو", "أنا"], [8.18, 9.06, 9.34]);
  tl.set(s3, { autoAlpha: 0 }, 9.72);

  // ============ S04 9.72-13.92 dark : an AI agent did it ============
  const s4 = scene(4); setBg(9.72, "dark"); tl.set(s4, { autoAlpha: 1 }, 9.72);
  const st4 = star(s4, 380, 350, 1180, "gs"); inOut(st4, 9.80, 0.45, 0.3);
  line(s4, 400, T.accentPx, T.heroWeight, P.paper, ["وكيل", "ذكاء", "اصطناعي"], [10.00, 10.34, 10.74]);
  line(s4, 640, T.accentPx, T.heroWeight, "rgba(255,255,255,.9)", ["وهذه", "الخطوات"], [11.40, 12.00]);
  line(s4, 840, T.accentPx, T.heroWeight, P.lavender, ["بالضبط"], [12.50]);
  line(s4, 1060, T.subPx, T.subWeight, "rgba(255,255,255,.8)", ["خلها", "معك"], [13.02, 13.50]);
  tl.set(s4, { autoAlpha: 0 }, 13.92);

  // ============ S05 13.92-16.54 white : pick a reel you like ============
  const s5 = scene(5); setBg(13.92, "white"); tl.set(s5, { autoAlpha: 1 }, 13.92);
  line(s5, 300, T.subPx, T.subWeight, P.ink, ["أول", "خطوة"], [13.92, 14.54]);
  line(s5, 440, T.accentPx, T.heroWeight, P.ink, ["اختار", "ريل"], [15.28, 15.80]);
  line(s5, 620, T.accentPx, T.heroWeight, P.purple, ["يعجبك"], [16.06]);
  const grid5 = box(s5, "position:absolute;left:0;top:820px;width:1080px;height:900px;perspective:1400px");
  const cards5 = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const k = box(grid5, "position:absolute;left:" + (170 + c * 250) + "px;top:" + (r * 250) + "px;width:220px;height:220px;border-radius:26px;" +
      "background:linear-gradient(160deg,#E6DCF8,#C9B6EE);border:2px solid rgba(64,40,168,.30);box-shadow:0 22px 46px rgba(40,20,90,.26);transform:rotateY(-12deg) rotateX(6deg)");
    cards5.push(k);
    inOut(k, 14.10 + (r * 3 + c) * 0.05, 0.26, 0.86);
  }
  tl.to(cards5[4], { scale: 1.20, zIndex: 5, duration: 0.30, ease: E.spread }, 15.80);
  tl.to(cards5.filter((_, i) => i !== 4), { opacity: 0.22, duration: 0.28 }, 15.80);
  tl.set(s5, { autoAlpha: 0 }, 16.54);

  // ============ S06 16.54-19.82 white : the reference ============
  const s6 = scene(6); setBg(16.54, "white"); tl.set(s6, { autoAlpha: 1 }, 16.54);
  line(s6, 380, T.heroPx, T.heroWeight, P.ink, ["هذا", "مرجعك"], [16.54, 17.04]);
  line(s6, 700, T.accentPx, T.heroWeight, P.purple, ["مو", "ذوقك"], [17.72, 18.08]);
  line(s6, 900, T.subPx, T.subWeight, P.ink, ["في", "اللحظة"], [18.36, 18.48]);
  const pin = box(s6, "position:absolute;left:340px;top:1060px;width:400px;height:520px;border-radius:34px;" +
    "background:linear-gradient(180deg,#5C44C8,#4028A8 60%,#2E1B7A);box-shadow:0 30px 70px rgba(40,20,90,.35), inset 0 2px 0 rgba(255,255,255,.45)");
  inOut(pin, 16.60, 0.40, 0.2);
  const pinTag = pill(s6, "مرجع", 460, 1000, 160, 40);
  inOut(pinTag, 17.20, 0.24, 0.6);
  tl.to([pin, pinTag], { y: -40, duration: 1.4, ease: E.linear }, 17.80);
  tl.set(s6, { autoAlpha: 0 }, 19.82);

  // ============ S07 19.82-23.34 white : dissect frame by frame ============
  const s7 = scene(7); setBg(19.82, "white"); tl.set(s7, { autoAlpha: 1 }, 19.82);
  line(s7, 300, T.subPx, T.subWeight, P.ink, ["الثانية"], [19.84]);
  line(s7, 430, T.accentPx, T.heroWeight, P.ink, ["خل", "الوكيل"], [20.00, 20.32]);
  line(s7, 620, T.accentPx, T.heroWeight, P.ink, ["يحلل", "الريل"], [20.78, 21.14]);
  line(s7, 830, T.subPx, T.subWeight, P.purple, ["إطار", "بإطار"], [21.62, 22.02]);
  line(s7, 940, T.subPx, T.subWeight, P.purple, ["ومع", "الصوت"], [22.58, 22.90]);
  const frames7 = [];
  for (let i = 0; i < 8; i++) {
    const f = box(s7, "position:absolute;left:" + (60 + i * 120) + "px;top:1120px;width:100px;height:140px;border-radius:16px;" +
      "background:linear-gradient(180deg,#5C44C8,#4028A8 70%);box-shadow:0 10px 24px rgba(40,20,90,.28)");
    frames7.push(f); inOut(f, 20.78 + i * 0.06, 0.22, 0.5);
  }
  const wave7 = box(s7, "position:absolute;left:60px;top:1320px;width:960px;height:120px;display:flex;align-items:center;gap:8px");
  for (let i = 0; i < 40; i++) {
    const b = box(wave7, "width:14px;border-radius:8px;background:" + P.purple + ";height:" + (18 + (i % 7) * 12) + "px;opacity:0");
    tl.fromTo(b, { opacity: 0 }, { opacity: 0.85, duration: 0.2 }, 22.58 + i * 0.012);
  }
  tl.set(s7, { autoAlpha: 0 }, 23.34);

  // ============ S08 23.34-25.92 white : colours + second timings ============
  const s8 = scene(8); setBg(23.34, "white"); tl.set(s8, { autoAlpha: 1 }, 23.34);
  line(s8, 360, T.accentPx, T.heroWeight, P.ink, ["ألوان"], [23.34]);
  line(s8, 560, T.accentPx, T.heroWeight, P.ink, ["توقيتات", "بالثانية"], [24.69, 25.18]);
  [["#C80808", 0], ["#4028A8", 1], ["#C8B8E8", 2]].forEach(([c, i]) => {
    const k = box(s8, "position:absolute;left:300px;top:" + (800 + i * 160) + "px;width:480px;height:110px;border-radius:24px;" +
      "background:#FBF8FF;border:2px solid #E0D6F5;box-shadow:0 14px 30px rgba(40,20,90,.16);display:flex;align-items:center;gap:26px;padding:0 30px");
    box(k, "width:56px;height:56px;border-radius:16px;background:" + c);
    const tx = box(k, "font-size:40px;font-weight:600;color:" + P.ink);
    tx.textContent = c;
    inOut(k, 23.60 + i * 0.30, 0.24, 0.86);
  });
  tl.to(s8, { opacity: 0, duration: S.transitions.dissolveSec }, 25.58);
  tl.set(s8, { autoAlpha: 0 }, 25.96);

  // ============ S09 25.92-29.94 white : measured motion ============
  const s9 = scene(9); setBg(25.58, "white");
  tl.set(s9, { autoAlpha: 1, opacity: 0 }, 25.58);
  tl.to(s9, { opacity: 1, duration: S.transitions.dissolveSec, ease: "none" }, 25.58);
  line(s9, 380, T.accentPx, T.heroWeight, P.ink, ["أنواع", "الحركة"], [25.92, 26.42]);
  line(s9, 600, T.subPx, T.subWeight, P.ink, ["قياس"], [27.08]);
  line(s9, 720, T.subPx, T.subWeight, P.purple, ["مو", "انطباعات"], [27.60, 27.92]);
  [0, 1, 2].forEach((i) => {
    const b = box(s9, "position:absolute;left:" + (250 + i * 210) + "px;top:920px;width:160px;height:160px;border-radius:40px;" +
      "background:linear-gradient(180deg,#5C44C8,#4028A8 60%,#2E1B7A);box-shadow:0 16px 34px rgba(40,20,90,.3), inset 0 2px 0 rgba(255,255,255,.4)");
    inOut(b, 26.00 + i * 0.22, 0.3, 0.5);
    tl.to(b, { y: i === 0 ? -40 : (i === 1 ? 30 : -20), duration: 0.6, ease: E.spread }, 27.60 + i * 0.2);
  });
  tl.set(s9, { autoAlpha: 0 }, 29.94);

  // ============ S10 29.94-32.88 white : one folder ============
  const s10 = scene(10); setBg(29.94, "white"); tl.set(s10, { autoAlpha: 1 }, 29.94);
  line(s10, 300, T.subPx, T.subWeight, P.ink, ["الثالثة"], [29.96]);
  line(s10, 420, T.accentPx, T.heroWeight, P.ink, ["اجمع", "كل", "شي"], [30.36, 30.54, 30.74]);
  line(s10, 600, T.accentPx, T.heroWeight, P.purple, ["في", "مجلد", "واحد"], [30.98, 31.20, 31.66]);
  const fold = box(s10, "position:absolute;left:240px;top:920px;width:600px;height:400px;border-radius:28px 28px 36px 36px;" +
    "background:linear-gradient(180deg,#5C44C8,#4028A8 55%,#2E1B7A);box-shadow:0 30px 70px rgba(40,20,90,.35), inset 0 2px 0 rgba(255,255,255,.4)");
  const tab = box(s10, "position:absolute;left:240px;top:880px;width:240px;height:70px;border-radius:26px 26px 0 0;" +
    "background:linear-gradient(180deg,#6B52D8,#4A31B4)");
  inOut(fold, 30.06, 0.40, 0.5); inOut(tab, 30.06, 0.40, 0.5);
  [0, 1, 2].forEach((i) => {
    const f = box(s10, "position:absolute;left:" + (330 + i * 140) + "px;top:" + (1040 + i * 40) + "px;width:110px;height:130px;border-radius:14px;background:#fff;border:2px solid #D9CDF2;box-shadow:0 10px 24px rgba(40,20,90,.22);opacity:0");
    tl.fromTo(f, { opacity: 0, y: -200 }, { opacity: 1, y: 0, duration: 0.4, ease: E.objectGrow }, 30.60 + i * 0.28);
  });
  tl.set(s10, { autoAlpha: 0 }, 32.88);

  // ============ S11 32.88-36.08 white : named files ============
  const s11 = scene(11); setBg(32.88, "white"); tl.set(s11, { autoAlpha: 1 }, 32.88);
  line(s11, 300, T.accentPx, T.heroWeight, P.ink, ["الحزمة"], [32.88]);
  [["ملف الستايل", [32.88, 33.48]], ["الثوابت", [34.00]], ["مكتبة الحركة", [34.86, 35.38]]].forEach(([t, at], i) => {
    const c = box(s11, "position:absolute;left:170px;top:" + (620 + i * 210) + "px;width:740px;height:150px;border-radius:26px;" +
      "background:#FBF8FF;border:2px solid #E0D6F5;box-shadow:0 16px 36px rgba(40,20,90,.18);display:flex;align-items:center;justify-content:center;" +
      "font-size:54px;font-weight:600;color:" + P.ink);
    c.textContent = t;
    inOut(c, at[0], 0.24, 0.86);
  });
  tl.set(s11, { autoAlpha: 0 }, 36.08);

  // ============ S12 36.08-40.00 white : the assets ============
  const s12 = scene(12); setBg(36.08, "white"); tl.set(s12, { autoAlpha: 1 }, 36.08);
  line(s12, 300, T.accentPx, T.heroWeight, P.ink, ["والأصول"], [36.08]);
  [["الخطوط", 37.00], ["ملفات البراند", 37.60], ["المؤثرات", 38.80], ["التعليق الصوتي", 39.70]].forEach(([t, at], i) => {
    const c = box(s12, "position:absolute;left:" + (140 + (i % 2) * 400) + "px;top:" + (620 + Math.floor(i / 2) * 300) + "px;width:360px;height:200px;border-radius:28px;" +
      "background:linear-gradient(180deg,#5C44C8,#4028A8 60%,#2E1B7A);box-shadow:0 18px 40px rgba(40,20,90,.3), inset 0 2px 0 rgba(255,255,255,.4);" +
      "display:flex;align-items:center;justify-content:center;color:#fff;font-size:40px;font-weight:600;text-align:center");
    c.textContent = t;
    inOut(c, at, 0.22, 0.86);
  });
  tl.set(s12, { autoAlpha: 0 }, 40.00);

  // ============ S13 40.00-42.60 white : one place to read from ============
  const s13 = scene(13); setBg(40.00, "white"); tl.set(s13, { autoAlpha: 1 }, 40.00);
  line(s13, 400, T.accentPx, T.heroWeight, P.ink, ["الوكيل"], [40.92]);
  line(s13, 600, T.accentPx, T.heroWeight, P.ink, ["يقرأ", "من"], [41.72, 42.12]);
  line(s13, 800, T.accentPx, T.heroWeight, P.purple, ["مكان", "واحد"], [42.24, 42.40]);
  const fd13 = box(s13, "position:absolute;left:390px;top:1000px;width:300px;height:220px;border-radius:24px;" +
    "background:linear-gradient(180deg,#5C44C8,#4028A8 60%,#2E1B7A);box-shadow:0 24px 50px rgba(40,20,90,.3)");
  inOut(fd13, 40.10, 0.4, 0.6);
  tl.set(s13, { autoAlpha: 0 }, 42.60);

  // ============ S14 42.60-45.16 dark : record your voice ============
  const s14 = scene(14); setBg(42.60, "dark"); tl.set(s14, { autoAlpha: 1 }, 42.60);
  line(s14, 400, T.subPx, T.subWeight, "rgba(255,255,255,.75)", ["الرابعة"], [43.46]);
  line(s14, 540, T.heroPx, T.heroWeight, P.paper, ["سجل", "صوتك"], [44.04, 44.70]);
  const mic14 = box(s14, "position:absolute;left:430px;top:900px;width:220px;height:340px;border-radius:110px;" +
    "background:linear-gradient(180deg,#5C44C8,#4028A8 60%,#2E1B7A);box-shadow:0 24px 60px rgba(0,0,0,.45), inset 0 3px 0 rgba(255,255,255,.45)");
  const grill = box(mic14, "position:absolute;left:40px;top:40px;width:140px;height:120px;border-radius:70px;background:repeating-linear-gradient(180deg,rgba(255,255,255,.5) 0 4px,transparent 4px 18px);opacity:.7");
  const stand = box(s14, "position:absolute;left:515px;top:1240px;width:50px;height:120px;border-radius:24px;background:linear-gradient(180deg,#8E7BFF,#4028A8)");
  const base = box(s14, "position:absolute;left:420px;top:1350px;width:240px;height:34px;border-radius:17px;background:linear-gradient(180deg,#8E7BFF,#4028A8)");
  inOut(mic14, 42.70, 0.42, 0.6); inOut(stand, 42.90, 0.30, 0.5); inOut(base, 43.00, 0.30, 0.5);
  tl.set(s14, { autoAlpha: 0 }, 45.16);

  // ============ S15 45.16-48.10 dark : a timing for every word ============
  const s15 = scene(15); tl.set(s15, { autoAlpha: 1 }, 45.16);
  line(s15, 400, T.accentPx, T.heroWeight, P.paper, ["وخل", "يطلع"], [45.16, 45.62]);
  line(s15, 600, T.accentPx, T.heroWeight, P.paper, ["توقيت"], [46.06]);
  line(s15, 800, T.accentPx, T.heroWeight, P.lavender, ["كل", "كلمة"], [46.58, 46.82]);
  for (let i = 0; i < 6; i++) {
    const b = box(s15, "position:absolute;left:" + (150 + i * 140) + "px;top:1020px;width:100px;height:" + (60 + (i % 3) * 60) + "px;border-radius:18px;background:linear-gradient(180deg,#8E7BFF,#4028A8)");
    inOut(b, 45.60 + i * 0.12, 0.24, 0.5);
  }
  tl.set(s15, { autoAlpha: 0 }, 48.10);

  // ============ S16 48.10-50.00 dark : discipline ============
  const s16 = scene(16); tl.set(s16, { autoAlpha: 1 }, 48.10);
  line(s16, 400, T.accentPx, T.heroWeight, P.paper, ["الالتزام"], [48.12]);
  line(s16, 600, T.subPx, T.subWeight, "rgba(255,255,255,.8)", ["هو", "اللي", "خلى"], [48.12, 48.54, 48.82]);
  line(s16, 740, T.accentPx, T.heroWeight, P.lavender, ["الشغل", "يبان"], [49.04, 49.42]);
  line(s16, 940, T.accentPx, T.heroWeight, P.paper, ["احترافي"], [49.68]);
  tl.set(s16, { autoAlpha: 0 }, 50.00);

  // ============ S17 50.00-54.00 white : the director sheet ============
  const s17 = scene(17); setBg(50.00, "white"); tl.set(s17, { autoAlpha: 1 }, 50.00);
  line(s17, 300, T.subPx, T.subWeight, P.ink, ["الخامسة"], [50.00]);
  line(s17, 420, T.accentPx, T.heroWeight, P.ink, ["خله", "يكتب"], [51.28, 51.74]);
  line(s17, 600, T.accentPx, T.heroWeight, P.ink, ["ورقة", "إخراج"], [52.12, 52.48]);
  line(s17, 800, T.subPx, T.subWeight, P.purple, ["لكل", "مشهد"], [53.00, 53.56]);
  const sheet17 = box(s17, "position:absolute;left:200px;top:940px;width:680px;height:400px;border-radius:22px;background:#FBF8FF;border:2px solid #E0D6F5;box-shadow:0 30px 60px rgba(40,20,90,.20)");
  inOut(sheet17, 50.10, 0.4, 0.8);
  [0, 1, 2].forEach((i) => {
    const c = box(s17, "position:absolute;left:" + (240 + i * 200) + "px;top:" + (990 + i * 20) + "px;width:180px;height:150px;border-radius:16px;background:linear-gradient(160deg,#E6DCF8,#C9B6EE);opacity:0");
    tl.fromTo(c, { opacity: 0, y: -30 }, { opacity: 1, y: 0, duration: 0.24, ease: E.objectGrow }, 52.60 + i * 0.2);
  });
  tl.set(s17, { autoAlpha: 0 }, 54.00);

  // ============ S18 54.00-56.34 white : the fields ============
  const s18 = scene(18); setBg(54.00, "white"); tl.set(s18, { autoAlpha: 1 }, 54.00);
  line(s18, 360, T.accentPx, T.heroWeight, P.ink, ["النص", "بالحرف"], [54.20, 54.70]);
  line(s18, 560, T.accentPx, T.heroWeight, P.purple, ["الفكرة", "البصرية"], [55.12, 55.70]);
  const card18 = box(s18, "position:absolute;left:200px;top:800px;width:680px;height:560px;border-radius:26px;background:#FBF8FF;border:2px solid #E0D6F5;box-shadow:0 30px 60px rgba(40,20,90,.18)");
  inOut(card18, 54.10, 0.36, 0.86);
  const f1 = box(card18, "position:absolute;left:40px;top:50px;width:600px;height:190px;border-radius:18px;background:#F3EEFB;border:2px dashed #C8B8E8");
  const f2 = box(card18, "position:absolute;left:40px;top:280px;width:600px;height:230px;border-radius:18px;background:#F3EEFB;border:2px dashed #C8B8E8");
  tl.fromTo([f1, f2], { opacity: 0 }, { opacity: 1, duration: 0.2, stagger: 0.24 }, 54.30);
  tl.set(s18, { autoAlpha: 0 }, 56.34);

  // ============ S19 56.34-59.98 white : one colour, timing, sfx ============
  const s19 = scene(19); setBg(56.34, "white"); tl.set(s19, { autoAlpha: 1 }, 56.34);
  line(s19, 330, T.accentPx, T.heroWeight, P.ink, ["لون", "واحد"], [56.34, 56.86]);
  line(s19, 540, T.subPx, T.subWeight, P.ink, ["التوقيت"], [57.32]);
  line(s19, 660, T.subPx, T.subWeight, P.ink, ["والمؤثر"], [58.16]);
  const sw19 = box(s19, "position:absolute;left:340px;top:820px;width:400px;height:180px;border-radius:26px;background:" + P.purple +
    ";box-shadow:0 24px 50px rgba(64,40,168,.35)");
  inOut(sw19, 56.40, 0.3, 0.5);
  tl.set(s19, { autoAlpha: 0 }, 59.98);

  // ============ S20 59.98-62.36 white : reject a thin scene ============
  const s20 = scene(20); setBg(59.98, "white"); tl.set(s20, { autoAlpha: 1 }, 59.98);
  line(s20, 360, T.subPx, T.subWeight, P.ink, ["ولو", "المشهد"], [59.98, 60.20]);
  line(s20, 470, T.subPx, T.subWeight, P.ink, ["فكرته"], [60.18]);
  line(s20, 580, T.subPx, T.subWeight, P.ink, ["مجرد", "نص", "على", "ورق"], [60.80, 60.96, 61.12, 61.30]);
  line(s20, 780, T.accentPx, T.heroWeight, P.purple, ["ارفضه"], [61.56]);
  const thin = box(s20, "position:absolute;left:340px;top:980px;width:400px;height:260px;border-radius:18px;background:#FBF8FF;border:2px solid #E0D6F5;box-shadow:0 20px 40px rgba(40,20,90,.15)");
  inOut(thin, 60.00, 0.3, 0.86);
  const cross = box(s20, "position:absolute;left:380px;top:980px;width:320px;height:260px;display:flex;align-items:center;justify-content:center;font-size:220px;font-weight:900;color:" + P.red + ";opacity:0");
  cross.textContent = "✕";
  tl.fromTo(cross, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.22, ease: E.objectGrow }, 61.56);
  tl.to([thin, cross], { x: 900, opacity: 0, duration: 0.34, ease: E.spread }, 61.90);
  tl.set(s20, { autoAlpha: 0 }, 62.36);

  // ============ S21 62.36-64.58 white : this changed everything ============
  const s21 = scene(21); setBg(62.36, "white"); tl.set(s21, { autoAlpha: 1 }, 62.36);
  line(s21, 400, T.accentPx, T.heroWeight, P.ink, ["هذه", "بالضبط"], [62.36, 63.42]);
  line(s21, 600, T.accentPx, T.heroWeight, P.ink, ["اللي", "فرقت"], [63.62, 63.90]);
  line(s21, 800, T.accentPx, T.heroWeight, P.purple, ["معي", "الليلة"], [64.32, 64.40]);
  const sheet21 = box(s21, "position:absolute;left:250px;top:1000px;width:580px;height:340px;border-radius:20px;background:#FBF8FF;border:2px solid #E0D6F5;box-shadow:0 30px 60px rgba(40,20,90,.2)");
  inOut(sheet21, 62.50, 0.4, 0.86);
  tl.set(s21, { autoAlpha: 0 }, 64.58);

  // ============ S22 64.58-68.26 white : approve the sheet ============
  const s22 = scene(22); setBg(64.58, "white"); tl.set(s22, { autoAlpha: 1 }, 64.58);
  line(s22, 300, T.subPx, T.subWeight, P.ink, ["السادسة"], [64.58]);
  line(s22, 420, T.accentPx, T.heroWeight, P.ink, ["راجع", "الورقة"], [65.62, 66.14]);
  line(s22, 600, T.accentPx, T.heroWeight, P.purple, ["واعتمدها"], [66.58]);
  line(s22, 800, T.subPx, T.subWeight, P.ink, ["قبل", "أي", "رندر"], [67.24, 67.40, 67.56]);
  const paper22 = box(s22, "position:absolute;left:250px;top:960px;width:580px;height:360px;border-radius:20px;background:#FBF8FF;border:2px solid #E0D6F5;box-shadow:0 30px 60px rgba(40,20,90,.2)");
  inOut(paper22, 64.70, 0.36, 0.86);
  const stamp = box(s22, "position:absolute;left:410px;top:1010px;width:260px;height:260px;border-radius:50%;border:10px solid " + P.purple +
    ";display:flex;align-items:center;justify-content:center;color:" + P.purple + ";font-size:56px;font-weight:900;opacity:0;transform:rotate(-12deg)");
  stamp.textContent = "معتمد";
  tl.fromTo(stamp, { opacity: 0, scale: 2.2, rotate: -12 }, { opacity: 1, scale: 1, rotate: -12, duration: 0.28, ease: E.spread }, 66.58);
  tl.set(s22, { autoAlpha: 0 }, 68.26);

  // ============ S23 68.26-72.28 white : cheap vs expensive ============
  const s23 = scene(23); setBg(68.26, "white"); tl.set(s23, { autoAlpha: 1 }, 68.26);
  line(s23, 330, T.accentPx, T.heroWeight, P.ink, ["تصحيح", "الورقة"], [68.26, 69.44]);
  line(s23, 540, T.accentPx, T.heroWeight, P.purple, ["أرخص"], [70.00]);
  line(s23, 720, T.subPx, T.subWeight, P.ink, ["من", "تصحيح", "الفيديو"], [70.84, 71.02, 71.44]);
  const light23 = box(s23, "position:absolute;left:150px;top:900px;width:340px;height:420px;border-radius:18px;background:#FBF8FF;border:2px solid #E0D6F5;box-shadow:0 24px 50px rgba(40,20,90,.16)");
  inOut(light23, 68.40, 0.3, 0.9);
  const heavy23 = box(s23, "position:absolute;left:590px;top:900px;width:340px;height:420px;border-radius:18px;background:#2C2933;box-shadow:0 30px 60px rgba(0,0,0,.35)");
  inOut(heavy23, 68.60, 0.3, 0.9);
  tl.to(heavy23, { rotate: 6, y: 50, duration: 0.5, ease: E.textIn }, 70.80);
  tl.set(s23, { autoAlpha: 0 }, 72.28);

  // ============ S24 72.28-75.12 white : the proof strip ============
  const s24 = scene(24); setBg(72.28, "white"); tl.set(s24, { autoAlpha: 1 }, 72.28);
  line(s24, 300, T.subPx, T.subWeight, P.ink, ["السابعة"], [72.28]);
  line(s24, 430, T.accentPx, T.heroWeight, P.ink, ["مقطع", "إثبات"], [72.92, 73.52]);
  line(s24, 630, T.accentPx, T.heroWeight, P.purple, ["20", "ثانية"], [73.94, 74.32]);
  const film = box(s24, "position:absolute;left:120px;top:900px;width:840px;height:300px;border-radius:24px;background:#2C2933;" +
    "box-shadow:0 26px 60px rgba(0,0,0,.3)");
  inOut(film, 72.40, 0.4, 0.7);
  for (let i = 0; i < 8; i++) {
    box(film, "position:absolute;left:" + (20 + i * 100) + "px;top:14px;width:56px;height:26px;border-radius:6px;background:rgba(255,255,255,.85)");
    box(film, "position:absolute;left:" + (20 + i * 100) + "px;bottom:14px;width:56px;height:26px;border-radius:6px;background:rgba(255,255,255,.85)");
  }
  tl.set(s24, { autoAlpha: 0 }, 75.12);

  // ============ S25 75.12-79.46 white : expand to the full render ============
  const s25 = scene(25); setBg(75.12, "white"); tl.set(s25, { autoAlpha: 1 }, 75.12);
  line(s25, 300, T.subPx, T.subWeight, P.ink, ["ضبط"], [75.12]);
  line(s25, 400, T.accentPx, T.heroWeight, P.ink, ["اعتمد"], [75.58]);
  line(s25, 600, T.subPx, T.subWeight, P.ink, ["واطلب", "الرندر", "الكامل"], [76.38, 76.86, 77.28]);
  line(s25, 780, T.accentPx, T.heroWeight, P.purple, ["1080×1920"], [77.76]);
  const frame25 = box(s25, "position:absolute;left:540px;top:1100px;width:0;height:0;border-radius:8px;background:transparent;border:8px solid #4028A8;box-sizing:border-box");
  tl.fromTo(frame25, { width: 0, height: 0, x: 0, y: 0 }, { width: 900, height: 506, x: -450, y: -253, duration: 0.5, ease: E.spread }, 76.38);
  tl.set(s25, { autoAlpha: 0 }, 79.46);

  // ============ S26 79.46-85.10 dark : save it as a skill ============
  const s26 = scene(26); setBg(79.46, "dark"); tl.set(s26, { autoAlpha: 1 }, 79.46);
  line(s26, 360, T.subPx, T.subWeight, "rgba(255,255,255,.75)", ["والخطوة"], [80.00]);
  line(s26, 480, T.accentPx, T.heroWeight, P.paper, ["اللي", "تخلي"], [81.10, 81.22]);
  line(s26, 660, T.accentPx, T.heroWeight, P.paper, ["شغلك", "يتكرر"], [81.50, 81.88]);
  line(s26, 860, T.subPx, T.subWeight, P.lavender, ["كمان"], [82.40]);
  line(s26, 990, T.accentPx, T.heroWeight, P.paper, ["أحفظه", "كله", "كمهارة"], [83.28, 84.10, 84.56]);
  const st26 = star(s26, 380, 350, 1180, "gs");
  inOut(st26, 79.60, 0.45, 0.4);
  const orbit = box(s26, "position:absolute;left:240px;top:1080px;width:600px;height:600px;border-radius:50%;border:4px dashed rgba(200,184,232,.5);opacity:0");
  tl.fromTo(orbit, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.5, ease: E.spread }, 83.28);
  tl.set(s26, { autoAlpha: 0 }, 85.10);

  // ============ S27 85.10-88.88 dark : everything it learned ============
  const s27 = scene(27); tl.set(s27, { autoAlpha: 1 }, 85.10);
  line(s27, 300, T.accentPx, T.heroWeight, P.paper, ["كل", "ما", "علمت"], [85.10, 85.70, 86.10]);
  line(s27, 500, T.subPx, T.subWeight, "rgba(255,255,255,.78)", ["الوكيل", "اليوم"], [86.10, 86.50]);
  const orb27 = star(s27, 260, 410, 720, "gs"); inOut(orb27, 85.20, 0.4, 0.5);
  [["الحزمة", 86.98], ["ورقة الإخراج", 87.76], ["القياسات", 88.88]].forEach(([t, at], i) => {
    const c = box(s27, "position:absolute;left:" + (120 + i * 280) + "px;top:" + (1080 + (i % 2) * 90) + "px;width:250px;height:160px;border-radius:22px;" +
      "background:rgba(255,255,255,.10);border:2px solid rgba(200,184,232,.5);display:flex;align-items:center;justify-content:center;" +
      "color:#fff;font-size:36px;font-weight:600;text-align:center");
    c.textContent = t;
    inOut(c, at, 0.24, 0.86);
  });
  tl.set(s27, { autoAlpha: 0 }, 88.88);

  // ============ S28 88.88-92.50 dark : the visual-idea rule ============
  const s28 = scene(28); tl.set(s28, { autoAlpha: 1 }, 88.88);
  line(s28, 400, T.subPx, T.subWeight, "rgba(255,255,255,.8)", ["قاعدة", "الفكرة", "البصرية"], [90.06, 90.38, 90.72]);
  line(s28, 620, T.accentPx, T.heroWeight, P.paper, ["يرجع", "يستخدمها"], [91.30, 91.92]);
  const st28 = star(s28, 300, 390, 1020, "gs");
  inOut(st28, 88.92, 0.45, 0.1);
  tl.set(s28, { autoAlpha: 0 }, 92.50);

  // ============ S29 92.50-95.68 dark : same level, any video ============
  const s29 = scene(29); tl.set(s29, { autoAlpha: 1 }, 92.50);
  line(s29, 330, T.accentPx, T.heroWeight, P.lavender, ["من", "الصفر"], [92.52, 92.64]);
  line(s29, 560, T.accentPx, T.heroWeight, P.paper, ["في", "أي", "فيديو", "جاي"], [93.14, 93.60, 93.98, 94.26]);
  line(s29, 780, T.accentPx, T.heroWeight, P.lavender, ["وبنفس", "المستوى"], [94.26, 95.00]);
  [0, 1, 2].forEach((i) => {
    const st = star(s29, 200 - i * 40, 350 + i * 140, 1000 + i * 30, "gs", 0.9 - i * 0.25);
    inOut(st, 93.00 + i * 0.18, 0.3, 0.5);
  });
  tl.set(s29, { autoAlpha: 0 }, 95.68);

  // ============ S30 95.68-100.36 dark : signature ============
  const s30 = scene(30); tl.set(s30, { autoAlpha: 1 }, 95.68);
  line(s30, 380, T.accentPx, T.heroWeight, P.paper, ["جربها", "على"], [95.82, 96.32]);
  line(s30, 560, T.accentPx, T.heroWeight, P.paper, ["أول", "ريل"], [96.48, 96.74]);
  line(s30, 720, T.subPx, T.subWeight, P.lavender, ["وحفظ", "مهارتك"], [97.40, 97.60]);
  const card30 = box(s30, "position:absolute;left:140px;top:880px;width:800px;height:440px;border-radius:44px;" +
    "background:linear-gradient(180deg,#5C44C8,#4028A8 55%,#2E1B7A);box-shadow:0 40px 90px rgba(0,0,0,.45), inset 0 3px 0 rgba(255,255,255,.4)");
  inOut(card30, 97.70, 0.45, 0.8);
  line(s30, 980, 150, T.heroWeight, "#FFFFFF", ["أنس", "الصبري"], [98.20, 98.60]);
  line(s30, 1170, T.subPx, T.subWeight, P.lavender, ["تابعني"], [98.96]);


  // ===== POST PASS: background arcs, specular sweeps, micro-motion, motion transitions =====
  const arcs = document.createElement("div");
  arcs.id = "arcs";
  arcs.style.cssText = "position:absolute;inset:0;pointer-events:none;opacity:0.16;z-index:1";
  arcs.innerHTML = '<svg width="1080" height="1920" viewBox="0 0 1080 1920" style="position:absolute;inset:0">' +
    '<g id="arcA" fill="none" stroke="#4028A8" stroke-linecap="round">' +
    '<circle cx="540" cy="960" r="780" stroke-width="7" stroke-dasharray="1100 4200" opacity="0.8"/>' +
    '<circle cx="540" cy="960" r="1010" stroke-width="4" stroke-dasharray="1500 6000" opacity="0.55"/>' +
    '<circle cx="540" cy="960" r="1250" stroke-width="26" stroke-dasharray="620 7000" opacity="0.45"/></g>' +
    '<g id="arcB" fill="none" stroke="#C8B8E8" stroke-linecap="round">' +
    '<circle cx="540" cy="960" r="640" stroke-width="14" stroke-dasharray="420 3800" opacity="0.7"/>' +
    '<circle cx="540" cy="960" r="1120" stroke-width="10" stroke-dasharray="900 6800" opacity="0.5"/></g></svg>';
  stage.insertBefore(arcs, stage.firstChild);
  tl.to("#arcA", { rotation: 360, transformOrigin: "540px 960px", duration: 100.4, ease: "none" }, 0);
  tl.to("#arcB", { rotation: -360, transformOrigin: "540px 960px", duration: 100.4, ease: "none" }, 0);
  const blob = document.createElement("div");
  blob.style.cssText = "position:absolute;left:-260px;top:240px;width:1100px;height:1100px;border-radius:50%;" +
    "background:radial-gradient(circle,rgba(80,56,176,.26),rgba(64,40,168,0) 62%);filter:blur(52px)";
  arcs.appendChild(blob);
  tl.fromTo(blob, { x: 0, y: 0 }, { x: 420, y: 520, duration: 25, ease: "sine.inOut", yoyo: true, repeat: 3 }, 0);

  const WHITE_SCENES = [3,5,6,7,8,9,10,11,12,13,17,18,19,20,21,22,23,24,25];
  const SCENE_T = {1:0,2:3.70,3:5.42,4:9.72,5:13.92,6:16.54,7:19.82,8:23.34,9:25.58,10:29.94,11:32.88,12:36.08,13:40.00,14:42.60,15:45.16,16:48.10,17:50.00,18:54.00,19:56.34,20:59.98,21:62.36,22:64.58,23:68.26,24:72.28,25:75.12,26:79.46,27:85.10,28:88.88,29:92.50,30:95.68};
  WHITE_SCENES.forEach(function (n) { tl.set(arcs, { opacity: 0.20 }, SCENE_T[n] + 0.001); });
  [1,2,4,14,15,16,26,27,28,29,30].forEach(function (n) { tl.set(arcs, { opacity: 0.42 }, SCENE_T[n] + 0.001); });

  // specular sweep across every glossy object, once per appearance
  document.querySelectorAll(".scene div").forEach(function (el) {
    const bg = el.style.background || "";
    if (bg.indexOf("linear-gradient") === -1) return;
    const rad = parseFloat(el.style.borderRadius || "0");
    if (!rad || rad < 8) return;
    const sc = parseInt(el.closest(".scene").id.replace("sc", ""), 10);
    const t0 = SCENE_T[sc];
    if (t0 === undefined) return;
    el.style.overflow = "hidden";
    const sw = document.createElement("div");
    sw.style.cssText = "position:absolute;top:-40%;left:0;width:40%;height:180%;transform:rotate(14deg);" +
      "background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.55),rgba(255,255,255,0));pointer-events:none";
    el.appendChild(sw);
    tl.fromTo(sw, { x: -420 }, { x: 900, duration: S.physics.object.specularSweepSec, ease: E.spread }, t0 + 0.10);
  });

  // micro-motion: pulsing activity inside the card scenes
  function pulse(parent, x, y, at, color, size) {
    const d = box(parent, "position:absolute;left:" + x + "px;top:" + y + "px;width:" + (size || 22) + "px;height:" + (size || 22) +
      "px;border-radius:50%;background:" + (color || "#4028A8") + ";opacity:0");
    tl.fromTo(d, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.16, ease: E.objectGrow }, at);
    for (let k = 0; k < 6; k++) {
      tl.to(d, { scale: 1.35, duration: 0.36, ease: "sine.inOut" }, at + 0.4 + k * 0.72);
      tl.to(d, { scale: 1, duration: 0.36, ease: "sine.inOut" }, at + 0.58 + k * 0.72);
    }
    return d;
  }
  function ticks(parent, x, y, at, n, color) {
    for (let i = 0; i < n; i++) {
      const b = box(parent, "position:absolute;left:" + (x + i * 34) + "px;top:" + y + "px;width:22px;height:8px;border-radius:4px;background:" + (color || "#4028A8") + ";opacity:0");
      tl.fromTo(b, { opacity: 0, scaleX: 0.2 }, { opacity: 0.9, scaleX: 1, duration: 0.18, ease: E.textOut || E.spread }, at + i * 0.14);
    }
  }
  ticks(s11, 300, 690, 33.0, 8, "#4028A8");
  ticks(s11, 300, 900, 34.1, 8, "#4028A8");
  ticks(s11, 300, 1110, 34.9, 8, "#4028A8");
  pulse(s12, 470, 860, 37.1, "#FFFFFF", 26);
  pulse(s22, 690, 960, 66.9, "#4028A8", 26);
  pulse(s24, 180, 940, 73.2, "#FFFFFF", 20);
  pulse(s27, 340, 1120, 87.0, "#C8B8E8", 22);
  // scrolling light inside the filmstrip
  const fl = box(s24, "position:absolute;left:140px;top:920px;width:120px;height:260px;border-radius:20px;" +
    "background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.18),rgba(255,255,255,0))");
  tl.fromTo(fl, { x: 0 }, { x: 700, duration: 1.6, ease: "none" }, 72.9);

  // quick motion transitions on the three hardest cuts
  [[s5, 16.54, s6], [s13, 42.60, s14], [s25, 79.46, s26]].forEach(function (trio) {
    const a = trio[0], t = trio[1], b = trio[2];
    tl.to(a, { scale: 1.05, opacity: 0, duration: 0.16, ease: "power2.in" }, t - 0.15);
    tl.set(b, { autoAlpha: 1, scale: 0.965 }, t - 0.11);
    tl.to(b, { scale: 1, duration: 0.30, ease: E.spread }, t - 0.11);
  });

  window.__seek = function (t) { tl.time(t, false); };
  window.__duration = 100.36;
  window.__ready = true;
  tl.time(0, false);
})();
