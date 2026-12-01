import type { Server, Socket } from 'socket.io';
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
import { emitRoomState } from './socketUtils';

const COUNTDOWN_MS = 3200;
const PLUS_ONE_LOCK_MS = 950;

// Tracks per-room, per-player temporary lockout timestamp when penaltyMode === 'plus1s'
const playerLockoutUntil = new Map<string, number>();

function getLockKey(roomCode: string, playerId: string): string {
  return `${roomCode}:${playerId}`;
}

function finalizeOnTimeout(io: Server, roomCode: string): void {
  const room = roomManager.getRoom(roomCode);
  if (!room || room.game?.type !== 'quickEyes') return;
  const qe = room.game.data;
  if (qe.phase === 'finished') return;

  qe.phase = 'finished';
  qe.endReason = 'timeout';
  qe.serverNow = Date.now();
  room.status = 'finished';

  const [p1, p2] = room.players;
  if (p1 && p2) {
    const prog1 = qe.progressByPlayerId[p1.id];
    const prog2 = qe.progressByPlayerId[p2.id];
    if (prog1.completedCount > prog2.completedCount) {
      qe.winner = p1.id;
      p1.score += 1;
    } else if (prog2.completedCount > prog1.completedCount) {
      qe.winner = p2.id;
      p2.score += 1;
    } else {
      qe.winner = 'draw';
    }
  } else if (p1) {
    qe.winner = p1.id;
  }

  roomManager.clearGameTimers(roomCode);
  emitRoomState(io, room);
}

export function startQuickEyesMatch(
  io: Server,
  room: Room,
  nextConfig?: Partial<QuickEyesConfig>
): void {
  if (room.players.length < 2) return;

  if (nextConfig !== undefined) {
    if (!roomManager.isValidQuickEyesConfig(nextConfig, room.config.quickEyes.gridSize)) return;
    if (!roomManager.updateRoomConfig(room, { quickEyes: nextConfig })) return;
  }

  roomManager.clearGameTimers(room.code);

  const config = room.config.quickEyes;
  const capacity = config.gridSize * config.gridSize;
  const targetCount = Math.max(1, Math.min(config.targetCount, capacity));
  const seed = Math.floor(Math.random() * 2_000_000_000);
  const cells = generateSeededQuickEyesBoard(config.gridSize, targetCount, seed);

  const now = Date.now();
  const goAt = now + COUNTDOWN_MS;
  const endAt = config.timeLimitSec > 0 ? goAt + config.timeLimitSec * 1000 : null;

  const progressByPlayerId: Record<string, QuickEyesPlayerProgress> = {};
  for (const player of room.players) {
    playerLockoutUntil.delete(getLockKey(room.code, player.id));
    progressByPlayerId[player.id] = {
      completedCount: 0,
      nextTarget: getExpectedNumber(0, targetCount, config.order),
      mistakes: 0,
      penaltySeconds: 0,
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

  // Transition countdown -> playing on server clock
  const goTimer = setTimeout(() => {
    const currentRoom = roomManager.getRoom(room.code);
    if (!currentRoom || currentRoom.game?.type !== 'quickEyes') return;
    if (currentRoom.game.data.phase !== 'countdown') return;

    currentRoom.game.data.phase = 'playing';
    currentRoom.game.data.serverNow = Date.now();
    emitRoomState(io, currentRoom);
  }, COUNTDOWN_MS);
  roomManager.registerGameTimer(room.code, goTimer);

  // Schedule timeout end if time limit > 0
  if (endAt !== null) {
    const totalMs = COUNTDOWN_MS + config.timeLimitSec * 1000;
    const endTimer = setTimeout(() => {
      finalizeOnTimeout(io, room.code);
    }, totalMs);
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

  socket.on('quickEyes:tap', (payload: { value: number }) => {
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

    // Enforce server-side lockout when +1s penalty was triggered
    const lockUntil = playerLockoutUntil.get(getLockKey(room.code, player.id)) ?? 0;
    if (now < lockUntil) {
      return;
    }

    const { value } = payload;
    const expected = getExpectedNumber(
      progress.completedCount,
      qe.config.targetCount,
      qe.config.order
    );
    if (expected === null) return;

    // Ignore re-clicks on already completed numbers
    const alreadyDone =
      qe.config.order === 'asc' ? value < expected : value > expected;
    if (alreadyDone) return;

    if (value === expected) {
      progress.completedCount += 1;
      progress.nextTarget = getExpectedNumber(
        progress.completedCount,
        qe.config.targetCount,
        qe.config.order
      );
      qe.serverNow = now;

      if (progress.completedCount >= qe.config.targetCount) {
        progress.finishedAt = now;
        progress.effectiveDurationMs =
          now - qe.goAt + progress.penaltySeconds * 1000;
        qe.phase = 'finished';
        qe.winner = player.id;
        qe.endReason = 'completed';
        player.score += 1;
        room.status = 'finished';
        roomManager.clearGameTimers(room.code);
      }

      emitRoomState(io, room);
      return;
    }

    // Wrong tap
    progress.mistakes += 1;
    if (qe.config.penaltyMode === 'plus1s') {
      progress.penaltySeconds += 1;
      playerLockoutUntil.set(
        getLockKey(room.code, player.id),
        now + PLUS_ONE_LOCK_MS
      );
    }
    qe.serverNow = now;

    socket.emit('quickEyes:mistake', {
      value,
      penaltyMode: qe.config.penaltyMode,
      lockDurationMs: qe.config.penaltyMode === 'plus1s' ? 1000 : 0,
    });
    emitRoomState(io, room);
  });

  socket.on('quickEyes:rematch', (payload?: { config?: Partial<QuickEyesConfig> }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.players.length < 2 || room.status !== 'finished') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player || player.role !== 'host') return;
    if (payload?.config !== undefined && !roomManager.isValidQuickEyesConfig(payload.config, room.config.quickEyes.gridSize)) return;
    startQuickEyesMatch(io, room, payload?.config);
  });
}
