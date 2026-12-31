# صيغة حزمة الستايل

الحزمة مجلد واحد يحمل كل ما يحتاجه تنفيذ جديد ليعمل بلا رجوع إلى محادثة: الستايل المقاس، ثوابته، مسرح الرندر، مكتبة الحركة، الخطوط، والأصول.

## `pack.json`

```jsonc
{
  "formatVersion": 1,
  "id": "bariq-glossy",
  "name": "حزمة ستايل «بارِق» — gloss3d",
  "version": "1.0.0",
  "createdAt": "2026-12-31T14:02:00.000Z",
  "style": {
    "name": "bariq-glossy",
    "specPath": "styles/bariq-glossy.md",          // الملف المقاس (٧ أقسام)
    "constantsPath": "styles/bariq-glossy.constants.js" // كل رقم حركي ولوني
  },
  "canvas": { "width": 1080, "height": 1920, "fps": 30 },
  "engine": {
    "stagePath": "engine/page.html",   // المسرح
    "renderPath": "engine/render.mjs", // رندر حتمي إطاراً بإطار
    "audioPath": "engine/build_audio.py",
    "motionLibPath": "engine/lib/motion-lib.js" // اختياري
  },
  "mounts": [{ "source": "styles", "target": "engine/styles" }],
  "fonts": ["fonts/Source Arabic Sans-Bold.otf"],
  "assets": { "sfx": ["assets/sfx/pop.mp3"], "brand": [], "audio": [] },
  "examples": ["engine/reference/scenes.js"]
}
```

## التركيبات (mounts)

بعض الحزم كُتبت يدوياً ومسرحها يشير إلى مجلدات بمسارات لا تطابق موضعها الحقيقي: `page.html` في `engine/` يطلب `styles/…` بينما `styles/` في جذر الحزمة. البيان يسجّل ذلك كتركيب، والمحرك ينشئ رابطاً رمزياً في مجلد التشغيل:

```
work/run/engine/styles -> work/run/styles
```

فلا تُنسخ الحزمة ولا تُعدّل عند كل رندر، وتبقى الحزمة الأصلية كما هي. الاستيراد يكتشف التركيب تلقائياً بمقارنة مراجع `src`/`href` في المسرح بمواقع الملفات.

## التثبيت

- **حزمة فيها `pack.json`**: تُقرأ كما هي.
- **حزمة بلا `pack.json`** (الحزم الموجودة فعلاً): يُستنتج التخطيط من الملفات التي تفرضها المهارة — `styles/*.md`، `styles/*.constants.js`، `engine/page.html`، `engine/render.mjs`، `engine/build_audio.py` — ويُكتب `pack.json` مرة واحدة داخل الحزمة المثبتة.
- بعد التثبيت يُكتب `pack-manifest.md`: جدول الملفات وأحجامها، كما تطلب المهارة (§٠-٢).

## التحقق

يُرفض التثبيت إن نقص ملف أساسي. تُعرض الملاحظات في بطاقة الحزمة بدل إخفائها:

| الرمز | المعنى |
| :--- | :--- |
| `pack.missing-file` | ملف مذكور في البيان غير موجود |
| `pack.missing-field` | حقل إلزامي فارغ |
| `pack.canvas` | مقاس أو معدل إطارات غير صالح |
| `pack.detect.*` | التخطيط لم يُقرأ: ملف مفقود من الحزمة |

## أمثلة حقيقية

| الحزمة | المسرح | التركيب المكتشف | ملاحظة |
| :--- | :--- | :--- | :--- |
| `editorial-grid` (ماليو) | `engine/page.html` | لا شيء | مراجع `../styles/` صحيحة أصلاً |
| `bariq-glossy` (بارِق) | `engine/page.html` | `styles → engine/styles` | المسرح يطلب `styles/` من داخل `engine/` |

هذان الملفان هما اختبار الصيغة: إن لم تُثبَّت الحزمتان وتُقرأ أصولهما كما هي، فالصيغة لم تُثبت بعد.
