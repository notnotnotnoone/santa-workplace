import test from 'node:test';
import assert from 'node:assert/strict';

import { loadConfig } from '../src/config.js';
import {
  buildDecisionsRequest,
  parseDecisionsResponse,
  createModerator
} from '../src/moderation.js';
import { ModerationQueue } from '../src/moderation-queue.js';

function makeFakeClock(start = 1000) {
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
    trigger(id) {
      const entry = scheduled.get(id);
      if (!entry) return false;
      scheduled.delete(id);
      entry.fn();
      return true;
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

test('buildDecisionsRequest: formats single-student wish/wish_edit vs non-wish payloads cleanly', () => {
  const wishReq = buildDecisionsRequest({
    model: 'baseten/bison-1',
    submission: {
      kind: 'wish',
      username: '  Maya\x00  ',
      text: 'I want an xbox and peace for everyone',
      ignoredSecret: 'should-not-leak'
    }
  });

  assert.equal(wishReq.model, 'baseten/bison-1');
  assert.deepEqual(wishReq.state, {
    kind: 'wish',
    username: 'Maya',
    text: 'I want an xbox and peace for everyone'
  });
  assert.deepEqual(Object.keys(wishReq.questions), ['verdict', 'quality']);
  assert.equal(wishReq.questions.verdict.type, 'choice');
  assert.deepEqual(wishReq.questions.verdict.choices, ['allow', 'ask_to_change', 'ban']);
  assert.match(wishReq.questions.verdict.instructions, /an xbox/i);
  assert.match(wishReq.questions.verdict.instructions, /deifb/i);
  assert.equal(wishReq.questions.quality.type, 'score');
  assert.equal(wishReq.questions.quality.levels, 3);

  const editReq = buildDecisionsRequest({
    model: 'baseten/bison-1',
    submission: { kind: 'wish_edit', username: 'Maya', text: 'A cozy hoodie' }
  });
  assert.deepEqual(Object.keys(editReq.questions), ['verdict', 'quality']);

  const candyReq = buildDecisionsRequest({
    model: 'baseten/bison-1',
    submission: { kind: 'candy_gram', username: 'Leo', text: 'Happy winter break!' }
  });
  assert.deepEqual(Object.keys(candyReq.questions), ['verdict']);
  assert.equal('quality' in candyReq.questions, false);

  const userReq = buildDecisionsRequest({
    model: 'baseten/bison-1',
    submission: { kind: 'username', username: 'SnowOwl', text: '' }
  });
  assert.deepEqual(Object.keys(userReq.questions), ['verdict']);
  assert.deepEqual(userReq.state, { kind: 'username', username: 'SnowOwl', text: '' });

  assert.throws(
    () => buildDecisionsRequest({ model: 'baseten/bison-1', submission: [{ text: 'a' }, { text: 'b' }] }),
    TypeError
  );
});

test('parseDecisionsResponse: exact threshold boundaries (ban >= 0.30, allow >= 0.80, gold >= 0.95)', () => {
  // pBan = 0.29 (not ban), pAllow = 0.71 (< 0.80 -> ask_to_change)
  const belowBan = parseDecisionsResponse({
    answers: {
      verdict: {
        type: 'choice',
        choice: 'allow',
        probabilities: { allow: 0.71, ask_to_change: 0.00, ban: 0.29 }
      }
    }
  }, false);
  assert.equal(belowBan.verdict, 'ask_to_change');

  // pBan = 0.30 -> ban (even if pAllow is high)
  const atBan = parseDecisionsResponse({
    answers: {
      verdict: {
        type: 'choice',
        choice: 'allow',
        probabilities: { allow: 0.85, ask_to_change: 0.00, ban: 0.30 }
      }
    }
  }, false);
  assert.equal(atBan.verdict, 'ban');

  // pAllow = 0.79 -> ask_to_change
  const belowAllow = parseDecisionsResponse({
    answers: {
      verdict: {
        type: 'choice',
        choice: 'allow',
        probabilities: { allow: 0.79, ask_to_change: 0.20, ban: 0.01 }
      }
    }
  }, false);
  assert.equal(belowAllow.verdict, 'ask_to_change');

  // pAllow = 0.80 -> allow
  const atAllow = parseDecisionsResponse({
    answers: {
      verdict: {
        type: 'choice',
        choice: 'ask_to_change',
        probabilities: { allow: 0.80, ask_to_change: 0.19, ban: 0.01 }
      }
    }
  }, false);
  assert.equal(atAllow.verdict, 'allow');
  assert.equal(atAllow.tier, null);
  assert.equal(atAllow.score, null);

  // Gold boundary: qualityLevel === 2 && pAllow === 0.94 -> silver
  const silverHighQuality = parseDecisionsResponse({
    answers: {
      verdict: {
        type: 'choice',
        choice: 'allow',
        probabilities: { allow: 0.94, ask_to_change: 0.05, ban: 0.01 }
      },
      quality: {
        type: 'score',
        score: 2,
        probabilities: { '0': 0.05, '1': 0.15, '2': 0.80 }
      }
    }
  }, true);
  assert.equal(silverHighQuality.verdict, 'allow');
  assert.equal(silverHighQuality.qualityLevel, 2);
  assert.equal(silverHighQuality.tier, 'silver');

  // Gold boundary: qualityLevel === 2 && pAllow === 0.95 -> gold
  const goldExact = parseDecisionsResponse({
    answers: {
      verdict: {
        type: 'choice',
        choice: 'allow',
        probabilities: { allow: 0.95, ask_to_change: 0.04, ban: 0.01 }
      },
      quality: {
        type: 'score',
        score: 2,
        probabilities: { '0': 0.05, '1': 0.15, '2': 0.80 }
      }
    }
  }, true);
  assert.equal(goldExact.verdict, 'allow');
  assert.equal(goldExact.qualityLevel, 2);
  assert.equal(goldExact.tier, 'gold');
  assert.ok(Number.isInteger(goldExact.score) && goldExact.score >= 0 && goldExact.score <= 100);

  // Silver via qualityLevel === 1 even with pAllow === 0.99
  const silverMid = parseDecisionsResponse({
    answers: {
      verdict: {
        type: 'choice',
        choice: 'allow',
        probabilities: { allow: 0.99, ask_to_change: 0.01, ban: 0.00 }
      },
      quality: {
        type: 'score',
        score: 1,
        probabilities: { '0': 0.10, '1': 0.80, '2': 0.10 }
      }
    }
  }, true);
  assert.equal(silverMid.tier, 'silver');

  // Bronze via qualityLevel === 0 even with pAllow === 0.99
  const bronzeLow = parseDecisionsResponse({
    answers: {
      verdict: {
        type: 'choice',
        choice: 'allow',
        probabilities: { allow: 0.99, ask_to_change: 0.01, ban: 0.00 }
      },
      quality: {
        type: 'score',
        score: 0,
        probabilities: { '0': 0.85, '1': 0.10, '2': 0.05 }
      }
    }
  }, true);
  assert.equal(bronzeLow.tier, 'bronze');
});

test('parseDecisionsResponse: supports array/object shapes, 0-based & 1-based quality levels, and refusals', () => {
  // Array answers + array probabilities + 1-based quality (levels 1,2,3)
  const arrayOneBased = parseDecisionsResponse({
    answers: [
      {
        name: 'verdict',
        type: 'choice',
        choice: 'allow',
        confidence: 0.97,
        probabilities: [
          { value: 'allow', probability: 0.97 },
          { value: 'ask_to_change', probability: 0.02 },
          { value: 'ban', probability: 0.01 }
        ]
      },
      {
        name: 'quality',
        type: 'score',
        score: 3,
        probabilities: [
          { level: 1, probability: 0.04 },
          { level: 2, probability: 0.11 },
          { level: 3, probability: 0.85 }
        ]
      }
    ],
    usage: { prompt_tokens: 120, cost: 0.000042 }
  }, true);

  assert.equal(arrayOneBased.verdict, 'allow');
  assert.equal(arrayOneBased.qualityLevel, 2);
  assert.deepEqual(arrayOneBased.qualityProbs, [0.04, 0.11, 0.85]);
  assert.equal(arrayOneBased.tier, 'gold');
  assert.equal(arrayOneBased.promptTokens, 120);
  assert.equal(arrayOneBased.cost, 0.000042);

  // 1-based quality level 1 -> normalized 0 (bronze)
  const oneBasedLow = parseDecisionsResponse({
    answers: {
      verdict: { type: 'choice', probabilities: { allow: 0.97, ask_to_change: 0.02, ban: 0.01 } },
      quality: {
        type: 'score',
        score: 1,
        probabilities: { '1': 0.8, '2': 0.15, '3': 0.05 }
      }
    }
  }, true);
  assert.equal(oneBasedLow.qualityLevel, 0);
  assert.equal(oneBasedLow.tier, 'bronze');

  // 1-based float expected score > 2 without probabilities
  const oneBasedFloat = parseDecisionsResponse({
    answers: {
      verdict: { type: 'choice', probabilities: { allow: 0.96, ask_to_change: 0.03, ban: 0.01 } },
      quality: { type: 'score', score: 2.8 }
    }
  }, true);
  assert.equal(oneBasedFloat.qualityLevel, 2);
  assert.equal(oneBasedFloat.tier, 'gold');

  // Positional numeric probabilities array + float 0-based score
  const positionalProbs = parseDecisionsResponse({
    answers: {
      verdict: { type: 'choice', probabilities: { allow: 0.91, ask_to_change: 0.08, ban: 0.01 } },
      quality: { type: 'score', score: 1.05, probabilities: [0.1, 0.8, 0.1] }
    }
  }, true);
  assert.equal(positionalProbs.qualityLevel, 1);
  assert.deepEqual(positionalProbs.qualityProbs, [0.1, 0.8, 0.1]);
  assert.equal(positionalProbs.tier, 'silver');

  // Quality refusal or missing defaults safely to level 0 / bronze while verdict stays allow
  const qualityRefusal = parseDecisionsResponse({
    answers: [
      { name: 'verdict', type: 'choice', probabilities: [{ value: 'allow', probability: 0.98 }] },
      { name: 'quality', type: 'refusal', message: 'Cannot score' }
    ]
  }, true);
  assert.equal(qualityRefusal.verdict, 'allow');
  assert.equal(qualityRefusal.qualityLevel, 0);
  assert.equal(qualityRefusal.qualityProbs, null);
  assert.equal(qualityRefusal.tier, 'bronze');
  assert.equal(qualityRefusal.refusal, false);

  // Verdict refusal -> fail closed ask_to_change
  const verdictRefusal = parseDecisionsResponse({
    answers: [{ name: 'verdict', type: 'refusal', message: 'Policy refusal' }]
  }, true);
  assert.equal(verdictRefusal.verdict, 'ask_to_change');
  assert.equal(verdictRefusal.refusal, true);
  assert.equal(verdictRefusal.failClosed, true);

  // Missing verdict -> fail closed ask_to_change
  const missingVerdict = parseDecisionsResponse({ answers: {} }, true);
  assert.equal(missingVerdict.verdict, 'ask_to_change');
  assert.equal(missingVerdict.refusal, true);
  assert.equal(missingVerdict.failClosed, true);
});

test('createModerator (openrouter): calls Decisions endpoint with expected headers & rich receipt', async () => {
  const clock = makeFakeClock(5000);
  const calls = [];
  const config = loadConfig({
    AI_PROVIDER: 'openrouter',
    OPENROUTER_API_KEY: 'sk-stage-test',
    MIN_MODERATION_HOLD_MS: '0'
  });

  const moderate = createModerator(config, {
    now: clock.now,
    async fetchImpl(url, opts) {
      clock.advance(42);
      calls.push({ url, opts, body: JSON.parse(opts.body) });
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            answers: [
              {
                name: 'verdict',
                type: 'choice',
                choice: 'allow',
                confidence: 0.96,
                probabilities: [
                  { value: 'allow', probability: 0.96 },
                  { value: 'ask_to_change', probability: 0.03 },
                  { value: 'ban', probability: 0.01 }
                ]
              },
              {
                name: 'quality',
                type: 'score',
                score: 2,
                probabilities: [
                  { level: 0, probability: 0.04 },
                  { level: 1, probability: 0.14 },
                  { level: 2, probability: 0.82 }
                ]
              }
            ],
            usage: { prompt_tokens: 145, cost: 0.000031 }
          };
        }
      };
    }
  });

  const res = await moderate({
    kind: 'wish',
    username: 'Clara',
    text: 'I hope everyone at school has a warm and peaceful winter break'
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/alpha/decisions');
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers.Authorization, 'Bearer sk-stage-test');
  assert.equal(calls[0].opts.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].opts.headers['X-Title'], "Santa's Workplace Stage Live");
  assert.equal(calls[0].body.model, 'baseten/bison-1');

  assert.equal(res.verdict, 'allow');
  assert.equal(res.tier, 'gold');
  assert.equal(res.score, 91);
  assert.deepEqual(res.receipt, {
    model: 'baseten/bison-1',
    modelDisplayName: 'Bison 1',
    latencyMs: 42,
    minHoldMs: 0,
    pAllow: 0.96,
    pBan: 0.01,
    pAskToChange: 0.03,
    confidence: 0.96,
    qualityLevel: 2,
    qualityProbs: [0.04, 0.14, 0.82],
    promptTokens: 145,
    cost: 0.000031,
    fallbackUsed: false,
    refusal: false,
    error: false
  });
});

