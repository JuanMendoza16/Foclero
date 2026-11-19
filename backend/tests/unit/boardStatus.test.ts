import { describe, expect, it } from 'vitest';
import { assertBoardEditable, isValidBoardTransition } from '../../src/domain/boardStatus.js';
import { FakeClock } from '../../src/domain/clock.js';
import { ConflictError } from '../../src/domain/errors.js';
import type { Board } from '../../src/domain/types.js';

describe('Board Status & Editable Window (RN-01, RN-02, RN-03)', () => {
  it('allows only unidirectional transitions ABIERTA -> VOTACIÓN -> CERRADA (RN-01)', () => {
    expect(isValidBoardTransition('ABIERTA', 'VOTACIÓN')).toBe(true);
    expect(isValidBoardTransition('VOTACIÓN', 'CERRADA')).toBe(true);

    expect(isValidBoardTransition('ABIERTA', 'CERRADA')).toBe(false);
    expect(isValidBoardTransition('ABIERTA', 'ABIERTA')).toBe(false);
    expect(isValidBoardTransition('VOTACIÓN', 'ABIERTA')).toBe(false);
    expect(isValidBoardTransition('VOTACIÓN', 'VOTACIÓN')).toBe(false);
    expect(isValidBoardTransition('CERRADA', 'ABIERTA')).toBe(false);
    expect(isValidBoardTransition('CERRADA', 'VOTACIÓN')).toBe(false);
  });

  it('allows editing only when ABIERTA and clock.now() < closesAt (RN-02, RN-03)', () => {
    const clock = new FakeClock('2026-11-19T18:00:00.000Z');
    const board: Board = {
      id: 'b-1',
      title: 'Session 1',
      description: '',
      inviteCode: 'ABCD1234',
      status: 'ABIERTA',
      closesAt: new Date('2026-11-19T19:00:00.000Z'),
      ownerId: 'u-1',
      createdAt: new Date('2026-11-19T17:00:00.000Z'),
    };

    expect(() => assertBoardEditable(board, clock)).not.toThrow();

    clock.set('2026-11-19T19:00:00.000Z');
    expect(() => assertBoardEditable(board, clock)).toThrow(ConflictError);

    clock.set('2026-11-19T18:30:00.000Z');
    expect(() =>
      assertBoardEditable({ ...board, status: 'VOTACIÓN' }, clock),
    ).toThrow(ConflictError);
    expect(() =>
      assertBoardEditable({ ...board, status: 'CERRADA' }, clock),
    ).toThrow(ConflictError);
  });
});
