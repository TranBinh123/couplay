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
  .map((o) => o.trim().replace(/\/+$/, '')) // browsers send Origin without a trailing slash
  .filter(Boolean);

const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets');
const CUSTOM_ASSET_DIR = path.resolve(PUBLIC_ASSETS_DIR, 'custom');

const DESKTOP_BG_CANDIDATES = [
  'background.png',
  'background.jpg',
  'background.jpeg',
  'background.webp',
  'background.svg',
];

const MOBILE_BG_CANDIDATES = [
  'mobile_background.png',
  'mobile_background.jpg',
  'mobile_background.jpeg',
  'mobile_background.webp',
  'mobile_background.svg',
];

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

function findAsset(candidates: string[]): string | null {
  const dirs: Array<{ dir: string; urlPrefix: string }> = [
    { dir: PUBLIC_ASSETS_DIR, urlPrefix: '/assets' },
    { dir: CUSTOM_ASSET_DIR, urlPrefix: '/assets/custom' },
  ];

  for (const { dir, urlPrefix } of dirs) {
    for (const filename of candidates) {
      const full = path.join(dir, filename);
      if (fs.existsSync(full)) {
        return `${urlPrefix}/${filename}`;
      }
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
      backgroundUrl: findAsset(DESKTOP_BG_CANDIDATES),
      mobileBackgroundUrl: findAsset(MOBILE_BG_CANDIDATES),
      trophyUrl: findAsset(TROPHY_CANDIDATES),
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

  // Log Engine.IO handshake/transport errors so Render Logs can reveal why
  // a polling or WebSocket connection is rejected (for example, HTTP 403).
  io.engine.on('connection_error', (err) => {
    console.error('[Couplay Engine.IO] connection_error', {
      code: err.code,
      message: err.message,
      context: err.context,
      url: err.req.url,
      origin: err.req.headers.origin,
      transport: err.req.headers['sec-websocket-protocol'] || err.req.headers.upgrade,
    });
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
