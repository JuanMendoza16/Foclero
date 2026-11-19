import crypto from 'node:crypto';
import { ConflictError } from '../../src/domain/errors.js';
import type { Board, BoardStatus, User } from '../../src/domain/types.js';
import type { BoardRepository, CreateBoardInput } from '../../src/repositories/boardRepository.js';
import type { CreateUserInput, UserRepository } from '../../src/repositories/userRepository.js';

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

  async updateStatus(boardId: string, status: BoardStatus): Promise<Board | null> {
    const board = this.boards.get(boardId);
    if (!board) {
      return null;
    }
    const updated: Board = { ...board, status };
    this.boards.set(boardId, updated);
    return updated;
  }
}
