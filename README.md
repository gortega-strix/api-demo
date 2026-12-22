# api-demo — Webhook receiver con HMAC (TypeScript)

Microservicio demo en Node 26 + TypeScript que recibe webhooks estilo GitHub,
verifica `X-Hub-Signature-256` con `WEBHOOK_SECRET`, los persiste en SQLite y
expone un dashboard, Swagger UI y métricas Prometheus.

Toda la CI vive en `gortega-strix/ci-central`. Este repo solo la consume.
Sin `tsx` ni `ts-node`: Node 26 ejecuta los `.ts` nativo (type stripping);
`tsc` solo se usa para el build de producción (`rewriteRelativeImportExtensions`).

## Correr local

```bash
npm install
npm run typecheck   # tsc --noEmit (src + test)
npm test            # node --test directo sobre .ts
npm run coverage    # tests + umbrales 90% líneas/ramas/funciones
npm run dev         # node --watch src/index.ts
npm run build && npm start
```

## Frontend

- `public/index.html` — marcado semántico sin `<style>` ni `<script>` inline.
- `public/styles/tokens.css` — design tokens (colores light/dark, espacios, radios, tipografía).
- `public/styles/app.css` — layout y componentes.
- `public/js/` — módulos ES: `main.js` (bootstrap), `api.js` (cliente HTTP),
  `crypto.js` (firma HMAC con Web Crypto), `curl.js` (comando equivalente),
  `console-panel.js`, `events-panel.js` y `ops-panel.js`.
- `public/assets/` — logo e íconos (favicon ico/png, apple-touch, android-chrome);
  `public/site.webmanifest` declara los íconos PWA.
- Express sirve `/styles` y `/js` con `express.static`; `GET /` lleva CSP estricta
  (`default-src 'self'`) y headers `nosniff` / `Referrer-Policy: no-referrer`.

Variables de entorno (sin dotenv: Node lee `.env` nativo con `--env-file-if-exists` en `dev` y `start`; crealo en la raíz y está en `.gitignore`):

```bash
# .env
WEBHOOK_SECRET=demo123
PORT=3000
DATABASE_PATH=data/events.db
WEBHOOK_RATE_LIMIT=120
LOG_LEVEL=info
```

| Variable               | Default          | Uso                                                |
| ---------------------- | ---------------- | -------------------------------------------------- |
| `PORT`                 | `3000`           | Puerto HTTP                                        |
| `WEBHOOK_SECRET`       | —                | Secreto HMAC obligatorio para `POST /api/webhooks` |
| `DATABASE_PATH`        | `data/events.db` | Archivo SQLite (`:memory:` en tests)               |
| `WEBHOOK_RATE_LIMIT`   | `120`            | Máximo de POST por minuto por IP (`0` desactiva)   |
| `LOG_LEVEL`            | `info`           | Nivel de pino (`silent` en tests)                  |
| `GIT_SHA` / `BUILD_AT` | `dev` / —        | Inyectados por la CI en la imagen                  |

## Endpoints

- `GET /` — dashboard con consola de prueba end-to-end: firma HMAC en el navegador
  (Web Crypto, el secreto no se envía), envía firmado / sin firma / firma inválida /
  payload inválido, muestra status, `x-request-id` y un `curl` equivalente; lista
  eventos con filtro y límite, detalle, borrado y chequeo de `/health`, `/ready`, `/version`.
- `GET /docs` — Swagger UI; `GET /openapi.json` — contrato OpenAPI 3.
- `POST /api/webhooks` — valida firma y payload, persiste y deduplica por `delivery`
  (idempotente: 202 con `duplicate: true` y mismo `id`). `401` firma inválida,
  `400` payload inválido, `429` rate limit con `Retry-After`.
- `GET /api/events?type=&limit=` y `GET /api/events/:id` — consulta (máx. 100 eventos).
- `DELETE /api/events` — borra todos los eventos y devuelve `{ deleted }`.
- `GET /health`, `GET /ready` (verifica la base), `GET /version` (expone `GIT_SHA`).
- `GET /metrics` — métricas Prometheus (`api_demo_http_requests_total`,
  `api_demo_webhooks_total`, histograma de duración, default metrics).
- Todas las respuestas incluyen `x-request-id`; los logs son JSON estructurados
  (pino) con redacción de `authorization`, `x-hub-signature-256` y cookies.

## Probar firma

```bash
export WEBHOOK_SECRET=demo123
node -e "
const c=require('node:crypto');
const b=JSON.stringify({event:'push',payload:{ref:'main'},delivery:'demo-1'});
console.log('sha256='+c.createHmac('sha256',process.env.WEBHOOK_SECRET).update(b).digest('hex'));
console.log(b);
"
curl -X POST localhost:3000/api/webhooks \
  -H 'Content-Type: application/json' \
  -H 'X-Hub-Signature-256: sha256=...' \
  -d '{"event":"push","payload":{"ref":"main"},"delivery":"demo-1"}'
```

## Bonus (deploy simulado como producción)

El job `despliegue-simulado` usa `environment: produccion` con required reviewers:
la aprobación manual pausa el job antes de imprimir `"Iniciando despliegue hacia Producción"`.
Solo corre en `main` (no en PRs) y despliega la imagen **por digest inmutable**
(`ghcr.io/gortega-strix/api-demo@sha256:...`) que expone la plantilla central como
`image-digest`.

Configuración única en GitHub:

1. `Settings > Environments > produccion`: agregar **Required reviewers** (vos).
2. En el mismo environment: **Environment secret** `WEBHOOK_SECRET` con un valor
   fuerte (ej. `openssl rand -hex 32`). No va como variable normal ni se commitea.

Tras aprobar el deploy, el job levanta la imagen con ese secret, valida `/health`,
`/ready`, `/version` (SHA del commit), `/metrics`, `/docs`, firma un webhook real
con `WEBHOOK_SECRET` (202 + evento listado) y rechaza una firma inválida (401).
Para probar a mano con el dashboard usá el mismo valor del Environment secret.
