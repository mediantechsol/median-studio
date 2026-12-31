/**
 * scenes.constants.js — S01..S07 execution data, transcribed from the approved
 * director sheet (scripts/malio-stage2-director-sheet.md, §1.b palette, §5 scene map).
 * Copy follows the sheet's §4 corrections: [00] "وتجلس تطالع", [01] "استلمت دفعة",
 * [03] "بس الفلوس اختفت" (approved).
 */
(function (global) {
  "use strict";

  global.BRAND = {
    paperWhite: "#FFFFFF",
    paperGrey:  "#DCDCDC",
    ink:        "#1A1A1A",
    inkSoft:    "#9A9A9A",
    inkMuted:   "#B0B0B0",
    purple:     "#6B21A8",   // logo purple - primary strong colour
    mascot:     "#8366F2",   // mascot purple
    lavender:   "#B9A6F5",
    charcoal:   "#2C2933",   // pain scenes
    white:      "#FFFFFF"
  };

  const F = { black: 900, semibold: 600, medium: 500 };

  global.SCENE_CFG = {
    fps: 30,
    durationSec: 17.45,        // S01..S07 ; sheet hard cut S07 -> S08 at 17.45
    wordGapRatio: 0.16,
    textOpenDur: 0.24,
    blurPeak: 28,              // sheet §1.c: directional blur X=28, Y=0

    // S01 0.00-2.85  (#FFFFFF)
    s01: {
      card: { left: 148, top: 700, w: 784, h: 495, radius: 102, growAt: 0.00 },
      lines: [
        { id: "s1l1", top: 118, width: 784, size: 74,  weight: F.semibold, color: "white",
          words: ["آخر", "الليل"], times: [0.00, 0.44] },
        { id: "s1l2", top: 232, width: 784, size: 126, weight: F.black, color: "white",
          words: ["تفتح", "محفظتك"], times: [1.04, 1.88] }
      ],
      dot: { d: 162, color: "lavender", at: 0.20, startTop: 330 },
      exitZoomAt: 2.62, exitZoom: 1.38, exitZoomDur: 0.22,
      exitSlideAt: 2.84, exitSlideDur: 0.18
    },

    // S02 2.62-5.06  (#FFFFFF)
    s02: {
      lines: [
        { id: "s2l1", top: 330, size: 126, weight: F.black, color: "ink",
          words: ["وتجلس", "تطالع"], times: [2.68, 3.38] },
        { id: "s2l2", top: 500, size: 74, weight: F.semibold, color: "inkSoft",
          words: ["فيها", "شوية"], times: [3.84, 4.10] }
      ],
      arc: { size: 620, top: 780, strokeW: 4, dash: 14, gap: 14, color: "purple", at: 3.20, dur: 0.42 },
      exitAt: 4.88
    },

    // S03 5.06-8.90  (#FFFFFF)
    s03: {
      lines: [
        { id: "s3l0", top: 280, size: 54,  weight: F.semibold, color: "inkSoft",
          words: ["قبل", "كم", "يوم"], times: [4.98, 5.26, 5.48] },
        { id: "s3l1", top: 372, size: 126, weight: F.black, color: "ink",
          words: ["دفعة", "بالسعودي"], times: [6.04, 6.40] },
        { id: "s3l2", top: 512, size: 126, weight: F.black, color: "ink",
          words: ["ومبلغ", "بالدولار"], times: [7.00, 8.12] }
      ],
      bars: { baselineY: 1120, w: 104, gap: 41,
              items: [ { color: "purple", h: 300, at: 6.04, dur: 0.534 },
                       { color: "inkSoft", h: 470, at: 8.12, dur: 0.667 } ] },
      exitAt: 8.72
    },

    // S04 8.90-10.45  (#FFFFFF)
    s04: {
      lines: [
        { id: "s4l1", top: 340, size: 126, weight: F.black, color: "ink",
          words: ["وشوية", "كاش"], times: [8.80, 9.36] },
        { id: "s4l2", top: 510, size: 74, weight: F.semibold, color: "inkSoft",
          words: ["باليمني"], times: [9.70] }
      ],
      badge: { d: 240, color: "mascot", label: "YER", at: 9.09, top: 800 },
      exitAt: 10.27
    },

    // S05 10.45-13.33  (#FFFFFF -> hard switch at 13.33)
    s05: {
      lines: [
        { id: "s5l1", top: 300, size: 74,  weight: F.semibold, color: "inkSoft",
          words: ["يعني", "المفروض"], times: [10.56, 10.76] },
        { id: "s5l2", top: 388, size: 126, weight: F.black, color: "ink",
          words: ["الوضع", "تمام"], times: [11.20, 11.44] },
        { id: "s5l3", top: 560, size: 126, weight: F.black, color: "purple",
          words: ["صح؟"], times: [11.90] }
      ],
      ring: { around: "تمام", radiusFactor: 1.0, strokeW: 4, color: "purple", at: 11.44, dur: 0.42 },
      hardSwitchAt: 13.33
    },

    // S06 13.33-15.30  (#DCDCDC)
    s06: {
      lines: [
        { id: "s6l1", top: 760, size: 126, weight: F.black, color: "ink",
          words: ["بس", "الفلوس"], times: [13.24, 14.12] },
        { id: "s6l2", top: 920, size: 126, weight: F.black, color: "charcoal",
          words: ["اختفت"], times: [14.40] }
      ],
      blob: { cx: 540, cy: 470, r: 210, color: "charcoal", squashAt: 13.33,
              morphAt: 14.40, morphDur: 0.667, fillStart: 0.79, fillEnd: 0.48 },
      exitAt: 15.12
    },

    // S07 15.30-17.45  (#DCDCDC)
    s07: {
      lines: [
        { id: "s7l1", top: 300, size: 126, weight: F.black, color: "ink",
          words: ["مو", "عشان", "اشتريت"], times: [14.96, 15.58, 15.84] },
        { id: "s7l2", top: 470, size: 126, weight: F.black, color: "ink",
          words: ["شيء", "كبير"], times: [16.20, 16.40] },
        { id: "s7l3", top: 1120, size: 126, weight: F.black, color: "charcoal",
          words: ["لا"], times: [16.74] }
      ],
      block: { left: 240, top: 700, w: 600, h: 300, color: "inkSoft", squashAt: 15.30 },
      strike: { color: "charcoal", strokeW: 6, at: 16.62, dur: 0.20 },
      endAt: 17.45
    },

    // SFX cues exactly as the sheet lists them (file, time, dB under the VO)
    sfx: [
      { file: "whoosh.mp3",       at: 0.00, db: -14, cut: 0.45 },
      { file: "pop.mp3",          at: 0.47, db: -15, cut: 0.30 },
      { file: "key-press.mp3",    at: 2.68, db: -16 },
      { file: "key-press.mp3",    at: 3.38, db: -16 },
      { file: "whoosh-short.mp3", at: 4.88, db: -13 },
      { file: "click-soft.mp3",   at: 6.40, db: -15 },
      { file: "click-soft.mp3",   at: 8.12, db: -15 },
      { file: "whoosh-short.mp3", at: 8.72, db: -14 },
      { file: "pop.mp3",          at: 9.36, db: -14 },
      { file: "whoosh-short.mp3", at: 10.27, db: -14 },
      { file: "click-soft.mp3",   at: 11.44, db: -15 },
      { file: "impact-bass-1.mp3",at: 13.33, db: -12, cut: 0.90 },
      { file: "whoosh-short.mp3", at: 15.12, db: -14 },
      { file: "click.mp3",        at: 16.74, db: -14 }
    ]
  };
})(window);
