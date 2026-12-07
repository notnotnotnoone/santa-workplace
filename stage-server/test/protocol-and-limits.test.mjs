import test from 'node:test';
import assert from 'node:assert/strict';

import { loadConfig, modelDisplayName } from '../src/config.js';
import {
  AVATAR_SHAPES,
  GRADES,
  SLED_GRADES,
  SLED_ACTIONS,
  GEM_ICONS,
  SLOP_ICONS,
  ORNAMENT_SHAPES,
  MAX_PAYLOAD_BYTES,
  DEFAULT_CITY,
  lookupCity,
  sanitizeText,
  sanitizeUsername,
  sanitizeAvatar,
  sanitizeGrade,
  parseClientMessage,
  normalizeTelemetryGuess,
  normalizeTelemetryReact,
  normalizeShootingStar,
  normalizeSledAction,
  normalizeOrnamentPlace,
  normalizeTrackerVote,
  normalizeSection4Payload
} from '../src/protocol.js';
import { DeviceLimiter } from '../src/rate-limit.js';

test('config: loadConfig resolves defaults and overrides cleanly', () => {
  const defaults = loadConfig();
  assert.equal(defaults.aiProvider, 'openrouter');
  assert.equal(defaults.openrouterDecisionsUrl, 'https://openrouter.ai/api/alpha/decisions');
  assert.equal(defaults.aiModelPrimary, 'baseten/bison-1');
  assert.equal(defaults.aiModelFallback, 'liquid/d1.3-ultra');
  assert.equal(defaults.aiModelSecondary, 'typesafe/jev-1.14');
  assert.equal(defaults.modelDisplayName, 'Bison 1');
  assert.equal(defaults.minModerationHoldMs, 1500);
  assert.equal(defaults.moderationBatchSize, 5);
  assert.equal(defaults.moderationFlushMs, 1500);
  assert.equal(defaults.defaultRedirectUrl, '');

  const custom = loadConfig({
    AI_PROVIDER: 'mock',
    OPENROUTER_API_KEY: '  sk-test  ',
    AI_MODEL_PRIMARY: 'vendor/custom-model-2.0',
    AI_MODEL_DISPLAY_NAME: 'North Pole Moderator',
    MIN_MODERATION_HOLD_MS: '0',
    MODERATION_BATCH_SIZE: '8',
    MODERATION_FLUSH_MS: '900',
    MOCK_LATENCY_MS: '0',
    DEFAULT_REDIRECT_URL: 'https://example.com/thanks',
    STAGE_ADMIN_TOKEN: 'secret-123'
  });

  assert.equal(custom.aiProvider, 'mock');
  assert.equal(custom.openrouterApiKey, 'sk-test');
  assert.equal(custom.modelDisplayName, 'North Pole Moderator');
  assert.equal(custom.minModerationHoldMs, 0);
  assert.equal(custom.moderationBatchSize, 8);
  assert.equal(custom.moderationFlushMs, 900);
  assert.equal(custom.mockLatencyMs, 0);
  assert.equal(custom.defaultRedirectUrl, 'https://example.com/thanks');
  assert.equal(custom.stageAdminToken, 'secret-123');

  const badNums = loadConfig({
    MIN_MODERATION_HOLD_MS: 'not-a-number',
    MODERATION_BATCH_SIZE: '-5'
  });
  assert.equal(badNums.minModerationHoldMs, 1500);
  assert.equal(badNums.moderationBatchSize, 5);
});

test('config: modelDisplayName maps known models, fallbacks, and overrides', () => {
  assert.equal(modelDisplayName('baseten/bison-1'), 'Bison 1');
  assert.equal(modelDisplayName('liquid/d1.3-ultra'), 'Liquid D1.3 Ultra');
  assert.equal(modelDisplayName('typesafe/jev-1.14'), 'Jev 1.14');
  assert.equal(modelDisplayName('acme/snow_owl-3.2'), 'Snow Owl 3.2');
  assert.equal(modelDisplayName('solo-model'), 'Solo Model');
  assert.equal(modelDisplayName(''), 'AI Moderator');
  assert.equal(modelDisplayName('baseten/bison-1', '  Custom Label  '), 'Custom Label');
  assert.equal(modelDisplayName('baseten/bison-1', '   '), 'Bison 1');
});

