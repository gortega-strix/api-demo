export const INFO_CONTENT = {
  event: {
    title: 'Evento',
    paragraphs: [
      'Es el tipo de evento del webhook. Los presets imitan los eventos más comunes de GitHub: push, pull_request, ping, release e issues.',
      'Al elegir uno se carga automáticamente un payload de ejemplo editable para ese tipo; podés modificarlo libremente antes de enviar.',
      'El backend acepta cualquier texto de 1 a 64 caracteres como tipo de evento; si lo dejás vacío, responde 400 payload inválido.',
    ],
  },
  delivery: {
    title: 'Delivery (opcional)',
    paragraphs: [
      'Es el identificador único de una entrega (en GitHub real viaja en el header X-GitHub-Delivery). La deduplicación es idempotente: sirve para no procesar dos veces el mismo webhook.',
      'Si reenviás el mismo delivery, el servidor responde 202 con duplicate: true, el mismo id y no crea otro evento.',
      'Dejalo vacío si no necesitás probar idempotencia; podés escribir cualquier texto de hasta 128 caracteres.',
    ],
  },
  payload: {
    title: 'Payload (JSON)',
    paragraphs: [
      'Es el cuerpo del evento: los datos que manda el emisor. Tiene que ser JSON válido; si está mal formado, la consola lo bloquea antes de enviar.',
      'La firma HMAC se calcula sobre el body crudo final que se envía (el JSON con event, payload y delivery), no sobre el payload por separado: por eso el servidor verifica con el body exacto.',
      'El servidor valida el shape con Zod: event string de 1 a 64, payload objeto y delivery opcional string de 1 a 128. Si no cumple, devuelve 400.',
    ],
  },
  secret: {
    title: 'WEBHOOK_SECRET',
    paragraphs: [
      'Es el secreto compartido que usa el servidor para verificar la firma HMAC-SHA256 del body (header X-Hub-Signature-256: sha256=<hex>).',
      'Se queda en tu navegador: Web Crypto calcula la firma localmente y el secreto nunca se envía a la API ni se guarda. Tiene que ser idéntico al WEBHOOK_SECRET con el que corre el servidor; si no coincide, responde 401 firma inválida.',
      'En la demo local y en la guía del README usamos demo123. En el Environment produccion de GitHub Actions se usa un valor propio que el deploy pasa al contenedor.',
    ],
  },
  filter: {
    title: 'Filtrar por tipo',
    paragraphs: [
      'Filtra los eventos guardados por tipo usando GET /api/events?type=... El select limita a los tipos del preset para evitar errores de tipeo.',
      'Elegí "Todos los tipos" para ver la lista completa (sin filtro) o uno de los eventos para ver solo ese tipo.',
    ],
  },
  limit: {
    title: 'Mostrar (límite)',
    paragraphs: [
      'Define cuántos eventos pedir y mostrar como máximo (10, 20, 50 o 100). Se consulta con GET /api/events?limit=...',
      'El servidor guarda solo los últimos 100 eventos y los devuelve del más nuevo al más viejo; los límites válidos van de 1 a 100.',
    ],
  },
};
