import type { QuickEyesGridSize, QuickEyesOrder } from './types';

/**
 * Deterministic PRNG (Mulberry32) so both players receive the exact same
 * shuffled number board from a shared server seed.
 */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSeededQuickEyesBoard(
  gridSize: QuickEyesGridSize,
  targetCount: number,
  seed: number
): (number | null)[] {
  const totalCells = gridSize * gridSize;
  const clampedCount = Math.max(1, Math.min(targetCount, totalCells));
  const items: (number | null)[] = [];

  for (let i = 1; i <= clampedCount; i++) {
    items.push(i);
  }
  while (items.length < totalCells) {
    items.push(null);
  }

  const rng = mulberry32(seed);
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }

  return items;
}

export function getExpectedNumber(
  completedCount: number,
  targetCount: number,
  order: QuickEyesOrder
): number | null {
  if (completedCount >= targetCount) return null;
  return order === 'asc' ? completedCount + 1 : targetCount - completedCount;
}
