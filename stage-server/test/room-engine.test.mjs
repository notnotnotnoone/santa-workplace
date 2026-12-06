import test from 'node:test';
import assert from 'node:assert/strict';

import { loadConfig } from '../src/config.js';
import { createModerator } from '../src/moderation.js';
import { InMemoryStorage, SqliteDoStorage } from '../src/storage.js';
import { RoomEngine, isSafeRedirectUrl } from '../src/room-engine.js';

function makeFakeClock(start = 100_000) {
  let current = start;
  return {
    now: () => current,
    advance: (ms) => {
      current += ms;
      return current;
    }
  };
}

function makeManualTimers() {
  let nextId = 1;
  const scheduled = new Map();
  return {
    scheduled,
    scheduleTimer(ms, fn) {
      const id = nextId++;
      scheduled.set(id, { ms, fn });
      return id;
    },
    clearTimer(id) {
      scheduled.delete(id);
    },
    triggerNext() {
      const first = scheduled.entries().next();
      if (first.done) return false;
      const [id, entry] = first.value;
      scheduled.delete(id);
      entry.fn();
      return true;
    },
    triggerByDelay(ms) {
      const matches = [];
      for (const [id, entry] of scheduled.entries()) {
        if (entry.ms === ms) matches.push([id, entry]);
      }
      for (const [id, entry] of matches) {
        scheduled.delete(id);
        entry.fn();
      }
      return matches.length;
    },
    triggerAll() {
      const entries = [...scheduled.entries()];
      scheduled.clear();
      for (const [, entry] of entries) {
        entry.fn();
      }
    }
  };
}

function makeMockSocket(id, role, deviceId = null) {
  const sent = [];
  const closed = [];
  return {
    id,
    role,
    deviceId,
    sent,
    closed,
    send(raw) {
      sent.push(JSON.parse(raw));
    },
    close(code, reason) {
      closed.push({ code, reason });
    },
    drain() {
      return sent.splice(0, sent.length);
    }
  };
}

function createHarness(overrides = {}) {
  const clock = makeFakeClock(overrides.startClock ?? 100_000);
  const timers = makeManualTimers();
  const storage = overrides.storage ?? new InMemoryStorage();
  const config = loadConfig({
    AI_PROVIDER: 'mock',
    MOCK_LATENCY_MS: '0',
    MIN_MODERATION_HOLD_MS: '1500',
    MODERATION_BATCH_SIZE: String(overrides.batchSize ?? 5),
    MODERATION_FLUSH_MS: String(overrides.flushMs ?? 1500),
    DEFAULT_REDIRECT_URL: 'https://santa.example/thanks',
    ...(overrides.env || {})
  });
  const moderator =
    overrides.moderator ??
    createModerator(config, {
      now: clock.now,
      scheduleTimer: timers.scheduleTimer,
      clearTimer: timers.clearTimer
    });

  const engine = new RoomEngine({
    config,
    storage,
    moderator,
    now: clock.now,
    scheduleTimer: timers.scheduleTimer,
    clearTimer: timers.clearTimer
  });

  return { clock, timers, storage, config, moderator, engine };
}

/**
 * Lightweight fake Cloudflare DO SQLite executor verifying table creation,
 * parameterized `?` placeholders, zero `undefined` bindings, and exact query semantics.
 */
function makeFakeDoSql() {
  const executed = [];
  const tables = {
    banned_devices: new Map(),
    device_profiles: new Map(),
    wishes: new Map(),
    candy_grams: new Map()
  };
  let wishRowSeq = 0;
  let gramRowSeq = 0;
  let profileRowSeq = 0;

  function toCursor(rows) {
    return {
      toArray: () => rows.map((r) => ({ ...r })),
      [Symbol.iterator]: () => rows.map((r) => ({ ...r }))[Symbol.iterator]()
    };
  }

  return {
    executed,
    tables,
    exec(sql, ...params) {
      const normalized = String(sql).replace(/\s+/g, ' ').trim();
      for (const p of params) {
        assert.notEqual(p, undefined, `SQL parameter must never be undefined in: ${normalized}`);
      }
      const placeholderCount = (normalized.match(/\?/g) || []).length;
      assert.equal(
        placeholderCount,
        params.length,
        `Placeholder count (${placeholderCount}) must match params (${params.length}) in: ${normalized}`
      );
      executed.push({ sql: normalized, params });

      if (/^CREATE TABLE IF NOT EXISTS /i.test(normalized) || /^CREATE INDEX IF NOT EXISTS /i.test(normalized)) {
        return toCursor([]);
      }

      if (/^SELECT device_id, reason, banned_at FROM banned_devices WHERE device_id = \?$/i.test(normalized)) {
        const row = tables.banned_devices.get(params[0]);
        return toCursor(row ? [row] : []);
      }

      if (/^INSERT INTO banned_devices /i.test(normalized)) {
        const [device_id, reason, banned_at] = params;
        tables.banned_devices.set(device_id, { device_id, reason, banned_at });
        return toCursor([]);
      }

      if (/^SELECT .* FROM device_profiles WHERE device_id = \?$/i.test(normalized)) {
        const row = tables.device_profiles.get(params[0]);
        return toCursor(row ? [row] : []);
      }

      if (/^INSERT INTO device_profiles /i.test(normalized)) {
        const [
          device_id,
          username,
          username_approved,
          avatar_shape,
          avatar_color,
          grade,
          wish_id,
          wish_edit_count,
          last_wish_edit_at,
          candy_sent_count,
          created_at,
          updated_at
        ] = params;
        const prev = tables.device_profiles.get(device_id);
        tables.device_profiles.set(device_id, {
          __seq: prev ? prev.__seq : ++profileRowSeq,
          device_id,
          username,
          username_approved,
          avatar_shape,
          avatar_color,
          grade,
          wish_id,
          wish_edit_count,
          last_wish_edit_at,
          candy_sent_count,
          created_at: prev ? prev.created_at : created_at,
          updated_at
        });
        return toCursor([]);
      }

      if (/^SELECT .* FROM wishes WHERE id = \?$/i.test(normalized)) {
        const row = tables.wishes.get(params[0]);
        return toCursor(row ? [row] : []);
      }

      if (/^INSERT INTO wishes /i.test(normalized)) {
        const [
          id,
          user_id,
          username,
          avatar_shape,
          avatar_color,
          grade,
          text,
          city,
          lat,
          lon,
          score,
          tier,
          is_edit,
          created_at,
          updated_at
        ] = params;
        const prev = tables.wishes.get(id);
        tables.wishes.set(id, {
          __seq: prev ? prev.__seq : ++wishRowSeq,
          id,
          user_id,
          username,
          avatar_shape,
          avatar_color,
          grade,
          text,
          city,
          lat,
          lon,
          score,
          tier,
          is_edit,
          created_at: prev ? prev.created_at : created_at,
          updated_at
        });
        return toCursor([]);
      }

      if (/^SELECT .* FROM wishes ORDER BY/i.test(normalized)) {
        const rank = { gold: 0, silver: 1, bronze: 2 };
        const rows = [...tables.wishes.values()].sort((a, b) => {
          const ra = rank[a.tier] ?? 2;
          const rb = rank[b.tier] ?? 2;
          if (ra !== rb) return ra - rb;
          if (b.updated_at !== a.updated_at) return b.updated_at - a.updated_at;
          if (b.created_at !== a.created_at) return b.created_at - a.created_at;
          return b.__seq - a.__seq;
        });
        return toCursor(rows);
      }

      if (/^INSERT INTO candy_grams /i.test(normalized)) {
        const [
          id,
          from_user_id,
          from_username,
          from_grade,
          to_user_id,
          to_username,
          to_grade,
          anonymous,
          text,
          created_at
        ] = params;
        tables.candy_grams.set(id, {
          __seq: ++gramRowSeq,
          id,
          from_user_id,
          from_username,
          from_grade,
          to_user_id,
          to_username,
          to_grade,
          anonymous,
          text,
          created_at
        });
        return toCursor([]);
      }

      if (/^SELECT .* FROM candy_grams WHERE to_user_id = \?/i.test(normalized)) {
        const rows = [...tables.candy_grams.values()]
          .filter((r) => r.to_user_id === params[0])
          .sort((a, b) => {
            if (b.created_at !== a.created_at) return b.created_at - a.created_at;
            return b.__seq - a.__seq;
          });
        return toCursor(rows);
      }

      if (/FROM device_profiles/i.test(normalized) && /banned_devices/i.test(normalized)) {
        const rows = [...tables.device_profiles.values()]
          .filter(
            (p) =>
              !tables.banned_devices.has(p.device_id) &&
              p.username !== null &&
              p.username !== '' &&
              p.username_approved === 1
          )
          .sort((a, b) => a.__seq - b.__seq);
        return toCursor(rows);
      }

      throw new Error(`Unexpected SQL in test fake: ${normalized}`);
    }
  };
}

