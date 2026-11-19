import crypto from 'node:crypto';
import { isValidBoardTransition } from '../domain/boardStatus.js';
import type { Clock } from '../domain/clock.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../domain/errors.js';
import type { Board, BoardStatus, Idea, IdeaLink, Vote } from '../domain/types.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import type { BoardRepository } from '../repositories/boardRepository.js';
import type { IdeaRepository } from '../repositories/ideaRepository.js';
import type { LinkRepository } from '../repositories/linkRepository.js';
import type { UserRepository } from '../repositories/userRepository.js';
import type { VoteRepository } from '../repositories/voteRepository.js';

export interface CollaboratorInfo {
  userId: string;
  name: string;
  email: string;
}

export interface BoardDetail {
  board: Board;
  ideas: Idea[];
  links: IdeaLink[];
  votes: Vote[];
}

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
    private readonly ideaRepo?: IdeaRepository,
    private readonly linkRepo?: LinkRepository,
    private readonly voteRepo?: VoteRepository,
    private readonly userRepo?: UserRepository,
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
      return this.boardRepo.findByOwnerOrCollaborator(actor.id);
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
      if (board.ownerId === actor.id) {
        return board;
      }
      const collaborator = await this.boardRepo.isCollaborator(boardId, actor.id);
      if (!collaborator) {
        throw new ForbiddenError(
          'Only the board owner or an authorized collaborating DOCENTE can access this board',
        );
      }
      return board;
    }

    const member = await this.boardRepo.isMember(boardId, actor.id);
    if (!member) {
      throw new ForbiddenError('You must join this board using its inviteCode first');
    }

    return board;
  }

  async getBoardDetail(actor: AuthenticatedUser, boardId: string): Promise<BoardDetail> {
    const board = await this.assertCanAccessBoard(actor, boardId);
    const [ideas, links, votes] = await Promise.all([
      this.ideaRepo ? this.ideaRepo.findByBoard(boardId) : Promise.resolve([]),
      this.linkRepo ? this.linkRepo.findByBoard(boardId) : Promise.resolve([]),
      this.voteRepo ? this.voteRepo.findByBoard(boardId) : Promise.resolve([]),
    ]);
    return { board, ideas, links, votes };
  }

  async transitionStatus(
    actor: AuthenticatedUser,
    boardId: string,
    nextStatus: BoardStatus,
  ): Promise<Board> {
    if (actor.role !== 'DOCENTE') {
      throw new ForbiddenError('Only DOCENTE can change board status');
    }

    const board = await this.assertCanAccessBoard(actor, boardId);

    if (!isValidBoardTransition(board.status, nextStatus)) {
      throw new ConflictError(
        `Invalid status transition from ${board.status} to ${nextStatus}`,
      );
    }

    const updated = await this.boardRepo.updateStatus(boardId, board.status, nextStatus);
    if (!updated) {
      throw new ConflictError('Board status was already changed concurrently');
    }
    return updated;
  }

  async grantCollaboratorAccess(
    actor: AuthenticatedUser,
    boardId: string,
    email: string,
  ): Promise<CollaboratorInfo> {
    if (actor.role !== 'DOCENTE') {
      throw new ForbiddenError('Only the board owner DOCENTE can grant collaborator access');
    }

    const board = await this.boardRepo.findById(boardId);
    if (!board) {
      throw new NotFoundError('Board not found');
    }

    if (board.ownerId !== actor.id) {
      throw new ForbiddenError('Only the board owner can grant collaborator access');
    }

    if (!this.userRepo) {
      throw new Error('UserRepository is required for collaborator management');
    }

    const target = await this.userRepo.findByEmail(email.trim().toLowerCase());
    if (!target) {
      throw new NotFoundError('Target DOCENTE user not found');
    }

    if (target.role !== 'DOCENTE') {
      throw new ConflictError('Collaborator access can only be granted to DOCENTE users');
    }

    if (target.id === board.ownerId) {
      throw new ConflictError('Board owner already has full access');
    }

    await this.boardRepo.addCollaborator(boardId, target.id, actor.id);
    return { userId: target.id, name: target.name, email: target.email };
  }

  async revokeCollaboratorAccess(
    actor: AuthenticatedUser,
    boardId: string,
    targetUserId: string,
  ): Promise<void> {
    if (actor.role !== 'DOCENTE') {
      throw new ForbiddenError('Only the board owner DOCENTE can revoke collaborator access');
    }

    const board = await this.boardRepo.findById(boardId);
    if (!board) {
      throw new NotFoundError('Board not found');
    }

    if (board.ownerId !== actor.id) {
      throw new ForbiddenError('Only the board owner can revoke collaborator access');
    }

    const removed = await this.boardRepo.removeCollaborator(boardId, targetUserId);
    if (!removed) {
      throw new NotFoundError('Collaborator access not found');
    }
  }
}
