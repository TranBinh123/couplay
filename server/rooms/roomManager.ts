import { DEFAULT_ROOM_CONFIG, RECONNECT_GRACE_MS } from '../../shared/constants';
import type { GameType, Player, Room, RoomConfig } from '../../shared/types';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class RoomManager {
  private rooms = new Map<string, Room>();
  private socketToRoom = new Map<string, string>();
  private graceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private gameTimers = new Map<string, Set<ReturnType<typeof setTimeout>>>();

  private generateCode(): string {
    let code = '';
    do {
      code = Array.from({ length: 6 }, () => {
        const idx = Math.floor(Math.random() * CODE_CHARS.length);
        return CODE_CHARS[idx];
      }).join('');
    } while (this.rooms.has(code));
    return code;
  }

  public getRoom(code: string): Room | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  public getRoomBySocket(socketId: string): Room | undefined {
    const code = this.socketToRoom.get(socketId);
    if (!code) return undefined;
    return this.rooms.get(code);
  }

  public getPlayerBySocket(room: Room, socketId: string): Player | undefined {
    return room.players.find((p) => p.socketId === socketId);
  }

  public createRoom(playerId: string, socketId: string, playerName: string): Room {
    // Clean up if socket was already in another room
    this.removeSocketMapping(socketId);

    const code = this.generateCode();
    const host: Player = {
      id: playerId,
      socketId,
      name: playerName.trim().slice(0, 24) || 'Player 1',
      role: 'host',
      connected: true,
      score: 0,
      disconnectedAt: null,
    };

    const room: Room = {
      code,
      players: [host],
      status: 'waiting',
      config: structuredClone(DEFAULT_ROOM_CONFIG),
      caroFirstRole: 'host',
      game: null,
      createdAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, code);
    return room;
  }

  public joinOrReconnectRoom(
    rawCode: string,
    playerId: string,
    socketId: string,
    playerName: string
  ): { ok: true; room: Room; reconnected: boolean } | { ok: false; error: 'NOT_FOUND' | 'ROOM_FULL' } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'NOT_FOUND' };
    }

    // Check if playerId already exists in room (reconnect flow)
    const existing = room.players.find((p) => p.id === playerId);
    if (existing) {
      this.clearGraceTimer(code, playerId);
      if (existing.socketId !== socketId) {
        this.socketToRoom.delete(existing.socketId);
      }
      existing.socketId = socketId;
      if (playerName.trim()) {
        existing.name = playerName.trim().slice(0, 24);
      }
      existing.connected = true;
      existing.disconnectedAt = null;
      this.socketToRoom.set(socketId, code);
      return { ok: true, room, reconnected: true };
    }

    if (room.players.length >= 2) {
      return { ok: false, error: 'ROOM_FULL' };
    }

    this.removeSocketMapping(socketId);

    const guest: Player = {
      id: playerId,
      socketId,
      name: playerName.trim().slice(0, 24) || 'Player 2',
      role: 'guest',
      connected: true,
      score: 0,
      disconnectedAt: null,
    };

    room.players.push(guest);
    this.socketToRoom.set(socketId, code);
    return { ok: true, room, reconnected: false };
  }

  public updateRoomConfig(room: Room, partial: Partial<RoomConfig>): Room {
    if (partial.selectedGame) {
      room.config.selectedGame = partial.selectedGame;
    }
    if (partial.caro) {
      room.config.caro = { ...room.config.caro, ...partial.caro };
    }
    if (partial.quickEyes) {
      const merged = { ...room.config.quickEyes, ...partial.quickEyes };
      const maxCells = merged.gridSize * merged.gridSize;
      merged.targetCount = Math.max(1, Math.min(merged.targetCount, maxCells));
      room.config.quickEyes = merged;
    }
    return room;
  }

  public returnToWaiting(room: Room, selectedGame?: GameType): Room {
    this.clearGameTimers(room.code);
    room.status = 'waiting';
    room.game = null;
    if (selectedGame) {
      room.config.selectedGame = selectedGame;
    }
    return room;
  }

  public markDisconnected(
    socketId: string,
    onGraceExpired: (room: Room | null, removedPlayerId: string) => void
  ): { room: Room; player: Player } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;

    const room = this.rooms.get(code);
    if (!room) {
      this.socketToRoom.delete(socketId);
      return null;
    }

    const player = room.players.find((p) => p.socketId === socketId);
    if (!player) return null;

    player.connected = false;
    player.disconnectedAt = Date.now();
    this.socketToRoom.delete(socketId);

    const timerKey = `${code}:${player.id}`;
    this.clearGraceTimer(code, player.id);

    const timer = setTimeout(() => {
      this.graceTimers.delete(timerKey);
      const currentRoom = this.rooms.get(code);
      if (!currentRoom) return;
      const target = currentRoom.players.find((p) => p.id === player.id);
      if (!target || target.connected) return;

      const updated = this.removePlayerFromRoom(code, player.id);
      onGraceExpired(updated, player.id);
    }, RECONNECT_GRACE_MS);

    this.graceTimers.set(timerKey, timer);
    return { room, player };
  }

  public leaveRoomBySocket(socketId: string): { room: Room | null; code: string; leftPlayer: Player } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;

    const room = this.rooms.get(code);
    this.socketToRoom.delete(socketId);
    if (!room) return null;

    const player = room.players.find((p) => p.socketId === socketId);
    if (!player) return null;

    this.clearGraceTimer(code, player.id);
    const updatedRoom = this.removePlayerFromRoom(code, player.id);
    return { room: updatedRoom, code, leftPlayer: player };
  }

  private removePlayerFromRoom(code: string, playerId: string): Room | null {
    const room = this.rooms.get(code);
    if (!room) return null;

    const leaving = room.players.find((p) => p.id === playerId);
    if (leaving) {
      this.socketToRoom.delete(leaving.socketId);
      this.clearGraceTimer(code, leaving.id);
    }

    room.players = room.players.filter((p) => p.id !== playerId);

    if (room.players.length === 0) {
      this.clearGameTimers(code);
      this.rooms.delete(code);
      return null;
    }

    // Promote remaining player to host if host left
    room.players[0].role = 'host';
    room.caroFirstRole = 'host';

    // Reset active game back to waiting if partner left mid-match
    if (room.status === 'playing' || room.status === 'finished') {
      this.clearGameTimers(code);
      room.status = 'waiting';
      room.game = null;
    }

    return room;
  }

  private removeSocketMapping(socketId: string): void {
    const existingCode = this.socketToRoom.get(socketId);
    if (existingCode) {
      this.leaveRoomBySocket(socketId);
    }
  }

  private clearGraceTimer(code: string, playerId: string): void {
    const key = `${code}:${playerId}`;
    const existing = this.graceTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      this.graceTimers.delete(key);
    }
  }

  public registerGameTimer(code: string, timer: ReturnType<typeof setTimeout>): void {
    let set = this.gameTimers.get(code);
    if (!set) {
      set = new Set();
      this.gameTimers.set(code, set);
    }
    set.add(timer);
  }

  public clearGameTimers(code: string): void {
    const set = this.gameTimers.get(code);
    if (!set) return;
    for (const timer of set) {
      clearTimeout(timer);
    }
    set.clear();
  }
}

export const roomManager = new RoomManager();
