(function () {
  "use strict";
  const tl = gsap.timeline({ paused: true });
  window.__tl = tl;
window.__SCENE_1 = function (tl, at, S, B) {
  const P = S.palette || {};
  const E = S.easings || {};
  const T = S.type || {};
  
  const bgDark = (S.bg && S.bg.dark) || P.dark || "#180848";
  const paper = P.paper || "#FFFFFF";
  const lavender = P.lavender || "#C8B8E8";
  const fontFamily = T.fontFamily || "Source Arabic Sans";
  const heroWeight = T.heroWeight || 900;
  const heroPx = T.heroPx || 216;
  const lineHeight = T.lineHeight || 1.02;
  const entryRisePx = (T.entryRisePx !== undefined) ? T.entryRisePx : 26;

  const stage = document.getElementById("stage");
  if (!stage) return;

  const sceneEl = document.createElement("div");
  sceneEl.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:300;pointer-events:none;";
  stage.appendChild(sceneEl);

  const bgEl = document.getElementById("bg");
  const glowEl = document.getElementById("glow");
  if (bgEl) tl.set(bgEl, { backgroundColor: bgDark }, at);
  if (glowEl) tl.set(glowEl, { opacity: (S.bg && S.bg.glowOpacity) ?? 0.55 }, at);

  // الكرت الرئيسي
  const card = document.createElement("div");
  card.style.cssText = `
    position: absolute;
    left: 80px;
    top: 480px;
    width: 920px;
    height: 900px;
    background: linear-gradient(135deg, rgba(64, 40, 168, 0.95), rgba(24, 8, 72, 0.99));
    border: 4px solid rgba(200, 184, 232, 0.4);
    border-radius: 64px;
    box-shadow: 0 70px 150px rgba(0, 0, 0, 0.8), inset 0 3px 12px rgba(255, 255, 255, 0.3);
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 80px;
    box-sizing: border-box;
    backdrop-filter: blur(40px);
    transform-style: preserve-3d;
  `;
  sceneEl.appendChild(card);

  // ** أصل رمز شاشة (Screen / Monitor Icon SVG) مُصمَّم ومطروز برمجياً بالكامل **
  const screenIconContainer = document.createElement("div");
  screenIconContainer.style.cssText = `
    width: 140px;
    height: 110px;
    margin-bottom: 30px;
    display: flex;
    justify-content: center;
    align-items: center;
    opacity: 0;
    transform: scale(0.6) translateY(-20px);
  `;
  screenIconContainer.innerHTML = `
    <svg viewBox="0 0 120 100" width="100%" height="100%" style="overflow:visible; filter: drop-shadow(0 10px 20px rgba(0,0,0,0.5));">
      <defs>
        <linearGradient id="screenGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#D8C0F0" />
          <stop offset="100%" stop-color="#C8B8E8" />
        </linearGradient>
        <linearGradient id="displayGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#180848" />
          <stop offset="100%" stop-color="#301878" />
        </linearGradient>
      </defs>
      <!-- إطار الشاشة الخارجي -->
      <rect x="5" y="5" width="110" height="75" rx="12" fill="url(#screenGrad)" stroke="#FFFFFF" stroke-width="3" opacity="0.95"/>
      <!-- شاشة العرض الداخلية -->
      <rect x="12" y="12" width="96" height="61" rx="6" fill="url(#displayGrad)"/>
      <!-- وميض أو واجهة برمجية مصغرة داخل الشاشة -->
      <rect x="20" y="22" width="35" height="6" rx="3" fill="#D8C0F0" opacity="0.8"/>
      <rect x="20" y="34" width="60" height="6" rx="3" fill="#FFFFFF" opacity="0.5"/>
      <rect x="20" y="46" width="45" height="6" rx="3" fill="#C8B8E8" opacity="0.6"/>
      <circle cx="85" cy="25" r="4" fill="#C80808" />
      <!-- قاعدة الشاشة -->
      <path d="M 45 80 L 75 80 L 82 92 C 82 95 79 97 75 97 L 45 97 C 41 97 38 95 38 92 Z" fill="url(#screenGrad)" stroke="#FFFFFF" stroke-width="2"/>
    </svg>
  `;
  card.appendChild(screenIconContainer);

  const gloss = document.createElement("div");
  gloss.style.cssText = `
    position: absolute;
    top: 0; left: -140%; width: 100%; height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent);
    transform: skewX(-25deg);
  `;
  card.appendChild(gloss);

  const textWrap = document.createElement("div");
  textWrap.style.cssText = `
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 30px;
    width: 100%;
  `;
  card.appendChild(textWrap);

  const words = [
    { text: "وداعاً", start: 0.044 },
    { text: "للمونتاج", start: 0.814 },
    { text: "اليدوي،", start: 1.484 }
  ];

  const wordEls = words.map((w, idx) => {
    const span = document.createElement("span");
    span.textContent = w.text;
    span.style.cssText = `
      font-family: "${fontFamily}";
      font-size: ${idx === 0 ? heroPx : heroPx * 0.85}px;
      font-weight: ${heroWeight};
      color: ${idx === 0 ? paper : lavender};
      line-height: ${lineHeight};
      text-align: center;
      display: inline-block;
      opacity: 0;
      transform: translateY(${entryRisePx}px) scale(0.9);
      text-shadow: 0 15px 40px rgba(0,0,0,0.6);
    `;
    textWrap.appendChild(span);
    return span;
  });

  // حركة دخول الكرت
  tl.fromTo(card,
    { x: -1400, opacity: 0, scale: 0.7, rotationY: -25, rotationZ: -12 },
    { x: 0, opacity: 1, scale: 1, rotationY: 0, rotationZ: 0, duration: 0.5, ease: E.cardIn || "power2.out" },
    at
  );

  // حركة استمرار الكاميرا/العنصر طوال المشهد
  tl.to(card, {
    scale: 1.04,
    y: -20,
    rotationZ: 1,
    duration: 2.5,
    ease: "none"
  }, at);

  // ظهور أصل رمز الشاشة المعرف برمجياً
  tl.to(screenIconContainer, {
    opacity: 1,
    scale: 1,
    y: 0,
    duration: 0.35,
    ease: E.textIn || "power2.out"
  }, at + 0.1);

  // تحريك اللمعان الزجاجي
  tl.to(gloss, {
    left: "240%",
    duration: 1.4,
    ease: E.linear || "none"
  }, at + 0.3);

  // ظهور الكلمات بالتسلسل الزمني المحدد
  tl.to(wordEls[0], { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: E.textIn || "power2.out" }, at + 0.044);
  tl.to(wordEls[1], { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: E.textIn || "power2.out" }, at + 0.814);
  tl.to(wordEls[2], { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: E.textIn || "power2.out" }, at + 1.484);

  // خروج نظيف عند 2.50 ثانية وإزالة عناصر DOM منعاً للتراكم
  tl.to(sceneEl, {
    opacity: 0,
    scale: 1.08,
    filter: "blur(10px)",
    duration: 0.2,
    ease: "power2.in",
    onComplete: () => {
      if (sceneEl && sceneEl.parentNode) {
        sceneEl.parentNode.removeChild(sceneEl);
      }
    }
  }, at + 2.3);
};

window.__SCENE_3 = function (tl, at, S, B) {
  const P = S.palette || {};
  const E = S.easings || {};
  const T = S.type || {};
  const C = (S.physics && S.physics.card) || {};

  const bgDark = (S.bg && S.bg.dark) || P.dark || "#180848";
  const paper = P.paper || "#FFFFFF";
  const lavender = P.lavender || "#C8B8E8";
  const purpleColor = P.purple || "#4028A8";
  const fontFamily = T.fontFamily || "Source Arabic Sans";
  const heroWeight = T.heroWeight || 900;
  const heroPx = T.heroPx || 216;
  const lineHeight = T.lineHeight || 1.02;

  const stage = document.getElementById("stage");
  if (!stage) return;

  const sceneEl = document.createElement("div");
  sceneEl.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:310;pointer-events:none;";
  stage.appendChild(sceneEl);

  // إطار البطاقات المتراكمة (Card Stack)
  const stackWrapper = document.createElement("div");
  stackWrapper.style.cssText = `
    position: absolute;
    left: 90px;
    top: 420px;
    width: 900px;
    height: 1020px;
    transform-style: preserve-3d;
    perspective: ${C.perspectivePx ?? 1400}px;
  `;
  sceneEl.appendChild(stackWrapper);

  // البطاقة الخلفية (الطبقة الأولى)
  const cardBack = document.createElement("div");
  cardBack.style.cssText = `
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, rgba(30, 16, 80, 0.95), rgba(15, 6, 40, 0.99));
    border: 3px solid rgba(200, 184, 232, 0.25);
    border-radius: 56px;
    box-shadow: 0 40px 100px rgba(0, 0, 0, 0.6);
    transform: translateY(40px) scale(0.92);
    opacity: 0;
  `;
  stackWrapper.appendChild(cardBack);

  // البطاقة الوسطى (الطبقة الثانية)
  const cardMid = document.createElement("div");
  cardMid.style.cssText = `
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, rgba(64, 40, 168, 0.92), rgba(30, 16, 80, 0.96));
    border: 4px solid rgba(200, 184, 232, 0.35);
    border-radius: 56px;
    box-shadow: 0 50px 120px rgba(0, 0, 0, 0.7);
    transform: translateY(20px) scale(0.96);
    opacity: 0;
  `;
  stackWrapper.appendChild(cardMid);

  // البطاقة الرئيسية (الطبقة الأمامية التي تحتضن النصوص)
  const cardFront = document.createElement("div");
  cardFront.style.cssText = `
    position: absolute;
    inset: 0;
    background: linear-gradient(145deg, rgba(80, 56, 176, 0.95), rgba(24, 8, 72, 0.99));
    border: 4px solid rgba(200, 184, 232, 0.5);
    border-radius: 56px;
    box-shadow: 0 80px 160px rgba(0, 0, 0, 0.85), inset 0 3px 15px rgba(255, 255, 255, 0.35);
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    padding: 60px;
    box-sizing: border-box;
    backdrop-filter: blur(30px);
    transform: translateY(80px) scale(0.90);
    opacity: 0;
  `;
  stackWrapper.appendChild(cardFront);

  // لمعة براقة متحركة على البطاقة الأمامية
  const gloss = document.createElement("div");
  gloss.style.cssText = `
    position: absolute;
    top: 0; left: -150%; width: 100%; height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.18), transparent);
    transform: skewX(-25deg);
  `;
  cardFront.appendChild(gloss);

  // حاوية النصوص
  const textWrap = document.createElement("div");
  textWrap.style.cssText = `
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 30px;
    width: 100%;
    text-align: center;
    z-index: 2;
  `;
  cardFront.appendChild(textWrap);

  // الكلمات حسب التوقيتات المعطاة
  const words = [
    { text: "الليلة", startSec: 5.862, endSec: 6.222 },
    { text: "بنيت", startSec: 6.472, endSec: 6.772 },
    { text: "إعلان", startSec: 7.082, endSec: 7.392 },
    { text: "كامل", startSec: 7.742, endSec: 8.072 },
    { text: "من", startSec: 8.162, endSec: 8.352 },
    { text: "الصفر،", startSec: 8.652, endSec: 9.002 }
  ];

  const wordEls = words.map((w, idx) => {
    const span = document.createElement("span");
    span.textContent = w.text;
    span.style.cssText = `
      font-family: "${fontFamily}";
      font-size: ${idx >= 2 ? heroPx * 0.9 : heroPx}px;
      font-weight: ${heroWeight};
      color: ${idx % 2 === 0 ? paper : lavender};
      line-height: ${lineHeight};
      display: inline-block;
      opacity: 0;
      transform: translateY(30px) scale(0.85);
      text-shadow: 0 15px 35px rgba(0,0,0,0.6);
    `;
    textWrap.appendChild(span);
    return span;
  });

  // دخول طبقات البطاقات وتراكمها بشكل متناسق
  tl.to(cardBack, {
    y: 0,
    scale: 1,
    opacity: 0.6,
    duration: 0.4,
    ease: E.cardIn || "power2.out"
  }, at);

  tl.to(cardMid, {
    y: 0,
    scale: 1,
    opacity: 0.85,
    duration: 0.45,
    ease: E.cardIn || "power2.out"
  }, at + 0.1);

  tl.to(cardFront, {
    y: 0,
    scale: 1,
    opacity: 1,
    duration: 0.5,
    ease: E.cardIn || "power2.out"
  }, at + 0.18);

  // حركة زووم-إن مستمرة وكاميرا ديناميكية طوال المشهد
  tl.to(stackWrapper, {
    scale: 1.06,
    rotationZ: 0.5,
    duration: 3.5,
    ease: "none"
  }, at);

  // تمرير اللمعة عبر البطاقة
  tl.to(gloss, {
    left: "250%",
    duration: 1.5,
    ease: E.linear || "none"
  }, at + 0.4);

  // إظهار الكلمات بدقة حسب التوقيت المطلق داخل الخط الزمني
  words.forEach((w, idx) => {
    const relativeStart = w.startSec - 5.50; // تحويل التوقيت المطلق إلى إزاحة داخل المشهد
    tl.to(wordEls[idx], {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: 0.22,
      ease: E.textIn || "power2.out"
    }, at + Math.max(0, relativeStart));
  });

  // خروج ناعم مع تلاشي وتنظيف عناصر المشهد لمنع التراكم
  tl.to(sceneEl, {
    opacity: 0,
    scale: 1.12,
    filter: "blur(20px)",
    duration: 0.35,
    ease: "power2.in",
    onComplete: () => {
      if (sceneEl && sceneEl.parentNode) {
        sceneEl.parentNode.removeChild(sceneEl);
      }
    }
  }, at + 3.35);
};
window.__SCENE_4 = function (tl, at, S, B) {
  const P = S.palette || {};
  const E = S.easings || {};
  const T = S.type || {};
  const bgDark = (S.bg && S.bg.dark) || P.dark || "#180848";
  const paper = P.paper || "#FFFFFF";
  const lavender = P.lavender || "#C8B8E8";
  const accentColor = P.purpleLight || "#5038b0";
  const fontFamily = T.fontFamily || "Source Arabic Sans";
  const heroWeight = T.heroWeight || 900;
  const heroPx = T.heroPx || 180;
  const lineHeight = T.lineHeight || 1.02;

  const stage = document.getElementById("stage");
  if (!stage) return;

  const sceneEl = document.createElement("div");
  sceneEl.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:300;pointer-events:none;";
  stage.appendChild(sceneEl);

  const bgEl = document.getElementById("bg");
  const glowEl = document.getElementById("glow");
  if (bgEl) tl.set(bgEl, { backgroundColor: bgDark }, at);
  if (glowEl) tl.set(glowEl, { opacity: (S.bg && S.bg.glowOpacity) ?? 0.6 }, at);

  // حاوية العملة المعدنية والعنصر الثلاثي الأبعاد (Orbit camera + Coin 3D drop/bounce)
  const container3D = document.createElement("div");
  container3D.style.cssText = `
    position: absolute;
    left: 50%;
    top: 350px;
    width: 400px;
    height: 400px;
    margin-left: -200px;
    perspective: 1200px;
    transform-style: preserve-3d;
  `;
  sceneEl.appendChild(container3D);

  const coin = document.createElement("div");
  coin.style.cssText = `
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: linear-gradient(135deg, ${accentColor}, #24125a);
    border: 6px solid ${lavender};
    box-shadow: 0 40px 100px rgba(0, 0, 0, 0.7), inset 0 6px 20px rgba(255, 255, 255, 0.4);
    display: flex;
    justify-content: center;
    align-items: center;
    transform-style: preserve-3d;
  `;
  container3D.appendChild(coin);

  // أيقونة التروس والذكاء الاصطناعي (SVG مرسومة برمجياً - Code)
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", "0 0 200 200");
  svg.style.cssText = "width: 220px; height: 220px; filter: drop-shadow(0 10px 20px rgba(0,0,0,0.5));";
  
  // رسم ترس وعقد ذكاء اصطناعي داخله
  svg.innerHTML = `
    <circle cx="100" cy="100" r="70" fill="none" stroke="${lavender}" stroke-width="8" stroke-dasharray="15 10" opacity="0.8"/>
    <circle cx="100" cy="100" r="45" fill="none" stroke="${paper}" stroke-width="6" opacity="0.9"/>
    <circle cx="100" cy="100" r="18" fill="${paper}"/>
    <path d="M100 30 L100 55 M100 145 L100 170 M30 100 L55 100 M145 100 L170 100" stroke="${lavender}" stroke-width="10" stroke-linecap="round"/>
    <path d="M50 50 L70 70 M130 130 L150 150 M150 50 L130 70 M50 150 L70 130" stroke="${lavender}" stroke-width="8" stroke-linecap="round"/>
  `;
  coin.appendChild(svg);

  // طبقة اللمعان المتحركة (Specular Sweep)
  const gloss = document.createElement("div");
  gloss.style.cssText = `
    position: absolute;
    top: 0; left: -150%; width: 100%; height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent);
    transform: skewX(-25deg);
    border-radius: 50%;
  `;
  coin.appendChild(gloss);

  // حاوية النصوص (الكلمات بتوقاتها بدقة)
  const textWrap = document.createElement("div");
  textWrap.style.cssText = `
    position: absolute;
    top: 840px;
    left: 80px;
    right: 80px;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 20px 30px;
    text-align: center;
  `;
  sceneEl.appendChild(textWrap);

  const wordsData = [
    { text: "واللي", start: 9.172, end: 9.452 },
    { text: "نفذه", start: 9.772, end: 10.152 },
    { text: "مو", start: 10.222, end: 10.422 },
    { text: "أنا،", start: 10.632, end: 10.872 },
    { text: "وكيل", start: 11.232, end: 11.602 },
    { text: "ذكاء", start: 11.832, end: 12.142 }
  ];

  const wordEls = wordsData.map((w, idx) => {
    const span = document.createElement("span");
    span.textContent = w.text;
    span.style.cssText = `
      font-family: "${fontFamily}";
      font-size: ${heroPx}px;
      font-weight: ${heroWeight};
      color: ${idx >= 4 ? lavender : paper};
      line-height: ${lineHeight};
      display: inline-block;
      opacity: 0;
      transform: translateY(30px) scale(0.85);
      text-shadow: 0 20px 50px rgba(0,0,0,0.7);
    `;
    textWrap.appendChild(span);
    return { el: span, start: w.start };
  });

  // الحركات على خط الزمن GSAP
  // 1. سقوط العملة المعدنية والارتداد (Coin Drop & Bounce)
  tl.fromTo(container3D,
    { y: -800, scale: 0.4, rotationX: 60, opacity: 0 },
    { y: 0, scale: 1, rotationX: 0, opacity: 1, duration: 0.6, ease: E.objectGrow || "power2.out" },
    at
  );

  // 2. حركة الكاميرا المستمرة (Orbit & Float) طوال المشهد
  tl.to(container3D, {
    rotationY: 360,
    y: "-=15",
    duration: 4.0,
    ease: "none"
  }, at);

  tl.to(coin, {
    rotationZ: 10,
    duration: 2.0,
    yoyo: true,
    repeat: 1,
    ease: "sine.inOut"
  }, at);

  // 3. لمعان العملة (Specular Sweep)
  tl.to(gloss, {
    left: "250%",
    duration: 0.6,
    ease: E.linear || "none"
  }, at + 0.2);

  // 4. إظهار الكلمات تباعاً حسب التوقيت المحدد
  wordEls.forEach(item => {
    const relTime = item.start - 9.00; // تحويل التوقيت المطلق إلى إزاحة داخل المشهد
    tl.to(item.el, {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: 0.22,
      ease: E.textIn || "power2.out"
    }, at + Math.max(0, relTime));
  });

  // 5. الترس يدور بشكل مستمر
  tl.to(svg, {
    rotation: 360,
    transformOrigin: "center center",
    duration: 4.0,
    ease: "none"
  }, at);

  // 6. خروج نظيف ومباشر (Hard Cut Transition) عند نهاية المشهد بدون تراكم عناصر
  tl.set(sceneEl, {
    onComplete: () => {
      if (sceneEl && sceneEl.parentNode) {
        sceneEl.parentNode.removeChild(sceneEl);
      }
    }
  }, at + 4.00);
};
  try { if (typeof window.__SCENE_1 === "function") window.__SCENE_1(tl, 0.000, window.STYLE || {}, window.BRAND || {}); } catch (error) { console.warn("scene 1 failed:", error && error.message); }
  try { if (typeof window.__SCENE_2 === "function") window.__SCENE_2(tl, 2.500, window.STYLE || {}, window.BRAND || {}); } catch (error) { console.warn("scene 2 failed:", error && error.message); }
  try { if (typeof window.__SCENE_3 === "function") window.__SCENE_3(tl, 5.500, window.STYLE || {}, window.BRAND || {}); } catch (error) { console.warn("scene 3 failed:", error && error.message); }
  try { if (typeof window.__SCENE_4 === "function") window.__SCENE_4(tl, 9.000, window.STYLE || {}, window.BRAND || {}); } catch (error) { console.warn("scene 4 failed:", error && error.message); }
  window.__seek = function (t) { tl.time(t, false); };
  window.__duration = 13.00;
  window.__ready = true;
  tl.time(0, false);
})();