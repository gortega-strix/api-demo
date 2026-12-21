export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'api-demo — Webhook receiver',
    version: '1.0.0',
    description:
      'Receptor de webhooks estilo GitHub con verificación HMAC-SHA256, persistencia SQLite, dedupe por delivery y observabilidad.',
  },
  tags: [
    { name: 'webhooks', description: 'Ingesta y consulta de eventos' },
    { name: 'ops', description: 'Salud, métricas y documentación' },
  ],
  paths: {
    '/': {
      get: {
        tags: ['ops'],
        summary: 'Dashboard HTML de eventos',
        responses: { '200': { description: 'HTML' } },
      },
    },
    '/health': {
      get: {
        tags: ['ops'],
        summary: 'Liveness',
        responses: {
          '200': {
            description: 'ok',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Health' } },
            },
          },
        },
      },
    },
    '/ready': {
      get: {
        tags: ['ops'],
        summary: 'Readiness: verifica la base',
        responses: {
          '200': {
            description: 'ready',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Readiness' } },
            },
          },
          '503': {
            description: 'no ready',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Readiness' } },
            },
          },
        },
      },
    },
    '/version': {
      get: {
        tags: ['ops'],
        summary: 'SHA del build y versión de Node',
        responses: {
          '200': {
            description: 'ok',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/Version' } },
            },
          },
        },
      },
    },
    '/metrics': {
      get: {
        tags: ['ops'],
        summary: 'Métricas en formato Prometheus',
        responses: { '200': { description: 'texto Prometheus' } },
      },
    },
    '/docs': {
      get: {
        tags: ['ops'],
        summary: 'Swagger UI',
        responses: { '200': { description: 'HTML' } },
      },
    },
    '/openapi.json': {
      get: {
        tags: ['ops'],
        summary: 'Este documento OpenAPI',
        responses: { '200': { description: 'OpenAPI JSON' } },
      },
    },
    '/api/webhooks': {
      post: {
        tags: ['webhooks'],
        summary: 'Recibe un webhook firmado',
        description:
          'Valida X-Hub-Signature-256 (HMAC-SHA256 del body crudo con WEBHOOK_SECRET) y persiste el evento. Deduplica por delivery.',
        security: [{ HubSignature256: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/WebhookInput' } },
          },
        },
        responses: {
          '202': {
            description: 'Aceptado (idempotente por delivery)',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/WebhookAccepted' } },
            },
          },
          '400': {
            description: 'Payload inválido',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          '401': {
            description: 'Firma inválida',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          '429': {
            description: 'Rate limit excedido',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
    '/api/events': {
      get: {
        tags: ['webhooks'],
        summary: 'Lista eventos recibidos (más nuevos primero)',
        parameters: [
          { name: 'type', in: 'query', required: false, schema: { type: 'string' } },
          {
            name: 'limit',
            in: 'query',
            required: false,
            schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
          },
        ],
        responses: {
          '200': {
            description: 'Lista',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/EventList' } },
            },
          },
        },
      },
      delete: {
        tags: ['webhooks'],
        summary: 'Borra todos los eventos guardados',
        responses: {
          '200': {
            description: 'Cantidad borrada',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/DeletedEvents' } },
            },
          },
        },
      },
    },
    '/api/events/{id}': {
      get: {
        tags: ['webhooks'],
        summary: 'Detalle de un evento',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': {
            description: 'Evento',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/WebhookEvent' } },
            },
          },
          '404': {
            description: 'No encontrado',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      HubSignature256: {
        type: 'apiKey',
        in: 'header',
        name: 'X-Hub-Signature-256',
        description: 'sha256=<hex> = HMAC-SHA256 del body crudo usando WEBHOOK_SECRET',
      },
    },
    schemas: {
      WebhookInput: {
        type: 'object',
        required: ['event', 'payload'],
        properties: {
          event: { type: 'string', minLength: 1, maxLength: 64 },
          payload: { type: 'object', additionalProperties: true },
          delivery: { type: 'string', minLength: 1, maxLength: 128 },
        },
      },
      WebhookAccepted: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          duplicate: { type: 'boolean' },
        },
      },
      WebhookEvent: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          event: { type: 'string' },
          payload: { type: 'object', additionalProperties: true },
          delivery: { type: 'string', nullable: true },
          receivedAt: { type: 'string', format: 'date-time' },
        },
      },
      EventList: {
        type: 'object',
        properties: {
          count: { type: 'integer' },
          events: { type: 'array', items: { $ref: '#/components/schemas/WebhookEvent' } },
        },
      },
      Health: {
        type: 'object',
        properties: { status: { type: 'string' }, uptime: { type: 'number' } },
      },
      Readiness: {
        type: 'object',
        properties: {
          ready: { type: 'boolean' },
          checks: { type: 'object', properties: { database: { type: 'string' } } },
        },
      },
      Version: {
        type: 'object',
        properties: {
          sha: { type: 'string' },
          builtAt: { type: 'string', nullable: true },
          node: { type: 'string' },
        },
      },
      Error: { type: 'object', properties: { error: { type: 'string' } } },
      DeletedEvents: { type: 'object', properties: { deleted: { type: 'integer' } } },
    },
  },
};