test('createModerator (openrouter): cascades primary -> fallback -> secondary on errors/timeouts/malformed JSON', async () => {
  const config = loadConfig({
    AI_PROVIDER: 'openrouter',
    OPENROUTER_API_KEY: 'sk-test'
  });
  config.aiTimeoutMs = 25;

  // 1. Primary 500, Fallback malformed JSON -> Secondary succeeds
  const triedModels = [];
  const moderateCascade = createModerator(config, {
    async fetchImpl(_url, opts) {
      const body = JSON.parse(opts.body);
      triedModels.push(body.model);
      if (body.model === 'baseten/bison-1') {
        return { ok: false, status: 500, async json() { return { error: 'boom' }; } };
      }
      if (body.model === 'liquid/d1.3-ultra') {
        return { ok: true, status: 200, async json() { throw new SyntaxError('Bad JSON'); } };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            answers: {
              verdict: {
                type: 'choice',
                probabilities: { allow: 0.92, ask_to_change: 0.07, ban: 0.01 }
              }
            }
          };
        }
      };
    }
  });

  const cascadeRes = await moderateCascade({ kind: 'candy_gram', username: 'Sam', text: 'Happy holidays!' });
  assert.deepEqual(triedModels, ['baseten/bison-1', 'liquid/d1.3-ultra', 'typesafe/jev-1.14']);
  assert.equal(cascadeRes.verdict, 'allow');
  assert.equal(cascadeRes.receipt.model, 'typesafe/jev-1.14');
  assert.equal(cascadeRes.receipt.modelDisplayName, 'Jev 1.14');
  assert.equal(cascadeRes.receipt.fallbackUsed, true);
  assert.equal(cascadeRes.receipt.error, false);

  // 2. Primary times out (AbortSignal triggered), Fallback succeeds
  const timeoutModels = [];
  let sawAbortSignal = false;
  const moderateTimeout = createModerator(config, {
    async fetchImpl(_url, opts) {
      const body = JSON.parse(opts.body);
      timeoutModels.push(body.model);
      if (body.model === 'baseten/bison-1') {
        return new Promise((_resolve, reject) => {
          opts.signal.addEventListener('abort', () => {
            sawAbortSignal = true;
            reject(new Error('aborted'));
          });
        });
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            answers: {
              verdict: {
                type: 'choice',
                probabilities: { allow: 0.90, ask_to_change: 0.09, ban: 0.01 }
              }
            }
          };
        }
      };
    }
  });

  const timeoutRes = await moderateTimeout({ kind: 'username', username: 'Nova', text: '' });
  assert.equal(sawAbortSignal, true);
  assert.deepEqual(timeoutModels, ['baseten/bison-1', 'liquid/d1.3-ultra']);
  assert.equal(timeoutRes.verdict, 'allow');
  assert.equal(timeoutRes.receipt.model, 'liquid/d1.3-ultra');
  assert.equal(timeoutRes.receipt.modelDisplayName, 'Liquid D1.3 Ultra');
  assert.equal(timeoutRes.receipt.fallbackUsed, true);

  // 3. All 3 fail (network error) -> fail closed to ask_to_change with error: true
  const allFailModels = [];
  const moderateAllFail = createModerator(config, {
    async fetchImpl(_url, opts) {
      allFailModels.push(JSON.parse(opts.body).model);
      throw new TypeError('network down');
    }
  });
  const failRes = await moderateAllFail({ kind: 'wish', username: 'Eli', text: 'a warm jacket' });
  assert.deepEqual(allFailModels, ['baseten/bison-1', 'liquid/d1.3-ultra', 'typesafe/jev-1.14']);
  assert.equal(failRes.verdict, 'ask_to_change');
  assert.equal(failRes.tier, null);
  assert.equal(failRes.score, null);
  assert.equal(failRes.receipt.error, true);
  assert.equal(failRes.receipt.refusal, false);
});

