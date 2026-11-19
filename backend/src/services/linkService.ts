import { assertBoardEditable } from '../domain/boardStatus.js';
import type { Clock } from '../domain/clock.js';
import { ConflictError, NotFoundError } from '../domain/errors.js';
import type { IdeaLink, LinkType } from '../domain/types.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import type { IdeaRepository } from '../repositories/ideaRepository.js';
import type { LinkRepository } from '../repositories/linkRepository.js';
import type { BoardService } from './boardService.js';

export class LinkService {
  constructor(
    private readonly linkRepo: LinkRepository,
    private readonly ideaRepo: IdeaRepository,
    private readonly boardService: BoardService,
    private readonly clock: Clock,
  ) {}

  async createLink(
    actor: AuthenticatedUser,
    boardId: string,
    input: { sourceId: string; targetId: string; type: LinkType },
  ): Promise<IdeaLink> {
    const board = await this.boardService.assertCanAccessBoard(actor, boardId);
    assertBoardEditable(board, this.clock);

    if (input.sourceId === input.targetId) {
      throw new ConflictError('An idea cannot be linked to itself');
    }

    const [source, target] = await Promise.all([
      this.ideaRepo.findById(input.sourceId),
      this.ideaRepo.findById(input.targetId),
    ]);

    if (!source || !target) {
      throw new NotFoundError('Source or target idea not found');
    }

    if (source.boardId !== boardId || target.boardId !== boardId) {
      throw new ConflictError('Both ideas must belong to the same board');
    }

    return this.linkRepo.createWithIntegrityCheck({
      boardId,
      sourceId: input.sourceId,
      targetId: input.targetId,
      type: input.type,
      createdBy: actor.id,
    });
  }

  async deleteLink(
    actor: AuthenticatedUser,
    boardId: string,
    linkId: string,
  ): Promise<void> {
    const board = await this.boardService.assertCanAccessBoard(actor, boardId);
    assertBoardEditable(board, this.clock);

    const link = await this.linkRepo.findById(linkId);
    if (!link || link.boardId !== boardId) {
      throw new NotFoundError('Link not found');
    }

    await this.linkRepo.delete(linkId);
  }
}
