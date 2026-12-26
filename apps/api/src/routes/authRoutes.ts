import { Router } from 'express';
import * as authController from '../controllers/authController';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

router.post('/signup', validateBody(authController.signupSchema), authController.signup);
router.post('/login', validateBody(authController.loginSchema), authController.login);
router.post('/google', validateBody(authController.googleLoginSchema), authController.googleLogin);
router.get('/me', authenticate, authController.me);
router.get('/me/stats', authenticate, authController.meStats);

export default router;
