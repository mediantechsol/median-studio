# ميديان ستوديو على جوالك (Termux)

النسخة الكاملة تعمل على الجوال: توليد المشاهد بالذكاء الاصطناعي، الرسم، والترميز، بلا GitHub ولا سحابة.

## التثبيت — المسار المفضّل (Termux أصلي، بلا نظام كامل)

```bash
pkg install -y curl
curl -fsSL -o install-native.sh https://raw.githubusercontent.com/mediantechsol/median-studio/main/termux/install-native.sh && bash install-native.sh
```

يثبّت Node و ffmpeg و Chromium من مستودعات Termux نفسها (x11-repo)، ثم ينزّل المشروع كحزمة قابلة للاستكمال ويثبّت اعتمادياته. لا proot ولا توزيعة.

التشغيل:
```bash
cd ~/median-studio && npm run start:local
```
ثم من متصفح الجوال: `http://localhost:8787`

## بديل: Debian داخل proot

لو تعذّر Chromium الأصلي على جهازك:

```bash
curl -fsSL -o install.sh https://raw.githubusercontent.com/mediantechsol/median-studio/main/termux/install.sh && bash install.sh
proot-distro login debian -- bash -lc 'cd ~/median-studio && npm run start:local'
```

## أول مرة فقط

- **المفتاح**: الإعدادات ← النماذج ← «مفتاح خاص (اختياري)» — أو ضع `GEMINI_API_KEY` في `~/median-studio/.env`. مفتاح مجاني من AI Studio.
- **المشاريع**: لو ضبطت `DATABASE_URL` في `.env` ستجد نفس مشاريعك السحابية على الجوال. بدونها يبدأ الاستوديو فارغاً ويحفظ كل شيء على الجهاز.

## أين الفيلم

```
~/median-studio/.data/renders/<renderId>.mp4
```

وفي الواجهة: تبويب «الرندر» ← «ارندر على هذا الجهاز» ← «نزّل الفيلم».

## لو فشل التثبيت في أول خطوة

أغلب ذلك DNS على الجوال، لا مشكلة في المشروع. الأعراض: `apt` يقول "No address associated with hostname" أو `git` يقول "Could not resolve host".

```bash
echo "nameserver 8.8.8.8" > $PREFIX/etc/resolv.conf
echo "nameserver 1.1.1.1" >> $PREFIX/etc/resolv.conf
```

ثم أعد المحاولة. وبدّل بين Wi-Fi وبيانات الجوال قبل ذلك لو أمكن.

## لو كان Termux نفسه قديماً

بعض نسخ Termux القديمة تشير إلى `termux.net` وهو مستضيف متقاعد، وتكتب `8.8.8.8` وحدها في `resolv.conf`. السكربتات هنا تصلح المرآة وخوادم الأسماء تلقائياً، فإن أردت ترقية Termux نفسها:

- آخر نسخة مستقرة: v0.118.3، وملف جهاز arm64 هو
  `https://github.com/termux/termux-app/releases/download/v0.118.3/termux-app_v0.118.3%2Bgithub-debug_arm64-v8a.apk`
  (٣٣.٥ ميجابايت، ويقبل الاستكمال).
- الترقية فوق نسخة موجودة تعمل فقط لو كانت موقّعة بالمفتاح نفسه. نسخة F-Droid موقّعة بمفتاح مختلف، وسيُرفض التثبيت فوقها («لم يتم تثبيت التطبيق») وتحتاج إزالة أولاً — الإزالة تمسح مجلد Termux الخاص فقط، وليس ملفاتك في الذاكرة المشتركة.
- الترقية لا تُغيّر سلوك DNS في Termux (المشروع أغلق ذلك كـ«لن يُصلح»)، فالإصلاح يبقى في `resolv.conf` كما يفعل السكربت.

## الرندر في الخلفية

`npm run start:local` يأخذ wakelock تلقائياً إن كان `termux-wake-lock` موجوداً، فيكمل الرندر ولو طفيت الشاشة. لكن أندرويد ١٢+ فيه قاتل عمليات خفي (phantom process killer) قد يقتل node/Chrome/ffmpeg عند ضغط الذاكرة، حتى مع wakelock. لذلك: خلّ تيرمكس في الخلفية بلا سحب من قائمة التطبيقات، وأبقِ إشعار wakelock ظاهراً، ولا تشغّل تطبيقات ثقيلة أثناء رندر طويل. وإن تكرر القتل، يُعطَّل من حاسوب بأمر adb:

```
adb shell settings put global settings_enable_monitor_phantom_procs false
```

## التحديث (تثبيت من tarball، بلا git)

التثبيت من الأرشيف، فما فيه `.git` و`git pull` ما يشتغل. التحديث:

```
cd ~/median-studio
npm run update
npm run start:local
```

`npm run update` ينزّل `main` من GitHub ويفكّه فوق التثبيت، ولا يمس `.env` ولا `.data/` (مشاريعك وورقاتك ورندراتك) ولا حزمك التي أنشأتها في `packs/`. ويعمل `npm install` فقط إذا تغيّر ملف الاعتماديات. و`start:local` يبني الواجهة من نفسه إذا تغيّرت مصادرها.

أول مرة فقط، قبل أن يوجد الأمر: نفّذ الأسطر الثلاثة يدوياً:

```
cd ~/median-studio
curl -fL -o /tmp/ms.tar.gz https://codeload.github.com/mediantechsol/median-studio/tar.gz/refs/heads/main
tar -xzf /tmp/ms.tar.gz -C ~/median-studio --strip-components=1
npm run start:local
```

## ما ثبت عملياً على جهاز حقيقي

أول تثبيت ناجح كامل (1 يناير 2027، جهاز arm64، Android 14، Termux v0.118.3 من GitHub):

- التثبيت انتهى وطبع `CHROME_PATH=/data/data/com.termux/files/usr/lib/chromium/headless_shell`.
- `npm run start:local` بنى الواجهة وخدمها على `http://localhost:8787`.
- تفريغ صوتي حقيقي، ورقة إخراج، ثم رندر ١٥ ثانية 720×1280 بـh264+aac على الجهاز نفسه.

ثلاث عقبات حقيقية واجهناها، وكلها صارت معالجة في السكربت:

1. **مرآة ميتة**: نسخة Google Play تستخدم `termux.net`، وهو مستضيف متقاعد يرد بصفحة فارغة. الحل: نسخة GitHub، والسكربت يفحص المرآة ويحوّلها.
2. **libc++ أقدم من node**: الحزمة الأساسية في Termux تأتي أقدم من `nodejs-lts`، فيفشل ربط node برسالة `CANNOT LINK EXECUTABLE node ... __hash_memory`. الحل: `pkg upgrade -y` كامل قبل أي تثبيت — وهذا آخر ما كان يمنع التثبيت.
3. **DNS**: الشبكات التي تحجب 8.8.8.8 تحتاج خوادم أندرويد نفسها. السكربت يكتبها تلقائياً ويختبر عبر TCP لا ICMP.

## ملاحظات صريحة

- الرندر على الجوال أبطأ من السحابة: ١٠٠ ثانية فيلم قد تأخذ عشر دقائق أو أكثر على جهاز متوسط.
- لا تُغلق التطبيق أثناء الرندر؛ خذ قفل استيقاظ أولاً: `termux-wake-lock` (السكربت يأخذه تلقائياً).
- مساحة الفيلم: فيلم دقيقتين 1080×1920 يقارب ٣–٥ ميجابايت.
