export interface DirectedEdge {
  sourceId: string;
  targetId: string;
}

/**
 * Returns true if adding `newEdge` (sourceId -> targetId) to `existingEdges`
 * would introduce a directed cycle (RN-11 for DEPENDE_DE links).
 */
export function wouldCreateCycle(
  existingEdges: ReadonlyArray<DirectedEdge>,
  newEdge: DirectedEdge,
): boolean {
  if (newEdge.sourceId === newEdge.targetId) {
    return true;
  }

  const adjacency = new Map<string, string[]>();
  for (const edge of existingEdges) {
    const neighbors = adjacency.get(edge.sourceId);
    if (neighbors) {
      neighbors.push(edge.targetId);
    } else {
      adjacency.set(edge.sourceId, [edge.targetId]);
    }
  }

  // If there is already a directed path from newEdge.targetId to newEdge.sourceId,
  // adding sourceId -> targetId closes a cycle.
  const visited = new Set<string>();
  const queue: string[] = [newEdge.targetId];
  visited.add(newEdge.targetId);

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === newEdge.sourceId) {
      return true;
    }
    const neighbors = adjacency.get(current);
    if (!neighbors) {
      continue;
    }
    for (const next of neighbors) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return false;
}
