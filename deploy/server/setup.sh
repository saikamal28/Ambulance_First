#!/usr/bin/env bash
# Puts the Ambulance First dashboards online on this Linux server. Safe to run again: use it for updates too.
# It keeps .env, api.env and the database as they are.
set -euo pipefail
cd "$(dirname "$0")"
umask 077
say() { printf '\n== %s\n' "$*"; }
die() { printf '\nSTOPPED: %s\n' "$*" >&2; exit 1; }

docker compose version >/dev/null 2>&1 || die "Docker is not installed. Run:  curl -fsSL https://get.docker.com | sudo sh"
docker info >/dev/null 2>&1 || die "Cannot use Docker. Run this script with sudo."
secret() { head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

if [ ! -f .env ]; then
  if docker volume inspect ambulance-first_pgdata >/dev/null 2>&1; then
    die "A database already exists here but deploy/server/.env is missing. Put the old .env and api.env back; new passwords would not open it."
  fi
  if command -v ss >/dev/null && ss -ltnH '( sport = :80 or sport = :443 )' | grep -q .; then
    die "Port 80 or 443 is already used on this server (Apache or nginx?). This setup needs both."
  fi
  echo "Web address for the dashboards, for example dashboard.yourcompany.in (its DNS A record must point to this server)."
  echo "No domain yet? Enter this server's public IP address and you get a free https address."
  read -rp "Domain or IP: " domain
  domain=$(printf '%s' "$domain" | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##; s/[[:space:]]//g')
  if [[ $domain =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then domain="${domain//./-}.sslip.io"; fi
  [[ $domain =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || die "'$domain' is not a web address."
  printf 'AF_DOMAIN=%s\nPG_PASSWORD=%s\nAF_DB_PASSWORD=%s\n' "$domain" "$(secret)" "$(secret)" > .env
fi
if [ ! -f api.env ]; then
  { echo "AF_JWT_SECRET=$(secret)"; cat api.env.example; } > api.env
fi
set -a; . ./.env; set +a

say "Building the dashboards and the API (a few minutes the first time)"
docker compose build
mkdir -p backups
docker compose up -d --wait db

sql() { docker compose exec -T db psql -U postgres -d ambulance_first -v ON_ERROR_STOP=1 -q "$@"; }
query() { sql -tAc "$1" </dev/null; }   # </dev/null: otherwise docker eats what is typed for the next question
if [ "$(query "SELECT to_regclass('public.af_users') IS NULL")" = t ]; then
  if [ -f import/af.sql ]; then src=import/af.sql; say "Loading your laptop's data from import/af.sql"
  else src=../../backend/tests/Ambulance_First_Schema.sql; say "Creating an empty database"; fi
  # Every new database already has the public schema. One transaction: a failed load leaves nothing half done.
  sed -E '/^CREATE SCHEMA public;/d; s/\r$//' "$src" | sql -1 >/dev/null || die "The data could not be loaded (see above). Nothing was changed."
else
  say "Database already there: saving a copy before the update"
  copy="backups/db-before-update-$(date +%F-%H%M%S).dump"
  docker compose exec -T db pg_dump -U postgres -Fc ambulance_first > "$copy" </dev/null
fi

say "Database user and migrations"
sql -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='af_backend') THEN CREATE ROLE af_backend LOGIN; END IF; END \$\$;" \
    -c "ALTER ROLE af_backend PASSWORD '$AF_DB_PASSWORD'" </dev/null
for f in ../../backend/migrations/00*.sql; do
  echo "  $(basename "$f")"; out=$(sql < "$f" 2>&1 >/dev/null) || { echo "$out"; die "$(basename "$f") failed."; }
done

say "Starting"
docker compose up -d --wait --wait-timeout 180 || { docker compose logs --tail 40 api; die "The API did not start (see above)."; }
if [ -d import/storage ]; then
  docker compose cp import/storage/. api:/app/storage/ && docker compose exec -T -u root api chown -R af /app/storage
  mv import/storage "import/storage-loaded-$(date +%s)"
fi

if [ "$(query "SELECT count(*) FROM af_users u JOIN af_user_roles ur ON ur.user_id=u.id JOIN af_roles r ON r.id=ur.role_id JOIN af_user_credentials c ON c.user_id=u.id WHERE r.role_code='admin'")" = 0 ]; then
  say "First admin account"
  read -rp "Admin name: " name; read -rp "Admin e-mail: " email
  docker compose exec -T api python -m scripts.bootstrap --admin-email "$email" --admin-name "$name" </dev/null
fi

say "Checking https://$AF_DOMAIN"
for _ in $(seq 1 30); do
  if curl -fsS ${AF_CURL_OPTS:-} "https://$AF_DOMAIN/health" 2>/dev/null | grep -q '"ok"'; then
    printf '\nLIVE:  https://%s/staff/sign-in   (Operations and Admin use the same page)\n' "$AF_DOMAIN"; exit 0
  fi
  sleep 3
done
die "The services run, but https://$AF_DOMAIN does not answer yet. Check that the DNS A record points to this server and that ports 80 and 443 are open in the hosting provider's firewall. Then run this script again. HTTPS log: docker compose logs web"
