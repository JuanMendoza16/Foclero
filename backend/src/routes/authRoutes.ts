import { Router, type RequestHandler } from 'express';
import type { AuthController } from '../controllers/authController.js';

export function createAuthRouter(
  controller: AuthController,
  authMiddleware: RequestHandler,
): Router {
  const router = Router();

  router.post('/register', controller.register);
  router.post('/login', controller.login);
  router.get('/me', authMiddleware, controller.me);

  return router;
}
