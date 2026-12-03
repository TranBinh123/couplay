import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { DOTS_REVEAL_MS, DOTS_TILE_MAX, DOTS_TILE_MIN } from '../../shared/constants';
import {
  boxCount,
  boxesOfEdge,
  edgeCount,
  edgesOfBox,
  isValidEdgeIndex,
} from '../../shared/dotsLogic';
import type { DotsState, Room } from '../../shared/types';
import { roomManager } from '../rooms/roomManager';
import { emitRoomState } from './socketUtils';

// Tile values are server-only until the reveal. Keyed by roomCode.
const secretsByRoom = new Map<string, { tileValues: [number, number] }>();

export function clearDotsSecrets(roomCode: string): void {
  secretsByRoom.delete(roomCode);
}

function rollTileValues(): [number, number] {
  return [
    randomInt(DOTS_TILE_MIN, DOTS_TILE_MAX + 1),
    randomInt(DOTS_TILE_MIN, DOTS_TILE_MAX + 1),
  ];
}

export function startDotsMatch(io: Server, room: Room): void {
  if (room.players.length < 2) return;

  roomManager.clearGameTimers(room.code);
  secretsByRoom.set(room.code, { tileValues: rollTileValues() });

  const size = room.config.dots.size;
  const state: DotsState = {
    size,
    phase: 'choose',
    picksByPlayerId: {},
    tileValues: [null, null],
    firstPlayerId: null,
    edgeOwners: Array<string | null>(edgeCount(size)).fill(null),
    boxOwners: Array<string | null>(boxCount(size)).fill(null),
    currentTurnPlayerId: null,
    turnCaptures: 0,
    lastMove: null,
    winner: null,
  };

  room.config.selectedGame = 'dots';
  room.status = 'playing';
  room.game = { type: 'dots', data: state };
  emitRoomState(io, room);
}

export function registerDotsSocket(io: Server, socket: Socket): void {
  socket.on('dots:start', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room) return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    // Starting is only allowed from the waiting room, never over a match in progress.
    if (!player || player.role !== 'host' || room.players.length < 2 || room.status !== 'waiting') return;
    startDotsMatch(io, room);
  });

  socket.on('dots:pick', (payload: { slot: number }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'dots') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player) return;

    const ds = room.game.data;
    if (ds.phase !== 'choose' || ds.picksByPlayerId[player.id] !== undefined) return;
    const slot = payload?.slot;
    if (slot !== 0 && slot !== 1) return;
    // Each tile belongs to one player only.
    if (Object.values(ds.picksByPlayerId).includes(slot)) return;

    ds.picksByPlayerId[player.id] = slot;
    if (Object.keys(ds.picksByPlayerId).length < 2) {
      emitRoomState(io, room);
      return;
    }

    const secrets = secretsByRoom.get(room.code);
    if (!secrets) return;
    const [p1, p2] = room.players;
    ds.tileValues = [secrets.tileValues[0], secrets.tileValues[1]];
    const v1 = secrets.tileValues[ds.picksByPlayerId[p1.id]];
    const v2 = secrets.tileValues[ds.picksByPlayerId[p2.id]];
    ds.phase = 'reveal';
    ds.firstPlayerId = v1 === v2 ? null : v1 > v2 ? p1.id : p2.id;
    emitRoomState(io, room);

    const timer = setTimeout(() => {
      if (room.game?.type !== 'dots' || room.game.data !== ds || ds.phase !== 'reveal') return;
      if (ds.firstPlayerId === null) {
        // Tie: pick again with fresh tiles.
        ds.phase = 'choose';
        ds.picksByPlayerId = {};
        ds.tileValues = [null, null];
        secretsByRoom.set(room.code, { tileValues: rollTileValues() });
      } else {
        ds.phase = 'playing';
        ds.currentTurnPlayerId = ds.firstPlayerId;
        ds.turnCaptures = 0;
      }
      emitRoomState(io, room);
    }, DOTS_REVEAL_MS);
    roomManager.registerGameTimer(room.code, timer);
  });

  socket.on('dots:drawEdge', (payload: { edge: number }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'dots') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player) return;

    const ds = room.game.data;
    if (ds.phase !== 'playing' || ds.currentTurnPlayerId !== player.id) return;

    const edge = payload?.edge;
    if (!isValidEdgeIndex(ds.size, edge)) return;
    if (ds.edgeOwners[edge] !== null) return; // already drawn

    ds.edgeOwners[edge] = player.id;

    // A box is completed when all four of its edges are drawn and it is unclaimed.
    const completed = boxesOfEdge(ds.size, edge).filter(
      (box) =>
        ds.boxOwners[box] === null &&
        edgesOfBox(ds.size, box).every((e) => ds.edgeOwners[e] !== null)
    );
    for (const box of completed) {
      ds.boxOwners[box] = player.id;
    }

    const captured = completed.length;
    ds.lastMove = {
      edge,
      boxes: completed,
      playerId: player.id,
      captured,
      timestamp: Date.now(),
    };

    if (captured > 0) {
      // Completing a box keeps the turn and grants one more edge.
      ds.turnCaptures += captured;
      socket.emit('dots:captured', { count: captured, combo: ds.turnCaptures });
    } else {
      ds.turnCaptures = 0;
      const other = room.players.find((p) => p.id !== player.id);
      ds.currentTurnPlayerId = other ? other.id : null;
    }

    if (ds.boxOwners.every((owner) => owner !== null)) {
      const [p1, p2] = room.players;
      const c1 = ds.boxOwners.filter((owner) => owner === p1.id).length;
      const c2 = ds.boxOwners.filter((owner) => owner === p2.id).length;
      ds.phase = 'finished';
      ds.currentTurnPlayerId = null;
      ds.turnCaptures = 0;
      ds.winner = c1 === c2 ? 'draw' : c1 > c2 ? p1.id : p2.id;
      if (ds.winner !== 'draw') {
        const winner = room.players.find((p) => p.id === ds.winner);
        if (winner) winner.score += 1;
      }
      room.status = 'finished';
      secretsByRoom.delete(room.code);
      roomManager.clearGameTimers(room.code);
    }

    emitRoomState(io, room);
  });

  // Rematch only after the match ended, and only by the host.
  socket.on('dots:rematch', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.players.length < 2 || room.status !== 'finished') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player || player.role !== 'host') return;
    startDotsMatch(io, room);
  });
}
