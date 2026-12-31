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

## ملاحظات صريحة

- الرندر على الجوال أبطأ من السحابة: ١٠٠ ثانية فيلم قد تأخذ عشر دقائق أو أكثر على جهاز متوسط.
- لا تُغلق التطبيق أثناء الرندر؛ خذ قفل استيقاظ أولاً: `termux-wake-lock` (السكربت يأخذه تلقائياً).
- مساحة الفيلم: فيلم دقيقتين 1080×1920 يقارب ٣–٥ ميجابايت.
