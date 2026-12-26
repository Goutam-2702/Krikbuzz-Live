import { Router } from 'express';
import { Role } from '@prisma/client';
import * as matchController from '../controllers/matchController';
import * as predictionController from '../controllers/predictionController';
import * as chatController from '../controllers/chatController';
import * as aiController from '../controllers/aiController';
import * as analyticsController from '../controllers/analyticsController';
import { authenticate, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

router.get('/', matchController.listMatches);
router.get('/:id', matchController.getMatch);
router.get('/:id/balls', matchController.getMatchBalls);
router.get('/:id/scorecard', matchController.getMatchScorecard);
router.get('/:id/leaderboard', predictionController.getLeaderboard);
router.get('/:id/chat', chatController.getMessages);
router.get('/:id/commentary', aiController.getCommentary);
router.get('/:id/summaries', aiController.getSummaries);
router.get('/:id/analytics', analyticsController.getAnalytics);
router.get('/:id/players', analyticsController.getPlayerStats);
router.get('/:id/history', analyticsController.getHistory);
router.get('/:id/insights', analyticsController.getInsights);

router.get(
  '/:id/predictions',
  authenticate,
  predictionController.getMyPredictions
);
router.post(
  '/:id/predictions',
  authenticate,
  validateBody(predictionController.createPredictionSchema),
  predictionController.createPrediction
);

router.post(
  '/:id/chat',
  authenticate,
  validateBody(chatController.createChatSchema),
  chatController.postMessage
);

router.post(
  '/:id/ask',
  validateBody(aiController.askMatchSchema),
  aiController.askMatch
);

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
