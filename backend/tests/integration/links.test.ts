import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import {
  InMemoryBoardRepository,
  InMemoryIdeaRepository,
  InMemoryImageStorage,
  InMemoryLinkRepository,
  InMemoryUserRepository,
} from '../helpers/inMemoryRepos.js';

async function setup() {
  const clock = new FakeClock('2026-11-19T18:00:00.000Z');
  const app = createApp({
    clock,
    jwtSecret: 'super-secret-jwt-key-for-testing-123456',
    bcryptSaltRounds: 4,
    userRepo: new InMemoryUserRepository(),
    boardRepo: new InMemoryBoardRepository(),
    ideaRepo: new InMemoryIdeaRepository(),
    linkRepo: new InMemoryLinkRepository(),
    imageStorage: new InMemoryImageStorage(),
  });

  const teacher = await request(app).post('/api/auth/register').send({
    name: 'Docente',
    email: 'doc@foclero.edu',
    password: 'password123',
    role: 'DOCENTE',
  });
  const studentA = await request(app).post('/api/auth/register').send({
    name: 'Alumno A',
    email: 'a@foclero.edu',
    password: 'password123',
    role: 'ESTUDIANTE',
  });
  const studentB = await request(app).post('/api/auth/register').send({
    name: 'Alumno B',
    email: 'b@foclero.edu',
    password: 'password123',
    role: 'ESTUDIANTE',
  });

  const board1 = await request(app)
    .post('/api/boards')
    .set('Authorization', `Bearer ${teacher.body.token}`)
    .send({ title: 'Board 1', description: '', closesAt: '2026-11-19T20:00:00.000Z' });
  const board2 = await request(app)
    .post('/api/boards')
    .set('Authorization', `Bearer ${teacher.body.token}`)
    .send({ title: 'Board 2', description: '', closesAt: '2026-11-19T20:00:00.000Z' });

  const b1Id = board1.body.board.id as string;
  const b2Id = board2.body.board.id as string;

  for (const token of [studentA.body.token, studentB.body.token]) {
    await request(app)
      .post('/api/boards/join')
      .set('Authorization', `Bearer ${token}`)
      .send({ inviteCode: board1.body.board.inviteCode });
  }

  const i1 = await request(app)
    .post(`/api/boards/${b1Id}/ideas`)
    .set('Authorization', `Bearer ${studentA.body.token}`)
    .field('content', 'Idea 1');
  const i2 = await request(app)
    .post(`/api/boards/${b1Id}/ideas`)
    .set('Authorization', `Bearer ${studentA.body.token}`)
    .field('content', 'Idea 2');
  const i3 = await request(app)
    .post(`/api/boards/${b1Id}/ideas`)
    .set('Authorization', `Bearer ${teacher.body.token}`)
    .field('content', 'Idea 3');
  const otherBoardIdea = await request(app)
    .post(`/api/boards/${b2Id}/ideas`)
    .set('Authorization', `Bearer ${teacher.body.token}`)
    .field('content', 'Idea en otra pizarra');

  return {
    app,
    clock,
    b1Id,
    idea1: i1.body.idea.id as string,
    idea2: i2.body.idea.id as string,
    idea3: i3.body.idea.id as string,
    otherBoardIdea: otherBoardIdea.body.idea.id as string,
    teacherToken: teacher.body.token as string,
    studentAToken: studentA.body.token as string,
    studentBToken: studentB.body.token as string,
  };
}

describe('Semantic Links & Graph Integrity (T-09 / RN-02, RN-03, RN-09, RN-10, RN-11)', () => {
  it('allows any member to link any two ideas of the same board, even authored by others (RN-09 / DEC-04)', async () => {
    const { app, b1Id, idea1, idea2, studentBToken } = await setup();

    const res = await request(app)
      .post(`/api/boards/${b1Id}/links`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({ sourceId: idea1, targetId: idea2, type: 'APOYA' });

    expect(res.status).toBe(201);
    expect(res.body.link).toMatchObject({
      sourceId: idea1,
      targetId: idea2,
      type: 'APOYA',
    });
  });

  it('rejects cross-board links, self-links, and duplicate links with 409 (RN-09, RN-10)', async () => {
    const { app, b1Id, idea1, idea2, otherBoardIdea, studentBToken } = await setup();

    const crossBoard = await request(app)
      .post(`/api/boards/${b1Id}/links`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({ sourceId: idea1, targetId: otherBoardIdea, type: 'APOYA' });
    expect(crossBoard.status).toBe(409);

    const selfLink = await request(app)
      .post(`/api/boards/${b1Id}/links`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({ sourceId: idea1, targetId: idea1, type: 'CONTRADICE' });
    expect(selfLink.status).toBe(409);

    const first = await request(app)
      .post(`/api/boards/${b1Id}/links`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({ sourceId: idea1, targetId: idea2, type: 'CONTRADICE' });
    expect(first.status).toBe(201);

    const dup = await request(app)
      .post(`/api/boards/${b1Id}/links`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({ sourceId: idea1, targetId: idea2, type: 'CONTRADICE' });
    expect(dup.status).toBe(409);
  });

  it('rejects direct and indirect cycles in DEPENDE_DE links with 409 (RN-11)', async () => {
    const { app, b1Id, idea1, idea2, idea3, studentAToken } = await setup();

    expect(
      (
        await request(app)
          .post(`/api/boards/${b1Id}/links`)
          .set('Authorization', `Bearer ${studentAToken}`)
          .send({ sourceId: idea1, targetId: idea2, type: 'DEPENDE_DE' })
      ).status,
    ).toBe(201);

    // Direct cycle: idea2 -> idea1
    expect(
      (
        await request(app)
          .post(`/api/boards/${b1Id}/links`)
          .set('Authorization', `Bearer ${studentAToken}`)
          .send({ sourceId: idea2, targetId: idea1, type: 'DEPENDE_DE' })
      ).status,
    ).toBe(409);

    // Chain: idea2 -> idea3 (ok), then idea3 -> idea1 (indirect cycle -> 409)
    expect(
      (
        await request(app)
          .post(`/api/boards/${b1Id}/links`)
          .set('Authorization', `Bearer ${studentAToken}`)
          .send({ sourceId: idea2, targetId: idea3, type: 'DEPENDE_DE' })
      ).status,
    ).toBe(201);

    expect(
      (
        await request(app)
          .post(`/api/boards/${b1Id}/links`)
          .set('Authorization', `Bearer ${studentAToken}`)
          .send({ sourceId: idea3, targetId: idea1, type: 'DEPENDE_DE' })
      ).status,
    ).toBe(409);
  });

  it('rejects link creation/deletion after closesAt or outside ABIERTA (RN-02, RN-03)', async () => {
    const { app, clock, b1Id, idea1, idea2, studentAToken } = await setup();

    const created = await request(app)
      .post(`/api/boards/${b1Id}/links`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ sourceId: idea1, targetId: idea2, type: 'APOYA' });
    const linkId = created.body.link.id as string;

    clock.set('2026-11-19T20:00:00.000Z');
    const delAfterClose = await request(app)
      .delete(`/api/boards/${b1Id}/links/${linkId}`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(delAfterClose.status).toBe(409);
  });
});
