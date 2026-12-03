import type { Server, Socket } from 'socket.io';
import {
  QUICK_EYES_COUNTDOWN_MS,
  QUICK_EYES_PLUS_ONE_LOCK_MS,
  QUICK_EYES_REVEAL_MS,
} from '../../shared/constants';
import {
  generateSeededQuickEyesBoard,
  getExpectedNumber,
} from '../../shared/quickEyesLogic';
import type {
  QuickEyesConfig,
  QuickEyesPlayerProgress,
  QuickEyesState,
  Room,
} from '../../shared/types';
import { roomManager } from '../rooms/roomManager';
import { emitRoomState, isQuickEyesHidden } from './socketUtils';

/** Time limit ran out: more correct numbers wins, equal means draw. */
function resolveTimeoutWinner(room: Room, qe: QuickEyesState): string | 'draw' {
  const [p1, p2] = room.players;
  if (!p1) return 'draw';
  if (!p2) return p1.id;
  const c1 = qe.progressByPlayerId[p1.id].completedCount;
  const c2 = qe.progressByPlayerId[p2.id].completedCount;
  if (c1 === c2) return 'draw';
  return c1 > c2 ? p1.id : p2.id;
}

function endMatch(
  io: Server,
  room: Room,
  qe: QuickEyesState,
  reason: 'completed' | 'timeout',
  winner: string | 'draw'
): void {
  if (qe.phase === 'finished') return;
  qe.phase = 'finished';
  qe.endReason = reason;
  room.status = 'finished';
  qe.winner = winner;
  if (winner !== 'draw') {
    const winnerPlayer = room.players.find((p) => p.id === winner);
    if (winnerPlayer) winnerPlayer.score += 1;
  }
  roomManager.clearGameTimers(room.code);
  emitRoomState(io, room);
}

/** Privately tells one player where their next target sits (hidden mode only). */
function revealNextTarget(io: Server, room: Room, playerId: string): void {
  const qe = room.game?.type === 'quickEyes' ? room.game.data : null;
  const player = room.players.find((p) => p.id === playerId);
  if (!qe || !player || !isQuickEyesHidden(qe)) return;

  const progress = qe.progressByPlayerId[playerId];
  if (!progress || progress.nextTarget === null) return;

  const index = qe.cells.indexOf(progress.nextTarget);
  if (index < 0) return;

  io.to(player.socketId).emit('quickEyes:reveal', {
    index,
    value: progress.nextTarget,
    durationMs: QUICK_EYES_REVEAL_MS,
  });
}

export function startQuickEyesMatch(
  io: Server,
  room: Room,
  nextConfig?: Partial<QuickEyesConfig>
): void {
  if (room.players.length < 2) return;

  if (nextConfig) {
    roomManager.updateRoomConfig(room, {
      quickEyes: { ...room.config.quickEyes, ...nextConfig },
    });
  }

  roomManager.clearGameTimers(room.code);

  const config = room.config.quickEyes;
  const capacity = config.gridSize * config.gridSize;
  const targetCount = Math.max(1, Math.min(config.targetCount, capacity));
  const seed = Math.floor(Math.random() * 2_000_000_000);
  const cells = generateSeededQuickEyesBoard(config.gridSize, targetCount, seed);

  const now = Date.now();
  const goAt = now + QUICK_EYES_COUNTDOWN_MS;
  const endAt = config.timeLimitSec > 0 ? goAt + config.timeLimitSec * 1000 : null;

  const progressByPlayerId: Record<string, QuickEyesPlayerProgress> = {};
  for (const player of room.players) {
    progressByPlayerId[player.id] = {
      completedCount: 0,
      completedIndexes: [],
      nextTarget: getExpectedNumber(0, targetCount, config.order),
      mistakes: 0,
      penaltySeconds: 0,
      lockedUntil: 0,
      finishedAt: null,
      effectiveDurationMs: null,
    };
  }

  const state: QuickEyesState = {
    config: { ...config, targetCount },
    seed,
    cells,
    phase: 'countdown',
    serverNow: now,
    goAt,
    endAt,
    progressByPlayerId,
    winner: null,
    endReason: null,
  };

  room.config.selectedGame = 'quickEyes';
  room.status = 'playing';
  room.game = { type: 'quickEyes', data: state };

  // Countdown -> playing on the server clock
  const goTimer = setTimeout(() => {
    const currentRoom = roomManager.getRoom(room.code);
    if (!currentRoom || currentRoom.game?.type !== 'quickEyes') return;
    if (currentRoom.game.data.phase !== 'countdown') return;

    currentRoom.game.data.phase = 'playing';
    emitRoomState(io, currentRoom);
    for (const p of currentRoom.players) {
      revealNextTarget(io, currentRoom, p.id);
    }
  }, QUICK_EYES_COUNTDOWN_MS);
  roomManager.registerGameTimer(room.code, goTimer);

  if (endAt !== null) {
    const endTimer = setTimeout(() => {
      const currentRoom = roomManager.getRoom(room.code);
      if (!currentRoom || currentRoom.game?.type !== 'quickEyes') return;
      endMatch(io, currentRoom, currentRoom.game.data, 'timeout', resolveTimeoutWinner(currentRoom, currentRoom.game.data));
    }, QUICK_EYES_COUNTDOWN_MS + config.timeLimitSec * 1000);
    roomManager.registerGameTimer(room.code, endTimer);
  }

  emitRoomState(io, room);
}

