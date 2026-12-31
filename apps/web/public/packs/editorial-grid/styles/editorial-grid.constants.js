/**
 * editorial-grid.constants.js
 * Single source of truth for ALL measured values, colors, typography, timing,
 * grid geometry, audio parameters, AND explicit parametric easing functions.
 * Source: styles/editorial-grid.md (extracted programmatically from 536 frames).
 * Rule: ZERO default GSAP easing strings anywhere; ZERO motion literals outside this file.
 */
(function (global) {
  "use strict";

  // --- Explicit parametric cubic-bezier solver (Newton-Raphson) ---
  function cubicBezier(x1, y1, x2, y2) {
    const sampleX = (t) => ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
    const sampleY = (t) => ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
    const slopeX  = (t) => 3 * (1 - 3 * x2 + 3 * x1) * t * t + 2 * (3 * x2 - 6 * x1) * t + 3 * x1;
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) {
        const dx = sampleX(t) - x;
        const d = slopeX(t);
        if (Math.abs(dx) < 1e-6 || Math.abs(d) < 1e-6) break;
        t -= dx / d;
      }
      t = Math.max(0, Math.min(1, t));
      return sampleY(t);
    };
  }

  // --- Explicit parametric power easings ---
  const easePowIn  = (p) => (t) => Math.pow(Math.max(0, Math.min(1, t)), p);
  const easePowOut = (p) => (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), p);
  const linearEase = () => (t) => t;

  // --- Explicit elastic overshoot curve (reaches +peakRatio then dips -dipRatio then settles 1.0) ---
  function elasticSettle(peakPos, peakOvershoot, dipPos, dipUndershoot) {
    return function (t) {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      if (t <= peakPos) {
        const u = t / peakPos;
        return (1 + peakOvershoot) * (1 - Math.pow(1 - u, 3));
      }
      if (t <= dipPos) {
        const u = (t - peakPos) / (dipPos - peakPos);
        const s = 0.5 - 0.5 * Math.cos(Math.PI * u);
        return (1 + peakOvershoot) + ((1 - dipUndershoot) - (1 + peakOvershoot)) * s;
      }
      const u = (t - dipPos) / (1 - dipPos);
      const s = 1 - Math.pow(1 - u, 2);
      return (1 - dipUndershoot) + dipUndershoot * s;
    };
  }

  // --- Scale factor from reference 720x1280 to target 1080x1920 ---
  const REF_W = 720;
  const REF_H = 1280;
  const WIDTH = 1080;
  const HEIGHT = 1920;
  const SX = WIDTH / REF_W;   // 1.5
  const SY = HEIGHT / REF_H;  // 1.5
  const FPS = 30;
  const REF_FPS = 30000 / 1001; // 29.970

  // --- Measured numeric style constants ---
  const STYLE = {
    meta: {
      name: "editorial-grid",
      refWidth: REF_W,
      refHeight: REF_H,
      refFps: REF_FPS,
      width: WIDTH,
      height: HEIGHT,
      fps: FPS,
      scaleX: SX,
      scaleY: SY,
      checkSceneDurationSec: 2.55, // Measured mean segment duration from M1..M7
      checkTotalDurationSec: 15.30, // 6 inspection scenes x 2.55s
    },

    // Section 2: Fixed background paper & geometric grid
    paper: {
      phase1Hex: "#FFFFFF",
      phase2Hex: "#DCDCDC",
      hardSwitchFrameRef: 75,
      hardSwitchSec: 2.502,
      gridSpacingXPctW: 0.0605,           // 43.6 / 720
      gridSpacingYPctH: 0.0324,           // 41.5 / 1280
      gridSpacingXPx: Math.round(WIDTH * 0.0605 * 10) / 10,  // 65.3 px
      gridSpacingYPx: Math.round(HEIGHT * 0.0324 * 10) / 10, // 62.2 px
      gridLineWidthPx: 1,
      gridLineContrastGreyLevels: 16.4,   // measured dip on 0..255
      gridLineAlphaOnWhite: 0.045,
      gridLineAlphaOnGrey: 0.075,         // ~16.4 / 220
      grainStdGreyLevels: 0.62,
      grainOpacity: 0.025,
      vignetteCornerDropPct: 0.011,       // 217.0 vs 219.5
      vignetteEdgeAlpha: 0.04,
      vignetteInnerStopPct: 68,
    },

    // Section 3: Typography & horizontal reveal rules (Arabic override: upright Semibold instead of thin italic)
    typography: {
      primaryFontFamily: "Source Arabic Sans",
      primaryFontWeight: 900,
      secondaryFontFamily: "Source Arabic Sans",
      secondaryFontStyle: "normal",
      secondaryFontWeight: 600,
      latinPrimaryFont: "Source Arabic Sans",
      maxWordsPerLine: 3,
      lineHeightTight: 0.96,
      lineHeightNormal: 1.08,
      textShadow: "none",
      // Explicit horizontal open parameters (from editorial-grid.md §3)
      openStartScaleX: 0.32,              // ~30-35% of final width
      openEndScaleX: 1.0,
      openDurationSec: 0.24,              // measured range 0.20-0.27s
      openDurationMinSec: 0.20,
      openDurationMaxSec: 0.27,
      opacitySnapSec: 0.10,               // 3 frames @ 30fps
      wordStaggerSec: 0.16,               // measured range 0.10-0.26s
      wordStaggerMinSec: 0.10,
      wordStaggerMaxSec: 0.26,
      lineStaggerSec: 0.23,               // measured M7: 0.20-0.27s
      dirBlurPeakStdX: 28,                // X-only directional blur
      dirBlurPeakFrac: 0.38,              // peak at ~35-40% of duration
      // Measured sizing ratios relative to 1080 width
      heroWordPx: 126,
      accentWordPx: 108,
      bodyWordPx: 74,
      labelWordPx: 54,
      counterPx: Math.round(95 * SY),     // 143 px (measured 95px @ 720p)
      safeMarginXPx: 96,
      titleTopPx: 290,
      // Contrast pair colors
      inkPrimaryHex: "#1A1A1A",
      inkSecondaryHex: "#9A9A9A",
      inkMutedHex: "#B0B0B0",
      // Arabic shaping & RTL enforcement
      arabicDirection: "rtl",
      arabicLetterSpacing: "0px",         // NEVER alter letter-spacing on connected Arabic
      arabicWordGapPx: 24,
    },

    // Section 4A: Physical/solid family
    physics: {
      // Container vertical grow from hairline (M1)
      container: {
        widthPctW: 0.726,                 // 523 / 720
        widthPx: Math.round(WIDTH * 0.726), // 784 px
        startHeightPx: Math.round(5 * SY),  // 8 px
        targetHeightPctH: 0.258,          // 330 / 1280
        targetHeightPx: Math.round(HEIGHT * 0.258), // 495 px
        growDurationSec: 0.60,            // 18 fr @ 29.97
        overshootRatio: 0.02,             // measured ~1-3% (333 vs 326)
        overshootPeakPx: Math.round(HEIGHT * 0.258 * 1.02),
        settleDurationSec: 0.14,
        borderRadiusPx: Math.round(68 * SX), // 102 px
        innerTextStartOffsetSec: 0.10,    // starts before card finishes growing
        innerTextRisePx: Math.round(64 * SY),
        exitZoomScale: 1.38,              // 522 -> 720
        exitZoomDurationSec: 0.22,        // measured 0.200-0.233s
        exitOverlapSec: 0.234,            // measured M1->M2 overlap
      },
      // Gravity drop sphere (M1)
      drop: {
        diameterPctW: 0.15,               // 108 / 720
        diameterPx: Math.round(WIDTH * 0.15), // 162 px
        dropDistancePctH: 0.179,          // 229.3 / 1280
        dropDistancePx: Math.round(HEIGHT * 0.179), // 344 px
        dropDurationSec: 0.267,           // 8 fr
        bounce1Ratio: 0.349,              // 80.1 / 229.3
        bounce1DurationSec: 0.30,
        bounce2Ratio: 0.134,              // 30.7 / 229.3
        bounce2DurationSec: 0.267,
        shadowBlurPx: 14,
        shadowMaxOpacity: 0.34,
        shadowMinScale: 0.62,
      },
      // Squash & stretch central body (M3)
      squash: {
        widthPctW: 0.50,                  // 360 / 720
        heightPctH: 0.266,                // 340 / 1280
        startAspectWOverH: 4.07,          // measured f=78
        midAspectWOverH: 1.90,            // measured f=80
        endAspectWOverH: 1.06,            // measured f=85
        startScaleX: 1.56,
        startScaleY: 0.38,
        midScaleX: 1.24,
        midScaleY: 0.72,
        reboundScaleX: 0.94,
        reboundScaleY: 1.07,
        durationSec: 0.30,                // 9 fr
        settleDriftYPx: Math.round(-42 * SY), // cy 652 -> 610
      },
      // Elastic radial growth + projectile impact wobble (M7)
      elasticPop: {
        startScale: 0.067,                // 13 / 195
        targetWidthPctW: 0.271,           // 195 / 720
        targetWidthPx: Math.round(WIDTH * 0.271), // 293 px
        targetHeightPx: Math.round(277 * SY),     // 416 px
        growToPeakSec: 0.70,              // f=470 -> f=491 (0.701s)
        overshootRatio: 0.289,            // +28.9% (250 vs 194)
        dipUndershootRatio: 0.108,        // -10.8% (174 vs 195)
        dipAtSec: 1.00,                   // f=470 -> f=500 (1.001s)
        settleTotalSec: 1.168,            // f=470 -> f=505 (1.168s)
        projectileDurationSec: 0.115,     // measured 0.10-0.13s (3-4 fr)
        projectileTravelPx: Math.round(240 * SX),
        projectileDirBlurX: 34,
        impactWobbleScaleDelta: 0.016,    // w: 197 -> 193 -> 195
        impactWobbleDeg: 2.8,
        impactWobbleSec: 0.22,
      },
    },

    // Section 4B: Graphic & numeric family (drawn linearly, ZERO bounce)
    graphic: {
      counter: {
        risePx: Math.round(162 * SY),     // 243 px (measured 162px @ 720p)
        riseDurationSec: 1.03,            // f=104 -> f=135
        countDurationSec: 1.60,           // measured ~1.6-1.7s
        startScale: 0.72,
        endScale: 1.0,
        finalWidthPctW: 0.51,             // 367 / 720
        haloBlurPx: 54,
        haloOpacity: 0.28,
      },
      bars: {
        widthPctW: 0.096,                 // 69 / 720
        widthPx: Math.round(WIDTH * 0.096), // 104 px
        gapPctW: 0.038,                   // 27.5 / 720
        gapPx: Math.round(WIDTH * 0.038), // 41 px
        relativeHeights: [0.428, 0.789, 0.566, 1.0], // 130, 240, 172, 304 / 304
        maxHeightPx: Math.round(304 * SY), // 456 px
        durationsSec: [0.534, 0.667, 0.634, 0.667],
        staggersSec: [0.0, 0.034, 0.100, 0.134], // f=295, 296, 298, 299
        baselineYPx: 1080,
      },
      framedBlocks: {
        count: 3,
        widthPx: Math.round(340 * SX),
        heightPx: Math.round(76 * SY),
        borderWidthPx: 3,
        dashPx: 10,
        gapPx: 8,
        cornerDotDiameterPx: 14,
        dotLeadSec: 0.067,                // 2 frames early @ 30fps
        enterScaleStart: 0.80,
        enterDurationSec: 0.16,
        staggersSec: [0.0, 0.734, 1.568], // measured 22fr then 25fr
      },
      // Stroke draw for rings/guides
      ring: {
        diameterPx: Math.round(360 * SX),
        strokeWidthPx: 4,
        dashPx: 14,
        gapPx: 14,
        drawDurationSec: 0.42,
      },
    },

    // Section 4C: Morphing & velocity-coupled blur family
    morph: {
      startFillRatio: 0.79,
      endFillRatio: 0.48,
      startDiameterPx: Math.round(171 * SX), // 257 px
      endSizePx: Math.round(237 * SX),       // 356 px
      slideInSec: 0.333,                     // f=190 -> f=200
      morphDurationSec: 0.667,               // f=206 -> f=226
      settleAtSec: 1.835,                    // f=190 -> f=245
      blurHighSpeedPxPerSec: 2150,           // measured 2068-2315 px/s
      blurPeakStdPx: 26,
      blurLowSpeedStdPx: 0,
    },

    // Section 7: Transitions & pacing
    transitions: {
      crossfadeCount: 0,
      whipExitDurationSec: 0.18,          // measured 0.13-0.24s
      whipExitDistancePx: 1450,
      finalHoldSec: 0.40,                 // measured 13 fr @ 29.97 (0.400-0.434s)
      enterMinSec: 0.30,
      enterMaxSec: 0.67,
    },

    // Section 5: Measured palette (single strong accent per scene on neutral paper!)
    palette: {
      paperWhite: "#FFFFFF",
      paperGrey: "#DCDCDC",
      inkDark: "#1A1A1A",
      inkMid: "#9A9A9A",
      inkSoft: "#B0B0B0",
      // Reference measured strong colors (swapped for brand palette in Stage 2/3!)
      accentPrimaryDark: "#240C9D",
      accentHeroWord: "#2700A3",
      accentSphere: "#BCDF6C",
      accentCornerTint: "#DFF8AA",
      accentWarmCounter: "#E99F32",
      accentMorph: "#8017C4",
      accentBars: [
        ["#60C1C1", "#40819A"],
        ["#796BCA", "#4A3BA6"],
        ["#E17497", "#B0457D"],
        ["#EEA446", "#E05339"],
      ],
      accentRadialEnd: "#A0292D",
      accentWordEnd: "#2F5971",
    },

    // Section 6: Measured audio & rhythm targets (with safe peak cap)
    audio: {
      sampleRate: 48000,
      targetLufs: -14.0,
      refMeasuredLufs: -13.2,
      refMeasuredLra: 3.2,
      refMeasuredTruePeakDbtp: 2.2,
      safeMaxTruePeakDbtp: -1.0,
      medianBeatIoiSec: 0.230,            // 60 onsets / 17.9s
      onsetsPer10Sec: 33.5,
      silenceGapsRefSec: [
        [0.870, 1.010],
        [9.420, 9.640],
        [12.030, 12.190],
        [12.770, 12.870],
        [15.400, 15.690],
      ],
      tailSilenceSec: 0.440,
      spectralPct: { sub: 27.2, low: 14.1, lowMid: 42.8, mid: 12.2, high: 3.2 },
    },

    // Explicit parametric easing functions (ZERO GSAP default string names!)
    easings: {
      linear: linearEase(),
      textOpen: cubicBezier(0.16, 1.0, 0.30, 1.0),
      cardGrow: cubicBezier(0.12, 0.96, 0.24, 1.0),
      gravityIn: easePowIn(2.0),
      reboundOut: easePowOut(2.0),
      whipIn: easePowIn(3.0),
      graphicOut: cubicBezier(0.22, 1.0, 0.36, 1.0),
      counterOut: cubicBezier(0.10, 0.90, 0.20, 1.0),
      morphInOut: cubicBezier(0.45, 0.0, 0.55, 1.0),
      velocityBlurCurve: cubicBezier(0.20, 0.0, 0.35, 1.0),
      elasticPop: elasticSettle(0.60, 0.289, 0.856, 0.108), // exact +28.9% peak, -10.8% dip
      zoomTransition: cubicBezier(0.42, 0.0, 0.58, 1.0),
    },
  };

  global.STYLE = STYLE;
})(window);
