# Couple Play – Patch

## Changes

1. **Server-side config validation**
   - `room:updateConfig`, `caro:start`, `quickEyes:start`, and rematch config payloads now validate object shape, allowed keys, enum values, integer ranges, and grid capacity before applying state changes.
   - Invalid or unknown config fields are rejected without mutating the room.
2. **Clock synchronization**
   - All `room:state` broadcasts go through `emitRoomState`, which refreshes `serverNow` immediately before broadcasting active Caro/Quick Eyes state.
3. **Rematch authorization/state**
   - Caro and Quick Eyes rematches require the requesting player to be host, two players to be present, and the room to be `finished`.
   - Initial `:start` events are accepted only while the room is `waiting`.
   - Caro result-screen rematch and board-size controls are shown only to the host.
4. **Production start dependency**
   - `tsx` moved from `devDependencies` to `dependencies` in `package.json` and the Bun lockfile.

## Files

- `package.json`
- `bun.lock`
- `server/rooms/roomManager.ts`
- `server/sockets/registerSockets.ts`
- `server/sockets/caro.socket.ts`
- `server/sockets/quickEyes.socket.ts`
- `server/sockets/planeShooter.socket.ts`
- `server/sockets/socketUtils.ts` (new)
- `src/games/Caro/CaroGame.tsx`

## Validation

TypeScript/TSX transpile syntax checks passed for all modified source files. A full `tsc --noEmit` check could not run because this uploaded project has no installed `node_modules` (`vite/client` type definitions are missing). Install dependencies and run `npm install` / `bun install`, then `npm run lint` and a production deploy build in CI.
