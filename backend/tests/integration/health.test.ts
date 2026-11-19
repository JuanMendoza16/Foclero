import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../src/domain/errors.js';

describe('Health & Global Error Handler (T-02)', () => {
  it('GET /api/health returns 200 with deterministic timestamp from injected Clock', async () => {
    const clock = new FakeClock(new Date('2026-11-19T18:00:00.000Z'));
    const app = createApp({ clock });

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: 'ok',
      timestamp: '2026-11-19T18:00:00.000Z',
    });
  });

  it('maps domain errors to strict HTTP status codes (400, 401, 403, 404, 409)', async () => {
    const cases = [
      { path: '/test/400', error: new ValidationError('Invalid payload'), status: 400, code: 'VALIDATION_ERROR' },
      { path: '/test/401', error: new UnauthorizedError('Invalid token'), status: 401, code: 'UNAUTHORIZED' },
      { path: '/test/403', error: new ForbiddenError('Role not allowed'), status: 403, code: 'FORBIDDEN' },
      { path: '/test/404', error: new NotFoundError('Board not found'), status: 404, code: 'NOT_FOUND' },
      { path: '/test/409', error: new ConflictError('Invalid state transition'), status: 409, code: 'CONFLICT' },
    ];

    const app = createApp({
      clock: new FakeClock(new Date('2026-11-19T18:00:00.000Z')),
      registerExtraRoutes: (router) => {
        for (const c of cases) {
          router.get(c.path, () => {
            throw c.error;
          });
        }
      },
    });

    for (const c of cases) {
      const res = await request(app).get(`/api${c.path}`);
      expect(res.status).toBe(c.status);
      expect(res.body).toEqual({
        error: {
          code: c.code,
          message: c.error.message,
        },
      });
    }
  });

  it('returns 404 JSON for unknown routes', async () => {
    const app = createApp({ clock: new FakeClock(new Date('2026-11-19T18:00:00.000Z')) });

    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
