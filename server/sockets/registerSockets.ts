import type { Server, Socket } from 'socket.io';
import { REACTION_EMOJIS, ROOM_GAMES } from '../../shared/constants';
import type { EmojiReactionEvent, GameType, RoomConfig } from '../../shared/types';
import { roomManager } from '../rooms/roomManager';
import { registerCaroSocket } from './caro.socket';
import {
  clearPlaneShooterSecrets,
  getPlaneShooterSecretLayout,
  registerPlaneShooterSocket,
} from './planeShooter.socket';
import { clearDotsSecrets, registerDotsSocket } from './dots.socket';
import { clearDrawSecrets, registerDrawSocket } from './draw.socket';
import { registerQuickEyesSocket } from './quickEyes.socket';
import { asString, emitRoomState, leaveOtherRooms, toPublicRoom } from './socketUtils';

/** Drops every server-only game secret for a room (plane layouts, dots tile values, words to draw). */
function clearGameSecrets(roomCode: string): void {
  clearPlaneShooterSecrets(roomCode);
  clearDotsSecrets(roomCode);
  clearDrawSecrets(roomCode);
}

export function registerSockets(io: Server): void {
  io.on('connection', (socket: Socket) => {
    // Sync server clock on connect
    socket.emit('server:hello', { serverNow: Date.now() });

    socket.on(
      'room:create',
      (
        payload: { playerId: string; playerName: string },
        ack?: (res: { ok: boolean; room?: unknown; error?: string }) => void
      ) => {
        const playerId = asString(payload?.playerId);
        if (!playerId) {
          ack?.({ ok: false, error: 'INVALID_PLAYER' });
          return;
        }
        // createRoom detaches the socket from any previous room; drop the socket.io subscriptions too.
        leaveOtherRooms(socket);
        const room = roomManager.createRoom(
          playerId,
          socket.id,
          asString(payload?.playerName) || 'Player 1'
        );
        socket.join(room.code);
        ack?.({ ok: true, room: toPublicRoom(room) });
        emitRoomState(io, room);
      }
    );

    socket.on(
      'room:join',
      (
        payload: { code: string; playerId: string; playerName: string },
        ack?: (res: {
          ok: boolean;
          room?: unknown;
          reconnected?: boolean;
          error?: string;
        }) => void
      ) => {
        const code = asString(payload?.code);
        const playerId = asString(payload?.playerId);
        if (!code || !playerId) {
          ack?.({ ok: false, error: 'INVALID_INPUT' });
          return;
        }
        const result = roomManager.joinOrReconnectRoom(
          code,
          playerId,
          socket.id,
          asString(payload?.playerName) || 'Player 2'
        );

        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        leaveOtherRooms(socket, result.room.code);
        socket.join(result.room.code);

        // On reconnect, resend this player's secret plane layout (it is never in room:state).
        if (result.room.game?.type === 'planeShooter') {
          const layout = getPlaneShooterSecretLayout(result.room.code, playerId);
          if (layout) {
            socket.emit('planeShooter:myLayout', { planes: layout });
          }
        }

        ack?.({ ok: true, room: toPublicRoom(result.room), reconnected: result.reconnected });
        emitRoomState(io, result.room);
      }
    );

    socket.on('room:updateConfig', (payload: Partial<RoomConfig>) => {
      const room = roomManager.getRoomBySocket(socket.id);
      if (!room) return;
      const player = roomManager.getPlayerBySocket(room, socket.id);
      if (!player || player.role !== 'host') return;

      if (!roomManager.updateRoomConfig(room, payload)) return;
      emitRoomState(io, room);
    });

    socket.on('room:backToHub', (payload?: { selectedGame?: GameType }) => {
      const room = roomManager.getRoomBySocket(socket.id);
      if (!room) return;
      const selectedGame =
        payload?.selectedGame && ROOM_GAMES.includes(payload.selectedGame)
          ? payload.selectedGame
          : undefined;
      clearGameSecrets(room.code);
      roomManager.returnToWaiting(room, selectedGame);
      emitRoomState(io, room);
    });

    socket.on('room:leave', () => {
      const result = roomManager.leaveRoomBySocket(socket.id);
      if (!result) return;
      socket.leave(result.code);
      if (!result.room || result.room.status === 'waiting') {
        clearGameSecrets(result.code);
      }
      if (result.room) {
        io.to(result.code).emit('room:partnerLeft', {
          playerName: result.leftPlayer.name,
        });
        emitRoomState(io, result.room);
      }
    });

    socket.on('reaction:send', (payload: { emoji: string }) => {
      const room = roomManager.getRoomBySocket(socket.id);
      if (!room) return;
      const player = roomManager.getPlayerBySocket(room, socket.id);
      if (!player) return;

      const emoji = asString(payload?.emoji);
      if (!REACTION_EMOJIS.includes(emoji as (typeof REACTION_EMOJIS)[number])) {
        return;
      }

      const event: EmojiReactionEvent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        roomCode: room.code,
        playerId: player.id,
        playerName: player.name,
        emoji,
        timestamp: Date.now(),
      };
      io.to(room.code).emit('reaction:receive', event);
    });

    // Modular Game Socket Handlers
    registerCaroSocket(io, socket);
    registerQuickEyesSocket(io, socket);
    registerPlaneShooterSocket(io, socket);
    registerDotsSocket(io, socket);
    registerDrawSocket(io, socket);

    socket.on('disconnect', () => {
      const info = roomManager.markDisconnected(socket.id, (updatedRoom, removedPlayerId, roomCode) => {
        if (!updatedRoom) {
          // Last player gone and the room was deleted: drop its secrets too.
          clearGameSecrets(roomCode);
          return;
        }
        if (updatedRoom.status === 'waiting') {
          clearGameSecrets(updatedRoom.code);
        }
        io.to(updatedRoom.code).emit('room:partnerTimeoutLeft', {
          playerId: removedPlayerId,
        });
        emitRoomState(io, updatedRoom);
      });

      if (info) {
        emitRoomState(io, info.room);
      }
    });
  });
}
