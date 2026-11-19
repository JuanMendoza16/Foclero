import { Router, type RequestHandler } from 'express';
import type { LinkController } from '../controllers/linkController.js';

export function createLinkRouter(
  controller: LinkController,
  authMiddleware: RequestHandler,
): Router {
  const router = Router({ mergeParams: true });

  router.use(authMiddleware);
  router.post('/', controller.create);
  router.delete('/:linkId', controller.remove);

  return router;
}
