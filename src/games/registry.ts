import type { GameType } from '../../shared/types';

export interface GameModuleMeta {
  id: GameType;
  available: boolean;
}

/**
 * Central modular registry for Couplay games.
 */
export const GAME_REGISTRY: Record<GameType, GameModuleMeta> = {
  caro: {
    id: 'caro',
    available: true,
  },
  quickEyes: {
    id: 'quickEyes',
    available: true,
  },
  planeShooter: {
    id: 'planeShooter',
    available: true,
  },
  dots: {
    id: 'dots',
    available: true,
  },
  draw: {
    id: 'draw',
    available: true,
  },
};