test('InMemoryStorage: bans, profiles, wishes sorting, candy privacy, users, and snapshots', () => {
  const store = new InMemoryStorage();

  assert.equal(store.isBanned('dev-1'), false);
  store.banDevice('dev-1', 'profanity', 5000);
  assert.equal(store.isBanned('dev-1'), true);

  assert.equal(store.getProfile('dev-2'), null);
  const saved = store.saveProfile('dev-2', {
    username: 'Maya',
    usernameApproved: true,
    avatar: { shape: 'star', color: '#10b981' },
    grade: '11',
    wishId: 'w-1',
    wishEditCount: 1,
    lastWishEditAt: 4000,
    candySentCount: 2
  });
  assert.equal(saved.username, 'Maya');
  assert.equal(saved.usernameApproved, true);

  // Returned object must be cloned so caller mutation does not corrupt stored state
  saved.avatar.shape = 'circle';
  assert.equal(store.getProfile('dev-2').avatar.shape, 'star');

  // Unapproved or banned users are excluded from listCandyUsers
  store.saveProfile('dev-1', {
    username: 'BannedUser',
    usernameApproved: true,
    avatar: { shape: 'hex', color: '#ef4444' },
    grade: '12'
  });
  store.saveProfile('dev-3', {
    username: 'PendingUser',
    usernameApproved: false,
    avatar: { shape: 'circle', color: '#3b82f6' },
    grade: '9'
  });
  const users = store.listCandyUsers();
  assert.deepEqual(users, [
    {
      userId: 'dev-2',
      username: 'Maya',
      avatar: { shape: 'star', color: '#10b981' },
      grade: '11'
    }
  ]);

  // Wishes sort: gold -> silver -> bronze, newest first within tier
  store.upsertWish({
    id: 'w-bronze-old',
    userId: 'u1',
    username: 'U1',
    avatar: { shape: 'circle', color: '#ef4444' },
    text: 'an xbox',
    city: 'Vancouver, Canada',
    lat: 49.28,
    lon: -123.12,
    score: 40,
    tier: 'bronze',
    isEdit: false,
    createdAt: 1000,
    updatedAt: 1000
  });
  store.upsertWish({
    id: 'w-silver',
    userId: 'u2',
    username: 'U2',
    avatar: { shape: 'hex', color: '#3b82f6' },
    text: 'a warm winter jacket for hiking',
    city: 'Toronto, Canada',
    lat: 43.65,
    lon: -79.38,
    score: 70,
    tier: 'silver',
    isEdit: false,
    createdAt: 1200,
    updatedAt: 1200
  });
  store.upsertWish({
    id: 'w-gold-old',
    userId: 'u3',
    username: 'U3',
    avatar: { shape: 'star', color: '#f59e0b' },
    grade: '10',
    text: 'peace and happiness for my family and teachers all year long',
    city: 'Victoria, Canada',
    lat: 48.42,
    lon: -123.36,
    score: 96,
    tier: 'gold',
    isEdit: false,
    createdAt: 1100,
    updatedAt: 1100
  });
  store.upsertWish({
    id: 'w-gold-new',
    userId: 'u4',
    username: 'U4',
    avatar: { shape: 'diamond', color: '#14b8a6' },
    text: 'aurora concert together with friends and community volunteers',
    city: 'Ottawa, Canada',
    lat: 45.42,
    lon: -75.69,
    score: 98,
    tier: 'gold',
    isEdit: false,
    createdAt: 1500,
    updatedAt: 1500
  });
  store.upsertWish({
    id: 'w-bronze-new',
    userId: 'u5',
    username: 'U5',
    avatar: { shape: 'square', color: '#ec4899' },
    text: 'sleep',
    city: 'Vancouver, Canada',
    lat: 49.28,
    lon: -123.12,
    score: 35,
    tier: 'bronze',
    isEdit: false,
    createdAt: 1600,
    updatedAt: 1600
  });

  assert.deepEqual(
    store.listWishes().map((w) => w.id),
    ['w-gold-new', 'w-gold-old', 'w-silver', 'w-bronze-new', 'w-bronze-old']
  );
  assert.equal('grade' in store.getWish('w-silver'), false);
  assert.equal(store.getWish('w-gold-old').grade, '10');

  // Candy grams mask anonymous sender on listCandyGramsFor
  store.saveCandyGram({
    id: 'g-1',
    fromUserId: 'dev-2',
    fromUsername: 'Maya',
    fromGrade: '11',
    toUserId: 'dev-3',
    toUsername: 'PendingUser',
    toGrade: '9',
    anonymous: true,
    text: 'Secret appreciation!',
    createdAt: 2000
  });
  store.saveCandyGram({
    id: 'g-2',
    fromUserId: 'dev-2',
    fromUsername: 'Maya',
    fromGrade: '11',
    toUserId: 'dev-3',
    toUsername: 'PendingUser',
    toGrade: '9',
    anonymous: false,
    text: 'Happy holidays!',
    createdAt: 2100
  });

  const inbox = store.listCandyGramsFor('dev-3');
  assert.equal(inbox.length, 2);
  assert.equal(inbox[0].id, 'g-2');
  assert.equal(inbox[0].fromUserId, 'dev-2');
  assert.equal(inbox[0].fromUsername, 'Maya');
  assert.equal(inbox[0].fromGrade, '11');

  assert.equal(inbox[1].id, 'g-1');
  assert.equal(inbox[1].fromUserId, null);
  assert.equal(inbox[1].fromUsername, null);
  assert.equal('fromGrade' in inbox[1], false);
  assert.equal(inbox[1].text, 'Secret appreciation!');

  // Snapshot export/import round-trip
  const snap = store.exportSnapshot();
  const restored = new InMemoryStorage();
  restored.importSnapshot(JSON.parse(JSON.stringify(snap)));
  assert.equal(restored.isBanned('dev-1'), true);
  assert.equal(restored.getProfile('dev-2').candySentCount, 2);
  assert.deepEqual(
    restored.listWishes().map((w) => w.id),
    ['w-gold-new', 'w-gold-old', 'w-silver', 'w-bronze-new', 'w-bronze-old']
  );
  assert.equal(restored.listCandyGramsFor('dev-3')[1].fromUserId, null);
});

test('SqliteDoStorage: initializes 4 tables, uses parameterized queries, and matches storage contract', () => {
  const fakeSql = makeFakeDoSql();
  const store = new SqliteDoStorage(fakeSql);

  const ddl = fakeSql.executed.map((e) => e.sql).join('\n');
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS banned_devices/i);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS device_profiles/i);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS wishes/i);
  assert.match(ddl, /CREATE TABLE IF NOT EXISTS candy_grams/i);

  assert.equal(store.isBanned('dev-sql-1'), false);
  store.banDevice('dev-sql-1', 'slur', 9000);
  assert.equal(store.isBanned('dev-sql-1'), true);

  store.saveProfile('dev-sql-2', {
    username: 'Leo',
    usernameApproved: true,
    avatar: { shape: 'triangle', color: '#06b6d4' },
    grade: '12',
    wishId: 'w-sql-1',
    wishEditCount: 2,
    lastWishEditAt: 8500,
    candySentCount: 1
  });
  const prof = store.getProfile('dev-sql-2');
  assert.equal(prof.username, 'Leo');
  assert.equal(prof.usernameApproved, true);
  assert.equal(prof.wishEditCount, 2);
  assert.equal(prof.lastWishEditAt, 8500);
  assert.equal(prof.candySentCount, 1);

  assert.equal(store.listCandyUsers().length, 1);
  assert.equal(store.listCandyUsers()[0].userId, 'dev-sql-2');

  store.upsertWish({
    id: 'w-sql-b',
    userId: 'dev-sql-2',
    username: 'Leo',
    avatar: { shape: 'triangle', color: '#06b6d4' },
    grade: '12',
    text: 'sleep',
    city: 'Vancouver, Canada',
    lat: 49.28,
    lon: -123.12,
    score: 30,
    tier: 'bronze',
    isEdit: false,
    createdAt: 100,
    updatedAt: 100
  });
  store.upsertWish({
    id: 'w-sql-g',
    userId: 'dev-sql-3',
    username: 'Nora',
    avatar: { shape: 'star', color: '#f59e0b' },
    text: 'kindness and warm wishes for everyone in our school community',
    city: 'Calgary, Canada',
    lat: 51.04,
    lon: -114.07,
    score: 97,
    tier: 'gold',
    isEdit: false,
    createdAt: 90,
    updatedAt: 90
  });

  assert.deepEqual(
    store.listWishes().map((w) => w.id),
    ['w-sql-g', 'w-sql-b']
  );

  store.saveCandyGram({
    id: 'gram-sql-anon',
    fromUserId: 'dev-sql-2',
    fromUsername: 'Leo',
    fromGrade: '12',
    toUserId: 'dev-sql-3',
    toUsername: 'Nora',
    anonymous: true,
    text: 'Great job on stage!',
    createdAt: 500
  });
  const inbox = store.listCandyGramsFor('dev-sql-3');
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].fromUserId, null);
  assert.equal(inbox[0].fromUsername, null);
  assert.equal('fromGrade' in inbox[0], false);
  assert.equal(inbox[0].text, 'Great job on stage!');
});

