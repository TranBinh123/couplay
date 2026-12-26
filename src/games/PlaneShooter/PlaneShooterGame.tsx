import {
  ArrowLeft,
  CheckCircle2,
  Crosshair,
  Eraser,
  Plane,
  RotateCcw,
  RotateCw,
  Shuffle,
  Trophy,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  COL_LETTERS,
  PLANE_GRID_SIZE,
  getPlaneCells,
  isPlaneWithinBounds,
  rotatePlaneSafely,
  toCoord,
  validateFleetPlacement,
} from '../../../shared/planeShooterLogic';
import type {
  PlaneCoordInfo,
  PlanePlacement,
  PlaneShooterState,
  PlaneShotRecord,
  Room,
} from '../../../shared/types';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import { soundFx } from '../../utils/soundFx';

interface PlaneShooterGameProps {
  room: Room;
  planeShooter: PlaneShooterState;
}

type MarkerSymbol = '?' | '✈' | 'X' | '★';
const MARKER_OPTIONS: MarkerSymbol[] = ['?', '✈', 'X', '★'];

const PLANE_COLOR_STYLES = [
  { bg: 'bg-[#111217]', head: 'bg-[#EF223C]' },
  { bg: 'bg-[#1E3A5F]', head: 'bg-[#EF223C]' },
  { bg: 'bg-[#334155]', head: 'bg-[#EF223C]' },
] as const;

function buildCellMap(planes: PlanePlacement[]): Map<string, { planeIdx: number; info: PlaneCoordInfo }> {
  const map = new Map<string, { planeIdx: number; info: PlaneCoordInfo }>();
  planes.forEach((plane, idx) => {
    for (const cell of getPlaneCells(plane)) {
      map.set(`${cell.row}:${cell.col}`, { planeIdx: idx, info: cell });
    }
  });
  return map;
}

function buildShotMap(shots: PlaneShotRecord[]): Map<string, PlaneShotRecord> {
  const map = new Map<string, PlaneShotRecord>();
  for (const s of shots) {
    map.set(`${s.row}:${s.col}`, s);
  }
  return map;
}

