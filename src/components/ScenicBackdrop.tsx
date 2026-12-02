import React, { useEffect, useState } from 'react';

interface ScenicBackdropProps {
  backgroundUrl: string | null;
  mobileBackgroundUrl: string | null;
}

/**
 * Renders background.png on desktop (>= 768px) and mobile_background.png on mobile (< 768px)
 * from /public/assets/, loading only the image matching the current device viewport.
 */
export const ScenicBackdrop: React.FC<ScenicBackdropProps> = ({
  backgroundUrl,
  mobileBackgroundUrl,
}) => {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const activeUrl = isMobile ? mobileBackgroundUrl ?? backgroundUrl : backgroundUrl;

  useEffect(() => {
    setImgFailed(false);
  }, [activeUrl]);

  if (activeUrl && !imgFailed) {
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          key={activeUrl}
          src={activeUrl}
          alt=""
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-[#DFE5EB]/25 backdrop-blur-[1px]" />
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-gradient-to-b from-[#9AD0FF] via-[#D8EEFF] to-[#DFE5EB]"
      aria-hidden="true"
    >
      {/* Sunlit clouds */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#89C7FF" />
            <stop offset="55%" stopColor="#CFE9FF" />
            <stop offset="100%" stopColor="#DFE5EB" />
          </linearGradient>
          <linearGradient id="mtnFar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#69A7DF" />
            <stop offset="100%" stopColor="#A9D2F5" />
          </linearGradient>
          <linearGradient id="mtnNear" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4F92CC" />
            <stop offset="100%" stopColor="#8CC1EA" />
          </linearGradient>
          <linearGradient id="hillLeft" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#58B86A" />
            <stop offset="100%" stopColor="#2F8E59" />
          </linearGradient>
          <linearGradient id="hillRight" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#68C873" />
            <stop offset="100%" stopColor="#3B9B5C" />
          </linearGradient>
        </defs>

        <rect width="1440" height="900" fill="url(#skyGrad)" />

        {/* Soft white clouds */}
        <g fill="#FFFFFF" opacity="0.72">
          <ellipse cx="190" cy="145" rx="140" ry="38" />
          <ellipse cx="260" cy="130" rx="85" ry="34" />
          <ellipse cx="1180" cy="120" rx="160" ry="42" />
          <ellipse cx="1100" cy="108" rx="90" ry="32" />
          <ellipse cx="720" cy="95" rx="130" ry="26" opacity="0.45" />
        </g>

        {/* Distant alpine mountains */}
        <path
          d="M0 540 L170 365 L340 495 L540 350 L760 510 L980 340 L1190 475 L1440 330 L1440 900 L0 900 Z"
          fill="url(#mtnFar)"
          opacity="0.55"
        />
        {/* Snow caps */}
        <path d="M170 365 L218 408 L175 418 L142 396 Z" fill="#FFFFFF" opacity="0.8" />
        <path d="M980 340 L1035 385 L995 398 L948 374 Z" fill="#FFFFFF" opacity="0.8" />
        <path d="M1440 330 L1390 365 L1440 382 Z" fill="#FFFFFF" opacity="0.75" />

        {/* Midground mountains */}
        <path
          d="M0 610 L140 470 L320 590 L460 515 L680 650 L1050 570 L1270 430 L1440 535 L1440 900 L0 900 Z"
          fill="url(#mtnNear)"
          opacity="0.48"
        />

        {/* Cable car silhouette on upper right */}
        <line x1="1210" y1="275" x2="1440" y2="185" stroke="#111217" strokeOpacity="0.35" strokeWidth="2.5" />
        <g transform="translate(1345, 222)">
          <line x1="22" y1="-2" x2="22" y2="18" stroke="#111217" strokeOpacity="0.6" strokeWidth="2" />
          <rect x="4" y="18" width="36" height="28" rx="8" fill="#EF223C" />
          <rect x="9" y="23" width="11" height="10" rx="2.5" fill="#DCEEFF" />
          <rect x="24" y="23" width="11" height="10" rx="2.5" fill="#DCEEFF" />
        </g>

        {/* Left & Right lush hills */}
        <path
          d="M0 575 Q220 530 410 670 L410 900 L0 900 Z"
          fill="url(#hillLeft)"
          opacity="0.82"
        />
        <path
          d="M1040 655 Q1230 515 1440 580 L1440 900 L1040 900 Z"
          fill="url(#hillRight)"
          opacity="0.82"
        />

        {/* Soft bottom clouds & sunny meadow mist */}
        <g fill="#FFFDF5" opacity="0.92">
          <ellipse cx="140" cy="885" rx="260" ry="70" />
          <ellipse cx="470" cy="905" rx="240" ry="55" />
          <ellipse cx="960" cy="905" rx="250" ry="55" />
          <ellipse cx="1310" cy="885" rx="240" ry="72" />
        </g>

        {/* Bottom-left cheerful tulips */}
        <g transform="translate(36, 775)">
          <path d="M26 120 Q24 72 28 36" stroke="#2D8A4E" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M28 85 Q8 68 2 45 Q18 52 28 75" fill="#3FA65C" />
          <path d="M12 22 C12 4, 44 4, 44 22 C44 40, 28 48, 28 48 C28 48, 12 40, 12 22 Z" fill="#EF223C" />

          <path d="M78 125 Q80 65 82 22" stroke="#2D8A4E" strokeWidth="5.5" fill="none" strokeLinecap="round" />
          <path d="M80 78 Q104 60 112 36 Q94 46 80 68" fill="#3FA65C" />
          <path d="M64 8 C64 -12, 100 -12, 100 8 C100 28, 82 38, 82 38 C82 38, 64 28, 64 8 Z" fill="#FFB82E" />

          <path d="M128 125 Q132 82 135 52" stroke="#2D8A4E" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          <path d="M121 40 C121 24, 150 24, 150 40 C150 56, 135 63, 135 63 C135 63, 121 56, 121 40 Z" fill="#EF223C" />
        </g>
      </svg>
    </div>
  );
};
