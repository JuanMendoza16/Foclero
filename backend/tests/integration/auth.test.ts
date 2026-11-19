import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import { requireRole } from '../../src/middlewares/auth.js';
import { InMemoryUserRepository } from '../helpers/inMemoryRepos.js';

function buildTestApp() {
  const userRepo = new InMemoryUserRepository();
  const app = createApp({
    clock: new FakeClock('2026-11-19T18:00:00.000Z'),
    jwtSecret: 'super-secret-jwt-key-for-testing-123456',
    bcryptSaltRounds: 4,
    userRepo,
    registerExtraRoutes: (router, authMiddleware) => {
      if (authMiddleware) {
        router.get('/docente-only', authMiddleware, requireRole('DOCENTE'), (_req, res) => {
          res.status(200).json({ ok: true });
        });
      }
    },
  });
  return { app, userRepo };
}

describe('Auth & Role Middleware (T-04 / RN-04, RN-05)', () => {
  it('registers a user, returns JWT without passwordHash, and allows GET /api/auth/me', async () => {
    const { app } = buildTestApp();

    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Ana Docente',
      email: 'ANA@foclero.edu',
      password: 'password123',
      role: 'DOCENTE',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.token).toBeTypeOf('string');
    expect(registerRes.body.user).toMatchObject({
      name: 'Ana Docente',
      email: 'ana@foclero.edu',
      role: 'DOCENTE',
    });
    expect(registerRes.body.user.passwordHash).toBeUndefined();
    expect(registerRes.body.user.password_hash).toBeUndefined();

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${registerRes.body.token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('ana@foclero.edu');
  });

  it('returns 409 Conflict when registering a duplicate email', async () => {
    const { app } = buildTestApp();

    await request(app).post('/api/auth/register').send({
      name: 'Juan',
      email: 'juan@foclero.edu',
      password: 'password123',
      role: 'ESTUDIANTE',
    });

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Juan 2',
      email: 'JUAN@foclero.edu',
      password: 'password456',
      role: 'ESTUDIANTE',
    });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');
  });

  it('logs in with valid credentials and returns 401 for wrong password', async () => {
    const { app } = buildTestApp();

    await request(app).post('/api/auth/register').send({
      name: 'Sofi',
      email: 'sofi@foclero.edu',
      password: 'password123',
      role: 'ESTUDIANTE',
    });

    const okLogin = await request(app).post('/api/auth/login').send({
      email: 'sofi@foclero.edu',
      password: 'password123',
    });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.token).toBeTypeOf('string');

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'sofi@foclero.edu',
      password: 'wrong-password',
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 Unauthorized on protected route without token or with invalid token (RN-04)', async () => {
    const { app } = buildTestApp();

    const noToken = await request(app).get('/api/auth/me');
    expect(noToken.status).toBe(401);

    const invalidToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-real-jwt');
    expect(invalidToken.status).toBe(401);
  });

  it('returns 403 Forbidden when ESTUDIANTE accesses DOCENTE-only route and 200 for DOCENTE (RN-05)', async () => {
    const { app } = buildTestApp();

    const studentRes = await request(app).post('/api/auth/register').send({
      name: 'Estudiante',
      email: 'est@foclero.edu',
      password: 'password123',
      role: 'ESTUDIANTE',
    });
    const teacherRes = await request(app).post('/api/auth/register').send({
      name: 'Docente',
      email: 'doc@foclero.edu',
      password: 'password123',
      role: 'DOCENTE',
    });

    const forbiddenRes = await request(app)
      .get('/api/docente-only')
      .set('Authorization', `Bearer ${studentRes.body.token}`);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    const allowedRes = await request(app)
      .get('/api/docente-only')
      .set('Authorization', `Bearer ${teacherRes.body.token}`);
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body).toEqual({ ok: true });
  });
});
