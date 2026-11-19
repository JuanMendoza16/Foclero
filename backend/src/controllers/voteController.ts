import type { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../domain/errors.js';
import type { Vote } from '../domain/types.js';
import type { VoteService } from '../services/voteService.js';

const voteParamsSchema = z.object({
  boardId: z.string().uuid(),
  ideaId: z.string().uuid(),
});

function serializeVote(vote: Vote) {
  return {
    id: vote.id,
    boardId: vote.boardId,
    ideaId: vote.ideaId,
    userId: vote.userId,
    createdAt: vote.createdAt.toISOString(),
  };
}

export class VoteController {
  constructor(private readonly voteService: VoteService) {}

  cast = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId, ideaId } = voteParamsSchema.parse(req.params);
    const vote = await this.voteService.castVote(req.user, boardId, ideaId);
    res.status(201).json({ vote: serializeVote(vote) });
  };

  withdraw = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId, ideaId } = voteParamsSchema.parse(req.params);
    await this.voteService.withdrawVote(req.user, boardId, ideaId);
    res.status(204).send();
  };
}
