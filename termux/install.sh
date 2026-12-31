#!/data/data/com.termux/files/usr/bin/bash
# ميديان ستوديو على الجوال — نسخة محلية كاملة داخل Debian يعمل عبر proot.
#
# لماذا Debian: في Ubuntu صار chromium حزمة snap، و snap لا يعمل داخل proot.
# لماذا proot أصلاً: Chromium في Termux المباشر غير موثوق، وداخل proot يعمل
# كأي حاسب، ويشارك الشبكة نفسها فتُفتح الواجهة على localhost من متصفح الجوال.
#
# لماذا حزمة tar وليس git clone: اتصال الجوال المتقطع يقتل الاستنساخ في منتصفه
# ويعيده من الصفر. التنزيل بـcurl يكمل من حيث توقف (-C -).
set -euo pipefail

DISTRO="${DISTRO:-debian}"
SRC="${SRC:-https://codeload.github.com/mediantechsol/median-studio/tar.gz/refs/heads/main}"
REPO="${REPO:-https://github.com/mediantechsol/median-studio.git}"
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }

say "٠/٣ فحص الشبكة"
# لا نعتمد على أداة قد لا تكون مثبتة: نفحص فقط إن وُجدت أداة تستطيع الفحص،
# وإلا نترك apt يقول كلمته بدل أن نمنع تثبيتاً سليماً برسالة خاطئة.
dns_broken=0
if command -v getent >/dev/null 2>&1; then
  getent hosts github.com >/dev/null 2>&1 || dns_broken=1
elif command -v ping >/dev/null 2>&1; then
  ping -c 1 -W 3 github.com >/dev/null 2>&1 || dns_broken=1
fi
# إن فشل الاستعلام، نكتب خوادم أسماء عامة بدل الاكتفاء بالشرح: أغلب أجهزة
# Termux تحمل 8.8.8.8 وحدها في resolv.conf، وبعض الشبكات تحجبها.
if [ "$dns_broken" = "1" ]; then
  {
    # أولاً خوادم أندرويد نفسها (هي ما يستخدمه المتصفح الذي يعمل عنده)،
    # ثم خوادم عامة. بعض الشبكات تحجب العام وتسمح بخوادمها فقط.
    for prop in net.dns1 net.dns2 net.dns3 net.dns4; do
      value=$(getprop "$prop" 2>/dev/null | tr -d ' ')
      [ -n "$value" ] && echo "nameserver $value"
    done
    echo "nameserver 1.1.1.1"
    echo "nameserver 8.8.8.8"
  } > "$PREFIX/etc/resolv.conf" 2>/dev/null || true
  if command -v getent >/dev/null 2>&1 && getent hosts github.com >/dev/null 2>&1; then
    dns_broken=0
    echo "الشبكة: كُتبت خوادم أسماء عامة في resolv.conf — الاتصال يعمل الآن."
  fi
fi
if [ "$dns_broken" = "1" ]; then
  cat >&2 <<'DNS_ERR'
تعذّر الوصول إلى github.com: الشبكة على الجوال لا تحلّ الأسماء (DNS).

جرّب بالترتيب:
  ١. افتح المتصفح وتأكد أن الإنترنت يعمل فعلاً، وبدّل بين Wi-Fi وبيانات الجوال.
  ٢. اكتب خادم أسماء عاماً:
       echo "nameserver 8.8.8.8" > $PREFIX/etc/resolv.conf
       echo "nameserver 1.1.1.1" >> $PREFIX/etc/resolv.conf
  ٣. أعد المحاولة:  bash install.sh
DNS_ERR
  exit 1
fi

