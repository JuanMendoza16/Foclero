import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import {
  InMemoryBoardRepository,
  InMemoryUserRepository,
} from '../helpers/inMemoryRepos.js';

async function setup() {
  const clock = new FakeClock('2026-11-19T18:00:00.000Z');
  const userRepo = new InMemoryUserRepository();
  const boardRepo = new InMemoryBoardRepository();
  const app = createApp({
    clock,
    jwtSecret: 'super-secret-jwt-key-for-testing-123456',
    bcryptSaltRounds: 4,
    userRepo,
    boardRepo,
  });

  const teacher = await request(app).post('/api/auth/register').send({
    name: 'Prof. Laura',
    email: 'laura@foclero.edu',
    password: 'password123',
    role: 'DOCENTE',
  });
  const student = await request(app).post('/api/auth/register').send({
    name: 'Mateo',
    email: 'mateo@foclero.edu',
    password: 'password123',
    role: 'ESTUDIANTE',
  });

  return {
    app,
    clock,
    teacherToken: teacher.body.token as string,
    studentToken: student.body.token as string,
  };
}

describe('Boards & State Machine (T-05, T-06 / RN-01, RN-02, RN-04, RN-05, RN-06)', () => {
  it('DOCENTE creates a board with future closesAt and ESTUDIANTE cannot create one (RN-02, RN-05)', async () => {
    const { app, teacherToken, studentToken } = await setup();

    const forbidden = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Intento estudiante',
        description: 'No permitido',
        closesAt: '2026-11-19T20:00:00.000Z',
      });
    expect(forbidden.status).toBe(403);

    const pastDate = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Fecha vencida',
        description: 'Igual a now',
        closesAt: '2026-11-19T18:00:00.000Z',
      });
    expect(pastDate.status).toBe(409);

    const created = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Arquitectura Web',
        description: 'Brainstorming módulo 5',
        closesAt: '2026-11-19T20:00:00.000Z',
      });
    expect(created.status).toBe(201);
    expect(created.body.board.status).toBe('ABIERTA');
    expect(created.body.board.inviteCode).toHaveLength(8);
  });

  it('enforces inviteCode membership: 403 before joining, 404 for unknown code, 200 after joining (RN-06)', async () => {
    const { app, teacherToken, studentToken } = await setup();

    const created = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Bases de Datos',
        description: '',
        closesAt: '2026-11-19T20:00:00.000Z',
      });
    const { id: boardId, inviteCode } = created.body.board;

    const beforeJoin = await request(app)
      .get(`/api/boards/${boardId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(beforeJoin.status).toBe(403);

    const badCode = await request(app)
      .post('/api/boards/join')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ inviteCode: 'NOEXISTE' });
    expect(badCode.status).toBe(404);

    const joined = await request(app)
      .post('/api/boards/join')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ inviteCode });
    expect(joined.status).toBe(200);
    expect(joined.body.board.id).toBe(boardId);

    const afterJoin = await request(app)
      .get(`/api/boards/${boardId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(afterJoin.status).toBe(200);
    expect(afterJoin.body.board.id).toBe(boardId);

    const listRes = await request(app)
      .get('/api/boards')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.boards).toHaveLength(1);
  });

  it('enforces unidirectional board status transitions ABIERTA -> VOTACIÓN -> CERRADA (RN-01, RN-05)', async () => {
    const { app, teacherToken, studentToken } = await setup();

    const created = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Testing',
        description: '',
        closesAt: '2026-11-19T20:00:00.000Z',
      });
    const boardId = created.body.board.id as string;

    // ESTUDIANTE cannot change status -> 403
    const studentTry = await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ status: 'VOTACIÓN' });
    expect(studentTry.status).toBe(403);

    // Invalid jump ABIERTA -> CERRADA -> 409
    const jump = await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'CERRADA' });
    expect(jump.status).toBe(409);

    // Valid: ABIERTA -> VOTACIÓN
    const toVote = await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'VOTACIÓN' });
    expect(toVote.status).toBe(200);
    expect(toVote.body.board.status).toBe('VOTACIÓN');

    // Invalid rollback VOTACIÓN -> ABIERTA -> 409
    const rollback = await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'ABIERTA' });
    expect(rollback.status).toBe(409);

    // Valid: VOTACIÓN -> CERRADA
    const toClosed = await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'CERRADA' });
    expect(toClosed.status).toBe(200);
    expect(toClosed.body.board.status).toBe('CERRADA');

    // Invalid from CERRADA -> 409
    const reopen = await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'ABIERTA' });
    expect(reopen.status).toBe(409);
  });
});
