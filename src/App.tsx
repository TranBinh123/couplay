/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { ConnectionBanner } from './components/ConnectionBanner';
import { FloatingReactions } from './components/FloatingReactions';
import { Navbar } from './components/Navbar';
import { ScenicBackdrop } from './components/ScenicBackdrop';
import { LanguageProvider } from './context/LanguageContext';
import { SocketProvider, useSocket } from './context/SocketContext';
import { CaroGame } from './games/Caro/CaroGame';
import { DrawGame } from './games/Draw/DrawGame';
import { DotsGame } from './games/Dots/DotsGame';
import { PlaneShooterGame } from './games/PlaneShooter/PlaneShooterGame';
import { QuickEyesGame } from './games/QuickEyes/QuickEyesGame';
import { useCustomAssets } from './hooks/useCustomAssets';
import { LobbyPage } from './pages/LobbyPage';
import { RoomHubPage } from './pages/RoomHubPage';

const AppShell: React.FC = () => {
  const { room } = useSocket();
  const { backgroundUrl, mobileBackgroundUrl, trophyUrl } = useCustomAssets();

  // Each screen starts at the top instead of inheriting the previous scroll position.
  const screen = room ? room.game?.type ?? 'hub' : 'lobby';
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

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

    if (room.game?.type === 'dots') {
      return <DotsGame room={room} dots={room.game.data} />;
    }

    if (room.game?.type === 'draw') {
      return <DrawGame room={room} draw={room.game.data} />;
    }

    return <RoomHubPage room={room} trophyUrl={trophyUrl} />;
  };

  return (
    <div className="relative min-h-dvh text-[#111217]">
      <ScenicBackdrop
        backgroundUrl={backgroundUrl}
        mobileBackgroundUrl={mobileBackgroundUrl}
      />
      <div className="relative z-10 min-h-dvh">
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
