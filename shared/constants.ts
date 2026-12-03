import type {
  CaroConfig,
  CaroSize,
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
  hiddenMode: false,
};

export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  selectedGame: 'caro',
  caro: DEFAULT_CARO_CONFIG,
  quickEyes: DEFAULT_QUICK_EYES_CONFIG,
};

/** Placeholder sent to clients in place of values they must not know (hidden mode). */
export const HIDDEN_VALUE = -1;
/** Penalty lockout after a wrong tap in 'plus1s' mode. Server sends this to the client. */
export const QUICK_EYES_PLUS_ONE_LOCK_MS = 1000;
/** How long the next target is shown in Hidden Numbers mode. */
export const QUICK_EYES_REVEAL_MS = 1000;
/** Countdown before a Quick Eyes match starts (3-2-1-GO). */
export const QUICK_EYES_COUNTDOWN_MS = 3200;
/** Games a room may select. */
export const ROOM_GAMES: GameType[] = ['caro', 'quickEyes', 'planeShooter'];
