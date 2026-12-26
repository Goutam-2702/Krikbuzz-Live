import { Router } from 'express';
import { Role } from '@prisma/client';
import * as matchController from '../controllers/matchController';
import { authenticate, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

router.get('/', matchController.listMatches);
router.get('/:id', matchController.getMatch);
router.get('/:id/balls', matchController.getMatchBalls);
router.get('/:id/scorecard', matchController.getMatchScorecard);

router.post(
  '/',
  authenticate,
  requireRole(Role.ADMIN),
  validateBody(matchController.createMatchSchema),
  matchController.createMatch
);

router.post(
  '/:id/simulate',
  authenticate,
  requireRole(Role.ADMIN),
  validateBody(matchController.simulateMatchSchema),
  matchController.simulateDelivery
);

export default router;
