import { AlertTriangle, ArrowLeft, Clock, HelpCircle, RotateCcw, Trophy } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getHoverEndpoints } from '../../../shared/caroLogic';
import { CARO_SIZES } from '../../../shared/constants';
import type { CaroCoord, CaroSize, CaroState, Room } from '../../../shared/types';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import { soundFx } from '../../utils/soundFx';
import { CaroRuleModal } from './CaroRuleModal';

const SEEN_RULE_KEY = 'duoplay_caro_rules_seen';

interface CaroGameProps {
  room: Room;
  caro: CaroState;
}

export const CaroGame: React.FC<CaroGameProps> = ({ room, caro }) => {
  const { t } = useLanguage();
  const { playerId, clockOffsetMs, makeCaroMove, rematchCaro, backToHub } = useSocket();
  const isHost = room.players.some((player) => player.id === playerId && player.role === 'host');

  const [hoverCoord, setHoverCoord] = useState<CaroCoord | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(caro.config.turnSeconds);
  const [showSizePicker, setShowSizePicker] = useState(false);
  const [showRuleModal, setShowRuleModal] = useState<boolean>(() => {
    const seen = localStorage.getItem(SEEN_RULE_KEY);
    return seen !== 'true';
  });

  const prevMoveCountRef = useRef<number>(caro.moveCount);
  const prevWinnerRef = useRef<string | null>(caro.winner);

  const me = room.players.find((p) => p.id === playerId);
  const partner = room.players.find((p) => p.id !== playerId);
  const mySymbol = me ? caro.symbolsByPlayerId[me.id] : undefined;
  const partnerSymbol = partner ? caro.symbolsByPlayerId[partner.id] : undefined;
  const isMyTurn = caro.winner === null && mySymbol === caro.currentTurn;

  // Sound feedback on new moves and win
  useEffect(() => {
    if (caro.moveCount > prevMoveCountRef.current && caro.lastMove) {
      const placedSymbol =
        caro.board[caro.lastMove.row * caro.config.size + caro.lastMove.col];
      soundFx.playPlacePiece(placedSymbol === 'X');
    }
    prevMoveCountRef.current = caro.moveCount;
  }, [caro.moveCount, caro.lastMove, caro.board, caro.config.size]);

  useEffect(() => {
    if (caro.winner && prevWinnerRef.current === null) {
      if (caro.winner !== 'draw') {
        soundFx.playWinFanfare();
      }
    }
    prevWinnerRef.current = caro.winner;
  }, [caro.winner]);

  // Synchronized turn countdown timer
  useEffect(() => {
    if (caro.winner !== null) {
      setSecondsLeft(0);
      return;
    }

    const updateTimer = () => {
      const serverNowApprox = Date.now() + clockOffsetMs;
      const rem = Math.max(0, Math.ceil((caro.turnDeadline - serverNowApprox) / 1000));
      setSecondsLeft(rem);
    };

    updateTimer();
    const id = setInterval(updateTimer, 200);
    return () => clearInterval(id);
  }, [caro.turnDeadline, caro.winner, clockOffsetMs]);

  const handleCloseRules = () => {
    localStorage.setItem(SEEN_RULE_KEY, 'true');
    setShowRuleModal(false);
  };

  // Hover endpoints preview for Blocked-2-Ends awareness
  const hoverEndpoints = useMemo(() => {
    if (!hoverCoord || !isMyTurn || !mySymbol || !caro.blockedBothEndsRule) return [];
    if (caro.board[hoverCoord.row * caro.config.size + hoverCoord.col] !== null) return [];
    return getHoverEndpoints(
      caro.board,
      caro.config.size,
      hoverCoord.row,
      hoverCoord.col,
      mySymbol
    );
  }, [hoverCoord, isMyTurn, mySymbol, caro.board, caro.config.size, caro.blockedBothEndsRule]);

  const winningSet = useMemo(() => {
    const s = new Set<string>();
    if (caro.winningLine) {
      for (const coord of caro.winningLine) {
        s.add(`${coord.row}:${coord.col}`);
      }
    }
    return s;
  }, [caro.winningLine]);

  const size = caro.config.size;
  const timerPercent = Math.min(
    100,
    Math.max(0, (secondsLeft / caro.config.turnSeconds) * 100)
  );

  const playerX = room.players.find((p) => caro.symbolsByPlayerId[p.id] === 'X');
  const playerO = room.players.find((p) => caro.symbolsByPlayerId[p.id] === 'O');

  const blockedNoticeText = useMemo(() => {
    if (!caro.blockedLineNotice) return null;
    if (caro.blockedLineNotice.playerId === playerId) {
      return t.caroBlockedNotice(caro.blockedLineNotice.length);
    }
    return null;
  }, [caro.blockedLineNotice, playerId, t]);

  const cellTextClass =
    size === 3
      ? 'text-4xl sm:text-5xl'
      : size === 5
      ? 'text-2xl sm:text-3xl'
      : size === 10
      ? 'text-base sm:text-xl'
      : 'text-[11px] min-[400px]:text-xs sm:text-base';

  const matchInfo = (
    <>
      <span>
        {size}×{size}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {caro.winLength} {caro.blockedBothEndsRule ? t.winRuleBlocked : t.winRuleStandard}
      </span>
    </>
  );

  return (
    <div className="mx-auto max-w-4xl px-3 pb-24 pt-3 sm:px-6 sm:pt-4">
      <CaroRuleModal open={showRuleModal} onClose={handleCloseRules} />

      {/* Top Action Strip */}
      <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4 sm:gap-3">
        <button
          type="button"
          onClick={() => backToHub('caro')}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#111217]/15 bg-white px-3 py-2 text-xs font-semibold text-[#111217] transition-colors hover:border-[#111217]/40 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToHub}</span>
        </button>

        {/* Thông tin ván: nằm giữa thanh trên màn hình ≥ sm */}
        <div className="hidden items-center gap-3 rounded-full bg-white/90 px-4 py-1.5 text-xs font-medium text-[#111217]/75 sm:flex">
          {matchInfo}
        </div>

        <button
          type="button"
          onClick={() => setShowRuleModal(true)}
          aria-label={t.caroRuleBtn}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#111217]/15 bg-white px-3 py-2 text-xs font-semibold text-[#111217] transition-colors hover:border-[#EF223C] hover:text-[#EF223C] cursor-pointer"
        >
          <HelpCircle className="h-4 w-4" />
          <span className="max-[380px]:hidden">{t.caroRuleBtn}</span>
        </button>
      </div>

      {/* Thông tin ván: dòng riêng trên điện thoại */}
      <div className="mx-auto mb-3 flex w-fit flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-full bg-white/90 px-4 py-1.5 text-center text-xs font-medium text-[#111217]/75 sm:hidden">
        {matchInfo}
      </div>

      {/* Match HUD Card */}
      <div className="mb-3 rounded-2xl border border-[#111217]/12 bg-white p-3 sm:mb-4 sm:p-4">
        <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-3">
          {/* Player X */}
          <div
            className={`order-2 flex min-w-0 items-center gap-2 rounded-xl p-2 transition-colors sm:order-none sm:gap-2.5 sm:p-2.5 ${
              caro.currentTurn === 'X' && caro.winner === null
                ? 'bg-[#EF223C]/10 ring-1 ring-[#EF223C]/35'
                : 'bg-[#DFE5EB]/40'
            }`}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EF223C] sm:h-9 sm:w-9 font-mono text-lg font-extrabold text-white">
              X
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-[#111217]">
                {playerX?.name || 'X'}
                {playerX?.id === playerId ? ` (${t.you})` : ''}
              </div>
              <div className="truncate text-xs text-[#111217]/65 tabular-nums">
                {t.score}: {playerX?.score ?? 0}
              </div>
            </div>
          </div>

          {/* Center Timer & Turn */}
          <div className="order-1 col-span-2 flex flex-row items-center justify-center gap-3 text-center sm:order-none sm:col-span-1 sm:flex-col sm:gap-0">
            {caro.winner === null ? (
              <>
                <div className="flex items-center gap-1 font-mono text-2xl font-bold tabular-nums text-[#111217]">
                  <Clock
                    className={`h-4 w-4 ${
                      secondsLeft <= 5 ? 'text-[#EF223C]' : 'text-[#111217]/60'
                    }`}
                  />
                  <span
                    key={secondsLeft <= 5 ? secondsLeft : 'calm'}
                    className={secondsLeft <= 5 ? 'animate-tick text-[#EF223C]' : ''}
                  >
                    {secondsLeft}s
                  </span>
                </div>
                <span
                  key={caro.currentTurn}
                  className={`animate-tick text-xs font-semibold sm:mt-0.5 ${
                    isMyTurn ? 'text-[#EF223C]' : 'text-[#111217]/65'
                  }`}
                >
                  {isMyTurn ? t.caroTurnYou : t.caroTurnPartner}
                </span>
              </>
            ) : (
              <div className="text-xs font-bold uppercase tracking-wider text-[#EF223C]">
                {t.finished}
              </div>
            )}
          </div>

          {/* Player O */}
          <div
            className={`order-3 flex min-w-0 items-center justify-end gap-2 rounded-xl p-2 text-right transition-colors sm:order-none sm:gap-2.5 sm:p-2.5 ${
              caro.currentTurn === 'O' && caro.winner === null
                ? 'bg-[#111217]/8 ring-1 ring-[#111217]/30'
                : 'bg-[#DFE5EB]/40'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-[#111217]">
                {playerO?.name || 'O'}
                {playerO?.id === playerId ? ` (${t.you})` : ''}
              </div>
              <div className="truncate text-xs text-[#111217]/65 tabular-nums">
                {t.score}: {playerO?.score ?? 0}
              </div>
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#111217] sm:h-9 sm:w-9 font-mono text-lg font-extrabold text-white">
              O
            </div>
          </div>
        </div>

        {/* Turn Timer Progress Bar */}
        {caro.winner === null && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#DFE5EB]">
            <div
              key={caro.turnDeadline}
              className={`h-full origin-left transition-transform duration-1000 ease-linear ${
                secondsLeft <= 5 ? 'bg-[#EF223C]' : 'bg-[#111217]'
              }`}
              style={{ transform: `scaleX(${timerPercent / 100})` }}
            />
          </div>
        )}
      </div>

      {/* Timeout or Blocked-2-Ends Explanation Banner */}
      {(caro.lastTimeoutSymbol || blockedNoticeText) && caro.winner === null && (
        <div className="mb-3 space-y-2 sm:mb-4">
          {caro.lastTimeoutSymbol && (
            <div className="animate-rise flex items-center gap-2 rounded-xl border border-amber-500/35 bg-white px-4 py-2.5 text-xs font-medium text-[#111217]">
              <Clock className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                {t.caroTimeoutMsg} {caro.currentTurn}.
              </span>
            </div>
          )}
          {blockedNoticeText && (
            <div className="animate-rise flex items-center justify-between gap-3 rounded-xl border border-[#EF223C]/35 bg-white px-4 py-2.5 text-xs font-semibold text-[#EF223C]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{blockedNoticeText}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowRuleModal(true)}
                className="min-h-9 underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.caroRuleBtn}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Finish overlay: floats above the board without changing its layout */}
      {caro.winner !== null && (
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
              {caro.winner === 'draw'
                ? t.caroDraw
                : caro.winner === playerId
                ? t.caroWinYou
                : t.caroWinPartner}
            </h3>
            <p className="mt-1 text-xs text-[#111217]/65">{t.caroFirstNote}</p>

            <div className="mt-5 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSizePicker(false);
                    rematchCaro();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EF223C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#d41c34] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t.playAgain}</span>
                </button>
              )}

              {isHost && (
                <button
                  type="button"
                  onClick={() => setShowSizePicker((v) => !v)}
                  className="rounded-xl border border-[#111217]/20 bg-white px-4 py-3 text-sm font-semibold text-[#111217] transition-colors hover:border-[#111217] cursor-pointer"
                >
                  {t.caroChangeSize}
                </button>
              )}

              {!isHost && (
                <p className="self-center text-xs font-semibold text-[#111217]/65">{t.waitingForHost}</p>
              )}
              <button
                type="button"
                onClick={() => backToHub('caro')}
                className="rounded-xl bg-[#DFE5EB] px-4 py-3 text-sm font-semibold text-[#111217] transition-colors hover:bg-[#cfd8e1] cursor-pointer"
              >
                {t.backToHub}
              </button>
            </div>

            {isHost && showSizePicker && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-[#111217]/10 pt-3">
                {CARO_SIZES.map((sz: CaroSize) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      setShowSizePicker(false);
                      rematchCaro({ size: sz });
                    }}
                    className={`min-h-10 rounded-lg px-3.5 py-1.5 font-mono text-xs font-bold transition-colors cursor-pointer ${
                      sz === size
                        ? 'bg-[#111217] text-white'
                        : 'border border-[#111217]/20 bg-white text-[#111217] hover:border-[#EF223C]'
                    }`}
                  >
                    {sz}×{sz}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Square Caro Grid */}
      <div className="animate-rise flex flex-col items-center">
        <div
          className="w-full rounded-2xl border border-[#111217]/15 bg-white p-1.5 shadow-sm sm:p-3"
          style={{
            maxWidth: size <= 5 ? '420px' : size === 10 ? '540px' : '640px',
          }}
        >
          <div
            className="grid aspect-square w-full touch-manipulation gap-px rounded-xl bg-[#111217]/15 p-px sm:gap-[2px] sm:p-[2px]"
            style={{
              gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
              // Equal rows: a placed piece must not stretch its row.
              gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
            }}
            onMouseLeave={() => setHoverCoord(null)}
          >
            {caro.board.map((cell, index) => {
              const row = Math.floor(index / size);
              const col = index % size;
              const isWinning = winningSet.has(`${row}:${col}`);
              const isLastMove =
                caro.lastMove?.row === row && caro.lastMove?.col === col;
              const endpointInfo = hoverEndpoints.find(
                (ep) => ep.coord.row === row && ep.coord.col === col
              );
              const canClick = isMyTurn && cell === null;

              return (
                <button
                  key={index}
                  type="button"
                  disabled={!canClick}
                  onMouseEnter={() => {
                    if (canClick) setHoverCoord({ row, col });
                  }}
                  onClick={() => {
                    if (canClick) {
                      // Keep the ghost piece as instant feedback until the server confirms.
                      setHoverCoord({ row, col });
                      makeCaroMove(row, col);
                    }
                  }}
                  className={`relative flex items-center justify-center transition-colors select-none ${
                    isWinning
                      ? 'bg-[#EF223C] text-white'
                      : isLastMove
                      ? 'bg-[#DFE5EB]/70'
                      : 'bg-white'
                  } ${
                    canClick
                      ? 'hover:bg-[#DFE5EB]/55 cursor-pointer'
                      : 'cursor-default'
                  }`}
                  aria-label={`Row ${row + 1} Column ${col + 1}`}
                >
                  {/* Hover Endpoint Indicator (faint open/blocked hint) */}
                  {endpointInfo && (
                    <span
                      className={`pointer-events-none absolute inset-[2px] rounded-xs border-2 ${
                        endpointInfo.blocked
                          ? 'border-dashed border-[#EF223C]/55 bg-[#EF223C]/10'
                          : 'border-dashed border-emerald-600/50 bg-emerald-500/10'
                      }`}
                    />
                  )}

                  {/* Placed Piece */}
                  {cell && (
                    <span
                      className={`animate-piece-pop font-mono font-extrabold leading-none ${cellTextClass} ${
                        isWinning
                          ? 'text-white'
                          : cell === 'X'
                          ? 'text-[#EF223C]'
                          : 'text-[#111217]'
                      }`}
                    >
                      {cell}
                    </span>
                  )}

                  {/* Ghost Hover Preview */}
                  {!cell &&
                    canClick &&
                    hoverCoord?.row === row &&
                    hoverCoord?.col === col && (
                      <span
                        className={`pointer-events-none font-mono font-extrabold leading-none opacity-30 ${cellTextClass} ${
                          mySymbol === 'X' ? 'text-[#EF223C]' : 'text-[#111217]'
                        }`}
                      >
                        {mySymbol}
                      </span>
                    )}

                  {/* Subtle last-move indicator dot */}
                  {isLastMove && !isWinning && (
                    <span
                      className="pointer-events-none absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-[#EF223C]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {caro.blockedBothEndsRule && (
          <p className="mt-3 rounded-full bg-white/90 px-4 py-1.5 text-center text-xs text-[#111217]/75">
            <span className="hidden [@media(hover:hover)]:inline">{t.caroHoverTip} · </span>
            {partner?.name}: {partnerSymbol}
          </p>
        )}
      </div>
    </div>
  );
};
