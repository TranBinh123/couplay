import type { GameType } from '../../shared/types';

export interface GameModuleMeta {
  id: GameType;
  available: boolean;
}

/**
 * Central modular registry for DuoPlay games.
 * Adding Game 3 (PlaneShooter) only requires toggling `available: true`
 * and replacing the placeholder component & socket handler.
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
    available: false,
  },
};