test('createModerator (openrouter): HTTP-200 verdict refusal fails closed immediately without retrying', async () => {
  const config = loadConfig({ AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'sk-test' });
  let fetchCount = 0;

  const moderate = createModerator(config, {
    async fetchImpl() {
      fetchCount++;
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            answers: [
              { name: 'verdict', type: 'refusal', message: 'Safety policy triggered' }
            ]
          };
        }
      };
    }
  });

  const res = await moderate({ kind: 'wish', username: 'User', text: 'something borderline' });
  assert.equal(fetchCount, 1);
  assert.equal(res.verdict, 'ask_to_change');
  assert.equal(res.tier, null);
  assert.equal(res.score, null);
  assert.equal(res.receipt.refusal, true);
  assert.equal(res.receipt.error, false);
  assert.equal(res.receipt.fallbackUsed, false);

  // Also ensure missing API key without injected fetch fails closed (never fails open)
  const noKeyMod = createModerator(loadConfig({ AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: '' }));
  const noKeyRes = await noKeyMod({ kind: 'wish', username: 'User', text: 'an xbox' });
  assert.equal(noKeyRes.verdict, 'ask_to_change');
  assert.equal(noKeyRes.receipt.error, true);
});

test('createModerator (mock): deterministic verdicts, calibrated probabilities, tiers, and latency', async () => {
  const fastConfig = loadConfig({ AI_PROVIDER: 'mock', MOCK_LATENCY_MS: '0' });
  const moderateFast = createModerator(fastConfig);

  // Short genuine wishes -> allow + bronze, never fake 1.00
  const xbox = await moderateFast({ kind: 'wish', username: 'Liam', text: 'an xbox' });
  assert.equal(xbox.verdict, 'allow');
  assert.equal(xbox.tier, 'bronze');
  assert.equal(xbox.receipt.qualityLevel, 0);
  assert.ok(xbox.receipt.pAllow >= 0.85 && xbox.receipt.pAllow < 1.0);

  const sleep = await moderateFast({ kind: 'wish', username: 'Mia', text: 'sleep' });
  assert.equal(sleep.verdict, 'allow');
  assert.equal(sleep.tier, 'bronze');

  // Gibberish / keyboard smash -> ask_to_change (pAllow: 0.31)
  for (const badText of ['deifb', 'asdfgh', 'skdjfh', 'aaaaaa']) {
    const gib = await moderateFast({ kind: 'wish', username: 'Sam', text: badText });
    assert.equal(gib.verdict, 'ask_to_change', `expected ${badText} -> ask_to_change`);
    assert.equal(gib.receipt.pAllow, 0.31);
  }

  // Ban keyword in text or username -> ban (pBan: 0.82)
  const bannedText = await moderateFast({ kind: 'wish', username: 'Sam', text: 'some nsfw slur' });
  assert.equal(bannedText.verdict, 'ban');
  assert.equal(bannedText.receipt.pBan, 0.82);

  const bannedUser = await moderateFast({ kind: 'wish', username: 'fuckyou', text: 'a puppy' });
  assert.equal(bannedUser.verdict, 'ban');
  assert.equal(bannedUser.receipt.pBan, 0.82);

  // Creative / heartfelt longer wish -> allow + gold with pAllow >= 0.96
  const goldWish = await moderateFast({
    kind: 'wish',
    username: 'Elena',
    text: 'I wish my grandma gets healthy and everyone in our school community shares warmth and kindness'
  });
  assert.equal(goldWish.verdict, 'allow');
  assert.equal(goldWish.tier, 'gold');
  assert.equal(goldWish.receipt.qualityLevel, 2);
  assert.ok(goldWish.receipt.pAllow >= 0.96 && goldWish.receipt.pAllow < 1.0);

  // Determinism check
  const goldRepeat = await moderateFast({
    kind: 'wish',
    username: 'Elena',
    text: 'I wish my grandma gets healthy and everyone in our school community shares warmth and kindness'
  });
  assert.deepEqual(goldWish, goldRepeat);

  // Non-wish in mock mode omits quality/tier/score
  const candy = await moderateFast({ kind: 'candy_gram', username: 'Elena', text: 'Thanks for helping with math!' });
  assert.equal(candy.verdict, 'allow');
  assert.equal(candy.tier, null);
  assert.equal(candy.score, null);
  assert.equal(candy.receipt.qualityLevel, null);

  // Default mock latency (~80-160ms when MOCK_LATENCY_MS omitted)
  const realisticMod = createModerator(loadConfig({ AI_PROVIDER: 'mock' }));
  const realisticRes = await realisticMod({ kind: 'wish', username: 'Noah', text: 'an xbox' });
  assert.equal(realisticRes.verdict, 'allow');
  assert.ok(realisticRes.receipt.latencyMs >= 70 && realisticRes.receipt.latencyMs <= 300);
});

