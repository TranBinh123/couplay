import type { Server, Socket } from 'socket.io';
import { DOTS_HIDDEN_OWNER, HIDDEN_VALUE } from '../../shared/constants';
import type { QuickEyesPlayerProgress, QuickEyesState, Room } from '../../shared/types';

/** Hidden Numbers mode keeps every value secret until the match finishes. */
export function isQuickEyesHidden(qe: QuickEyesState): boolean {
  return qe.config.hiddenMode && qe.phase !== 'finished';
}

/**
 * Copy of a room that is safe to broadcast to every socket in it.
 * - Strips socket ids and server-only lockout timestamps.
 * - In hidden mode, removes every value that would let a client solve the board:
 *   cell values, the board seed (the PRNG is public, so the seed reveals the board)
 *   and next targets. Each player receives their own next target through a
 *   private `quickEyes:reveal` event.
 */
export function toPublicRoom(room: Room): Room {
  const players = room.players.map((p) => ({ ...p, socketId: '' }));
  const game = room.game;

  if (game?.type === 'dots') {
    const ds = game.data;
    // With hidden scores, nobody learns who owns which box until the match ends.
    if (!room.config.dots.hideScores || ds.phase === 'finished') {
      return { ...room, players, game };
    }
    return {
      ...room,
      players,
      game: {
        type: 'dots',
        data: {
          ...ds,
          boxOwners: ds.boxOwners.map((owner) => (owner === null ? null : DOTS_HIDDEN_OWNER)),
          lastMove: ds.lastMove ? { ...ds.lastMove, playerId: null } : null,
        },
      },
    };
  }

  if (!game || game.type !== 'quickEyes') {
    return { ...room, players, game };
  }

  const qe = game.data;
  const hidden = isQuickEyesHidden(qe);

  const progressByPlayerId: Record<string, QuickEyesPlayerProgress> = {};
  for (const [playerId, progress] of Object.entries(qe.progressByPlayerId)) {
    progressByPlayerId[playerId] = {
      ...progress,
      lockedUntil: 0,
      nextTarget:
        hidden && progress.nextTarget !== null ? HIDDEN_VALUE : progress.nextTarget,
    };
  }

  return {
    ...room,
    players,
    game: {
      type: 'quickEyes',
      data: {
        ...qe,
        seed: hidden ? 0 : qe.seed,
        cells: hidden ? qe.cells.map((v) => (v === null ? null : HIDDEN_VALUE)) : qe.cells,
        progressByPlayerId,
      },
    },
  };
}

/** The only sanctioned way to send `room:state`. Refreshes the server clock first. */
export function emitRoomState(io: Server, room: Room): void {
  if (room.game?.type === 'caro' || room.game?.type === 'quickEyes') {
    room.game.data.serverNow = Date.now();
  } else if (room.game?.type === 'planeShooter') {
    room.game.data.serverNow = Date.now();
  }
  io.to(room.code).emit('room:state', toPublicRoom(room));
}

/**
 * Unsubscribes a socket from every socket.io room except its own id and `keep`.
 * Without this a socket that creates or joins a second room keeps receiving
 * broadcasts (room:state, reactions) from the first one.
 */
export function leaveOtherRooms(socket: Socket, keep?: string): void {
  for (const roomName of socket.rooms) {
    if (roomName !== socket.id && roomName !== keep) {
      socket.leave(roomName);
    }
  }
}

/** Returns the value only when it is a string; otherwise an empty string. */
export function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