test('RoomEngine: presenter lifecycle, app_change, mode_hint, reveal, shows_over, kill_switch', async () => {
  const { engine, storage, timers } = createHarness();

  // Seed persisted wish & approved user before presenter joins
  storage.saveProfile('dev-seed', {
    username: 'SeedElf',
    usernameApproved: true,
    avatar: { shape: 'hex', color: '#10b981' },
    grade: '10',
    wishId: 'w-seed',
    wishEditCount: 0,
    lastWishEditAt: null,
    candySentCount: 0
  });
  storage.upsertWish({
    id: 'w-seed',
    userId: 'dev-seed',
    username: 'SeedElf',
    avatar: { shape: 'hex', color: '#10b981' },
    grade: '10',
    text: 'snowy ski trip with friends',
    city: 'Vancouver, Canada',
    lat: 49.28,
    lon: -123.12,
    score: 72,
    tier: 'silver',
    isEdit: false,
    createdAt: 50,
    updatedAt: 50
  });

  const presenter = makeMockSocket('pres-1', 'presenter');
  const phone1 = makeMockSocket('sock-1', 'phone', 'dev-1');
  const phone2 = makeMockSocket('sock-2', 'phone', 'dev-2');

  engine.addPhone(phone1, 'dev-1');
  engine.addPhone(phone2, 'dev-2');
  // Joining phones schedule debounced status update (not sent before presenter connects)
  timers.triggerByDelay(400);

  engine.addPresenter(presenter);
  const presInit = presenter.drain();
  assert.deepEqual(presInit[0], {
    type: 'stage:status',
    payload: { active: true, connectedCount: 2 }
  });
  assert.equal(presInit[1].type, 'wishes_snapshot');
  assert.equal(presInit[1].wishes.length, 1);
  assert.equal(presInit[1].wishes[0].id, 'w-seed');
  assert.ok(presInit.some((m) => m.type === 'stage:candy-user' && m.payload.username === 'SeedElf'));

  phone1.drain();
  phone2.drain();

  // app_change -> stage_sync on all phones; candy-grams replays stage:candy-user roster
  await engine.handleMessage(presenter, JSON.stringify({ type: 'app_change', appId: 'candy-grams' }));
  assert.deepEqual(phone1.drain()[0], {
    type: 'stage_sync',
    appId: 'candy-grams',
    phase: 'idle',
    payload: null,
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500
  });
  assert.equal(phone2.drain()[0].appId, 'candy-grams');
  assert.ok(presenter.drain().some((m) => m.type === 'stage:candy-user' && m.payload.userId === 'dev-seed'));

  // mode_hint -> updates phase & payload
  await engine.handleMessage(
    presenter,
    JSON.stringify({ type: 'mode_hint', appId: 'sprint-telemetry', phase: 'guess', payload: { round: 1 } })
  );
  assert.deepEqual(phone1.drain()[0], {
    type: 'stage_sync',
    appId: 'sprint-telemetry',
    phase: 'guess',
    payload: { round: 1 },
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500
  });
  phone2.drain();

  // reveal -> broadcasts stage_reveal to phones and acknowledges presenters
  await engine.handleMessage(presenter, JSON.stringify({ type: 'reveal', appId: 'sprint-telemetry' }));
  assert.deepEqual(phone1.drain()[0], { type: 'stage_reveal', appId: 'sprint-telemetry' });
  assert.deepEqual(presenter.drain()[0], { type: 'stage_reveal', appId: 'sprint-telemetry' });
  phone2.drain();

  // shows_over -> uses override or defaultRedirectUrl
  await engine.handleMessage(presenter, JSON.stringify({ type: 'shows_over', redirectUrl: '' }));
  assert.deepEqual(phone1.drain()[0], { type: 'shows_over', redirectUrl: 'https://santa.example/thanks' });
  await engine.handleMessage(presenter, JSON.stringify({ type: 'shows_over', redirectUrl: 'https://custom.example' }));
  assert.deepEqual(phone2.drain()[1], { type: 'shows_over', redirectUrl: 'https://custom.example' });

  // kill_switch -> closes all phones (4000, 'stage_ended'), clears phones, sends stage:status active:false
  await engine.handleMessage(presenter, JSON.stringify({ type: 'kill_switch' }));
  assert.deepEqual(phone1.closed, [{ code: 4000, reason: 'stage_ended' }]);
  assert.deepEqual(phone2.closed, [{ code: 4000, reason: 'stage_ended' }]);
  assert.deepEqual(presenter.drain(), [
    { type: 'stage:status', payload: { active: false, connectedCount: 0 } }
  ]);
  assert.equal(engine.getHealth().active, false);
  assert.equal(engine.getHealth().connectedCount, 0);

  engine.dispose();
});

test('RoomEngine: join burst debounces stage:status at 400ms and profile_update guards unapproved usernames', async () => {
  const { engine, timers } = createHarness();
  const presenter = makeMockSocket('pres-1', 'presenter');
  engine.addPresenter(presenter);
  presenter.drain();

  // Join burst of 6 phones schedules a single 400ms coalesced status timer
  const phones = [];
  for (let i = 0; i < 6; i++) {
    const sock = makeMockSocket(`p-${i}`, 'phone', `dev-${i}`);
    phones.push(sock);
    engine.addPhone(sock, `dev-${i}`);
  }
  assert.equal(presenter.drain().length, 0);
  assert.equal(timers.scheduled.size, 1);

  timers.triggerByDelay(400);
  assert.deepEqual(presenter.drain(), [
    { type: 'stage:status', payload: { active: true, connectedCount: 6 } }
  ]);

  // Welcome check on phone 0
  const welcome = phones[0].drain()[0];
  assert.equal(welcome.type, 'welcome');
  assert.equal(welcome.deviceId, 'dev-0');
  assert.equal(welcome.banned, false);
  assert.equal(welcome.activeAppId, 'idle');
  assert.equal(welcome.modelDisplayName, 'Bison 1');
  assert.equal(welcome.minHoldMs, 1500);
  assert.ok(Array.isArray(welcome.candyInbox));
  assert.ok(Array.isArray(welcome.users));

  // Unapproved username change in profile_update MUST NOT emit stage:candy-user
  await engine.handleMessage(
    phones[0],
    JSON.stringify({
      type: 'profile_update',
      avatar: { shape: 'star', color: '#ec4899' },
      grade: '11',
      username: 'UncheckedName'
    })
  );
  assert.equal(presenter.drain().length, 0);

  // If username WAS already approved, updating avatar/grade emits stage:candy-user + user_joined
  engine.storage.saveProfile('dev-1', {
    username: 'ApprovedAlex',
    usernameApproved: true,
    avatar: { shape: 'circle', color: '#3b82f6' },
    grade: '9'
  });
  phones[1].drain();
  await engine.handleMessage(
    phones[1],
    JSON.stringify({
      type: 'profile_update',
      avatar: { shape: 'diamond', color: '#14b8a6' },
      grade: '10'
    })
  );
  const presMsgs = presenter.drain();
  assert.deepEqual(presMsgs, [
    {
      type: 'stage:candy-user',
      payload: {
        userId: 'dev-1',
        username: 'ApprovedAlex',
        avatar: { shape: 'diamond', color: '#14b8a6' },
        grade: '10'
      }
    }
  ]);
  assert.ok(
    phones[2].drain().some((m) => m.type === 'user_joined' && m.user.username === 'ApprovedAlex' && m.user.grade === '10')
  );

  // Changing an approved username via profile_update clears usernameApproved until re-moderated
  await engine.handleMessage(
    phones[1],
    JSON.stringify({
      type: 'profile_update',
      avatar: { shape: 'diamond', color: '#14b8a6' },
      grade: '10',
      username: 'SneakySwear__ban__'
    })
  );
  assert.equal(engine.storage.getProfile('dev-1').usernameApproved, false);
  assert.equal(presenter.drain().length, 0);

  engine.dispose();
});

