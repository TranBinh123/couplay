import { ArrowLeft, Plane, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useSocket } from '../../context/SocketContext';

const PLANE_ART_URL = '/src/assets/images/plane_shooter_preview_1796139012592.jpg';

export const PlaneShooterGame: React.FC = () => {
  const { t } = useLanguage();
  const { backToHub } = useSocket();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-6 sm:px-6">
      <div className="mb-4">
        <button
          type="button"
          onClick={() => backToHub('planeShooter')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#111217]/15 bg-white px-3 py-2 text-xs font-semibold text-[#111217] transition-colors hover:border-[#111217]/40 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backToHub}</span>
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#111217]/15 bg-white shadow-sm">
        <div className="relative aspect-video w-full bg-[#DFE5EB]">
          {!imgFailed ? (
            <img
              src={PLANE_ART_URL}
              alt={t.planeTitle}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#DFE5EB] to-white p-6">
              <Plane className="h-14 w-14 text-[#EF223C]" />
              <span className="font-bold text-[#111217]">{t.planeTitle}</span>
            </div>
          )}
        </div>

        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#EF223C]">
            <Sparkles className="h-4 w-4" />
            <span>{t.comingSoonTag}</span>
          </div>
          <h2 className="mt-2 text-2xl font-extrabold text-[#111217]">
            {t.planeTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#111217]/80">
            {t.planeDesc}
          </p>
          <p className="mt-3 rounded-xl border border-[#111217]/10 bg-[#DFE5EB]/45 p-3.5 text-xs leading-relaxed text-[#111217]/75">
            {t.planeArchNote}
          </p>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => backToHub('planeShooter')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#111217] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#EF223C] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t.backToHub}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
