#!/data/data/com.termux/files/usr/bin/bash
# ميديان ستوديو على الجوال — التثبيت بأمر واحد.
#
# الفكرة: كل ما يحتاجه الرندر (Node، Chromium، ffmpeg) يُثبَّت داخل Ubuntu
# يعمل عبر proot داخل Termux. Termux نفسه لا يشغّل Chromium بشكل موثوق،
# لكن Ubuntu داخله يشغّله كأي حاسب، ويشارك الشبكة نفسها فتُفتح الواجهة على
# localhost من متصفح الجوال.
#
# التشغيل:  bash termux/install.sh
set -euo pipefail

REPO="${REPO:-https://github.com/mediantechsol/median-studio.git}"
DISTRO="${DISTRO:-ubuntu}"
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }

say "١/٣ تجهيز Termux"
pkg update -y
pkg install -y proot-distro

say "٢/٣ تجهيز Ubuntu (Node + Chromium + ffmpeg + خطوط عربية)"
if ! proot-distro list --installed | grep -q "^${DISTRO}"; then
  proot-distro install "${DISTRO}"
fi
proot-distro login "${DISTRO}" -- bash -lc '
  set -e
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y --no-install-recommends \
    nodejs npm git ffmpeg chromium ca-certificates \
    fonts-noto-core fonts-noto-color-emoji
'

say "٣/٣ نسخ المشروع وتثبيت اعتمادياته"
proot-distro login "${DISTRO}" -- bash -lc "
  set -e
  cd \$HOME
  if [ -d median-studio/.git ]; then
    git -C median-studio pull --ff-only
  else
    git clone --depth 1 ${REPO} median-studio
  fi
  cd median-studio
  npm ci --no-audit --no-fund
  [ -f .env ] || cp termux/env.example .env
"

say "تم التثبيت."
cat <<'DONE'

للتشغيل (أمر واحد):
  proot-distro login ubuntu -- bash -lc 'cd ~/median-studio && npm run start:local'

ثم افتح من متصفح الجوال:
  http://localhost:8787

الفيلم يُكتب في:
  ~/median-studio/.data/renders   (داخل Ubuntu)
DONE
