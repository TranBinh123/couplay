import { ArrowLeft, Clock, Eraser, Eye, Pencil, RotateCcw, Send, Trophy } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DRAW_COLORS,
  DRAW_HEIGHT,
  DRAW_ROUND_SECONDS,
  DRAW_WIDTH,
} from '../../../shared/constants';
import type { DrawPointsEvent, DrawState, DrawSync, Room } from '../../../shared/types';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import { soundFx } from '../../utils/soundFx';

const CANVAS_SCALE = 2; // backing pixels per drawing unit, keeps lines sharp on phones
const LINE_WIDTH = 8;
const FLUSH_MS = 40;

interface DrawGameProps {
  room: Room;
  draw: DrawState;
}

export const DrawGame: React.FC<DrawGameProps> = ({ room, draw }) => {
  const { t } = useLanguage();
  const { socket, playerId, clockOffsetMs, guessDraw, rematchDraw, backToHub } = useSocket();

  const [color, setColor] = useState(0);
  const [guess, setGuess] = useState('');
  const [myWord, setMyWord] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(DRAW_ROUND_SECONDS);

  // The canvas itself is the client's copy of the drawing; the server keeps the strokes.
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPointRef = useRef<[number, number] | null>(null);
  const pendingRef = useRef<DrawPointsEvent | null>(null);
  const flushTimerRef = useRef<number | null>(null);
  const drawingRef = useRef(false);

  const isDrawer = draw.drawerId === playerId;
  const isHost = room.players.some((p) => p.id === playerId && p.role === 'host');
  const drawerName = room.players.find((p) => p.id === draw.drawerId)?.name ?? t.partner;
  // The word arrives with the server's strokes, so nobody draws before the canvas is in sync.
  const canDraw = isDrawer && draw.phase === 'drawing' && myWord !== null;

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    lastPointRef.current = null;
  }, []);

  const paint = useCallback(({ start, color: c, points }: DrawPointsEvent) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
    ctx.strokeStyle = DRAW_COLORS[c];
    ctx.lineWidth = LINE_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const from = !start && lastPointRef.current ? lastPointRef.current : [points[0], points[1]];
    // The tiny offset makes a single tap visible: canvas skips zero-length lines.
    ctx.moveTo(from[0] - 0.01, from[1]);
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.stroke();
    lastPointRef.current = [points[points.length - 2], points[points.length - 1]];
  }, []);

  // Live strokes, plus a full sync on mount, on every new round and after a reconnect.
  useEffect(() => {
    if (!socket) return;
    const sync = () => {
      setMyWord(null);
      drawingRef.current = false;
      pendingRef.current = null;
      socket.emit('draw:sync', (res: DrawSync) => {
        clearCanvas();
        for (const stroke of res.strokes) paint({ start: true, ...stroke });
        setMyWord(res.word);
      });
    };
    sync();
    // SocketContext registered its own 'connect' listener first, so the room is rejoined before this runs.
    socket.on('connect', sync);
    socket.on('draw:points', paint);
    socket.on('draw:clear', clearCanvas);
    return () => {
      socket.off('connect', sync);
      socket.off('draw:points', paint);
      socket.off('draw:clear', clearCanvas);
      if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    };
  }, [socket, draw.round, draw.drawerId, clearCanvas, paint]);

  useEffect(() => {
    if (draw.phase !== 'drawing') return;
    setGuess('');
    const tick = () =>
      setSecondsLeft(
        Math.max(0, Math.ceil((draw.turnDeadline - (Date.now() + clockOffsetMs)) / 1000))
      );
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [draw.phase, draw.turnDeadline, clockOffsetMs]);

  const prevPhaseRef = useRef(draw.phase);
  useEffect(() => {
    if (prevPhaseRef.current !== draw.phase) {
      if (draw.phase === 'reveal') draw.solved ? soundFx.playDotsCombo() : soundFx.playErrorBuzz();
      if (draw.phase === 'finished' && draw.teamScore > 0) soundFx.playWinFanfare();
    }
    prevPhaseRef.current = draw.phase;
  }, [draw.phase, draw.solved, draw.teamScore]);

  const flush = () => {
    if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
    flushTimerRef.current = null;
    if (pendingRef.current) socket?.emit('draw:points', pendingRef.current);
    pendingRef.current = null;
  };

  const addPoint = (e: React.PointerEvent<HTMLCanvasElement>, start: boolean) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number, max: number) => Math.round(Math.min(max, Math.max(0, n)));
    const points = [
      clamp(((e.clientX - rect.left) / rect.width) * DRAW_WIDTH, DRAW_WIDTH),
      clamp(((e.clientY - rect.top) / rect.height) * DRAW_HEIGHT, DRAW_HEIGHT),
    ];
    paint({ start, color, points });
    if (start) flush();
    if (pendingRef.current) pendingRef.current.points.push(...points);
    else pendingRef.current = { start, color, points };
    flushTimerRef.current ??= window.setTimeout(flush, FLUSH_MS);
  };

  const stopDrawing = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    flush();
  };

  const handleClear = () => {
    drawingRef.current = false;
    pendingRef.current = null;
    clearCanvas();
    socket?.emit('draw:clear');
  };

  const handleGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guess.trim()) return;
    guessDraw(guess);
    setGuess('');
  };

  const word = draw.word ?? (isDrawer ? myWord : null);
  const latestGuess = draw.guesses.at(-1);

  return (
    <div className="mx-auto max-w-2xl px-3 pb-24 pt-3 sm:px-6 sm:pt-4">
      {draw.phase === 'finished' && (
        <div
          className="animate-overlay fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#111217]/55 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t.finished}
        >
          <div className="animate-dialog my-auto w-full max-w-md rounded-2xl border border-white/70 bg-white p-5 text-center shadow-2xl sm:p-6">
            <div className="animate-trophy mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#EF223C]/10 text-[#EF223C]">
              <Trophy className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-extrabold text-[#111217]">
              {t.drawResult(draw.teamScore, draw.totalRounds)}
            </h3>
            <p className="mt-1 text-sm text-[#111217]/70">
              {draw.teamScore * 2 >= draw.totalRounds ? t.drawResultGood : t.drawResultLow}
            </p>
            <div className="mt-5 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
              {isHost ? (
                <button
                  type="button"
                  onClick={rematchDraw}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EF223C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#d41c34] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t.playAgain}</span>
                </button>
              ) : (
                <p className="self-center text-xs font-semibold text-[#111217]/65">{t.waitingForHost}</p>
              )}
              <button
                type="button"
                onClick={() => backToHub('draw')}
                className="rounded-xl bg-[#DFE5EB] px-4 py-3 text-sm font-semibold text-[#111217] hover:bg-[#cfd8e1] cursor-pointer"
              >
                {t.backToHub}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => backToHub('draw')}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#111217]/15 bg-white px-3 py-2 text-xs font-semibold text-[#111217] hover:border-[#111217]/40 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToHub}</span>
        </button>
        <span className="rounded-full bg-white/90 px-4 py-1.5 text-xs font-semibold tabular-nums text-[#111217]/75">
          {t.drawRound(draw.round, draw.totalRounds)} · {t.drawTeamScore(draw.teamScore)}
        </span>
      </div>

      {/* Role, word and clock */}
      <div className="mb-3 rounded-2xl border border-[#111217]/12 bg-white p-3 sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <div key={`${draw.round}-${draw.phase}`} className="animate-rise min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111217]/70">
              {isDrawer ? <Pencil className="h-3.5 w-3.5 shrink-0" /> : <Eye className="h-3.5 w-3.5 shrink-0" />}
              <span className="truncate">
                {draw.phase !== 'drawing'
                  ? draw.solved
                    ? t.drawSolved
                    : t.drawMissed
                  : isDrawer
                  ? t.drawYouDraw
                  : t.drawPartnerDraws(drawerName)}
              </span>
            </div>
            <div
              className={`mt-0.5 break-words text-xl font-extrabold sm:text-2xl ${
                draw.phase === 'reveal' && draw.solved ? 'text-emerald-700' : 'text-[#EF223C]'
              }`}
            >
              {word ?? (
                <span
                  className="flex flex-wrap gap-x-4 font-mono tracking-[0.25em] text-[#111217]"
                  aria-label={t.drawHint(draw.mask)}
                >
                  {draw.mask.split(' ').map((part, i) => (
                    <span key={i}>{part}</span>
                  ))}
                </span>
              )}
            </div>
          </div>
          {draw.phase === 'drawing' && (
            <div
              className={`flex shrink-0 items-center gap-1 font-mono text-2xl font-bold tabular-nums ${
                secondsLeft <= 10 ? 'text-[#EF223C]' : 'text-[#111217]'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span key={secondsLeft <= 10 ? secondsLeft : 'calm'} className={secondsLeft <= 10 ? 'animate-tick' : ''}>
                {secondsLeft}s
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="animate-rise rounded-2xl border border-[#111217]/15 bg-white p-1.5 shadow-sm sm:p-2">
        <canvas
          ref={canvasRef}
          width={DRAW_WIDTH * CANVAS_SCALE}
          height={DRAW_HEIGHT * CANVAS_SCALE}
          role="img"
          aria-label={t.drawCanvas}
          className={`block w-full touch-none select-none rounded-xl bg-[#FBFCFE] ${
            canDraw ? 'cursor-crosshair' : ''
          }`}
          onPointerDown={(e) => {
            if (!canDraw || !e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drawingRef.current = true;
            addPoint(e, true);
          }}
          onPointerMove={(e) => {
            if (canDraw && drawingRef.current && e.isPrimary) addPoint(e, false);
          }}
          onPointerUp={stopDrawing}
          onPointerCancel={stopDrawing}
        />
      </div>

      {draw.phase === 'drawing' &&
        (isDrawer ? (
          <div className="mt-3 flex items-center justify-center gap-2">
            {DRAW_COLORS.map((hex, i) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(i)}
                aria-label={t.drawColors[i]}
                aria-pressed={color === i}
                className={`h-11 w-11 rounded-full border-4 shadow-sm cursor-pointer ${
                  color === i ? 'scale-110 border-white ring-2 ring-[#111217]' : 'border-white'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <button
              type="button"
              onClick={handleClear}
              disabled={!canDraw}
              className="ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#111217] px-4 text-xs font-bold text-white cursor-pointer"
            >
              <Eraser className="h-4 w-4" />
              <span>{t.drawClear}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleGuess} className="mt-3 flex gap-2">
            <input
              type="text"
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              maxLength={40}
              autoComplete="off"
              enterKeyHint="send"
              aria-label={t.drawGuessPlaceholder}
              placeholder={t.drawGuessPlaceholder}
              className="min-w-0 flex-1 rounded-full border border-[#111217]/15 bg-white px-4 py-3 text-base font-semibold text-[#111217] placeholder:font-normal placeholder:text-[#111217]/55 focus:border-[#EF223C] focus:outline-hidden focus-visible:ring-4 focus-visible:ring-[#EF223C]/25"
            />
            <button
              type="submit"
              aria-label={t.drawSend}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EF223C] text-white shadow-sm cursor-pointer"
            >
              <Send className="h-5 w-5" />
            </button>
          </form>
        ))}

      {/* Both players see every guess: watching the wrong ones is half the fun */}
      {latestGuess && (
        <div className="mt-3 flex flex-wrap justify-center gap-1.5" aria-live="polite">
          {[...draw.guesses].reverse().map((g) => (
            <span
              key={g.id}
              className={`max-w-full truncate rounded-full px-3 py-1.5 text-sm font-bold ${
                g.correct
                  ? 'animate-dots-pop bg-emerald-700 text-white'
                  : g.id === latestGuess.id
                  ? 'animate-board-shake bg-white text-[#111217]'
                  : 'bg-white/80 text-[#111217]/65'
              }`}
            >
              {g.text}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
