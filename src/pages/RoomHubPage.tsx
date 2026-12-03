import {
  Check,
  Clock,
  Copy,
  Crown,
  Eye,
  Gamepad2,
  Grid3X3,
  HelpCircle,
  Info,
  Link2,
  Plane,
  Square,
  Play,
  Settings,
  Target,
  UserCheck,
  Users,
} from 'lucide-react';
import React, { useState } from 'react';
import { getWinLengthForSize, usesBlockedBothEndsRule } from '../../shared/caroLogic';
import {
  CARO_SIZES,
  CARO_TURN_OPTIONS,
  DOTS_SIZES,
  QUICK_EYES_GRID_SIZES,
  QUICK_EYES_TIME_OPTIONS,
} from '../../shared/constants';
import type { GameType, QuickEyesConfig, Room } from '../../shared/types';
import { TrophyVisual } from '../components/TrophyVisual';
import { useLanguage } from '../context/LanguageContext';
import { useSocket } from '../context/SocketContext';
import { CaroRuleModal } from '../games/Caro/CaroRuleModal';

interface RoomHubPageProps {
  room: Room;
  trophyUrl: string | null;
}

export const RoomHubPage: React.FC<RoomHubPageProps> = ({ room, trophyUrl }) => {
  const { t } = useLanguage();
  const {
    playerId,
    updateConfig,
    startCaro,
    startQuickEyes,
    startPlaneShooter,
    startDots,
  } = useSocket();

  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [showRuleModal, setShowRuleModal] = useState(false);

  const me = room.players.find((p) => p.id === playerId);
  const isHost = me?.role === 'host';
  const partner = room.players.find((p) => p.id !== playerId);
  const hasTwoPlayers = room.players.length === 2;

  const selectedGame = room.config.selectedGame;
  const caroCfg = room.config.caro;
  const qeCfg = room.config.quickEyes;
  const dotsCfg = room.config.dots;

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const inviteUrl = `${window.location.origin}?room=${room.code}`;

  const handleSelectGame = (game: GameType) => {
    if (!isHost) return;
    updateConfig({ selectedGame: game });
  };

  const handleStart = () => {
    if (!isHost || !hasTwoPlayers) return;
    if (selectedGame === 'caro') {
      startCaro();
    } else if (selectedGame === 'quickEyes') {
      startQuickEyes();
    } else if (selectedGame === 'dots') {
      startDots();
    } else {
      startPlaneShooter();
    }
  };

  const maxQeCapacity = qeCfg.gridSize * qeCfg.gridSize;
  const qeCountPresets = Array.from(
    new Set([
      Math.min(9, maxQeCapacity),
      Math.min(12, maxQeCapacity),
      Math.min(16, maxQeCapacity),
      Math.min(20, maxQeCapacity),
      maxQeCapacity,
    ])
  ).sort((a, b) => a - b);

  return (
    <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 sm:px-6">
      <CaroRuleModal open={showRuleModal} onClose={() => setShowRuleModal(false)} />

      {/* Top Row: Room Code + Trophy Card (Left) & Players Card (Right) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Room Code Card with Golden Trophy */}
        <section className="relative flex items-center gap-3 rounded-3xl border border-white/85 bg-white/92 p-5 shadow-md backdrop-blur-md lg:col-span-5">
          <div className="shrink-0 -ml-1 sm:-ml-2">
            <TrophyVisual trophyUrl={trophyUrl} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold uppercase tracking-wider text-[#111217]/55">
              {t.roomCodeLabel}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="font-mono text-2xl sm:text-3xl font-extrabold tracking-wider text-[#111217] tabular-nums">
                {room.code}
              </span>
              <button
                type="button"
                onClick={() => copyText(room.code, 'code')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#111217]/15 bg-[#F3F7FC] px-3 py-1.5 text-xs font-semibold text-[#111217] shadow-2xs transition-colors hover:border-[#111217] cursor-pointer"
              >
                {copiedType === 'code' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedType === 'code' ? t.copied : t.copyCode}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => copyText(inviteUrl, 'link')}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#111217] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#EF223C] cursor-pointer"
            >
              {copiedType === 'link' ? (
                <Check className="h-4 w-4" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              <span>{copiedType === 'link' ? t.copied : t.copyLink}</span>
            </button>
          </div>
        </section>

        {/* 2 Player Seats Card */}
        <section className="rounded-3xl border border-white/85 bg-white/92 p-5 shadow-md backdrop-blur-md lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#111217]">
              <Users className="h-4 w-4 text-[#111217]/75" />
              <span>{t.playersInRoom}</span>
            </h2>
            <span className="rounded-full bg-[#E8F1FC] px-3 py-0.5 font-mono text-xs font-bold text-[#111217] tabular-nums">
              {room.players.length}/2
            </span>
          </div>

          <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
            {[0, 1].map((idx) => {
              const p = room.players[idx];
              if (!p) {
                return (
                  <div
                    key={idx}
                    className="flex items-center gap-3 rounded-2xl border border-dashed border-[#111217]/25 bg-[#F3F7FC] p-3.5"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#111217]/40 shadow-2xs">
                      <Users className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#111217]/75">
                        {t.emptySeatTitle}
                      </div>
                      <div className="truncate text-xs text-[#111217]/55">
                        {t.waitingForPartner}
                      </div>
                    </div>
                  </div>
                );
              }

              const isMe = p.id === playerId;
              const isHostSeat = p.role === 'host';
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                    isHostSeat
                      ? 'border-[#EF223C]/45 bg-[#FFF5F6]'
                      : 'border-[#111217]/12 bg-[#F3F8FE]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-bold text-white shadow-xs ${
                        isHostSeat ? 'bg-[#EF223C]' : 'bg-[#111217]'
                      }`}
                    >
                      {isHostSeat ? (
                        <Crown className="h-5 w-5" />
                      ) : (
                        <UserCheck className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-[#111217]">
                        {p.name}
                        {isMe ? ` (${t.you})` : ''}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#111217]/70">
                        <span>{isHostSeat ? t.host : t.guest}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            p.connected ? 'text-emerald-600' : 'text-amber-600'
                          }`}
                        >
                          <span>{p.connected ? t.online : t.reconnecting}</span>
                          <span
                            className={`h-2 w-2 rounded-full ${
                              p.connected ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 pl-1">
                    <div className="text-[11px] font-medium text-[#111217]/55">
                      {t.score}
                    </div>
                    <div className="font-mono text-2xl font-extrabold leading-tight text-[#111217] tabular-nums">
                      {p.score}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Middle Section: CHỌN TRÒ CHƠI */}
      <section className="relative mt-8 rounded-3xl border border-white/85 bg-white/92 p-5 pt-8 shadow-md backdrop-blur-md sm:p-6 sm:pt-9">
        <div className="absolute -top-4 left-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B66FF] to-[#1D82FF] px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-white shadow-md">
          <Gamepad2 className="h-4 w-4" />
          <span>{t.selectGameTitle}</span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              {
                id: 'caro' as GameType,
                name: t.caroName,
                desc: t.caroShort,
                icon: Grid3X3,
              },
              {
                id: 'quickEyes' as GameType,
                name: t.quickEyesName,
                desc: t.quickEyesShort,
                icon: Eye,
              },
              {
                id: 'planeShooter' as GameType,
                name: t.planeShooterName,
                desc: t.planeShooterShort,
                icon: Plane,
                comingSoon: true,
              },
              {
                id: 'dots' as GameType,
                name: t.dotsName,
                desc: t.dotsShort,
                icon: Square,
              },
            ] as Array<{
              id: GameType;
              name: string;
              desc: string;
              icon: React.ComponentType<{ className?: string }>;
              comingSoon?: boolean;
            }>
          ).map((item) => {
            const Icon = item.icon;
            const active = selectedGame === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!isHost}
                onClick={() => handleSelectGame(item.id)}
                className={`relative flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-all ${
                  active
                    ? 'border-2 border-[#EF223C] bg-[#FFF4F5] shadow-xs'
                    : 'border-[#111217]/10 bg-[#F3F8FE] hover:border-[#111217]/30'
                } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {active && (
                  <span className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#EF223C] text-white shadow-2xs">
                    <Check className="h-3 w-3 stroke-[3]" />
                  </span>
                )}

                {item.comingSoon && !active && (
                  <span className="absolute top-2.5 right-2.5 rounded-full bg-[#F5C542] px-2.5 py-0.5 text-[10px] font-extrabold text-[#111217]">
                    {t.comingSoonTag}
                  </span>
                )}

                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-2xs ${
                    active
                      ? 'bg-[#EF223C] text-white'
                      : 'bg-white text-[#111217]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>

                <div className="min-w-0 pr-5">
                  <div className="text-sm font-extrabold text-[#111217]">{item.name}</div>
                  <div className="mt-0.5 text-xs leading-snug text-[#111217]/65">
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Settings Section: Cài đặt ván đấu */}
      <section className="relative mt-8 rounded-3xl border border-white/85 bg-white/92 p-5 pt-8 shadow-md backdrop-blur-md sm:p-6 sm:pt-9">
        <div className="absolute -top-4 left-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B66FF] to-[#1D82FF] px-5 py-2 text-xs font-extrabold tracking-wide text-white shadow-md">
          <Settings className="h-4 w-4" />
          <span>{t.gameConfigTitle}</span>
        </div>

        {selectedGame === 'caro' && (
          <div className="absolute top-3.5 right-5">
            <button
              type="button"
              onClick={() => setShowRuleModal(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EF223C] hover:underline cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
              <span>{t.caroRuleBtn}</span>
            </button>
          </div>
        )}

        {/* CARO SETTINGS */}
        {selectedGame === 'caro' && (
          <div className="mt-2 grid gap-6 sm:grid-cols-2 sm:divide-x sm:divide-[#111217]/10">
            <div className="sm:pr-6">
              <div className="flex items-center gap-2 text-sm font-bold text-[#111217]">
                <Target className="h-4 w-4 text-[#EF223C]" />
                <span>{t.boardSize}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {CARO_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      updateConfig({ caro: { ...caroCfg, size: sz } })
                    }
                    className={`rounded-full px-4 py-2 font-mono text-xs font-bold transition-all ${
                      caroCfg.size === sz
                        ? 'bg-[#111217] text-white shadow-sm'
                        : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {sz}×{sz}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-1.5 text-xs text-[#111217]/70">
                <Info className="h-3.5 w-3.5 text-[#0B66FF] shrink-0" />
                <span>
                  {t.winConditionLabel}:{' '}
                  <strong className="text-[#111217]">
                    {getWinLengthForSize(caroCfg.size)}{' '}
                    {usesBlockedBothEndsRule(caroCfg.size)
                      ? t.winRuleBlocked
                      : t.winRuleStandard}
                  </strong>
                </span>
              </div>
            </div>

            <div className="sm:pl-6">
              <div className="flex items-center gap-2 text-sm font-bold text-[#111217]">
                <Clock className="h-4 w-4 text-[#0B66FF]" />
                <span>{t.turnDuration}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {CARO_TURN_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      updateConfig({ caro: { ...caroCfg, turnSeconds: sec } })
                    }
                    className={`rounded-full px-4 py-2 font-mono text-xs font-bold transition-all ${
                      caroCfg.turnSeconds === sec
                        ? 'bg-[#111217] text-white shadow-sm'
                        : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-1.5 text-xs text-[#111217]/70">
                <Info className="h-3.5 w-3.5 text-[#0B66FF] shrink-0" />
                <span>{t.caroFirstNote}</span>
              </div>
            </div>
          </div>
        )}

        {/* QUICK EYES SETTINGS */}
        {selectedGame === 'quickEyes' && (
          <div className="mt-2 grid gap-5 sm:grid-cols-2">
            <div>
              <div className="text-xs font-bold text-[#111217]/75">
                {t.qeGridSize}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUICK_EYES_GRID_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    disabled={!isHost}
                    onClick={() => {
                      const newMax = sz * sz;
                      updateConfig({
                        quickEyes: {
                          ...qeCfg,
                          gridSize: sz,
                          targetCount: newMax,
                        },
                      });
                    }}
                    className={`rounded-full px-4 py-2 font-mono text-xs font-bold transition-all ${
                      qeCfg.gridSize === sz
                        ? 'bg-[#111217] text-white shadow-sm'
                        : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {sz}×{sz}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-bold text-[#111217]/75">
                <span>{t.qeTargetCount}</span>
                <span className="font-mono text-[#EF223C] tabular-nums">
                  {qeCfg.targetCount}/{maxQeCapacity}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {qeCountPresets.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      updateConfig({
                        quickEyes: { ...qeCfg, targetCount: cnt },
                      })
                    }
                    className={`rounded-full px-3.5 py-2 font-mono text-xs font-bold transition-all ${
                      qeCfg.targetCount === cnt
                        ? 'bg-[#111217] text-white shadow-sm'
                        : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-[#111217]/75">
                {t.qeTimeLimit}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUICK_EYES_TIME_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      updateConfig({
                        quickEyes: { ...qeCfg, timeLimitSec: sec },
                      })
                    }
                    className={`rounded-full px-3.5 py-2 font-mono text-xs font-bold transition-all ${
                      qeCfg.timeLimitSec === sec
                        ? 'bg-[#111217] text-white shadow-sm'
                        : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {sec === 0 ? t.qeUnlimited : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-[#111217]/75">
                {t.qePenaltyMode}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'plus1s', label: t.qePenaltyPlus1s },
                    { id: 'shake', label: t.qePenaltyShake },
                    { id: 'none', label: t.qePenaltyNone },
                  ] as Array<{
                    id: QuickEyesConfig['penaltyMode'];
                    label: string;
                  }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      updateConfig({
                        quickEyes: { ...qeCfg, penaltyMode: mode.id },
                      })
                    }
                    className={`rounded-full px-3.5 py-2 text-xs font-bold transition-all ${
                      qeCfg.penaltyMode === mode.id
                        ? 'bg-[#111217] text-white shadow-sm'
                        : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-[#111217]/75">
                {t.qeOrder}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'asc', label: t.qeOrderAsc },
                    { id: 'desc', label: t.qeOrderDesc },
                  ] as Array<{ id: QuickEyesConfig['order']; label: string }>
                ).map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    disabled={!isHost}
                    onClick={() =>
                      updateConfig({
                        quickEyes: { ...qeCfg, order: ord.id },
                      })
                    }
                    className={`rounded-full px-3.5 py-2 text-xs font-bold transition-all ${
                      qeCfg.order === ord.id
                        ? 'bg-[#111217] text-white shadow-sm'
                        : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {ord.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-[#111217]/75">
                {t.qeHiddenMode}
              </div>
              <div className="mt-2 flex items-start gap-3">
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() =>
                    updateConfig({
                      quickEyes: { ...qeCfg, hiddenMode: !qeCfg.hiddenMode },
                    })
                  }
                  className={`rounded-full px-4 py-2 text-xs font-bold transition-all shrink-0 ${
                    qeCfg.hiddenMode
                      ? 'bg-[#EF223C] text-white shadow-sm'
                      : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                  } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {qeCfg.hiddenMode ? 'ON' : 'OFF'}
                </button>
                <p className="text-xs leading-relaxed text-[#111217]/65">
                  {t.qeHiddenModeDesc}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* DOTS AND BOXES SETTINGS */}
        {selectedGame === 'dots' && (
          <div className="mt-2 grid gap-6 sm:grid-cols-2 sm:divide-x sm:divide-[#111217]/10">
            <div className="sm:pr-6">
              <div className="flex items-center gap-2 text-sm font-bold text-[#111217]">
                <Square className="h-4 w-4 text-[#EF223C]" />
                <span>{t.dotsSizeLabel}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {DOTS_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateConfig({ dots: { ...dotsCfg, size: sz } })}
                    className={`rounded-full px-4 py-2 font-mono text-xs font-bold transition-all ${
                      dotsCfg.size === sz
                        ? 'bg-[#111217] text-white shadow-sm'
                        : 'border border-[#111217]/12 bg-white text-[#111217] shadow-2xs hover:border-[#111217]/35'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {t.dotsSizeValue(sz)}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:pl-6">
              <button
                type="button"
                disabled={!isHost}
                onClick={() => updateConfig({ dots: { ...dotsCfg, hideScores: !dotsCfg.hideScores } })}
                className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-all ${
                  dotsCfg.hideScores
                    ? 'border-2 border-[#EF223C] bg-[#FFF4F5]'
                    : 'border-[#111217]/10 bg-[#F3F8FE] hover:border-[#111217]/30'
                } ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span className="flex-1">
                  <span className="block text-sm font-bold text-[#111217]">{t.dotsHideScoresLabel}</span>
                  <span className="mt-1 block text-xs text-[#111217]/70">{t.dotsHideScoresDesc}</span>
                </span>
                <span
                  className={`mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    dotsCfg.hideScores ? 'bg-[#EF223C]' : 'bg-[#111217]/20'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      dotsCfg.hideScores ? 'translate-x-4' : ''
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>
        )}

        {/* PLANE SHOOTER SETTINGS */}
        {selectedGame === 'planeShooter' && (
          <div className="mt-2 rounded-2xl border border-[#111217]/10 bg-[#F3F8FE] p-4 text-sm text-[#111217]/75">
            {t.planeDesc}
          </div>
        )}
      </section>

      {/* Bottom Status & Crimson "Bắt đầu ngay" Pill CTA */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="rounded-full bg-white/85 px-4 py-2 text-xs font-semibold text-[#111217]/75 shadow-xs backdrop-blur-sm">
          {!hasTwoPlayers
            ? t.needTwoPlayers
            : !isHost
            ? t.waitingForHost
            : partner
            ? `${partner.name} · ${t.online}`
            : ''}
        </div>

        {isHost && (
          <button
            type="button"
            disabled={!hasTwoPlayers}
            onClick={handleStart}
            className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-b from-[#FF354F] to-[#EF223C] px-8 py-3.5 text-base font-extrabold text-white shadow-lg transition-transform hover:scale-[1.03] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
          >
            <Play className="h-5 w-5 fill-white" />
            <span>{t.startGame}</span>
          </button>
        )}
      </div>
    </main>
  );
};