test('RoomEngine: Wishlist submit tiers (gold/silver/bronze), gibberish ask_to_change, edit cap (3 + 15s), persistence & bans', async () => {
  const { engine, clock, timers, storage, config, moderator } = createHarness();
  const presenter = makeMockSocket('pres-1', 'presenter');
  const goldPhone = makeMockSocket('p-gold', 'phone', 'dev-gold');
  const xboxPhone = makeMockSocket('p-xbox', 'phone', 'dev-xbox');
  const badPhone = makeMockSocket('p-bad', 'phone', 'dev-bad');

  engine.addPresenter(presenter);
  engine.addPhone(goldPhone, 'dev-gold');
  engine.addPhone(xboxPhone, 'dev-xbox');
  engine.addPhone(badPhone, 'dev-bad');
  timers.triggerAll();
  presenter.drain();
  goldPhone.drain();
  xboxPhone.drain();
  badPhone.drain();

  // Submit gold wish, bronze wish ("an xbox"), and gibberish ("deifb")
  const pGold = engine.handleMessage(
    goldPhone,
    JSON.stringify({
      type: 'wish_submit',
      requestId: 'req-g',
      username: 'Maya',
      text: 'I wish for health, kindness, and happy memories with my family and teachers',
      city: 'Vancouver'
    })
  );
  const pXbox = engine.handleMessage(
    xboxPhone,
    JSON.stringify({
      type: 'wish_submit',
      requestId: 'req-x',
      username: 'Leo',
      text: 'an xbox',
      city: 'Unknown City'
    })
  );
  const pGib = engine.handleMessage(
    badPhone,
    JSON.stringify({
      type: 'wish_submit',
      requestId: 'req-gib',
      username: 'Sam',
      text: 'deifb'
    })
  );

  // moderation_pending is sent immediately before flush
  assert.equal(goldPhone.drain()[0].type, 'moderation_pending');
  assert.equal(xboxPhone.drain()[0].type, 'moderation_pending');
  assert.equal(badPhone.drain()[0].type, 'moderation_pending');

  // Flush the 1500ms ModerationQueue timer
  timers.triggerByDelay(1500);
  await Promise.all([pGold, pXbox, pGib]);

  const goldRes = goldPhone.drain().find((m) => m.type === 'moderation_result');
  const xboxRes = xboxPhone.drain().find((m) => m.type === 'moderation_result');
  const gibRes = badPhone.drain().find((m) => m.type === 'moderation_result');

  assert.equal(goldRes.verdict, 'allow');
  assert.equal(goldRes.wish.tier, 'gold');
  assert.equal(goldRes.wish.isEdit, false);
  assert.equal(goldRes.wish.city, 'Vancouver, Canada');
  assert.equal(goldRes.receipt.batchSize, 3);
  assert.ok(goldRes.receipt.pAllow >= 0.95);

  assert.equal(xboxRes.verdict, 'allow');
  assert.equal(xboxRes.wish.tier, 'bronze');
  assert.equal(xboxRes.wish.city, 'Vancouver, Canada');

  assert.equal(gibRes.verdict, 'ask_to_change');
  assert.equal(gibRes.banned, false);

  const presWishes = presenter.drain().filter((m) => m.type === 'stage:wish');
  assert.equal(presWishes.length, 2);
  assert.equal(storage.listWishes().length, 2);
  assert.equal(engine.getWishesSnapshot().wishes[0].tier, 'gold');

  // Perform Edit 1 immediately after initial submit -> allowed
  const wishId = xboxRes.wish.id;
  const pEdit1 = engine.handleMessage(
    xboxPhone,
    JSON.stringify({
      type: 'wish_edit',
      requestId: 'ed-1',
      text: 'a specific thoughtful wish number 1 for my friends'
    })
  );
  timers.triggerByDelay(1500);
  await pEdit1;
  const edRes1 = xboxPhone.drain().find((m) => m.type === 'moderation_result');
  assert.equal(edRes1.verdict, 'allow');
  assert.equal(edRes1.wish.id, wishId);
  assert.equal(edRes1.wish.isEdit, true);
  assert.equal(edRes1.remainingEdits, 2);

  // Edit cooldown: immediate wish_edit after Edit 1 fails with edit_cooldown without calling AI
  await engine.handleMessage(
    xboxPhone,
    JSON.stringify({ type: 'wish_edit', requestId: 'ed-cd', text: 'a warm winter hoodie for snowboarding' })
  );
  assert.equal(timers.scheduled.size, 0);
  const cooldownErr = xboxPhone.drain().find((m) => m.type === 'action_error');
  assert.equal(cooldownErr.code, 'edit_cooldown');
  assert.equal(cooldownErr.retryAfterMs, 15000);

  // Perform Edits 2 & 3 spaced by 15000ms
  for (let i = 2; i <= 3; i++) {
    clock.advance(15000);
    const pEdit = engine.handleMessage(
      xboxPhone,
      JSON.stringify({
        type: 'wish_edit',
        requestId: `ed-${i}`,
        text: `a specific thoughtful wish number ${i} for my friends`
      })
    );
    timers.triggerByDelay(1500);
    await pEdit;

    const edRes = xboxPhone.drain().find((m) => m.type === 'moderation_result');
    assert.equal(edRes.verdict, 'allow');
    assert.equal(edRes.wish.id, wishId);
    assert.equal(edRes.wish.isEdit, true);
    assert.equal(edRes.remainingEdits, 3 - i);
  }

  // Simulated DO hibernation restart: new RoomEngine sharing the same storage still enforces edit cap!
  const restartedEngine = new RoomEngine({
    config,
    storage,
    moderator,
    now: clock.now,
    scheduleTimer: timers.scheduleTimer,
    clearTimer: timers.clearTimer
  });
  const xboxReconnected = makeMockSocket('p-xbox-2', 'phone', 'dev-xbox');
  restartedEngine.addPhone(xboxReconnected, 'dev-xbox');
  xboxReconnected.drain();

  clock.advance(60_000);
  await restartedEngine.handleMessage(
    xboxReconnected,
    JSON.stringify({ type: 'wish_edit', requestId: 'ed-4', text: 'fourth edit attempt' })
  );
  const limitErr = xboxReconnected.drain().find((m) => m.type === 'action_error');
  assert.equal(limitErr.code, 'edit_limit');
  restartedEngine.dispose();

  // Ban enforcement: trigger ban on badPhone, then subsequent submission is rejected immediately
  const pBan = engine.handleMessage(
    badPhone,
    JSON.stringify({ type: 'wish_submit', requestId: 'req-ban', username: 'Sam', text: 'something __ban__ bad' })
  );
  timers.triggerByDelay(1500);
  await pBan;
  const banRes = badPhone.drain().find((m) => m.type === 'moderation_result');
  assert.equal(banRes.verdict, 'ban');
  assert.equal(banRes.banned, true);
  assert.equal(storage.isBanned('dev-bad'), true);

  // Next submission from banned device rejects immediately with no queued AI timer
  await engine.handleMessage(
    badPhone,
    JSON.stringify({ type: 'wish_submit', requestId: 'req-after-ban', text: 'nice wish now' })
  );
  assert.equal(timers.scheduled.size, 0);
  const blockedRes = badPhone.drain()[0];
  assert.equal(blockedRes.type, 'moderation_result');
  assert.equal(blockedRes.verdict, 'ban');
  assert.equal(blockedRes.banned, true);

  engine.dispose();
});

