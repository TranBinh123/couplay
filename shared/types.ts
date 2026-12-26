export type Language = 'vi' | 'en';

export type GameType = 'caro' | 'quickEyes' | 'planeShooter' | 'dots' | 'draw';

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export type PlayerRole = 'host' | 'guest';

export interface Player {
  id: string;
  socketId: string;
  name: string;
  role: PlayerRole;
  connected: boolean;
  score: number;
  disconnectedAt: number | null;
}

// ==========================================
// Game 1: Caro (Blocked-2-Ends / Gomoku)
// ==========================================
export type CaroSize = 3 | 5 | 10 | 15;
export type CaroSymbol = 'X' | 'O';
export type CaroCell = CaroSymbol | null;

export interface CaroConfig {
  size: CaroSize;
  turnSeconds: 15 | 20 | 30 | 45;
}

export interface CaroCoord {
  row: number;
  col: number;
}

export interface CaroState {
  config: CaroConfig;
  winLength: number;
  blockedBothEndsRule: boolean;
  board: CaroCell[];
  currentTurn: CaroSymbol;
  /** Maps playerId -> 'X' or 'O'. First player ('X') alternates each round. */
  symbolsByPlayerId: Record<string, CaroSymbol>;
  /** Timestamp (ms, server clock) when the current turn expires */
  turnDeadline: number;
  serverNow: number;
  lastMove: CaroCoord | null;
  moveCount: number;
  winningLine: CaroCoord[] | null;
  /** True if the last move formed >= N in a row, but ALL N-windows were blocked at both ends */
  blockedLineNotice: {
    playerId: string;
    symbol: CaroSymbol;
    length: number;
    timestamp: number;
  } | null;
  /** Winner playerId, 'draw', or null if ongoing */
  winner: string | 'draw' | null;
  winReason: 'line' | 'draw' | 'forfeit' | null;
  /** Count of consecutive timeouts per symbol, optional UX context */
  lastTimeoutSymbol: CaroSymbol | null;
}

// ==========================================
// Game 2: QuickEyes (Seeded Number Race)
// ==========================================
export type QuickEyesGridSize = 3 | 4 | 5 | 6;
export type QuickEyesTimeLimit = 0 | 30 | 60 | 90; // 0 = unlimited
export type QuickEyesPenaltyMode = 'none' | 'plus1s' | 'shake';
export type QuickEyesOrder = 'asc' | 'desc' | 'random';

export interface QuickEyesConfig {
  gridSize: QuickEyesGridSize;
  targetCount: number; // <= gridSize * gridSize
  timeLimitSec: QuickEyesTimeLimit;
  penaltyMode: QuickEyesPenaltyMode;
  order: QuickEyesOrder;
}

export interface QuickEyesPlayerProgress {
  completedCount: number; // how many numbers clicked correctly so far
  /** Grid indexes already tapped correctly. Safe to broadcast (reveals no values). */
  completedIndexes: number[];
  /** Next number the player must tap; null when finished. */
  nextTarget: number | null;
  mistakes: number;
  penaltySeconds: number;
  /** Penalty lockout end (server clock). Server-only: stripped before broadcast. */
  lockedUntil: number;
  finishedAt: number | null; // server timestamp when player tapped final number
  effectiveDurationMs: number | null; // elapsed + penaltySeconds * 1000
}

export interface QuickEyesState {
  config: QuickEyesConfig;
  seed: number;
  /** Length = gridSize * gridSize. Values 1..targetCount, null for filler cells. */
  cells: (number | null)[];
  phase: 'countdown' | 'playing' | 'finished';
  /** Server timestamps (ms) */
  serverNow: number;
  goAt: number;
  endAt: number | null; // null if timeLimitSec === 0
  progressByPlayerId: Record<string, QuickEyesPlayerProgress>;
  winner: string | 'draw' | null;
  endReason: 'completed' | 'timeout' | 'forfeit' | null;
}

// ==========================================
// Game 3: PlaneShooter (Cross-Plane 10x10)
// ==========================================
export type PlaneOrientation = 'N' | 'E' | 'S' | 'W';
export type PlanePart = 'head' | 'wing' | 'body' | 'tail';
export type PlaneShotResult = 'miss' | 'hit' | 'head';

export interface PlaneCoordInfo {
  row: number;
  col: number;
  part: PlanePart;
}

export interface PlanePlacement {
  id: number;
  centerRow: number;
  centerCol: number;
  orientation: PlaneOrientation;
}

export interface PlaneShotRecord {
  id: string;
  turnNumber: number;
  shooterId: string;
  targetId: string;
  coord: string;
  row: number;
  col: number;
  result: PlaneShotResult;
  timestamp: number;
}

