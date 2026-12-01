import React from 'react';
import { REACTION_EMOJIS } from '../../shared/constants';
import { useSocket } from '../context/SocketContext';

export const FloatingReactions: React.FC = () => {
  const { reactions, sendReaction, playerId, room } = useSocket();

  if (!room) return null;

  return (
    <>
      {/* Floating emoji layer */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center overflow-hidden"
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
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm ${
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

      {/* Centered frosted-white emoji reaction dock */}
      <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2">
        <div className="flex items-center gap-1 rounded-full border border-white/80 bg-white/95 px-3 py-1.5 shadow-lg backdrop-blur-md">
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => sendReaction(emoji)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-xl transition-transform duration-150 hover:scale-125 active:scale-95 hover:bg-[#DFE5EB]/60 cursor-pointer"
              aria-label={`Send ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </>
  );
};
