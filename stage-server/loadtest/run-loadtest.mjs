#!/usr/bin/env node
/**
 * 300+ Phone Assembly Load & Invariant Test for Santa's Workplace Stage Live.
 *
 * Exercises 6 realistic assembly stages concurrently over `ws` WebSockets + HTTP:
 *   1. Thundering herd join (N phones over ~1.5s + grade/avatar profile_update)
 *   2. Wishlist burst (120 concurrent wishes: normal, gold, "an xbox", gibberish "deifb", bans)
 *      + 30 edits & edit-cooldown enforcement + banned retry block + /api/wishes(.js) persistence
 *   3. Telemetry guess (300 phones) + Reveal + Reaction storm (>10/s rate-limit verification)
 *   4. Polar Observatory swipe burst (150 concurrent shooting_star events)
 *   5. Candy Grams burst (100 concurrent grams, 50% anonymous, 4th-gram cap, strict privacy checks)
 *   6. Show's Over + Silent Kill-Switch (4000 close on all phones + stage:status active:false)
 *
 * Usage:
 *   node loadtest/run-loadtest.mjs [--phones=320] [--url=ws://127.0.0.1:8787/ws] [--token=...]
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';

import { startLocalServer } from '../src/local-dev-server.mjs';
import { AVATAR_PALETTE, AVATAR_SHAPES, GEM_ICONS, GRADES, SLOP_ICONS } from '../src/protocol.js';

const DEFAULT_PHONES = 320;
const JOIN_SPREAD_MS = 1400;
const WS_TIMEOUT_MS = 15000;
const SHOWS_OVER_REDIRECT = 'https://santa.example/afterparty';

function printUsage() {
  console.log(
    [
      'Usage: node loadtest/run-loadtest.mjs [options]',
      '',
      'Options:',
      `  --phones=<n>     Number of simulated phones (default: ${DEFAULT_PHONES}, min: 10)`,
      '  --url=<wsUrl>    Target Stage Live WebSocket/HTTP URL (auto-spawns local mock server if omitted)',
      '  --token=<token>  Presenter admin token (default: STAGE_ADMIN_TOKEN or auto-generated/dev token)',
      '  --help, -h       Show this help message'
    ].join('\n')
  );
}

export function parseCliArgs(argv) {
  let phones = DEFAULT_PHONES;
  let url = '';
  let token = '';
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }

    let key = arg;
    let val = null;
    const eqIdx = arg.indexOf('=');
    if (arg.startsWith('--') && eqIdx !== -1) {
      key = arg.slice(0, eqIdx);
      val = arg.slice(eqIdx + 1);
    } else if (arg === '--phones' || arg === '--url' || arg === '--token') {
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for ${arg}`);
      }
      val = argv[++i];
    }

    if (key === '--phones') {
      const n = Number(val);
      if (!Number.isInteger(n) || n < 10 || n > 5000) {
        throw new Error(`Invalid --phones value "${val}" (expected integer between 10 and 5000)`);
      }
      phones = n;
    } else if (key === '--url') {
      url = String(val || '').trim();
    } else if (key === '--token') {
      token = String(val || '').trim();
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { phones, url, token, help };
}

export function normalizeTargetUrls(rawUrl) {
  let s = String(rawUrl || '').trim();
  if (!s) throw new Error('Target URL must not be empty');

  if (/^https:\/\//i.test(s)) s = 'wss://' + s.slice(8);
  else if (/^http:\/\//i.test(s)) s = 'ws://' + s.slice(7);
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/i.test(s);
    s = (isLocal ? 'ws://' : 'wss://') + s;
  }

  const parsed = new URL(s);
  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
    throw new Error(`Unsupported URL protocol "${parsed.protocol}"`);
  }

  const extractedToken = (parsed.searchParams.get('token') || '').trim();
  if (!parsed.pathname || parsed.pathname === '/') {
    parsed.pathname = '/ws';
  }
  parsed.search = '';
  parsed.hash = '';

  const wsUrl = parsed.toString();
  const httpParsed = new URL(wsUrl);
  httpParsed.protocol = parsed.protocol === 'wss:' ? 'https:' : 'http:';
  httpParsed.pathname = '';
  const httpBaseUrl = httpParsed.toString().replace(/\/$/, '');

  return { wsUrl, httpBaseUrl, extractedToken };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function percentile(sortedNumbers, p) {
  if (!sortedNumbers.length) return 0;
  const idx = Math.min(
    sortedNumbers.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedNumbers.length) - 1)
  );
  return sortedNumbers[idx];
}

function summarizeLatencies(values) {
  if (!values.length) {
    return { count: 0, min: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  return {
    count: sorted.length,
    min: sorted[0],
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: sorted[sorted.length - 1]
  };
}

function scaleCount(totalPhones, baselineCountAt320, min = 1) {
  if (totalPhones === DEFAULT_PHONES) return baselineCountAt320;
  const scaled = Math.round((totalPhones * baselineCountAt320) / DEFAULT_PHONES);
  return Math.min(totalPhones, Math.max(min, scaled));
}

function createWsClient(url, opts = {}) {
  const ws = new WebSocket(url);
  const queue = [];
  const waiters = [];
  const listeners = new Map();
  const ignoreQueueTypes = new Set(opts.ignoreQueueTypes || []);
  const pendingTimers = new Set();
  const closeWaiters = [];
  let closedInfo = null;

  const stats = {
    messagesSent: 0,
    messagesReceived: 0,
    bytesSent: 0,
    bytesReceived: 0,
    errors: 0
  };

  function emitTyped(type, msg) {
    const set = listeners.get(type);
    if (!set || set.size === 0) return;
    for (const fn of set) {
      fn(msg);
    }
  }

  ws.on('message', (data, isBinary) => {
    const rawStr = isBinary
      ? (Array.isArray(data) ? Buffer.concat(data) : data).toString('utf8')
      : data.toString('utf8');

    stats.messagesReceived += 1;
    stats.bytesReceived += Buffer.byteLength(rawStr, 'utf8');

    let msg;
    try {
      msg = JSON.parse(rawStr);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    emitTyped(msg.type, msg);

    for (let i = 0; i < waiters.length; i++) {
      const w = waiters[i];
      if (!w.predicate || w.predicate(msg)) {
        waiters.splice(i, 1);
        w.resolve(msg);
        return;
      }
    }

    if (!ignoreQueueTypes.has(msg.type)) {
      queue.push(msg);
    }
  });

  ws.on('error', () => {
    stats.errors += 1;
  });

  ws.on('close', (code, reasonBuf) => {
    const reason = Buffer.isBuffer(reasonBuf)
      ? reasonBuf.toString('utf8')
      : String(reasonBuf || '');
    closedInfo = { code, reason };

    while (waiters.length > 0) {
      const w = waiters.shift();
      w.reject(new Error(`WebSocket closed (${code} ${reason}) while waiting for message`));
    }
    while (closeWaiters.length > 0) {
      closeWaiters.shift().resolve(closedInfo);
    }
  });

  const ready = new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.OPEN) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      pendingTimers.delete(timer);
      cleanup();
      reject(new Error(`Timed out opening WebSocket (${opts.label || url})`));
    }, opts.connectTimeoutMs || WS_TIMEOUT_MS);
    pendingTimers.add(timer);

    const cleanup = () => {
      clearTimeout(timer);
      pendingTimers.delete(timer);
      ws.off('open', onOpen);
      ws.off('error', onErr);
      ws.off('close', onEarlyClose);
    };
    const onOpen = () => {
      cleanup();
      resolve();
    };
    const onErr = (err) => {
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    };
    const onEarlyClose = (code) => {
      cleanup();
      reject(new Error(`WebSocket closed before open (${code}) [${opts.label || url}]`));
    };
    ws.once('open', onOpen);
    ws.once('error', onErr);
    ws.once('close', onEarlyClose);
  });
  ready.catch(() => {});

  function waitForMessage(predicate = null, timeoutMs = WS_TIMEOUT_MS, desc = 'message') {
    for (let i = 0; i < queue.length; i++) {
      if (!predicate || predicate(queue[i])) {
        return Promise.resolve(queue.splice(i, 1)[0]);
      }
    }
    if (closedInfo) {
      return Promise.reject(
        new Error(`WebSocket already closed (${closedInfo.code}) before receiving ${desc}`)
      );
    }

    return new Promise((resolve, reject) => {
      const entry = {
        predicate,
        resolve: (msg) => {
          clearTimeout(timer);
          pendingTimers.delete(timer);
          resolve(msg);
        },
        reject: (err) => {
          clearTimeout(timer);
          pendingTimers.delete(timer);
          reject(err);
        }
      };

      const timer = setTimeout(() => {
        pendingTimers.delete(timer);
        const idx = waiters.indexOf(entry);
        if (idx !== -1) waiters.splice(idx, 1);
        reject(
          new Error(
            `Timed out waiting for ${desc} (${opts.label || 'ws'}); queuedTypes=${JSON.stringify(
              queue.slice(0, 8).map((m) => m.type)
            )}`
          )
        );
      }, timeoutMs);
      pendingTimers.add(timer);
      waiters.push(entry);
    });
  }

  function waitForClose(timeoutMs = WS_TIMEOUT_MS) {
    if (closedInfo) return Promise.resolve(closedInfo);
    return new Promise((resolve, reject) => {
      const entry = {
        resolve: (info) => {
          clearTimeout(timer);
          pendingTimers.delete(timer);
          resolve(info);
        }
      };
      const timer = setTimeout(() => {
        pendingTimers.delete(timer);
        const idx = closeWaiters.indexOf(entry);
        if (idx !== -1) closeWaiters.splice(idx, 1);
        reject(new Error(`Timed out waiting for close (${opts.label || 'ws'})`));
      }, timeoutMs);
      pendingTimers.add(timer);
      closeWaiters.push(entry);
    });
  }

  function sendJson(obj) {
    const raw = JSON.stringify(obj);
    stats.messagesSent += 1;
    stats.bytesSent += Buffer.byteLength(raw, 'utf8');
    ws.send(raw);
  }

  function on(type, fn) {
    let set = listeners.get(type);
    if (!set) {
      set = new Set();
      listeners.set(type, set);
    }
    set.add(fn);
    return () => set.delete(fn);
  }

  async function closeCleanly() {
    for (const timer of pendingTimers) {
      clearTimeout(timer);
    }
    pendingTimers.clear();
    if (ws.readyState === WebSocket.CLOSED) return closedInfo;
    try {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close(1000, 'loadtest_cleanup');
      }
      return await Promise.race([
        waitForClose(2000),
        sleep(2000).then(() => {
          try {
            ws.terminate();
          } catch {
            // Ignore terminate errors
          }
          return closedInfo || { code: 1006, reason: 'terminated' };
        })
      ]);
    } catch {
      try {
        ws.terminate();
      } catch {
        // Ignore
      }
      return closedInfo || { code: 1006, reason: 'terminated' };
    }
  }

  return {
    ws,
    stats,
    ready,
    on,
    sendJson,
    waitForMessage,
    waitForClose,
    closeCleanly,
    getClosedInfo: () => closedInfo,
    clearQueue: () => {
      queue.length = 0;
    }
  };
}

async function waitForCondition(checkFn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (checkFn()) return;
    await sleep(20);
  }
  throw new Error(`Timed out waiting for condition: ${label}`);
}

export async function runLoadTest(options = {}) {
  const phoneCount = options.phones ?? DEFAULT_PHONES;
  const runId = crypto.randomBytes(3).toString('hex');
  const stageStartTime = Date.now();

  let peakRssBytes = process.memoryUsage().rss;
  const sampleMemory = () => {
    const rss = process.memoryUsage().rss;
    if (rss > peakRssBytes) peakRssBytes = rss;
  };

  let localServer = null;
  let wsBaseUrl = '';
  let httpBaseUrl = '';
  let adminToken = options.token || '';

  if (options.url) {
    const normalized = normalizeTargetUrls(options.url);
    wsBaseUrl = normalized.wsUrl;
    httpBaseUrl = normalized.httpBaseUrl;
    if (!adminToken) {
      adminToken = normalized.extractedToken || process.env.STAGE_ADMIN_TOKEN || 'dev-stage-token';
    }
  } else {
    adminToken = adminToken || process.env.STAGE_ADMIN_TOKEN || `lt-admin-${runId}`;
    localServer = await startLocalServer({
      port: 0,
      aiProvider: 'mock',
      mockLatencyMs: 60,
      adminToken
    });
    wsBaseUrl = localServer.wsUrl;
    httpBaseUrl = localServer.url;
  }

  const phoneClients = [];
  let presenter = null;

  const clientModerationRtts = [];
  const serverReceiptLatencies = [];
  const stageReports = [];

  try {
    // Connect presenter WebSocket
    const presenterUrl = `${wsBaseUrl}?role=presenter&token=${encodeURIComponent(adminToken)}`;
    presenter = createWsClient(presenterUrl, {
      label: 'presenter',
      ignoreQueueTypes: []
    });
    await presenter.ready;

    const initialStatus = await presenter.waitForMessage(
      (m) => m.type === 'stage:status',
      WS_TIMEOUT_MS,
      'initial stage:status'
    );
    assert.equal(initialStatus.payload?.active, true, 'Presenter stage:status should be active:true');
    await presenter.waitForMessage((m) => m.type === 'wishes_snapshot', WS_TIMEOUT_MS, 'wishes_snapshot');
    await presenter.waitForMessage(
      (m) => m.type === 'candy_users_snapshot',
      WS_TIMEOUT_MS,
      'candy_users_snapshot'
    );

    // Track presenter stream events cleanly across stages
    const presenterState = {
      statusHistory: [],
      wishes: [],
      guesses: [],
      reacts: [],
      stars: [],
      candyUsers: [],
      candyGrams: [],
      reveals: []
    };
    presenter.on('stage:status', (m) => presenterState.statusHistory.push(m.payload));
    presenter.on('stage:wish', (m) => presenterState.wishes.push(m.payload));
    presenter.on('stage:telemetry-guess', (m) => presenterState.guesses.push(m.payload));
    presenter.on('stage:telemetry-react', (m) => presenterState.reacts.push(m.payload));
    presenter.on('stage:shooting-star', (m) => presenterState.stars.push(m.payload));
    presenter.on('stage:candy-user', (m) => presenterState.candyUsers.push(m.payload));
    presenter.on('stage:candy-gram', (m) => presenterState.candyGrams.push(m.payload));
    presenter.on('stage_reveal', (m) => presenterState.reveals.push(m));

    // =========================================================================
    // Stage 1: Thundering herd join (N phones over ~1.5s + profile_update)
    // =========================================================================
    const s1Start = performance.now();
    const joinPromises = [];
    for (let i = 0; i < phoneCount; i++) {
      const delayMs = phoneCount > 1 ? Math.round((i * JOIN_SPREAD_MS) / (phoneCount - 1)) : 0;
      const deviceId = `lt_${runId}_${String(i).padStart(4, '0')}`;
      const username = `Elf_${String(i).padStart(3, '0')}`;
      const grade = GRADES[i % GRADES.length];
      const avatar = {
        shape: AVATAR_SHAPES[i % AVATAR_SHAPES.length],
        color: AVATAR_PALETTE[i % AVATAR_PALETTE.length]
      };

      const p = (async () => {
        if (delayMs > 0) await sleep(delayMs);
        const client = createWsClient(
          `${wsBaseUrl}?role=phone&deviceId=${encodeURIComponent(deviceId)}`,
          {
            label: deviceId,
            ignoreQueueTypes: ['user_joined', 'moderation_pending']
          }
        );

        const pendingModRequests = new Set();
        const receivedCandyGrams = [];
        const reactErrors = [];
        const stageReveals = [];
        const showsOverEvents = [];

        client.on('moderation_pending', (m) => {
          if (m.requestId) pendingModRequests.add(m.requestId);
        });
        client.on('candy_gram_received', (m) => {
          receivedCandyGrams.push(m.gram);
        });
        client.on('action_error', (m) => {
          if (m.action === 'telemetry-react') reactErrors.push(m);
        });
        client.on('stage_reveal', (m) => {
          stageReveals.push(m);
        });
        client.on('shows_over', (m) => {
          showsOverEvents.push(m);
        });

        await client.ready;
        const welcome = await client.waitForMessage(
          (m) => m.type === 'welcome',
          WS_TIMEOUT_MS,
          `welcome (${deviceId})`
        );
        assert.equal(welcome.deviceId, deviceId);
        assert.equal(welcome.banned, false);

        client.sendJson({ type: 'profile_update', grade, avatar });
        const profUpdated = await client.waitForMessage(
          (m) => m.type === 'profile_updated',
          WS_TIMEOUT_MS,
          `profile_updated (${deviceId})`
        );
        assert.equal(profUpdated.profile?.grade, grade);
        assert.deepEqual(profUpdated.profile?.avatar, avatar);

        return {
          index: i,
          deviceId,
          username,
          grade,
          avatar,
          client,
          pendingModRequests,
          receivedCandyGrams,
          reactErrors,
          stageReveals,
          showsOverEvents,
          usernameApproved: false,
          banned: false,
          wishId: null
        };
      })();

      joinPromises.push(p);
    }

    const joined = await Promise.all(joinPromises);
    phoneClients.push(...joined);

    await waitForCondition(
      () => presenterState.statusHistory.some((st) => st.active === true && st.connectedCount >= phoneCount),
      WS_TIMEOUT_MS,
      `presenter stage:status connectedCount === ${phoneCount}`
    );

    const s1Ms = Math.round(performance.now() - s1Start);
    const connectRatePerSec = Math.round((phoneCount / (s1Ms / 1000)) * 10) / 10;
    sampleMemory();
    stageReports.push({
      stage: '1. Thundering Herd Join',
      result: `${phoneCount} phones joined & updated profiles in ${s1Ms}ms (${connectRatePerSec}/s)`
    });

    // =========================================================================
    // Stage 2: Wishlist Burst + Edits + Edit-Cooldown + Ban Block + /api/wishes
    // =========================================================================
    const s2Start = performance.now();
    presenter.sendJson({ type: 'app_change', appId: 'wishlist-globe' });
    await Promise.all(
      phoneClients.map((p) =>
        p.client.waitForMessage(
          (m) => m.type === 'stage_sync' && m.appId === 'wishlist-globe',
          WS_TIMEOUT_MS,
          `stage_sync wishlist-globe (${p.deviceId})`
        )
      )
    );

    const wishSubmitCount = scaleCount(phoneCount, 120, 6);
    const banWishCount = wishSubmitCount === 120 ? 6 : Math.max(1, Math.round(wishSubmitCount * (6 / 120)));
    const gibberishWishCount =
      wishSubmitCount === 120 ? 14 : Math.max(1, Math.round(wishSubmitCount * (14 / 120)));
    const approvedWishCount = wishSubmitCount - banWishCount - gibberishWishCount;
    const goldWishCount = Math.max(1, Math.round(approvedWishCount * 0.3));
    const xboxWishCount = Math.max(1, Math.round(approvedWishCount * 0.1));
    const editTestCount = Math.min(
      approvedWishCount - goldWishCount - xboxWishCount,
      scaleCount(phoneCount, 30, 1)
    );

    const approvedPhones = phoneClients.slice(0, approvedWishCount);
    const gibberishPhones = phoneClients.slice(approvedWishCount, approvedWishCount + gibberishWishCount);
    const banPhones = phoneClients.slice(
      approvedWishCount + gibberishWishCount,
      approvedWishCount + gibberishWishCount + banWishCount
    );

    const goldPhones = approvedPhones.slice(0, goldWishCount);
    const xboxPhones = approvedPhones.slice(goldWishCount, goldWishCount + xboxWishCount);
    const normalPhones = approvedPhones.slice(goldWishCount + xboxWishCount);
    const editPhones = normalPhones.slice(0, editTestCount);

    const wishSpecs = [];
    for (const p of goldPhones) {
      wishSpecs.push({
        phone: p,
        category: 'gold',
        text: `Wishing everyone at school happiness, warmth, and bright memories together under the northern lights #${p.index}`
      });
    }
    for (const p of xboxPhones) {
      wishSpecs.push({
        phone: p,
        category: 'xbox',
        text: 'an xbox'
      });
    }
    for (const p of normalPhones) {
      wishSpecs.push({
        phone: p,
        category: 'normal',
        text:
          p.index % 2 === 0
            ? `A new mechanical keyboard for coding #${p.index}`
            : `Warm winter socks #${p.index}`
      });
    }
    for (const p of gibberishPhones) {
      wishSpecs.push({
        phone: p,
        category: 'gibberish',
        text: 'deifb'
      });
    }
    for (const p of banPhones) {
      wishSpecs.push({
        phone: p,
        category: 'ban',
        text: `__ban__ inappropriate wish #${p.index}`
      });
    }

    const expectedWishByDevice = new Map();
    await Promise.all(
      wishSpecs.map(async (spec) => {
        const { phone, category, text } = spec;
        const reqId = `wish_${runId}_${phone.index}`;
        const t0 = performance.now();
        phone.client.sendJson({
          type: 'wish_submit',
          requestId: reqId,
          username: phone.username,
          text,
          city: 'Vancouver, Canada'
        });

        const res = await phone.client.waitForMessage(
          (m) => m.type === 'moderation_result' && m.requestId === reqId,
          WS_TIMEOUT_MS,
          `wish moderation_result (${phone.deviceId})`
        );
        const rtt = Math.round(performance.now() - t0);
        clientModerationRtts.push(rtt);
        if (Number.isFinite(res.receipt?.latencyMs)) {
          serverReceiptLatencies.push(res.receipt.latencyMs);
        }
        assert.equal(
          phone.pendingModRequests.has(reqId),
          true,
          `Expected moderation_pending before result for ${phone.deviceId}`
        );

        if (category === 'ban') {
          assert.equal(res.verdict, 'ban');
          assert.equal(res.banned, true);
          phone.banned = true;
        } else if (category === 'gibberish') {
          assert.equal(res.verdict, 'ask_to_change');
          assert.equal(res.banned, false);
        } else {
          assert.equal(res.verdict, 'allow');
          assert.equal(res.banned, false);
          assert.ok(res.wish && res.wish.id, 'Approved wish must return wish.id');
          if (category === 'gold') {
            assert.equal(res.wish.tier, 'gold', `Expected gold tier for ${phone.deviceId}`);
          } else if (category === 'xbox') {
            assert.equal(res.wish.text, 'an xbox');
            assert.equal(res.wish.tier, 'bronze');
          }
          phone.usernameApproved = true;
          phone.wishId = res.wish.id;
          expectedWishByDevice.set(phone.deviceId, {
            id: res.wish.id,
            text,
            tier: res.wish.tier,
            isEdit: false
          });
        }
      })
    );

    await waitForCondition(
      () => presenterState.wishes.length >= approvedWishCount,
      WS_TIMEOUT_MS,
      `presenter received ${approvedWishCount} stage:wish events`
    );

    const bannedSet = new Set(banPhones.map((p) => p.deviceId));
    const gibberishSet = new Set(gibberishPhones.map((p) => p.deviceId));
    for (const w of presenterState.wishes) {
      assert.equal(bannedSet.has(w.userId), false, 'Banned device wish leaked to presenter');
      assert.equal(gibberishSet.has(w.userId), false, 'Gibberish wish leaked to presenter');
    }

    // Verify banned devices are blocked immediately on retry (both wish_submit and telemetry_react)
    const wishCountBeforeBanRetry = presenterState.wishes.length;
    await Promise.all(
      banPhones.map(async (phone) => {
        const retryReqId = `ban_retry_${runId}_${phone.index}`;
        phone.client.sendJson({
          type: 'wish_submit',
          requestId: retryReqId,
          username: phone.username,
          text: 'Totally innocent retry wish'
        });
        const banRes = await phone.client.waitForMessage(
          (m) => m.type === 'moderation_result' && m.requestId === retryReqId,
          WS_TIMEOUT_MS,
          `banned retry wish_submit (${phone.deviceId})`
        );
        assert.equal(banRes.verdict, 'ban');
        assert.equal(banRes.banned, true);

        phone.client.sendJson({ type: 'telemetry_react', side: 'gem', icon: 'gem' });
        const errMsg = await phone.client.waitForMessage(
          (m) => m.type === 'action_error' && m.action === 'telemetry-react',
          WS_TIMEOUT_MS,
          `banned retry telemetry_react (${phone.deviceId})`
        );
        assert.equal(errMsg.code, 'banned');
      })
    );
    assert.equal(presenterState.wishes.length, wishCountBeforeBanRetry);

    // 30 phones test 1st wish_edit (allowed) + immediate 2nd wish_edit (edit_cooldown enforced)
    const editStartIdx = presenterState.wishes.length;
    let editCooldownCount = 0;
    await Promise.all(
      editPhones.map(async (phone) => {
        const editReq1 = `edit1_${runId}_${phone.index}`;
        const updatedText = `Heartfelt updated wish for friends, school, and warm memories together #${phone.index}`;
        const t0 = performance.now();
        phone.client.sendJson({
          type: 'wish_edit',
          requestId: editReq1,
          text: updatedText,
          city: 'Calgary, Canada'
        });
        const editRes1 = await phone.client.waitForMessage(
          (m) => m.type === 'moderation_result' && m.requestId === editReq1,
          WS_TIMEOUT_MS,
          `wish_edit 1 (${phone.deviceId})`
        );
        clientModerationRtts.push(Math.round(performance.now() - t0));
        if (Number.isFinite(editRes1.receipt?.latencyMs)) {
          serverReceiptLatencies.push(editRes1.receipt.latencyMs);
        }
        assert.equal(editRes1.verdict, 'allow');
        assert.equal(editRes1.kind, 'wish_edit');
        assert.equal(editRes1.wish?.isEdit, true);
        assert.equal(editRes1.wish?.tier, 'gold');
        assert.equal(editRes1.remainingEdits, 2);
        expectedWishByDevice.set(phone.deviceId, {
          id: editRes1.wish.id,
          text: updatedText,
          tier: 'gold',
          isEdit: true
        });

        // Immediate 2nd edit triggers 15s edit_cooldown without waiting 45s
        const editReq2 = `edit2_${runId}_${phone.index}`;
        phone.client.sendJson({
          type: 'wish_edit',
          requestId: editReq2,
          text: `Second rapid edit #${phone.index}`
        });
        const editErr2 = await phone.client.waitForMessage(
          (m) => m.type === 'action_error' && m.requestId === editReq2,
          WS_TIMEOUT_MS,
          `wish_edit 2 cooldown (${phone.deviceId})`
        );
        assert.equal(editErr2.code, 'edit_cooldown');
        assert.ok(editErr2.retryAfterMs > 0, 'edit_cooldown must include positive retryAfterMs');
        editCooldownCount += 1;
      })
    );

    await waitForCondition(
      () => presenterState.wishes.length >= editStartIdx + editTestCount,
      WS_TIMEOUT_MS,
      `presenter received ${editTestCount} edited stage:wish events`
    );

    // Verify GET /api/wishes and GET /api/wishes.js persistence
    const wishesJsonRes = await fetch(`${httpBaseUrl}/api/wishes`);
    assert.equal(wishesJsonRes.status, 200, 'GET /api/wishes should return 200');
    const wishesJson = await wishesJsonRes.json();
    assert.ok(Array.isArray(wishesJson.wishes), '/api/wishes must contain wishes array');
    if (localServer) {
      assert.equal(wishesJson.count, approvedWishCount, '/api/wishes count must match approved wishes');
    }

    const wishesById = new Map(wishesJson.wishes.map((w) => [w.id, w]));
    for (const [deviceId, exp] of expectedWishByDevice.entries()) {
      const persisted = wishesById.get(exp.id);
      assert.ok(persisted, `Missing persisted wish for ${deviceId}`);
      assert.equal(persisted.text, exp.text);
      assert.equal(persisted.tier, exp.tier);
      assert.equal(persisted.isEdit, exp.isEdit);
    }
    let bannedOrGibberishPersisted = 0;
    for (const w of wishesJson.wishes) {
      if (bannedSet.has(w.userId) || gibberishSet.has(w.userId)) {
        bannedOrGibberishPersisted += 1;
      }
    }
    assert.equal(
      bannedOrGibberishPersisted,
      0,
      'Banned or gibberish wishes must not persist to /api/wishes'
    );

    const wishesJsRes = await fetch(`${httpBaseUrl}/api/wishes.js`);
    assert.equal(wishesJsRes.status, 200, 'GET /api/wishes.js should return 200');
    const wishesJsText = await wishesJsRes.text();
    const scriptSandbox = { window: {} };
    vm.runInNewContext(wishesJsText, scriptSandbox);
    assert.ok(
      Array.isArray(scriptSandbox.window.__NOEL_STAGE_WISHES),
      '/api/wishes.js must define window.__NOEL_STAGE_WISHES'
    );
    assert.equal(scriptSandbox.window.__NOEL_STAGE_WISHES.length, wishesJson.wishes.length);

    const s2Ms = Math.round(performance.now() - s2Start);
    sampleMemory();
    stageReports.push({
      stage: '2. Wishlist Burst & Edits',
      result: `${wishSubmitCount} wishes + ${editTestCount} edits + ${editCooldownCount} cooldowns + ${banWishCount} bans blocked in ${s2Ms}ms`
    });

    // =========================================================================
    // Stage 3: Telemetry Guess + Reveal + Reaction Storm (>10/s rate limit)
    // =========================================================================
    const s3Start = performance.now();
    presenter.sendJson({ type: 'app_change', appId: 'sprint-telemetry' });
    presenter.sendJson({ type: 'mode_hint', appId: 'sprint-telemetry', phase: 'guess' });
    await Promise.all(
      phoneClients.map((p) =>
        p.client.waitForMessage(
          (m) => m.type === 'stage_sync' && m.appId === 'sprint-telemetry',
          WS_TIMEOUT_MS,
          `stage_sync sprint-telemetry (${p.deviceId})`
        )
      )
    );

    const unbannedPhones = phoneClients.filter((p) => !p.banned);
    const guessCount = scaleCount(phoneCount, 300, 4);
    const telemetryPhones = unbannedPhones.slice(0, guessCount);

    await Promise.all(
      telemetryPhones.map(async (phone, idx) => {
        const needsMod = !phone.usernameApproved;
        const reqId = `guess_${runId}_${phone.index}`;
        const t0 = performance.now();
        phone.client.sendJson({
          type: 'telemetry_guess',
          requestId: reqId,
          username: phone.username,
          guess: 1000 + idx * 7
        });

        if (needsMod) {
          const res = await phone.client.waitForMessage(
            (m) => m.type === 'moderation_result' && m.requestId === reqId,
            WS_TIMEOUT_MS,
            `username moderation_result (${phone.deviceId})`
          );
          clientModerationRtts.push(Math.round(performance.now() - t0));
          if (Number.isFinite(res.receipt?.latencyMs)) {
            serverReceiptLatencies.push(res.receipt.latencyMs);
          }
          assert.equal(res.verdict, 'allow');
          assert.equal(res.kind, 'username');
          assert.equal(phone.pendingModRequests.has(reqId), true);
          phone.usernameApproved = true;
        }
      })
    );

    await waitForCondition(
      () => presenterState.guesses.length >= guessCount,
      WS_TIMEOUT_MS,
      `presenter received ${guessCount} stage:telemetry-guess events`
    );

    // Presenter triggers Reveal
    presenter.sendJson({ type: 'mode_hint', appId: 'sprint-telemetry', phase: 'react' });
    presenter.sendJson({ type: 'reveal', appId: 'sprint-telemetry' });
    await waitForCondition(
      () =>
        presenterState.reveals.some((r) => r.appId === 'sprint-telemetry') &&
        phoneClients.every((p) => p.stageReveals.some((r) => r.appId === 'sprint-telemetry')),
      WS_TIMEOUT_MS,
      'all phones + presenter received stage_reveal'
    );

    // 300 phones fire rapid AI GEM vs AI SLOP bursts (30 stormers exceed 10/s)
    const stormerCount = Math.max(1, Math.round(telemetryPhones.length * 0.1));
    const normalReacters = telemetryPhones.slice(0, telemetryPhones.length - stormerCount);
    const stormerPhones = telemetryPhones.slice(telemetryPhones.length - stormerCount);

    const NORMAL_BURST = 4;
    const STORMER_BURST = 16; // > 10/s limit -> expect >=6 rate_limited per stormer
    const totalSentReacts = normalReacters.length * NORMAL_BURST + stormerPhones.length * STORMER_BURST;

    for (const phone of normalReacters) {
      for (let k = 0; k < NORMAL_BURST; k++) {
        const side = (phone.index + k) % 2 === 0 ? 'gem' : 'slop';
        const icon = side === 'gem' ? GEM_ICONS[k % GEM_ICONS.length] : SLOP_ICONS[k % SLOP_ICONS.length];
        phone.client.sendJson({ type: 'telemetry_react', side, icon });
      }
    }
    for (const phone of stormerPhones) {
      for (let k = 0; k < STORMER_BURST; k++) {
        const side = k % 2 === 0 ? 'gem' : 'slop';
        const icon = side === 'gem' ? GEM_ICONS[k % GEM_ICONS.length] : SLOP_ICONS[k % SLOP_ICONS.length];
        phone.client.sendJson({ type: 'telemetry_react', side, icon });
      }
    }

    const totalStormRateLimited = () =>
      telemetryPhones.reduce(
        (sum, p) => sum + p.reactErrors.filter((e) => e.code === 'rate_limited').length,
        0
      );

    await waitForCondition(
      () => presenterState.reacts.length + totalStormRateLimited() >= totalSentReacts,
      WS_TIMEOUT_MS,
      `telemetry_react storm accounting (${totalSentReacts} total)`
    );

    const rateLimitedDrops = totalStormRateLimited();
    const presenterReactsDelivered = presenterState.reacts.length;
    assert.ok(rateLimitedDrops > 0, 'Expected rate_limited drops from >10/s stormer burst');
    assert.equal(
      presenterReactsDelivered + rateLimitedDrops,
      totalSentReacts,
      'Every non-banned reaction must either reach presenter or be explicitly rate_limited'
    );
    assert.ok(
      presenterReactsDelivered <= normalReacters.length * NORMAL_BURST + stormerPhones.length * 10,
      'Delivered reactions must not exceed per-second rate-limit cap during burst'
    );
    for (const r of presenterState.reacts) {
      assert.ok(r.side === 'gem' || r.side === 'slop');
      assert.equal(bannedSet.has(r.userId), false);
    }

    const s3Ms = Math.round(performance.now() - s3Start);
    sampleMemory();
    stageReports.push({
      stage: '3. Telemetry + Reveal + Storm',
      result: `${guessCount} guesses, ${phoneCount} reveals, ${presenterReactsDelivered}/${totalSentReacts} reacts delivered (${rateLimitedDrops} rate-limited) in ${s3Ms}ms`
    });

    // =========================================================================
    // Stage 4: Polar Observatory Swipe Burst (150 simultaneous shooting stars)
    // =========================================================================
    const s4Start = performance.now();
    presenter.sendJson({ type: 'app_change', appId: 'polar-observatory' });
    await Promise.all(
      phoneClients.map((p) =>
        p.client.waitForMessage(
          (m) => m.type === 'stage_sync' && m.appId === 'polar-observatory',
          WS_TIMEOUT_MS,
          `stage_sync polar-observatory (${p.deviceId})`
        )
      )
    );

    const starSwipeCount = scaleCount(phoneCount, 150, 2);
    const starPhones = unbannedPhones.slice(0, starSwipeCount);
    for (let i = 0; i < starPhones.length; i++) {
      starPhones[i].client.sendJson({
        type: 'shooting_star',
        color: AVATAR_PALETTE[i % AVATAR_PALETTE.length],
        angle: -45 + (i % 90),
        power: 0.45 + (i % 5) * 0.1
      });
    }

    await waitForCondition(
      () => presenterState.stars.length >= starSwipeCount,
      WS_TIMEOUT_MS,
      `presenter received ${starSwipeCount} stage:shooting-star events`
    );
    for (const s of presenterState.stars) {
      assert.ok(typeof s.color === 'string' && s.color.startsWith('#'));
      assert.ok(typeof s.userId === 'string' && !bannedSet.has(s.userId));
    }

    const s4Ms = Math.round(performance.now() - s4Start);
    sampleMemory();
    stageReports.push({
      stage: '4. Polar Observatory Burst',
      result: `${presenterState.stars.length} simultaneous shooting-star arcs in ${s4Ms}ms`
    });

    // =========================================================================
    // Stage 5: Candy Grams Burst (50% anonymous, privacy checks, 4th-gram cap)
    // =========================================================================
    const s5Start = performance.now();
    presenter.sendJson({ type: 'app_change', appId: 'candy-grams' });
    await Promise.all(
      phoneClients.map((p) =>
        p.client.waitForMessage(
          (m) => m.type === 'stage_sync' && m.appId === 'candy-grams',
          WS_TIMEOUT_MS,
          `stage_sync candy-grams (${p.deviceId})`
        )
      )
    );

    const approvedCandyPhones = phoneClients.filter((p) => !p.banned && p.usernameApproved);
    const candySenderCount = Math.min(approvedCandyPhones.length, scaleCount(phoneCount, 100, 2));
    const candySenders = approvedCandyPhones.slice(0, candySenderCount);
    const expectedRecipientCounts = new Map();
    const expectedGramsById = new Map();

    await Promise.all(
      candySenders.map(async (sender, idx) => {
        const recipient = approvedCandyPhones[(idx + 1) % approvedCandyPhones.length];
        const anonymous = idx < Math.floor(candySenderCount / 2);
        const reqId = `candy_${runId}_${sender.index}`;
        const text = `Secret kind candy note #${sender.index}`;
        const t0 = performance.now();

        sender.client.sendJson({
          type: 'candy_gram_send',
          requestId: reqId,
          toUserId: recipient.deviceId,
          text,
          anonymous
        });

        const res = await sender.client.waitForMessage(
          (m) => m.type === 'moderation_result' && m.requestId === reqId,
          WS_TIMEOUT_MS,
          `candy moderation_result (${sender.deviceId})`
        );
        clientModerationRtts.push(Math.round(performance.now() - t0));
        if (Number.isFinite(res.receipt?.latencyMs)) {
          serverReceiptLatencies.push(res.receipt.latencyMs);
        }
        assert.equal(res.verdict, 'allow');
        assert.equal(res.kind, 'candy_gram');
        assert.equal(res.remainingCandyGrams, 2);
        assert.equal(sender.pendingModRequests.has(reqId), true);

        expectedRecipientCounts.set(
          recipient.deviceId,
          (expectedRecipientCounts.get(recipient.deviceId) || 0) + 1
        );
        expectedGramsById.set(res.gram.id, {
          fromUserId: sender.deviceId,
          fromUsername: sender.username,
          fromGrade: sender.grade,
          toUserId: recipient.deviceId,
          anonymous,
          text
        });
      })
    );

    // 1 sender tests 2nd, 3rd (allowed) and 4th (rejected: candy_limit)
    const capTester = candySenders[0];
    const capRecipient = approvedCandyPhones.find((p) => p.deviceId !== capTester.deviceId);
    assert.ok(capRecipient, 'Need a distinct approved recipient for candy cap test');

    for (const step of [
      { n: 2, anonymous: false, expectedRemaining: 1 },
      { n: 3, anonymous: true, expectedRemaining: 0 }
    ]) {
      const reqId = `candy_cap_${step.n}_${runId}`;
      const text = `Secret kind candy note cap-${step.n}`;
      const t0 = performance.now();
      capTester.client.sendJson({
        type: 'candy_gram_send',
        requestId: reqId,
        toUserId: capRecipient.deviceId,
        text,
        anonymous: step.anonymous
      });
      const res = await capTester.client.waitForMessage(
        (m) => m.type === 'moderation_result' && m.requestId === reqId,
        WS_TIMEOUT_MS,
        `candy cap gram #${step.n}`
      );
      clientModerationRtts.push(Math.round(performance.now() - t0));
      if (Number.isFinite(res.receipt?.latencyMs)) {
        serverReceiptLatencies.push(res.receipt.latencyMs);
      }
      assert.equal(res.verdict, 'allow');
      assert.equal(res.remainingCandyGrams, step.expectedRemaining);

      expectedRecipientCounts.set(
        capRecipient.deviceId,
        (expectedRecipientCounts.get(capRecipient.deviceId) || 0) + 1
      );
      expectedGramsById.set(res.gram.id, {
        fromUserId: capTester.deviceId,
        fromUsername: capTester.username,
        fromGrade: capTester.grade,
        toUserId: capRecipient.deviceId,
        anonymous: step.anonymous,
        text
      });
    }

    // 4th Candy Gram MUST be rejected with action_error { code: 'candy_limit' }
    const capReq4 = `candy_cap_4_${runId}`;
    capTester.client.sendJson({
      type: 'candy_gram_send',
      requestId: capReq4,
      toUserId: capRecipient.deviceId,
      text: 'This 4th candy gram should be blocked',
      anonymous: false
    });
    const capErr4 = await capTester.client.waitForMessage(
      (m) => m.type === 'action_error' && m.requestId === capReq4,
      WS_TIMEOUT_MS,
      '4th candy gram candy_limit'
    );
    assert.equal(capErr4.code, 'candy_limit');

    const totalApprovedGrams = candySenderCount + 2;
    await waitForCondition(
      () => presenterState.candyGrams.length >= totalApprovedGrams,
      WS_TIMEOUT_MS,
      `presenter received ${totalApprovedGrams} stage:candy-gram events`
    );

    await waitForCondition(
      () => {
        for (const [deviceId, expCount] of expectedRecipientCounts.entries()) {
          const phone = approvedCandyPhones.find((p) => p.deviceId === deviceId);
          if (!phone || phone.receivedCandyGrams.length < expCount) return false;
        }
        return true;
      },
      WS_TIMEOUT_MS,
      'all recipient phones received candy_gram_received keepsakes'
    );

    // Privacy assertions on presenter stream
    assert.equal(presenterState.candyGrams.length, totalApprovedGrams);
    let anonStageCount = 0;
    let namedStageCount = 0;
    let presenterTextLeaks = 0;
    let anonIdentityLeaks = 0;
    for (const arc of presenterState.candyGrams) {
      if (Object.prototype.hasOwnProperty.call(arc, 'text') || arc.text !== undefined) {
        presenterTextLeaks += 1;
      }
      if (arc.anonymous) {
        anonStageCount += 1;
        if (
          arc.fromUserId !== null ||
          arc.fromUsername !== null ||
          Object.prototype.hasOwnProperty.call(arc, 'fromGrade') ||
          arc.fromGrade !== undefined
        ) {
          anonIdentityLeaks += 1;
        }
      } else {
        namedStageCount += 1;
        assert.ok(typeof arc.fromUserId === 'string' && arc.fromUserId.length > 0);
        assert.ok(typeof arc.fromUsername === 'string' && arc.fromUsername.length > 0);
        assert.ok(typeof arc.fromGrade === 'string' && arc.fromGrade.length > 0);
      }
    }
    assert.equal(presenterTextLeaks, 0, 'Presenter stage:candy-gram must NEVER contain private text');
    assert.equal(anonIdentityLeaks, 0, 'Anonymous stage:candy-gram must strip sender identity');

    // Keepsake privacy & delivery assertions on recipient phones
    let verifiedKeepsakes = 0;
    for (const phone of approvedCandyPhones) {
      for (const gram of phone.receivedCandyGrams) {
        const exp = expectedGramsById.get(gram.id);
        if (!exp) continue;
        verifiedKeepsakes += 1;
        assert.equal(gram.toUserId, phone.deviceId);
        assert.equal(gram.text, exp.text);
        if (exp.anonymous) {
          if (gram.fromUserId !== null || gram.fromUsername !== null || gram.fromGrade !== undefined) {
            anonIdentityLeaks += 1;
          }
        } else {
          assert.equal(gram.fromUserId, exp.fromUserId);
          assert.equal(gram.fromUsername, exp.fromUsername);
          assert.equal(gram.fromGrade, exp.fromGrade);
        }
      }
    }
    assert.equal(anonIdentityLeaks, 0, 'Anonymous keepsakes must strip sender identity');
    assert.equal(verifiedKeepsakes, totalApprovedGrams);

    const s5Ms = Math.round(performance.now() - s5Start);
    sampleMemory();
    stageReports.push({
      stage: '5. Candy Grams Burst & Privacy',
      result: `${totalApprovedGrams} arcs (${anonStageCount} anon, ${namedStageCount} named), ${verifiedKeepsakes} keepsakes, 4th-gram candy_limit enforced in ${s5Ms}ms`
    });

    // =========================================================================
    // Stage 6: Show's Over + Silent Kill-Switch
    // =========================================================================
    const s6Start = performance.now();
    presenter.sendJson({ type: 'shows_over', redirectUrl: SHOWS_OVER_REDIRECT });
    await waitForCondition(
      () =>
        phoneClients.every((p) =>
          p.showsOverEvents.some(
            (ev) => ev.type === 'shows_over' && ev.redirectUrl === SHOWS_OVER_REDIRECT
          )
        ),
      WS_TIMEOUT_MS,
      `all ${phoneCount} phones received shows_over`
    );

    const statusBeforeKill = presenterState.statusHistory.length;
    presenter.sendJson({ type: 'kill_switch' });

    const closeInfos = await Promise.all(phoneClients.map((p) => p.client.waitForClose(WS_TIMEOUT_MS)));
    for (const info of closeInfos) {
      assert.equal(info.code, 4000, `Expected close code 4000 on kill_switch, got ${info.code}`);
      assert.equal(info.reason, 'stage_ended');
    }

    await waitForCondition(
      () =>
        presenterState.statusHistory
          .slice(statusBeforeKill)
          .some((st) => st.active === false && st.connectedCount === 0),
      WS_TIMEOUT_MS,
      'presenter stage:status { active: false, connectedCount: 0 }'
    );

    const healthRes = await fetch(`${httpBaseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.active, false);
    assert.equal(health.connectedCount, 0);

    const s6Ms = Math.round(performance.now() - s6Start);
    sampleMemory();
    stageReports.push({
      stage: "6. Show's Over & Kill-Switch",
      result: `${phoneCount} phones got shows_over, closed cleanly (4000), stage:status active:false in ${s6Ms}ms`
    });

    // Aggregate metrics
    let totalSent = presenter.stats.messagesSent;
    let totalReceived = presenter.stats.messagesReceived;
    let totalSocketErrors = presenter.stats.errors;
    for (const p of phoneClients) {
      totalSent += p.client.stats.messagesSent;
      totalReceived += p.client.stats.messagesReceived;
      totalSocketErrors += p.client.stats.errors;
    }

    const totalDurationMs = Date.now() - stageStartTime;
    const rttStats = summarizeLatencies(clientModerationRtts);
    const receiptStats = summarizeLatencies(serverReceiptLatencies);
    const peakRssMb = Math.round((peakRssBytes / (1024 * 1024)) * 10) / 10;

    return {
      passed: true,
      phoneCount,
      totalDurationMs,
      connectMs: s1Ms,
      connectRatePerSec,
      totalSent,
      totalReceived,
      totalSocketErrors,
      rttStats,
      receiptStats,
      rateLimitChecks: {
        editCooldownBlocked: editCooldownCount,
        telemetryReactDropped: rateLimitedDrops,
        candyLimitBlocked: 1,
        bannedRetryBlocked: banPhones.length
      },
      privacyChecks: {
        presenterTextLeaks,
        anonIdentityLeaks,
        bannedOrGibberishPersisted,
        keepsakeMatches: verifiedKeepsakes
      },
      peakRssMb,
      stageReports
    };
  } finally {
    await Promise.allSettled([
      presenter ? presenter.closeCleanly() : Promise.resolve(),
      ...phoneClients.map((p) => p.client.closeCleanly())
    ]);
    if (localServer) {
      await localServer.close();
    }
  }
}

function formatSummaryTable(report) {
  const rows = [
    ['Phones Simulated', `${report.phoneCount} concurrent WS clients + 1 presenter`],
    ['Total Elapsed Time', `${(report.totalDurationMs / 1000).toFixed(2)}s`],
    ['Join Connect Rate', `${report.connectRatePerSec} phones/sec (${report.connectMs}ms total)`],
    ['Total Messages', `${report.totalSent.toLocaleString()} sent / ${report.totalReceived.toLocaleString()} received (errors: ${report.totalSocketErrors})`],
    [
      'Moderation RTT (client)',
      `n=${report.rttStats.count} | p50=${report.rttStats.p50}ms | p95=${report.rttStats.p95}ms | p99=${report.rttStats.p99}ms | max=${report.rttStats.max}ms`
    ],
    [
      'Moderation Latency (receipt)',
      `n=${report.receiptStats.count} | p50=${report.receiptStats.p50}ms | p95=${report.receiptStats.p95}ms | p99=${report.receiptStats.p99}ms | max=${report.receiptStats.max}ms`
    ],
    [
      'Rate-Limit Enforcement',
      `edit_cooldown=${report.rateLimitChecks.editCooldownBlocked} | react_drops=${report.rateLimitChecks.telemetryReactDropped} | candy_limit=${report.rateLimitChecks.candyLimitBlocked} | ban_blocks=${report.rateLimitChecks.bannedRetryBlocked}`
    ],
    [
      'Privacy & Persistence',
      `text_leaks=${report.privacyChecks.presenterTextLeaks} | anon_leaks=${report.privacyChecks.anonIdentityLeaks} | bad_wishes=${report.privacyChecks.bannedOrGibberishPersisted} | keepsakes=${report.privacyChecks.keepsakeMatches}`
    ],
    ['Peak Process RSS', `${report.peakRssMb} MB`],
    ['Overall Verdict', report.passed ? 'PASS (0 failures)' : 'FAIL']
  ];

  const keyWidth = Math.max(...rows.map(([k]) => k.length));
  const valWidth = Math.max(...rows.map(([, v]) => v.length));
  const rule = `+${'-'.repeat(keyWidth + 2)}+${'-'.repeat(valWidth + 2)}+`;

  const lines = [
    '',
    '=== Stage Live 300-Phone Load Test Benchmark Summary ===',
    rule,
    ...rows.map(([k, v]) => `| ${k.padEnd(keyWidth)} | ${v.padEnd(valWidth)} |`),
    rule,
    '',
    'Stage Breakdown:'
  ];

  for (const s of report.stageReports) {
    lines.push(`  [PASS] ${s.stage}: ${s.result}`);
  }
  lines.push('');

  return lines.join('\n');
}

function isMainModule() {
  if (typeof process === 'undefined' || !Array.isArray(process.argv) || !process.argv[1]) {
    return false;
  }
  try {
    const entryReal = fs.realpathSync(process.argv[1]);
    const selfReal = fs.realpathSync(fileURLToPath(import.meta.url));
    return pathToFileURL(entryReal).href === pathToFileURL(selfReal).href;
  } catch {
    return import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  }
}

if (isMainModule()) {
  let cli;
  try {
    cli = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[loadtest] ${err.message}`);
    printUsage();
    process.exit(1);
  }

  if (cli.help) {
    printUsage();
    process.exit(0);
  }

  try {
    const report = await runLoadTest({
      phones: cli.phones,
      url: cli.url,
      token: cli.token
    });
    console.log(formatSummaryTable(report));
    process.exitCode = report.passed ? 0 : 1;
  } catch (err) {
    console.error('\n[loadtest] FAILED:', err);
    process.exitCode = 1;
  }
}
