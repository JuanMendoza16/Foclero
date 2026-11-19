import crypto from 'node:crypto';
import { ConflictError } from '../../src/domain/errors.js';
import { wouldCreateCycle } from '../../src/domain/graph.js';
import type {
  Board,
  BoardStatus,
  Idea,
  IdeaLink,
  ImageStorage,
  UploadedImage,
  User,
  Vote,
} from '../../src/domain/types.js';
import type { BoardRepository, CreateBoardInput } from '../../src/repositories/boardRepository.js';
import type {
  CreateIdeaRecordInput,
  IdeaRepository,
  UpdateIdeaRecordInput,
} from '../../src/repositories/ideaRepository.js';
import type {
  CreateLinkRecordInput,
  LinkRepository,
} from '../../src/repositories/linkRepository.js';
import type { CreateUserInput, UserRepository } from '../../src/repositories/userRepository.js';
import type {
  CreateVoteRecordInput,
  VoteRepository,
} from '../../src/repositories/voteRepository.js';

export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>();

  async findByEmail(email: string): Promise<User | null> {
    for (const user of this.users.values()) {
      if (user.email === email) {
        return user;
      }
    }
    return null;
  }

  async findById(id: string): Promise<User | null> {
    return this.users.get(id) ?? null;
  }

  async create(input: CreateUserInput): Promise<User> {
    if (await this.findByEmail(input.email)) {
      throw new ConflictError('Email is already registered');
    }
    const user: User = {
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: new Date(),
    };
    this.users.set(user.id, user);
    return user;
  }
}

export class InMemoryBoardRepository implements BoardRepository {
  private readonly boards = new Map<string, Board>();
  private readonly members = new Set<string>();
  private readonly collaborators = new Set<string>();

  private memberKey(boardId: string, userId: string): string {
    return `${boardId}:${userId}`;
  }

  async create(input: CreateBoardInput): Promise<Board> {
    const board: Board = {
      id: crypto.randomUUID(),
      title: input.title,
      description: input.description,
      inviteCode: input.inviteCode,
      status: 'ABIERTA',
      closesAt: new Date(input.closesAt),
      ownerId: input.ownerId,
      createdAt: new Date(),
    };
    this.boards.set(board.id, board);
    return board;
  }

  async findById(id: string): Promise<Board | null> {
    return this.boards.get(id) ?? null;
  }

  async findByInviteCode(inviteCode: string): Promise<Board | null> {
    for (const board of this.boards.values()) {
      if (board.inviteCode === inviteCode) {
        return board;
      }
    }
    return null;
  }

  async findByOwner(ownerId: string): Promise<Board[]> {
    return [...this.boards.values()].filter((b) => b.ownerId === ownerId);
  }

  async findByOwnerOrCollaborator(userId: string): Promise<Board[]> {
    return [...this.boards.values()].filter(
      (b) => b.ownerId === userId || this.collaborators.has(this.memberKey(b.id, userId)),
    );
  }

  async addCollaborator(
    boardId: string,
    userId: string,
    _grantedBy: string,
  ): Promise<void> {
    this.collaborators.add(this.memberKey(boardId, userId));
  }

  async removeCollaborator(boardId: string, userId: string): Promise<boolean> {
    return this.collaborators.delete(this.memberKey(boardId, userId));
  }

  async isCollaborator(boardId: string, userId: string): Promise<boolean> {
    return this.collaborators.has(this.memberKey(boardId, userId));
  }

  async findByMember(userId: string): Promise<Board[]> {
    return [...this.boards.values()].filter((b) =>
      this.members.has(this.memberKey(b.id, userId)),
    );
  }

  async addMember(boardId: string, userId: string): Promise<void> {
    this.members.add(this.memberKey(boardId, userId));
  }

  async isMember(boardId: string, userId: string): Promise<boolean> {
    return this.members.has(this.memberKey(boardId, userId));
  }

  async updateStatus(
    boardId: string,
    expectedStatus: BoardStatus,
    nextStatus: BoardStatus,
  ): Promise<Board | null> {
    const board = this.boards.get(boardId);
    if (!board || board.status !== expectedStatus) {
      return null;
    }
    const updated: Board = { ...board, status: nextStatus };
    this.boards.set(boardId, updated);
    return updated;
  }
}

export class InMemoryIdeaRepository implements IdeaRepository {
  private readonly ideas = new Map<string, Idea>();

  async findById(id: string): Promise<Idea | null> {
    return this.ideas.get(id) ?? null;
  }

  async findByBoard(boardId: string): Promise<Idea[]> {
    return [...this.ideas.values()].filter((i) => i.boardId === boardId);
  }

  async countByBoardAndAuthor(boardId: string, authorId: string): Promise<number> {
    let count = 0;
    for (const idea of this.ideas.values()) {
      if (idea.boardId === boardId && idea.authorId === authorId) {
        count++;
      }
    }
    return count;
  }

