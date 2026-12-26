import { useEffect, useState } from 'react';

export interface CustomAssets {
  backgroundUrl: string | null;
  mobileBackgroundUrl: string | null;
  trophyUrl: string | null;
}

export function useCustomAssets(): CustomAssets {
  const [assets, setAssets] = useState<CustomAssets>({
    backgroundUrl: null,
    mobileBackgroundUrl: null,
    trophyUrl: null,
  });

  useEffect(() => {
    let active = true;
    const base = (import.meta.env.VITE_SOCKET_URL || '').replace(/\/+$/, '');
    fetch(`${base}/api/custom-assets`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<CustomAssets> | null) => {
        if (active && data) {
          setAssets({
            backgroundUrl: data.backgroundUrl ?? null,
            mobileBackgroundUrl: data.mobileBackgroundUrl ?? null,
            trophyUrl: data.trophyUrl ?? null,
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
