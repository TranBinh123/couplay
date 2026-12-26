import type {
  CaroConfig,
  CaroSize,
  DotsConfig,
  DotsSize,
  GameType,
  QuickEyesConfig,
  QuickEyesGridSize,
  RoomConfig,
} from './types';

export const THEME_COLORS = {
  background: '#DFE5EB',
  ink: '#111217',
  accent: '#EF223C',
  surface: '#FFFFFF',
} as const;

export const REACTION_EMOJIS = ['❤️', '😂', '🔥', '🥺', '👏', '😜'] as const;

export const RECONNECT_GRACE_MS = 30_000;
/** An empty room survives this long, so a phone host can switch apps to send the invite. */
export const EMPTY_ROOM_HOLD_MS = 10 * 60_000;

export const CARO_SIZES: CaroSize[] = [3, 5, 10, 15];

export const CARO_WIN_LENGTH_BY_SIZE: Record<CaroSize, number> = {
  3: 3,
  5: 4,
  10: 5,
  15: 5,
};

export const CARO_TURN_OPTIONS: Array<CaroConfig['turnSeconds']> = [15, 20, 30, 45];

export const DEFAULT_CARO_CONFIG: CaroConfig = {
  size: 10,
  turnSeconds: 30,
};

export const QUICK_EYES_GRID_SIZES: QuickEyesGridSize[] = [3, 4, 5, 6];

export const QUICK_EYES_TIME_OPTIONS: Array<QuickEyesConfig['timeLimitSec']> = [
  30,
  60,
  90,
  0,
];

export const DEFAULT_QUICK_EYES_CONFIG: QuickEyesConfig = {
  gridSize: 5,
  targetCount: 25,
  timeLimitSec: 60,
  penaltyMode: 'plus1s',
  order: 'asc',
};

export const DOTS_SIZES: DotsSize[] = [3, 4, 5, 6];

export const DEFAULT_DOTS_CONFIG: DotsConfig = {
  size: 4,
  hideScores: false,
};

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  selectedGame: 'caro',
  caro: DEFAULT_CARO_CONFIG,
  quickEyes: DEFAULT_QUICK_EYES_CONFIG,
  dots: DEFAULT_DOTS_CONFIG,
};

/** Dots and Boxes: tile values range from DOTS_TILE_MIN to DOTS_TILE_MAX. */
export const DOTS_TILE_MIN = 1;
export const DOTS_TILE_MAX = 10;
/** How long both tiles stay face-up before the first player is applied. */
export const DOTS_REVEAL_MS = 2500;
/** Placeholder owner sent to clients for every claimed box while scores are hidden. */
export const DOTS_HIDDEN_OWNER = '__hidden__';

/** Draw & Guess: an even number of rounds, so both players draw equally often. */
export const DRAW_ROUNDS = 6;
export const DRAW_ROUND_SECONDS = 60;
export const DRAW_REVEAL_MS = 4000;
export const DRAW_WIDTH = 800;
export const DRAW_HEIGHT = 600;
export const DRAW_COLORS = ['#111217', '#EF223C', '#0B66FF', '#16A34A'] as const;

/** Penalty lockout after a wrong tap in 'plus1s' mode. Server sends this to the client. */
export const QUICK_EYES_PLUS_ONE_LOCK_MS = 1000;
/** Countdown before a Quick Eyes match starts (3-2-1-GO). */
export const QUICK_EYES_COUNTDOWN_MS = 3200;
/** Games a room may select. */
export const ROOM_GAMES: GameType[] = ['caro', 'quickEyes', 'planeShooter', 'dots', 'draw'];
