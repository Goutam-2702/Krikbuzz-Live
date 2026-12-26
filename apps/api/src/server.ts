import { app } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { realtimeBus } from './services/realtimeBus';
import { startDemoSimulator, stopDemoSimulator } from './services/simulatorService';
import { attachWebSocketServer } from './ws/wsServer';

const server = app.listen(env.API_PORT, '0.0.0.0', async () => {
  console.log(`Krikbuzz Live API listening on http://0.0.0.0:${env.API_PORT}`);
  await realtimeBus.initRedis();
  if (env.NODE_ENV !== 'test' && !env.SIMULATOR_DISABLED) {
    void startDemoSimulator();
  }
});

const wss = attachWebSocketServer(server);

async function shutdown(signal: string) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  await stopDemoSimulator();
  wss.close();
  await realtimeBus.close();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error(
    JSON.stringify({
      level: 'error',
      component: 'process',
      msg: 'Unhandled promise rejection',
      error: reason instanceof Error ? reason.message : String(reason),
    })
  );
});

process.on('uncaughtException', (err) => {
  console.error(
    JSON.stringify({
      level: 'fatal',
      component: 'process',
      msg: 'Uncaught exception',
      error: err.message,
    })
  );
  void shutdown('UNCAUGHT_EXCEPTION');
});
