import crypto from 'node:crypto';
import { isValidBoardTransition } from '../domain/boardStatus.js';
import type { Clock } from '../domain/clock.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../domain/errors.js';
import type { Board, BoardStatus } from '../domain/types.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import type { BoardRepository } from '../repositories/boardRepository.js';

export interface CreateBoardCommand {
  title: string;
  description: string;
  closesAt: Date;
}

function generateInviteCode(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

export class BoardService {
  constructor(
    private readonly boardRepo: BoardRepository,
    private readonly clock: Clock,
  ) {}

  async createBoard(actor: AuthenticatedUser, input: CreateBoardCommand): Promise<Board> {
    if (actor.role !== 'DOCENTE') {
      throw new ForbiddenError('Only DOCENTE can create boards');
    }

    if (input.closesAt.getTime() <= this.clock.now().getTime()) {
      throw new ConflictError('closesAt must be strictly after current time');
    }

    let inviteCode = generateInviteCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await this.boardRepo.findByInviteCode(inviteCode);
      if (!existing) {
        break;
      }
      inviteCode = generateInviteCode();
    }

    return this.boardRepo.create({
      title: input.title.trim(),
      description: input.description.trim(),
      inviteCode,
      closesAt: input.closesAt,
      ownerId: actor.id,
    });
  }

  async listBoards(actor: AuthenticatedUser): Promise<Board[]> {
    if (actor.role === 'DOCENTE') {
      return this.boardRepo.findByOwner(actor.id);
    }
    return this.boardRepo.findByMember(actor.id);
  }

  async joinBoard(actor: AuthenticatedUser, rawInviteCode: string): Promise<Board> {
    if (actor.role !== 'ESTUDIANTE') {
      throw new ForbiddenError('Only ESTUDIANTE can join boards via inviteCode');
    }

    const inviteCode = rawInviteCode.trim().toUpperCase();
    const board = await this.boardRepo.findByInviteCode(inviteCode);
    if (!board) {
      throw new NotFoundError('Board not found for the provided inviteCode');
    }

    await this.boardRepo.addMember(board.id, actor.id);
    return board;
  }

  async assertCanAccessBoard(actor: AuthenticatedUser, boardId: string): Promise<Board> {
    const board = await this.boardRepo.findById(boardId);
    if (!board) {
      throw new NotFoundError('Board not found');
    }

    if (actor.role === 'DOCENTE') {
      return board;
    }

    const member = await this.boardRepo.isMember(boardId, actor.id);
    if (!member) {
      throw new ForbiddenError('You must join this board using its inviteCode first');
    }

    return board;
  }

  async getBoard(actor: AuthenticatedUser, boardId: string): Promise<Board> {
    return this.assertCanAccessBoard(actor, boardId);
  }

  async transitionStatus(
    actor: AuthenticatedUser,
    boardId: string,
    nextStatus: BoardStatus,
  ): Promise<Board> {
    if (actor.role !== 'DOCENTE') {
      throw new ForbiddenError('Only DOCENTE can change board status');
    }

    const board = await this.boardRepo.findById(boardId);
    if (!board) {
      throw new NotFoundError('Board not found');
    }

    if (!isValidBoardTransition(board.status, nextStatus)) {
      throw new ConflictError(
        `Invalid status transition from ${board.status} to ${nextStatus}`,
      );
    }

    const updated = await this.boardRepo.updateStatus(boardId, nextStatus);
    if (!updated) {
      throw new NotFoundError('Board not found');
    }
    return updated;
  }
}
