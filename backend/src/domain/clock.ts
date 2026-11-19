export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export class FakeClock implements Clock {
  private currentTimeMs: number;

  constructor(initial: Date | string) {
    const date = typeof initial === 'string' ? new Date(initial) : initial;
    if (Number.isNaN(date.getTime())) {
      throw new Error('FakeClock requires a valid initial Date');
    }
    this.currentTimeMs = date.getTime();
  }

  now(): Date {
    return new Date(this.currentTimeMs);
  }

  set(next: Date | string): void {
    const date = typeof next === 'string' ? new Date(next) : next;
    if (Number.isNaN(date.getTime())) {
      throw new Error('FakeClock.set requires a valid Date');
    }
    this.currentTimeMs = date.getTime();
  }

  advanceByMs(ms: number): void {
    this.currentTimeMs += ms;
  }
}
