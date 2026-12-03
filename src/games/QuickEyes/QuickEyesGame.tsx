import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, RotateCcw, Timer, Trophy } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HIDDEN_VALUE } from '../../../shared/constants';
import type { QuickEyesState, Room } from '../../../shared/types';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import { soundFx } from '../../utils/soundFx';

interface QuickEyesGameProps {
  room: Room;
  quickEyes: QuickEyesState;
}

export const QuickEyesGame: React.FC<QuickEyesGameProps> = ({ room, quickEyes }) => {
  const { t } = useLanguage();
  const {
    playerId,
    clockOffsetMs,
    lastMistake,
    lastReveal,
    tapQuickEyes,
    rematchQuickEyes,
    backToHub,
  } = useSocket();

  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [showGoBanner, setShowGoBanner] = useState<boolean>(false);
  const [timeRemainingSec, setTimeRemainingSec] = useState<number | null>(null);
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [wrongIndexFlash, setWrongIndexFlash] = useState<number | null>(null);
  const [isLockedOut, setIsLockedOut] = useState<boolean>(false);
  /** Hidden mode only: the one cell currently shown to this player. */
  const [reveal, setReveal] = useState<{ index: number; value: number } | null>(null);

  const lastCountdownBeepRef = useRef<number | null>(null);
  const prevMistakeTsRef = useRef<number>(0);
  const prevCompletedRef = useRef<number>(0);
  const prevWinnerRef = useRef<string | null>(quickEyes.winner);
  const prevRevealSeqRef = useRef<number>(0);

  const me = room.players.find((p) => p.id === playerId);
  const isHost = me?.role === 'host';
  const partner = room.players.find((p) => p.id !== playerId);

  const myProgress = me ? quickEyes.progressByPlayerId[me.id] : undefined;
  const partnerProgress = partner ? quickEyes.progressByPlayerId[partner.id] : undefined;

  const targetCount = quickEyes.config.targetCount;
  const gridSize = quickEyes.config.gridSize;
  const hidden = quickEyes.config.hiddenMode && quickEyes.phase !== 'finished';

  // Indexes this player has tapped correctly. Works in hidden mode, where values are not sent.
  const completedSet = useMemo(
    () => new Set(myProgress?.completedIndexes ?? []),
    [myProgress?.completedIndexes]
  );

  // Synchronized 3-2-1-GO & time-limit clock using server timestamp offset
  useEffect(() => {
    const tick = () => {
      const serverNow = Date.now() + clockOffsetMs;

      if (quickEyes.phase === 'countdown' || serverNow < quickEyes.goAt) {
        const msToGo = Math.max(0, quickEyes.goAt - serverNow);
        const sec = Math.min(3, Math.max(1, Math.ceil(msToGo / 1000)));
        setCountdownNum(sec);
        if (lastCountdownBeepRef.current !== sec) {
          lastCountdownBeepRef.current = sec;
          soundFx.playCountdownTick(false);
        }
      } else if (lastCountdownBeepRef.current !== 0 && quickEyes.phase === 'playing') {
        lastCountdownBeepRef.current = 0;
        soundFx.playCountdownTick(true);
        setShowGoBanner(true);
        setTimeout(() => setShowGoBanner(false), 650);
      }

      if (quickEyes.endAt !== null && quickEyes.phase !== 'finished') {
        const rem = Math.max(0, Math.ceil((quickEyes.endAt - serverNow) / 1000));
        setTimeRemainingSec(rem);
      } else if (quickEyes.endAt === null) {
        setTimeRemainingSec(null);
      } else {
        setTimeRemainingSec(0);
      }
    };

    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [quickEyes.phase, quickEyes.goAt, quickEyes.endAt, clockOffsetMs]);

  // Reset per-match refs when a new match starts. goAt changes every match; seed is 0 in hidden mode.
  useEffect(() => {
    lastCountdownBeepRef.current = null;
    prevCompletedRef.current = 0;
    setReveal(null);
  }, [quickEyes.goAt]);

  // Ascending musical note on correct tap
  useEffect(() => {
    if (!myProgress) return;
    if (myProgress.completedCount > prevCompletedRef.current) {
      soundFx.playAscendingNote(myProgress.completedCount - 1, targetCount);
    }
    prevCompletedRef.current = myProgress.completedCount;
  }, [myProgress?.completedCount, targetCount]);

  // Win fanfare
  useEffect(() => {
    if (quickEyes.winner && prevWinnerRef.current === null && quickEyes.winner !== 'draw') {
      soundFx.playWinFanfare();
    }
    prevWinnerRef.current = quickEyes.winner;
  }, [quickEyes.winner]);

  // Hidden mode: the server privately reveals the next target for ~1 second.
  useEffect(() => {
    if (!lastReveal || lastReveal.seq <= prevRevealSeqRef.current) return;
    prevRevealSeqRef.current = lastReveal.seq;
    setReveal({ index: lastReveal.index, value: lastReveal.value });
    const id = setTimeout(() => setReveal(null), lastReveal.durationMs);
    return () => clearTimeout(id);
  }, [lastReveal]);

  // Handle wrong-tap flash & penalty lockout (duration comes from the server)
  useEffect(() => {
    if (!lastMistake || lastMistake.timestamp <= prevMistakeTsRef.current) return;
    prevMistakeTsRef.current = lastMistake.timestamp;

    if (lastMistake.penaltyMode !== 'none') {
      setIsShaking(true);
      setWrongIndexFlash(lastMistake.index);
      setTimeout(() => {
        setIsShaking(false);
        setWrongIndexFlash(null);
      }, 360);
    }

    if (lastMistake.penaltyMode === 'plus1s' && lastMistake.lockDurationMs > 0) {
      setIsLockedOut(true);
      const tId = setTimeout(() => setIsLockedOut(false), lastMistake.lockDurationMs);
      return () => clearTimeout(tId);
    }
  }, [lastMistake]);

  const myPct = myProgress ? Math.round((myProgress.completedCount / targetCount) * 100) : 0;
  const partnerPct = partnerProgress
    ? Math.round((partnerProgress.completedCount / targetCount) * 100)
    : 0;

  const partnerRemaining = partnerProgress
    ? targetCount - partnerProgress.completedCount
    : targetCount;
  const showPartnerAlmostDone =
    quickEyes.phase === 'playing' && partnerRemaining > 0 && partnerRemaining <= 3;

  const canTapGrid = quickEyes.phase === 'playing' && !isLockedOut;

  // "Cần tìm" label. In hidden mode the target is shown only during a reveal.
  const myNext = myProgress?.nextTarget;
  const findLabel =
    myNext === null || myNext === undefined
      ? '✓'
      : myNext === HIDDEN_VALUE
      ? reveal
        ? String(reveal.value)
        : '?'
      : String(myNext);

  const partnerNext = partnerProgress?.nextTarget;
  const partnerFindSuffix =
    partnerNext !== null && partnerNext !== undefined && partnerNext !== HIDDEN_VALUE
      ? ` · ${t.qeFindLabel} ${partnerNext}`
      : '';

  const cellContent = (index: number, value: number): string => {
    if (value !== HIDDEN_VALUE) return String(value);
    if (completedSet.has(index)) return '✓';
    if (reveal && reveal.index === index) return String(reveal.value);
    return '?';
  };

  const matchInfo = (
    <>
      <span>
        {gridSize}×{gridSize}
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {targetCount} {quickEyes.config.order === 'asc' ? '1→N' : 'N→1'}
      </span>
      {quickEyes.config.hiddenMode && (
        <>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-semibold text-[#EF223C]">
            <EyeOff className="h-3.5 w-3.5" />
            {t.qeHiddenMode}
          </span>
        </>
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-4xl px-3 pb-24 pt-3 sm:px-6 sm:pt-4">
      {/* Top Action Strip */}
      <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4 sm:gap-3">
        <button
          type="button"
          onClick={() => backToHub('quickEyes')}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#111217]/15 bg-white px-3 py-2 text-xs font-semibold text-[#111217] transition-colors hover:border-[#111217]/40 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToHub}</span>
        </button>

        {/* Thông tin ván: nằm giữa thanh trên màn hình ≥ sm */}
        <div className="hidden flex-wrap items-center gap-2 text-xs font-medium text-[#111217]/75 sm:flex">
          {matchInfo}
        </div>

        {/* Shared Server Countdown Clock */}
        <div className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#111217]/15 bg-white px-3 py-1.5 font-mono text-sm font-bold tabular-nums text-[#111217]">
          <Timer className="h-4 w-4 text-[#EF223C]" />
          <span>
            {timeRemainingSec === null ? t.qeUnlimited : `${timeRemainingSec}s`}
          </span>
        </div>
      </div>

      {/* Thông tin ván: dòng riêng trên điện thoại */}
      <div className="mb-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center text-xs font-medium text-[#111217]/75 sm:hidden">
        {matchInfo}
      </div>

      {/* Dual Real-time Progress HUD */}
      <div className="mb-3 space-y-3 rounded-2xl border border-[#111217]/12 bg-white p-3 sm:mb-4 sm:p-4">
        {/* You */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="min-w-0 flex-1 truncate text-[#111217]">
              {me?.name || t.you} ({t.you})
            </span>
            <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[#EF223C]">
              {myProgress?.completedCount ?? 0}/{targetCount} · {t.qeMistakes}:{' '}
              {myProgress?.mistakes ?? 0}
              {quickEyes.config.penaltyMode === 'plus1s' &&
                ` · +${myProgress?.penaltySeconds ?? 0}s`}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DFE5EB]">
            <div
              className="h-full bg-[#EF223C] transition-all duration-150"
              style={{ width: `${myPct}%` }}
            />
          </div>
        </div>

        {/* Partner */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="min-w-0 flex-1 truncate text-[#111217]/80">
              {partner?.name || t.partner}
            </span>
            <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-[#111217]/80">
              {partnerProgress?.completedCount ?? 0}/{targetCount}
              {partnerFindSuffix}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DFE5EB]">
            <div
              className="h-full bg-[#111217] transition-all duration-150"
              style={{ width: `${partnerPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Partner Almost Done Alert */}
      {showPartnerAlmostDone && (
        <div className="mb-3 flex items-center justify-center gap-2 rounded-xl border border-[#EF223C]/40 bg-white px-4 py-2 text-xs font-bold text-[#EF223C] animate-pulse">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{t.qeOpponentAlmostDone}</span>
        </div>
      )}

      {/* Finish overlay: floats above the game without shifting the play area */}
      {quickEyes.phase === 'finished' && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#111217]/55 px-4 py-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t.finished}
        >
          <div className="my-auto w-full max-w-md rounded-2xl border border-white/70 bg-white p-5 text-center shadow-2xl sm:p-6">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#EF223C]/10 text-[#EF223C]">
              <Trophy className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-extrabold text-[#111217]">
              {quickEyes.winner === 'draw'
                ? t.qeDraw
                : quickEyes.endReason === 'timeout'
                ? quickEyes.winner === playerId
                  ? t.qeTimeoutWinYou
                  : t.qeTimeoutWinPartner
                : quickEyes.winner === playerId
                ? t.qeWinYou
                : t.qeWinPartner}
            </h3>
            <p className="mt-1 break-words font-mono text-xs text-[#111217]/70 tabular-nums">
              {me?.name}: {myProgress?.completedCount ?? 0}/{targetCount} ·{' '}
              {partner?.name}: {partnerProgress?.completedCount ?? 0}/{targetCount}
            </p>

            <div className="mt-5 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              {isHost && (
                <button
                  type="button"
                  onClick={() => rematchQuickEyes()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EF223C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#d41c34] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t.playAgain}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => backToHub('quickEyes')}
                className="rounded-xl bg-[#DFE5EB] px-4 py-3 text-sm font-semibold text-[#111217] transition-colors hover:bg-[#cfd8e1] cursor-pointer"
              >
                {t.backToHub}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Number Grid Arena */}
      <div className="flex flex-col items-center">
        <div
          className={`relative w-full max-w-[460px] rounded-2xl border border-[#111217]/15 bg-white p-2 shadow-sm sm:p-3 ${
            isShaking ? 'animate-board-shake' : ''
          }`}
        >
          {/* Countdown 3-2-1-GO Overlay */}
          {quickEyes.phase === 'countdown' && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-2xl bg-[#111217]/88 text-white backdrop-blur-xs">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#DFE5EB]/80">
                {t.qeCountdownReady}
              </span>
              <span className="mt-2 font-mono text-7xl font-extrabold text-[#EF223C] tabular-nums">
                {countdownNum}
              </span>
            </div>
          )}

          {showGoBanner && quickEyes.phase === 'playing' && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <span className="rounded-xl bg-[#EF223C] px-6 py-2 font-mono text-3xl font-extrabold text-white shadow-lg">
                {t.qeGo}
              </span>
            </div>
          )}

          {/* Penalty Lock Overlay */}
          {isLockedOut && quickEyes.phase === 'playing' && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl bg-[#EF223C]/18 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded-xl bg-[#111217] px-4 py-2 text-xs font-bold text-white shadow-md">
                <Lock className="h-4 w-4 text-[#EF223C]" />
                <span>{t.qeLockedLabel}</span>
              </div>
            </div>
          )}

          <div
            className="grid aspect-square w-full touch-manipulation gap-1.5 sm:gap-2"
            style={{
              gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`,
            }}
          >
            {quickEyes.cells.map((value, idx) => {
              if (value === null) {
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-dashed border-[#111217]/10 bg-[#DFE5EB]/30"
                  />
                );
              }

              const completed = completedSet.has(idx);
              const isFlashingWrong = wrongIndexFlash === idx;

              const fontClass =
                gridSize <= 4
                  ? 'text-2xl sm:text-3xl'
                  : gridSize === 5
                  ? 'text-xl sm:text-2xl'
                  : 'text-base sm:text-xl';

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!canTapGrid || completed}
                  onClick={() => {
                    if (canTapGrid && !completed) {
                      tapQuickEyes(idx);
                    }
                  }}
                  className={`flex items-center justify-center rounded-xl border font-mono font-bold tabular-nums transition-transform duration-100 select-none ${fontClass} ${
                    isFlashingWrong
                      ? 'border-[#EF223C] bg-[#EF223C] text-white'
                      : completed
                      ? 'border-[#111217]/8 bg-[#DFE5EB]/70 text-[#111217]/28 scale-95 cursor-default'
                      : 'border-[#111217]/15 bg-white text-[#111217] shadow-2xs hover:border-[#EF223C] hover:bg-[#DFE5EB]/30 active:scale-95 cursor-pointer'
                  }`}
                >
                  {cellContent(idx, value)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Immediate Target Indicator directly below grid */}
        <div className="order-first mb-3 flex items-center gap-3 rounded-xl border border-[#111217]/15 bg-white px-6 py-2.5 shadow-xs sm:order-none sm:mb-0 sm:mt-4 sm:py-3">
          <span className="text-sm font-semibold text-[#111217]/75">
            {t.qeFindLabel}
          </span>
          <span className="font-mono text-2xl font-extrabold tabular-nums text-[#EF223C]">
            {findLabel}
          </span>
          {hidden && reveal && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#111217]/60">
              <Eye className="h-3.5 w-3.5 text-[#EF223C]" />
              <span>{t.qeHiddenRevealBtn}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
