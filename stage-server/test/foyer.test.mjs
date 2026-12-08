import test from 'node:test';
import assert from 'node:assert/strict';

import { loadConfig } from '../src/config.js';
import { InMemoryStorage } from '../src/storage.js';
import { RoomEngine } from '../src/room-engine.js';
import { foyerDay, hashPin, nameKey, PIN_MAX_FAILS } from '../src/foyer.js';

/* The foyer: visitor sign-in + optional PIN, the guestbook, the all-day board and the AI Shield. */

function makeRoom({ verdictFor } = {}) {
  let now = Date.UTC(2026, 11, 17, 19, 0, 0); // a Thursday evening in Vancouver
  const moderator = async (sub) => {
    const verdict = verdictFor ? verdictFor(sub) : 'allow';
    return {
      verdict,
      tier: verdict === 'allow' && sub.kind !== 'username' ? 'gold' : null,
      score: verdict === 'allow' ? 2 : null,
      receipt: { model: 'mock', modelDisplayName: 'Bison 1', latencyMs: 140, minHoldMs: 0, pAllow: verdict === 'allow' ? 0.97 : 0.1, error: false }
    };
  };
  const config = loadConfig({ AI_PROVIDER: 'mock', MODERATION_BATCH_SIZE: '1', MIN_MODERATION_HOLD_MS: '0' });
  const room = new RoomEngine({
    config,
    storage: new InMemoryStorage({ now: () => now }),
    moderator,
    now: () => now,
    scheduleTimer: (ms, fn) => setTimeout(fn, 0),
    clearTimer: (h) => clearTimeout(h)
  });
  return { room, advance: (ms) => { now += ms; }, now: () => now };
}

function sock(id, role) {
  const sent = [];
  return { id, role, sent, send(raw) { sent.push(JSON.parse(raw)); }, close() {}, last(type) { return [...sent].reverse().find((m) => m.type === type); } };
}

async function say(room, socket, msg) {
  await room.handleMessage(socket, JSON.stringify(msg));
}

test('a foyer laptop is welcomed with the board, the AI Shield and the wishes (no device ids)', async () => {
  const { room } = makeRoom();
  room.storage.upsertWish({ id: 'w1', userId: 'dev_phone_123', username: 'Kim', text: 'a sled', city: 'Vancouver, Canada', lat: 49.28, lon: -123.12, tier: 'silver' });
  const a = sock('f1', 'foyer');
  room.addFoyer(a, 'laptop-1');
  const hello = a.last('foyer_welcome');
  assert.ok(hello);
  assert.equal(hello.day, '2026-12-17');
  assert.equal(hello.shield.screened, 0);
  assert.equal(hello.wishes.length, 1);
  assert.equal(hello.wishes[0].userId, undefined);
  assert.equal(hello.wishes[0].source, 'stage');
  room.dispose();
});

test('sign in with a new name: moderated once, optional PIN locks it, wrong PINs lock out', async () => {
  const { room, advance } = makeRoom();
  const a = sock('f1', 'foyer');
  const b = sock('f2', 'foyer');
  room.addFoyer(a, 'laptop-1');
  room.addFoyer(b, 'laptop-2');

  await say(room, a, { type: 'visitor_sign_in', requestId: 'r1', username: 'Snow  Queen', pin: '4821' });
  assert.equal(a.last('moderation_pending').kind, 'username');
  const ok = a.last('visitor_result');
  assert.equal(ok.ok, true);
  assert.equal(ok.name, 'Snow Queen');
  assert.equal(ok.hasPin, true);
  assert.match(ok.token, /^[0-9a-f]{48}$/);

  // the stored visitor never holds the PIN itself
  const stored = room.storage.kvGet(`visitor:${nameKey('snow queen')}`);
  assert.notEqual(stored.pinHash, '4821');
  assert.equal(stored.pinHash, await hashPin('4821', stored.pinSalt));

  // another laptop: the name now needs the PIN
  await say(room, b, { type: 'visitor_sign_in', requestId: 'r2', username: 'snow queen' });
  assert.equal(b.last('visitor_result').code, 'pin_required');
  for (let i = 0; i < PIN_MAX_FAILS; i++) await say(room, b, { type: 'visitor_sign_in', requestId: `x${i}`, username: 'snow queen', pin: '0000' });
  assert.equal(b.last('visitor_result').code, 'wrong_pin');
  await say(room, b, { type: 'visitor_sign_in', requestId: 'r3', username: 'snow queen', pin: '4821' });
  assert.equal(b.last('visitor_result').code, 'locked');
  advance(11 * 60_000);
  await say(room, b, { type: 'visitor_sign_in', requestId: 'r4', username: 'snow queen', pin: '4821' });
  assert.equal(b.last('visitor_result').ok, true);

  // resume and sign out
  const token = b.last('visitor_result').token;
  await say(room, b, { type: 'visitor_resume', token });
  assert.equal(b.last('visitor_result').resumed, true);
  await say(room, b, { type: 'visitor_sign_out', token });
  await say(room, b, { type: 'visitor_resume', token });
  assert.equal(b.last('visitor_result').code, 'signed_out');

  // a PIN must be exactly four digits
  await say(room, a, { type: 'visitor_sign_in', requestId: 'r5', username: 'Pip', pin: 'hunter2' });
  assert.equal(a.last('visitor_result').code, 'bad_pin');
  room.dispose();
});

