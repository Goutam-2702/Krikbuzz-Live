import { Router } from 'express';
import { Role } from '@prisma/client';
import { prisma } from '../config/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { getAiDiagnostics } from '../services/aiProvider';
import { realtimeBus } from '../services/realtimeBus';
import { getSimulatorDiagnostics } from '../services/simulatorService';
import { getActiveWsClientCount } from '../ws/wsServer';

const router = Router();

router.get(
  '/diagnostics',
  authenticate,
  requireRole(Role.ADMIN),
  async (_req, res, next) => {
    try {
      let dbConnected = false;
      try {
        await prisma.$queryRaw`SELECT 1`;
        dbConnected = true;
      } catch {
        dbConnected = false;
      }

      const [latestBall, latestCommentary] = await Promise.all([
        prisma.ball.findFirst({
          where: { matchId: 'demo' },
          orderBy: { seq: 'desc' },
          select: { seq: true, createdAt: true },
        }),
        prisma.commentary.findFirst({
          where: { matchId: 'demo' },
          orderBy: { seq: 'desc' },
          select: { seq: true, source: true, provider: true, createdAt: true },
        }),
      ]);

      res.status(200).json({
        status: dbConnected ? 'healthy' : 'degraded',
        uptimeSeconds: Math.floor(process.uptime()),
        database: { connected: dbConnected },
        redis: { connected: realtimeBus.isRedisConnected() },
        websocket: { activeClients: getActiveWsClientCount() },
        simulator: getSimulatorDiagnostics(),
        ai: getAiDiagnostics(),
        latestDemoSeq: latestBall?.seq ?? 0,
        latestBallAt: latestBall?.createdAt?.toISOString() ?? null,
        latestCommentary: latestCommentary
          ? {
              seq: latestCommentary.seq,
              source: latestCommentary.source,
              provider: latestCommentary.provider,
              createdAt: latestCommentary.createdAt.toISOString(),
            }
          : null,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
