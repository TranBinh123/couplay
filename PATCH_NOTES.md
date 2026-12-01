# Couple Play – Priority Patch + Result Overlay

Patch-only archive. Extract at the repository root and overwrite matching files.

## Included fixes

1. **Server-side config validation and whitelisting**
   - Validates allowed keys and values for room, Caro, and Quick Eyes configuration.
   - Rejects invalid payloads before mutating room state.
   - Validates config supplied to game start and rematch handlers.
2. **Server clock synchronization**
   - Centralizes `room:state` broadcasts through `emitRoomState()` and refreshes `serverNow` immediately before each broadcast.
3. **Rematch authorization and state checks**
   - Caro and Quick Eyes rematch require the host, two players, and `room.status === 'finished'`.
   - Initial game start requires host, two players, and `room.status === 'waiting'`.
   - Result-screen rematch and Caro board-size controls are hidden from guests; Quick Eyes rematch is also host-only in the UI.
4. **Production dependency**
   - Moves `tsx` from `devDependencies` to `dependencies` and updates `bun.lock`.
5. **Result popup layout**
   - Caro and Quick Eyes result panels now render as a fixed, centered overlay (`position: fixed`) above the game.
   - The overlay does not take up document flow space, so the board and play area do not shift downward when a match ends.

## Files

- `PATCH_NOTES.md`
- `package.json`
- `bun.lock`
- `server/rooms/roomManager.ts`
- `server/sockets/registerSockets.ts`
- `server/sockets/caro.socket.ts`
- `server/sockets/quickEyes.socket.ts`
- `server/sockets/planeShooter.socket.ts`
- `server/sockets/socketUtils.ts` (new)
- `src/games/Caro/CaroGame.tsx`
- `src/games/QuickEyes/QuickEyesGame.tsx`

## Validation notes

- The patch was compared against the uploaded `Couple-Play.zip` source.
- TypeScript transpile/syntax checks are run on all modified TS/TSX files.
- A full dependency-backed typecheck/build was not run in this environment because the uploaded project does not include `node_modules`.
