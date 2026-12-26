import { randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  DRAW_COLORS,
  DRAW_HEIGHT,
  DRAW_REVEAL_MS,
  DRAW_ROUNDS,
  DRAW_ROUND_SECONDS,
  DRAW_WIDTH,
} from '../../shared/constants';
import type { DrawPointsEvent, DrawState, DrawStroke, DrawSync, Player, Room } from '../../shared/types';
import { roomManager } from '../rooms/roomManager';
import { DRAW_WORDS, normalizeGuess } from './drawWords';
import { asString, emitRoomState } from './socketUtils';

const MAX_GUESS_LENGTH = 40;
const MAX_GUESSES_KEPT = 20;
/** Numbers per message and per drawing; stops a client from filling server memory. */
const MAX_BATCH = 400;
const MAX_DRAWING = 40_000;

// Server-only. Words must never reach the guesser; strokes are too heavy for room:state.
const secretsByRoom = new Map<string, { words: string[]; strokes: DrawStroke[]; size: number }>();

export function clearDrawSecrets(roomCode: string): void {
  secretsByRoom.delete(roomCode);
}

function pickWords(count: number): string[] {
  const pool = [...DRAW_WORDS];
  return Array.from({ length: count }, () => pool.splice(randomInt(pool.length), 1)[0]);
}

function schedule(room: Room, ds: DrawState, ms: number, run: () => void): void {
  roomManager.clearGameTimers(room.code);
  const timer = setTimeout(() => {
    // Ignore if the match moved on (finished, rematched, or room reset).
    if (room.game?.data === ds) run();
  }, ms);
  roomManager.registerGameTimer(room.code, timer);
}

function startRound(io: Server, room: Room, ds: DrawState, round: number): void {
  const secrets = secretsByRoom.get(room.code);
  if (!secrets) return;
  secrets.strokes = [];
  secrets.size = 0;

  ds.phase = 'drawing';
  ds.round = round;
  ds.drawerId = room.players[(round - 1) % 2].id;
  ds.mask = secrets.words[round - 1].replace(/\S/g, '_');
  ds.word = null;
  ds.solved = false;
  ds.guesses = [];
  ds.turnDeadline = Date.now() + DRAW_ROUND_SECONDS * 1000;
  schedule(room, ds, DRAW_ROUND_SECONDS * 1000, () => endRound(io, room, ds, false));
  emitRoomState(io, room);
}

function endRound(io: Server, room: Room, ds: DrawState, solved: boolean): void {
  const secrets = secretsByRoom.get(room.code);
  if (!secrets) return;
  ds.phase = 'reveal';
  ds.word = secrets.words[ds.round - 1];
  ds.solved = solved;
  if (solved) ds.teamScore += 1;
  schedule(room, ds, DRAW_REVEAL_MS, () => {
    if (ds.round < ds.totalRounds) {
      startRound(io, room, ds, ds.round + 1);
      return;
    }
    ds.phase = 'finished';
    room.status = 'finished';
    clearDrawSecrets(room.code);
    emitRoomState(io, room);
  });
  emitRoomState(io, room);
}

function startDrawMatch(io: Server, room: Room): void {
  secretsByRoom.set(room.code, { words: pickWords(DRAW_ROUNDS), strokes: [], size: 0 });
  const ds: DrawState = {
    phase: 'drawing',
    round: 1,
    totalRounds: DRAW_ROUNDS,
    drawerId: room.players[0].id,
    mask: '',
    word: null,
    solved: false,
    teamScore: 0,
    guesses: [],
    turnDeadline: 0,
    serverNow: Date.now(),
  };
  room.config.selectedGame = 'draw';
  room.status = 'playing';
  room.game = { type: 'draw', data: ds };
  startRound(io, room, ds, 1);
}

function isValidPoints(payload: DrawPointsEvent): boolean {
  const { start, color, points } = payload ?? {};
  return (
    typeof start === 'boolean' &&
    Number.isInteger(color) &&
    color >= 0 &&
    color < DRAW_COLORS.length &&
    Array.isArray(points) &&
    points.length > 0 &&
    points.length <= MAX_BATCH &&
    points.length % 2 === 0 &&
    points.every((n, i) => Number.isInteger(n) && n >= 0 && n <= (i % 2 === 0 ? DRAW_WIDTH : DRAW_HEIGHT))
  );
}

export function registerDrawSocket(io: Server, socket: Socket): void {
  const context = (): { room: Room; player: Player; ds: DrawState } | null => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.game?.type !== 'draw') return null;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    return player ? { room, player, ds: room.game.data } : null;
  };

  const startFrom = (status: Room['status']) => () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room || room.players.length < 2 || room.status !== status) return;
    if (roomManager.getPlayerBySocket(room, socket.id)?.role !== 'host') return;
    startDrawMatch(io, room);
  };
  socket.on('draw:start', startFrom('waiting'));
  socket.on('draw:rematch', startFrom('finished'));

  // Pulled by each client on mount, new round and reconnect.
  socket.on('draw:sync', (ack?: (res: DrawSync) => void) => {
    if (typeof ack !== 'function') return;
    const ctx = context();
    const secrets = ctx && secretsByRoom.get(ctx.room.code);
    if (!ctx || !secrets) return ack({ word: null, strokes: [] });
    ack({
      word: ctx.ds.drawerId === ctx.player.id ? secrets.words[ctx.ds.round - 1] : null,
      strokes: secrets.strokes,
    });
  });

  socket.on('draw:points', (payload: DrawPointsEvent) => {
    const ctx = context();
    if (!ctx || ctx.ds.phase !== 'drawing' || ctx.ds.drawerId !== ctx.player.id) return;
    const secrets = secretsByRoom.get(ctx.room.code);
    if (!secrets || !isValidPoints(payload)) return;
    const { start, color, points } = payload;
    if (secrets.size + points.length > MAX_DRAWING) return;

    const last = secrets.strokes.at(-1);
    if (!start && !last) return;
    secrets.size += points.length;
    if (start || !last) secrets.strokes.push({ color, points: [...points] });
    else last.points.push(...points);
    socket.to(ctx.room.code).emit('draw:points', { start, color, points });
  });

  socket.on('draw:clear', () => {
    const ctx = context();
    if (!ctx || ctx.ds.phase !== 'drawing' || ctx.ds.drawerId !== ctx.player.id) return;
    const secrets = secretsByRoom.get(ctx.room.code);
    if (!secrets) return;
    secrets.strokes = [];
    secrets.size = 0;
    socket.to(ctx.room.code).emit('draw:clear');
  });

  socket.on('draw:guess', (payload: { text: string }) => {
    const ctx = context();
    if (!ctx || ctx.ds.phase !== 'drawing' || ctx.ds.drawerId === ctx.player.id) return;
    const secrets = secretsByRoom.get(ctx.room.code);
    const text = asString(payload?.text).trim().slice(0, MAX_GUESS_LENGTH);
    if (!secrets || !text) return;

    const correct = normalizeGuess(text) === normalizeGuess(secrets.words[ctx.ds.round - 1]);
    ctx.ds.guesses = [...ctx.ds.guesses, { id: Date.now() + Math.random(), text, correct }].slice(-MAX_GUESSES_KEPT);
    if (correct) endRound(io, ctx.room, ctx.ds, true);
    else emitRoomState(io, ctx.room);
  });
}
