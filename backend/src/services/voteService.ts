import { ConflictError, ForbiddenError, NotFoundError } from '../domain/errors.js';
import type { Vote } from '../domain/types.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import type { IdeaRepository } from '../repositories/ideaRepository.js';
import type { VoteRepository } from '../repositories/voteRepository.js';
import type { BoardService } from './boardService.js';

export const MAX_VOTES_PER_STUDENT = 3; // RN-13

export class VoteService {
  constructor(
    private readonly voteRepo: VoteRepository,
    private readonly ideaRepo: IdeaRepository,
    private readonly boardService: BoardService,
  ) {}

  async castVote(
    actor: AuthenticatedUser,
    boardId: string,
    ideaId: string,
  ): Promise<Vote> {
    if (actor.role !== 'ESTUDIANTE') {
      throw new ForbiddenError('Only ESTUDIANTE can cast votes');
    }

    const board = await this.boardService.assertCanAccessBoard(actor, boardId);
    if (board.status !== 'VOTACIÓN') {
      throw new ConflictError('Votes can only be cast while board is in VOTACIÓN status');
    }

    const idea = await this.ideaRepo.findById(ideaId);
    if (!idea || idea.boardId !== boardId) {
      throw new NotFoundError('Idea not found');
    }

    if (idea.authorId === actor.id) {
      throw new ForbiddenError('You cannot vote for your own idea');
    }

    return this.voteRepo.createWithLimitCheck(
      { boardId, ideaId, userId: actor.id },
      MAX_VOTES_PER_STUDENT,
    );
  }

  async withdrawVote(
    actor: AuthenticatedUser,
    boardId: string,
    ideaId: string,
  ): Promise<void> {
    if (actor.role !== 'ESTUDIANTE') {
      throw new ForbiddenError('Only ESTUDIANTE can withdraw votes');
    }

    const board = await this.boardService.assertCanAccessBoard(actor, boardId);
    if (board.status !== 'VOTACIÓN') {
      throw new ConflictError(
        'Votes can only be withdrawn while board is in VOTACIÓN status',
      );
    }

    const deleted = await this.voteRepo.deleteByIdeaAndUser(boardId, ideaId, actor.id);
    if (!deleted) {
      throw new NotFoundError('Vote not found');
    }
  }
}