  async createWithLimitCheck(
    input: CreateIdeaRecordInput,
    maxIdeas: number,
  ): Promise<Idea> {
    const count = await this.countByBoardAndAuthor(input.boardId, input.authorId);
    if (count >= maxIdeas) {
      throw new ConflictError(
        `Maximum of ${maxIdeas} active ideas per participant per board reached`,
      );
    }
    const now = new Date();
    const idea: Idea = {
      id: crypto.randomUUID(),
      boardId: input.boardId,
      authorId: input.authorId,
      content: input.content,
      imageUrl: input.imageUrl,
      imageStoragePath: input.imageStoragePath,
      isFeatured: false,
      createdAt: now,
      updatedAt: now,
    };
    this.ideas.set(idea.id, idea);
    return idea;
  }

  async update(id: string, input: UpdateIdeaRecordInput): Promise<Idea | null> {
    const current = this.ideas.get(id);
    if (!current) {
      return null;
    }
    const updated: Idea = {
      ...current,
      content: input.content !== undefined ? input.content : current.content,
      imageUrl: input.imageUrl !== undefined ? input.imageUrl : current.imageUrl,
      imageStoragePath:
        input.imageStoragePath !== undefined
          ? input.imageStoragePath
          : current.imageStoragePath,
      updatedAt: input.updatedAt,
    };
    this.ideas.set(id, updated);
    return updated;
  }

  async setFeatured(
    id: string,
    isFeatured: boolean,
    updatedAt: Date,
  ): Promise<Idea | null> {
    const current = this.ideas.get(id);
    if (!current) {
      return null;
    }
    const updated: Idea = { ...current, isFeatured, updatedAt };
    this.ideas.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return this.ideas.delete(id);
  }
}

export class InMemoryImageStorage implements ImageStorage {
  public readonly stored = new Map<string, { buffer: Buffer; mimeType: string }>();
  public readonly deletedPaths: string[] = [];

  async upload(params: {
    buffer: Buffer;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    originalName: string;
  }): Promise<UploadedImage> {
    const storagePath = `ideas/${crypto.randomUUID()}-${params.originalName}`;
    this.stored.set(storagePath, { buffer: params.buffer, mimeType: params.mimeType });
    return {
      url: `https://fake.supabase.co/storage/v1/object/public/foclero-ideas/${storagePath}`,
      storagePath,
    };
  }

  async delete(storagePath: string): Promise<void> {
    this.stored.delete(storagePath);
    this.deletedPaths.push(storagePath);
  }
}

export class InMemoryLinkRepository implements LinkRepository {
  private readonly links = new Map<string, IdeaLink>();

  async findById(id: string): Promise<IdeaLink | null> {
    return this.links.get(id) ?? null;
  }

  async findByBoard(boardId: string): Promise<IdeaLink[]> {
    return [...this.links.values()].filter((l) => l.boardId === boardId);
  }

  async createWithIntegrityCheck(input: CreateLinkRecordInput): Promise<IdeaLink> {
    for (const existing of this.links.values()) {
      if (
        existing.sourceId === input.sourceId &&
        existing.targetId === input.targetId &&
        existing.type === input.type
      ) {
        throw new ConflictError('Duplicate link already exists');
      }
    }

    if (input.type === 'DEPENDE_DE') {
      const depEdges = [...this.links.values()]
        .filter((l) => l.boardId === input.boardId && l.type === 'DEPENDE_DE')
        .map((l) => ({ sourceId: l.sourceId, targetId: l.targetId }));

      if (
        wouldCreateCycle(depEdges, {
          sourceId: input.sourceId,
          targetId: input.targetId,
        })
      ) {
        throw new ConflictError(
          'DEPENDE_DE link rejected: would create a cycle in the dependency graph',
        );
      }
    }

    const link: IdeaLink = {
      id: crypto.randomUUID(),
      boardId: input.boardId,
      sourceId: input.sourceId,
      targetId: input.targetId,
      type: input.type,
      createdBy: input.createdBy,
      createdAt: new Date(),
    };
    this.links.set(link.id, link);
    return link;
  }

  async delete(id: string): Promise<boolean> {
    return this.links.delete(id);
  }
}

export class InMemoryVoteRepository implements VoteRepository {
  private readonly votes = new Map<string, Vote>();

  async findByBoard(boardId: string): Promise<Vote[]> {
    return [...this.votes.values()].filter((v) => v.boardId === boardId);
  }

  async createWithLimitCheck(
    input: CreateVoteRecordInput,
    maxVotes: number,
  ): Promise<Vote> {
    let activeCount = 0;
    for (const existing of this.votes.values()) {
      if (existing.ideaId === input.ideaId && existing.userId === input.userId) {
        throw new ConflictError('You have already voted for this idea');
      }
      if (existing.boardId === input.boardId && existing.userId === input.userId) {
        activeCount++;
      }
    }

    if (activeCount >= maxVotes) {
      throw new ConflictError(
        `Maximum of ${maxVotes} active votes per student per board reached`,
      );
    }

    const vote: Vote = {
      id: crypto.randomUUID(),
      boardId: input.boardId,
      ideaId: input.ideaId,
      userId: input.userId,
      createdAt: new Date(),
    };
    this.votes.set(vote.id, vote);
    return vote;
  }

  async deleteByIdeaAndUser(
    boardId: string,
    ideaId: string,
    userId: string,
  ): Promise<boolean> {
    for (const [id, vote] of this.votes.entries()) {
      if (
        vote.boardId === boardId &&
        vote.ideaId === ideaId &&
        vote.userId === userId
      ) {
        this.votes.delete(id);
        return true;
      }
    }
    return false;
  }
}
