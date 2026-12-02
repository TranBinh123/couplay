/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ConnectionBanner } from './components/ConnectionBanner';
import { FloatingReactions } from './components/FloatingReactions';
import { Navbar } from './components/Navbar';
import { ScenicBackdrop } from './components/ScenicBackdrop';
import { LanguageProvider } from './context/LanguageContext';
import { SocketProvider, useSocket } from './context/SocketContext';
import { CaroGame } from './games/Caro/CaroGame';
import { PlaneShooterGame } from './games/PlaneShooter/PlaneShooterGame';
import { QuickEyesGame } from './games/QuickEyes/QuickEyesGame';
import { useCustomAssets } from './hooks/useCustomAssets';
import { LobbyPage } from './pages/LobbyPage';
import { RoomHubPage } from './pages/RoomHubPage';

const AppShell: React.FC = () => {
  const { room } = useSocket();
  const { backgroundUrl, trophyUrl, backgrounds } = useCustomAssets();

  const activeBackgroundUrl = !room
    ? backgrounds.lobby ?? backgroundUrl
    : room.game?.type === 'caro'
    ? backgrounds.caro ?? backgrounds.room ?? backgroundUrl
    : room.game?.type === 'quickEyes'
    ? backgrounds.quickEyes ?? backgrounds.room ?? backgroundUrl
    : room.game?.type === 'planeShooter'
    ? backgrounds.planeShooter ?? backgrounds.room ?? backgroundUrl
    : backgrounds.room ?? backgroundUrl;

  const renderContent = () => {
    if (!room) {
      return <LobbyPage trophyUrl={trophyUrl} />;
    }

    if (room.game?.type === 'caro') {
      return <CaroGame room={room} caro={room.game.data} />;
    }

    if (room.game?.type === 'quickEyes') {
      return <QuickEyesGame room={room} quickEyes={room.game.data} />;
    }

    if (room.game?.type === 'planeShooter') {
      return <PlaneShooterGame room={room} planeShooter={room.game.data} />;
    }

    return <RoomHubPage room={room} trophyUrl={trophyUrl} />;
  };

  return (
    <div className="relative min-h-screen text-[#111217]">
      <ScenicBackdrop backgroundUrl={activeBackgroundUrl} />
      <div className="relative z-10 min-h-screen">
        <Navbar />
        <ConnectionBanner />
        {renderContent()}
        <FloatingReactions />
      </div>
    </div>
  );
};

export default function App() {
  return (
    <LanguageProvider>
      <SocketProvider>
        <AppShell />
      </SocketProvider>
    </LanguageProvider>
  );
}