test('a rejected name is refused without banning the shared laptop', async () => {
  const { room } = makeRoom({ verdictFor: (s) => (s.username === 'rude name' ? 'ban' : 'allow') });
  const a = sock('f1', 'foyer');
  room.addFoyer(a, 'laptop-1');
  await say(room, a, { type: 'visitor_sign_in', requestId: 'r1', username: 'rude name' });
  assert.equal(a.last('visitor_result').code, 'name_blocked');
  assert.equal(room.storage.isBanned('laptop-1'), false);
  await say(room, a, { type: 'visitor_sign_in', requestId: 'r2', username: 'Next Kid' });
  assert.equal(a.last('visitor_result').ok, true);
  assert.equal(room.foyer.shield().screened, 2);
  assert.equal(room.foyer.shield().blocked, 1);
  room.dispose();
});

test('a visitor leaves a wish: moderated, stored with the stage wishes, planted on every screen and the projector', async () => {
  const { room, advance } = makeRoom({ verdictFor: (s) => (s.text === 'asdfgh' ? 'ask_to_change' : 'allow') });
  const a = sock('f1', 'foyer');
  const b = sock('f2', 'foyer');
  const projector = sock('p1', 'presenter');
  room.addFoyer(a, 'laptop-1');
  room.addFoyer(b, 'laptop-2');
  room.addPresenter(projector, { silent: true });

  await say(room, a, { type: 'visitor_sign_in', requestId: 'r1', username: 'Mara' });
  const token = a.last('visitor_result').token;

  await say(room, a, { type: 'foyer_wish', requestId: 'w0', token, text: 'asdfgh', city: 'Vancouver' });
  assert.equal(a.last('foyer_wish_result').code, 'ask_to_change');

  await say(room, a, { type: 'foyer_wish', requestId: 'w1', token, text: 'A telescope so my little brother can see Saturn', city: 'Burnaby' });
  const res = a.last('foyer_wish_result');
  assert.equal(res.ok, true);
  assert.equal(res.wish.username, 'Mara');
  assert.equal(res.wish.city, 'Burnaby, Canada');
  assert.equal(res.wish.source, 'foyer');
  assert.equal(res.wish.tier, 'gold');
  assert.equal(b.last('foyer_wish').wish.id, res.wish.id);
  assert.equal(projector.last('stage:wish').payload.id, res.wish.id);
  assert.equal(room.getWishesSnapshot().wishes.length, 1);

  // edits replace the same wish, with a cooldown and a cap
  await say(room, a, { type: 'foyer_wish', requestId: 'w2', token, text: 'A telescope and a star map', city: 'Burnaby' });
  assert.equal(a.last('foyer_wish_result').code, 'cooldown');
  advance(16_000);
  await say(room, a, { type: 'foyer_wish', requestId: 'w3', token, text: 'A telescope and a star map', city: 'Burnaby' });
  assert.equal(a.last('foyer_wish_result').ok, true);
  assert.equal(room.getWishesSnapshot().wishes.length, 1);

  // signing back in later hands the wish back
  await say(room, b, { type: 'visitor_sign_in', requestId: 'r2', username: 'mara' });
  assert.equal(b.last('visitor_result').wish.text, 'A telescope and a star map');
  room.dispose();
});

test('the all-day Wolf of Wonderville board keeps each visitor\'s best and shares it', async () => {
  const { room, advance, now } = makeRoom();
  const a = sock('f1', 'foyer');
  const b = sock('f2', 'foyer');
  room.addFoyer(a, 'laptop-1');
  room.addFoyer(b, 'laptop-2');
  await say(room, a, { type: 'visitor_sign_in', requestId: 'r1', username: 'Ari' });
  const ta = a.last('visitor_result').token;
  await say(room, b, { type: 'visitor_sign_in', requestId: 'r2', username: 'Bo' });
  const tb = b.last('visitor_result').token;

  await say(room, a, { type: 'wolf_score', token: ta, worth: 12450.5, ret: 0.245 });
  assert.equal(a.last('wolf_result').rank, 1);
  await say(room, b, { type: 'wolf_score', token: tb, worth: 15000 });
  assert.equal(a.last('foyer_board').board.rows[0].name, 'Bo');
  advance(11_000);
  await say(room, a, { type: 'wolf_score', token: ta, worth: 9000 });
  assert.equal(a.last('wolf_result').improved, false);
  advance(11_000);
  await say(room, a, { type: 'wolf_score', token: ta, worth: 999999999 });
  assert.equal(a.last('wolf_result').code, 'bad_score');
  await say(room, a, { type: 'wolf_score', token: 'nope', worth: 100 });
  assert.equal(a.last('wolf_result').code, 'signed_out');

  const board = room.foyer.board(foyerDay(now()));
  assert.deepEqual(board.rows.map((r) => r.name), ['Bo', 'Ari']);
  room.dispose();
});

test('the in-memory key/value store survives a snapshot round trip', () => {
  const s = new InMemoryStorage();
  s.kvSet('visitor:a', { name: 'A' });
  s.kvSet('gone', 1);
  s.kvSet('gone', null);
  const t = new InMemoryStorage();
  t.importSnapshot(JSON.parse(JSON.stringify(s.exportSnapshot())));
  assert.deepEqual(t.kvGet('visitor:a'), { name: 'A' });
  assert.equal(t.kvGet('gone'), null);
});
