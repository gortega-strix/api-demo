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

## Probar la demo (paso a paso)

La demo usa un secreto de ejemplo público, `demo123`, para que quien evalúe pueda probar sin adivinar valores. El valor tipeado en el dashboard (o en el comando) tiene que ser **idéntico** al `WEBHOOK_SECRET` con el que corre el servidor; si no coincide, el server responde `401 {"error":"firma inválida"}`.

1. Creá `.env` en `api-demo/` (está en `.gitignore`):

   ```bash
   WEBHOOK_SECRET=demo123
   PORT=3000
   ```

2. Arrancá y abrí el dashboard:

   ```bash
   npm run dev
   # http://localhost:3000
   ```

3. En la consola de prueba escribí `demo123` en **WEBHOOK_SECRET** y probá:
   - Elegí el tipo en el select **Evento** (`push`, `pull_request`, `ping`, `release`, `issues`): se carga un payload de ejemplo editable para ese tipo. El `delivery` es opcional (repetilo para probar idempotencia).
   - **Firmar y enviar** → `202 Accepted` con `x-request-id` y el evento en la lista.
   - Reenviar con el mismo `delivery` → `duplicate: true` (idempotente).
   - **Enviar firma invalida** o **Enviar sin firma** → `401`.
   - **Probar payload invalido** → `400`.
   - El filtro **Filtrar por tipo** es un select (`Todos los tipos` o uno de los eventos) y **Borrar eventos** limpia el estado; el panel de estado consulta `/health`, `/ready` y `/version`.

4. Alternativa por terminal (Git Bash / Linux / macOS), con el mismo secreto:

   ```bash
   BODY='{"event":"push","payload":{"ref":"refs/heads/main"},"delivery":"demo-1"}'
   SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "demo123" -hex | sed 's/^.* //')"
   curl -i -X POST http://localhost:3000/api/webhooks \
     -H 'Content-Type: application/json' \
     -H "X-Hub-Signature-256: $SIG" \
     --data-raw "$BODY"
   ```

   El body tiene que ser byte a byte el mismo que firmás (`--data-raw "$BODY"`).

5. Con Docker local:

   ```bash
   docker run --rm -p 3000:3000 -e WEBHOOK_SECRET=demo123 ghcr.io/gortega-strix/api-demo:latest
   ```

   Mismos pasos que arriba, también con `demo123`.

> El Environment secret `WEBHOOK_SECRET` de GitHub Actions (job `despliegue-simulado`) es aparte: ahí se carga un valor propio y seguro; el deploy firma y valida con ese valor automáticamente. El `demo123` es solo para la prueba manual local/demo.

## Frontend

- `public/index.html` — marcado semántico sin `<style>` ni `<script>` inline.
- `public/styles/tokens.css` — design tokens (colores light/dark, espacios, radios, tipografía).
- `public/styles/app.css` — layout y componentes.
- `public/js/` — módulos ES: `main.js` (bootstrap), `api.js` (cliente HTTP),
  `crypto.js` (firma HMAC con Web Crypto), `curl.js` (comando equivalente),
  `event-presets.js` (tipos predefinidos y payload de ejemplo por evento),
  `info-content.js` (textos de ayuda por campo) e `info-modal.js` (modal nativo de
  ayuda: cada campo tiene un botón **i** que abre el `<dialog>`),
  `console-panel.js`, `events-panel.js` y `ops-panel.js`.
- `public/assets/` — logo e íconos (favicon ico/png, apple-touch, android-chrome);
  `public/site.webmanifest` declara los íconos PWA.
- Express sirve `/styles` y `/js` con `express.static`; `GET /` lleva CSP estricta
  (`default-src 'self'`) y headers `nosniff` / `Referrer-Policy: no-referrer`.

Variables de entorno (Node lee `.env` nativo con `--env-file-if-exists` en `dev` y `start`):

```bash
# .env
WEBHOOK_SECRET=demo123
PORT=3000
DATABASE_PATH=data/events.db
WEBHOOK_RATE_LIMIT=120
LOG_LEVEL=info
```

| Variable               | Default          | Uso                                                                        |
| ---------------------- | ---------------- | -------------------------------------------------------------------------- |
| `PORT`                 | `3000`           | Puerto HTTP                                                                |
| `WEBHOOK_SECRET`       | —                | Secreto HMAC obligatorio para `POST /api/webhooks` (demo local: `demo123`) |
| `DATABASE_PATH`        | `data/events.db` | Archivo SQLite (`:memory:` en tests)                                       |
| `WEBHOOK_RATE_LIMIT`   | `120`            | Máximo de POST por minuto por IP (`0` desactiva)                           |
| `LOG_LEVEL`            | `info`           | Nivel de pino (`silent` en tests)                                          |
| `GIT_SHA` / `BUILD_AT` | `dev` / —        | Inyectados por la CI en la imagen                                          |

## Endpoints

- `GET /` — dashboard con consola de prueba end-to-end: select de tipo de evento con
  payload de ejemplo editable (firma HMAC en el navegador con Web Crypto, el secreto no
  se envía), botón **i** en cada campo que abre un modal con explicación de uso,
  envía firmado / sin firma / firma inválida / payload inválido, muestra
  status, `x-request-id` y un `curl` equivalente; lista eventos con filtro select y
  límite, detalle, borrado y chequeo de `/health`, `/ready`, `/version`.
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

## Bonus (deploy simulado como producción)

El job `despliegue-simulado` usa `environment: produccion` con required reviewers:
la aprobación manual pausa el job antes de imprimir `"Iniciando despliegue hacia Producción"`.
Solo corre en `main` (no en PRs) y despliega la imagen **por digest inmutable**
(`ghcr.io/gortega-strix/api-demo@sha256:...`) que expone la plantilla central como
`image-digest`.

Tras aprobar el deploy, el job levanta la imagen con ese secret, valida `/health`,
`/ready`, `/version` (SHA del commit), `/metrics`, `/docs`, firma un webhook real
con `WEBHOOK_SECRET` (202 + evento listado) y rechaza una firma inválida (401).
Para probar a mano con el dashboard usá el mismo valor del Environment secret.
