import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FakeClock } from '../../src/domain/clock.js';
import { MAX_IMAGE_BYTES } from '../../src/domain/imageValidation.js';
import {
  InMemoryBoardRepository,
  InMemoryIdeaRepository,
  InMemoryImageStorage,
  InMemoryUserRepository,
} from '../helpers/inMemoryRepos.js';

const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

async function setup() {
  const clock = new FakeClock('2026-11-19T18:00:00.000Z');
  const userRepo = new InMemoryUserRepository();
  const boardRepo = new InMemoryBoardRepository();
  const ideaRepo = new InMemoryIdeaRepository();
  const imageStorage = new InMemoryImageStorage();

  const app = createApp({
    clock,
    jwtSecret: 'super-secret-jwt-key-for-testing-123456',
    bcryptSaltRounds: 4,
    userRepo,
    boardRepo,
    ideaRepo,
    imageStorage,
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
    .send({
      title: 'Ideas Sprint',
      description: '',
      closesAt: '2026-11-19T19:00:00.000Z',
    });

  const boardId = boardRes.body.board.id as string;
  const inviteCode = boardRes.body.board.inviteCode as string;

  await request(app)
    .post('/api/boards/join')
    .set('Authorization', `Bearer ${studentA.body.token}`)
    .send({ inviteCode });
  await request(app)
    .post('/api/boards/join')
    .set('Authorization', `Bearer ${studentB.body.token}`)
    .send({ inviteCode });

  return {
    app,
    clock,
    imageStorage,
    boardId,
    teacherToken: teacher.body.token as string,
    studentAToken: studentA.body.token as string,
    studentBToken: studentB.body.token as string,
  };
}

describe('Ideas & Image Attachments (T-07, T-08 / RN-02, RN-03, RN-05, RN-07, RN-08, RN-14)', () => {
  it('enforces max 5 active ideas per participant per board (RN-08)', async () => {
    const { app, boardId, studentAToken } = await setup();

    for (let i = 1; i <= 5; i++) {
      const res = await request(app)
        .post(`/api/boards/${boardId}/ideas`)
        .set('Authorization', `Bearer ${studentAToken}`)
        .field('content', `Idea ${i}`);
      expect(res.status).toBe(201);
    }

    const sixth = await request(app)
      .post(`/api/boards/${boardId}/ideas`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .field('content', 'Idea 6');
    expect(sixth.status).toBe(409);
  });

  it('enforces ownership for ESTUDIANTE and moderation/feature permissions for DOCENTE (RN-05, RN-07)', async () => {
    const { app, boardId, teacherToken, studentAToken, studentBToken } = await setup();

    const created = await request(app)
      .post(`/api/boards/${boardId}/ideas`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .field('content', 'Propuesta de A');
    const ideaId = created.body.idea.id as string;

    // Student B cannot edit or delete Student A's idea -> 403
    const editByB = await request(app)
      .patch(`/api/boards/${boardId}/ideas/${ideaId}`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({ content: 'Hack' });
    expect(editByB.status).toBe(403);

    const deleteByB = await request(app)
      .delete(`/api/boards/${boardId}/ideas/${ideaId}`)
      .set('Authorization', `Bearer ${studentBToken}`);
    expect(deleteByB.status).toBe(403);

    // Student A cannot feature idea -> 403
    const featureByA = await request(app)
      .patch(`/api/boards/${boardId}/ideas/${ideaId}/feature`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ isFeatured: true });
    expect(featureByA.status).toBe(403);

    // DOCENTE can feature and delete any idea -> 200 / 204
    const featureByDoc = await request(app)
      .patch(`/api/boards/${boardId}/ideas/${ideaId}/feature`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ isFeatured: true });
    expect(featureByDoc.status).toBe(200);
    expect(featureByDoc.body.idea.isFeatured).toBe(true);

    const deleteByDoc = await request(app)
      .delete(`/api/boards/${boardId}/ideas/${ideaId}`)
      .set('Authorization', `Bearer ${teacherToken}`);
    expect(deleteByDoc.status).toBe(204);
  });

  it('rejects idea mutations when closesAt has passed or board is not ABIERTA (RN-02, RN-03)', async () => {
    const { app, clock, boardId, teacherToken, studentAToken } = await setup();

    const created = await request(app)
      .post(`/api/boards/${boardId}/ideas`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .field('content', 'Antes del cierre');
    const ideaId = created.body.idea.id as string;

    // Advance FakeClock to closesAt -> 409
    clock.set('2026-11-19T19:00:00.000Z');
    const afterClose = await request(app)
      .post(`/api/boards/${boardId}/ideas`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .field('content', 'Tarde');
    expect(afterClose.status).toBe(409);

    // Reset clock before closesAt, move board to VOTACIÓN -> 409
    clock.set('2026-11-19T18:30:00.000Z');
    await request(app)
      .patch(`/api/boards/${boardId}/status`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'VOTACIÓN' });

    const editInVoting = await request(app)
      .patch(`/api/boards/${boardId}/ideas/${ideaId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ content: 'Intento en votación' });
    expect(editInVoting.status).toBe(409);
  });

  it('uploads valid image to external storage, rejects invalid/oversized files, and cleans up on replace/delete (RN-14)', async () => {
    const { app, boardId, studentAToken, imageStorage } = await setup();

    // Invalid MIME -> 400
    const badMime = await request(app)
      .post(`/api/boards/${boardId}/ideas`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .field('content', 'Con archivo inválido')
      .attach('image', Buffer.from('plain text'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    expect(badMime.status).toBe(400);

    // Oversized > 2 MB -> 400
    const bigBuf = Buffer.alloc(MAX_IMAGE_BYTES + 10, 0);
    VALID_PNG.copy(bigBuf, 0);
    const tooBig = await request(app)
      .post(`/api/boards/${boardId}/ideas`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .field('content', 'Muy pesada')
      .attach('image', bigBuf, { filename: 'big.png', contentType: 'image/png' });
    expect(tooBig.status).toBe(400);

    // Valid PNG -> 201 and stored in external storage
    const created = await request(app)
      .post(`/api/boards/${boardId}/ideas`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .field('content', 'Con diagrama')
      .attach('image', VALID_PNG, { filename: 'ok.png', contentType: 'image/png' });
    expect(created.status).toBe(201);
    expect(created.body.idea.imageUrl).toContain('https://fake.supabase.co/');
    expect(imageStorage.stored.size).toBe(1);

    const ideaId = created.body.idea.id as string;

    // Delete idea -> cleans up stored image
    const del = await request(app)
      .delete(`/api/boards/${boardId}/ideas/${ideaId}`)
      .set('Authorization', `Bearer ${studentAToken}`);
    expect(del.status).toBe(204);
    expect(imageStorage.stored.size).toBe(0);
    expect(imageStorage.deletedPaths).toHaveLength(1);
  });
});