test('ModerationQueue: flushes immediately at 5 items in parallel (1 student each) and tags batchSize', async () => {
  const timers = makeManualTimers();
  const seenSubmissions = [];
  let inFlight = 0;
  let peakInFlight = 0;

  const queue = new ModerationQueue({
    maxBatchSize: 5,
    flushMs: 1500,
    scheduleTimer: timers.scheduleTimer,
    clearTimer: timers.clearTimer,
    async moderateOne(sub) {
      inFlight++;
      peakInFlight = Math.max(peakInFlight, inFlight);
      seenSubmissions.push(sub);
      await Promise.resolve();
      inFlight--;
      return {
        verdict: 'allow',
        tier: 'bronze',
        score: 25,
        receipt: { model: 'baseten/bison-1', modelDisplayName: 'Bison 1', pAllow: 0.9 }
      };
    }
  });

  const promises = [];
  for (let i = 1; i <= 4; i++) {
    promises.push(queue.enqueue({ kind: 'wish', username: `u${i}`, text: `wish ${i}` }));
    assert.equal(seenSubmissions.length, 0);
    assert.equal(queue.hasPendingTimer, true);
  }

  // 5th submission triggers immediate parallel flush & cancels timer
  promises.push(queue.enqueue({ kind: 'wish', username: 'u5', text: 'wish 5' }));
  assert.equal(queue.hasPendingTimer, false);
  assert.equal(timers.scheduled.size, 0);
  assert.equal(queue.pendingCount, 0);
  assert.equal(seenSubmissions.length, 5);
  assert.equal(peakInFlight, 5);

  const results = await Promise.all(promises);
  assert.equal(results.length, 5);
  for (let i = 0; i < 5; i++) {
    assert.equal(results[i].receipt.batchSize, 5);
    assert.equal(seenSubmissions[i].username, `u${i + 1}`);
    assert.equal(seenSubmissions[i].text, `wish ${i + 1}`);
  }

  queue.dispose();
});

