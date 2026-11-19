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

const collaboratorEmailSchema = z.object({
  email: z.string().trim().email().max(255),
});

const collaboratorParamsSchema = z.object({
  boardId: z.string().uuid(),
  userId: z.string().uuid(),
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
    const detail = await this.boardService.getBoardDetail(req.user, boardId);
    res.status(200).json({
      board: serializeBoard(detail.board),
      ideas: detail.ideas.map((idea) => ({
        id: idea.id,
        boardId: idea.boardId,
        authorId: idea.authorId,
        content: idea.content,
        imageUrl: idea.imageUrl,
        isFeatured: idea.isFeatured,
        createdAt: idea.createdAt.toISOString(),
        updatedAt: idea.updatedAt.toISOString(),
      })),
      links: detail.links.map((link) => ({
        id: link.id,
        boardId: link.boardId,
        sourceId: link.sourceId,
        targetId: link.targetId,
        type: link.type,
        createdBy: link.createdBy,
        createdAt: link.createdAt.toISOString(),
      })),
      votes: detail.votes.map((vote) => ({
        id: vote.id,
        boardId: vote.boardId,
        ideaId: vote.ideaId,
        userId: vote.userId,
        createdAt: vote.createdAt.toISOString(),
      })),
    });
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

  grantCollaborator = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId } = boardIdParamSchema.parse(req.params);
    const { email } = collaboratorEmailSchema.parse(req.body);
    const collaborator = await this.boardService.grantCollaboratorAccess(
      req.user,
      boardId,
      email,
    );
    res.status(201).json({ collaborator });
  };

  revokeCollaborator = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId, userId } = collaboratorParamsSchema.parse(req.params);
    await this.boardService.revokeCollaboratorAccess(req.user, boardId, userId);
    res.status(204).send();
  };
}
