import { Smile, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { REACTION_EMOJIS } from '../../shared/constants';
import { useSocket } from '../context/SocketContext';

/** Tự thu gọn thanh emoji (chỉ áp dụng trên điện thoại) sau chừng này ms không dùng. */
const AUTO_CLOSE_MS = 4000;

export const FloatingReactions: React.FC = () => {
  const { reactions, sendReaction, playerId, room } = useSocket();
  const [open, setOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleAutoClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setOpen(false), AUTO_CLOSE_MS);
  };

  useEffect(
    () => () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    },
    []
  );

  if (!room) return null;

  const toggle = () => {
    if (open) {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      setOpen(false);
    } else {
      setOpen(true);
      scheduleAutoClose();
    }
  };

  const handleSend = (emoji: string) => {
    sendReaction(emoji);
    if (open) scheduleAutoClose();
  };

  return (
    <>
      {/* Floating emoji layer */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-50 flex justify-center overflow-hidden"
        style={{ height: '240px' }}
        aria-live="polite"
      >
        <div className="relative h-full w-full max-w-lg">
          {reactions.map((item, idx) => {
            const isMine = item.playerId === playerId;
            const leftPct = 18 + ((idx * 19 + item.emoji.charCodeAt(0)) % 64);
            return (
              <div
                key={item.id}
                className="animate-float-reaction absolute bottom-0 flex flex-col items-center gap-0.5"
                style={{ left: `${leftPct}%` }}
              >
                <span className="text-3xl sm:text-4xl drop-shadow-sm">{item.emoji}</span>
                <span
                  className={`max-w-[7rem] truncate rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm ${
                    isMine
                      ? 'bg-[#EF223C] text-white'
                      : 'bg-[#111217] text-white'
                  }`}
                >
                  {item.playerName}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Điện thoại: 1 nút nổi, chạm mới bung thanh emoji. Màn hình ≥ sm: luôn hiện thanh như cũ. */}
      <div className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] right-3 z-40 flex flex-col items-end gap-2 sm:left-0 sm:right-0 sm:bottom-4 sm:items-center">
        <div
          className={`pointer-events-auto items-center gap-0.5 rounded-full border border-white/80 bg-white/95 px-2 py-1 shadow-lg backdrop-blur-md sm:gap-1 sm:px-3 sm:py-1.5 ${
            open ? 'flex' : 'hidden sm:flex'
          }`}
        >
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleSend(emoji)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition-transform duration-150 hover:scale-125 active:scale-95 hover:bg-[#DFE5EB]/60 cursor-pointer"
              aria-label={`Send ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={open ? 'Close reactions' : 'Open reactions'}
          className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/80 bg-white/95 text-[#EF223C] shadow-lg backdrop-blur-md transition-transform active:scale-95 cursor-pointer sm:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Smile className="h-6 w-6" />}
        </button>
      </div>
    </>
  );
};
