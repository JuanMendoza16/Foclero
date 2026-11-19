import { Router, type RequestHandler } from 'express';
import type { IdeaController } from '../controllers/ideaController.js';
import { requireRole } from '../middlewares/auth.js';
import { uploadSingleImage } from '../middlewares/upload.js';

export function createIdeaRouter(
  controller: IdeaController,
  authMiddleware: RequestHandler,
): Router {
  const router = Router({ mergeParams: true });

  router.use(authMiddleware);
  router.post('/', uploadSingleImage, controller.create);
  router.patch('/:ideaId', uploadSingleImage, controller.update);
  router.delete('/:ideaId', controller.remove);
  router.patch('/:ideaId/feature', requireRole('DOCENTE'), controller.feature);

  return router;
}
