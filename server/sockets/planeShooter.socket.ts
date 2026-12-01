import type { Server, Socket } from 'socket.io';
import { roomManager } from '../rooms/roomManager';
import { emitRoomState } from './socketUtils';

/**
 * Modular socket handler stub for Game 3: Plane Shooter.
 * Follow this exact pattern when implementing real-time 2-player Plane Shooter:
 * - Add full state types in /shared/types.ts
 * - Add game loop / projectile / collision logic here
 * - Register inside /server/sockets/registerSockets.ts
 */
export function registerPlaneShooterSocket(io: Server, socket: Socket): void {
  socket.on('planeShooter:start', () => {
    const room = roomManager.getRoomBySocket(socket.id);
    if (!room) return;
    const player = roomManager.getPlayerBySocket(room, socket.id);
    if (!player || player.role !== 'host') return;

    roomManager.clearGameTimers(room.code);
    room.config.selectedGame = 'planeShooter';
    room.status = 'playing';
    room.game = {
      type: 'planeShooter',
      data: { phase: 'comingSoon' },
    };

    emitRoomState(io, room);
  });
}
