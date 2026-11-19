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
  InMemoryVoteRepository,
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
    voteRepo: new InMemoryVoteRepository(),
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

  const boardRes = await request(app)
    .post('/api/boards')
    .set('Authorization', `Bearer ${teacher.body.token}`)
    .send({ title: 'Votación', description: '', closesAt: '2026-11-19T20:00:00.000Z' });
  const boardId = boardRes.body.board.id as string;

  for (const token of [studentA.body.token, studentB.body.token]) {
    await request(app)
      .post('/api/boards/join')
      .set('Authorization', `Bearer ${token}`)
      .send({ inviteCode: boardRes.body.board.inviteCode });
  }

  const ownIdea = await request(app)
    .post(`/api/boards/${boardId}/ideas`)
    .set('Authorization', `Bearer ${studentA.body.token}`)
    .field('content', 'Idea propia de A');

  const otherIdeas: string[] = [];
  for (let i = 1; i <= 4; i++) {
    const res = await request(app)
      .post(`/api/boards/${boardId}/ideas`)
      .set('Authorization', `Bearer ${studentB.body.token}`)
      .field('content', `Idea de B #${i}`);
    otherIdeas.push(res.body.idea.id as string);
  }

  return {
    app,
    boardId,
    ownIdeaId: ownIdea.body.idea.id as string,
    otherIdeas,
    teacherToken: teacher.body.token as string,
    studentAToken: studentA.body.token as string,
  };
}

describe('Voting System (T-10 / RN-12, RN-13)', () => {
  it('rejects voting in ABIERTA and CERRADA with 409 (RN-12)', async () => {
    const { app, boardId, otherIdeas, teacherToken, studentAToken } = await setup();

    const inOpen = await request(app)
      .post(`/api/boards/${boardId}/ideas/${otherIdeas[0]}/votes`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(inOpen.status).toBe(409);

    await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'VOTACIÓN' });
    await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'CERRADA' });

    const inClosed = await request(app)
      .post(`/api/boards/${boardId}/ideas/${otherIdeas[0]}/votes`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(inClosed.status).toBe(409);
  });

  it('enforces no self-vote (403), no duplicate vote (409), max 3 votes (409), and withdraw+reassign in VOTACIÓN (RN-12, RN-13)', async () => {
    const { app, boardId, ownIdeaId, otherIdeas, teacherToken, studentAToken } = await setup();

    await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'VOTACIÓN' });

    // Self-vote -> 403
    const selfVote = await request(app)
      .post(`/api/boards/${boardId}/ideas/${ownIdeaId}/votes`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(selfVote.status).toBe(403);

    // Cast 3 valid votes
    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post(`/api/boards/${boardId}/ideas/${otherIdeas[i]}/votes`)
        .set('Authorization', `Bearer ${studentAToken}`);
      expect(res.status).toBe(201);
    }

    // Duplicate vote on same idea -> 409
    const dupVote = await request(app)
      .post(`/api/boards/${boardId}/ideas/${otherIdeas[0]}/votes`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(dupVote.status).toBe(409);

    // 4th active vote -> 409
    const fourthVote = await request(app)
      .post(`/api/boards/${boardId}/ideas/${otherIdeas[3]}/votes`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(fourthVote.status).toBe(409);

    // Withdraw 1 vote -> 204, then vote 4th idea -> 201 (DEC-05 / RN-12)
    const withdraw = await request(app)
      .delete(`/api/boards/${boardId}/ideas/${otherIdeas[0]}/votes`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(withdraw.status).toBe(204);

    const reassigned = await request(app)
      .post(`/api/boards/${boardId}/ideas/${otherIdeas[3]}/votes`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(reassigned.status).toBe(201);

    // Verify GET /api/boards/:boardId includes ideas, links, votes
    const detail = await request(app)
      .get(`/api/boards/${boardId}`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.ideas).toHaveLength(5);
    expect(detail.body.votes).toHaveLength(3);
  });
});
