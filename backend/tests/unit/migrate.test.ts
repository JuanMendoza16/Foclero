import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runMigrations, type MigrationClient } from '../../src/db/migrate.js';

const migrationsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../migrations',
);

describe('Database Migrations (T-03)', () => {
  it('001_init.sql defines all 6 tables and key RN constraints', async () => {
    const sql = await fs.readFile(path.join(migrationsDir, '001_init.sql'), 'utf8');

    expect(sql).toContain('CREATE TABLE users');
    expect(sql).toContain('CREATE TABLE boards');
    expect(sql).toContain('CREATE TABLE board_members');
    expect(sql).toContain('CREATE TABLE ideas');
    expect(sql).toContain('CREATE TABLE idea_links');
    expect(sql).toContain('CREATE TABLE votes');

    // RN-01, RN-06, RN-09, RN-10, RN-13 constraints
    expect(sql).toContain("CHECK (status IN ('ABIERTA', 'VOTACIÓN', 'CERRADA'))");
    expect(sql).toContain('invite_code   VARCHAR(16) NOT NULL UNIQUE');
    expect(sql).toContain("CHECK (type IN ('APOYA', 'CONTRADICE', 'DEPENDE_DE'))");
    expect(sql).toContain('CHECK (source_id <> target_id)');
    expect(sql).toContain('UNIQUE (source_id, target_id, type)');
    expect(sql).toContain('UNIQUE (idea_id, user_id)');
  });

  it('runMigrations applies pending SQL files once and skips already applied files', async () => {
    const appliedInDb: string[] = [];
    const executedSql: string[] = [];

    const fakePool: MigrationClient = {
      async connect() {
        return {
          async query(text: string, values?: unknown[]) {
            executedSql.push(text.trim());
            if (text.includes('SELECT filename FROM schema_migrations')) {
              return { rows: appliedInDb.map((filename) => ({ filename })) } as never;
            }
            if (text.includes('INSERT INTO schema_migrations') && values?.[0]) {
              appliedInDb.push(String(values[0]));
            }
            return { rows: [] } as never;
          },
          release() {},
        };
      },
    };

    const firstRun = await runMigrations(fakePool, migrationsDir);
    expect(firstRun).toEqual(['001_init.sql', '002_board_collaborators.sql']);
    expect(appliedInDb).toEqual(['001_init.sql', '002_board_collaborators.sql']);

    const secondRun = await runMigrations(fakePool, migrationsDir);
    expect(secondRun).toEqual([]);
  });

  it('runMigrations rolls back transaction when a migration fails', async () => {
    const queries: string[] = [];
    const fakePool: MigrationClient = {
      async connect() {
        return {
          async query(text: string) {
            const trimmed = text.trim();
            queries.push(trimmed);
            if (trimmed.includes('SELECT filename FROM schema_migrations')) {
              return { rows: [] } as never;
            }
            if (trimmed.includes('CREATE TABLE users')) {
              throw new Error('simulated SQL failure');
            }
            return { rows: [] } as never;
          },
          release() {},
        };
      },
    };

    await expect(runMigrations(fakePool, migrationsDir)).rejects.toThrow('simulated SQL failure');
    expect(queries).toContain('BEGIN');
    expect(queries).toContain('ROLLBACK');
    expect(queries).not.toContain('COMMIT');
  });
});