test('protocol: constants match Section 4 spec', () => {
  assert.deepEqual(AVATAR_SHAPES, ['circle', 'triangle', 'square', 'diamond', 'hex', 'star']);
  assert.deepEqual(GRADES, ['9', '10', '11', '12', 'Staff']);
  assert.deepEqual(SLED_GRADES, ['9', '10', '11', '12']);
  assert.deepEqual(SLED_ACTIONS, ['boost', 'sabotage', 'shield']);
  assert.deepEqual(GEM_ICONS, ['gem', 'spark', 'crown']);
  assert.deepEqual(SLOP_ICONS, ['slop', 'trash', 'skull']);
  assert.deepEqual(ORNAMENT_SHAPES, ['star', 'bauble', 'icicle', 'gift', 'bell', 'snowflake']);
});

test('protocol: sanitizers handle control chars, lengths, avatars, and grades', () => {
  assert.equal(sanitizeText('  hello\x00\x07\n\tworld  ', 50), 'hello world');
  assert.equal(sanitizeText('abcdefghij', 5), 'abcde');
  assert.equal(sanitizeText(null, 20), '');

  assert.equal(sanitizeUsername('  Santa   Claus\x01  '), 'Santa Claus');
  assert.equal(sanitizeUsername('A'.repeat(40)).length, 24);

  const av1 = sanitizeAvatar({ shape: 'star', color: '#ABC' }, 'dev-1');
  assert.deepEqual(av1, { shape: 'star', color: '#aabbcc' });

  const avInvalid = sanitizeAvatar({ shape: 'banana', color: 'red' }, 'dev-42');
  const avRepeat = sanitizeAvatar(null, 'dev-42');
  assert.ok(AVATAR_SHAPES.includes(avInvalid.shape));
  assert.match(avInvalid.color, /^#[0-9a-f]{6}$/);
  assert.deepEqual(avInvalid, avRepeat);

  assert.equal(sanitizeGrade('9'), '9');
  assert.equal(sanitizeGrade(12), '12');
  assert.equal(sanitizeGrade('staff'), 'Staff');
  assert.equal(sanitizeGrade('Staff'), 'Staff');
  assert.equal(sanitizeGrade('13'), undefined);
  assert.equal(sanitizeGrade(''), undefined);
});

test('protocol: lookupCity resolves built-in cities, custom coords, jitter, and Vancouver default', () => {
  assert.deepEqual(DEFAULT_CITY, { city: 'Vancouver, Canada', lat: 49.2827, lon: -123.1207 });

  assert.deepEqual(lookupCity(''), DEFAULT_CITY);
  assert.deepEqual(lookupCity(null), DEFAULT_CITY);
  assert.deepEqual(lookupCity('Unknown Atlantis'), DEFAULT_CITY);
  assert.deepEqual(lookupCity('Vancouver, BC'), DEFAULT_CITY);

  const tokyo = lookupCity('tokyo');
  assert.equal(tokyo.city, 'Tokyo, Japan');
  assert.equal(tokyo.lat, 35.6762);
  assert.equal(tokyo.lon, 139.6503);

  const stJohns = lookupCity("St. John's");
  assert.equal(stJohns.city, "St. John's, Canada");

  const custom = lookupCity('Whistler, Canada', 50.1163, -122.9574);
  assert.deepEqual(custom, { city: 'Whistler, Canada', lat: 50.1163, lon: -122.9574 });

  // Invalid/out-of-range coords fall back to Vancouver
  assert.deepEqual(lookupCity('Nowhere', 95, 200), DEFAULT_CITY);
  assert.deepEqual(lookupCity('Nowhere', null, null), DEFAULT_CITY);

  // Deterministic jitter option
  const j1 = lookupCity('Vancouver', null, null, { jitterSeed: 'device-1' });
  const j2 = lookupCity('Vancouver', null, null, { jitterSeed: 'device-1' });
  assert.deepEqual(j1, j2);
  assert.equal(j1.city, 'Vancouver, Canada');
  assert.ok(Math.abs(j1.lat - DEFAULT_CITY.lat) <= 0.12);
  assert.ok(Math.abs(j1.lon - DEFAULT_CITY.lon) <= 0.12);
});

test('protocol: parseClientMessage enforces 8KB limit and valid JSON object with type', () => {
  const valid = parseClientMessage(JSON.stringify({ type: 'ping', n: 1 }));
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.msg, { type: 'ping', n: 1 });

  // Exact boundary check
  const prefix = '{"type":"x","t":"';
  const suffix = '"}';
  const exact = prefix + 'a'.repeat(MAX_PAYLOAD_BYTES - prefix.length - suffix.length) + suffix;
  assert.equal(Buffer.byteLength(exact, 'utf8'), MAX_PAYLOAD_BYTES);
  assert.equal(parseClientMessage(exact).ok, true);

  // 1 byte over 8KB
  const over = prefix + 'a'.repeat(MAX_PAYLOAD_BYTES - prefix.length - suffix.length + 1) + suffix;
  assert.equal(parseClientMessage(over).ok, false);
  assert.equal(parseClientMessage(over).error, 'payload_too_large');

  // Multi-byte UTF-8 exceeding 8KB even if char count < 8192
  const utf8Over = JSON.stringify({ type: 'wish', text: '❄'.repeat(3000) });
  assert.ok(utf8Over.length < MAX_PAYLOAD_BYTES);
  assert.equal(parseClientMessage(utf8Over).ok, false);
  assert.equal(parseClientMessage(utf8Over).error, 'payload_too_large');

  assert.equal(parseClientMessage('{bad json').error, 'invalid_json');
  assert.equal(parseClientMessage('[]').error, 'invalid_message');
  assert.equal(parseClientMessage('{}').error, 'invalid_message');
  assert.equal(parseClientMessage('{"type":""}').error, 'invalid_message');

  const bytes = new TextEncoder().encode(JSON.stringify({ type: 'hello', ok: true }));
  assert.deepEqual(parseClientMessage(bytes), { ok: true, msg: { type: 'hello', ok: true } });
  assert.deepEqual(parseClientMessage(bytes.buffer), { ok: true, msg: { type: 'hello', ok: true } });
});

