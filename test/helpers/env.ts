// Debe importarse PRIMERO en cada archivo de test: fija el entorno
// antes de que se evalúen los módulos de la app.
process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'silent';
process.env.DATABASE_PATH = process.env.DATABASE_PATH || ':memory:';
