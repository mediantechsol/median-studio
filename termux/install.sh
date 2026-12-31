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
# فحص الشبكة: TCP لا ICMP. بعض الشبكات (وVPN) تمنع ping وتسمح بالاتصال
# العادي، فكان الفحص القديم يمنع تثبيتاً سليماً. curl موجود أصلاً في Termux
# لأنه اعتمادية termux-tools، ولو غاب نتخطى الفحص بدل أن نمنع كل شيء.
net_ok=1
if command -v curl >/dev/null 2>&1; then
  curl -fsS -m 12 -o /dev/null https://github.com/ >/dev/null 2>&1 || net_ok=0
fi
# الإصلاح تلقائي: خوادم أندرويد أولاً، ثم عامة.
if [ "$net_ok" = "0" ]; then
  {
    for prop in net.dns1 net.dns2 net.dns3 net.dns4; do
      value=$(getprop "$prop" 2>/dev/null | tr -d ' ')
      [ -n "$value" ] && echo "nameserver $value"
    done
    echo "nameserver 1.1.1.1"
    echo "nameserver 8.8.8.8"
  } > "$PREFIX/etc/resolv.conf" 2>/dev/null || true
  if command -v curl >/dev/null 2>&1 && curl -fsS -m 12 -o /dev/null https://github.com/ >/dev/null 2>&1; then
    net_ok=1
    echo "الشبكة: أُصلحت خوادم الأسماء — الاتصال يعمل الآن."
  fi
fi
if [ "$net_ok" = "0" ]; then
  cat >&2 <<'DNS_ERR'
تعذّر الوصول إلى github.com عبر HTTPS بعد إصلاح خوادم الأسماء.

هذا ليس DNS فقط في الغالب: الشبكة تمنع الاتصال نفسه. جرّب:
  ١. بدّل الشبكة أو VPN، ثم أعد المحاولة.
  ٢. تأكد أن المتصفح يفتح github.com على نفس الجهاز.
  ٣. لو عمل المتصفح ولم يعمل هذا، أرسل لي ناتج:
       curl -v -m 12 https://github.com/
DNS_ERR
  exit 1
fi

say "١/٣ تجهيز Termux"
fix_mirror() {
  local base="$PREFIX/etc/apt"
  local files=()
  [ -f "$base/sources.list" ] && files+=("$base/sources.list") || true
  local f
  if [ -d "$base/sources.list.d" ]; then
    for f in "$base"/sources.list.d/*; do [ -f "$f" ] && files+=("$f") || true; done
  fi
  if [ "${#files[@]}" -eq 0 ]; then
    mkdir -p "$base/sources.list.d"
    echo "deb https://packages-cf.termux.dev/apt/termux-main stable main" > "$base/sources.list"
    files=("$base/sources.list")
    echo "المرآة: لا يوجد ملف مصادر — كُتب packages-cf.termux.dev"
  fi

  # termux.net ميت، وأي مرآة أخرى تُختبر فعلياً: إن لم تستجب ننتقل إلى
  # packages-cf ثم grimler. المرآة التي لا تستجيب تعني تثبيتاً متوقفاً.
  for f in "${files[@]}"; do
    grep -q "termux\.net" "$f" 2>/dev/null && sed -i 's|https\?://termux\.net[^ ]*|https://packages-cf.termux.dev/apt/termux-main|g' "$f" || true
  done

  local probe="https://packages-cf.termux.dev/apt/termux-main/dists/stable/InRelease"
  local current
  current=$(grep -hoE 'https?://[^ ]+' "${files[@]}" 2>/dev/null | head -1 || true)
  if [ -n "$current" ] && ! echo "$current" | grep -q "packages-cf\.termux\.dev"; then
    probe="$current/dists/stable/InRelease"
  fi
  if command -v curl >/dev/null 2>&1; then
    if ! curl -fsS -m 15 -o /dev/null "$probe"; then
      echo "المرآة: $probe لا تستجيب — نحوّل إلى packages-cf"
      for f in "${files[@]}"; do
        sed -i -E 's#https?://[^ ]+#https://packages-cf.termux.dev/apt/termux-main#' "$f" || true
      done
      if ! curl -fsS -m 15 -o /dev/null https://packages-cf.termux.dev/apt/termux-main/dists/stable/InRelease; then
        echo "المرآة: packages-cf أيضاً لا تستجيب — نحوّل إلى grimler.se"
        for f in "${files[@]}"; do
          sed -i -E 's#https?://[^ ]+#https://grimler.se/termux/termux-main#' "$f" || true
        done
      fi
    fi
  else
    echo "المرآة: curl غير مثبت — لا نستطيع اختبار المرآة، نكمل"
  fi
  grep -hvE '^\s*(#|$)' "${files[@]}" 2>/dev/null | head -5 || true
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
