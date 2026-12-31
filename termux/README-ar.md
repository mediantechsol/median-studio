# ميديان ستوديو على جوالك (Termux)

النسخة الكاملة تعمل على الجوال: توليد المشاهد بالذكاء الاصطناعي، الرسم، والترميز، بلا GitHub ولا سحابة.

## التثبيت — ثلاثة أوامر

```bash
pkg install -y git
git clone --depth 1 https://github.com/mediantechsol/median-studio.git
bash median-studio/termux/install.sh
```

`install.sh` يثبّت Debian داخل Termux (عبر proot)، ويضع فيه Node و Chromium و ffmpeg والخطوط العربية، ثم ينسخ المشروع داخل Debian ويثبّت اعتمادياته. المستودع عام، فلا يحتاج حساباً ولا مفتاحاً.

## التشغيل — أمر واحد

```bash
proot-distro login debian -- bash -lc 'cd ~/median-studio && npm run start:local'
```

ثم افتح من متصفح الجوال: `http://localhost:8787`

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
- لا تُغلق التطبيق أثناء الرندر؛ العملية تعمل داخل Debian وليست خدمة خلفية.
- مساحة الفيلم: فيلم دقيقتين 1080×1920 يقارب ٣–٥ ميجابايت.
