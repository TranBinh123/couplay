import { useEffect, useState } from 'react';

export interface ScreenBackgrounds {
  lobby: string | null;
  room: string | null;
  caro: string | null;
  quickEyes: string | null;
  planeShooter: string | null;
  dots: string | null;
}

export interface CustomAssets {
  backgroundUrl: string | null;
  trophyUrl: string | null;
  backgrounds: ScreenBackgrounds;
}

const EMPTY_BACKGROUNDS: ScreenBackgrounds = {
  lobby: null,
  room: null,
  caro: null,
  quickEyes: null,
  planeShooter: null,
  dots: null,
};

export function useCustomAssets(): CustomAssets {
  const [assets, setAssets] = useState<CustomAssets>({
    backgroundUrl: null,
    trophyUrl: null,
    backgrounds: EMPTY_BACKGROUNDS,
  });

  useEffect(() => {
    let active = true;
    const base = import.meta.env.VITE_SOCKET_URL || '';
    fetch(`${base}/api/custom-assets`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<CustomAssets> | null) => {
        if (active && data) {
          setAssets({
            backgroundUrl: data.backgroundUrl ?? null,
            trophyUrl: data.trophyUrl ?? null,
            backgrounds: {
              ...EMPTY_BACKGROUNDS,
              ...(data.backgrounds ?? {}),
            },
          });
        }
      })
      .catch(() => {
        // Silently keep built-in scenic SVG & trophy fallback
      });

    return () => {
      active = false;
    };
  }, []);

  return assets;
}
