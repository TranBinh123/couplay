import React from 'react';

interface TrophyVisualProps {
  trophyUrl: string | null;
}

/**
 * Renders the user's custom trophy image from /public/assets/custom/ if provided,
 * or a crisp built-in golden star trophy cup with celebratory accents.
 */
export const TrophyVisual: React.FC<TrophyVisualProps> = ({ trophyUrl }) => {
  if (trophyUrl) {
    return (
      <img
        src={trophyUrl}
        alt="Couplay Trophy"
        className="h-24 w-24 sm:h-28 sm:w-28 object-contain drop-shadow-md select-none shrink-0"
      />
    );
  }

  return (
    <svg
      viewBox="0 0 120 120"
      className="h-24 w-24 sm:h-28 sm:w-28 drop-shadow-md select-none shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cupGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE169" />
          <stop offset="55%" stopColor="#F5A623" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="cupBase" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5C3A21" />
          <stop offset="100%" stopColor="#2B1810" />
        </linearGradient>
      </defs>

      {/* Stars & confetti sparkles */}
      <path d="M18 32 L21 38 L28 39 L23 44 L24 50 L18 47 L12 50 L13 44 L8 39 L15 38 Z" fill="#FBBF24" />
      <path d="M102 68 L104 73 L110 74 L106 78 L107 84 L102 81 L97 84 L98 78 L94 74 L100 73 Z" fill="#FBBF24" />
      <circle cx="98" cy="24" r="3.5" fill="#EF223C" />
      <circle cx="26" cy="76" r="3" fill="#3B82F6" />

      {/* Trophy handles */}
      <path
        d="M36 32 C18 32, 18 58, 38 60"
        fill="none"
        stroke="url(#cupGold)"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M84 32 C102 32, 102 58, 82 60"
        fill="none"
        stroke="url(#cupGold)"
        strokeWidth="6.5"
        strokeLinecap="round"
      />

      {/* Cup bowl */}
      <path
        d="M34 24 L86 24 L82 58 C80 73, 70 80, 60 80 C50 80, 40 73, 38 58 Z"
        fill="url(#cupGold)"
      />
      {/* Highlight */}
      <path
        d="M42 29 L50 29 L48 64 C44 58, 42 46, 42 29 Z"
        fill="#FFF7CC"
        opacity="0.55"
      />

      {/* Center star */}
      <path
        d="M60 36 L63.5 44.5 L72.5 45.2 L65.6 51.2 L67.8 60 L60 55.2 L52.2 60 L54.4 51.2 L47.5 45.2 L56.5 44.5 Z"
        fill="#FFFBEB"
      />

      {/* Stem */}
      <rect x="55" y="79" width="10" height="14" rx="2" fill="url(#cupGold)" />
      <ellipse cx="60" cy="94" rx="16" ry="4" fill="#F59E0B" />

      {/* Pedestal base */}
      <path d="M40 96 L80 96 L84 108 L36 108 Z" fill="url(#cupBase)" />
      <rect x="48" y="100" width="24" height="4" rx="1.5" fill="#FBBF24" opacity="0.85" />
    </svg>
  );
};
