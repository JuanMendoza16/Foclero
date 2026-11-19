import { describe, expect, it } from 'vitest';
import { FakeClock, SystemClock } from '../../src/domain/clock.js';

describe('Clock', () => {
  it('FakeClock returns deterministic time and advances predictably', () => {
    const initial = new Date('2026-11-19T12:00:00.000Z');
    const clock = new FakeClock(initial);

    expect(clock.now().toISOString()).toBe('2026-11-19T12:00:00.000Z');

    clock.advanceByMs(60_000);
    expect(clock.now().toISOString()).toBe('2026-11-19T12:01:00.000Z');

    clock.set(new Date('2026-11-20T00:00:00.000Z'));
    expect(clock.now().toISOString()).toBe('2026-11-20T00:00:00.000Z');
  });

  it('FakeClock returns defensive Date copies so callers cannot mutate internal state', () => {
    const clock = new FakeClock(new Date('2026-11-19T12:00:00.000Z'));
    const d = clock.now();
    d.setUTCFullYear(1999);

    expect(clock.now().toISOString()).toBe('2026-11-19T12:00:00.000Z');
  });

  it('SystemClock returns a valid Date instance', () => {
    const clock = new SystemClock();
    const now = clock.now();
    expect(now).toBeInstanceOf(Date);
    expect(Number.isNaN(now.getTime())).toBe(false);
  });
});