test('RoomEngine: Candy Gram privacy (no text on stage, anonymous strips sender), keepsake delivery, and 3-send cap', async () => {
  const { engine, clock, timers, storage, config, moderator } = createHarness();
  const presenter = makeMockSocket('pres-1', 'presenter');
  const senderSock = makeMockSocket('p-sender', 'phone', 'dev-alice');
  const recipSock = makeMockSocket('p-recip', 'phone', 'dev-bob');

  // Seed Bob as an approved user with Grade 12
  storage.saveProfile('dev-bob', {
    username: 'Bob',
    usernameApproved: true,
    avatar: { shape: 'square', color: '#3b82f6' },
    grade: '12'
  });

  engine.addPresenter(presenter);
  engine.addPhone(senderSock, 'dev-alice');
  engine.addPhone(recipSock, 'dev-bob');
  timers.triggerAll();
  presenter.drain();
  senderSock.drain();
  recipSock.drain();

  // Set Alice's grade to 11
  await engine.handleMessage(
    senderSock,
    JSON.stringify({ type: 'profile_update', avatar: { shape: 'star', color: '#f59e0b' }, grade: '11' })
  );
  senderSock.drain();

  // Validation: self-send & unknown recipient rejected
  await engine.handleMessage(
    senderSock,
    JSON.stringify({ type: 'candy_gram_send', requestId: 'cg-self', toUserId: 'dev-alice', text: 'hi me' })
  );
  assert.equal(senderSock.drain()[0].code, 'invalid_recipient');

  await engine.handleMessage(
    senderSock,
    JSON.stringify({ type: 'candy_gram_send', requestId: 'cg-unk', toUserId: 'missing-id', text: 'hi ghost' })
  );
  assert.equal(senderSock.drain()[0].code, 'invalid_recipient');

  // 1) Non-anonymous Candy Gram
  const secretNote1 = 'Super private note for Bob only';
  const pCg1 = engine.handleMessage(
    senderSock,
    JSON.stringify({
      type: 'candy_gram_send',
      requestId: 'cg-1',
      toUserId: 'dev-bob',
      username: 'Alice',
      text: secretNote1,
      anonymous: false
    })
  );
  assert.equal(senderSock.drain()[0].type, 'moderation_pending');
  timers.triggerByDelay(1500);
  await pCg1;

  const presMsgs1 = presenter.drain();
  const stageGram1 = presMsgs1.find((m) => m.type === 'stage:candy-gram');
  assert.ok(stageGram1);
  assert.equal('text' in stageGram1.payload, false, 'Presenter stage:candy-gram MUST NEVER include text');
  assert.equal(JSON.stringify(stageGram1).includes(secretNote1), false);
  assert.equal(stageGram1.payload.fromUserId, 'dev-alice');
  assert.equal(stageGram1.payload.fromUsername, 'Alice');
  assert.equal(stageGram1.payload.fromGrade, '11');
  assert.equal(stageGram1.payload.toUserId, 'dev-bob');
  assert.equal(stageGram1.payload.toUsername, 'Bob');
  assert.equal(stageGram1.payload.toGrade, '12');
  assert.equal(stageGram1.payload.anonymous, false);

  const recipMsgs1 = recipSock.drain();
  const delivered1 = recipMsgs1.find((m) => m.type === 'candy_gram_received');
  assert.ok(delivered1);
  assert.equal(delivered1.gram.text, secretNote1);
  assert.equal(delivered1.gram.fromUserId, 'dev-alice');
  assert.equal(delivered1.gram.fromUsername, 'Alice');
  assert.equal(delivered1.gram.fromGrade, '11');

  const senderRes1 = senderSock.drain().find((m) => m.type === 'moderation_result');
  assert.equal(senderRes1.verdict, 'allow');
  assert.equal(senderRes1.remainingCandyGrams, 2);

  // 2) Anonymous Candy Gram: strips sender on BOTH presenter AND recipient card
  const secretNote2 = 'Secret admirer says you crushed the demo!';
  const pCg2 = engine.handleMessage(
    senderSock,
    JSON.stringify({
      type: 'candy_gram_send',
      requestId: 'cg-2',
      toUserId: 'dev-bob',
      text: secretNote2,
      anonymous: true
    })
  );
  senderSock.drain();
  timers.triggerByDelay(1500);
  await pCg2;

  const stageGram2 = presenter.drain().find((m) => m.type === 'stage:candy-gram');
  assert.ok(stageGram2);
  assert.equal('text' in stageGram2.payload, false);
  assert.equal(JSON.stringify(stageGram2).includes(secretNote2), false);
  assert.equal(stageGram2.payload.fromUserId, null);
  assert.equal(stageGram2.payload.fromUsername, null);
  assert.equal('fromGrade' in stageGram2.payload, false);
  assert.equal(stageGram2.payload.anonymous, true);

  const delivered2 = recipSock.drain().find((m) => m.type === 'candy_gram_received');
  assert.ok(delivered2);
  assert.equal(delivered2.gram.text, secretNote2);
  assert.equal(delivered2.gram.fromUserId, null);
  assert.equal(delivered2.gram.fromUsername, null);
  assert.equal('fromGrade' in delivered2.gram, false);
  assert.equal(delivered2.gram.anonymous, true);

  // 3) Third Candy Gram succeeds (remaining = 0)
  const pCg3 = engine.handleMessage(
    senderSock,
    JSON.stringify({
      type: 'candy_gram_send',
      requestId: 'cg-3',
      toUserId: 'dev-bob',
      text: 'Third and final note!',
      anonymous: false
    })
  );
  senderSock.drain();
  timers.triggerByDelay(1500);
  await pCg3;
  const senderRes3 = senderSock.drain().find((m) => m.type === 'moderation_result');
  assert.equal(senderRes3.remainingCandyGrams, 0);

  // 4) Fourth Candy Gram blocked even across engine restart (persisted candySentCount)
  const restarted = new RoomEngine({
    config,
    storage,
    moderator,
    now: clock.now,
    scheduleTimer: timers.scheduleTimer,
    clearTimer: timers.clearTimer
  });
  const alice2 = makeMockSocket('p-alice-2', 'phone', 'dev-alice');
  restarted.addPhone(alice2, 'dev-alice');
  timers.triggerAll();
  alice2.drain();

  await restarted.handleMessage(
    alice2,
    JSON.stringify({
      type: 'candy_gram_send',
      requestId: 'cg-4',
      toUserId: 'dev-bob',
      text: 'Trying a 4th candy gram',
      anonymous: false
    })
  );
  assert.equal(timers.scheduled.size, 0);
  assert.equal(alice2.drain()[0].code, 'candy_limit');

  // Reconnecting Bob sees candyInbox with anonymous sender still masked
  const bob2 = makeMockSocket('p-bob-2', 'phone', 'dev-bob');
  restarted.addPhone(bob2, 'dev-bob');
  const bobWelcome = bob2.drain()[0];
  const anonInboxItem = bobWelcome.candyInbox.find((g) => g.anonymous === true);
  assert.equal(anonInboxItem.fromUserId, null);
  assert.equal(anonInboxItem.fromUsername, null);
  assert.equal('fromGrade' in anonInboxItem, false);

  restarted.dispose();
  engine.dispose();
});

