#!/usr/bin/env bash
# =============================================================================
# SHIRIN — установка и обновление на чистом сервере Ubuntu 22.04 / 24.04.
#
#   sudo bash deploy/install.sh
#
# Запускать из папки с файлами сайта (например, после распаковки архива или git clone).
# Скрипт можно запускать повторно: так же обновляется сайт. Секреты в
# /etc/shirin/shirin.env он не трогает, база /srv/shirin/pb_data не удаляется.
#
# Что делает:
#   1. обновляет систему, включает автоматические обновления безопасности;
#   2. firewall: открыты только SSH, 80 и 443; fail2ban от подбора паролей SSH;
#   3. ставит Caddy (HTTPS с бесплатным сертификатом, продлевается сам);
#   4. ставит PocketBase нужной версии с проверкой контрольной суммы;
#   5. копирует сайт в /srv/shirin/site, создаёт службу shirin-pb;
#   6. если на сервере есть SSH-ключ — запрещает вход по паролю.
# =============================================================================
set -euo pipefail

PB_VERSION="${PB_VERSION:-0.40.6}"
ROOT_DIR="/srv/shirin"
SITE_DIR="$ROOT_DIR/site"
ENV_FILE="/etc/shirin/shirin.env"

say()  { printf '\n\033[1;35m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!!  %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31mОшибка: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "запустите от root: sudo bash deploy/install.sh"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$SRC_DIR/index.html" ] && [ -d "$SRC_DIR/pb/pb_hooks" ] || die "запускайте скрипт из папки сайта (рядом должны быть index.html и pb/)"
if [ -r /etc/os-release ]; then . /etc/os-release; [ "${ID:-}" = "ubuntu" ] || warn "скрипт проверен на Ubuntu, у вас ${PRETTY_NAME:-неизвестная система}"; fi

case "$(uname -m)" in
  x86_64)  ARCH=amd64 ;;
  aarch64) ARCH=arm64 ;;
  *) die "неподдерживаемый процессор: $(uname -m)" ;;
esac

# ---------------------------------------------------------------------------
say "1/7 Обновление системы и пакеты"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get -y -q upgrade
apt-get install -y -q curl unzip rsync ufw fail2ban unattended-upgrades gnupg debian-keyring debian-archive-keyring apt-transport-https
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

# ---------------------------------------------------------------------------
say "2/7 Firewall и защита SSH от подбора"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null
cat > /etc/fail2ban/jail.d/shirin-sshd.local <<'EOF'
[sshd]
enabled = true
maxretry = 5
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban >/dev/null
systemctl restart fail2ban

# ---------------------------------------------------------------------------
say "3/7 Caddy (HTTPS)"
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' -o /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -y -q caddy
fi

# ---------------------------------------------------------------------------
say "4/7 Пользователь и папки"
id shirin >/dev/null 2>&1 || useradd --system --home "$ROOT_DIR" --shell /usr/sbin/nologin shirin
install -d -m 755 -o root -g root "$ROOT_DIR"
install -d -m 700 -o shirin -g shirin "$ROOT_DIR/pb_data"

# Сайт принадлежит root: служба может его только читать, но не менять
if [ "$SRC_DIR" != "$SITE_DIR" ]; then
  rsync -a --delete --exclude '.git' --exclude 'pb_data' --exclude '.superpowers' "$SRC_DIR/" "$SITE_DIR/"
fi
chown -R root:root "$SITE_DIR"
chmod -R u=rwX,go=rX "$SITE_DIR"

# ---------------------------------------------------------------------------
say "5/7 PocketBase v$PB_VERSION"
CURRENT=""
[ -x "$ROOT_DIR/pocketbase" ] && CURRENT="$("$ROOT_DIR/pocketbase" --version 2>/dev/null | awk '{print $NF}' || true)"
if [ "$CURRENT" != "$PB_VERSION" ]; then
  TMP="$(mktemp -d)"
  ZIP="pocketbase_${PB_VERSION}_linux_${ARCH}.zip"
  BASE="https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}"
  curl -fsSL -o "$TMP/$ZIP" "$BASE/$ZIP"
  curl -fsSL -o "$TMP/checksums.txt" "$BASE/checksums.txt"
  (cd "$TMP" && grep " ${ZIP}\$" checksums.txt | sha256sum -c --status -) || die "контрольная сумма PocketBase не совпала — файл повреждён или подменён"
  unzip -q -o "$TMP/$ZIP" pocketbase -d "$TMP"
  install -m 755 -o root -g root "$TMP/pocketbase" "$ROOT_DIR/pocketbase"
  rm -rf "$TMP"
else
  echo "уже установлена"
fi

# ---------------------------------------------------------------------------
say "6/7 Секреты, служба, Caddy"
install -d -m 755 -o root -g root /etc/shirin
if [ ! -f "$ENV_FILE" ]; then
  install -m 600 -o root -g root "$SITE_DIR/deploy/shirin.env.example" "$ENV_FILE"
  warn "создан $ENV_FILE — впишите в него ключи Google и свой Gmail (см. README)"
fi
chown root:root "$ENV_FILE"; chmod 600 "$ENV_FILE"

install -m 644 -o root -g root "$SITE_DIR/deploy/shirin-pb.service" /etc/systemd/system/shirin-pb.service
systemctl daemon-reload
systemctl enable shirin-pb >/dev/null
systemctl restart shirin-pb

install -m 644 -o root -g root "$SITE_DIR/deploy/Caddyfile" /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable caddy >/dev/null
systemctl reload caddy 2>/dev/null || systemctl restart caddy

# ---------------------------------------------------------------------------
say "7/7 SSH: вход только по ключу"
HAS_KEY=0
for f in /root/.ssh/authorized_keys /home/*/.ssh/authorized_keys; do
  [ -s "$f" ] && HAS_KEY=1
done
if [ "$HAS_KEY" = 1 ]; then
  cat > /etc/ssh/sshd_config.d/10-shirin.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
  if sshd -t; then systemctl reload ssh 2>/dev/null || systemctl reload sshd; echo "вход по паролю отключён"; else rm -f /etc/ssh/sshd_config.d/10-shirin.conf; warn "настройка SSH не применена (ошибка проверки)"; fi
else
  warn "SSH-ключ не найден — вход по паролю ОСТАВЛЕН. Добавьте ключ (README) и запустите скрипт ещё раз."
fi

# ---------------------------------------------------------------------------
sleep 2
say "Готово"
systemctl is-active --quiet shirin-pb && echo "PocketBase: работает" || warn "PocketBase не запустился: sudo journalctl -u shirin-pb -n 50"
systemctl is-active --quiet caddy && echo "Caddy: работает" || warn "Caddy не запустился: sudo journalctl -u caddy -n 50"
missing=""
for k in GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET SHIRIN_ADMIN_EMAILS; do
  grep -Eq "^${k}=.+" "$ENV_FILE" || missing="$missing $k"
done
if [ -n "$missing" ]; then
  warn "в $ENV_FILE не заполнено:$missing"
  echo "    sudo nano $ENV_FILE   →   sudo systemctl restart shirin-pb"
fi
echo
echo "Сайт: https://shirin.day   Админка: https://shirin.day/admin"
