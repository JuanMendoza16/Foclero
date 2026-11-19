import type { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../domain/errors.js';
import type { Board } from '../domain/types.js';
import type { BoardService } from '../services/boardService.js';

const createBoardSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).default(''),
  closesAt: z.string().datetime({ offset: true }).transform((v) => new Date(v)),
});

const joinBoardSchema = z.object({
  inviteCode: z.string().trim().min(1).max(16),
});

const updateStatusSchema = z.object({
  status: z.enum(['ABIERTA', 'VOTACIÓN', 'CERRADA']),
});

const boardIdParamSchema = z.object({
  boardId: z.string().uuid(),
});

function serializeBoard(board: Board) {
  return {
    id: board.id,
    title: board.title,
    description: board.description,
    inviteCode: board.inviteCode,
    status: board.status,
    closesAt: board.closesAt.toISOString(),
    ownerId: board.ownerId,
    createdAt: board.createdAt.toISOString(),
  };
}

export class BoardController {
  constructor(private readonly boardService: BoardService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const data = createBoardSchema.parse(req.body);
    const board = await this.boardService.createBoard(req.user, data);
    res.status(201).json({ board: serializeBoard(board) });
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const boards = await this.boardService.listBoards(req.user);
    res.status(200).json({ boards: boards.map(serializeBoard) });
  };

  join = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const data = joinBoardSchema.parse(req.body);
    const board = await this.boardService.joinBoard(req.user, data.inviteCode);
    res.status(200).json({ board: serializeBoard(board) });
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId } = boardIdParamSchema.parse(req.params);
    const board = await this.boardService.getBoard(req.user, boardId);
    res.status(200).json({ board: serializeBoard(board) });
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId } = boardIdParamSchema.parse(req.params);
    const { status } = updateStatusSchema.parse(req.body);
    const board = await this.boardService.transitionStatus(req.user, boardId, status);
    res.status(200).json({ board: serializeBoard(board) });
  };
}
