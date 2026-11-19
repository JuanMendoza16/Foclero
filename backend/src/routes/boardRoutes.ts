import { Router, type RequestHandler } from 'express';
import type { BoardController } from '../controllers/boardController.js';
import { requireRole } from '../middlewares/auth.js';

export function createBoardRouter(
  controller: BoardController,
  authMiddleware: RequestHandler,
): Router {
  const router = Router();

  router.use(authMiddleware);
  router.post('/', requireRole('DOCENTE'), controller.create);
  router.get('/', controller.list);
  router.post('/join', requireRole('ESTUDIANTE'), controller.join);
  router.get('/:boardId', controller.getById);
  router.patch('/:boardId/status', requireRole('DOCENTE'), controller.updateStatus);
  router.post(
    '/:boardId/collaborators',
    requireRole('DOCENTE'),
    controller.grantCollaborator,
  );
  router.delete(
    '/:boardId/collaborators/:userId',
    requireRole('DOCENTE'),
    controller.revokeCollaborator,
  );

  return router;
}