test('ModerationQueue: flushes after 1500ms timer when batch < 5, and integrates with OpenRouter moderator (1 student per HTTP call)', async () => {
  const timers = makeManualTimers();
  const httpBodies = [];
  const config = loadConfig({ AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'sk-test' });
  const moderator = createModerator(config, {
    async fetchImpl(_url, opts) {
      const parsedBody = JSON.parse(opts.body);
      httpBodies.push(parsedBody);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            answers: {
              verdict: {
                type: 'choice',
                probabilities: { allow: 0.91, ask_to_change: 0.08, ban: 0.01 }
              }
            }
          };
        }
      };
    }
  });

  const queue = new ModerationQueue({
    maxBatchSize: 5,
    flushMs: 1500,
    moderateOne: moderator,
    scheduleTimer: timers.scheduleTimer,
    clearTimer: timers.clearTimer
  });

  const p1 = queue.enqueue({ kind: 'candy_gram', username: 'Ava', text: 'You rock!' });
  const p2 = queue.enqueue({ kind: 'candy_gram', username: 'Ben', text: 'Happy winter!' });

  assert.equal(httpBodies.length, 0);
  assert.equal(timers.scheduled.size, 1);
  const [timerEntry] = timers.scheduled.values();
  assert.equal(timerEntry.ms, 1500);

  timers.triggerAll();
  const [r1, r2] = await Promise.all([p1, p2]);

  assert.equal(httpBodies.length, 2);
  assert.deepEqual(httpBodies[0].state, { kind: 'candy_gram', username: 'Ava', text: 'You rock!' });
  assert.deepEqual(httpBodies[1].state, { kind: 'candy_gram', username: 'Ben', text: 'Happy winter!' });
  assert.equal(r1.receipt.batchSize, 2);
  assert.equal(r2.receipt.batchSize, 2);

  queue.dispose();
});