test('protocol: Section 4 payload normalizers validate and clamp properly', () => {
  assert.deepEqual(normalizeTelemetryGuess({ guess: 123456.7 }), { ok: true, data: { guess: 123457 } });
  assert.equal(normalizeTelemetryGuess({ guess: -1 }).ok, false);
  assert.equal(normalizeTelemetryGuess({ guess: 1e13 }).ok, false);
  assert.equal(normalizeTelemetryGuess({ guess: null }).ok, false);

  assert.deepEqual(normalizeTelemetryReact({ side: 'gem', icon: 'crown' }), {
    ok: true,
    data: { side: 'gem', icon: 'crown' }
  });
  assert.deepEqual(normalizeTelemetryReact({ side: 'slop' }), {
    ok: true,
    data: { side: 'slop', icon: 'slop' }
  });
  assert.equal(normalizeTelemetryReact({ side: 'gem', icon: 'skull' }).ok, false);
  assert.equal(normalizeTelemetryReact({ side: 'other', icon: 'gem' }).ok, false);

  assert.deepEqual(normalizeShootingStar({ color: '#FFF', angle: 250, power: 1.8 }), {
    ok: true,
    data: { color: '#ffffff', angle: 180, power: 1 }
  });
  assert.deepEqual(normalizeShootingStar({ color: 'bad', angle: -250, power: -0.5 }), {
    ok: true,
    data: { color: '#fde68a', angle: -180, power: 0 }
  });

  assert.deepEqual(normalizeSledAction({ grade: '10', action: 'boost', targetGrade: '11' }), {
    ok: true,
    data: { grade: '10', action: 'boost' }
  });
  assert.deepEqual(normalizeSledAction({ grade: '9', action: 'sabotage', targetGrade: '12' }), {
    ok: true,
    data: { grade: '9', action: 'sabotage', targetGrade: '12' }
  });
  assert.equal(normalizeSledAction({ grade: '9', action: 'sabotage', targetGrade: '9' }).ok, false);
  assert.equal(normalizeSledAction({ grade: 'Staff', action: 'boost' }).ok, false);

  assert.deepEqual(normalizeOrnamentPlace({ shape: 'star', color: '#123456', x: 1.5, y: -0.2 }), {
    ok: true,
    data: { shape: 'star', color: '#123456', x: 1, y: 0 }
  });
  assert.equal(normalizeOrnamentPlace({ shape: 'unknown', x: 0.5, y: 0.5 }).ok, false);
  assert.equal(normalizeOrnamentPlace({ shape: 'bell', x: 'abc', y: 0.5 }).ok, false);

  assert.deepEqual(normalizeTrackerVote({ kind: 'detour', choice: '  Tokyo\x00  ' }), {
    ok: true,
    data: { kind: 'detour', choice: 'Tokyo' }
  });
  assert.deepEqual(normalizeTrackerVote({ kind: 'boost' }), {
    ok: true,
    data: { kind: 'boost' }
  });
  assert.equal(normalizeTrackerVote({ kind: 'detour', choice: '   ' }).ok, false);
  assert.equal(normalizeSection4Payload('tracker-vote', { kind: 'boost' }).ok, true);
});

