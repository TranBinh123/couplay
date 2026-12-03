import type {
  PlaneCoordInfo,
  PlaneOrientation,
  PlanePlacement,
  PlaneShotResult,
} from './types';

export const PLANE_GRID_SIZE = 10;
export const PLANE_COUNT = 3;
export const PLANE_CELL_COUNT = 10;
/** Seconds each player has to fire. If it runs out, the turn passes to the opponent. */
export const PLANE_TURN_SECONDS = 30;

export const COL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;
export const ORIENTATIONS: PlaneOrientation[] = ['N', 'E', 'S', 'W'];

export function toCoord(row: number, col: number): string {
  return `${COL_LETTERS[col]}${row + 1}`;
}

export function parseCoord(coord: string): { row: number; col: number } | null {
  const clean = coord.trim().toUpperCase();
  const match = /^([A-J])(10|[1-9])$/.exec(clean);
  if (!match) return null;
  const col = COL_LETTERS.indexOf(match[1] as (typeof COL_LETTERS)[number]);
  const row = Number(match[2]) - 1;
  if (col < 0 || col >= PLANE_GRID_SIZE || row < 0 || row >= PLANE_GRID_SIZE) {
    return null;
  }
  return { row, col };
}

/**
 * Returns the 10 cells of a Cross-Plane anchored at its wing-center (`centerRow`, `centerCol`).
 * Anchoring on wing-center makes 4-way rotation intuitive because the plane pivots naturally
 * around its wing intersection.
 *
 * Cross-plane shape (1 + 5 + 1 + 3 = 10 cells):
 * - Head: 1 cell in front of wings
 * - Wings: 5 cells perpendicular across
 * - Body: 1 cell behind wings (symmetric to Head)
 * - Tail: 3 cells perpendicular behind body (symmetric to Wings across Body)
 */
export function getPlaneCells(plane: PlanePlacement): PlaneCoordInfo[] {
  const { centerRow: r, centerCol: c, orientation } = plane;

  // Direction vectors: forward (towards head) and right (perpendicular)
  let fr = 0;
  let fc = 0;
  let rr = 0;
  let rc = 0;

  if (orientation === 'N') {
    fr = -1; fc = 0;
    rr = 0; rc = 1;
  } else if (orientation === 'S') {
    fr = 1; fc = 0;
    rr = 0; rc = -1;
  } else if (orientation === 'E') {
    fr = 0; fc = 1;
    rr = 1; rc = 0;
  } else {
    // 'W'
    fr = 0; fc = -1;
    rr = -1; rc = 0;
  }

  const cells: PlaneCoordInfo[] = [];

  // 1. Head (1 cell): 1 step forward from wing-center
  cells.push({ row: r + fr, col: c + fc, part: 'head' });

  // 2. Wings (5 cells): -2..+2 along perpendicular axis through wing-center
  for (let w = -2; w <= 2; w++) {
    cells.push({ row: r + rr * w, col: c + rc * w, part: 'wing' });
  }

  // 3. Body (1 cell): 1 step backward from wing-center
  cells.push({ row: r - fr, col: c - fc, part: 'body' });

  // 4. Tail (3 cells): 2 steps backward, -1..+1 along perpendicular axis
  for (let t = -1; t <= 1; t++) {
    cells.push({ row: r - fr * 2 + rr * t, col: c - fc * 2 + rc * t, part: 'tail' });
  }

  return cells;
}

export function isPlaneWithinBounds(plane: PlanePlacement): boolean {
  const cells = getPlaneCells(plane);
  return cells.every(
    (cell) =>
      cell.row >= 0 &&
      cell.row < PLANE_GRID_SIZE &&
      cell.col >= 0 &&
      cell.col < PLANE_GRID_SIZE
  );
}

/**
 * Validates that a fleet has exactly 3 cross-planes, all within 10x10 bounds,
 * and zero overlapping cells. Touching edges or corners is explicitly allowed.
 */