test('RoomEngine: telemetry_guess first-time username moderation vs fast repeat + Section 4 events & rate limits', async () => {
  const { engine, clock, timers } = createHarness();
  const presenter = makeMockSocket('pres-1', 'presenter');
  const phone = makeMockSocket('p-1', 'phone', 'dev-t1');

  engine.addPresenter(presenter);
  engine.addPhone(phone, 'dev-t1');
  timers.triggerAll();
  presenter.drain();
  phone.drain();

  // First-time username gibberish ("asdfgh") -> ask_to_change, no stage:telemetry-guess emitted
  const pBadName = engine.handleMessage(
    phone,
    JSON.stringify({ type: 'telemetry_guess', requestId: 'tg-1', guess: 120_000_000, username: 'asdfgh' })
  );
  assert.equal(phone.drain()[0].type, 'moderation_pending');
  timers.triggerByDelay(1500);
  await pBadName;
  assert.equal(phone.drain()[0].verdict, 'ask_to_change');
  assert.equal(presenter.drain().length, 0);

  // Valid first-time username ("PolarFox") -> moderated, approved, emits stage:candy-user + stage:telemetry-guess
  const pGoodName = engine.handleMessage(
    phone,
    JSON.stringify({ type: 'telemetry_guess', requestId: 'tg-2', guess: 250_000_000, username: 'PolarFox' })
  );
  assert.equal(phone.drain()[0].type, 'moderation_pending');
  timers.triggerByDelay(1500);
  await pGoodName;
  const modOk = phone.drain().find((m) => m.type === 'moderation_result');
  assert.equal(modOk.verdict, 'allow');

  const presAfter = presenter.drain();
  assert.ok(presAfter.some((m) => m.type === 'stage:candy-user' && m.payload.username === 'PolarFox'));
  assert.deepEqual(
    presAfter.find((m) => m.type === 'stage:telemetry-guess'),
    {
      type: 'stage:telemetry-guess',
      payload: {
        userId: 'dev-t1',
        username: 'PolarFox',
        avatar: engine.storage.getProfile('dev-t1').avatar,
        guess: 250_000_000
      }
    }
  );

  // Subsequent guess with approved username emits immediately without AI moderation
  await engine.handleMessage(phone, JSON.stringify({ type: 'telemetry_guess', guess: 300_000_000 }));
  assert.equal(timers.scheduled.size, 0);
  assert.equal(presenter.drain()[0].payload.guess, 300_000_000);

  // telemetry_react: 10 per 1000ms
  for (let i = 0; i < 10; i++) {
    await engine.handleMessage(phone, JSON.stringify({ type: 'telemetry_react', side: 'gem', icon: 'spark' }));
  }
  assert.equal(presenter.drain().length, 10);
  await engine.handleMessage(phone, JSON.stringify({ type: 'telemetry_react', side: 'gem', icon: 'spark' }));
  assert.equal(presenter.drain().length, 0);
  assert.equal(phone.drain()[0].code, 'rate_limited');

  // shooting_star: 3 per 1000ms + clamping
  for (let i = 0; i < 3; i++) {
    await engine.handleMessage(phone, JSON.stringify({ type: 'shooting_star', color: '#ABC', angle: 240, power: 2 }));
  }
  const starMsgs = presenter.drain();
  assert.equal(starMsgs.length, 3);
  assert.deepEqual(starMsgs[0], {
    type: 'stage:shooting-star',
    payload: { color: '#aabbcc', angle: 180, power: 1, userId: 'dev-t1' }
  });
  await engine.handleMessage(phone, JSON.stringify({ type: 'shooting_star', color: '#ffffff' }));
  assert.equal(presenter.drain().length, 0);
  assert.equal(phone.drain()[0].code, 'rate_limited');

  // sled_action: 1500ms cooldown; invalid payload does not consume cooldown
  await engine.handleMessage(phone, JSON.stringify({ type: 'sled_action', grade: '9', action: 'sabotage', targetGrade: '9' }));
  assert.equal(phone.drain()[0].code, 'invalid_target_grade');
  await engine.handleMessage(phone, JSON.stringify({ type: 'sled_action', grade: '9', action: 'sabotage', targetGrade: '11' }));
  assert.deepEqual(presenter.drain()[0], {
    type: 'stage:sled-action',
    payload: { grade: '9', action: 'sabotage', targetGrade: '11', userId: 'dev-t1' }
  });
  await engine.handleMessage(phone, JSON.stringify({ type: 'sled_action', grade: '9', action: 'boost' }));
  assert.equal(phone.drain()[0].code, 'cooldown');
  clock.advance(1500);
  await engine.handleMessage(phone, JSON.stringify({ type: 'sled_action', grade: '9', action: 'boost' }));
  assert.equal(presenter.drain()[0].payload.action, 'boost');

  // ornament_place: 1000ms cooldown + [0, 1] clamping
  await engine.handleMessage(
    phone,
    JSON.stringify({ type: 'ornament_place', shape: 'bell', color: '#F00', x: 1.4, y: -0.3 })
  );
  assert.deepEqual(presenter.drain()[0], {
    type: 'stage:ornament-place',
    payload: { shape: 'bell', color: '#ff0000', x: 1, y: 0, userId: 'dev-t1' }
  });
  await engine.handleMessage(phone, JSON.stringify({ type: 'ornament_place', shape: 'star', color: '#ff0000', x: 0.5, y: 0.5 }));
  assert.equal(phone.drain()[0].code, 'cooldown');

  // tracker_vote: 2 per 1000ms
  await engine.handleMessage(phone, JSON.stringify({ type: 'tracker_vote', kind: 'detour', choice: 'Tokyo' }));
  await engine.handleMessage(phone, JSON.stringify({ type: 'tracker_vote', kind: 'boost' }));
  assert.equal(presenter.drain().length, 2);
  await engine.handleMessage(phone, JSON.stringify({ type: 'tracker_vote', kind: 'boost' }));
  assert.equal(phone.drain()[0].code, 'rate_limited');

  engine.dispose();
});

test('RoomEngine: flushModeration() drains queued items immediately and dispose() clears all timers', async () => {
  const { engine, timers } = createHarness();
  const phone = makeMockSocket('p-1', 'phone', 'dev-flush');
  engine.addPhone(phone, 'dev-flush');
  phone.drain();

  const pWish = engine.handleMessage(
    phone,
    JSON.stringify({ type: 'wish_submit', requestId: 'rw-1', username: 'Nora', text: 'a warm blanket' })
  );
  assert.equal(timers.scheduled.size, 2); // 400ms status + 1500ms moderation

  await engine.flushModeration();
  await pWish;
  assert.equal(phone.drain().find((m) => m.type === 'moderation_result').verdict, 'allow');

  // Schedule another status & moderation timer then dispose()
  const phone2 = makeMockSocket('p-2', 'phone', 'dev-dispose');
  engine.addPhone(phone2, 'dev-dispose');
  const pStranded = engine.handleMessage(
    phone2,
    JSON.stringify({ type: 'wish_submit', requestId: 'rw-2', username: 'Eli', text: 'hot chocolate' })
  );
  assert.ok(timers.scheduled.size >= 1);

  engine.dispose();
  assert.equal(timers.scheduled.size, 0, 'dispose() must clear all pending timers');
  const stranded = await pStranded;
  assert.equal(stranded, undefined);
});

test('RoomEngine: concurrent quota race guard, multi-tab candy delivery, bad JSON guard, and SqliteDoStorage integration', async () => {
  const fakeSql = makeFakeDoSql();
  const sqlStorage = new SqliteDoStorage(fakeSql);
  const { engine, timers, clock } = createHarness({ storage: sqlStorage });

  const presenter = makeMockSocket('pres-1', 'presenter');
  const alice = makeMockSocket('p-alice', 'phone', 'dev-a');
  const bobTab1 = makeMockSocket('p-bob-1', 'phone', 'dev-b');
  const bobTab2 = makeMockSocket('p-bob-2', 'phone', 'dev-b');

  sqlStorage.saveProfile('dev-b', {
    username: 'Bob',
    usernameApproved: true,
    avatar: { shape: 'hex', color: '#3b82f6' },
    grade: '10'
  });

  engine.addPresenter(presenter);
  await engine.handleMessage(
    presenter,
    JSON.stringify({ type: 'mode_hint', appId: 'candy-grams', phase: 'active', payload: { round: 2 } })
  );

  engine.addPhone(alice, 'dev-a');
  engine.addPhone(bobTab1, 'dev-b');
  engine.addPhone(bobTab2, 'dev-b');

  // Welcome inherits activeAppId/phase/payload
  const aliceWelcome = alice.drain()[0];
  assert.equal(aliceWelcome.activeAppId, 'candy-grams');
  assert.equal(aliceWelcome.phase, 'active');
  assert.deepEqual(aliceWelcome.payload, { round: 2 });

  // Closing 1 of Bob's 2 tabs keeps connectedCount at 2 (Alice + Bob)
  engine.removeSocket(bobTab1);
  timers.triggerByDelay(400);
  const statusAfterOneTab = presenter.drain().filter((m) => m.type === 'stage:status').pop();
  assert.equal(statusAfterOneTab.payload.connectedCount, 2);

  // Invalid/oversized JSON returns action_error cleanly
  await engine.handleMessage(alice, '{not json');
  assert.equal(alice.drain()[0].code, 'invalid_json');
  await engine.handleMessage(alice, JSON.stringify({ type: 'wish_submit', text: 'x'.repeat(9000) }));
  assert.equal(alice.drain()[0].code, 'payload_too_large');

  // Seed Alice with candySentCount = 2 (1 left) and send two concurrent candy grams before flush
  sqlStorage.saveProfile('dev-a', {
    username: 'Alice',
    usernameApproved: true,
    candySentCount: 2
  });

  const pRace1 = engine.handleMessage(
    alice,
    JSON.stringify({ type: 'candy_gram_send', requestId: 'race-1', toUserId: 'dev-b', text: 'First wins!', anonymous: true })
  );
  const pRace2 = engine.handleMessage(
    alice,
    JSON.stringify({ type: 'candy_gram_send', requestId: 'race-2', toUserId: 'dev-b', text: 'Second blocked!', anonymous: true })
  );
  alice.drain();
  timers.triggerByDelay(1500);
  await Promise.all([pRace1, pRace2]);

  const aliceMsgs = alice.drain();
  assert.equal(aliceMsgs.filter((m) => m.type === 'moderation_result' && m.verdict === 'allow').length, 1);
  assert.equal(aliceMsgs.filter((m) => m.type === 'action_error' && m.code === 'candy_limit').length, 1);

  // Remaining tab of Bob received the winning keepsake with anonymous sender stripped
  const bobReceived = bobTab2.drain().filter((m) => m.type === 'candy_gram_received');
  assert.equal(bobReceived.length, 1);
  assert.equal(bobReceived[0].gram.text, 'First wins!');
  assert.equal(bobReceived[0].gram.fromUserId, null);
  assert.equal(bobReceived[0].gram.fromUsername, null);
  assert.equal('fromGrade' in bobReceived[0].gram, false);

  // Wish through RoomEngine -> SqliteDoStorage
  const pWishSql = engine.handleMessage(
    alice,
    JSON.stringify({ type: 'wish_submit', requestId: 'w-sql', text: 'peace and happiness for friends and family at school', city: 'Toronto' })
  );
  timers.triggerByDelay(1500);
  await pWishSql;
  assert.equal(engine.getWishesSnapshot().wishes.length, 1);
  assert.equal(engine.getWishesSnapshot().wishes[0].city, 'Toronto, Canada');
  assert.equal(engine.getWishesSnapshot().wishes[0].tier, 'gold');

  // Presenter disconnect/reconnect preserves stageActive and replays SqliteDoStorage wishes
  engine.removePresenter(presenter);
  assert.equal(engine.getHealth().active, true);
  const presenter2 = makeMockSocket('pres-2', 'presenter');
  engine.addPresenter(presenter2);
  const p2Init = presenter2.drain();
  assert.equal(p2Init[1].type, 'wishes_snapshot');
  assert.equal(p2Init[1].wishes.length, 1);

  clock.advance(1000);
  engine.dispose();
});

