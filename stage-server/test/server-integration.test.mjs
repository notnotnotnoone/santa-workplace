import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { startLocalServer } from '../src/local-dev-server.mjs';
import { StageRoomController } from '../src/stage-room-controller.js';
import { handleWorkerFetch } from '../src/worker-router.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_DIR = path.resolve(__dirname, '../src');

function createWsClient(url) {
  const ws = new WebSocket(url);
  const queue = [];
  const waiters = [];
  let closedInfo = null;
  const closeWaiters = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    for (let i = 0; i < waiters.length; i++) {
      const w = waiters[i];
      if (!w.predicate || w.predicate(msg)) {
        waiters.splice(i, 1);
        w.resolve(msg);
        return;
      }
    }
    queue.push(msg);
  });

  ws.addEventListener('close', (ev) => {
    closedInfo = { code: ev.code, reason: ev.reason };
    while (closeWaiters.length > 0) {
      closeWaiters.shift().resolve(closedInfo);
    }
  });

  const ready = new Promise((resolve, reject) => {
    const cleanup = () => {
      ws.removeEventListener('open', onOpen);
      ws.removeEventListener('error', onError);
      ws.removeEventListener('close', onClose);
    };
    const onOpen = () => {
      cleanup();
      resolve();
    };
    const onError = (ev) => {
      cleanup();
      reject(ev?.error || new Error('WebSocket error before open'));
    };
    const onClose = (ev) => {
      cleanup();
      reject(new Error(`WebSocket closed before open (${ev.code})`));
    };
    ws.addEventListener('open', onOpen);
    ws.addEventListener('error', onError);
    ws.addEventListener('close', onClose);
  });
  ready.catch(() => {});

  function nextMessage(predicate = null, timeoutMs = 4000) {
    for (let i = 0; i < queue.length; i++) {
      if (!predicate || predicate(queue[i])) {
        return Promise.resolve(queue.splice(i, 1)[0]);
      }
    }
    return new Promise((resolve, reject) => {
      const entry = {
        predicate,
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        }
      };
      const timer = setTimeout(() => {
        const idx = waiters.indexOf(entry);
        if (idx !== -1) waiters.splice(idx, 1);
        reject(new Error(`Timed out waiting for WS message; queued=${JSON.stringify(queue)}`));
      }, timeoutMs);
      waiters.push(entry);
    });
  }

  function waitForClose(timeoutMs = 4000) {
    if (closedInfo) return Promise.resolve(closedInfo);
    return new Promise((resolve, reject) => {
      const entry = {
        resolve: (info) => {
          clearTimeout(timer);
          resolve(info);
        }
      };
      const timer = setTimeout(() => {
        const idx = closeWaiters.indexOf(entry);
        if (idx !== -1) closeWaiters.splice(idx, 1);
        reject(new Error('Timed out waiting for WS close'));
      }, timeoutMs);
      closeWaiters.push(entry);
    });
  }

  return {
    ws,
    ready,
    nextMessage,
    waitForClose,
    sendJson(obj) {
      ws.send(JSON.stringify(obj));
    },
    async closeAndWait() {
      if (ws.readyState === WebSocket.CLOSED) return closedInfo;
      ws.close();
      return waitForClose();
    },
    drain() {
      return queue.splice(0, queue.length);
    }
  };
}

