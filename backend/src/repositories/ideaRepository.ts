import type { Pool } from 'pg';
import { withTransaction } from '../config/db.js';
import { ConflictError } from '../domain/errors.js';
import type { Idea } from '../domain/types.js';

export interface CreateIdeaRecordInput {
  boardId: string;
  authorId: string;
  content: string;
  imageUrl: string | null;
  imageStoragePath: string | null;
}

export interface UpdateIdeaRecordInput {
  content?: string;
  imageUrl?: string | null;
  imageStoragePath?: string | null;
  updatedAt: Date;
}

export interface IdeaRepository {
  findById(id: string): Promise<Idea | null>;
  findByBoard(boardId: string): Promise<Idea[]>;
  countByBoardAndAuthor(boardId: string, authorId: string): Promise<number>;
  createWithLimitCheck(input: CreateIdeaRecordInput, maxIdeas: number): Promise<Idea>;
  update(id: string, input: UpdateIdeaRecordInput): Promise<Idea | null>;
  setFeatured(id: string, isFeatured: boolean, updatedAt: Date): Promise<Idea | null>;
  delete(id: string): Promise<boolean>;
}

interface IdeaRow {
  id: string;
  board_id: string;
  author_id: string;
  content: string;
  image_url: string | null;
  image_storage_path: string | null;
  is_featured: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapIdeaRow(row: IdeaRow): Idea {
  return {
    id: row.id,
    boardId: row.board_id,
    authorId: row.author_id,
    content: row.content,
    imageUrl: row.image_url,
    imageStoragePath: row.image_storage_path,
    isFeatured: row.is_featured,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class PgIdeaRepository implements IdeaRepository {
  constructor(private readonly pool: Pool) {}

  async findById(id: string): Promise<Idea | null> {
    const result = await this.pool.query<IdeaRow>(
      `SELECT id, board_id, author_id, content, image_url, image_storage_path, is_featured, created_at, updated_at
       FROM ideas
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapIdeaRow(row) : null;
  }

  async findByBoard(boardId: string): Promise<Idea[]> {
    const result = await this.pool.query<IdeaRow>(
      `SELECT id, board_id, author_id, content, image_url, image_storage_path, is_featured, created_at, updated_at
       FROM ideas
       WHERE board_id = $1
       ORDER BY is_featured DESC, created_at ASC`,
      [boardId],
    );
    return result.rows.map(mapIdeaRow);
  }

  async countByBoardAndAuthor(boardId: string, authorId: string): Promise<number> {
    const result = await this.pool.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM ideas
       WHERE board_id = $1 AND author_id = $2`,
      [boardId, authorId],
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  async createWithLimitCheck(
    input: CreateIdeaRecordInput,
    maxIdeas: number,
  ): Promise<Idea> {
    return withTransaction(this.pool, async (client) => {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        [input.boardId, input.authorId],
      );

      const countRes = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM ideas
         WHERE board_id = $1 AND author_id = $2`,
        [input.boardId, input.authorId],
      );
      if (Number(countRes.rows[0]?.count ?? 0) >= maxIdeas) {
        throw new ConflictError(
          `Maximum of ${maxIdeas} active ideas per participant per board reached`,
        );
      }

      const insertRes = await client.query<IdeaRow>(
        `INSERT INTO ideas (board_id, author_id, content, image_url, image_storage_path)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, board_id, author_id, content, image_url, image_storage_path, is_featured, created_at, updated_at`,
        [
          input.boardId,
          input.authorId,
          input.content,
          input.imageUrl,
          input.imageStoragePath,
        ],
      );
      const row = insertRes.rows[0];
      if (!row) {
        throw new Error('Failed to insert idea');
      }
      return mapIdeaRow(row);
    });
  }

  async update(id: string, input: UpdateIdeaRecordInput): Promise<Idea | null> {
    const current = await this.findById(id);
    if (!current) {
      return null;
    }

    const nextContent = input.content !== undefined ? input.content : current.content;
    const nextImageUrl = input.imageUrl !== undefined ? input.imageUrl : current.imageUrl;
    const nextStoragePath =
      input.imageStoragePath !== undefined
        ? input.imageStoragePath
        : current.imageStoragePath;

    const result = await this.pool.query<IdeaRow>(
      `UPDATE ideas
       SET content = $2,
           image_url = $3,
           image_storage_path = $4,
           updated_at = $5
       WHERE id = $1
       RETURNING id, board_id, author_id, content, image_url, image_storage_path, is_featured, created_at, updated_at`,
      [id, nextContent, nextImageUrl, nextStoragePath, input.updatedAt],
    );
    const row = result.rows[0];
    return row ? mapIdeaRow(row) : null;
  }

  async setFeatured(
    id: string,
    isFeatured: boolean,
    updatedAt: Date,
  ): Promise<Idea | null> {
    const result = await this.pool.query<IdeaRow>(
      `UPDATE ideas
       SET is_featured = $2, updated_at = $3
       WHERE id = $1
       RETURNING id, board_id, author_id, content, image_url, image_storage_path, is_featured, created_at, updated_at`,
      [id, isFeatured, updatedAt],
    );
    const row = result.rows[0];
    return row ? mapIdeaRow(row) : null;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.pool.query('DELETE FROM ideas WHERE id = $1', [id]);
    return (result.rowCount ?? 0) > 0;
  }
}
