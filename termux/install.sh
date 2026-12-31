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
apt-get update -y
apt-get install -y --no-install-recommends \
  git ca-certificates curl gnupg ffmpeg chromium \
  fonts-noto-core fonts-noto-color-emoji
# Node 22 كما يعلن المشروع. لو تعذّر المصدر الخارجي، نكتفي بنسخة Debian.
if ! command -v node >/dev/null 2>&1 || [ "\$(node -v | sed 's/v\\([0-9]*\\).*/\\1/')" -lt 20 ]; then
  ( curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs ) \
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
  git clone --depth 1 ${REPO} median-studio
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
