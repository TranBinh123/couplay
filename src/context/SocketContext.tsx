import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  CaroConfig,
  EmojiReactionEvent,
  GameType,
  PlanePlacement,
  QuickEyesConfig,
  Room,
  RoomConfig,
} from '../../shared/types';
import { soundFx } from '../utils/soundFx';

const PLAYER_ID_KEY = 'duoplay_player_id';
const NICKNAME_KEY = 'duoplay_nickname';
const ROOM_CODE_KEY = 'duoplay_active_room';
const ROOM_REQUEST_TIMEOUT_MS = 15_000;

function getOrCreatePlayerId(): string {
  let id = sessionStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export type ConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';

interface MistakeNotification {
  index: number;
  value: number | null;
  penaltyMode: QuickEyesConfig['penaltyMode'];
  lockDurationMs: number;
  timestamp: number;
}

interface DotsCaptureNotice {
  /** Boxes this player claimed with the last edge. */
  count: number;
  /** Boxes claimed in the current turn so far. */
  combo: number;
  /** Increments on every notice so repeats still trigger effects. */
  seq: number;
}

interface SocketContextValue {
  socket: Socket | null;
  connectionStatus: ConnectionStatus;
  playerId: string;
  nickname: string;
  setNickname: (name: string) => void;
  room: Room | null;
  clockOffsetMs: number;
  reactions: EmojiReactionEvent[];
  systemNotice: { type: 'partnerLeft' | 'partnerTimeout' | 'roomLost'; playerName?: string } | null;
  clearSystemNotice: () => void;
  lastMistake: MistakeNotification | null;
  lastDotsCapture: DotsCaptureNotice | null;
  createRoom: (name: string) => Promise<{ ok: boolean; error?: string }>;
  joinRoom: (code: string, name: string) => Promise<{ ok: boolean; error?: string }>;
  leaveRoom: () => void;
  updateConfig: (partial: Partial<RoomConfig>) => void;
  backToHub: (selectedGame?: GameType) => void;
  sendReaction: (emoji: string) => void;
  startCaro: (config?: Partial<CaroConfig>) => void;
  makeCaroMove: (row: number, col: number) => void;
  rematchCaro: (config?: Partial<CaroConfig>) => void;
  startQuickEyes: (config?: Partial<QuickEyesConfig>) => void;
  tapQuickEyes: (index: number) => void;
  rematchQuickEyes: (config?: Partial<QuickEyesConfig>) => void;
  myPlaneLayout: PlanePlacement[];
  startPlaneShooter: () => void;
  randomizePlaneLayout: () => void;
  setPlaneLayout: (planes: PlanePlacement[]) => void;
  setPlaneReady: (ready: boolean) => void;
  firePlaneShot: (coord: string) => void;
  rematchPlaneShooter: () => void;
  startDots: () => void;
  pickDotsTile: (slot: 0 | 1) => void;
  drawDotsEdge: (edge: number) => void;
  rematchDots: () => void;
  startDraw: () => void;
  guessDraw: (text: string) => void;
  rematchDraw: () => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [nickname, setNicknameState] = useState<string>(
    () => localStorage.getItem(NICKNAME_KEY) || ''
  );
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('reconnecting');
  const [room, setRoom] = useState<Room | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [reactions, setReactions] = useState<EmojiReactionEvent[]>([]);
  const [systemNotice, setSystemNotice] = useState<{
    type: 'partnerLeft' | 'partnerTimeout' | 'roomLost';
    playerName?: string;
  } | null>(null);
  const [lastMistake, setLastMistake] = useState<MistakeNotification | null>(null);
  const [lastDotsCapture, setLastDotsCapture] = useState<DotsCaptureNotice | null>(null);
  const [myPlaneLayout, setMyPlaneLayout] = useState<PlanePlacement[]>([]);

  const socketRef = useRef<Socket | null>(null);

  const setNickname = useCallback((name: string) => {
    setNicknameState(name);
    localStorage.setItem(NICKNAME_KEY, name);
  }, []);

  const syncClockFromServer = useCallback((serverNow?: number) => {
    if (typeof serverNow === 'number') {
      setClockOffsetMs(serverNow - Date.now());
    }
  }, []);

  useEffect(() => {
    const socketUrl = import.meta.env.VITE_SOCKET_URL || undefined;
    const socket = io(socketUrl, {
      // Start with polling so the app remains connected if the WebSocket upgrade is rejected.
      // Socket.IO will still attempt to upgrade to WebSocket automatically.
      transports: ['polling', 'websocket'],
      // If polling itself is blocked (proxy, CORS), try WebSocket instead of failing forever.
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 3000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionStatus('connected');
      // Auto-recover active room session after reconnect or page reload
      const activeCode = sessionStorage.getItem(ROOM_CODE_KEY);
      const savedName = localStorage.getItem(NICKNAME_KEY) || '';
      if (activeCode && savedName.trim()) {
        socket.emit(
          'room:join',
          { code: activeCode, playerId, playerName: savedName },
          (res: { ok: boolean; room?: Room }) => {
            if (res?.ok && res.room) {
              setRoom(res.room);
            } else {
              sessionStorage.removeItem(ROOM_CODE_KEY);
              setRoom(null);
              setSystemNotice({ type: 'roomLost' });
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      setConnectionStatus('reconnecting');
    });

    socket.on('connect_error', (error) => {
      console.error('[Couplay Socket.IO] Connection failed:', error.message, error);
      setConnectionStatus('disconnected');
    });

    socket.on('server:hello', (payload: { serverNow: number }) => {
      syncClockFromServer(payload?.serverNow);
    });

    socket.on('room:state', (nextRoom: Room) => {
      if (nextRoom.game && 'serverNow' in nextRoom.game.data) {
        syncClockFromServer(nextRoom.game.data.serverNow);
      }
      sessionStorage.setItem(ROOM_CODE_KEY, nextRoom.code);
      setRoom(nextRoom);
    });

    socket.on('room:partnerLeft', (payload: { playerName?: string }) => {
      setSystemNotice({ type: 'partnerLeft', playerName: payload?.playerName });
    });

    socket.on('room:partnerTimeoutLeft', () => {
      setSystemNotice({ type: 'partnerTimeout' });
    });

    socket.on('reaction:receive', (event: EmojiReactionEvent) => {
      soundFx.playEmojiPop();
      setReactions((prev) => [...prev.slice(-14), event]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== event.id));
      }, 2200);
    });

    socket.on(
      'quickEyes:mistake',
      (payload: {
        index: number;
        value: number | null;
        penaltyMode: QuickEyesConfig['penaltyMode'];
        lockDurationMs: number;
      }) => {
        soundFx.playErrorBuzz();
        setLastMistake({ ...payload, timestamp: Date.now() });
      }
    );

    socket.on('planeShooter:myLayout', (payload: { planes: PlanePlacement[] }) => {
      if (Array.isArray(payload?.planes)) {
        setMyPlaneLayout(payload.planes);
      }
    });

    // Private: only the player who claimed boxes receives this (scores may be hidden).
    socket.on('dots:captured', (payload: { count: number; combo: number }) => {
      if (typeof payload?.count !== 'number' || typeof payload?.combo !== 'number') return;
      setLastDotsCapture((prev) => ({
        count: payload.count,
        combo: payload.combo,
        seq: (prev?.seq ?? 0) + 1,
      }));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [playerId, syncClockFromServer]);

  // Socket.IO queues the request while offline, so a tap during a cold start still goes through.
  const requestRoom = useCallback(
    async (
      event: 'room:create' | 'room:join',
      payload: { playerName: string; code?: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      const socket = socketRef.current;
      if (!socket) return { ok: false, error: 'GENERIC' };
      setNickname(payload.playerName);
      setSystemNotice(null);
      // An explicit choice wins over the automatic rejoin of an older room.
      sessionStorage.removeItem(ROOM_CODE_KEY);
      try {
        const res: { ok: boolean; room?: Room; error?: string } = await socket
          .timeout(ROOM_REQUEST_TIMEOUT_MS)
          .emitWithAck(event, { ...payload, playerId });
        if (!res.ok || !res.room) return { ok: false, error: res.error || 'GENERIC' };
        sessionStorage.setItem(ROOM_CODE_KEY, res.room.code);
        setRoom(res.room);
        return { ok: true };
      } catch {
        return { ok: false, error: 'TIMEOUT' };
      }
    },
    [playerId, setNickname]
  );

  const createRoom = useCallback(
    (name: string) => requestRoom('room:create', { playerName: name }),
    [requestRoom]
  );

  const joinRoom = useCallback(
    (code: string, name: string) =>
      requestRoom('room:join', { code: code.trim().toUpperCase(), playerName: name }),
    [requestRoom]
  );

  const leaveRoom = useCallback(() => {
    socketRef.current?.emit('room:leave');
    sessionStorage.removeItem(ROOM_CODE_KEY);
    setRoom(null);
    setSystemNotice(null);
    // Clean ?room= param from URL if present
    if (window.location.search.includes('room=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const updateConfig = useCallback((partial: Partial<RoomConfig>) => {
    socketRef.current?.emit('room:updateConfig', partial);
  }, []);

  const backToHub = useCallback((selectedGame?: GameType) => {
    socketRef.current?.emit('room:backToHub', { selectedGame });
  }, []);

  const sendReaction = useCallback((emoji: string) => {
    socketRef.current?.emit('reaction:send', { emoji });
  }, []);

  const startCaro = useCallback((config?: Partial<CaroConfig>) => {
    socketRef.current?.emit('caro:start', { config });
  }, []);

  const makeCaroMove = useCallback((row: number, col: number) => {
    socketRef.current?.emit('caro:move', { row, col });
  }, []);

  const rematchCaro = useCallback((config?: Partial<CaroConfig>) => {
    socketRef.current?.emit('caro:rematch', { config });
  }, []);

  const startQuickEyes = useCallback((config?: Partial<QuickEyesConfig>) => {
    socketRef.current?.emit('quickEyes:start', { config });
  }, []);

  const tapQuickEyes = useCallback((index: number) => {
    socketRef.current?.emit('quickEyes:tap', { index });
  }, []);

  const rematchQuickEyes = useCallback((config?: Partial<QuickEyesConfig>) => {
    socketRef.current?.emit('quickEyes:rematch', { config });
  }, []);

  const startPlaneShooter = useCallback(() => {
    socketRef.current?.emit('planeShooter:start');
  }, []);

  const randomizePlaneLayout = useCallback(() => {
    socketRef.current?.emit('planeShooter:randomize');
  }, []);

  const setPlaneLayout = useCallback((planes: PlanePlacement[]) => {
    setMyPlaneLayout(planes);
    socketRef.current?.emit('planeShooter:setLayout', { planes });
  }, []);

  const setPlaneReady = useCallback((ready: boolean) => {
    socketRef.current?.emit('planeShooter:setReady', { ready });
  }, []);

  const firePlaneShot = useCallback((coord: string) => {
    socketRef.current?.emit('planeShooter:fire', { coord });
  }, []);

  const rematchPlaneShooter = useCallback(() => {
    socketRef.current?.emit('planeShooter:rematch');
  }, []);

  const startDots = useCallback(() => {
    socketRef.current?.emit('dots:start');
  }, []);

  const pickDotsTile = useCallback((slot: 0 | 1) => {
    socketRef.current?.emit('dots:pick', { slot });
  }, []);

  const drawDotsEdge = useCallback((edge: number) => {
    socketRef.current?.emit('dots:drawEdge', { edge });
  }, []);

  const rematchDots = useCallback(() => {
    socketRef.current?.emit('dots:rematch');
  }, []);

  const startDraw = useCallback(() => {
    socketRef.current?.emit('draw:start');
  }, []);

  const guessDraw = useCallback((text: string) => {
    socketRef.current?.emit('draw:guess', { text });
  }, []);

  const rematchDraw = useCallback(() => {
    socketRef.current?.emit('draw:rematch');
  }, []);

  const clearSystemNotice = useCallback(() => setSystemNotice(null), []);

  return (
    <SocketContext.Provider
      value={{
        socket: socketRef.current,
        connectionStatus,
        playerId,
        nickname,
        setNickname,
        room,
        clockOffsetMs,
        reactions,
        systemNotice,
        clearSystemNotice,
        lastMistake,
        lastDotsCapture,
        createRoom,
        joinRoom,
        leaveRoom,
        updateConfig,
        backToHub,
        sendReaction,
        startCaro,
        makeCaroMove,
        rematchCaro,
        startQuickEyes,
        tapQuickEyes,
        rematchQuickEyes,
        myPlaneLayout,
        startPlaneShooter,
        randomizePlaneLayout,
        setPlaneLayout,
        setPlaneReady,
        firePlaneShot,
        rematchPlaneShooter,
        startDots,
        pickDotsTile,
        drawDotsEdge,
        rematchDots,
        startDraw,
        guessDraw,
        rematchDraw,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
