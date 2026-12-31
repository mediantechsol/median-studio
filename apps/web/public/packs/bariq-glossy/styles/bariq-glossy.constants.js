/**
 * bariq-glossy.constants.js — single source of truth for the `gloss3d` style.
 * Every value measured from references/bariq-ref.mp4 (234x416, 30fps, 25.09s)
 * or declared as a judgment call in styles/bariq-glossy.md §8.
 * No motion literal may live outside this file.
 */
(function (global) {
  "use strict";

  const bez = (x1, y1, x2, y2) => {
    const sx = (t) => ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
    const sy = (t) => ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
    const dx = (t) => 3 * (1 - 3 * x2 + 3 * x1) * t * t + 2 * (3 * x2 - 6 * x1) * t + 3 * x1;
    return (x) => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) { const d = sx(t) - x, s = dx(t); if (Math.abs(d) < 1e-6 || Math.abs(s) < 1e-6) break; t -= d / s; }
      return sy(Math.max(0, Math.min(1, t)));
    };
  };

  global.STYLE = {
    meta: {
      name: "gloss3d",
      refWidth: 234, refHeight: 416, refFps: 30, refDurationSec: 25.09,
      width: 1080, height: 1920, fps: 30,
      scaleX: 1080 / 234, scaleY: 1920 / 416
    },

    // §2 backgrounds: three states only
    bg: {
      white: "#FFFFFF",
      dark: "#180848",
      darkGlow: "#301878",
      lavender: "#C8B8E8",
      lavenderLight: "#D8C0F0",
      noGrid: true,
      vignetteAlpha: 0,
      glowRadiusPct: 0.62,       // radial glow on dark scenes
      glowOpacity: 0.55
    },

    // §3 typography
    type: {
      fontFamily: "Source Arabic Sans",
      heroWeight: 900,
      subWeight: 600,
      heroInkPctH: 0.113,        // measured cap height 47/416
      subInkPctH: 0.029,         // measured 12/416
      heroPx: 216,               // = 0.113 * 1920 / 0.98 cap ratio, rounded
      accentPx: 168,
      subPx: 62,
      labelPx: 48,
      lineHeight: 1.02,
      maxLines: 2,
      letterSpacing: "0px",
      inkOnWhite: "#1A1030",
      inkOnDark: "#FFFFFF",
      entrySecMin: 0.10,         // measured 3-4 frames
      entrySecMax: 0.15,
      entryRisePx: 26,           // small rise, declared (not measurable at this resolution)
      exitFadeSec: 0.12
    },

    // §5 palette
    palette: {
      paper: "#FFFFFF",
      dark: "#180848",
      glow: "#301878",
      purple: "#4028A8",
      purpleLight: "#5038B0",
      lavender: "#C8B8E8",
      lavenderLight: "#D8C0F0",
      red: "#C80808",
      ink: "#1A1030"
    },

    // §4 physics families
    physics: {
      // [جسم] glossy 3D object
      object: {
        growSecMin: 0.35, growSecMax: 0.50,
        overshootRatio: 0.06,
        settleSec: 0.16,
        lifeCycleSec: 1.30,      // measured 385->1520->134 over ~1.3s
        specularSweepSec: 0.45,
        specularOpacity: 0.55,
        shadowOffsetPctH: 0.06,
        shadowOpacity: 0.18,
        shadowBlurPx: 48
      },
      // [كارت] floating perspective cards
      card: {
        enterSec: 0.22,
        enterScaleFrom: 0.86,
        staggerSec: 0.08,
        spreadSec: 0.60,         // measured motion burst 12.00-12.60
        perspectivePx: 1400,
        rotateDegMax: 14,
        shadowOpacity: 0.16
      },
      // [تسمية] pill labels
      pill: {
        enterSec: 0.18,
        enterScaleFrom: 0.90,
        heightPx: 96,
        radiusPx: 48,
        padXPx: 44
      },
      // sparkle
      sparkle: {
        enterSec: 0.20,
        scaleFrom: 0.60,
        rotateDeg: 15
      },
      // underline rule
      underline: {
        drawSec: 0.30,
        heightPx: 6
      }
    },

    // §7 transitions
    transitions: {
      hardCutCountRef: 3,
      dissolveSec: 0.37,         // measured 6.43 -> 6.80
      dimRampSec: 0.23,          // measured 7.77 -> 8.00
      dimRampStepsPerFrame: 14,
      noBlackFrames: true,
      finalHoldSec: 2.50
    },

    // §6 audio (reference measurements; production targets come from the skill)
    audio: {
      refRmsDb: -14.7,
      refOnsetsPer10s: 1.2,
      refSilences: 0,
      refTailFadeSec: 2.50,
      targetLufs: -14.0,
      maxTruePeakDbtp: -1.0,
      sfxUnderVoDb: [-18, -10],
      musicUnderVoDb: [-20, -18]
    },

    easings: {
      objectGrow: bez(0.16, 1.0, 0.30, 1.0),
      cardIn: bez(0.22, 1.0, 0.36, 1.0),
      spread: bez(0.10, 0.90, 0.20, 1.0),
      textIn: bez(0.33, 0.0, 0.20, 1.0),
      linear: (t) => t
    }
  };
})(window);
