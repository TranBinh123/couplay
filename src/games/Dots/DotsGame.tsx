import { Eraser, Pencil, RotateCcw, Tag, Trophy } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DOTS_HIDDEN_OWNER } from '../../../shared/constants';
import {
  boxCount,
  boxesOfEdge,
  edgeCount,
  edgeGeometry,
  edgesOfBox,
} from '../../../shared/dotsLogic';
import type { DotsPick, DotsState, Room } from '../../../shared/types';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';
import { soundFx } from '../../utils/soundFx';

type Mode = 'draw' | 'mark';
type MarkKind = 'neutral' | 'danger' | 'safe';

const UNIT = 52;
const PAD = 26;
const HIT_WIDTH = 26;
const PINK = '#F472B6';
const BLUE = '#38BDF8';
const HIDDEN_FILL = '#CBD5E1';
const MARK_COLORS: Record<MarkKind, string> = {
  neutral: '#111217',
  danger: '#EF223C',
  safe: '#16A34A',
};

interface DotsGameProps {
  room: Room;
  dots: DotsState;
}

export const DotsGame: React.FC<DotsGameProps> = ({ room, dots }) => {
  const { t } = useLanguage();
  const {
    playerId,
    lastDotsCapture,
    pickDotsTile,
    drawDotsEdge,
    rematchDots,
    backToHub,
  } = useSocket();

  const [mode, setMode] = useState<Mode>('draw');
  const [markKind, setMarkKind] = useState<MarkKind>('neutral');
  // Private to this player. Keys: 'e<edgeIndex>' or 'b<boxIndex>'.
  const [markers, setMarkers] = useState<Record<string, MarkKind>>({});
  const [hoverEdge, setHoverEdge] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ text: string; seq: number } | null>(null);
  const [captureToast, setCaptureToast] = useState<{ text: string; seq: number } | null>(null);
  const [comboBadge, setComboBadge] = useState<{ n: number; seq: number } | null>(null);
  const lastSeenMoveRef = useRef<number>(dots.lastMove?.timestamp ?? 0);

  const size = dots.size;
  const me = room.players.find((p) => p.id === playerId);
  const partner = room.players.find((p) => p.id !== playerId);
  const myTurn = dots.phase === 'playing' && dots.currentTurnPlayerId === playerId;
  const scoresHidden = room.config.dots.hideScores && dots.phase !== 'finished';
  const iPicked = dots.picksByPlayerId[playerId] !== undefined;

  const colorOf = (owner: string | null): string => {
    if (owner === null) return 'transparent';
    if (owner === DOTS_HIDDEN_OWNER) return HIDDEN_FILL;
    const p = room.players.find((x) => x.id === owner);
    return p?.role === 'guest' ? BLUE : PINK;
  };
  const symbolOf = (owner: string | null): string => {
    const p = room.players.find((x) => x.id === owner);
    return p?.role === 'guest' ? '🥑' : '🍊';
  };

  const myCount = dots.boxOwners.filter((o) => o === playerId).length;
  const partnerCount = partner ? dots.boxOwners.filter((o) => o === partner.id).length : 0;
  const myScoreLabel = scoresHidden ? '?' : myCount;
  const partnerScoreLabel = scoresHidden ? '?' : partnerCount;

  // Hover preview: boxes the hovered edge would close.
  const previewBoxes = useMemo(() => {
    if (hoverEdge === null || !myTurn || mode !== 'draw') return new Set<number>();
    if (dots.edgeOwners[hoverEdge] !== null) return new Set<number>();
    return new Set(
      boxesOfEdge(size, hoverEdge).filter(
        (box) =>
          dots.boxOwners[box] === null &&
          edgesOfBox(size, box).every((e) => e === hoverEdge || dots.edgeOwners[e] !== null)
      )
    );
  }, [hoverEdge, myTurn, mode, dots.edgeOwners, dots.boxOwners, size]);

  // Markers are private scratch notes: clear them whenever a new match starts choosing.
  useEffect(() => {
    if (dots.phase === 'choose') setMarkers({});
  }, [dots.phase]);

  // Short-lived feedback messages.
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 1600);
    return () => window.clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    if (!captureToast) return;
    const id = window.setTimeout(() => setCaptureToast(null), 2200);
    return () => window.clearTimeout(id);
  }, [captureToast]);

  useEffect(() => {
    if (!comboBadge) return;
    const id = window.setTimeout(() => setComboBadge(null), 1400);
    return () => window.clearTimeout(id);
  }, [comboBadge]);

  // Private capture feedback for the player who claimed boxes.
  const captureSeq = lastDotsCapture?.seq ?? 0;
  useEffect(() => {
    if (!lastDotsCapture) return;
    setCaptureToast({ text: t.dotsCaptureYou(lastDotsCapture.count), seq: lastDotsCapture.seq });
    if (lastDotsCapture.combo >= 2) {
      setComboBadge({ n: lastDotsCapture.combo, seq: lastDotsCapture.seq });
      soundFx.playDotsCombo();
    } else {
      soundFx.playDotsCapture();
    }
    // Only react to new notices, not to re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captureSeq]);

  // Sound for every edge drawn (either player). Skips the move already on screen at mount.
  const moveTs = dots.lastMove?.timestamp ?? 0;
  useEffect(() => {
    if (!dots.lastMove || moveTs === lastSeenMoveRef.current) return;
    lastSeenMoveRef.current = moveTs;
    soundFx.playDotsDraw();
    const mover = dots.lastMove.playerId;
    if (dots.lastMove.captured > 0 && mover !== null && mover !== playerId) {
      soundFx.playDotsCapture();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveTs]);

  const toggleMarker = (key: string) => {
    setMarkers((prev) => {
      const next = { ...prev };
      if (prev[key] === markKind) delete next[key];
      else next[key] = markKind;
      return next;
    });
  };

  const onEdgeClick = (idx: number) => {
    if (dots.phase !== 'playing') return;
    if (mode === 'mark') {
      if (dots.edgeOwners[idx] !== null) {
        setNotice({ text: t.dotsCannotMarkDrawn, seq: Date.now() });
        return;
      }
      toggleMarker(`e${idx}`);
      return;
    }
    if (dots.edgeOwners[idx] !== null) return;
    if (!myTurn) {
      setNotice({ text: t.dotsNotYourTurn, seq: Date.now() });
      return;
    }
    drawDotsEdge(idx);
  };

  const onBoxClick = (box: number) => {
    if (dots.phase !== 'playing' || mode !== 'mark') return;
    if (dots.boxOwners[box] !== null) return;
    toggleMarker(`b${box}`);
  };

  // ---------- geometry ----------
  const width = PAD * 2 + size * UNIT;
  const dotX = (col: number) => PAD + col * UNIT;
  const dotY = (row: number) => PAD + row * UNIT;

  const edges = Array.from({ length: edgeCount(size) }, (_, idx) => {
    const g = edgeGeometry(size, idx);
    const x1 = dotX(g.col);
    const y1 = dotY(g.row);
    const x2 = g.orientation === 'h' ? dotX(g.col + 1) : x1;
    const y2 = g.orientation === 'h' ? y1 : dotY(g.row + 1);
    return { idx, x1, y1, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  });

  const boxes = Array.from({ length: boxCount(size) }, (_, b) => {
    const row = Math.floor(b / size);
    const col = b % size;
    return { b, x: dotX(col), y: dotY(row), cx: dotX(col) + UNIT / 2, cy: dotY(row) + UNIT / 2 };
  });

  const renderMarker = (kind: MarkKind, x: number, y: number, key: string) => {
    if (kind === 'neutral') {
      return (
        <g key={key} pointerEvents="none" fill={MARK_COLORS.neutral} opacity={0.75}>
          <circle cx={x - 6} cy={y} r={2.2} />
          <circle cx={x} cy={y} r={2.2} />
          <circle cx={x + 6} cy={y} r={2.2} />
        </g>
      );
    }
    return (
      <circle
        key={key}
        pointerEvents="none"
        cx={x}
        cy={y}
        r={6}
        fill={MARK_COLORS[kind]}
        stroke="#FFFFFF"
        strokeWidth={1.5}
      />
    );
  };

  const myColor = colorOf(playerId);
  const canHoverPreview = myTurn && mode === 'draw';

  // ---------- phase panel (choose / reveal) ----------
  const ownerOfSlot = (slot: DotsPick): string | null => {
    const entry = Object.entries(dots.picksByPlayerId).find(([, s]) => s === slot);
    return entry ? entry[0] : null;
  };
  const nameOf = (id: string | null) => room.players.find((p) => p.id === id)?.name ?? '';
  const firstName = nameOf(dots.firstPlayerId);

  const renderTile = (slot: DotsPick) => {
    const holder = ownerOfSlot(slot);
    const revealed = dots.phase !== 'choose';
    const value = revealed ? dots.tileValues[slot] : null;
    const canPick = dots.phase === 'choose' && !iPicked && holder === null;
    const holderLabel =
      holder === null
        ? ''
        : holder === playerId
        ? t.dotsYouPicked
        : t.dotsPickedBy(nameOf(holder));
    return (
      <button
        key={slot}
        type="button"
        disabled={!canPick}
        onClick={() => pickDotsTile(slot)}
        className={`flex h-28 w-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 transition-transform sm:h-32 sm:w-28 ${
          holder !== null ? 'border-[#111217]/25 bg-[#F3F8FE]' : 'border-[#111217]/15 bg-white'
        } ${canPick ? 'cursor-pointer hover:scale-[1.04] hover:border-[#EF223C]' : 'cursor-default'}`}
      >
        {value !== null ? (
          <span key={`v-${dots.phase}`} className="animate-dots-pop font-mono text-4xl font-extrabold text-[#111217] tabular-nums">
            {value}
          </span>
        ) : (
          <span className="font-mono text-4xl font-extrabold text-[#111217]/40">?</span>
        )}
        <span className="min-h-[1rem] px-1 text-center text-[11px] font-semibold text-[#111217]/70">
          {holderLabel}
        </span>
      </button>
    );
  };

  const phasePanel =
    dots.phase === 'choose' || dots.phase === 'reveal' ? (
      <div className="animate-rise mb-4 rounded-2xl border border-[#111217]/12 bg-white p-4 text-center shadow-xs">
        <h3 className="text-sm font-extrabold text-[#111217]">{t.dotsChooseTitle}</h3>
        {dots.phase === 'choose' && (
          <p className="mt-1 text-xs text-[#111217]/70">
            {iPicked ? t.dotsWaitingPartnerPick : t.dotsChooseHint}
          </p>
        )}
        <div className="mt-3 flex justify-center gap-4">
          {renderTile(0)}
          {renderTile(1)}
        </div>
        {dots.phase === 'reveal' && (
          <p className="mt-3 text-sm font-extrabold text-[#EF223C]">
            {dots.firstPlayerId === null ? t.dotsTieRepick : t.dotsFirstPlayer(firstName)}
          </p>
        )}
      </div>
    ) : null;

  // ---------- final overlay ----------
  const finishedText =
    dots.winner === 'draw' ? t.dotsDraw : dots.winner === playerId ? t.dotsWinYou : t.dotsWinPartner;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col items-center px-4 pb-8 pt-2">
      {dots.phase === 'finished' && (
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
            <h3 className="text-lg font-extrabold text-[#111217]">{finishedText}</h3>
            <p className="mt-1 font-mono text-xs text-[#111217]/70 tabular-nums">
              {t.dotsScoreLine(myCount, partnerCount)}
            </p>
            <div className="mt-5 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              {me?.role === 'host' && (
                <button
                  type="button"
                  onClick={() => rematchDots()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#EF223C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#d41c34] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t.playAgain}</span>
                </button>
              )}
              {me?.role !== 'host' && (
                <p className="self-center text-xs font-semibold text-[#111217]/65">{t.waitingForHost}</p>
              )}
              <button
                type="button"
                onClick={() => backToHub('dots')}
                className="rounded-xl bg-[#DFE5EB] px-4 py-3 text-sm font-semibold text-[#111217] transition-colors hover:bg-[#cfd8e1] cursor-pointer"
              >
                {t.backToHub}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header: scores and turn */}
      <div className="mb-3 flex w-full flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-[#111217] shadow-xs">
          <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: myColor }} />
          <span className="tabular-nums">{t.dotsScoreLine(myScoreLabel, partnerScoreLabel)}</span>
        </div>
        <span className="rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-[#111217]/75">{t.dotsGridLabel(size)}</span>
      </div>

      {dots.phase === 'playing' && (
        <div
          key={dots.currentTurnPlayerId}
          className={`animate-tick mb-3 inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-extrabold ${
            myTurn ? 'bg-[#EF223C] text-white shadow-sm' : 'bg-[#DFE5EB] text-[#111217]'
          }`}
        >
          <span>{myTurn ? t.dotsTurnYou : `${t.dotsTurnPartner}${partner ? `: ${partner.name}` : ''}`}</span>
        </div>
      )}

      {phasePanel}

      {/* Toolbar */}
      {dots.phase === 'playing' && (
        <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setMode('draw')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
              mode === 'draw' ? 'bg-[#111217] text-white' : 'bg-white text-[#111217] border border-[#111217]/12'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{t.dotsModeDraw}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('mark')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
              mode === 'mark' ? 'bg-[#111217] text-white' : 'bg-white text-[#111217] border border-[#111217]/12'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>{t.dotsModeMark}</span>
          </button>
          {mode === 'mark' && (
            <>
              {(['neutral', 'danger', 'safe'] as MarkKind[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setMarkKind(kind)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold cursor-pointer ${
                    markKind === kind ? 'border-[#111217] bg-white' : 'border-[#111217]/12 bg-white/70'
                  }`}
                >
                  <span
                    className="inline-block h-3 w-3 rounded-full"
                    style={{ backgroundColor: MARK_COLORS[kind] }}
                  />
                  <span>
                    {kind === 'neutral' ? t.dotsMarkNeutral : kind === 'danger' ? t.dotsMarkDanger : t.dotsMarkSafe}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setMarkers({})}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#DFE5EB] px-3 py-2 text-xs font-bold text-[#111217] cursor-pointer"
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>{t.dotsClearMarks}</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Board */}
      <div className="animate-rise relative w-full">
        {captureToast && (
          <div key={captureToast.seq} className="animate-drop pointer-events-none absolute left-1/2 top-2 z-20 -translate-x-1/2 whitespace-nowrap rounded-xl bg-[#111217] px-4 py-2 text-xs font-bold text-white shadow-lg">
            {captureToast.text}
          </div>
        )}
        {notice && (
          <div key={notice.seq} className="animate-drop pointer-events-none absolute left-1/2 top-2 z-20 -translate-x-1/2 whitespace-nowrap rounded-xl bg-[#EF223C] px-4 py-2 text-xs font-bold text-white shadow-lg">
            {notice.text}
          </div>
        )}
        {comboBadge && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <span
              key={comboBadge.seq}
              className="animate-dots-combo rounded-2xl bg-[#EF223C] px-6 py-3 font-mono text-3xl font-extrabold text-white shadow-xl"
            >
              {t.dotsCombo(comboBadge.n)}
            </span>
          </div>
        )}

        <div
          className={`w-full rounded-2xl border border-[#111217]/15 bg-white p-2 shadow-sm transition-opacity sm:p-3 ${
            dots.phase === 'choose' || dots.phase === 'reveal' ? 'opacity-45' : ''
          }`}
        >
          <svg
            viewBox={`0 0 ${width} ${width}`}
            className="block w-full touch-manipulation select-none"
            role="img"
            aria-label={t.dotsGridLabel(size)}
          >
            {/* Claimed boxes and hover preview */}
            {boxes.map(({ b, x, y, cx, cy }) => {
              const owner = dots.boxOwners[b];
              const preview = previewBoxes.has(b);
              const markerKind = markers[`b${b}`];
              return (
                <g key={`box-${b}-${owner ?? 'none'}`}>
                  {owner !== null ? (
                    <g className="animate-dots-pop" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                      <rect x={x} y={y} width={UNIT} height={UNIT} fill={colorOf(owner)} rx={4} />
                      {owner !== DOTS_HIDDEN_OWNER ? (
                        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={24}>
                          {symbolOf(owner)}
                        </text>
                      ) : (
                        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={20} fill="#111217" opacity={0.5}>
                          ?
                        </text>
                      )}
                    </g>
                  ) : (
                    <>
                      {preview && (
                        <rect x={x} y={y} width={UNIT} height={UNIT} fill={myColor} opacity={0.3} rx={4} pointerEvents="none" />
                      )}
                      <rect
                        x={x}
                        y={y}
                        width={UNIT}
                        height={UNIT}
                        fill="transparent"
                        onClick={() => onBoxClick(b)}
                        style={{ cursor: dots.phase === 'playing' && mode === 'mark' ? 'pointer' : 'default' }}
                      />
                    </>
                  )}
                  {owner === null && markerKind && renderMarker(markerKind, x + 10, y + 10, `bm-${b}`)}
                </g>
              );
            })}

            {/* Edges */}
            {edges.map(({ idx, x1, y1, x2, y2, mx, my }) => {
              const owner = dots.edgeOwners[idx];
              if (owner !== null) {
                return (
                  <line
                    key={`edge-${idx}`}
                    pathLength={1}
                    className={idx === dots.lastMove?.edge ? 'animate-edge-draw' : undefined}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#111217"
                    strokeWidth={4}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                );
              }
              const hovered = hoverEdge === idx && canHoverPreview;
              return (
                <g key={`edge-${idx}`}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={hovered ? myColor : '#111217'}
                    strokeOpacity={hovered ? 0.85 : 0.18}
                    strokeWidth={hovered ? 7 : 5}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="transparent"
                    strokeWidth={HIT_WIDTH}
                    strokeLinecap="round"
                    style={{ cursor: dots.phase === 'playing' ? 'pointer' : 'default' }}
                    onClick={() => onEdgeClick(idx)}
                    onMouseEnter={() => setHoverEdge(idx)}
                    onMouseLeave={() => setHoverEdge((cur) => (cur === idx ? null : cur))}
                  />
                  {markers[`e${idx}`] && renderMarker(markers[`e${idx}`], mx, my, `em-${idx}`)}
                </g>
              );
            })}

            {/* Dots on top */}
            {Array.from({ length: (size + 1) * (size + 1) }, (_, i) => {
              const row = Math.floor(i / (size + 1));
              const col = i % (size + 1);
              return <circle key={`dot-${i}`} cx={dotX(col)} cy={dotY(row)} r={5} fill="#111217" pointerEvents="none" />;
            })}
          </svg>
        </div>
      </div>

      {/* Hint on the board when it is not your turn */}
      {dots.phase === 'playing' && !myTurn && (
        <p className="mt-3 rounded-full bg-white/90 px-4 py-1.5 text-center text-xs text-[#111217]/75">{t.dotsNotYourTurn}</p>
      )}
    </div>
  );
};