export const PlaneShooterGame: React.FC<PlaneShooterGameProps> = ({
  room,
  planeShooter,
}) => {
  const { t } = useLanguage();
  const {
    playerId,
    myPlaneLayout,
    randomizePlaneLayout,
    setPlaneLayout,
    setPlaneReady,
    firePlaneShot,
    rematchPlaneShooter,
    backToHub,
    clockOffsetMs,
  } = useSocket();

  const [selectedPlaneIdx, setSelectedPlaneIdx] = useState<number>(0);
  const [hoverPlacementCell, setHoverPlacementCell] = useState<{ row: number; col: number } | null>(null);
  const [activeMarker, setActiveMarker] = useState<MarkerSymbol | null>(null);
  const [localMarkers, setLocalMarkers] = useState<Record<string, MarkerSymbol>>({});

  const lastSoundEventIdRef = useRef<string | null>(null);
  const prevWinnerRef = useRef<string | null>(planeShooter.winner);

  const me = room.players.find((p) => p.id === playerId);
  const partner = room.players.find((p) => p.id !== playerId);

  const myReady = me ? Boolean(planeShooter.readyByPlayerId[me.id]) : false;
  const partnerReady = partner ? Boolean(planeShooter.readyByPlayerId[partner.id]) : false;

  const isMyTurn =
    planeShooter.phase === 'playing' &&
    planeShooter.currentTurnPlayerId === playerId;

  // Per-turn countdown: server sends the deadline on its own clock; clockOffsetMs maps it to ours.
  const [clockTick, setClockTick] = useState<number>(() => Date.now());
  useEffect(() => {
    if (planeShooter.phase !== 'playing') return;
    const id = window.setInterval(() => setClockTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [planeShooter.phase]);
  const turnSecondsLeft =
    planeShooter.phase === 'playing' && planeShooter.turnDeadline !== null
      ? Math.max(0, Math.ceil((planeShooter.turnDeadline - (clockTick + clockOffsetMs)) / 1000))
      : null;

  // Clear local markers when a fresh placement phase begins
  useEffect(() => {
    if (planeShooter.phase === 'placement') {
      setLocalMarkers({});
      setActiveMarker(null);
      prevWinnerRef.current = null;
    }
  }, [planeShooter.phase]);

  // Play tactile Web Audio FX on each shot
  useEffect(() => {
    const evt = planeShooter.lastEvent;
    if (!evt || evt.id === lastSoundEventIdRef.current) return;
    lastSoundEventIdRef.current = evt.id;

    if (evt.result === 'miss') soundFx.playPlaneSplash();
    else if (evt.result === 'hit') soundFx.playPlaneHit();
    else if (evt.result === 'head') soundFx.playPlaneExplode();
  }, [planeShooter.lastEvent]);

  useEffect(() => {
    if (planeShooter.winner && prevWinnerRef.current === null) {
      soundFx.playWinFanfare();
    }
    prevWinnerRef.current = planeShooter.winner;
  }, [planeShooter.winner]);

  const myFleetMap = useMemo(() => buildCellMap(myPlaneLayout), [myPlaneLayout]);

  const revealedPartnerMap = useMemo(() => {
    if (
      planeShooter.phase !== 'finished' ||
      !partner ||
      !planeShooter.revealedLayoutsByPlayerId
    ) {
      return null;
    }
    const fleet = planeShooter.revealedLayoutsByPlayerId[partner.id];
    return fleet ? buildCellMap(fleet) : null;
  }, [planeShooter.phase, planeShooter.revealedLayoutsByPlayerId, partner]);

  const myIncomingShotsMap = useMemo(
    () => buildShotMap(me ? planeShooter.shotsOnPlayer[me.id] ?? [] : []),
    [me, planeShooter.shotsOnPlayer]
  );

  const enemyShotsMap = useMemo(
    () => buildShotMap(partner ? planeShooter.shotsOnPlayer[partner.id] ?? [] : []),
    [partner, planeShooter.shotsOnPlayer]
  );

  // Hover ghost preview during placement
  const placementPreview = useMemo(() => {
    if (
      planeShooter.phase !== 'placement' ||
      myReady ||
      !hoverPlacementCell ||
      !myPlaneLayout[selectedPlaneIdx]
    ) {
      return null;
    }

    const base = myPlaneLayout[selectedPlaneIdx];
    const candidate: PlanePlacement = {
      ...base,
      centerRow: hoverPlacementCell.row,
      centerCol: hoverPlacementCell.col,
    };
    const nextPlanes = myPlaneLayout.map((p, i) =>
      i === selectedPlaneIdx ? candidate : p
    );
    const valid =
      isPlaneWithinBounds(candidate) && validateFleetPlacement(nextPlanes).valid;
    const cells = getPlaneCells(candidate);
    const keys = new Set(cells.map((c) => `${c.row}:${c.col}`));
    return { valid, keys, candidate, nextPlanes };
  }, [
    planeShooter.phase,
    myReady,
    hoverPlacementCell,
    myPlaneLayout,
    selectedPlaneIdx,
  ]);

  const handlePlacementCellClick = (row: number, col: number) => {
    if (planeShooter.phase !== 'placement' || myReady) return;

    // If user clicked a cell belonging to a different plane, select that plane first
    const existing = myFleetMap.get(`${row}:${col}`);
    if (existing && existing.planeIdx !== selectedPlaneIdx) {
      setSelectedPlaneIdx(existing.planeIdx);
      return;
    }

    const base = myPlaneLayout[selectedPlaneIdx];
    if (!base) return;
    const candidate: PlanePlacement = {
      ...base,
      centerRow: row,
      centerCol: col,
    };
    const nextPlanes = myPlaneLayout.map((p, i) =>
      i === selectedPlaneIdx ? candidate : p
    );
    if (validateFleetPlacement(nextPlanes).valid) {
      setPlaneLayout(nextPlanes);
    }
  };

  const handleRotateSelected = () => {
    if (planeShooter.phase !== 'placement' || myReady) return;
    const rotated = rotatePlaneSafely(myPlaneLayout, selectedPlaneIdx);
    if (rotated) {
      setPlaneLayout(rotated);
    }
  };

  const handleEnemyCellClick = (row: number, col: number) => {
    if (planeShooter.phase !== 'playing') return;
    const key = `${row}:${col}`;
    const alreadyShot = enemyShotsMap.has(key);
    if (alreadyShot) return;

    if (activeMarker) {
      setLocalMarkers((prev) => {
        const copy = { ...prev };
        if (copy[key] === activeMarker) {
          delete copy[key];
        } else {
          copy[key] = activeMarker;
        }
        return copy;
      });
      return;
    }

    if (!isMyTurn) return;
    firePlaneShot(toCoord(row, col));
  };

  const myRemaining = me ? planeShooter.remainingPlanesByPlayerId[me.id] ?? 3 : 3;
  const partnerRemaining = partner
    ? planeShooter.remainingPlanesByPlayerId[partner.id] ?? 3
    : 3;

  const reversedHistory = useMemo(
    () => [...planeShooter.history].reverse(),
    [planeShooter.history]
  );

  const renderGridHeader = () => (
    <div className="grid grid-cols-[20px_repeat(10,minmax(0,1fr))] gap-[2px] mb-[2px]">
      <div />
      {COL_LETTERS.map((letter) => (
        <div
          key={letter}
          className="text-center font-mono text-[10px] sm:text-xs font-bold text-[#111217]/65"
        >
          {letter}
        </div>
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6">
      {/* Top Action Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => backToHub('planeShooter')}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/92 px-3.5 py-2 text-xs font-bold text-[#111217] shadow-xs backdrop-blur-md transition-colors hover:bg-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToHub}</span>
        </button>

        <div className="rounded-full border border-white/80 bg-white/92 px-4 py-1.5 text-xs font-extrabold text-[#111217] shadow-xs backdrop-blur-md">
          {t.planeTitle}
        </div>

        <div className="rounded-full bg-[#111217] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs">
          {planeShooter.phase === 'placement'
            ? t.planePhasePlacement
            : planeShooter.phase === 'playing'
            ? t.planePhaseBattle
            : t.planePhaseFinished}
        </div>
      </div>

      {/* Rules Summary Strip */}
      <div className="mb-4 rounded-2xl border border-white/85 bg-white/90 px-4 py-2.5 text-xs text-[#111217]/80 shadow-xs backdrop-blur-md">
        {t.planeRulesTip}
      </div>

      {/* ===================================================== */}
      {/* PHASE 1: FLEET PLACEMENT                              */}
      {/* ===================================================== */}
      {planeShooter.phase === 'placement' && (
        <div className="animate-rise grid gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-white/85 bg-white/94 p-4 sm:p-6 shadow-md backdrop-blur-md lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#111217]">
                {t.planeYourFleetGrid}
              </h2>
              <span className="font-mono text-xs font-bold text-[#111217]/65">
                10×10 · 3×10
              </span>
            </div>

            {renderGridHeader()}

            <div
              className="space-y-[2px]"
              onMouseLeave={() => setHoverPlacementCell(null)}
            >
              {Array.from({ length: PLANE_GRID_SIZE }).map((_, row) => (
                <div
                  key={row}
                  className="grid grid-cols-[20px_repeat(10,minmax(0,1fr))] gap-[2px]"
                >
                  <div className="flex items-center justify-center font-mono text-[10px] sm:text-xs font-bold text-[#111217]/65">
                    {row + 1}
                  </div>

                  {Array.from({ length: PLANE_GRID_SIZE }).map((__, col) => {
                    const key = `${row}:${col}`;
                    const mine = myFleetMap.get(key);
                    const inGhost = placementPreview?.keys.has(key);
                    const isSelectedPlane = mine?.planeIdx === selectedPlaneIdx;
                    const planeStyle = mine
                      ? PLANE_COLOR_STYLES[mine.planeIdx % PLANE_COLOR_STYLES.length]
                      : null;

                    let cellClass = 'bg-[#F3F8FE] border-[#111217]/12';
                    if (inGhost) {
                      cellClass = placementPreview?.valid
                        ? 'bg-emerald-500/35 border-emerald-600'
                        : 'bg-[#EF223C]/35 border-[#EF223C]';
                    } else if (mine && planeStyle) {
                      cellClass =
                        mine.info.part === 'head'
                          ? `${planeStyle.head} text-white border-[#EF223C]`
                          : `${planeStyle.bg} text-white border-[#111217] ${
                              isSelectedPlane ? 'ring-1 ring-[#EF223C]/70' : 'opacity-90'
                            }`;
                    }

                    return (
                      <button
                        key={col}
                        type="button"
                        disabled={myReady}
                        onMouseEnter={() => setHoverPlacementCell({ row, col })}
                        onClick={() => handlePlacementCellClick(row, col)}
                        className={`aspect-square flex items-center justify-center rounded-md border text-xs font-bold transition-colors select-none ${cellClass} ${
                          myReady ? 'cursor-default' : 'cursor-pointer'
                        }`}
                        aria-label={toCoord(row, col)}
                      >
                        {mine?.info.part === 'head' ? (
                          <span className="text-[11px] sm:text-xs">★</span>
                        ) : mine ? (
                          <span className="text-[10px] opacity-75">
                            {mine.planeIdx + 1}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Placement Controls */}
          <div className="flex flex-col justify-between gap-4 rounded-3xl border border-white/85 bg-white/94 p-5 sm:p-6 shadow-md backdrop-blur-md lg:col-span-5">
            <div>
              <h3 className="text-base font-extrabold text-[#111217]">
                {t.planeSelectPlane}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#111217]/70">
                {t.planePlacementHint}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {[0, 1, 2].map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={myReady}
                    onClick={() => setSelectedPlaneIdx(idx)}
                    className={`flex items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-extrabold transition-all ${
                      selectedPlaneIdx === idx
                        ? 'bg-[#EF223C] text-white shadow-sm'
                        : 'border border-[#111217]/15 bg-[#F3F8FE] text-[#111217] hover:border-[#111217]/40'
                    } ${myReady ? 'opacity-50 cursor-default' : 'cursor-pointer'}`}
                  >
                    <Plane className="h-3.5 w-3.5" />
                    <span>#{idx + 1}</span>
                  </button>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={myReady}
                  onClick={handleRotateSelected}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#111217]/15 bg-white px-4 py-2.5 text-xs font-bold text-[#111217] shadow-2xs transition-colors hover:border-[#111217] disabled:opacity-45 cursor-pointer"
                >
                  <RotateCw className="h-4 w-4 text-[#0B66FF]" />
                  <span>{t.planeRotateBtn}</span>
                </button>

                <button
                  type="button"
                  disabled={myReady}
                  onClick={randomizePlaneLayout}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[#111217]/15 bg-white px-4 py-2.5 text-xs font-bold text-[#111217] shadow-2xs transition-colors hover:border-[#111217] disabled:opacity-45 cursor-pointer"
                >
                  <Shuffle className="h-4 w-4 text-[#EF223C]" />
                  <span>{t.planeRandomBtn}</span>
                </button>
              </div>

              {/* Legend */}
              <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[#111217]/10 pt-4 text-xs text-[#111217]/75">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[#EF223C] text-[10px] font-bold text-white">
                    ★
                  </span>
                  <span>Head (1)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-5 w-5 rounded bg-[#111217]" />
                  <span>Wing / Body / Tail (9)</span>
                </span>
              </div>
            </div>

            <div className="space-y-3 border-t border-[#111217]/10 pt-4">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[#111217]/70">{partner?.name || t.partner}:</span>
                <span
                  className={
                    partnerReady ? 'text-emerald-600 font-bold' : 'text-[#111217]/55'
                  }
                >
                  {partnerReady ? t.planeReadyStatusPartner : t.waiting}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setPlaneReady(!myReady)}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-extrabold text-white shadow-md transition-all cursor-pointer ${
                  myReady
                    ? 'bg-[#111217] hover:bg-[#272a34]'
                    : 'bg-gradient-to-b from-[#FF354F] to-[#EF223C] hover:scale-[1.01]'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{myReady ? t.planeCancelReadyBtn : t.planeReadyBtn}</span>
              </button>

              {myReady && (
                <p className="text-center text-xs font-semibold text-emerald-700">
                  {t.planeReadyStatusYou}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================== */}
      {/* PHASE 2 & 3: BATTLE & FINISHED                        */}
      {/* ===================================================== */}
      {planeShooter.phase !== 'placement' && (
        <>
          {/* Live Match HUD */}
          <div className="mb-4 rounded-3xl border border-white/85 bg-white/94 p-4 shadow-md backdrop-blur-md">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-center">
              {/* Your Remaining Planes */}
              <div className="flex items-center justify-between rounded-2xl bg-[#FFF5F6] border border-[#EF223C]/30 px-4 py-2.5 sm:justify-start sm:gap-3">
                <div>
                  <div className="text-xs font-extrabold text-[#111217]">
                    {me?.name || t.you} ({t.you})
                  </div>
                  <div className="text-xs text-[#111217]/70 tabular-nums">
                    {t.planeRemainingLabel}:{' '}
                    <strong className="font-mono text-[#EF223C]">
                      {myRemaining}/3
                    </strong>{' '}
                    {t.planeUnitLabel}
                  </div>
                </div>
                <div className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <Plane
                      key={i}
                      className={`h-4 w-4 ${
                        i < myRemaining ? 'text-[#EF223C]' : 'text-[#111217]/20'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Turn Banner */}
              <div className="text-center">
                {planeShooter.phase === 'playing' ? (
                  <div
                    key={planeShooter.currentTurnPlayerId}
                    className={`animate-tick inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-extrabold ${
                      isMyTurn
                        ? 'bg-[#EF223C] text-white shadow-sm'
                        : 'bg-[#DFE5EB] text-[#111217]'
                    }`}
                  >
                    <Crosshair className="h-4 w-4" />
                    <span>{isMyTurn ? t.planeTurnYou : t.planeTurnPartner}</span>
                    {turnSecondsLeft !== null && (
                      <span className="tabular-nums opacity-80">{turnSecondsLeft}s</span>
                    )}
                  </div>
                ) : (
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#EF223C]">
                    {t.finished}
                  </div>
                )}
              </div>

              {/* Partner Remaining Planes */}
              <div className="flex items-center justify-between rounded-2xl bg-[#F3F8FE] border border-[#111217]/12 px-4 py-2.5 sm:justify-end sm:gap-3">
                <div className="flex gap-1 order-2 sm:order-1">
                  {[0, 1, 2].map((i) => (
                    <Plane
                      key={i}
                      className={`h-4 w-4 ${
                        i < partnerRemaining ? 'text-[#111217]' : 'text-[#111217]/20'
                      }`}
                    />
                  ))}
                </div>
                <div className="order-1 sm:order-2 sm:text-right">
                  <div className="text-xs font-extrabold text-[#111217]">
                    {partner?.name || t.partner}
                  </div>
                  <div className="text-xs text-[#111217]/70 tabular-nums">
                    {t.planeRemainingLabel}:{' '}
                    <strong className="font-mono text-[#111217]">
                      {partnerRemaining}/3
                    </strong>{' '}
                    {t.planeUnitLabel}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Last Shot Result / Head Explosion Announcement */}
          {planeShooter.lastEvent && planeShooter.phase === 'playing' && (
            <div
              key={planeShooter.lastEvent.id}
              className={`animate-piece-pop mb-4 flex items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-extrabold shadow-xs ${
                planeShooter.lastEvent.result === 'head'
                  ? 'border-[#EF223C] bg-[#EF223C] text-white'
                  : 'border-white/85 bg-white/92 text-[#111217]'
              }`}
            >
              <span className="font-mono">{planeShooter.lastEvent.coord}</span>
              <span>·</span>
              <span>
                {planeShooter.lastEvent.result === 'head'
                  ? t.planeShotDownBanner
                  : planeShooter.lastEvent.result === 'hit'
                  ? t.planeResultHit
                  : t.planeResultMiss}
              </span>
            </div>
          )}

          {/* Victory / End Screen Banner */}
          {planeShooter.phase === 'finished' && (
            <div className="animate-dialog mb-5 rounded-3xl border border-white/85 bg-white/95 p-5 text-center shadow-md backdrop-blur-md">
              <div className="animate-trophy mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EF223C]/10 text-[#EF223C]">
                <Trophy className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-extrabold text-[#111217]">
                {planeShooter.winner === playerId ? t.planeWinYou : t.planeWinPartner}
              </h3>
              <p className="mt-1 text-xs text-[#111217]/65">{t.planeRevealedNote}</p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                {me?.role === 'host' ? (
                  <button
                    type="button"
                    onClick={rematchPlaneShooter}
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-[#FF354F] to-[#EF223C] px-6 py-2.5 text-sm font-extrabold text-white shadow-md transition-transform hover:scale-[1.02] cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{t.playAgain}</span>
                  </button>
                ) : (
                  <p className="text-xs font-semibold text-[#111217]/65">{t.waitingForHost}</p>
                )}
                <button
                  type="button"
                  onClick={() => backToHub('planeShooter')}
                  className="rounded-full bg-[#DFE5EB] px-5 py-2.5 text-sm font-bold text-[#111217] transition-colors hover:bg-[#cfd8e1] cursor-pointer"
                >
                  {t.backToHub}
                </button>
              </div>
            </div>
          )}

          {/* Dual 10x10 Grids */}
          <div className="animate-rise grid gap-5 lg:grid-cols-2">
            {/* LEFT: Enemy Target Grid (Attack + Private Markers) */}
            <div className="rounded-3xl border border-white/85 bg-white/94 p-4 sm:p-5 shadow-md backdrop-blur-md">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[#111217]">
                  {t.planeEnemyGrid}
                </h2>

                {/* Fire vs Marker Toolbar */}
                {planeShooter.phase === 'playing' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveMarker(null)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                        activeMarker === null
                          ? 'bg-[#EF223C] text-white'
                          : 'bg-[#F3F8FE] text-[#111217] border border-[#111217]/15'
                      }`}
                    >
                      <Crosshair className="h-3 w-3" />
                      <span>{t.planeFireMode}</span>
                    </button>

                    {MARKER_OPTIONS.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() =>
                          setActiveMarker((prev) => (prev === sym ? null : sym))
                        }
                        className={`h-7 w-7 rounded-full font-mono text-xs font-bold transition-colors cursor-pointer ${
                          activeMarker === sym
                            ? 'bg-[#111217] text-white'
                            : 'bg-[#F3F8FE] text-[#111217] border border-[#111217]/15 hover:border-[#111217]'
                        }`}
                        title={t.planeMarkerMode}
                      >
                        {sym}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setLocalMarkers({})}
                      title={t.planeClearMarkers}
                      className="inline-flex h-7 items-center gap-1 rounded-full border border-[#111217]/15 bg-white px-2.5 text-[11px] font-bold text-[#111217]/75 hover:border-[#EF223C] hover:text-[#EF223C] cursor-pointer"
                    >
                      <Eraser className="h-3 w-3" />
                      <span>{t.planeClearMarkers}</span>
                    </button>
                  </div>
                )}
              </div>

              {renderGridHeader()}

              <div className="space-y-[2px]">
                {Array.from({ length: PLANE_GRID_SIZE }).map((_, row) => (
                  <div
                    key={row}
                    className="grid grid-cols-[20px_repeat(10,minmax(0,1fr))] gap-[2px]"
                  >
                    <div className="flex items-center justify-center font-mono text-[10px] sm:text-xs font-bold text-[#111217]/65">
                      {row + 1}
                    </div>

                    {Array.from({ length: PLANE_GRID_SIZE }).map((__, col) => {
                      const key = `${row}:${col}`;
                      const shot = enemyShotsMap.get(key);
                      const revealed = revealedPartnerMap?.get(key);
                      const marker = !shot ? localMarkers[key] : undefined;

                      const canInteract =
                        planeShooter.phase === 'playing' &&
                        !shot &&
                        (activeMarker !== null || isMyTurn);

                      let bgClass = 'bg-[#F3F8FE] border-[#111217]/12';
                      if (shot) {
                        if (shot.result === 'head') {
                          bgClass = 'bg-[#EF223C] border-[#EF223C] text-white';
                        } else if (shot.result === 'hit') {
                          bgClass = 'bg-amber-100 border-amber-400 text-[#111217]';
                        } else {
                          bgClass = 'bg-[#DFE5EB]/70 border-[#111217]/15 text-[#111217]';
                        }
                      } else if (revealed) {
                        const style =
                          PLANE_COLOR_STYLES[
                            revealed.planeIdx % PLANE_COLOR_STYLES.length
                          ];
                        bgClass =
                          revealed.info.part === 'head'
                            ? 'bg-[#EF223C]/85 border-[#EF223C] text-white'
                            : `${style.bg}/80 border-[#111217] text-white`;
                      }

                      return (
                        <button
                          key={col}
                          type="button"
                          disabled={!canInteract}
                          onClick={() => handleEnemyCellClick(row, col)}
                          className={`aspect-square flex items-center justify-center rounded-md border text-xs sm:text-sm font-bold transition-colors select-none ${bgClass} ${
                            canInteract
                              ? activeMarker
                                ? 'hover:bg-[#DFE5EB] cursor-pointer'
                                : 'hover:border-[#EF223C] hover:bg-[#FFF2F4] cursor-crosshair'
                              : 'cursor-default'
                          }`}
                          aria-label={toCoord(row, col)}
                        >
                          {shot ? (
                            <span className="animate-piece-pop leading-none">
                              {shot.result === 'head'
                                ? '💥'
                                : shot.result === 'hit'
                                ? '🔥'
                                : '💧'}
                            </span>
                          ) : marker ? (
                            <span className="font-mono text-xs font-extrabold text-[#0B66FF]">
                              {marker}
                            </span>
                          ) : revealed?.info.part === 'head' ? (
                            <span className="text-[11px]">★</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              {planeShooter.phase === 'playing' && (
                <p className="mt-2.5 text-[11px] text-[#111217]/60">
                  {t.planeMarkerMode}
                </p>
              )}
            </div>

            {/* RIGHT: Your Fleet Grid (Defense) */}
            <div className="rounded-3xl border border-white/85 bg-white/94 p-4 sm:p-5 shadow-md backdrop-blur-md">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#111217]">
                  {t.planeYourFleetGrid}
                </h2>
                <span className="font-mono text-xs font-bold text-[#111217]/60">
                  {me?.name}
                </span>
              </div>

              {renderGridHeader()}

              <div className="space-y-[2px]">
                {Array.from({ length: PLANE_GRID_SIZE }).map((_, row) => (
                  <div
                    key={row}
                    className="grid grid-cols-[20px_repeat(10,minmax(0,1fr))] gap-[2px]"
                  >
                    <div className="flex items-center justify-center font-mono text-[10px] sm:text-xs font-bold text-[#111217]/65">
                      {row + 1}
                    </div>

                    {Array.from({ length: PLANE_GRID_SIZE }).map((__, col) => {
                      const key = `${row}:${col}`;
                      const mine = myFleetMap.get(key);
                      const shot = myIncomingShotsMap.get(key);
                      const style = mine
                        ? PLANE_COLOR_STYLES[mine.planeIdx % PLANE_COLOR_STYLES.length]
                        : null;

                      let bgClass = 'bg-[#F3F8FE] border-[#111217]/12';
                      if (shot?.result === 'head') {
                        bgClass = 'bg-[#EF223C] border-[#EF223C] text-white';
                      } else if (shot?.result === 'hit') {
                        bgClass = 'bg-amber-200 border-amber-500 text-[#111217]';
                      } else if (shot?.result === 'miss') {
                        bgClass = 'bg-[#DFE5EB]/70 border-[#111217]/15';
                      } else if (mine && style) {
                        bgClass =
                          mine.info.part === 'head'
                            ? `${style.head} border-[#EF223C] text-white`
                            : `${style.bg} border-[#111217] text-white opacity-90`;
                      }

                      return (
                        <div
                          key={col}
                          className={`aspect-square flex items-center justify-center rounded-md border text-xs sm:text-sm font-bold select-none ${bgClass}`}
                        >
                          {shot ? (
                            <span className="leading-none">
                              {shot.result === 'head'
                                ? '💥'
                                : shot.result === 'hit'
                                ? '🔥'
                                : '💧'}
                            </span>
                          ) : mine?.info.part === 'head' ? (
                            <span className="text-[11px]">★</span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Real-time Shot History Log */}
          <div className="mt-5 rounded-3xl border border-white/85 bg-white/94 p-4 sm:p-5 shadow-md backdrop-blur-md">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#111217]/70">
              {t.planeLogTitle} ({reversedHistory.length})
            </h3>
            {reversedHistory.length === 0 ? (
              <p className="mt-2 text-xs text-[#111217]/55">{t.planeNoLogs}</p>
            ) : (
              <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {reversedHistory.map((item) => {
                  const shooterName =
                    room.players.find((p) => p.id === item.shooterId)?.name || '?';
                  const isMine = item.shooterId === playerId;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#F3F8FE] px-3 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] font-bold text-[#111217]/45 tabular-nums">
                          #{item.turnNumber}
                        </span>
                        <span
                          className={`truncate font-bold ${
                            isMine ? 'text-[#EF223C]' : 'text-[#111217]'
                          }`}
                        >
                          {shooterName}
                        </span>
                        <span className="font-mono font-extrabold text-[#111217]">
                          → {item.coord}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 font-bold ${
                          item.result === 'head'
                            ? 'text-[#EF223C]'
                            : item.result === 'hit'
                            ? 'text-amber-700'
                            : 'text-[#111217]/65'
                        }`}
                      >
                        {item.result === 'head'
                          ? t.planeResultHead
                          : item.result === 'hit'
                          ? t.planeResultHit
                          : t.planeResultMiss}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
