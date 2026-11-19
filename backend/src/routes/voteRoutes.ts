import { Router, type RequestHandler } from 'express';
import type { VoteController } from '../controllers/voteController.js';
import { requireRole } from '../middlewares/auth.js';

export function createVoteRouter(
  controller: VoteController,
  authMiddleware: RequestHandler,
): Router {
  const router = Router({ mergeParams: true });

  router.use(authMiddleware);
  router.post('/', requireRole('ESTUDIANTE'), controller.cast);
  router.delete('/', requireRole('ESTUDIANTE'), controller.withdraw);

  return router;
}
