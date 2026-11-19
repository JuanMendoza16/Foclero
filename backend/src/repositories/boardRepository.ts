import type { QueryExecutor } from '../config/db.js';
import type { Board, BoardStatus } from '../domain/types.js';

export interface CreateBoardInput {
  title: string;
  description: string;
  inviteCode: string;
  closesAt: Date;
  ownerId: string;
}

export interface BoardRepository {
  create(input: CreateBoardInput): Promise<Board>;
  findById(id: string): Promise<Board | null>;
  findByInviteCode(inviteCode: string): Promise<Board | null>;
  findByOwner(ownerId: string): Promise<Board[]>;
  findByOwnerOrCollaborator(userId: string): Promise<Board[]>;
  findByMember(userId: string): Promise<Board[]>;
  addMember(boardId: string, userId: string): Promise<void>;
  isMember(boardId: string, userId: string): Promise<boolean>;
  addCollaborator(boardId: string, userId: string, grantedBy: string): Promise<void>;
  removeCollaborator(boardId: string, userId: string): Promise<boolean>;
  isCollaborator(boardId: string, userId: string): Promise<boolean>;
  updateStatus(
    boardId: string,
    expectedStatus: BoardStatus,
    nextStatus: BoardStatus,
  ): Promise<Board | null>;
}

interface BoardRow {
  id: string;
  title: string;
  description: string;
  invite_code: string;
  status: BoardStatus;
  closes_at: Date;
  owner_id: string;
  created_at: Date;
}

function mapBoardRow(row: BoardRow): Board {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    inviteCode: row.invite_code,
    status: row.status,
    closesAt: new Date(row.closes_at),
    ownerId: row.owner_id,
    createdAt: new Date(row.created_at),
  };
}

export class PgBoardRepository implements BoardRepository {
  constructor(private readonly db: QueryExecutor) {}

  async create(input: CreateBoardInput): Promise<Board> {
    const result = await this.db.query<BoardRow>(
      `INSERT INTO boards (title, description, invite_code, closes_at, owner_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, description, invite_code, status, closes_at, owner_id, created_at`,
      [input.title, input.description, input.inviteCode, input.closesAt, input.ownerId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to create board');
    }
    return mapBoardRow(row);
  }

  async findById(id: string): Promise<Board | null> {
    const result = await this.db.query<BoardRow>(
      `SELECT id, title, description, invite_code, status, closes_at, owner_id, created_at
       FROM boards
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapBoardRow(row) : null;
  }

  async findByInviteCode(inviteCode: string): Promise<Board | null> {
    const result = await this.db.query<BoardRow>(
      `SELECT id, title, description, invite_code, status, closes_at, owner_id, created_at
       FROM boards
       WHERE invite_code = $1`,
      [inviteCode],
    );
    const row = result.rows[0];
    return row ? mapBoardRow(row) : null;
  }

  async findByOwner(ownerId: string): Promise<Board[]> {
    const result = await this.db.query<BoardRow>(
      `SELECT id, title, description, invite_code, status, closes_at, owner_id, created_at
       FROM boards
       WHERE owner_id = $1
       ORDER BY created_at DESC`,
      [ownerId],
    );
    return result.rows.map(mapBoardRow);
  }

  async findByOwnerOrCollaborator(userId: string): Promise<Board[]> {
    const result = await this.db.query<BoardRow>(
      `SELECT DISTINCT b.id, b.title, b.description, b.invite_code, b.status, b.closes_at, b.owner_id, b.created_at
       FROM boards b
       LEFT JOIN board_collaborators bc ON bc.board_id = b.id
       WHERE b.owner_id = $1 OR bc.user_id = $1
       ORDER BY b.created_at DESC`,
      [userId],
    );
    return result.rows.map(mapBoardRow);
  }

  async addCollaborator(
    boardId: string,
    userId: string,
    grantedBy: string,
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO board_collaborators (board_id, user_id, granted_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (board_id, user_id) DO NOTHING`,
      [boardId, userId, grantedBy],
    );
  }

  async removeCollaborator(boardId: string, userId: string): Promise<boolean> {
    const result = await this.db.query(
      `DELETE FROM board_collaborators
       WHERE board_id = $1 AND user_id = $2`,
      [boardId, userId],
    );
    return (result.rowCount ?? 0) > 0;
  }

  async isCollaborator(boardId: string, userId: string): Promise<boolean> {
    const result = await this.db.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM board_collaborators WHERE board_id = $1 AND user_id = $2
       ) AS exists`,
      [boardId, userId],
    );
    return Boolean(result.rows[0]?.exists);
  }

  async findByMember(userId: string): Promise<Board[]> {
    const result = await this.db.query<BoardRow>(
      `SELECT b.id, b.title, b.description, b.invite_code, b.status, b.closes_at, b.owner_id, b.created_at
       FROM boards b
       INNER JOIN board_members bm ON bm.board_id = b.id
       WHERE bm.user_id = $1
       ORDER BY b.created_at DESC`,
      [userId],
    );
    return result.rows.map(mapBoardRow);
  }

  async addMember(boardId: string, userId: string): Promise<void> {
    await this.db.query(
      `INSERT INTO board_members (board_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (board_id, user_id) DO NOTHING`,
      [boardId, userId],
    );
  }

  async isMember(boardId: string, userId: string): Promise<boolean> {
    const result = await this.db.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM board_members WHERE board_id = $1 AND user_id = $2
       ) AS exists`,
      [boardId, userId],
    );
    return Boolean(result.rows[0]?.exists);
  }

  async updateStatus(
    boardId: string,
    expectedStatus: BoardStatus,
    nextStatus: BoardStatus,
  ): Promise<Board | null> {
    const result = await this.db.query<BoardRow>(
      `UPDATE boards
       SET status = $3
       WHERE id = $1 AND status = $2
       RETURNING id, title, description, invite_code, status, closes_at, owner_id, created_at`,
      [boardId, expectedStatus, nextStatus],
    );
    const row = result.rows[0];
    return row ? mapBoardRow(row) : null;
  }
}
