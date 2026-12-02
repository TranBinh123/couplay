import { Gamepad2, LogOut, Volume2, VolumeX } from 'lucide-react';
import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useSocket } from '../context/SocketContext';
import { soundFx } from '../utils/soundFx';

export const Navbar: React.FC = () => {
  const { lang, toggleLang, t } = useLanguage();
  const { room, connectionStatus, leaveRoom, backToHub } = useSocket();
  const [muted, setMuted] = useState<boolean>(() => soundFx.isMuted());

  const handleToggleSound = () => {
    const next = !muted;
    soundFx.setMuted(next);
    setMuted(next);
  };

  const statusText =
    connectionStatus === 'connected'
      ? t.connected
      : connectionStatus === 'reconnecting'
      ? t.reconnecting
      : t.disconnected;

  return (
    <header className="sticky top-0 z-30 pt-[max(0.75rem,env(safe-area-inset-top))] px-3 sm:px-6">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Couplay Wordmark Badge */}
        <button
          type="button"
          onClick={() => {
            if (room?.game) {
              backToHub();
            }
          }}
          className="inline-flex items-center gap-2 rounded-2xl border border-white/80 bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-md whitespace-nowrap shrink-0 cursor-pointer transition-transform hover:scale-[1.02] sm:gap-2.5 sm:px-3.5 sm:py-2"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EF223C] text-white shadow-xs">
            <Gamepad2 className="h-4 w-4" />
          </span>
          <span className="text-lg font-extrabold tracking-tight sm:text-xl">
            <span className="text-[#111217]">Cou</span>
            <span className="text-[#EF223C]">play</span>
          </span>
        </button>

        {/* Zone 2: Floating Frosted Connection / Room Status Capsule */}
        <div className="hidden md:flex items-center gap-3 rounded-full border border-white/80 bg-white/88 px-5 py-2 text-sm text-[#111217]/80 shadow-sm backdrop-blur-md whitespace-nowrap">
          <span className="inline-flex items-center gap-2 font-medium">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                connectionStatus === 'connected'
                  ? 'bg-emerald-500'
                  : connectionStatus === 'reconnecting'
                  ? 'bg-amber-500 animate-pulse'
                  : 'bg-[#EF223C]'
              }`}
              aria-hidden="true"
            />
            <span>{statusText}</span>
          </span>
          {room ? (
            <>
              <span className="text-[#111217]/25" aria-hidden="true">|</span>
              <span className="font-mono font-bold text-[#111217] tabular-nums">
                {room.code}
              </span>
              <span className="text-[#111217]/25" aria-hidden="true">|</span>
              <span className="font-medium">
                {room.status === 'waiting'
                  ? t.waiting
                  : room.status === 'playing'
                  ? t.playing
                  : t.finished}
              </span>
            </>
          ) : (
            <>
              <span className="text-[#111217]/25" aria-hidden="true">|</span>
              <span>{t.navTagline}</span>
            </>
          )}
        </div>

        {/* Zone 3: Language Switch, Sound Toggle, Leave Room */}
        <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex h-10 min-w-10 items-center justify-center rounded-full border border-white/80 bg-white/92 px-3 font-mono text-xs font-bold text-[#111217] shadow-sm backdrop-blur-md transition-colors hover:bg-white whitespace-nowrap shrink-0 cursor-pointer sm:h-9 sm:px-3.5"
            aria-label="Toggle language"
          >
            {lang === 'vi' ? 'VI' : 'EN'}
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            title={muted ? t.soundOff : t.soundOn}
            aria-label={muted ? t.soundOff : t.soundOn}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-white/92 text-[#111217] shadow-sm backdrop-blur-md transition-colors hover:bg-white shrink-0 cursor-pointer sm:h-9 sm:w-9"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {room && (
            <button
              type="button"
              onClick={leaveRoom}
              aria-label={t.leaveRoom}
              title={t.leaveRoom}
              className="inline-flex h-10 w-10 items-center justify-center gap-1.5 rounded-full bg-[#111217] text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#EF223C] whitespace-nowrap shrink-0 cursor-pointer sm:h-auto sm:w-auto sm:px-4 sm:py-2"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.leaveRoom}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