export function registerQuickEyesSocket(io: Server, socket: Socket): void {
  socket.on('quickEyes:start', (payload?: { config?: Partial<QuickEyesConfig> }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room) return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player || player.role !== 'host' || room.players.length < 2 || room.status !== 'waiting') return;
    if (payload?.config !== undefined && !roomManager.isValidQuickEyesConfig(payload.config, room.config.quickEyes.gridSize)) return;

    startQuickEyesMatch(io, room, payload?.config);
  });

  // Players tap a grid index, never a value. Values stay on the server,
  // so a client cannot solve the board by sending guesses.
  socket.on('quickEyes:tap', (payload?: { index?: unknown }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'quickEyes') return;

    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player) return;

    const qe = room.game.data;
    const now = Date.now();
    if (qe.phase === 'finished') return;
    if (now < qe.goAt) return;
    if (qe.phase === 'countdown') {
      qe.phase = 'playing';
    }

    const progress = qe.progressByPlayerId[player.id];
    if (!progress || progress.finishedAt !== null) return;
    if (now < progress.lockedUntil) return;

    const index = payload?.index;
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= qe.cells.length) {
      return;
    }
    const value = qe.cells[index];
    if (value === null || value === undefined) return;
    if (progress.completedIndexes.includes(index)) return;

    const expected = getExpectedNumber(progress.completedCount, qe.config.targetCount, qe.config.order);
    if (expected === null) return;

    if (value === expected) {
      progress.completedIndexes.push(index);
      progress.completedCount += 1;
      progress.nextTarget = getExpectedNumber(progress.completedCount, qe.config.targetCount, qe.config.order);

      if (progress.completedCount >= qe.config.targetCount) {
        // First to finish wins right away.
        progress.finishedAt = now;
        progress.effectiveDurationMs = now - qe.goAt + progress.penaltySeconds * 1000;
        endMatch(io, room, qe, 'completed', player.id);
        return;
      }

      emitRoomState(io, room);
      revealNextTarget(io, room, player.id);
      return;
    }

    // Wrong tap
    progress.mistakes += 1;
    if (qe.config.penaltyMode === 'plus1s') {
      progress.penaltySeconds += 1;
      progress.lockedUntil = now + QUICK_EYES_PLUS_ONE_LOCK_MS;
    }

    socket.emit('quickEyes:mistake', {
      index,
      // Hidden mode: the wrong cell's value would leak information, so withhold it.
      value: isQuickEyesHidden(qe) ? null : value,
      penaltyMode: qe.config.penaltyMode,
      lockDurationMs: qe.config.penaltyMode === 'plus1s' ? QUICK_EYES_PLUS_ONE_LOCK_MS : 0,
    });
    emitRoomState(io, room);
  });

  // Rematch only after the match is over, and only by the host.
  socket.on('quickEyes:rematch', (payload?: { config?: Partial<QuickEyesConfig> }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.players.length < 2 || room.status !== 'finished') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player || player.role !== 'host') return;
    if (payload?.config !== undefined && !roomManager.isValidQuickEyesConfig(payload.config, room.config.quickEyes.gridSize)) return;
    startQuickEyesMatch(io, room, payload?.config);
  });
}
