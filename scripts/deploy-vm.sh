#!/usr/bin/env bash
# Despliega el backend de 1Scrum (server/) en la VM de Oracle donde ya corren Last Stick Standing y Valdoria.
#
#   bash scripts/deploy-vm.sh
#
# Sube el commit actual (HEAD, no los cambios sin commitear), reconstruye el contenedor onescrum-api y se
# asegura de que el Caddy de la VM tenga el sitio 1scrum-api.leinonair.com. Es idempotente. Ver deploy/vm/README.md.
set -euo pipefail

IP="${ONESCRUM_VM_IP:-147.15.101.103}"
KEY="${ONESCRUM_VM_KEY:-$HOME/Downloads/ssh-key-2026-08-17.key}"
SSH=(ssh -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -i "$KEY" "opc@$IP")

cd "$(dirname "$0")/.."
if [ -n "$(git status --porcelain -- package.json package-lock.json server deploy/vm)" ]; then
	echo "!! Hay cambios sin commitear en server/ o deploy/vm/: se despliega HEAD, no esos cambios." >&2
fi

echo "== Subiendo $(git rev-parse --short HEAD) a ~/1scrum"
git archive --format=tar HEAD package.json package-lock.json server deploy/vm |
	"${SSH[@]}" 'mkdir -p ~/1scrum && rm -rf ~/1scrum/server && tar -x -C ~/1scrum && touch ~/1scrum/.env'
# ~/1scrum/deploy/vm no se borra nunca: Caddy la tiene montada y, si se recrea la carpeta, queda viendo la vieja.

"${SSH[@]}" 'bash -s' <<'REMOTE'
set -euo pipefail
LSS=~/laststickstanding
ROOT=~/valdoria/Caddyfile                # Caddyfile principal del Caddy compartido (lo creó Valdoria)
OVR=$LSS/docker-compose.override.yml     # monta ese Caddyfile en el contenedor de Caddy de LSS
CADDY=laststickstanding-caddy-1
IMPORT='import /etc/caddy/1scrum/1scrum.Caddyfile'
MOUNT='      - /home/opc/1scrum/deploy/vm:/etc/caddy/1scrum:ro,z'

echo "== Backend: docker compose up"
cd ~/1scrum
docker compose -f deploy/vm/docker-compose.yml --env-file .env up -d --build
docker image prune -f >/dev/null

[ -f "$ROOT" ] && [ -f "$OVR" ] || { echo "!! Falta $ROOT o $OVR: el Caddy compartido no está armado como se espera." >&2; exit 1; }

echo "== Caddy: validando la config con el sitio de 1Scrum"
CAND=$(mktemp)
cp "$ROOT" "$CAND"
grep -qF "$IMPORT" "$CAND" || printf '\n# Lo agrega 1Scrum (scripts/deploy-vm.sh): API de 1Scrum.\n%s\n' "$IMPORT" >> "$CAND"
docker run --rm --volumes-from "$CADDY" -e DOMAIN="$(grep -oP '^DOMAIN=\K.*' $LSS/.env)" \
	-v /home/opc/1scrum/deploy/vm:/etc/caddy/1scrum:ro,z -v "$CAND":/tmp/candidate.Caddyfile:ro,z \
	caddy:2-alpine caddy validate --config /tmp/candidate.Caddyfile --adapter caddyfile 2>&1 | tail -1

# recién acá se toca lo que usa el Caddy en vivo (cat > conserva el inodo del archivo montado)
grep -qF "$IMPORT" "$ROOT" || cat "$CAND" > "$ROOT"
rm -f "$CAND"
if grep -qF '/etc/caddy/1scrum' "$OVR"; then
	if docker exec "$CADDY" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile; then
		echo "== Caddy recargado"
	else
		# p. ej. el montaje quedó apuntando a una carpeta borrada: recrearlo lo vuelve a resolver
		echo "== El reload falló: recreando Caddy"
		cd "$LSS" && docker compose up -d --no-deps --force-recreate caddy
	fi
else
	awk -v m="$MOUNT" '{ print } index($0, "/etc/caddy/Caddyfile:ro") { print m }' "$OVR" > "$OVR.tmp"
	grep -qF '/etc/caddy/1scrum' "$OVR.tmp" || { echo "!! No encontré dónde montar 1Scrum en $OVR" >&2; rm -f "$OVR.tmp"; exit 1; }
	cat "$OVR.tmp" > "$OVR" && rm -f "$OVR.tmp"
	cd "$LSS" && docker compose up -d --no-deps caddy
	echo "== Caddy recreado con el montaje de 1Scrum"
fi
docker ps --filter name=onescrum-api --filter name=caddy --format '{{.Names}}  {{.Status}}'
REMOTE

echo "== Health"
sleep 5
curl -s -m 20 https://1scrum-api.leinonair.com/health ||
	curl -s -m 20 https://1scrum-api.${IP//./-}.sslip.io/health
echo
