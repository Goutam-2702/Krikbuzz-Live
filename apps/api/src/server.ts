import { app } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { startDemoSimulator, stopDemoSimulator } from './services/simulatorService';

const server = app.listen(env.API_PORT, () => {
  console.log(`Krikbuzz Live API listening on http://localhost:${env.API_PORT}`);
  if (env.NODE_ENV !== 'test') {
    void startDemoSimulator();
  }
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  await stopDemoSimulator();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
