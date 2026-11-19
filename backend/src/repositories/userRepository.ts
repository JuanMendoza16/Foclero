import type { QueryExecutor } from '../config/db.js';
import { ConflictError } from '../domain/errors.js';
import type { Role, User } from '../domain/types.js';

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  create(input: CreateUserInput): Promise<User>;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  created_at: Date;
}

function mapUserRow(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: new Date(row.created_at),
  };
}

export class PgUserRepository implements UserRepository {
  constructor(private readonly db: QueryExecutor) {}

  async findByEmail(email: string): Promise<User | null> {
    const result = await this.db.query<UserRow>(
      `SELECT id, name, email, password_hash, role, created_at
       FROM users
       WHERE email = $1`,
      [email],
    );
    const row = result.rows[0];
    return row ? mapUserRow(row) : null;
  }

  async findById(id: string): Promise<User | null> {
    const result = await this.db.query<UserRow>(
      `SELECT id, name, email, password_hash, role, created_at
       FROM users
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapUserRow(row) : null;
  }

  async create(input: CreateUserInput): Promise<User> {
    try {
      const result = await this.db.query<UserRow>(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, password_hash, role, created_at`,
        [input.name, input.email, input.passwordHash, input.role],
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error('Failed to insert user');
      }
      return mapUserRow(row);
    } catch (err: unknown) {
      if (isPgError(err) && err.code === '23505') {
        throw new ConflictError('Email is already registered');
      }
      throw err;
    }
  }
}

function isPgError(err: unknown): err is { code?: string } {
  return typeof err === 'object' && err !== null && 'code' in err;
}
