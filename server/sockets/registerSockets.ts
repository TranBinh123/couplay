import type { Server, Socket } from 'socket.io';
import { REACTION_EMOJIS } from '../../shared/constants';
import type { EmojiReactionEvent, GameType, RoomConfig } from '../../shared/types';
import { roomManager } from '../rooms/roomManager';
import { registerCaroSocket } from './caro.socket';
import {
  clearPlaneShooterSecrets,
  getPlaneShooterSecretLayout,
  registerPlaneShooterSocket,
} from './planeShooter.socket';
import { registerQuickEyesSocket } from './quickEyes.socket';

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
        if (!payload?.playerId) {
          ack?.({ ok: false, error: 'INVALID_PLAYER' });
          return;
        }
        const room = roomManager.createRoom(
          payload.playerId,
          socket.id,
          payload.playerName || 'Player 1'
        );
        socket.join(room.code);
        ack?.({ ok: true, room });
        io.to(room.code).emit('room:state', room);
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
        if (!payload?.code || !payload?.playerId) {
          ack?.({ ok: false, error: 'INVALID_INPUT' });
          return;
        }
        const result = roomManager.joinOrReconnectRoom(
          payload.code,
          payload.playerId,
          socket.id,
          payload.playerName || 'Player 2'
        );

        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        socket.join(result.room.code);
        // Refresh serverNow if active game uses timers, or resend secret plane layout on reconnect
        if (result.room.game?.type === 'caro') {
          result.room.game.data.serverNow = Date.now();
        } else if (result.room.game?.type === 'quickEyes') {
          result.room.game.data.serverNow = Date.now();
        } else if (result.room.game?.type === 'planeShooter') {
          const layout = getPlaneShooterSecretLayout(
            result.room.code,
            payload.playerId
          );
          if (layout) {
            socket.emit('planeShooter:myLayout', { planes: layout });
          }
        }

        ack?.({ ok: true, room: result.room, reconnected: result.reconnected });
        io.to(result.room.code).emit('room:state', result.room);
      }
    );

    socket.on('room:updateConfig', (payload: Partial<RoomConfig>) => {
      const room = roomManager.getRoomBySocket(socket.id);
      if (!room) return;
      const player = roomManager.getPlayerBySocket(room, socket.id);
      if (!player || player.role !== 'host') return;

      roomManager.updateRoomConfig(room, payload);
      io.to(room.code).emit('room:state', room);
    });

    socket.on('room:backToHub', (payload?: { selectedGame?: GameType }) => {
      const room = roomManager.getRoomBySocket(socket.id);
      if (!room) return;
      clearPlaneShooterSecrets(room.code);
      roomManager.returnToWaiting(room, payload?.selectedGame);
      io.to(room.code).emit('room:state', room);
    });

    socket.on('room:leave', () => {
      const result = roomManager.leaveRoomBySocket(socket.id);
      if (!result) return;
      socket.leave(result.code);
      if (!result.room || result.room.status === 'waiting') {
        clearPlaneShooterSecrets(result.code);
      }
      if (result.room) {
        io.to(result.code).emit('room:partnerLeft', {
          playerName: result.leftPlayer.name,
        });
        io.to(result.code).emit('room:state', result.room);
      }
    });

    socket.on('reaction:send', (payload: { emoji: string }) => {
      const room = roomManager.getRoomBySocket(socket.id);
      if (!room) return;
      const player = roomManager.getPlayerBySocket(room, socket.id);
      if (!player) return;

      const emoji = String(payload?.emoji || '');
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

    socket.on('disconnect', () => {
      const info = roomManager.markDisconnected(socket.id, (updatedRoom, removedPlayerId) => {
        if (updatedRoom) {
          io.to(updatedRoom.code).emit('room:partnerTimeoutLeft', {
            playerId: removedPlayerId,
          });
          io.to(updatedRoom.code).emit('room:state', updatedRoom);
        }
      });

      if (info) {
        io.to(info.room.code).emit('room:state', info.room);
      }
    });
  });
}
