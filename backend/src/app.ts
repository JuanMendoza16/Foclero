import cors from 'cors';
import express, { Router } from 'express';
import { SystemClock, type Clock } from './domain/clock.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

export interface AppDependencies {
  clock?: Clock;
  corsOrigin?: string;
  registerExtraRoutes?: (apiRouter: Router) => void;
}

export function createApp(deps: AppDependencies = {}) {
  const clock = deps.clock ?? new SystemClock();
  const app = express();

  app.use(
    cors({
      origin: deps.corsOrigin ?? 'http://localhost:5173',
    }),
  );
  app.use(express.json());

  const apiRouter = Router();

  apiRouter.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: clock.now().toISOString(),
    });
  });

  if (deps.registerExtraRoutes) {
    deps.registerExtraRoutes(apiRouter);
  }

  app.use('/api', apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
