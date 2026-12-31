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
  const entryRisePx = T.entryRisePx || 26;

  const stage = document.getElementById("stage");
  if (!stage) return;

  const sceneEl = document.createElement("div");
  sceneEl.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:300;pointer-events:none;";
  stage.appendChild(sceneEl);

  const bgEl = document.getElementById("bg");
  const glowEl = document.getElementById("glow");
  if (bgEl) tl.set(bgEl, { backgroundColor: bgDark }, at);
  if (glowEl) tl.set(glowEl, { opacity: (S.bg && S.bg.glowOpacity) ?? 0.55 }, at);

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
    gap: 40px;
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

  tl.fromTo(card,
    { x: -1400, opacity: 0, scale: 0.7, rotationY: -25, rotationZ: -12 },
    { x: 0, opacity: 1, scale: 1, rotationY: 0, rotationZ: 0, duration: 0.5, ease: E.cardIn || "power2.out" },
    at
  );

  tl.to(card, {
    scale: 1.04,
    y: -20,
    rotationZ: 1,
    duration: 2.0,
    ease: "none"
  }, at + 0.5);

  tl.to(gloss, {
    left: "240%",
    duration: 1.4,
    ease: E.linear || "none"
  }, at + 0.3);

  tl.to(wordEls[0], { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: E.textIn || "power2.out" }, at + 0.044);
  tl.to(wordEls[1], { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: E.textIn || "power2.out" }, at + 0.814);
  tl.to(wordEls[2], { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: E.textIn || "power2.out" }, at + 1.484);

  tl.to(sceneEl, {
    opacity: 0,
    scale: 1.12,
    filter: "blur(15px)",
    duration: 0.3,
    ease: "power2.in",
    onComplete: () => {
      if (sceneEl && sceneEl.parentNode) {
        sceneEl.parentNode.removeChild(sceneEl);
      }
    }
  }, at + 2.2);
};
window.__SCENE_2 = function (tl, at, S, B) {
    const P = S.palette || {
      paper: "#FFFFFF",
      dark: "#180848",
      glow: "#301878",
      lavender: "#C8B8E8",
      ink: "#1A1030",
      lavenderLight: "#D8C0F0"
    };
    const E = S.easings || {
      objectGrow: (t) => t,
      cardIn: (t) => t,
      textIn: (t) => t,
      linear: (t) => t
    };
    const T = S.type || {
      fontFamily: "Source Arabic Sans",
      heroPx: 180,
      heroWeight: 900,
      lineHeight: 1.02,
      entryRisePx: 26
    };

    const stage = document.getElementById("stage");
    if (!stage) return;

    // حاوية المشهد الأساسية
    const sceneEl = document.createElement("div");
    sceneEl.className = "scene-2-container";
    sceneEl.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:248;pointer-events:none;";
    stage.appendChild(sceneEl);

    // حاوية بطاقة ثلاثية الأبعاد لقلب النص (Flip to reveal) مع منظور واسع
    const perspectiveContainer = document.createElement("div");
    perspectiveContainer.style.cssText = `
      position: absolute;
      left: 140px;
      top: 560px;
      width: 800px;
      height: 720px;
      perspective: 1600px;
    `;
    sceneEl.appendChild(perspectiveContainer);

    const card = document.createElement("div");
    card.style.cssText = `
      position: relative;
      width: 100%;
      height: 100%;
      background: linear-gradient(145deg, #301878, #180848);
      border: 4px solid rgba(200, 184, 232, 0.4);
      border-radius: 48px;
      box-shadow: 0 40px 100px rgba(0, 0, 0, 0.6), inset 0 2px 6px rgba(255, 255, 255, 0.3);
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      padding: 60px;
      box-sizing: border-box;
      transform-style: preserve-3d;
      transform-origin: center center;
    `;
    perspectiveContainer.appendChild(card);

    // خط لمعان متحرك عبر البطاقة
    const gloss = document.createElement("div");
    gloss.style.cssText = `
      position: absolute;
      top: 0; left: -150%; width: 100%; height: 100%;
      background: linear-gradient(90deg, transparent, rgba(255,255,255,0.18), transparent);
      transform: skewX(-25deg);
    `;
    card.appendChild(gloss);

    // حاوية النصوص داخل البطاقة
    const textContainer = document.createElement("div");
    textContainer.style.cssText = `
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 24px;
      width: 100%;
      transform: translateZ(40px);
    `;
    card.appendChild(textContainer);

    // الكلمات حسب التوقيتات المطلوبة للمشهد الثاني
    const wordsData = [
      { text: "وداعاً", start: 3.014 - 2.50, end: 3.334 - 2.50 },
      { text: "كلود", start: 3.524 - 2.50, end: 3.964 - 2.50 },
      { text: "وأهلاً", start: 4.194 - 2.50, end: 4.544 - 2.50 }
    ];

    const wordEls = wordsData.map((item, idx) => {
      const span = document.createElement("span");
      span.textContent = item.text;
      span.style.cssText = `
        font-family: "${T.fontFamily}";
        font-size: ${idx === 2 ? T.heroPx * 1.1 : T.heroPx}px;
        font-weight: ${T.heroWeight};
        color: ${idx === 2 ? P.lavenderLight : P.paper};
        line-height: ${T.lineHeight};
        text-align: center;
        display: inline-block;
        opacity: 0;
        transform: translateY(30px) rotateX(-15deg);
        text-shadow: 0 10px 30px rgba(0,0,0,0.4);
      `;
      textContainer.appendChild(span);
      return span;
    });

    // 1. حركة دخول الكارت (قلب ثلاثي الأبعاد Flip In) عند بداية المشهد
    tl.fromTo(card,
      { opacity: 0, scale: 0.8, rotationX: 45, rotationY: -30 },
      { opacity: 1, scale: 1, rotationX: 0, rotationY: 0, duration: 0.45, ease: E.cardIn },
      at
    );

    // 2. حركة مستمرة طوال المشهد (تأرجح خفيف وانتقال لمعان)
    tl.to(card, {
      rotationZ: 2,
      scale: 1.03,
      duration: 3.0,
      ease: "none"
    }, at);

    tl.to(gloss, {
      left: "250%",
      duration: 1.8,
      ease: E.linear
    }, at + 0.3);

    // 3. إظهار الكلمات بتوقيتاتها الدقيقة داخل المشهد
    tl.to(wordEls[0], {
      opacity: 1,
      y: 0,
      rotationX: 0,
      duration: 0.2,
      ease: E.textIn
    }, at + wordsData[0].start);

    tl.to(wordEls[1], {
      opacity: 1,
      y: 0,
      rotationX: 0,
      duration: 0.2,
      ease: E.textIn
    }, at + wordsData[1].start);

    tl.to(wordEls[2], {
      opacity: 1,
      y: 0,
      rotationX: 0,
      duration: 0.25,
      ease: E.textIn
    }, at + wordsData[2].start);

    // 4. خروج سلس وآمن للمشهد عند نهاية مدته (3.00s) لإزالة العناصر تماماً
    tl.to(sceneEl, {
      opacity: 0,
      scale: 1.08,
      filter: "blur(10px)",
      duration: 0.3,
      ease: "power2.in",
      onComplete: () => {
        if (sceneEl && sceneEl.parentNode) {
          sceneEl.parentNode.removeChild(sceneEl);
        }
      }
    }, at + 2.70);
  };
