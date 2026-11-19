import { describe, expect, it } from 'vitest';
import { wouldCreateCycle } from '../../src/domain/graph.js';

describe('Dependency Graph Cycle Detection (T-09 / RN-11)', () => {
  it('detects self-loops as cycles', () => {
    expect(wouldCreateCycle([], { sourceId: 'A', targetId: 'A' })).toBe(true);
  });

  it('detects direct 2-node cycles (A -> B and B -> A)', () => {
    const edges = [{ sourceId: 'A', targetId: 'B' }];
    expect(wouldCreateCycle(edges, { sourceId: 'B', targetId: 'A' })).toBe(true);
  });

  it('detects indirect multi-hop cycles (A -> B -> C and C -> A)', () => {
    const edges = [
      { sourceId: 'A', targetId: 'B' },
      { sourceId: 'B', targetId: 'C' },
    ];
    expect(wouldCreateCycle(edges, { sourceId: 'C', targetId: 'A' })).toBe(true);
  });

  it('allows valid DAG diamond structures without cycles', () => {
    const edges = [
      { sourceId: 'A', targetId: 'B' },
      { sourceId: 'A', targetId: 'C' },
      { sourceId: 'B', targetId: 'D' },
    ];
    expect(wouldCreateCycle(edges, { sourceId: 'C', targetId: 'D' })).toBe(false);
  });
});