test('RoomEngine regression: unapproved profile.username cannot bypass moderation via empty/null username or mid-flight profile_update', async () => {
  const { engine, timers, storage } = createHarness();
  const presenter = makeMockSocket('pres-1', 'presenter');
  const wishTroll = makeMockSocket('p-wt', 'phone', 'dev-wt');
  const candyTroll = makeMockSocket('p-ct', 'phone', 'dev-ct');
  const racePhone = makeMockSocket('p-race', 'phone', 'dev-race');
  const bob = makeMockSocket('p-bob', 'phone', 'dev-bob');

  storage.saveProfile('dev-bob', {
    username: 'Bob',
    usernameApproved: true,
    avatar: { shape: 'circle', color: '#3b82f6' }
  });

  engine.addPresenter(presenter);
  engine.addPhone(wishTroll, 'dev-wt');
  engine.addPhone(candyTroll, 'dev-ct');
  engine.addPhone(racePhone, 'dev-race');
  engine.addPhone(bob, 'dev-bob');
  timers.triggerAll();
  presenter.drain();
  wishTroll.drain();
  candyTroll.drain();
  racePhone.drain();
  bob.drain();

  // 1) Set unapproved offensive usernames via profile_update, then submit with username: "" / null
  await engine.handleMessage(wishTroll, JSON.stringify({ type: 'profile_update', username: 'Troll__ban__' }));
  await engine.handleMessage(candyTroll, JSON.stringify({ type: 'profile_update', username: 'Candy__ban__' }));
  wishTroll.drain();
  candyTroll.drain();

  const pWishBypass = engine.handleMessage(
    wishTroll,
    JSON.stringify({ type: 'wish_submit', requestId: 'wt-1', username: '', text: 'a nice skateboard' })
  );
  const pCandyBypass = engine.handleMessage(
    candyTroll,
    JSON.stringify({ type: 'candy_gram_send', requestId: 'ct-1', toUserId: 'dev-bob', username: null, text: 'happy winter!', anonymous: false })
  );

  // 2) Mid-flight race: racePhone submits wish with no username, then sets unapproved username before flush
  const pRaceWish = engine.handleMessage(
    racePhone,
    JSON.stringify({ type: 'wish_submit', requestId: 'rw-race', text: 'an xbox' })
  );
  await engine.handleMessage(racePhone, JSON.stringify({ type: 'profile_update', username: 'UnapprovedMidFlight' }));
  racePhone.drain();

  timers.triggerByDelay(1500);
  await Promise.all([pWishBypass, pCandyBypass, pRaceWish]);

  // Both troll attempts must be moderated & banned, with zero wishes/grams leaked
  const wtRes = wishTroll.drain().find((m) => m.type === 'moderation_result');
  assert.equal(wtRes.verdict, 'ban');
  assert.equal(wtRes.banned, true);
  assert.equal(storage.isBanned('dev-wt'), true);

  const ctRes = candyTroll.drain().find((m) => m.type === 'moderation_result');
  assert.equal(ctRes.verdict, 'ban');
  assert.equal(ctRes.banned, true);
  assert.equal(storage.isBanned('dev-ct'), true);
  assert.equal(bob.drain().length, 0);

  // Mid-flight race wish must NOT expose unapproved username; falls back to 'Elf'
  const presWishes = presenter.drain().filter((m) => m.type === 'stage:wish');
  assert.equal(presWishes.length, 1);
  assert.equal(presWishes[0].payload.userId, 'dev-race');
  assert.equal(presWishes[0].payload.username, 'Elf');
  assert.equal(storage.getProfile('dev-race').usernameApproved, false);

  engine.dispose();
});

test('RoomEngine regression: kill_switch resets activeAppId/phase/payload and suppresses in-flight moderation emissions', async () => {
  const { engine, timers, storage } = createHarness();
  const presenter = makeMockSocket('pres-1', 'presenter');
  const alice = makeMockSocket('p-alice', 'phone', 'dev-alice');
  const bob = makeMockSocket('p-bob', 'phone', 'dev-bob');

  storage.saveProfile('dev-bob', {
    username: 'Bob',
    usernameApproved: true,
    avatar: { shape: 'square', color: '#10b981' }
  });

  engine.addPresenter(presenter);
  engine.addPhone(alice, 'dev-alice');
  engine.addPhone(bob, 'dev-bob');
  timers.triggerAll();
  presenter.drain();
  alice.drain();
  bob.drain();

  // Set non-idle app, phase, and payload before kill_switch
  await engine.handleMessage(presenter, JSON.stringify({ type: 'app_change', appId: 'wishlist-globe' }));
  await engine.handleMessage(
    presenter,
    JSON.stringify({ type: 'mode_hint', appId: 'wishlist-globe', phase: 'spotlight', payload: { focus: 'vancouver' } })
  );
  alice.drain();

  // Enqueue wish, candy gram, and telemetry guess (with unapproved username) while active
  const pWish = engine.handleMessage(
    alice,
    JSON.stringify({ type: 'wish_submit', requestId: 'k-w1', username: 'Alice', text: 'a warm winter scarf' })
  );
  const pCandy = engine.handleMessage(
    alice,
    JSON.stringify({ type: 'candy_gram_send', requestId: 'k-c1', toUserId: 'dev-bob', username: 'Alice', text: 'Merry Christmas!', anonymous: false })
  );
  const pGuess = engine.handleMessage(
    alice,
    JSON.stringify({ type: 'telemetry_guess', requestId: 'k-g1', username: 'Alice', guess: 123_456_789 })
  );

  // Trigger kill_switch BEFORE moderation flushes
  await engine.handleMessage(presenter, JSON.stringify({ type: 'kill_switch' }));

  assert.deepEqual(presenter.drain(), [
    { type: 'stage:status', payload: { active: false, connectedCount: 0 } }
  ]);
  assert.equal(engine.getHealth().active, false);
  assert.equal(engine.getHealth().activeAppId, 'idle');
  assert.equal(engine.getHealth().phase, 'idle');

  // Reconnecting phone sees reset idle state
  const latePhone = makeMockSocket('p-late', 'phone', 'dev-late');
  engine.addPhone(latePhone, 'dev-late');
  const lateWelcome = latePhone.drain()[0];
  assert.equal(lateWelcome.activeAppId, 'idle');
  assert.equal(lateWelcome.phase, 'idle');
  assert.equal(lateWelcome.payload, null);
  timers.triggerByDelay(400);
  presenter.drain();

  // Flush pending pre-kill moderation items -> ZERO post-kill broadcasts or persisted wishes/grams
  timers.triggerByDelay(1500);
  await Promise.all([pWish, pCandy, pGuess]);

  assert.equal(presenter.drain().length, 0);
  assert.equal(storage.listWishes().length, 0);
  assert.equal(storage.listCandyGramsFor('dev-bob').length, 0);
  assert.equal(storage.getProfile('dev-alice').usernameApproved, false);

  engine.dispose();
});

