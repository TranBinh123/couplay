import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server } from 'socket.io';
import { registerSockets } from './server/sockets/registerSockets';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const allowedOrigins = (process.env.CORS_ORIGIN || '*')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const CUSTOM_ASSET_DIR = path.resolve(process.cwd(), 'public', 'assets', 'custom');
const BG_CANDIDATES = ['background.png', 'background.jpg', 'background.jpeg', 'background.webp', 'background.svg'];
const TROPHY_CANDIDATES = [
  'trophy.png',
  'trophy.jpg',
  'trophy.jpeg',
  'trophy.webp',
  'trophy.svg',
  'cup.png',
  'cup.jpg',
  'cup.jpeg',
  'cup.webp',
  'cup.svg',
];

function findFirstAsset(candidates: string[]): string | null {
  for (const filename of candidates) {
    const full = path.join(CUSTOM_ASSET_DIR, filename);
    if (fs.existsSync(full)) {
      return `/assets/custom/${filename}`;
    }
  }
  return null;
}

async function bootstrap() {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(
    cors({
      origin: allowedOrigins.includes('*') ? true : allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/custom-assets', (_req, res) => {
    res.json({
      backgroundUrl: findFirstAsset(BG_CANDIDATES),
      trophyUrl: findFirstAsset(TROPHY_CANDIDATES),
    });
  });

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins.includes('*') ? true : allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 10000,
  });

  registerSockets(io);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Couplay server running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
