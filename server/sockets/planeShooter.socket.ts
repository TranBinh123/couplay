import type { Server, Socket } from 'socket.io';
import {
  evaluateShotAgainstFleet,
  generateRandomFleet,
  PLANE_TURN_SECONDS,
  parseCoord,
  toCoord,
  validateFleetPlacement,
} from '../../shared/planeShooterLogic';
import type {
  PlanePlacement,
  PlaneShooterState,
  PlaneShotRecord,
  Room,
} from '../../shared/types';
import { roomManager } from '../rooms/roomManager';
import { emitRoomState } from './socketUtils';

// Server-private secret fleet layouts per roomCode -> playerId -> PlanePlacement[]
// Never included in broadcast room:state until phase === 'finished' (anti-cheat).
const secretLayoutsByRoom = new Map<string, Record<string, PlanePlacement[]>>();
const destroyedHeadsByRoom = new Map<string, Record<string, Set<number>>>();

export function clearPlaneShooterSecrets(roomCode: string): void {
  secretLayoutsByRoom.delete(roomCode);
  destroyedHeadsByRoom.delete(roomCode);
}

export function getPlaneShooterSecretLayout(
  roomCode: string,
  playerId: string
): PlanePlacement[] | null {
  return secretLayoutsByRoom.get(roomCode)?.[playerId] ?? null;
}

/**
 * (Re)starts the per-turn clock for the current shooter. When it runs out the
 * turn passes to the opponent, so an idle player cannot stall the match.
 */
function schedulePlaneTurn(io: Server, room: Room, ps: PlaneShooterState): void {
  roomManager.clearGameTimers(room.code);
  ps.turnDeadline = Date.now() + PLANE_TURN_SECONDS * 1000;
  const timer = setTimeout(() => {
    // Ignore if the match moved on (finished, rematched, or room reset).
    if (room.game?.type !== 'planeShooter' || room.game.data !== ps || ps.phase !== 'playing') return;
    const next = room.players.find((p) => p.id !== ps.currentTurnPlayerId);
    if (!next) return;
    ps.currentTurnPlayerId = next.id;
    schedulePlaneTurn(io, room, ps);
    emitRoomState(io, room);
  }, PLANE_TURN_SECONDS * 1000);
  roomManager.registerGameTimer(room.code, timer);
}

export function startPlaneShooterMatch(io: Server, room: Room): void {
  if (room.players.length < 2) return;

  roomManager.clearGameTimers(room.code);
  clearPlaneShooterSecrets(room.code);

  const [p1, p2] = room.players;
  const layout1 = generateRandomFleet();
  const layout2 = generateRandomFleet();

  secretLayoutsByRoom.set(room.code, {
    [p1.id]: layout1,
    [p2.id]: layout2,
  });
  destroyedHeadsByRoom.set(room.code, {
    [p1.id]: new Set<number>(),
    [p2.id]: new Set<number>(),
  });

  const state: PlaneShooterState = {
    phase: 'placement',
    readyByPlayerId: {
      [p1.id]: false,
      [p2.id]: false,
    },
    currentTurnPlayerId: null,
    shotsOnPlayer: {
      [p1.id]: [],
      [p2.id]: [],
    },
    remainingPlanesByPlayerId: {
      [p1.id]: 3,
      [p2.id]: 3,
    },
    history: [],
    lastEvent: null,
    winner: null,
    revealedLayoutsByPlayerId: null,
    turnDeadline: null,
    serverNow: Date.now(),
  };

  room.config.selectedGame = 'planeShooter';
  room.status = 'playing';
  room.game = { type: 'planeShooter', data: state };

  // Send each player ONLY their own secret layout
  io.to(p1.socketId).emit('planeShooter:myLayout', { planes: layout1 });
  io.to(p2.socketId).emit('planeShooter:myLayout', { planes: layout2 });
  emitRoomState(io, room);
}

