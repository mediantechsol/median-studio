#!/data/data/com.termux/files/usr/bin/bash
# ميديان ستوديو على الجوال — نسخة Termux الأصلية (بلا proot، بلا نظام كامل).
#
# هذه هي الطريقة المفضّلة على الجوال: بلا proot وبلا توزيعة كاملة.
# بديل جاهز لو تعذّر chromium هنا: termux/install.sh (Debian داخل proot).
#
# الفرق عن نسخة Debian/proot: لا نثبّت توزيعة كاملة. نثبّت ما يحتاجه المشروع
# فقط من مستودعات Termux نفسها: Node، ffmpeg، وChromium من x11-repo.
set -euo pipefail

SRC="${SRC:-https://codeload.github.com/mediantechsol/median-studio/tar.gz/refs/heads/main}"

say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }

# أندرويد يقتل العمليات الطويلة عند نوم الشاشة. قفل الاستيقاظ يمنع قتل الرندر
# في منتصفه؛ يُحرَّر تلقائياً عند إغلاق Termux.
termux-wake-lock 2>/dev/null || echo "تنبيه: تعذّر أخذ wake-lock — لا تُغلق الشاشة أثناء الرندر."

say "٠/٣ فحص الشبكة"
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

# مرآة الحزم: termux.net صار معطلاً على شبكات كثيرة (يعلّق عند Connecting).
# نستخدم مرآة Cloudflare الرسمية، ولو لم تستجب ننتقل إلى grimler.se.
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

say "١/٣ حزم Termux (اتصال واحد بالتتابع حتى لا تغرق الشبكة)"
# نفس منطق النسخة الأخرى: اتصال واحد، حد للسرعة، إعادة محاولة.
printf 'Acquire::Queue-Mode "access";\nAcquire::Retries "5";\nAcquire::http::Pipeline-Depth "0";\nAcquire::http::Dl-Limit "300";\n' > "$PREFIX/etc/apt/apt.conf.d/99serial.conf"
APT="pkg"
pkg update -y || true

# ترقية كل الحزم قبل أي تثبيت: حزمة bootstrap في Termux تأتي أقدم من
# nodejs-lts، وnode الجديد يستدعي رموزاً في libc++ لم تُحدَّث بعد، فيفشل
# الربط: "CANNOT LINK EXECUTABLE node ... __hash_memory".
echo "== ترقية الحزم القائمة (71 حزمة على نسخة جديدة)"
pkg upgrade -y -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" || true

# node قد يفشل ربطه قبل الترقية، فلا نُسقط السكربت عند قراءة نسخته.
node_major=0
if node -v >/dev/null 2>&1; then
  node_major=$( (node -v 2>/dev/null || echo v0) | sed 's/v\([0-9]*\).*/\1/' || echo 0 )
fi
if [ "$node_major" -lt 20 ]; then pkg install -y nodejs-lts || true; fi

# فحص حقيقي: هل يعمل node فعلاً، لا هل ملفه موجود.
if ! node -v >/dev/null 2>&1; then
  echo "node لا يعمل (رموز libc++ ناقصة) — إعادة تثبيت nodejs-lts"
  pkg reinstall -y nodejs-lts || pkg install -y --reinstall nodejs-lts || true
  pkg install -y libc++ || true
fi
node -v >/dev/null 2>&1 || { echo "NODE_BROKEN: node لا يعمل بعد الترقية وإعادة التثبيت"; exit 5; }
echo "node $(node -v) جاهز"

pkg install -y ffmpeg curl x11-repo || true
pkg install -y chromium || { echo "CHROMIUM_INSTALL_FAILED"; exit 6; }

say "٢/٣ تنزيل المشروع (يكمل من حيث توقف)"
got=0
for attempt in 1 2 3; do
  if curl -fL -C - --retry 8 --retry-delay 3 --retry-all-errors -o "$HOME/median-studio.tar.gz" "${SRC}"; then
    if tar -tzf "$HOME/median-studio.tar.gz" >/dev/null 2>&1; then got=1; break; fi
    rm -f "$HOME/median-studio.tar.gz"
  fi
  sleep 5
done
[ "$got" = "1" ] || { echo "SOURCE_FETCH_FAILED"; exit 4; }
rm -rf "$HOME/median-studio.new" && mkdir -p "$HOME/median-studio.new"
tar xzf "$HOME/median-studio.tar.gz" -C "$HOME/median-studio.new" --strip-components=1
rm -rf "$HOME/median-studio" && mv "$HOME/median-studio.new" "$HOME/median-studio"

say "٣/٣ الاعتماديات والإعداد"
cd "$HOME/median-studio"
npm config set fetch-retries 6
npm config set fetch-retry-maxtimeout 180000
npm ci --no-audit --no-fund
[ -f .env ] || cp termux/env.example .env
# Chromium هنا ليس في /usr/bin. الأفضل هو headless_shell: نفس محرّك الرسم
# بلا واجهة وبذاكرة أقل، وهو كل ما يحتاجه عامل الرندر (لقطات فقط).
CHROME="$PREFIX/lib/chromium/chromium-launcher.sh"
[ -x "$PREFIX/bin/headless_shell" ] && CHROME="$PREFIX/bin/headless_shell"
[ -x "$PREFIX/lib/chromium/headless_shell" ] && CHROME="$PREFIX/lib/chromium/headless_shell"
sed -i "s|^CHROME_PATH=.*|CHROME_PATH=$CHROME|" .env
echo "CHROME_PATH=$CHROME"

cat <<'DONE'

تم. للتشغيل:
  cd ~/median-studio && npm run start:local

وللتحديث بعد أي إصدار جديد (بدون git):
  cd ~/median-studio && npm run update && npm run start:local

ثم من متصفح الجوال: http://localhost:8787
ملاحظة: خذ wakelock قبل الرندر الطويل:
  termux-wake-lock
DONE