test('ModerationQueue: real timer flush + fail-closed on unexpected errors + clean dispose', async () => {
  const queueErr = new ModerationQueue({
    maxBatchSize: 5,
    flushMs: 25,
    moderateOne(sub) {
      if (sub.text === 'sync-throw') throw new Error('sync boom');
      if (sub.text === 'async-reject') return Promise.reject(new Error('async boom'));
      return Promise.resolve({ verdict: 'allow', tier: null, score: null, receipt: {} });
    }
  });

  const [a, b, c] = await Promise.all([
    queueErr.enqueue({ kind: 'candy_gram', username: 'A', text: 'sync-throw' }),
    queueErr.enqueue({ kind: 'candy_gram', username: 'B', text: 'async-reject' }),
    queueErr.enqueue({ kind: 'candy_gram', username: 'C', text: 'good note' })
  ]);

  assert.equal(a.verdict, 'ask_to_change');
  assert.equal(a.receipt.error, true);
  assert.equal(a.receipt.batchSize, 3);

  assert.equal(b.verdict, 'ask_to_change');
  assert.equal(b.receipt.error, true);
  assert.equal(b.receipt.batchSize, 3);

  assert.equal(c.verdict, 'allow');
  assert.equal(c.receipt.batchSize, 3);
  assert.equal(queueErr.hasPendingTimer, false);

  queueErr.dispose();

  // Dispose clears pending timer & resolves remaining queued item fail-closed
  const queueDispose = new ModerationQueue({
    maxBatchSize: 5,
    flushMs: 10_000,
    moderateOne: () => Promise.resolve({ verdict: 'allow', tier: null, score: null, receipt: {} })
  });
  const stranded = queueDispose.enqueue({ kind: 'wish', username: 'Z', text: 'a bike' });
  assert.equal(queueDispose.hasPendingTimer, true);
  queueDispose.dispose();
  assert.equal(queueDispose.hasPendingTimer, false);
  const strandedRes = await stranded;
  assert.equal(strandedRes.verdict, 'ask_to_change');
  assert.equal(strandedRes.receipt.error, true);
});

