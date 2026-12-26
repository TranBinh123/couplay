import { AlertCircle, WifiOff, X } from 'lucide-react';
import React, { useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useSocket } from '../context/SocketContext';

export const ConnectionBanner: React.FC = () => {
  const { t } = useLanguage();
  const { connectionStatus, room, playerId, systemNotice, clearSystemNotice } = useSocket();

  useEffect(() => {
    if (!systemNotice) return;
    const id = setTimeout(clearSystemNotice, 6000);
    return () => clearTimeout(id);
  }, [systemNotice, clearSystemNotice]);

  const partner = room?.players.find((p) => p.id !== playerId);
  const partnerDisconnected = partner && !partner.connected;

  if (connectionStatus === 'connected' && !partnerDisconnected && !systemNotice) {
    return null;
  }

  return (
    // Fixed, so a network blip never shifts the board under the player's finger.
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.5rem)] z-[110] flex flex-col items-center gap-2 px-4"
    >
      {connectionStatus !== 'connected' && (
        <div
          className="animate-drop flex items-center gap-2.5 rounded-xl border border-[#EF223C]/30 bg-white px-4 py-2.5 text-sm font-medium text-[#111217] shadow-lg"
          style={{ animationDelay: '500ms' }} // fast connections never see it
        >
          <WifiOff className="h-4 w-4 animate-pulse text-[#EF223C] shrink-0" />
          <span>
            {connectionStatus === 'reconnecting' ? t.reconnecting : t.serverUnreachable}
          </span>
        </div>
      )}

      {partnerDisconnected && (
        <div className="animate-drop flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-white px-4 py-2.5 text-sm font-medium text-[#111217] shadow-lg">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            {partner.name} · {t.offlineReconnecting}
          </span>
        </div>
      )}

      {systemNotice && (
        <div className="animate-drop pointer-events-auto flex items-center justify-between gap-3 rounded-xl border border-[#111217]/15 bg-white px-4 py-2.5 text-sm font-medium text-[#111217] shadow-lg">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-[#EF223C] shrink-0" />
            <span>
              {systemNotice.type === 'partnerLeft'
                ? `${systemNotice.playerName || t.partner} ${t.partnerLeftNotice}`
                : systemNotice.type === 'roomLost'
                ? t.roomLostNotice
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
