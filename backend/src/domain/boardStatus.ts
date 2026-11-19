import type { Clock } from './clock.js';
import { ConflictError } from './errors.js';
import type { Board, BoardStatus } from './types.js';

const VALID_TRANSITIONS: Record<BoardStatus, BoardStatus | null> = {
  ABIERTA: 'VOTACIÓN',
  VOTACIÓN: 'CERRADA',
  CERRADA: null,
};

export function isValidBoardTransition(from: BoardStatus, to: BoardStatus): boolean {
  return VALID_TRANSITIONS[from] === to;
}

export function assertBoardEditable(board: Board, clock: Clock): void {
  if (board.status !== 'ABIERTA') {
    throw new ConflictError(
      `Board cannot be modified while in status ${board.status}`,
    );
  }
  if (clock.now().getTime() >= board.closesAt.getTime()) {
    throw new ConflictError('Board closing time has passed');
  }
}