test('rate-limit: sliding window limits (telemetry-react, shooting-star, tracker-vote)', () => {
  let clock = 10_000;
  const limiter = new DeviceLimiter({ now: () => clock });

  // telemetry-react: 10 per 1000ms
  for (let i = 0; i < 10; i++) {
    const res = limiter.consume('dev-a', 'telemetry-react');
    assert.equal(res.allowed, true);
    assert.equal(res.remaining, 9 - i);
  }
  const blockedReact = limiter.consume('dev-a', 'telemetry-react');
  assert.equal(blockedReact.allowed, false);
  assert.equal(blockedReact.code, 'rate_limited');
  assert.equal(blockedReact.retryAfterMs, 1000);

  // Separate device unaffected
  assert.equal(limiter.consume('dev-b', 'telemetry-react').allowed, true);

  // Still blocked at +999ms, allowed at +1000ms
  clock += 999;
  assert.equal(limiter.consume('dev-a', 'telemetry-react').allowed, false);
  clock += 1;
  assert.equal(limiter.consume('dev-a', 'telemetry-react').allowed, true);

  // shooting-star: 3 per 1000ms
  for (let i = 0; i < 3; i++) {
    assert.equal(limiter.consume('dev-a', 'shooting-star').allowed, true);
  }
  assert.equal(limiter.consume('dev-a', 'shooting-star').allowed, false);
  clock += 1000;
  assert.equal(limiter.consume('dev-a', 'shooting-star').allowed, true);

  // tracker-vote: 2 per 1000ms
  assert.equal(limiter.consume('dev-a', 'tracker-vote').allowed, true);
  assert.equal(limiter.consume('dev-a', 'tracker-vote').allowed, true);
  assert.equal(limiter.consume('dev-a', 'tracker-vote').allowed, false);
  clock += 1000;
  assert.equal(limiter.consume('dev-a', 'tracker-vote').allowed, true);
});

