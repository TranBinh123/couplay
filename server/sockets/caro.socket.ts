import type { Server, Socket } from 'socket.io';
import {
  evaluateCaroMove,
  getWinLengthForSize,
  usesBlockedBothEndsRule,
} from '../../shared/caroLogic';
import type { CaroConfig, CaroState, CaroSymbol, Room } from '../../shared/types';
import { roomManager } from '../rooms/roomManager';
import { emitRoomState } from './socketUtils';

function scheduleTurnTimer(io: Server, roomCode: string, turnSeconds: number): void {
  roomManager.clearGameTimers(roomCode);

  const timer = setTimeout(() => {
    const room = roomManager.getRoom(roomCode);
    if (!room || room.game?.type !== 'caro') return;
    const caro = room.game.data;
    if (caro.winner !== null) return;

    // Turn timed out -> pass turn to opponent
    const timedOutSymbol = caro.currentTurn;
    caro.currentTurn = timedOutSymbol === 'X' ? 'O' : 'X';
    caro.lastTimeoutSymbol = timedOutSymbol;
    caro.blockedLineNotice = null;
    caro.serverNow = Date.now();
    caro.turnDeadline = caro.serverNow + caro.config.turnSeconds * 1000;

    scheduleTurnTimer(io, roomCode, caro.config.turnSeconds);
    emitRoomState(io, room);
  }, turnSeconds * 1000);

  roomManager.registerGameTimer(roomCode, timer);
}

export function startCaroMatch(io: Server, room: Room, nextConfig?: Partial<CaroConfig>): void {
  if (room.players.length < 2) return;

  if (nextConfig !== undefined) {
    if (!roomManager.isValidCaroConfig(nextConfig)) return;
    if (!roomManager.updateRoomConfig(room, { caro: nextConfig })) return;
  }

  roomManager.clearGameTimers(room.code);

  const config = room.config.caro;
  const firstPlayer =
    room.players.find((p) => p.role === room.caroFirstRole) ?? room.players[0];
  const secondPlayer =
    room.players.find((p) => p.id !== firstPlayer.id) ?? room.players[1];

  const symbolsByPlayerId: Record<string, CaroSymbol> = {
    [firstPlayer.id]: 'X',
    [secondPlayer.id]: 'O',
  };

  const now = Date.now();
  const state: CaroState = {
    config: { ...config },
    winLength: getWinLengthForSize(config.size),
    blockedBothEndsRule: usesBlockedBothEndsRule(config.size),
    board: Array(config.size * config.size).fill(null),
    currentTurn: 'X',
    symbolsByPlayerId,
    serverNow: now,
    turnDeadline: now + config.turnSeconds * 1000,
    lastMove: null,
    moveCount: 0,
    winningLine: null,
    blockedLineNotice: null,
    winner: null,
    winReason: null,
    lastTimeoutSymbol: null,
  };

  room.config.selectedGame = 'caro';
  room.status = 'playing';
  room.game = { type: 'caro', data: state };

  scheduleTurnTimer(io, room.code, config.turnSeconds);
  emitRoomState(io, room);
}

export function registerCaroSocket(io: Server, socket: Socket): void {
  socket.on('caro:start', (payload?: { config?: Partial<CaroConfig> }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room) return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player || player.role !== 'host' || room.players.length < 2 || room.status !== 'waiting') return;
    if (payload?.config !== undefined && !roomManager.isValidCaroConfig(payload.config)) return;

    startCaroMatch(io, room, payload?.config);
  });

  socket.on('caro:move', (payload: { row: number; col: number }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'caro') return;

    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player) return;

    const caro = room.game.data;
    if (caro.winner !== null) return;

    const playerSymbol = caro.symbolsByPlayerId[player.id];
    if (!playerSymbol || playerSymbol !== caro.currentTurn) return;

    // payload may be missing or malformed; reading fields with ?. keeps the handler from throwing,
    // because a throw inside a socket.io listener crashes the whole server process.
    const row = payload?.row;
    const col = payload?.col;
    const size = caro.config.size;
    if (
      !Number.isInteger(row) ||
      !Number.isInteger(col) ||
      row < 0 ||
      row >= size ||
      col < 0 ||
      col >= size
    ) {
      return;
    }

    const idx = row * size + col;
    if (caro.board[idx] !== null) return;

    // Apply move
    caro.board[idx] = playerSymbol;
    caro.moveCount += 1;
    caro.lastMove = { row, col };
    caro.lastTimeoutSymbol = null;
    caro.blockedLineNotice = null;

    const evalResult = evaluateCaroMove(caro.board, size, row, col, playerSymbol);
    const now = Date.now();
    caro.serverNow = now;

    if (evalResult.winningLine) {
      caro.winningLine = evalResult.winningLine;
      caro.winner = player.id;
      caro.winReason = 'line';
      player.score += 1;
      room.status = 'finished';
      // Swap starter for next round
      room.caroFirstRole = room.caroFirstRole === 'host' ? 'guest' : 'host';
      roomManager.clearGameTimers(room.code);
      emitRoomState(io, room);
      return;
    }

    if (caro.moveCount >= size * size) {
      caro.winner = 'draw';
      caro.winReason = 'draw';
      room.status = 'finished';
      room.caroFirstRole = room.caroFirstRole === 'host' ? 'guest' : 'host';
      roomManager.clearGameTimers(room.code);
      emitRoomState(io, room);
      return;
    }

    if (evalResult.blockedLineDetected) {
      caro.blockedLineNotice = {
        playerId: player.id,
        symbol: playerSymbol,
        length: evalResult.blockedLineDetected.length,
        timestamp: now,
      };
    }

    caro.currentTurn = playerSymbol === 'X' ? 'O' : 'X';
    caro.turnDeadline = now + caro.config.turnSeconds * 1000;
    scheduleTurnTimer(io, room.code, caro.config.turnSeconds);

    emitRoomState(io, room);
  });

  socket.on('caro:rematch', (payload?: { config?: Partial<CaroConfig> }) => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.players.length < 2 || room.status !== 'finished') return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player || player.role !== 'host') return;
    if (payload?.config !== undefined && !roomManager.isValidCaroConfig(payload.config)) return;
    startCaroMatch(io, room, payload?.config);
  });
}
