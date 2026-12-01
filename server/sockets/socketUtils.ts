import type { Server } from 'socket.io';
import type { Room } from '../../shared/types';

export function emitRoomState(io: Server, room: Room): void {
  const now = Date.now();
  if (room.game?.type === 'caro' || room.game?.type === 'quickEyes') {
    room.game.data.serverNow = now;
  }
  io.to(room.code).emit('room:state', room);
}
