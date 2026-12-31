#!/data/data/com.termux/files/usr/bin/bash
# ميديان ستوديو على الجوال — نسخة محلية كاملة داخل Ubuntu يعمل عبر proot.
#
# لماذا Ubuntu داخل Termux: Chromium في Termux المباشر غير موثوق، وداخل proot
# يعمل كأي حاسب، ويشارك الشبكة نفسها فتُفتح الواجهة على localhost من متصفح الجوال.
#
# التشغيل من داخل المستودع المنسوخ:  bash termux/install.sh
set -euo pipefail

REPO="${REPO:-https://github.com/mediantechsol/median-studio.git}"
# Debian، لا Ubuntu: في Ubuntu صار chromium حزمة snap، و snap لا يعمل داخل proot.
# Debian يوزّع chromium كحزمة عادية، وهو المسار المثبت.
DISTRO="${DISTRO:-debian}"
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }

# فحص الشبكة أولاً: أغلب فشل التثبيت على الجوال ليس في الحزم بل في DNS.
# نفشل هنا برسالة عربية واضحة بدل أن يفشل apt بعد دقيقتين برسالة إنجليزية غامضة.
say "٠/٢ فحص الشبكة"
# لا نعتمد على أداة قد لا تكون مثبتة: نفحص فقط إن وُجدت أداة تستطيع الفحص،
# وإلا نترك apt يقول كلمته بدل أن نمنع تثبيتاً سليماً برسالة خاطئة.
dns_broken=0
if command -v getent >/dev/null 2>&1; then
  getent hosts github.com >/dev/null 2>&1 || dns_broken=1
elif command -v ping >/dev/null 2>&1; then
  ping -c 1 -W 3 github.com >/dev/null 2>&1 || dns_broken=1
fi
if [ "$dns_broken" = "1" ]; then
  cat >&2 <<'DNS_ERR'
تعذّر الوصول إلى github.com: الشبكة على الجوال لا تحلّ الأسماء (DNS).

جرّب بالترتيب:
  ١. افتح المتصفح وتأكد أن الإنترنت يعمل فعلاً، وبدّل بين Wi-Fi وبيانات الجوال.
  ٢. اكتب خادم أسماء عاماً:
       echo "nameserver 8.8.8.8" > $PREFIX/etc/resolv.conf
       echo "nameserver 1.1.1.1" >> $PREFIX/etc/resolv.conf
  ٣. أعد المحاولة:  bash termux/install.sh

لو كان الخادم داخل شبكة تمنع 8.8.8.8، جرّب DNS الراوتر أو شبكة أخرى.
DNS_ERR
  exit 1
fi

say "١/٢ تجهيز Termux"
pkg update -y
pkg install -y proot-distro

say "٢/٢ تجهيز Ubuntu: Node و Chromium و ffmpeg والخطوط، ثم نسخ المشروع وتثبيت اعتمادياته"
if ! proot-distro list --installed | grep -q "^${DISTRO}"; then
  proot-distro install "${DISTRO}"
fi

INNER=$(cat <<INNER_EOF
set -e
export DEBIAN_FRONTEND=noninteractive
for attempt in 1 2 3; do apt-get update -y && break || { echo "APT_RETRY \$attempt"; sleep 5; }; done
apt-get install -y --no-install-recommends \
  git ca-certificates curl gnupg ffmpeg chromium \
  fonts-noto-core fonts-noto-color-emoji
# Node 22 كما يعلن المشروع. لو تعذّر المصدر الخارجي، نكتفي بنسخة Debian.
if ! command -v node >/dev/null 2>&1 || [ "\$(node -v | sed 's/v\\([0-9]*\\).*/\\1/')" -lt 20 ]; then
  ( curl -fsSL --retry 3 https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs ) \
    || { apt-get install -y nodejs npm; echo "NODE_FALLBACK: \$(node -v)"; }
fi
node -v
# المسار الذي يستخدمه عامل الرندر.
if [ ! -x /usr/bin/chromium ] && [ -x /usr/bin/chromium-browser ]; then
  ln -sf /usr/bin/chromium-browser /usr/bin/chromium
fi
test -x /usr/bin/chromium || { echo "CHROMIUM_MISSING"; exit 3; }
cd "\$HOME"
if [ -d median-studio/.git ]; then
  git -C median-studio pull --ff-only
else
  for attempt in 1 2 3; do git clone --depth 1 ${REPO} median-studio && break || { echo "CLONE_RETRY \$attempt"; sleep 5; }; done
fi
cd median-studio
npm ci --no-audit --no-fund
[ -f .env ] || cp termux/env.example .env
echo "INSTALLED: \$HOME/median-studio"
INNER_EOF
)
proot-distro login "${DISTRO}" -- bash -lc "${INNER}"

cat <<'DONE'

تم التثبيت.

للتشغيل:
  proot-distro login debian -- bash -lc 'cd ~/median-studio && npm run start:local'

ثم من متصفح الجوال:
  http://localhost:8787

الفيلم يُكتب في:
  ~/median-studio/.data/renders
DONE