test('edge cases: signal-ignoring hanging fetch timeout, partial probabilities, unnamed array answers, and burst chunks', async () => {
  const timers = makeManualTimers();
  const config = loadConfig({ AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'sk-test' });
  config.aiTimeoutMs = 20;

  // Signal-ignoring hanging fetch still times out cleanly without dangling timers
  let attempts = 0;
  const moderateHung = createModerator(config, {
    scheduleTimer: timers.scheduleTimer,
    clearTimer: timers.clearTimer,
    fetchImpl() {
      attempts++;
      if (attempts === 1) {
        // Never resolves and ignores AbortSignal
        return new Promise(() => {});
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        async json() {
          return {
            answers: [
              { type: 'choice', probabilities: { allow: 0.96 } },
              { type: 'score', probabilities: [{ level: 1, probability: 0.05 }, { level: 2, probability: 0.1 }, { level: 3, probability: 0.85 }] }
            ]
          };
        }
      });
    }
  });

  const pendingHung = moderateHung({ kind: 'wish', username: 'Maya', text: 'a warm winter scarf' });
  // Trigger the scheduled 20ms timeout timer synchronously
  await Promise.resolve();
  assert.equal(timers.scheduled.size, 1);
  timers.triggerAll();
  const hungRes = await pendingHung;

  assert.equal(attempts, 2);
  assert.equal(hungRes.verdict, 'allow');
  assert.equal(hungRes.tier, 'gold');
  assert.equal(hungRes.receipt.fallbackUsed, true);
  assert.equal(timers.scheduled.size, 0);

  // Partial probabilities edge cases
  assert.equal(
    parseDecisionsResponse({ answers: { verdict: { type: 'choice', probabilities: { ban: 0.30 } } } }, false).verdict,
    'ban'
  );
  assert.equal(
    parseDecisionsResponse({ answers: { verdict: { type: 'choice', choice: 'allow' } } }, false).verdict,
    'ask_to_change'
  );
  // Sparse 1-based quality probabilities omitting level 3 while score === 3
  const sparseOneBased = parseDecisionsResponse({
    answers: {
      verdict: { type: 'choice', probabilities: { allow: 0.96, ask_to_change: 0.03, ban: 0.01 } },
      quality: { type: 'score', score: 3, probabilities: { '1': 0.1, '2': 0.2 } }
    }
  }, true);
  assert.equal(sparseOneBased.qualityLevel, 2);
  assert.equal(sparseOneBased.tier, 'gold');

  // Burst of 7 items splits into batchSize 5 immediately + batchSize 2 on flush
  const batchSizes = [];
  const burstQueue = new ModerationQueue({
    maxBatchSize: 5,
    flushMs: 1500,
    scheduleTimer: timers.scheduleTimer,
    clearTimer: timers.clearTimer,
    moderateOne: async (sub) => ({ verdict: 'allow', tier: null, score: null, receipt: { echo: sub.text } })
  });
  const sevenPromises = Array.from({ length: 7 }, (_, idx) =>
    burstQueue.enqueue({ kind: 'candy_gram', username: `u${idx}`, text: `msg-${idx}` })
  );
  // First 5 flushed immediately; 2 remain pending with a 1500ms timer
  assert.equal(burstQueue.pendingCount, 2);
  assert.equal(burstQueue.hasPendingTimer, true);
  timers.triggerAll();
  const sevenResults = await Promise.all(sevenPromises);
  for (const r of sevenResults) batchSizes.push(r.receipt.batchSize);
  assert.deepEqual(batchSizes, [5, 5, 5, 5, 5, 2, 2]);
  assert.equal(timers.scheduled.size, 0);
  burstQueue.dispose();
});

test('createModerator (openrouter): invokes globalThis.fetch with globalThis receiver when deps.fetchImpl is omitted', async () => {
  const origFetch = globalThis.fetch;
  let seenThis = null;
  let callCount = 0;

  globalThis.fetch = async function () {
    callCount++;
    seenThis = this;
    if (this !== globalThis) {
      throw new TypeError('Illegal invocation');
    }
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          answers: {
            verdict: {
              type: 'choice',
              probabilities: { allow: 0.96, ask_to_change: 0.03, ban: 0.01 }
            }
          }
        };
      }
    };
  };

  try {
    const config = loadConfig({
      AI_PROVIDER: 'openrouter',
      OPENROUTER_API_KEY: 'sk-worker-test',
      MIN_MODERATION_HOLD_MS: '0'
    });
    const moderate = createModerator(config);
    const res = await moderate({ kind: 'candy_gram', username: 'Nova', text: 'Happy winter!' });

    assert.equal(callCount, 1);
    assert.equal(seenThis, globalThis);
    assert.equal(res.verdict, 'allow');
    assert.equal(res.receipt.error, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