export function registerPlaneShooterSocket(io: Server, socket: Socket): void {
  socket.on('planeShooter:start', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room) return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    // Starting is only allowed from the waiting room, never over a match in progress.
    if (!player || player.role !== 'host' || room.players.length < 2 || room.status !== 'waiting') return;

    startPlaneShooterMatch(io, room);
  });

  socket.on('planeShooter:randomize', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'planeShooter') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player) return;

    const ps = room.game.data;
    if (ps.phase !== 'placement' || ps.readyByPlayerId[player.id]) return;

    const layouts = secretLayoutsByRoom.get(room.code);
    if (!layouts) return;

    const fresh = generateRandomFleet();
    layouts[player.id] = fresh;
    socket.emit('planeShooter:myLayout', { planes: fresh });
  });

  socket.on('planeShooter:setLayout', (payload: { planes: PlanePlacement[] }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'planeShooter') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player) return;

    const ps = room.game.data;
    if (ps.phase !== 'placement' || ps.readyByPlayerId[player.id]) return;

    const check = validateFleetPlacement(payload?.planes);
    if (!check.valid) return;

    const layouts = secretLayoutsByRoom.get(room.code);
    if (!layouts) return;

    const normalized = payload.planes.map((p, idx) => ({
      id: idx,
      centerRow: p.centerRow,
      centerCol: p.centerCol,
      orientation: p.orientation,
    }));
    layouts[player.id] = normalized;
    socket.emit('planeShooter:myLayout', { planes: normalized });
  });

  socket.on('planeShooter:setReady', (payload: { ready: boolean }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'planeShooter') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player) return;

    const ps = room.game.data;
    if (ps.phase !== 'placement') return;

    const layouts = secretLayoutsByRoom.get(room.code);
    const myLayout = layouts?.[player.id];
    if (!myLayout || !validateFleetPlacement(myLayout).valid) return;

    ps.readyByPlayerId[player.id] = Boolean(payload?.ready);

    // If both players are ready, transition to 'playing'
    const bothReady =
      room.players.length === 2 &&
      room.players.every((p) => ps.readyByPlayerId[p.id] === true);

    if (bothReady) {
      ps.phase = 'playing';
      const starter =
        room.players.find((p) => p.role === room.caroFirstRole) ?? room.players[0];
      ps.currentTurnPlayerId = starter.id;
      schedulePlaneTurn(io, room, ps);
    }

    emitRoomState(io, room);
  });

  const handleFire = (payload: { coord: string }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'planeShooter') return;
    const shooter = roomManager.getPlayerBySocket(room, socket.id);
    if (!shooter) return;

    const ps = room.game.data;
    if (ps.phase !== 'playing' || ps.currentTurnPlayerId !== shooter.id) return;

    const parsed = parseCoord(String(payload?.coord || ''));
    if (!parsed) return;

    const target = room.players.find((p) => p.id !== shooter.id);
    if (!target) return;

    const targetShots = ps.shotsOnPlayer[target.id] ?? [];
    if (targetShots.some((s) => s.row === parsed.row && s.col === parsed.col)) {
      // Cannot shoot already fired cell
      return;
    }

    const layouts = secretLayoutsByRoom.get(room.code);
    const targetFleet = layouts?.[target.id];
    if (!targetFleet) return;

    const evaluation = evaluateShotAgainstFleet(targetFleet, parsed.row, parsed.col);
    const now = Date.now();
    const coord = toCoord(parsed.row, parsed.col);

    const record: PlaneShotRecord = {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      turnNumber: ps.history.length + 1,
      shooterId: shooter.id,
      targetId: target.id,
      coord,
      row: parsed.row,
      col: parsed.col,
      result: evaluation.result,
      timestamp: now,
    };

    targetShots.push(record);
    ps.shotsOnPlayer[target.id] = targetShots;
    ps.history.push(record);

    if (evaluation.result === 'head' && evaluation.hitPlaneId !== null) {
      const destroyedMap = destroyedHeadsByRoom.get(room.code);
      if (destroyedMap) {
        const set = destroyedMap[target.id] ?? new Set<number>();
        set.add(evaluation.hitPlaneId);
        destroyedMap[target.id] = set;
        ps.remainingPlanesByPlayerId[target.id] = Math.max(0, 3 - set.size);
      }
    }

    const remainingAfter = ps.remainingPlanesByPlayerId[target.id] ?? 3;
    ps.lastEvent = {
      id: record.id,
      shooterId: shooter.id,
      targetId: target.id,
      coord,
      result: evaluation.result,
      remainingAfter,
    };

    if (remainingAfter <= 0) {
      // Shooter destroyed all 3 heads -> WIN!
      ps.phase = 'finished';
      ps.winner = shooter.id;
      ps.currentTurnPlayerId = null;
      ps.turnDeadline = null;
      roomManager.clearGameTimers(room.code);
      shooter.score += 1;
      room.status = 'finished';
      room.caroFirstRole = room.caroFirstRole === 'host' ? 'guest' : 'host';
      ps.revealedLayoutsByPlayerId = {
        [shooter.id]: layouts[shooter.id],
        [target.id]: layouts[target.id],
      };
    } else {
      // Hit or miss ALWAYS switches turn
      ps.currentTurnPlayerId = target.id;
      schedulePlaneTurn(io, room, ps);
    }

    emitRoomState(io, room);
  };

  socket.on('planeShooter:fire', handleFire);

  // Rematch only after the match ended, and only by the host.
  socket.on('planeShooter:rematch', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.players.length < 2 || room.status !== 'finished') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player || player.role !== 'host') return;
    startPlaneShooterMatch(io, room);
  });
}
