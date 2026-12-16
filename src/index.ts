import { app } from './app.ts';

const port = Number(process.env.PORT) || 3000;

const server = app.listen(port, (): void => {
  console.log(`api-demo escuchando en :${port}`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, (): void => {
    server.close((): void => {
      process.exit(0);
    });
    setTimeout((): void => {
      process.exit(0);
    }, 5000).unref();
  });
}
