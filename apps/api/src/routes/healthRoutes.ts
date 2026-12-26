import { Router } from 'express';
import { prisma } from '../config/prisma';
import { realtimeBus } from '../services/realtimeBus';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

router.get('/ready', async (_req, res) => {
  let dbOk = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }

  const redisOk = realtimeBus.isRedisConnected();
  const status = dbOk ? 'ready' : 'degraded';

  res.status(dbOk ? 200 : 503).json({
    status,
    database: dbOk ? 'connected' : 'disconnected',
    redis: redisOk ? 'connected' : 'not_configured_or_disconnected',
  });
});

export default router;
