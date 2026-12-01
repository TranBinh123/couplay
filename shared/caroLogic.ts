import { CARO_WIN_LENGTH_BY_SIZE } from './constants';
import type { CaroCell, CaroCoord, CaroSize, CaroSymbol } from './types';

export function getWinLengthForSize(size: CaroSize): number {
  return CARO_WIN_LENGTH_BY_SIZE[size];
}

/**
 * On 3x3, every 3-cell line touches both board edges, so edge-blocking cannot apply.
 * For 5x5 (win 4), 10x10 (win 5), and 15x15 (win 5), the Blocked-2-Ends rule is active.
 */
export function usesBlockedBothEndsRule(size: CaroSize): boolean {
  return size >= 5;
}

const AXES: Array<[number, number]> = [
  [0, 1], // horizontal
  [1, 0], // vertical
  [1, 1], // main diagonal
  [1, -1], // anti-diagonal
];

export interface CaroEvaluationResult {
  winningLine: CaroCoord[] | null;
  blockedLineDetected: {
    length: number;
  } | null;
}

function isInside(row: number, col: number, size: number): boolean {
  return row >= 0 && row < size && col >= 0 && col < size;
}

function getCell(board: CaroCell[], size: number, row: number, col: number): CaroCell | 'EDGE' {
  if (!isInside(row, col, size)) return 'EDGE';
  return board[row * size + col];
}

/**
 * Checks win condition ONLY around the newly placed move (4 axes x 2 directions).
 * Applies Blocked-2-Ends (Gomoku variant):
 * - A window of N consecutive pieces wins if at least 1 of the 2 adjacent endpoint cells
 *   is NOT blocked (not opponent piece and not board edge).
 * - If a run has length >= N, we slide an N-length window across the run:
 *   - For length === N: both outside cells must not simultaneously be opponent/edge.
 *   - For length > N: any interior window has at least one neighbor that is own piece (unblocked),
 *     so it counts as a win.
 * - If a run of length >= N exists, yet all N-windows are blocked at both ends, we flag
 *   `blockedLineDetected` so the UI can explain why it didn't win.
 */
export function evaluateCaroMove(
  board: CaroCell[],
  size: CaroSize,
  lastRow: number,
  lastCol: number,
  symbol: CaroSymbol
): CaroEvaluationResult {
  const winLength = getWinLengthForSize(size);
  const checkBlockedEnds = usesBlockedBothEndsRule(size);
  const opponent: CaroSymbol = symbol === 'X' ? 'O' : 'X';

  let blockedLineLength = 0;

  for (const [dr, dc] of AXES) {
    // Collect contiguous line passing through (lastRow, lastCol)
    const backward: CaroCoord[] = [];
    let r = lastRow - dr;
    let c = lastCol - dc;
    while (isInside(r, c, size) && board[r * size + c] === symbol) {
      backward.push({ row: r, col: c });
      r -= dr;
      c -= dc;
    }
    backward.reverse();

    const forward: CaroCoord[] = [];
    r = lastRow + dr;
    c = lastCol + dc;
    while (isInside(r, c, size) && board[r * size + c] === symbol) {
      forward.push({ row: r, col: c });
      r += dr;
      c += dc;
    }

    const line: CaroCoord[] = [...backward, { row: lastRow, col: lastCol }, ...forward];

    if (line.length < winLength) {
      continue;
    }

    if (!checkBlockedEnds) {
      return {
        winningLine: line.slice(0, winLength),
        blockedLineDetected: null,
      };
    }

    // Slide every N-length window across this contiguous run
    for (let start = 0; start <= line.length - winLength; start++) {
      const windowCells = line.slice(start, start + winLength);
      const first = windowCells[0];
      const last = windowCells[windowCells.length - 1];

      const beforeCell = getCell(board, size, first.row - dr, first.col - dc);
      const afterCell = getCell(board, size, last.row + dr, last.col + dc);

      const beforeBlocked = beforeCell === opponent || beforeCell === 'EDGE';
      const afterBlocked = afterCell === opponent || afterCell === 'EDGE';

      if (!(beforeBlocked && afterBlocked)) {
        return {
          winningLine: windowCells,
          blockedLineDetected: null,
        };
      }
    }

    if (line.length > blockedLineLength) {
      blockedLineLength = line.length;
    }
  }

  return {
    winningLine: null,
    blockedLineDetected: blockedLineLength >= winLength ? { length: blockedLineLength } : null,
  };
}

export interface HoverEndpointInfo {
  coord: CaroCoord;
  blocked: boolean;
}

/**
 * Computes faint visual endpoint indicators when hovering an empty cell (r, c).
 * Finds the longest potential line formed by placing `symbol` at (r, c)
 * and returns its two outer endpoint cells (inside the board) + whether each is blocked.
 */
export function getHoverEndpoints(
  board: CaroCell[],
  size: CaroSize,
  hoverRow: number,
  hoverCol: number,
  symbol: CaroSymbol
): HoverEndpointInfo[] {
  if (board[hoverRow * size + hoverCol] !== null) return [];

  const opponent: CaroSymbol = symbol === 'X' ? 'O' : 'X';
  let bestLength = 1;
  let bestEndpoints: HoverEndpointInfo[] = [];

  for (const [dr, dc] of AXES) {
    let countBack = 0;
    let r = hoverRow - dr;
    let c = hoverCol - dc;
    while (isInside(r, c, size) && board[r * size + c] === symbol) {
      countBack++;
      r -= dr;
      c -= dc;
    }
    const backEnd: CaroCoord = { row: r, col: c };

    let countFwd = 0;
    r = hoverRow + dr;
    c = hoverCol + dc;
    while (isInside(r, c, size) && board[r * size + c] === symbol) {
      countFwd++;
      r += dr;
      c += dc;
    }
    const fwdEnd: CaroCoord = { row: r, col: c };

    const total = 1 + countBack + countFwd;
    if (total >= 2 && total >= bestLength) {
      bestLength = total;
      const endpoints: HoverEndpointInfo[] = [];
      if (isInside(backEnd.row, backEnd.col, size)) {
        endpoints.push({
          coord: backEnd,
          blocked: board[backEnd.row * size + backEnd.col] === opponent,
        });
      }
      if (isInside(fwdEnd.row, fwdEnd.col, size)) {
        endpoints.push({
          coord: fwdEnd,
          blocked: board[fwdEnd.row * size + fwdEnd.col] === opponent,
        });
      }
      bestEndpoints = endpoints;
    }
  }

  return bestEndpoints;
}