say "١/٣ تجهيز Termux"
fix_mirror() {
  local base="$PREFIX/etc/apt"
  local files=()
  [ -f "$base/sources.list" ] && files+=("$base/sources.list")
  local f
  for f in "$base"/sources.list.d/*.list; do [ -f "$f" ] && files+=("$f"); done
  if [ "${#files[@]}" -eq 0 ]; then
    mkdir -p "$base/sources.list.d"
    echo "deb https://packages-cf.termux.dev/apt/termux-main stable main" > "$base/sources.list"
    files=("$base/sources.list")
    echo "المرآة: لم يكن هناك ملف مصادر — كُتب packages-cf.termux.dev"
  fi
  for f in "${files[@]}"; do
    if grep -q "termux\.net" "$f" 2>/dev/null; then
      sed -i 's|https\?://termux\.net[^ ]*|https://packages-cf.termux.dev/apt/termux-main|g' "$f"
      echo "المرآة: استُبدلت termux.net في $f"
    fi
  done
  command -v curl >/dev/null 2>&1 || { echo "المرآة: curl غير مثبت — نكمل بالإعداد الحالي"; return 0; }
  if ! curl -fsS -m 12 -o /dev/null https://packages-cf.termux.dev/apt/termux-main/dists/stable/InRelease; then
    for f in "${files[@]}"; do
      sed -i 's|https\?://packages-cf\.termux\.dev/apt/termux-main|https://grimler.se/termux/termux-main|g' "$f"
    done
    echo "المرآة: packages-cf لا تستجيب — انتقلنا إلى grimler.se"
  fi
  grep -rhvE '^\s*(#|$)' "$base/sources.list" "$base"/sources.list.d/*.list 2>/dev/null | head -5
}

fix_mirror

pkg update -y
pkg install -y proot-distro curl

say "٢/٣ تجهيز Debian: Node و Chromium و ffmpeg والخطوط"
if ! proot-distro list --installed | grep -q "^${DISTRO}"; then
  proot-distro install "${DISTRO}"
fi

INNER=$(cat <<INNER_EOF
set -e
export DEBIAN_FRONTEND=noninteractive
cd "\$HOME"

# apt يفتح عدة اتصالات بالتوازي فيغرق راوتر الجوال وشبكته، ثم يسقط كل شيء
# حتى خادم الأسماء. اتصال واحد بالتتابع أبطأ على الورق وأسرع فعلياً لأنه يكمل.
mkdir -p /etc/apt/apt.conf.d
printf 'Acquire::Queue-Mode "access";\nAcquire::Retries "5";\nAcquire::http::Pipeline-Depth "0";\nAcquire::http::Dl-Limit "300";\n' > /etc/apt/apt.conf.d/99serial.conf
APT="apt-get -o Acquire::Queue-Mode=access -o Acquire::Retries=5 -o Acquire::http::Pipeline-Depth=0"

for attempt in 1 2 3; do \$APT update -y && break || { echo "APT_RETRY \$attempt"; sleep 5; }; done
\$APT install -y --no-install-recommends ca-certificates curl git ffmpeg chromium fonts-noto-core fonts-noto-color-emoji

# Node 22 كما يعلن المشروع، ولو تعذّر المصدر الخارجي نكتفي بنسخة Debian.
node_major=0
if command -v node >/dev/null 2>&1; then node_major=\$(node -v | sed 's/v\([0-9]*\).*/\1/'); fi
if [ "\$node_major" -lt 20 ]; then
  if curl -fsSL --retry 5 --retry-delay 3 --retry-all-errors -o /tmp/nodesource.sh https://deb.nodesource.com/setup_22.x && bash /tmp/nodesource.sh; then
    \$APT install -y nodejs
  else
    \$APT install -y nodejs npm
    echo "NODE_FALLBACK: \$(node -v)"
  fi
fi
node -v

# Chromium: المسار الذي يستخدمه عامل الرندر.
if [ ! -x /usr/bin/chromium ] && [ -x /usr/bin/chromium-browser ]; then ln -sf /usr/bin/chromium-browser /usr/bin/chromium; fi
test -x /usr/bin/chromium || { echo "CHROMIUM_MISSING"; exit 3; }

# المصدر: حزمة tar قابلة للاستكمال، ثم git كخطة بديلة.
got=0
for attempt in 1 2 3; do
  echo "== تنزيل المصدر (محاولة \$attempt) — يكمل من حيث توقف"
  if curl -fL -C - --retry 8 --retry-delay 3 --retry-all-errors -o "\$HOME/median-studio.tar.gz" "${SRC}"; then
    if tar -tzf "\$HOME/median-studio.tar.gz" >/dev/null 2>&1; then got=1; break; fi
    echo "الحزمة تالفة، نعيد التنزيل من الصفر"
    rm -f "\$HOME/median-studio.tar.gz"
  fi
  sleep 5
done

if [ "\$got" = "1" ]; then
  rm -rf "\$HOME/median-studio.new"
  mkdir -p "\$HOME/median-studio.new"
  tar xzf "\$HOME/median-studio.tar.gz" -C "\$HOME/median-studio.new" --strip-components=1
  rm -rf "\$HOME/median-studio"
  mv "\$HOME/median-studio.new" "\$HOME/median-studio"
else
  echo "== تعذّر التنزيل — نجرّب git على HTTP/1.1"
  git config --global http.version HTTP/1.1
  rm -rf "\$HOME/median-studio"
  for attempt in 1 2 3; do
    git -c http.version=HTTP/1.1 clone --depth 1 "${REPO}" "\$HOME/median-studio" && break
    echo "CLONE_RETRY \$attempt"; sleep 5; rm -rf "\$HOME/median-studio"
  done
  test -d "\$HOME/median-studio/.git" || { echo "SOURCE_FETCH_FAILED"; exit 4; }
fi

cd "\$HOME/median-studio"
npm config set fetch-retries 6
npm config set fetch-retry-maxtimeout 180000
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
