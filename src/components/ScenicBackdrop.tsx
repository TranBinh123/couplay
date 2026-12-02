import React, { useEffect, useState } from 'react';

interface ScenicBackdropProps {
  backgroundUrl: string | null;
}

export const ScenicBackdrop: React.FC<ScenicBackdropProps> = ({ backgroundUrl }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [backgroundUrl]);

  if (backgroundUrl && !imgFailed) {
    return (
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          key={backgroundUrl}
          src={backgroundUrl}
          alt=""
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-opacity duration-300"
        />
        <div className="absolute inset-0 bg-[#DFE5EB]/25 backdrop-blur-[1px]" />
      </div>
    );
  }

  // ... (phần SVG nền mặc định giữ nguyên khi chưa có ảnh)