export function validateFleetPlacement(planes: PlanePlacement[]): {
  valid: boolean;
  reason?: 'COUNT' | 'INVALID' | 'OUT_OF_BOUNDS' | 'OVERLAP';
  overlappingKeys?: Set<string>;
} {
  if (!Array.isArray(planes) || planes.length !== PLANE_COUNT) {
    return { valid: false, reason: 'COUNT' };
  }

  // Untrusted input: string coordinates would make row/col arithmetic concatenate
  // instead of add, so reject anything that is not an integer on the board.
  const typesOk = planes.every(
    (p) =>
      !!p &&
      Number.isInteger(p.centerRow) &&
      Number.isInteger(p.centerCol) &&
      ORIENTATIONS.includes(p.orientation)
  );
  if (!typesOk) {
    return { valid: false, reason: 'INVALID' };
  }

  const seen = new Set<string>();
  const overlappingKeys = new Set<string>();
  let outOfBounds = false;

  for (const plane of planes) {
    const cells = getPlaneCells(plane);
    for (const cell of cells) {
      if (
        cell.row < 0 ||
        cell.row >= PLANE_GRID_SIZE ||
        cell.col < 0 ||
        cell.col >= PLANE_GRID_SIZE
      ) {
        outOfBounds = true;
        continue;
      }
      const key = `${cell.row}:${cell.col}`;
      if (seen.has(key)) {
        overlappingKeys.add(key);
      } else {
        seen.add(key);
      }
    }
  }

  if (outOfBounds) {
    return { valid: false, reason: 'OUT_OF_BOUNDS', overlappingKeys };
  }
  if (overlappingKeys.size > 0) {
    return { valid: false, reason: 'OVERLAP', overlappingKeys };
  }
  return { valid: true };
}

/**
 * Attempts to rotate a single plane inside the 10x10 board, nudging inward
 * by up to 2 cells if rotating near a border would push a wing/tail out of bounds.
 */
export function rotatePlaneSafely(
  planes: PlanePlacement[],
  planeIndex: number
): PlanePlacement[] | null {
  const target = planes[planeIndex];
  if (!target) return null;

  const nextOrient =
    ORIENTATIONS[(ORIENTATIONS.indexOf(target.orientation) + 1) % ORIENTATIONS.length];

  const nudgeOffsets = [
    [0, 0],
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [0, 2],
    [0, -2],
    [2, 0],
    [-2, 0],
  ];

  for (const [dr, dc] of nudgeOffsets) {
    const candidate: PlanePlacement = {
      ...target,
      centerRow: target.centerRow + dr,
      centerCol: target.centerCol + dc,
      orientation: nextOrient,
    };
    if (!isPlaneWithinBounds(candidate)) continue;
    const nextPlanes = planes.map((p, idx) => (idx === planeIndex ? candidate : p));
    if (validateFleetPlacement(nextPlanes).valid) {
      return nextPlanes;
    }
  }

  return null;
}

/**
 * Generates a valid non-overlapping random fleet of 3 cross-planes on a 10x10 grid.
 */
export function generateRandomFleet(): PlanePlacement[] {
  // Collect all valid single-plane placements
  const allValidSingle: Omit<PlanePlacement, 'id'>[] = [];
  for (const orientation of ORIENTATIONS) {
    for (let r = 0; r < PLANE_GRID_SIZE; r++) {
      for (let c = 0; c < PLANE_GRID_SIZE; c++) {
        const candidate: PlanePlacement = {
          id: 0,
          centerRow: r,
          centerCol: c,
          orientation,
        };
        if (isPlaneWithinBounds(candidate)) {
          allValidSingle.push({ centerRow: r, centerCol: c, orientation });
        }
      }
    }
  }

  for (let attempt = 0; attempt < 250; attempt++) {
    const chosen: PlanePlacement[] = [];
    const occupied = new Set<string>();

    // Shuffle copy or sample randomly
    for (let pIdx = 0; pIdx < PLANE_COUNT; pIdx++) {
      let placed = false;
      for (let tries = 0; tries < 60; tries++) {
        const pick =
          allValidSingle[Math.floor(Math.random() * allValidSingle.length)];
        const candidate: PlanePlacement = { id: pIdx, ...pick };
        const cells = getPlaneCells(candidate);
        if (cells.every((cell) => !occupied.has(`${cell.row}:${cell.col}`))) {
          chosen.push(candidate);
          for (const cell of cells) {
            occupied.add(`${cell.row}:${cell.col}`);
          }
          placed = true;
          break;
        }
      }
      if (!placed) break;
    }

    if (chosen.length === PLANE_COUNT) {
      return chosen;
    }
  }

  // Deterministic fallback guaranteed valid on 10x10
  return [
    { id: 0, centerRow: 1, centerCol: 2, orientation: 'N' },
    { id: 1, centerRow: 6, centerCol: 2, orientation: 'S' },
    { id: 2, centerRow: 4, centerCol: 7, orientation: 'E' },
  ];
}

export function evaluateShotAgainstFleet(
  planes: PlanePlacement[],
  row: number,
  col: number
): { result: PlaneShotResult; hitPlaneId: number | null } {
  for (const plane of planes) {
    const cells = getPlaneCells(plane);
    const hit = cells.find((c) => c.row === row && c.col === col);
    if (hit) {
      return {
        result: hit.part === 'head' ? 'head' : 'hit',
        hitPlaneId: plane.id,
      };
    }
  }
  return { result: 'miss', hitPlaneId: null };
}
