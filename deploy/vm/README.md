# Dónde vive 1Scrum

| Parte | Dónde | Dominio |
|---|---|---|
| Frontend (Vite/React, `src/`) | Vercel, proyecto conectado a `dinover/1Scrum` (`vercel.json`) | `1scrum.leinonair.com` |
| Backend (Socket.io, `server/`) | VM de Oracle Cloud (`opc@147.15.101.103`), contenedor `onescrum-api` | `1scrum-api.leinonair.com` |

El frontend apunta al backend con `VITE_SOCKET_URL`. Si no está definida, el build de producción usa
`https://1scrum-api.leinonair.com` (ver `src/shared/hooks/useSocket.js`).

## Desplegar el backend

```bash
bash scripts/deploy-vm.sh
```

El script sube el commit actual a `~/1scrum` en la VM y reconstruye el contenedor. También se asegura de
que el Caddy compartido sirva `1scrum-api.leinonair.com`. No hay auto-deploy: un push no cambia nada en la
VM hasta que se corre este script. El frontend sí se despliega solo en Vercel con cada push a `master`.

## Cómo está armado en la VM

La VM ya corre Last Stick Standing (`~/laststickstanding`) y Valdoria (`~/valdoria`). El contenedor de Caddy
de LSS es el dueño de los puertos 80/443 y sirve todos los sitios:

- `~/valdoria/Caddyfile` es el Caddyfile principal: importa el de LSS, agrega Valdoria y, al final, tiene
  `import /etc/caddy/1scrum/1scrum.Caddyfile`.
- `~/laststickstanding/docker-compose.override.yml` (fuera de git) monta en Caddy ese Caddyfile y la
  carpeta `~/1scrum/deploy/vm` en `/etc/caddy/1scrum`.
- `onescrum-api` se une a la red `laststickstanding_default` y no publica puertos. Caddy lo alcanza como
  `onescrum-api:3001`.

Si alguien vuelve a correr `tools/deploy_web.sh --caddy` de Valdoria, ese script reescribe los dos archivos y
1Scrum deja de estar servido. Para volver a agregarlo, corré `scripts/deploy-vm.sh` de nuevo.

Las salas viven en la memoria del proceso: un reinicio del contenedor corta las sesiones abiertas.

## Configuración

`~/1scrum/.env` en la VM (opcional):

```
# orígenes permitidos por CORS, separados por coma
CORS_ORIGIN=https://1scrum.leinonair.com,https://1scrum.vercel.app
```

Después de editarlo, volvé a correr el deploy.

## Diagnóstico

```bash
curl -s https://1scrum-api.leinonair.com/health
ssh -i ~/Downloads/ssh-key-2026-08-17.key opc@147.15.101.103 'docker logs --tail 50 onescrum-api; docker stats --no-stream; free -h'
```

## DNS (Namecheap, Advanced DNS de `leinonair.com`)

| Tipo | Host | Valor |
|---|---|---|
| `A` | `1scrum-api` | `147.15.101.103` |
| `CNAME` | `1scrum` | el que indique Vercel al agregar el dominio (normalmente `cname.vercel-dns.com`) |