test('rate-limit: cooldown limits (sled-action 1500ms, ornament-place 1000ms)', () => {
  let clock = 50_000;
  const limiter = new DeviceLimiter({ now: () => clock });

  assert.equal(limiter.consume('dev-1', 'sled-action').allowed, true);
  clock += 1499;
  const sledBlocked = limiter.consume('dev-1', 'sled-action');
  assert.equal(sledBlocked.allowed, false);
  assert.equal(sledBlocked.code, 'cooldown');
  assert.equal(sledBlocked.retryAfterMs, 1);

  clock += 1;
  assert.equal(limiter.consume('dev-1', 'sled-action').allowed, true);

  assert.equal(limiter.consume('dev-1', 'ornament-place').allowed, true);
  clock += 999;
  const ornBlocked = limiter.consume('dev-1', 'ornament-place');
  assert.equal(ornBlocked.allowed, false);
  assert.equal(ornBlocked.retryAfterMs, 1);
  clock += 1;
  assert.equal(limiter.consume('dev-1', 'ornament-place').allowed, true);
});

test('rate-limit: wish-edit (3 lifetime + 15000ms cooldown) and candy-gram (3 lifetime)', () => {
  let clock = 100_000;
  const limiter = new DeviceLimiter({ now: () => clock });

  // Edit 1
  const e1 = limiter.consume('dev-w', 'wish-edit');
  assert.equal(e1.allowed, true);
  assert.equal(e1.remaining, 2);

  // Cooldown active for 15000ms
  clock += 14_999;
  const cd = limiter.consume('dev-w', 'wish-edit');
  assert.equal(cd.allowed, false);
  assert.equal(cd.code, 'edit_cooldown');
  assert.equal(cd.retryAfterMs, 1);

  // Edit 2
  clock += 1;
  assert.equal(limiter.consume('dev-w', 'wish-edit').allowed, true);

  // Edit 3
  clock += 15_000;
  const e3 = limiter.consume('dev-w', 'wish-edit');
  assert.equal(e3.allowed, true);
  assert.equal(e3.remaining, 0);

  // Edit 4 rejected permanently even after cooldown passes
  clock += 60_000;
  const e4 = limiter.consume('dev-w', 'wish-edit');
  assert.equal(e4.allowed, false);
  assert.equal(e4.code, 'edit_limit');

  // External persisted state check
  const extCool = limiter.check('dev-ext', 'wish-edit', { count: 1, lastEditAt: clock - 5000 });
  assert.equal(extCool.allowed, false);
  assert.equal(extCool.code, 'edit_cooldown');
  assert.equal(extCool.retryAfterMs, 10_000);

  const extLimit = limiter.check('dev-ext', 'wish-edit', { count: 3, lastEditAt: clock - 99_000 });
  assert.equal(extLimit.allowed, false);
  assert.equal(extLimit.code, 'edit_limit');

  // Candy gram: 3 lifetime
  for (let i = 0; i < 3; i++) {
    const cg = limiter.consume('dev-c', 'candy-gram');
    assert.equal(cg.allowed, true);
    assert.equal(cg.remaining, 2 - i);
  }
  const cg4 = limiter.consume('dev-c', 'candy-gram');
  assert.equal(cg4.allowed, false);
  assert.equal(cg4.code, 'candy_limit');

  assert.equal(limiter.check('dev-ext', 'candy-gram', { count: 3 }).code, 'candy_limit');
});

test('rate-limit: cleanup frees ephemeral socket memory while keeping lifetime caps', () => {
  const limiter = new DeviceLimiter({ now: () => 1000 });
  limiter.consume('dev-x', 'telemetry-react');
  limiter.consume('dev-x', 'sled-action');
  limiter.consume('dev-x', 'candy-gram');
  assert.equal(limiter.activeDeviceCount, 1);

  limiter.cleanup('dev-x');
  assert.equal(limiter.activeDeviceCount, 0);

  // Lifetime cap still enforced
  assert.equal(limiter.check('dev-x', 'candy-gram').remaining, 2);
});
