import type { Pool } from 'pg';
import { withTransaction } from '../config/db.js';
import { ConflictError } from '../domain/errors.js';
import { wouldCreateCycle } from '../domain/graph.js';
import type { IdeaLink, LinkType } from '../domain/types.js';

export interface CreateLinkRecordInput {
  boardId: string;
  sourceId: string;
  targetId: string;
  type: LinkType;
  createdBy: string;
}

export interface LinkRepository {
  findById(id: string): Promise<IdeaLink | null>;
  findByBoard(boardId: string): Promise<IdeaLink[]>;
  createWithIntegrityCheck(input: CreateLinkRecordInput): Promise<IdeaLink>;
  delete(id: string): Promise<boolean>;
}

interface LinkRow {
  id: string;
  board_id: string;
  source_id: string;
  target_id: string;
  type: LinkType;
  created_by: string;
  created_at: Date;
}

function mapLinkRow(row: LinkRow): IdeaLink {
  return {
    id: row.id,
    boardId: row.board_id,
    sourceId: row.source_id,
    targetId: row.target_id,
    type: row.type,
    createdBy: row.created_by,
    createdAt: new Date(row.created_at),
  };
}

export class PgLinkRepository implements LinkRepository {
  constructor(private readonly pool: Pool) {}

  async findById(id: string): Promise<IdeaLink | null> {
    const result = await this.pool.query<LinkRow>(
      `SELECT id, board_id, source_id, target_id, type, created_by, created_at
       FROM idea_links
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapLinkRow(row) : null;
  }

  async findByBoard(boardId: string): Promise<IdeaLink[]> {
    const result = await this.pool.query<LinkRow>(
      `SELECT id, board_id, source_id, target_id, type, created_by, created_at
       FROM idea_links
       WHERE board_id = $1
       ORDER BY created_at ASC`,
      [boardId],
    );
    return result.rows.map(mapLinkRow);
  }

  async createWithIntegrityCheck(input: CreateLinkRecordInput): Promise<IdeaLink> {
    return withTransaction(this.pool, async (client) => {
      if (input.type === 'DEPENDE_DE') {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
          `dep:${input.boardId}`,
        ]);

        const edgesRes = await client.query<{ source_id: string; target_id: string }>(
          `SELECT source_id, target_id
           FROM idea_links
           WHERE board_id = $1 AND type = 'DEPENDE_DE'`,
          [input.boardId],
        );

        const existingEdges = edgesRes.rows.map((r) => ({
          sourceId: r.source_id,
          targetId: r.target_id,
        }));

        if (
          wouldCreateCycle(existingEdges, {
            sourceId: input.sourceId,
            targetId: input.targetId,
          })
        ) {
          throw new ConflictError(
            'DEPENDE_DE link rejected: would create a cycle in the dependency graph',
          );
        }
      }

      try {
        const insertRes = await client.query<LinkRow>(
          `INSERT INTO idea_links (board_id, source_id, target_id, type, created_by)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, board_id, source_id, target_id, type, created_by, created_at`,
          [input.boardId, input.sourceId, input.targetId, input.type, input.createdBy],
        );
        const row = insertRes.rows[0];
        if (!row) {
          throw new Error('Failed to create link');
        }
        return mapLinkRow(row);
      } catch (err: unknown) {
        if (isPgError(err) && err.code === '23505') {
          throw new ConflictError('Duplicate link already exists');
        }
        throw err;
      }
    });
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.pool.query('DELETE FROM idea_links WHERE id = $1', [id]);
    return (result.rowCount ?? 0) > 0;
  }
}

function isPgError(err: unknown): err is { code?: string } {
  return typeof err === 'object' && err !== null && 'code' in err;
}
