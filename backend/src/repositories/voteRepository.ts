import type { Pool } from 'pg';
import { withTransaction } from '../config/db.js';
import { ConflictError } from '../domain/errors.js';
import type { Vote } from '../domain/types.js';

export interface CreateVoteRecordInput {
  boardId: string;
  ideaId: string;
  userId: string;
}

export interface VoteRepository {
  findByBoard(boardId: string): Promise<Vote[]>;
  createWithLimitCheck(input: CreateVoteRecordInput, maxVotes: number): Promise<Vote>;
  deleteByIdeaAndUser(boardId: string, ideaId: string, userId: string): Promise<boolean>;
}

interface VoteRow {
  id: string;
  board_id: string;
  idea_id: string;
  user_id: string;
  created_at: Date;
}

function mapVoteRow(row: VoteRow): Vote {
  return {
    id: row.id,
    boardId: row.board_id,
    ideaId: row.idea_id,
    userId: row.user_id,
    createdAt: new Date(row.created_at),
  };
}

export class PgVoteRepository implements VoteRepository {
  constructor(private readonly pool: Pool) {}

  async findByBoard(boardId: string): Promise<Vote[]> {
    const result = await this.pool.query<VoteRow>(
      `SELECT id, board_id, idea_id, user_id, created_at
       FROM votes
       WHERE board_id = $1
       ORDER BY created_at ASC`,
      [boardId],
    );
    return result.rows.map(mapVoteRow);
  }

  async createWithLimitCheck(
    input: CreateVoteRecordInput,
    maxVotes: number,
  ): Promise<Vote> {
    return withTransaction(this.pool, async (client) => {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        [`vote:${input.boardId}`, input.userId],
      );

      const dupRes = await client.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM votes WHERE idea_id = $1 AND user_id = $2
         ) AS exists`,
        [input.ideaId, input.userId],
      );
      if (dupRes.rows[0]?.exists) {
        throw new ConflictError('You have already voted for this idea');
      }

      const countRes = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM votes
         WHERE board_id = $1 AND user_id = $2`,
        [input.boardId, input.userId],
      );
      if (Number(countRes.rows[0]?.count ?? 0) >= maxVotes) {
        throw new ConflictError(
          `Maximum of ${maxVotes} active votes per student per board reached`,
        );
      }

      try {
        const insertRes = await client.query<VoteRow>(
          `INSERT INTO votes (board_id, idea_id, user_id)
           VALUES ($1, $2, $3)
           RETURNING id, board_id, idea_id, user_id, created_at`,
          [input.boardId, input.ideaId, input.userId],
        );
        const row = insertRes.rows[0];
        if (!row) {
          throw new Error('Failed to cast vote');
        }
        return mapVoteRow(row);
      } catch (err: unknown) {
        if (isPgError(err) && err.code === '23505') {
          throw new ConflictError('You have already voted for this idea');
        }
        throw err;
      }
    });
  }

  async deleteByIdeaAndUser(
    boardId: string,
    ideaId: string,
    userId: string,
  ): Promise<boolean> {
    const result = await this.pool.query(
      `DELETE FROM votes
       WHERE board_id = $1 AND idea_id = $2 AND user_id = $3`,
      [boardId, ideaId, userId],
    );
    return (result.rowCount ?? 0) > 0;
  }
}

function isPgError(err: unknown): err is { code?: string } {
  return typeof err === 'object' && err !== null && 'code' in err;
}