window.__SCENE_3 = function (tl, at, S, B) {
    const P = S.palette || {
      paper: "#FFFFFF",
      dark: "#180848",
      glow: "#301878",
      lavender: "#C8B8E8",
      ink: "#1A1030",
      purple: "#4028A8"
    };
    const E = S.easings || {
      objectGrow: (t) => t,
      cardIn: (t) => t,
      textIn: (t) => t,
      linear: (t) => t
    };
    const T = S.type || {
      fontFamily: "Source Arabic Sans",
      heroPx: 180,
      heroWeight: 900,
      lineHeight: 1.05,
      entryRisePx: 30
    };

    const stage = document.getElementById("stage");
    if (!stage) return;

    // حاوية المشهد الأساسية
    const sceneEl = document.createElement("div");
    sceneEl.className = "scene-3-container";
    sceneEl.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:246;pointer-events:none;";
    stage.appendChild(sceneEl);

    // ضبط لون الخلفية والتوهج الخاص بالمشهد
    const bgEl = document.getElementById("bg");
    const glowEl = document.getElementById("glow");
    if (bgEl) tl.set(bgEl, { backgroundColor: P.dark }, at);
    if (glowEl) tl.set(glowEl, { backgroundColor: P.purple, opacity: 0.65 }, at);

    // إنشاء طبقات متراكمة (Stack layers) تعبر عن فكرة البناء وتكوين الكتلة
    const stackWrapper = document.createElement("div");
    stackWrapper.style.cssText = `
      position: absolute;
      left: 80px;
      top: 420px;
      width: 920px;
      height: 1080px;
      display: flex;
      flex-direction: column;
      gap: 32px;
      align-items: center;
      justify-content: center;
      transform-style: preserve-3d;
    `;
    sceneEl.appendChild(stackWrapper);

    // بناء 3 طبقات زجاجية متداخلة (Stack three layers)
    const layers = [];
    for (let i = 0; i < 3; i++) {
      const layer = document.createElement("div");
      layer.style.cssText = `
        width: ${920 - i * 60}px;
        height: 280px;
        background: linear-gradient(135deg, rgba(64, 40, 168, ${0.4 + i * 0.15}), rgba(24, 8, 72, 0.85));
        border: 3px solid rgba(200, 184, 232, ${0.25 + i * 0.1});
        border-radius: 40px;
        box-shadow: 0 40px 100px rgba(0, 0, 0, 0.6), inset 0 2px 6px rgba(255, 255, 255, 0.2);
        display: flex;
        justify-content: center;
        align-items: center;
        backdrop-filter: blur(25px);
        opacity: 0;
        transform: translateY(${120 + i * 60}px) scale(0.8);
      `;
      stackWrapper.appendChild(layer);
      layers.push(layer);
    }

    // حاوية النصوص داخل الطبقات
    const wordsData = [
      { text: "الليلة", start: 5.862 - 5.50, end: 6.222 - 5.50, layerIdx: 0 },
      { text: "بنيت", start: 6.472 - 5.50, end: 6.772 - 5.50, layerIdx: 0 },
      { text: "إعلان", start: 7.082 - 5.50, end: 7.392 - 5.50, layerIdx: 1 },
      { text: "كامل", start: 7.742 - 5.50, end: 8.072 - 5.50, layerIdx: 1 },
      { text: "من", start: 8.162 - 5.50, end: 8.352 - 5.50, layerIdx: 2 },
      { text: "الصفر،", start: 8.652 - 5.50, end: 9.002 - 5.50, layerIdx: 2 }
    ];

    // توزيع الكلمات على الطبقات الثلاث
    const wordEls = wordsData.map((item) => {
      const span = document.createElement("span");
      span.textContent = item.text;
      span.style.cssText = `
        font-family: "${T.fontFamily}";
        font-size: ${T.heroPx}px;
        font-weight: ${T.heroWeight};
        color: ${P.paper};
        line-height: ${T.lineHeight};
        text-align: center;
        display: inline-block;
        opacity: 0;
        transform: translateY(20px) scale(0.9);
        text-shadow: 0 10px 30px rgba(0,0,0,0.5);
        margin: 0 16px;
      `;
      layers[item.layerIdx].appendChild(span);
      return { el: span, start: item.start };
    });

    // 1. حركة دخول الطبقات وتراكمها (Stack formation)
    layers.forEach((layer, idx) => {
      tl.to(layer, {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.45,
        ease: E.objectGrow
      }, at + 0.1 + idx * 0.15);
    });

    // 2. حركة الكاميرا المستمرة / البارالاكس طوال المشهد
    tl.to(stackWrapper, {
      scale: 1.06,
      rotationZ: 1.5,
      y: -20,
      duration: 3.5,
      ease: "none"
    }, at);

    // 3. ظهور الكلمات بالتوقيتات الدقيقة المحددة
    wordEls.forEach((word) => {
      tl.to(word.el, {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.22,
        ease: E.textIn
      }, at + word.start);
    });

    // 4. خروج نظيف وآمن للمشهد عند النهاية (3.50 ثانية) لمنع أي تراكم في الذاكرة
    tl.to(sceneEl, {
      opacity: 0,
      scale: 1.12,
      filter: "blur(15px)",
      duration: 0.35,
      ease: "power2.in",
      onComplete: () => {
        if (sceneEl && sceneEl.parentNode) {
          sceneEl.parentNode.removeChild(sceneEl);
        }
      }
    }, at + 3.15);
  };