export interface PlaneShooterState {
  phase: 'placement' | 'playing' | 'finished';
  readyByPlayerId: Record<string, boolean>;
  currentTurnPlayerId: string | null;
  /** Shots indexed by target playerId */
  shotsOnPlayer: Record<string, PlaneShotRecord[]>;
  remainingPlanesByPlayerId: Record<string, number>;
  history: PlaneShotRecord[];
  lastEvent: {
    id: string;
    shooterId: string;
    targetId: string;
    coord: string;
    result: PlaneShotResult;
    remainingAfter: number;
  } | null;
  winner: string | null;
  /** Turn deadline (server clock, ms). Null outside 'playing'. Turn passes automatically when it expires. */
  turnDeadline: number | null;
  /** Server clock when this state was last sent; lets the client sync its clock offset. */
  serverNow: number;
  /** Populated ONLY when phase === 'finished' so opponents cannot inspect layouts mid-game */
  revealedLayoutsByPlayerId: Record<string, PlanePlacement[]> | null;
}

// ==========================================
// Game 4: Dots and Boxes (Nối Điểm)
// ==========================================
/** Number of boxes per side. The grid has (size+1) x (size+1) dots. */
export type DotsSize = 3 | 4 | 5 | 6;

export interface DotsConfig {
  size: DotsSize;
  /** When true, box owners and scores stay hidden until the match ends. */
  hideScores: boolean;
}

export type DotsPick = 0 | 1;

export interface DotsLastMove {
  edge: number;
  /** Boxes completed by this edge (empty when the turn passed). */
  boxes: number[];
  /** Null while scores are hidden; the mover is then told privately. */
  playerId: string | null;
  captured: number;
  timestamp: number;
}

export interface DotsState {
  size: DotsSize;
  /** 'choose': players pick a hidden tile. 'reveal': both tiles are shown for a moment. */
  phase: 'choose' | 'reveal' | 'playing' | 'finished';
  picksByPlayerId: Record<string, DotsPick>;
  /** Null until both players have picked; values are never sent before that. */
  tileValues: [number | null, number | null];
  /** Who goes first after the reveal. Null on a tie (picks restart). */
  firstPlayerId: string | null;
  /** Edge index -> player who drew it, or null. */
  edgeOwners: (string | null)[];
  /** Box index -> player who claimed it, or null. */
  boxOwners: (string | null)[];
  currentTurnPlayerId: string | null;
  /** Boxes claimed so far in the current turn (drives the COMBO badge). */
  turnCaptures: number;
  lastMove: DotsLastMove | null;
  winner: string | 'draw' | null;
}

// ==========================================
// Game 5: Draw & Guess (co-op)
// ==========================================
export interface DrawStroke {
  /** Index into DRAW_COLORS. */
  color: number;
  /** Flat [x0, y0, x1, y1, ...] in DRAW_WIDTH x DRAW_HEIGHT units. */
  points: number[];
}

/** A batch of live points; `start` begins a new stroke, otherwise it extends the last one. */
export interface DrawPointsEvent extends DrawStroke {
  start: boolean;
}

export interface DrawSync {
  /** Only the drawer gets the word. */
  word: string | null;
  strokes: DrawStroke[];
}

export interface DrawState {
  phase: 'drawing' | 'reveal' | 'finished';
  /** 1-based. */
  round: number;
  totalRounds: number;
  drawerId: string;
  /** The word with every letter replaced by "_"; spaces are kept. */
  mask: string;
  /** Null until the round ends. */
  word: string | null;
  solved: boolean;
  /** Words solved together. */
  teamScore: number;
  guesses: Array<{ id: number; text: string; correct: boolean }>;
  turnDeadline: number;
  serverNow: number;
}

export type ActiveGameState =
  | { type: 'caro'; data: CaroState }
  | { type: 'quickEyes'; data: QuickEyesState }
  | { type: 'planeShooter'; data: PlaneShooterState }
  | { type: 'dots'; data: DotsState }
  | { type: 'draw'; data: DrawState };

// ==========================================
// Room & Reactions
// ==========================================
export interface RoomConfig {
  selectedGame: GameType;
  caro: CaroConfig;
  quickEyes: QuickEyesConfig;
  dots: DotsConfig;
}

export interface Room {
  code: string;
  players: Player[];
  status: RoomStatus;
  config: RoomConfig;
  /** Index into players array (or role) tracking who goes first in Caro next */
  caroFirstRole: PlayerRole;
  game: ActiveGameState | null;
  createdAt: number;
}

export interface EmojiReactionEvent {
  id: string;
  roomCode: string;
  playerId: string;
  playerName: string;
  emoji: string;
  timestamp: number;
}