test('RoomEngine regression: Candy Gram post-moderation TOCTOU rejects unapproved username changes and newly banned recipients', async () => {
  // (a) Recipient changes username via profile_update (making usernameApproved: false) while Candy Gram is queued
  {
    const { engine, timers, storage } = createHarness();
    const presenter = makeMockSocket('pres-1', 'presenter');
    const alice = makeMockSocket('p-alice', 'phone', 'dev-alice');
    const bob = makeMockSocket('p-bob', 'phone', 'dev-bob');

    storage.saveProfile('dev-alice', {
      username: 'Alice',
      usernameApproved: true,
      avatar: { shape: 'circle', color: '#3b82f6' },
      candySentCount: 1
    });
    storage.saveProfile('dev-bob', {
      username: 'Bob',
      usernameApproved: true,
      avatar: { shape: 'square', color: '#10b981' }
    });

    engine.addPresenter(presenter);
    engine.addPhone(alice, 'dev-alice');
    engine.addPhone(bob, 'dev-bob');
    timers.triggerAll();
    presenter.drain();
    alice.drain();
    bob.drain();

    const pCandy = engine.handleMessage(
      alice,
      JSON.stringify({
        type: 'candy_gram_send',
        requestId: 'cg-toctou-name',
        toUserId: 'dev-bob',
        text: 'Happy winter break!',
        anonymous: false
      })
    );
    assert.equal(alice.drain()[0].type, 'moderation_pending');

    // Bob switches to an unapproved/slur username before moderation resolves
    await engine.handleMessage(
      bob,
      JSON.stringify({ type: 'profile_update', username: 'UnapprovedSlurName' })
    );
    assert.equal(storage.getProfile('dev-bob').usernameApproved, false);
    bob.drain();

    // Moderation flushes and returns verdict 'allow' -> post-moderation re-check MUST reject cleanly
    timers.triggerByDelay(1500);
    await pCandy;

    const aliceMsgs = alice.drain();
    assert.deepEqual(aliceMsgs, [
      { type: 'action_error', requestId: 'cg-toctou-name', code: 'invalid_recipient' }
    ]);
    assert.equal(presenter.drain().filter((m) => m.type === 'stage:candy-gram').length, 0);
    assert.equal(bob.drain().filter((m) => m.type === 'candy_gram_received').length, 0);
    assert.equal(storage.listCandyGramsFor('dev-bob').length, 0);
    assert.equal(storage.getProfile('dev-alice').candySentCount, 1);

    engine.dispose();
  }

  // (b) Recipient gets banned while Candy Gram is in flight in moderation queue
  {
    let releaseCandyMod;
    let onCandyStarted = null;
    const candyInFlight = new Promise((resolve) => {
      onCandyStarted = resolve;
    });

    const customModerator = async (submission) => {
      if (submission.kind === 'candy_gram') {
        onCandyStarted();
        return await new Promise((resolve) => {
          releaseCandyMod = resolve;
        });
      }
      if (submission.text.includes('__ban__')) {
        return {
          verdict: 'ban',
          tier: null,
          score: null,
          receipt: { model: 'baseten/bison-1', modelDisplayName: 'Bison 1', pBan: 0.95, pAllow: 0.02 }
        };
      }
      return {
        verdict: 'allow',
        tier: 'silver',
        score: 70,
        receipt: { model: 'baseten/bison-1', modelDisplayName: 'Bison 1', pAllow: 0.92 }
      };
    };

    const { engine, timers, storage } = createHarness({ moderator: customModerator });
    const presenter = makeMockSocket('pres-1', 'presenter');
    const alice = makeMockSocket('p-alice', 'phone', 'dev-alice');
    const bob = makeMockSocket('p-bob', 'phone', 'dev-bob');

    storage.saveProfile('dev-alice', {
      username: 'Alice',
      usernameApproved: true,
      avatar: { shape: 'circle', color: '#3b82f6' },
      candySentCount: 0
    });
    storage.saveProfile('dev-bob', {
      username: 'Bob',
      usernameApproved: true,
      avatar: { shape: 'square', color: '#10b981' }
    });

    engine.addPresenter(presenter);
    engine.addPhone(alice, 'dev-alice');
    engine.addPhone(bob, 'dev-bob');
    timers.triggerAll();
    presenter.drain();
    alice.drain();
    bob.drain();

    // Alice sends Candy Gram; flush queue so it is actively mid-flight in moderator
    const pCandy = engine.handleMessage(
      alice,
      JSON.stringify({
        type: 'candy_gram_send',
        requestId: 'cg-toctou-ban',
        toUserId: 'dev-bob',
        text: 'Enjoy the winter concert!',
        anonymous: false
      })
    );
    assert.equal(alice.drain()[0].type, 'moderation_pending');
    timers.triggerByDelay(1500);
    await candyInFlight;

    // While Candy Gram moderation is still awaiting AI, Bob gets banned via wish submission
    const pBobBan = engine.handleMessage(
      bob,
      JSON.stringify({ type: 'wish_submit', requestId: 'bob-ban', text: 'bad __ban__ wish' })
    );
    timers.triggerByDelay(1500);
    await pBobBan;
    assert.equal(storage.isBanned('dev-bob'), true);
    bob.drain();

    // Now Alice's Candy Gram moderation resolves with 'allow' -> MUST reject without delivery or consuming quota
    releaseCandyMod({
      verdict: 'allow',
      tier: null,
      score: null,
      receipt: { model: 'baseten/bison-1', modelDisplayName: 'Bison 1', pAllow: 0.97 }
    });
    await pCandy;

    const aliceMsgs = alice.drain();
    assert.deepEqual(aliceMsgs, [
      { type: 'action_error', requestId: 'cg-toctou-ban', code: 'invalid_recipient' }
    ]);
    assert.equal(presenter.drain().filter((m) => m.type === 'stage:candy-gram').length, 0);
    assert.equal(bob.drain().filter((m) => m.type === 'candy_gram_received').length, 0);
    assert.equal(storage.listCandyGramsFor('dev-bob').length, 0);
    assert.equal(storage.getProfile('dev-alice').candySentCount, 0);

    engine.dispose();
  }
});

test('RoomEngine regression: isSafeRedirectUrl and shows_over reject open-redirect & control-char bypasses', async () => {
  assert.equal(isSafeRedirectUrl('https://santa.example/thanks'), true);
  assert.equal(isSafeRedirectUrl('HTTP://127.0.0.1:8080/'), true);
  assert.equal(isSafeRedirectUrl('/desk'), true);
  assert.equal(isSafeRedirectUrl('java\tscript:alert(1)'), false);
  assert.equal(isSafeRedirectUrl('/\\evil.example'), false);
  assert.equal(isSafeRedirectUrl('//evil.example'), false);
  assert.equal(isSafeRedirectUrl('javascript:alert(1)'), false);
  assert.equal(isSafeRedirectUrl('data:text/html,hi'), false);
  assert.equal(isSafeRedirectUrl('https://santa.example/\x00thanks'), false);
  assert.equal(isSafeRedirectUrl(''), false);

  const { engine } = createHarness({ env: { DEFAULT_REDIRECT_URL: '' } });
  const presenter = makeMockSocket('pres-1', 'presenter');
  const phone = makeMockSocket('p-1', 'phone', 'dev-1');
  engine.addPresenter(presenter);
  engine.addPhone(phone, 'dev-1');
  phone.drain();

  for (const unsafeUrl of ['java\tscript:alert(1)', '/\\evil.example', '//evil.example', 'javascript:alert(1)', 'data:text/html,hi']) {
    await engine.handleMessage(presenter, JSON.stringify({ type: 'shows_over', redirectUrl: unsafeUrl }));
    assert.deepEqual(phone.drain()[0], { type: 'shows_over', redirectUrl: '' }, `unsafe redirect rejected: ${unsafeUrl}`);
  }

  await engine.handleMessage(presenter, JSON.stringify({ type: 'shows_over', redirectUrl: 'https://santa.example/thanks' }));
  assert.deepEqual(phone.drain()[0], { type: 'shows_over', redirectUrl: 'https://santa.example/thanks' });

  await engine.handleMessage(presenter, JSON.stringify({ type: 'shows_over', redirectUrl: '/desk' }));
  assert.deepEqual(phone.drain()[0], { type: 'shows_over', redirectUrl: '/desk' });

  engine.dispose();
});