window.__SCENE_4 = function (tl, at, S, B) {
    const P = S.palette || {
      paper: "#FFFFFF",
      dark: "#180848",
      glow: "#301878",
      lavender: "#C8B8E8",
      ink: "#1A1030",
      purpleLight: "#5038B0"
    };
    const E = S.easings || {
      objectGrow: (t) => t,
      cardIn: (t) => t,
      textIn: (t) => t,
      linear: (t) => t
    };
    const T = S.type || {
      fontFamily: "Source Arabic Sans",
      heroPx: 216,
      heroWeight: 900,
      lineHeight: 1.02,
      entryRisePx: 26
    };

    const stage = document.getElementById("stage");
    if (!stage) return;

    // حاوية المشهد الأساسية
    const sceneEl = document.createElement("div");
    sceneEl.className = "scene-4-container";
    sceneEl.style.cssText = "position:absolute;inset:0;overflow:hidden;z-index:246;pointer-events:none;";
    stage.appendChild(sceneEl);

    // عنصر العملة المعدنية (Coin) بتصميم لامع ثلاثي الأبعاد يعبر عن الذكاء الاصطناعي
    const coinEl = document.createElement("div");
    coinEl.style.cssText = `
      position: absolute;
      left: 360px;
      top: 220px;
      width: 360px;
      height: 360px;
      background: radial-gradient(circle at 30% 30%, #D8C0F0, #5038B0 60%, #180848 100%);
      border: 6px solid rgba(200, 184, 232, 0.6);
      border-radius: 50%;
      box-shadow: 0 30px 80px rgba(80, 56, 176, 0.6), inset 0 6px 15px rgba(255, 255, 255, 0.4);
      display: flex;
      justify-content: center;
      align-items: center;
      transform-style: preserve-3d;
    `;
    sceneEl.appendChild(coinEl);

    // تفاصيل داخلية للعملة (أيقونة الذكاء الاصطناعي اللامعة)
    const coinInner = document.createElement("div");
    coinInner.style.cssText = `
      width: 220px;
      height: 220px;
      border: 4px dashed rgba(255, 255, 255, 0.5);
      border-radius: 50%;
      display: flex;
      justify-content: center;
      align-items: center;
      font-family: "${T.fontFamily}";
      font-size: 80px;
      font-weight: ${T.heroWeight};
      color: #FFFFFF;
      text-shadow: 0 4px 15px rgba(0,0,0,0.5);
    `;
    coinInner.textContent = "AI";
    coinEl.appendChild(coinInner);

    // حاوية النصوص التعبيرية المتحركة
    const textContainer = document.createElement("div");
    textContainer.style.cssText = `
      position: absolute;
      top: 680px;
      left: 0;
      width: 1080px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 24px;
      box-sizing: border-box;
      padding: 0 60px;
    `;
    sceneEl.appendChild(textContainer);

    // البيانات الزمنية الدقيقة للكلمات المطلوبة
    const wordsData = [
      { text: "واللي", startSec: 9.172, endSec: 9.452 },
      { text: "نفذه", startSec: 9.772, endSec: 10.152 },
      { text: "مو", startSec: 10.222, endSec: 10.422 },
      { text: "أنا،", startSec: 10.632, endSec: 10.872 },
      { text: "وكيل", startSec: 11.232, endSec: 11.602 },
      { text: "ذكاء", startSec: 11.832, endSec: 12.142 }
    ];

    const wordEls = wordsData.map((item, idx) => {
      const span = document.createElement("span");
      span.textContent = item.text;
      span.style.cssText = `
        font-family: "${T.fontFamily}";
        font-size: ${idx >= 4 ? T.heroPx * 1.1 : T.heroPx * 0.85}px;
        font-weight: ${T.heroWeight};
        color: ${idx >= 4 ? P.paper : P.lavender};
        line-height: ${T.lineHeight};
        text-align: center;
        display: inline-block;
        opacity: 0;
        transform: translateY(${T.entryRisePx}px) scale(0.9);
        text-shadow: 0 10px 30px rgba(0,0,0,0.6);
      `;
      textContainer.appendChild(span);
      return span;
    });

    // 1. حركة السقوط والارتداد للعملة (Coin Drop & Bounce) مع دوران مستمر
    tl.fromTo(coinEl,
      { y: -500, scale: 0.5, opacity: 0, rotationZ: -45, rotationY: 0 },
      { y: 0, scale: 1, opacity: 1, rotationZ: 0, rotationY: 360, duration: 0.55, ease: E.objectGrow },
      at + (wordsData[0].startSec - 9.0)
    );

    // 2. حركة مستمرة للكاميرا والعملة طوال المشهد (Parallax & Rotation)
    tl.to(coinEl, {
      y: 20,
      rotationZ: 10,
      rotationY: 720,
      scale: 1.04,
      duration: 4.0,
      ease: E.linear
    }, at);

    tl.to(coinInner, {
      rotate: -360,
      duration: 4.0,
      ease: E.linear
    }, at);

    // 3. إظهار الكلمات بتوقيتاتها الدقيقة تماماً
    wordsData.forEach((item, idx) => {
      const relStart = item.startSec - 9.0;
      tl.to(wordEls[idx], {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.22,
        ease: E.textIn
      }, at + relStart);
    });

    // 4. خروج سلس وآمن للمشهد عند النهاية (4.00 ثوانٍ كاملة) لمنع أي تراكم
    tl.to(sceneEl, {
      opacity: 0,
      scale: 1.08,
      filter: "blur(15px)",
      duration: 0.35,
      ease: "power2.in",
      onComplete: () => {
        if (sceneEl && sceneEl.parentNode) {
          sceneEl.parentNode.removeChild(sceneEl);
        }
      }
    }, at + 3.65);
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