function makeFakeDoSql() {
  const tables = {
    banned_devices: new Map(),
    device_profiles: new Map(),
    wishes: new Map(),
    candy_grams: new Map(),
    stage_room_state: new Map()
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
    tables,
    exec(sql, ...params) {
      const normalized = String(sql).replace(/\s+/g, ' ').trim();
      for (const p of params) {
        assert.notEqual(p, undefined, `SQL parameter must never be undefined in: ${normalized}`);
      }
      const placeholderCount = (normalized.match(/\?/g) || []).length;
      assert.equal(placeholderCount, params.length);

      if (/^CREATE TABLE IF NOT EXISTS /i.test(normalized) || /^CREATE INDEX IF NOT EXISTS /i.test(normalized)) {
        return toCursor([]);
      }

      if (/^SELECT .* FROM stage_room_state WHERE id = 1$/i.test(normalized)) {
        const row = tables.stage_room_state.get(1);
        return toCursor(row ? [row] : []);
      }

      if (/^INSERT INTO stage_room_state /i.test(normalized)) {
        const [stage_active, active_app_id, active_phase, active_payload] = params;
        tables.stage_room_state.set(1, {
          id: 1,
          stage_active,
          active_app_id,
          active_phase,
          active_payload
        });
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

function makeFakeDoContext(sql) {
  const accepted = [];
  const alarms = [];
  let deletedAlarmCount = 0;

  return {
    accepted,
    alarms,
    get deletedAlarmCount() {
      return deletedAlarmCount;
    },
    storage: {
      sql,
      async setAlarm(ts) {
        alarms.push(ts);
      },
      async deleteAlarm() {
        deletedAlarmCount += 1;
      }
    },
    acceptWebSocket(ws, tags) {
      ws._tags = tags;
      accepted.push(ws);
    },
    getWebSockets() {
      return accepted.filter((ws) => ws.readyState === 1);
    }
  };
}

function makeFakeWebSocketPair() {
  const makeSide = () => {
    let attachment = null;
    const sent = [];
    const side = {
      readyState: 1,
      sent,
      closed: null,
      send(raw) {
        sent.push(JSON.parse(raw));
      },
      close(code, reason) {
        side.readyState = 3;
        side.closed = { code, reason };
      },
      serializeAttachment(val) {
        attachment = JSON.parse(JSON.stringify(val));
      },
      deserializeAttachment() {
        return attachment ? JSON.parse(JSON.stringify(attachment)) : null;
      },
      drain() {
        return sent.splice(0, sent.length);
      }
    };
    return side;
  };
  return [makeSide(), makeSide()];
}

test('Cloudflare Workers modules contain zero Node-only imports', () => {
  const portableFiles = [
    'config.js',
    'protocol.js',
    'rate-limit.js',
    'moderation.js',
    'moderation-queue.js',
    'storage.js',
    'room-engine.js',
    'remote-assets.js',
    'http-utils.js',
    'stage-room-controller.js',
    'stage-room-do.js',
    'worker-router.js',
    'worker.js'
  ];

  const forbiddenImportRe = /\bfrom\s+['"](?:node:[^'"]+|fs|path|http|https|net|tls|crypto|os|ws|url)['"]/;
  for (const file of portableFiles) {
    const content = fs.readFileSync(path.join(SRC_DIR, file), 'utf8');
    assert.equal(
      forbiddenImportRe.test(content),
      false,
      `${file} must not contain Node-only imports`
    );
  }
});

test('local-dev-server: presenter auth, static & app remote routes, path traversal guards, and CORS', async () => {
  const srv = await startLocalServer({
    port: 0,
    aiProvider: 'mock',
    mockLatencyMs: 15,
    adminToken: 'test-secret',
    env: { MODERATION_FLUSH_MS: '60' }
  });

  try {
    // CORS preflight
    const preflight = await fetch(`${srv.url}/api/wishes`, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), '*');

    // Static phone shell placeholders
    const htmlRes = await fetch(`${srv.url}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(htmlRes.headers.get('content-type') || '', /text\/html/);
    assert.match(await htmlRes.text(), /stage-remote-root/);

    const jsRes = await fetch(`${srv.url}/shell.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type') || '', /javascript/);

    const cssRes = await fetch(`${srv.url}/shell.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get('content-type') || '', /text\/css/);

    // Real app remote asset serving from parent repo apps/
    const appJsRes = await fetch(`${srv.url}/apps/sprint-telemetry/remote.js`);
    assert.equal(appJsRes.status, 200);
    assert.match(appJsRes.headers.get('content-type') || '', /javascript/);
    assert.match(await appJsRes.text(), /__NOEL_REMOTES/);

    const appCssRes = await fetch(`${srv.url}/apps/sprint-telemetry/remote.css`);
    assert.equal(appCssRes.status, 200);
    assert.match(appCssRes.headers.get('content-type') || '', /text\/css/);

    // Path traversal & invalid app IDs must fail cleanly
    for (const badPath of [
      '/apps/../stage-server/package.json',
      '/apps/%2e%2e/remote.js',
      '/apps/%2E%2E%2Fstage-server/package.json',
      '//evil.example/apps/sprint-telemetry/remote.js',
      '/apps/InvalidUpper/remote.js',
      '/apps/sprint-telemetry/app.js',
      '/apps/123-bad/remote.js'
    ]) {
      const badRes = await fetch(`${srv.url}${badPath}`);
      assert.ok(badRes.status === 400 || badRes.status === 404, `Expected 400/404 for ${badPath}, got ${badRes.status}`);
    }

    // Presenter HTTP auth rejections (missing & wrong token)
    const missingTokenHttp = await fetch(`${srv.url}/ws?role=presenter`);
    assert.equal(missingTokenHttp.status, 401);

    const wrongTokenHttp = await fetch(`${srv.url}/ws?role=presenter&token=wrong`);
    assert.equal(wrongTokenHttp.status, 401);

    const phoneNonUpgrade = await fetch(`${srv.url}/ws?role=phone`);
    assert.equal(phoneNonUpgrade.status, 426);

    // Presenter WebSocket auth rejections
    const badPresMissing = createWsClient(`${srv.wsUrl}?role=presenter`);
    await assert.rejects(badPresMissing.ready);

    const badPresWrong = createWsClient(`${srv.wsUrl}?role=presenter&token=wrong-token`);
    await assert.rejects(badPresWrong.ready);

    // Valid presenter auth succeeds and receives initial replay
    const presenter = createWsClient(`${srv.wsUrl}?role=presenter&token=test-secret`);
    await presenter.ready;

    const statusMsg = await presenter.nextMessage((m) => m.type === 'stage:status');
    assert.deepEqual(statusMsg.payload, { active: true, connectedCount: 0 });

    const wishesSnap = await presenter.nextMessage((m) => m.type === 'wishes_snapshot');
    assert.deepEqual(wishesSnap.wishes, []);

    const candySnap = await presenter.nextMessage((m) => m.type === 'candy_users_snapshot');
    assert.deepEqual(candySnap.users, []);

    await presenter.closeAndWait();
  } finally {
    await srv.close();
  }
});

test('local-dev-server: end-to-end wishlist, XSS-safe /api/wishes.js, candy grams, shows_over, and kill_switch', async () => {
  const srv = await startLocalServer({
    port: 0,
    aiProvider: 'mock',
    mockLatencyMs: 20,
    adminToken: 'test-secret',
    env: { MODERATION_FLUSH_MS: '60', MIN_MODERATION_HOLD_MS: '1500' }
  });

  try {
    const presenter = createWsClient(`${srv.wsUrl}?role=presenter&token=test-secret`);
    await presenter.ready;
    await presenter.nextMessage((m) => m.type === 'candy_users_snapshot');
    presenter.drain();

    const phone1 = createWsClient(`${srv.wsUrl}?role=phone&deviceId=dev-maya`);
    await phone1.ready;
    const welcome1 = await phone1.nextMessage((m) => m.type === 'welcome');
    assert.equal(welcome1.deviceId, 'dev-maya');
    assert.equal(welcome1.banned, false);
    assert.equal(welcome1.modelDisplayName, 'Bison 1');
    assert.equal(welcome1.minHoldMs, 1500);

    // Presenter syncs app to wishlist-globe
    presenter.sendJson({ type: 'app_change', appId: 'wishlist-globe' });
    const sync1 = await phone1.nextMessage((m) => m.type === 'stage_sync');
    assert.equal(sync1.appId, 'wishlist-globe');

    // Phone 1 submits a wish containing </script> to verify /api/wishes.js XSS escaping
    phone1.sendJson({
      type: 'wish_submit',
      requestId: 'req-w1',
      username: 'Maya',
      text: 'Peace for friends </script><script>alert(1)</script> and school kindness',
      city: 'Toronto'
    });

    const pending1 = await phone1.nextMessage((m) => m.type === 'moderation_pending');
    assert.equal(pending1.requestId, 'req-w1');
    assert.equal(pending1.modelDisplayName, 'Bison 1');

    const result1 = await phone1.nextMessage((m) => m.type === 'moderation_result');
    assert.equal(result1.requestId, 'req-w1');
    assert.equal(result1.verdict, 'allow');
    assert.equal(result1.wish.city, 'Toronto, Canada');
    assert.equal(typeof result1.receipt.latencyMs, 'number');
    assert.equal(result1.receipt.pAllow > 0.8, true);

    const stageWish = await presenter.nextMessage((m) => m.type === 'stage:wish');
    assert.equal(stageWish.payload.id, result1.wish.id);
    assert.equal(stageWish.payload.username, 'Maya');

    // Verify /api/wishes and /api/wishes.js
    const wishesRes = await fetch(`${srv.url}/api/wishes`);
    assert.equal(wishesRes.status, 200);
    assert.equal(wishesRes.headers.get('access-control-allow-origin'), '*');
    const wishesBody = await wishesRes.json();
    assert.equal(wishesBody.count, 1);
    assert.equal(wishesBody.wishes[0].id, result1.wish.id);

    const wishesJsRes = await fetch(`${srv.url}/api/wishes.js`);
    assert.equal(wishesJsRes.status, 200);
    assert.equal(wishesJsRes.headers.get('access-control-allow-origin'), '*');
    assert.match(wishesJsRes.headers.get('content-type') || '', /application\/javascript/);
    const wishesJsText = await wishesJsRes.text();
    assert.equal(wishesJsText.includes('</script>'), false, 'raw </script> must be escaped');
    assert.equal(wishesJsText.includes('\\u003c/script\\u003e'), true);

    const sandbox = { window: {} };
    vm.runInNewContext(wishesJsText, sandbox);
    assert.equal(Array.isArray(sandbox.window.__NOEL_STAGE_WISHES), true);
    assert.equal(sandbox.window.__NOEL_STAGE_WISHES.length, 1);
    assert.equal(sandbox.window.__NOEL_STAGE_WISHES[0].text, result1.wish.text);

    // Connect Phone 2 and approve username 'Leo' via telemetry_guess
    const phone2 = createWsClient(`${srv.wsUrl}?role=phone&deviceId=dev-leo`);
    await phone2.ready;
    const welcome2 = await phone2.nextMessage((m) => m.type === 'welcome');
    assert.equal(welcome2.activeAppId, 'wishlist-globe');
    assert.equal(welcome2.users.some((u) => u.userId === 'dev-maya'), true);

    phone2.sendJson({
      type: 'telemetry_guess',
      requestId: 'req-g1',
      username: 'Leo',
      guess: 250_000_000
    });
    await phone2.nextMessage((m) => m.type === 'moderation_result' && m.verdict === 'allow');

    // Anonymous Candy Gram from Maya (phone1) -> Leo (phone2)
    presenter.drain();
    phone1.drain();
    phone2.drain();

    phone1.sendJson({
      type: 'candy_gram_send',
      requestId: 'req-c1',
      toUserId: 'dev-leo',
      text: 'You crushed the robotics build!',
      anonymous: true
    });

    const candyResult = await phone1.nextMessage((m) => m.type === 'moderation_result');
    assert.equal(candyResult.verdict, 'allow');
    assert.equal(candyResult.remainingCandyGrams, 2);

    const recipientCard = await phone2.nextMessage((m) => m.type === 'candy_gram_received');
    assert.equal(recipientCard.gram.text, 'You crushed the robotics build!');
    assert.equal(recipientCard.gram.anonymous, true);
    assert.equal(recipientCard.gram.fromUserId, null);
    assert.equal(recipientCard.gram.fromUsername, null);

    const stageCandy = await presenter.nextMessage((m) => m.type === 'stage:candy-gram');
    assert.equal('text' in stageCandy.payload, false, 'stage:candy-gram must NEVER include private text');
    assert.equal(stageCandy.payload.anonymous, true);
    assert.equal(stageCandy.payload.fromUserId, null);
    assert.equal(stageCandy.payload.fromUsername, null);
    assert.equal(stageCandy.payload.toUserId, 'dev-leo');
    assert.equal(stageCandy.payload.toUsername, 'Leo');

    // Check /api/health
    const healthRes = await fetch(`${srv.url}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.active, true);
    assert.equal(health.connectedCount, 2);
    assert.equal(health.presenterCount, 1);
    assert.equal(health.wishCount, 1);

    // Show's Over broadcast
    presenter.sendJson({ type: 'shows_over', redirectUrl: 'https://santa.example/thanks' });
    const over1 = await phone1.nextMessage((m) => m.type === 'shows_over');
    const over2 = await phone2.nextMessage((m) => m.type === 'shows_over');
    assert.equal(over1.redirectUrl, 'https://santa.example/thanks');
    assert.equal(over2.redirectUrl, 'https://santa.example/thanks');

    // Kill-Switch closes all phone sockets cleanly and resets stage
    const closeP1 = phone1.waitForClose();
    const closeP2 = phone2.waitForClose();
    presenter.sendJson({ type: 'kill_switch' });

    const [closed1, closed2] = await Promise.all([closeP1, closeP2]);
    assert.equal(closed1.code, 4000);
    assert.equal(closed1.reason, 'stage_ended');
    assert.equal(closed2.code, 4000);
    assert.equal(closed2.reason, 'stage_ended');

    const killStatus = await presenter.nextMessage(
      (m) => m.type === 'stage:status' && m.payload.active === false
    );
    assert.deepEqual(killStatus.payload, { active: false, connectedCount: 0 });

    const postKillHealth = await (await fetch(`${srv.url}/api/health`)).json();
    assert.equal(postKillHealth.active, false);
    assert.equal(postKillHealth.connectedCount, 0);

    await presenter.closeAndWait();
  } finally {
    await srv.close();
  }
});

test('local-dev-server: dataFile snapshot persists wishes across server restarts', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-live-data-'));
  const dataFile = path.join(tmpDir, 'room-snapshot.json');

  try {
    const srv1 = await startLocalServer({
      port: 0,
      aiProvider: 'mock',
      mockLatencyMs: 10,
      adminToken: 'secret-1',
      dataFile,
      env: { MODERATION_FLUSH_MS: '50' }
    });

    try {
      const phone = createWsClient(`${srv1.wsUrl}?role=phone&deviceId=dev-persist`);
      await phone.ready;
      await phone.nextMessage((m) => m.type === 'welcome');

      phone.sendJson({
        type: 'wish_submit',
        requestId: 'req-p1',
        username: 'Sam',
        text: 'Snow day for everyone at school!'
      });
      const res = await phone.nextMessage((m) => m.type === 'moderation_result');
      assert.equal(res.verdict, 'allow');
      await phone.closeAndWait();
    } finally {
      await srv1.close();
    }

    assert.equal(fs.existsSync(dataFile), true);

    const srv2 = await startLocalServer({
      port: 0,
      aiProvider: 'mock',
      mockLatencyMs: 10,
      adminToken: 'secret-1',
      dataFile
    });

    try {
      const wishesData = await (await fetch(`${srv2.url}/api/wishes`)).json();
      assert.equal(wishesData.count, 1);
      assert.equal(wishesData.wishes[0].username, 'Sam');
      assert.equal(wishesData.wishes[0].text, 'Snow day for everyone at school!');
    } finally {
      await srv2.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('worker-router & StageRoomController: auth fail-closed, hibernation rehydration, and alarm flush', async () => {
  // 1) Worker router fail-closed auth when STAGE_ADMIN_TOKEN is missing or wrong
  const stubRequests = [];
  const fakeEnvNoToken = {
    STAGE_ROOM: {
      idFromName: (name) => name,
      get: (id) => ({
        fetch: async (req) => {
          stubRequests.push({ id, url: req.url });
          return new Response('ok', { status: 200 });
        }
      })
    }
  };

  const missingSecretRes = await handleWorkerFetch(
    new Request('https://stage.example/ws?role=presenter&token=anything', {
      headers: { Upgrade: 'websocket' }
    }),
    fakeEnvNoToken
  );
  assert.equal(missingSecretRes.status, 401);
  assert.equal(stubRequests.length, 0);

  const envWithToken = {
    ...fakeEnvNoToken,
    STAGE_ADMIN_TOKEN: 'worker-secret'
  };

  const wrongSecretRes = await handleWorkerFetch(
    new Request('https://stage.example/ws?role=presenter&token=bad', {
      headers: { Upgrade: 'websocket' }
    }),
    envWithToken
  );
  assert.equal(wrongSecretRes.status, 401);

  const goodUpgradeRes = await handleWorkerFetch(
    new Request('https://stage.example/ws?role=presenter&token=worker-secret', {
      headers: { Upgrade: 'websocket' }
    }),
    envWithToken
  );
  assert.equal(goodUpgradeRes.status, 200);
  assert.equal(stubRequests.length, 1);

  const shellRes = await handleWorkerFetch(new Request('https://stage.example/'), envWithToken);
  assert.equal(shellRes.status, 200);
  assert.match(shellRes.headers.get('content-type') || '', /text\/html/);

  const shellJsRes = await handleWorkerFetch(new Request('https://stage.example/shell.js'), envWithToken);
  assert.equal(shellJsRes.status, 200);
  assert.match(shellJsRes.headers.get('content-type') || '', /javascript/);

  const shellCssRes = await handleWorkerFetch(new Request('https://stage.example/shell.css'), envWithToken);
  assert.equal(shellCssRes.status, 200);
  assert.match(shellCssRes.headers.get('content-type') || '', /text\/css/);

  const optionsRes = await handleWorkerFetch(
    new Request('https://stage.example/api/wishes', { method: 'OPTIONS' }),
    envWithToken
  );
  assert.equal(optionsRes.status, 204);
  assert.equal(optionsRes.headers.get('access-control-allow-origin'), '*');

  const apiHealthProxy = await handleWorkerFetch(new Request('https://stage.example/api/health'), envWithToken);
  assert.equal(apiHealthProxy.status, 200);
  const apiWishesProxy = await handleWorkerFetch(new Request('https://stage.example/api/wishes'), envWithToken);
  assert.equal(apiWishesProxy.status, 200);
  const apiWishesJsProxy = await handleWorkerFetch(new Request('https://stage.example/api/wishes.js'), envWithToken);
  assert.equal(apiWishesJsProxy.status, 200);
  assert.equal(stubRequests.length, 4);

  const nonUpgradeRes = await handleWorkerFetch(new Request('https://stage.example/ws?role=phone'), envWithToken);
  assert.equal(nonUpgradeRes.status, 426);

  const badRoleRes = await handleWorkerFetch(
    new Request('https://stage.example/ws?role=admin', { headers: { Upgrade: 'websocket' } }),
    envWithToken
  );
  assert.equal(badRoleRes.status, 400);

  const notFoundRes = await handleWorkerFetch(new Request('https://stage.example/nope'), envWithToken);
  assert.equal(notFoundRes.status, 404);

  // 2) StageRoomController hibernation + alarm test
  const fakeSql = makeFakeDoSql();
  const fakeCtx = makeFakeDoContext(fakeSql);
  const doEnv = {
    AI_PROVIDER: 'mock',
    MOCK_LATENCY_MS: '0',
    MODERATION_BATCH_SIZE: '5',
    MODERATION_FLUSH_MS: '1500',
    STAGE_ADMIN_TOKEN: 'worker-secret'
  };

  const controller1 = new StageRoomController(fakeCtx, doEnv, {
    createWebSocketPair: makeFakeWebSocketPair,
    createUpgradeResponse: (client) => ({ status: 101, webSocket: client })
  });

  // Connect presenter & phone via DO fetch
  const presUpgrade = await controller1.fetch(
    new Request('https://stage.example/ws?role=presenter&token=worker-secret', {
      headers: { Upgrade: 'websocket' }
    })
  );
  assert.equal(presUpgrade.status, 101);
  const presServerWs = fakeCtx.accepted[0];
  presServerWs.drain();

  const phoneUpgrade = await controller1.fetch(
    new Request('https://stage.example/ws?role=phone&deviceId=hib-phone-1', {
      headers: { Upgrade: 'websocket' }
    })
  );
  assert.equal(phoneUpgrade.status, 101);
  const phoneServerWs = fakeCtx.accepted[1];
  const phoneWelcome = phoneServerWs.drain().find((m) => m.type === 'welcome');
  assert.equal(phoneWelcome.deviceId, 'hib-phone-1');

  // Presenter switches app and phase; persisted to stage_room_state
  await controller1.webSocketMessage(
    presServerWs,
    JSON.stringify({ type: 'mode_hint', appId: 'polar-observatory', phase: 'active', payload: { star: 'polaris' } })
  );
  phoneServerWs.drain();
  presServerWs.drain();

  // Dispose old controller instance (simulating DO eviction / hibernation without closing sockets)
  controller1.dispose();

  // Wake up fresh StageRoomController instance over same SQLite + hibernated sockets
  const controller2 = new StageRoomController(fakeCtx, doEnv, {
    createWebSocketPair: makeFakeWebSocketPair,
    createUpgradeResponse: (client) => ({ status: 101, webSocket: client })
  });

  // Rehydration must preserve stage state and NOT spam duplicate welcome / stage:status
  assert.equal(presServerWs.drain().length, 0);
  assert.equal(phoneServerWs.drain().length, 0);
  assert.equal(controller2.room.getHealth().active, true);
  assert.equal(controller2.room.getHealth().activeAppId, 'polar-observatory');
  assert.equal(controller2.room.getHealth().phase, 'active');
  assert.equal(controller2.room.getHealth().connectedCount, 1);

  // Send 1 wish (< batch size 5); verify setAlarm is scheduled and alarm() flushes immediately!
  const msgPromise = controller2.webSocketMessage(
    phoneServerWs,
    JSON.stringify({
      type: 'wish_submit',
      requestId: 'hib-w1',
      username: 'Ari',
      text: 'Warm hot cocoa after assembly'
    })
  );
  assert.ok(fakeCtx.alarms.length >= 1, 'setAlarm must be scheduled for queued moderation item');

  await controller2.alarm();
  await msgPromise;

  const phoneMsgs = phoneServerWs.drain();
  assert.equal(phoneMsgs.some((m) => m.type === 'moderation_pending'), true);
  assert.equal(phoneMsgs.some((m) => m.type === 'moderation_result' && m.verdict === 'allow'), true);

  const presMsgs = presServerWs.drain();
  assert.equal(presMsgs.some((m) => m.type === 'stage:wish' && m.payload.username === 'Ari'), true);

  // Verify /api/wishes.js on controller2 escapes </script> and reflects persisted SQLite wish
  const wishesJsRes = await controller2.fetch(new Request('https://stage.example/api/wishes.js'));
  assert.equal(wishesJsRes.status, 200);
  assert.match(await wishesJsRes.text(), /Warm hot cocoa after assembly/);

  // Close phone socket cleanly via webSocketClose
  phoneServerWs.readyState = 3;
  await controller2.webSocketClose(phoneServerWs, 1000, 'bye', true);
  assert.equal(controller2.room.getHealth().connectedCount, 0);

  controller2.dispose();
});

test('StageRoomController regression: overlapping moderation flushes re-arm setAlarm properly', async () => {
  const fakeSql = makeFakeDoSql();
  const fakeCtx = makeFakeDoContext(fakeSql);
  let nowMs = 1000;
  let nextTimerId = 1;
  const timers = new Map();
  const deferredModerations = [];

  const env = {
    AI_PROVIDER: 'mock',
    MODERATION_BATCH_SIZE: '2',
    MODERATION_FLUSH_MS: '1500',
    STAGE_ADMIN_TOKEN: 'worker-secret'
  };

  const controller = new StageRoomController(fakeCtx, env, {
    now: () => nowMs,
    createWebSocketPair: makeFakeWebSocketPair,
    createUpgradeResponse: (client) => ({ status: 101, webSocket: client }),
    scheduleTimer: (ms, fn) => {
      const id = nextTimerId++;
      timers.set(id, { ms, fn });
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    },
    moderator: () =>
      new Promise((resolve) => {
        deferredModerations.push(resolve);
      })
  });

  const phoneSockets = [];
  for (let i = 1; i <= 5; i++) {
    const phoneRes = await controller.fetch(
      new Request(`https://stage.example/ws?role=phone&deviceId=overlap-phone-${i}`, {
        headers: { Upgrade: 'websocket' }
      })
    );
    assert.equal(phoneRes.status, 101);
    const ws = fakeCtx.accepted[i - 1];
    ws.drain();
    phoneSockets.push(ws);
  }

  const allowResult = (text) => ({
    verdict: 'allow',
    tier: 'bronze',
    score: 40,
    receipt: {
      model: 'baseten/bison-1',
      modelDisplayName: 'Bison 1',
      latencyMs: 25,
      minHoldMs: 1500,
      pAllow: 0.9,
      pBan: 0.01,
      pAskToChange: 0.09,
      confidence: 0.9,
      qualityLevel: 0,
      qualityProbs: [0.8, 0.15, 0.05],
      promptTokens: 60,
      cost: 0.00001,
      fallbackUsed: false,
      refusal: false,
      error: false,
      text
    }
  });

  // Case 1: maxBatchSize=2 flushes while a 3rd wish arrives before batch 1 settles
  const p1 = controller.webSocketMessage(
    phoneSockets[0],
    JSON.stringify({ type: 'wish_submit', requestId: 'ov-1', username: 'Ada1', text: 'First wish' })
  );
  assert.deepEqual(fakeCtx.alarms, [2500]);

  nowMs = 1100;
  const p2 = controller.webSocketMessage(
    phoneSockets[1],
    JSON.stringify({ type: 'wish_submit', requestId: 'ov-2', username: 'Ada2', text: 'Second wish' })
  );
  // Batch 1 is now in-flight (2 deferred moderation calls)
  assert.equal(deferredModerations.length, 2);

  nowMs = 1150;
  const p3 = controller.webSocketMessage(
    phoneSockets[2],
    JSON.stringify({ type: 'wish_submit', requestId: 'ov-3', username: 'Ada3', text: 'Third wish' })
  );
  assert.equal(fakeCtx.alarms.length, 2, 'new batch after maxBatchSize flush must re-arm setAlarm');
  assert.equal(fakeCtx.alarms[1], 2650);

  // Settling batch 1 must NOT delete wish 3's pending alarm
  nowMs = 1200;
  const deletedBeforeBatch1Settle = fakeCtx.deletedAlarmCount;
  deferredModerations.shift()(allowResult('First wish'));
  deferredModerations.shift()(allowResult('Second wish'));
  await Promise.all([p1, p2]);
  assert.equal(fakeCtx.deletedAlarmCount, deletedBeforeBatch1Settle);
  assert.equal(controller.room.moderationQueue.pendingCount, 1);

  // Alarm fires and flushes wish 3
  nowMs = 2650;
  const alarmFlushPromise = controller.alarm();
  assert.equal(deferredModerations.length, 1);
  deferredModerations.shift()(allowResult('Third wish'));
  await alarmFlushPromise;
  await p3;

  // Case 2: timer-driven flush starts batch 2 while wish 5 arrives before batch 2 settles
  nowMs = 3000;
  const p4 = controller.webSocketMessage(
    phoneSockets[3],
    JSON.stringify({ type: 'wish_submit', requestId: 'ov-4', username: 'Ada4', text: 'Fourth wish' })
  );
  assert.equal(fakeCtx.alarms.length, 3);
  assert.equal(fakeCtx.alarms[2], 4500);

  nowMs = 4500;
  const modTimerEntry = [...timers.entries()].find(([, v]) => v.ms === 1500);
  assert.ok(modTimerEntry, 'expected 1500ms moderation flush timer');
  timers.delete(modTimerEntry[0]);
  modTimerEntry[1].fn();
  assert.equal(deferredModerations.length, 1);

  nowMs = 4510;
  const p5 = controller.webSocketMessage(
    phoneSockets[4],
    JSON.stringify({ type: 'wish_submit', requestId: 'ov-5', username: 'Ada5', text: 'Fifth wish' })
  );
  assert.equal(fakeCtx.alarms.length, 4, 'new batch during in-flight timer flush must re-arm setAlarm');
  assert.equal(fakeCtx.alarms[3], 6010);

  deferredModerations.shift()(allowResult('Fourth wish'));
  await p4;

  const alarmFlushPromise2 = controller.alarm();
  assert.equal(deferredModerations.length, 1);
  deferredModerations.shift()(allowResult('Fifth wish'));
  await alarmFlushPromise2;
  await p5;

  const results = phoneSockets.flatMap((ws) =>
    ws.drain().filter((m) => m.type === 'moderation_result' && m.verdict === 'allow')
  );
  assert.equal(results.length, 5);

  controller.dispose();
});

test('StageRoomController regression: cold wakeup directly into webSocketClose/webSocketError notifies presenters', async () => {
  const fakeSql = makeFakeDoSql();
  const fakeCtx = makeFakeDoContext(fakeSql);
  const timers = new Map();
  let nextTimerId = 1;

  const env = {
    AI_PROVIDER: 'mock',
    MOCK_LATENCY_MS: '0',
    STAGE_ADMIN_TOKEN: 'worker-secret'
  };

  const timerDeps = {
    createWebSocketPair: makeFakeWebSocketPair,
    createUpgradeResponse: (client) => ({ status: 101, webSocket: client }),
    scheduleTimer: (ms, fn) => {
      const id = nextTimerId++;
      timers.set(id, { ms, fn });
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    }
  };

  const controller1 = new StageRoomController(fakeCtx, env, timerDeps);
  await controller1.fetch(
    new Request('https://stage.example/ws?role=presenter&token=worker-secret', {
      headers: { Upgrade: 'websocket' }
    })
  );
  await controller1.fetch(
    new Request('https://stage.example/ws?role=phone&deviceId=cold-p1', {
      headers: { Upgrade: 'websocket' }
    })
  );
  await controller1.fetch(
    new Request('https://stage.example/ws?role=phone&deviceId=cold-p2', {
      headers: { Upgrade: 'websocket' }
    })
  );

  const presWs = fakeCtx.accepted[0];
  const phone1Ws = fakeCtx.accepted[1];
  const phone2Ws = fakeCtx.accepted[2];
  presWs.drain();
  phone1Ws.drain();
  phone2Ws.drain();

  // Simulate DO hibernation
  controller1.dispose();
  timers.clear();

  // Phone 1 closes while hibernated -> readyState is CLOSED (3) on cold wakeup
  phone1Ws.readyState = 3;
  const controller2 = new StageRoomController(fakeCtx, env, timerDeps);
  await controller2.webSocketClose(phone1Ws, 1000, 'bye', true);

  // Flush debounced status timer (400ms) -> rehydrated presenter must receive connectedCount: 1
  for (const [id, entry] of [...timers.entries()]) {
    timers.delete(id);
    entry.fn();
  }
  const statusAfterP1 = presWs.drain().filter((m) => m.type === 'stage:status');
  assert.equal(statusAfterP1.length, 1);
  assert.deepEqual(statusAfterP1[0].payload, { active: true, connectedCount: 1 });

  // Simulate another cold wakeup directly into webSocketError on Phone 2 (readyState = 2 CLOSING)
  controller2.dispose();
  timers.clear();
  phone2Ws.readyState = 2;
  const controller3 = new StageRoomController(fakeCtx, env, timerDeps);
  await controller3.webSocketError(phone2Ws, new Error('dropped'));

  for (const [id, entry] of [...timers.entries()]) {
    timers.delete(id);
    entry.fn();
  }
  const statusAfterP2 = presWs.drain().filter((m) => m.type === 'stage:status');
  assert.equal(statusAfterP2.length, 1);
  assert.deepEqual(statusAfterP2[0].payload, { active: true, connectedCount: 0 });

  controller3.dispose();
});

test('local-dev-server: default dev-stage-token and fail-closed empty adminToken', async () => {
  const savedToken = process.env.STAGE_ADMIN_TOKEN;
  delete process.env.STAGE_ADMIN_TOKEN;

  try {
    const devSrv = await startLocalServer({ port: 0, aiProvider: 'mock', mockLatencyMs: 0 });
    try {
      const bad = await fetch(`${devSrv.url}/ws?role=presenter&token=wrong`);
      assert.equal(bad.status, 401);
      const ok = createWsClient(`${devSrv.wsUrl}?role=presenter&token=dev-stage-token`);
      await ok.ready;
      await ok.closeAndWait();
    } finally {
      await devSrv.close();
    }

    const lockedSrv = await startLocalServer({ port: 0, adminToken: '', aiProvider: 'mock', mockLatencyMs: 0 });
    try {
      const locked = await fetch(`${lockedSrv.url}/ws?role=presenter&token=`);
      assert.equal(locked.status, 401);
    } finally {
      await lockedSrv.close();
    }
  } finally {
    if (savedToken !== undefined) process.env.STAGE_ADMIN_TOKEN = savedToken;
  }
});
