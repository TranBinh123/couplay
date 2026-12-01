import { AlertCircle, WifiOff, X } from 'lucide-react';
import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useSocket } from '../context/SocketContext';

export const ConnectionBanner: React.FC = () => {
  const { t } = useLanguage();
  const { connectionStatus, room, playerId, systemNotice, clearSystemNotice } = useSocket();

  const partner = room?.players.find((p) => p.id !== playerId);
  const partnerDisconnected = partner && !partner.connected;

  if (connectionStatus === 'connected' && !partnerDisconnected && !systemNotice) {
    return null;
  }

  return (
    <div className="mx-auto mt-3 max-w-5xl px-4 sm:px-6 space-y-2">
      {connectionStatus !== 'connected' && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#EF223C]/30 bg-white px-4 py-2.5 text-sm font-medium text-[#111217]">
          <WifiOff className="h-4 w-4 text-[#EF223C] shrink-0" />
          <span>
            {connectionStatus === 'reconnecting' ? t.reconnecting : t.disconnected}
          </span>
        </div>
      )}

      {partnerDisconnected && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-white px-4 py-2.5 text-sm font-medium text-[#111217]">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            {partner.name} · {t.offlineReconnecting}
          </span>
        </div>
      )}

      {systemNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#111217]/15 bg-white px-4 py-2.5 text-sm font-medium text-[#111217]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-[#EF223C] shrink-0" />
            <span>
              {systemNotice.type === 'partnerLeft'
                ? `${systemNotice.playerName || t.partner} ${t.partnerLeftNotice}`
                : t.partnerTimeoutNotice}
            </span>
          </div>
          <button
            type="button"
            onClick={clearSystemNotice}
            className="rounded-md p-1 text-[#111217]/60 hover:bg-[#DFE5EB] hover:text-[#111217] cursor-pointer"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
