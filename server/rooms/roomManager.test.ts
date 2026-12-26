import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { EMPTY_ROOM_HOLD_MS, RECONNECT_GRACE_MS } from '../../shared/constants';
import { roomManager } from './roomManager';

test('empty room outlives the reconnect grace, then expires', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { code } = roomManager.createRoom('A', 'sA', 'A');
  roomManager.markDisconnected('sA', () => {});

  mock.timers.tick(RECONNECT_GRACE_MS * 2);
  assert.ok(roomManager.getRoom(code), 'host switching apps must not kill the room');

  mock.timers.tick(EMPTY_ROOM_HOLD_MS);
  assert.equal(roomManager.getRoom(code), undefined);
  mock.timers.reset();
});

test('an absent player still loses the seat after the grace when a partner is present', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { code } = roomManager.createRoom('A', 'sA', 'A');
  roomManager.markDisconnected('sA', () => {});
  roomManager.joinOrReconnectRoom(code, 'B', 'sB', 'B');

  mock.timers.tick(RECONNECT_GRACE_MS);
  assert.deepEqual(roomManager.getRoom(code)?.players.map((p) => [p.id, p.role]), [['B', 'host']]);
  mock.timers.reset();
});
