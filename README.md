# api-demo — Webhook receiver con HMAC (TypeScript)

Microservicio demo en Node 26 + TypeScript que recibe webhooks estilo GitHub,
verifica `X-Hub-Signature-256` con `WEBHOOK_SECRET` y los lista.

Toda la CI vive en `gortega-strix/ci-central`. Este repo solo la consume.
Sin `tsx` ni `ts-node`: Node 26 ejecuta los `.ts` nativo (type stripping);
`tsc` solo se usa para el build de producción (`rewriteRelativeImportExtensions`).

## Correr local

```bash
npm install
npm run typecheck   # tsc --noEmit (src + test)
npm test            # node --test directo sobre .ts
npm run dev         # node --watch src/index.ts
npm run build && npm start
```

## Probar firma

```bash
export WEBHOOK_SECRET=demo123
node -e "
const c=require('node:crypto');
const b=JSON.stringify({event:'push',payload:{ref:'main'}});
console.log('sha256='+c.createHmac('sha256',process.env.WEBHOOK_SECRET).update(b).digest('hex'));
console.log(b);
"
curl -X POST localhost:3000/api/webhooks \
  -H 'Content-Type: application/json' \
  -H 'X-Hub-Signature-256: sha256=...' \
  -d '{"event":"push","payload":{"ref":"main"}}'
```

## Endpoints

- `GET /health`, `GET /ready`, `GET /version` (expone `GIT_SHA` del tag)
- `POST /api/webhooks`, `GET /api/events`, `GET /api/events/:id`
- `GET /openapi.json`

## Bonus

El job `despliegue-simulado` usa `environment: produccion`.
Crealo en GitHub con tu usuario como required reviewer para la aprobación manual.
