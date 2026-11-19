import cors from 'cors';
import express, { Router, type RequestHandler } from 'express';
import { AuthController } from './controllers/authController.js';
import { BoardController } from './controllers/boardController.js';
import { IdeaController } from './controllers/ideaController.js';
import { SystemClock, type Clock } from './domain/clock.js';
import type { ImageStorage } from './domain/types.js';
import { createAuthMiddleware } from './middlewares/auth.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import type { BoardRepository } from './repositories/boardRepository.js';
import type { IdeaRepository } from './repositories/ideaRepository.js';
import type { UserRepository } from './repositories/userRepository.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createBoardRouter } from './routes/boardRoutes.js';
import { createIdeaRouter } from './routes/ideaRoutes.js';
import { AuthService } from './services/authService.js';
import { BoardService } from './services/boardService.js';
import { IdeaService } from './services/ideaService.js';

export interface AppDependencies {
  clock?: Clock;
  corsOrigin?: string;
  jwtSecret?: string;
  jwtExpiresIn?: string;
  bcryptSaltRounds?: number;
  userRepo?: UserRepository;
  boardRepo?: BoardRepository;
  ideaRepo?: IdeaRepository;
  imageStorage?: ImageStorage;
  registerExtraRoutes?: (apiRouter: Router, authMiddleware?: RequestHandler) => void;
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

  let authMiddleware: RequestHandler | undefined;

  if (deps.userRepo) {
    const jwtSecret = deps.jwtSecret ?? 'test-jwt-secret-must-be-at-least-32-chars';
    const authService = new AuthService(
      deps.userRepo,
      jwtSecret,
      deps.jwtExpiresIn ?? '8h',
      deps.bcryptSaltRounds ?? 10,
    );
    authMiddleware = createAuthMiddleware(authService);
    const authController = new AuthController(authService);
    apiRouter.use('/auth', createAuthRouter(authController, authMiddleware));
  }

  let boardService: BoardService | undefined;

  if (deps.boardRepo && authMiddleware) {
    boardService = new BoardService(deps.boardRepo, clock);
    const boardController = new BoardController(boardService);
    apiRouter.use('/boards', createBoardRouter(boardController, authMiddleware));
  }

  if (deps.ideaRepo && boardService && authMiddleware && deps.imageStorage) {
    const ideaService = new IdeaService(
      deps.ideaRepo,
      boardService,
      clock,
      deps.imageStorage,
    );
    const ideaController = new IdeaController(ideaService);
    apiRouter.use(
      '/boards/:boardId/ideas',
      createIdeaRouter(ideaController, authMiddleware),
    );
  }

  if (deps.registerExtraRoutes) {
    deps.registerExtraRoutes(apiRouter, authMiddleware);
  }

  app.use('/api', apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
