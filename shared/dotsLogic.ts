import type { DotsSize } from './types';

/*
 * Edge layout (size = boxes per side, dots = size + 1 per side):
 * - Horizontal edge (row, col): joins dot (row, col) to (row, col + 1).
 *   Index = row * size + col, row in 0..size, col in 0..size-1.
 * - Vertical edge (row, col): joins dot (row, col) to (row + 1, col).
 *   Index = H + row * (size + 1) + col, row in 0..size-1, col in 0..size.
 *   H = size * (size + 1) is the number of horizontal edges.
 * Box (row, col) has index row * size + col.
 */

export function edgeCount(size: DotsSize): number {
  return 2 * size * (size + 1);
}

export function boxCount(size: DotsSize): number {
  return size * size;
}

export function isValidEdgeIndex(size: DotsSize, index: unknown): index is number {
  return Number.isInteger(index) && (index as number) >= 0 && (index as number) < edgeCount(size);
}

export function edgeGeometry(
  size: DotsSize,
  index: number
): { orientation: 'h' | 'v'; row: number; col: number } {
  const h = size * (size + 1);
  if (index < h) {
    return { orientation: 'h', row: Math.floor(index / size), col: index % size };
  }
  const j = index - h;
  return {
    orientation: 'v',
    row: Math.floor(j / (size + 1)),
    col: j % (size + 1),
  };
}

/** The boxes (0, 1 or 2) that touch an edge. */
export function boxesOfEdge(size: DotsSize, index: number): number[] {
  const { orientation, row, col } = edgeGeometry(size, index);
  const boxes: number[] = [];
  if (orientation === 'h') {
    if (row >= 1) boxes.push((row - 1) * size + col);
    if (row <= size - 1) boxes.push(row * size + col);
  } else {
    if (col >= 1) boxes.push(row * size + col - 1);
    if (col <= size - 1) boxes.push(row * size + col);
  }
  return boxes;
}

/** The four edges around a box: top, bottom, left, right. */
export function edgesOfBox(size: DotsSize, box: number): number[] {
  const row = Math.floor(box / size);
  const col = box % size;
  const h = size * (size + 1);
  return [
    row * size + col,
    (row + 1) * size + col,
    h + row * (size + 1) + col,
    h + row * (size + 1) + col + 1,
  ];
}
