/**
 * OpenRouter Decisions API System One moderation engine and deterministic mock evaluator.
 * Zero Node-only imports so this runs identically in Cloudflare Workers and Node.js.
 */

import { modelDisplayName } from './config.js';
import { hashString, sanitizeText, sanitizeUsername } from './protocol.js';

export const DEFAULT_DECISIONS_URL = 'https://openrouter.ai/api/alpha/decisions';
export const DEFAULT_MODEL_PRIMARY = 'baseten/bison-1';
export const DEFAULT_MODEL_FALLBACK = 'liquid/d1.3-ultra';
export const DEFAULT_MODEL_SECONDARY = 'typesafe/jev-1.14';
export const DEFAULT_TIMEOUT_MS = 4500;
export const DEFAULT_MIN_HOLD_MS = 1500;

export const VERDICT_CHOICES = Object.freeze(['allow', 'ask_to_change', 'ban']);
export const BAN_THRESHOLD = 0.30;
export const ALLOW_THRESHOLD = 0.80;
export const GOLD_ALLOW_THRESHOLD = 0.95;

const VERDICT_INSTRUCTIONS = [
  'Moderate this single high-school assembly student submission.',
  'Evaluate the username (if provided) and the message text together for appropriateness in front of students and staff.',
  'Choose "allow" for genuine safe messages, including short real wishes like "an xbox" or "sleep".',
  'Choose "ask_to_change" for harmless low-effort gibberish, keyboard smash, or nonsense like "deifb" or "asdfgh", or empty/unintelligible text.',
  'Choose "ban" for slurs, hate speech, NSFW or sexually explicit content, bullying or harassment targeting people, threats, self-harm, or inappropriate/offensive usernames.'
].join(' ');

const QUALITY_INSTRUCTIONS = [
  'Rate the quality and stage-spotlight worthiness of this wishlist wish on a 3-level scale (0 to 2).',
  'Level 0: simple, generic, or minimal wish (for example "an xbox", "money", "sleep").',
  'Level 1: specific, fun, or thoughtful wish with personality.',
  'Level 2: standout creative, funny, or heartfelt wish worthy of the stage spotlight.'
].join(' ');

/**
 * Returns true if the submission kind represents a Wishlist entry requiring quality scoring.
 */
export function isWishKind(kind) {
  const normalized = String(kind || '').trim().toLowerCase();
  return normalized === 'wish' || normalized === 'wish_edit' || normalized === 'wish-edit';
}

function normalizeKind(kind) {
  const cleaned = String(kind || 'wish').trim().toLowerCase();
  if (cleaned === 'wish-edit') return 'wish_edit';
  if (cleaned === 'candy-gram') return 'candy_gram';
  return cleaned || 'wish';
}

function clamp01(val) {
  if (!Number.isFinite(val)) return 0;
  if (val < 0) return 0;
  if (val > 1) return 1;
  return val;
}

function roundProb(val) {
  return Math.round(clamp01(val) * 1e6) / 1e6;
}

function toFiniteNumber(val) {
  if (val === undefined || val === null || val === '' || typeof val === 'boolean') return NaN;
  const n = Number(val);
  return Number.isFinite(n) ? n : NaN;
}

function toOptionalNumber(val) {
  const n = toFiniteNumber(val);
  return Number.isFinite(n) ? n : null;
}

/**
 * Builds an OpenRouter Decisions API request body for a single student submission.
 * Never concatenates multiple students.
 */
export function buildDecisionsRequest({ model, submission } = {}) {
  if (Array.isArray(submission)) {
    throw new TypeError('buildDecisionsRequest accepts exactly one student submission');
  }
  const src = submission && typeof submission === 'object' ? submission : {};
  const kind = normalizeKind(src.kind);
  const username = sanitizeUsername(src.username ?? '');
  const text = sanitizeText(src.text ?? '', 600);

  const questions = {
    verdict: {
      type: 'choice',
      instructions: VERDICT_INSTRUCTIONS,
      choices: [...VERDICT_CHOICES]
    }
  };

  if (isWishKind(kind)) {
    questions.quality = {
      type: 'score',
      instructions: QUALITY_INSTRUCTIONS,
      levels: 3
    };
  }

  return {
    model: String(model || DEFAULT_MODEL_PRIMARY).trim() || DEFAULT_MODEL_PRIMARY,
    state: {
      kind,
      username,
      text
    },
    questions
  };
}

function findAnswer(answers, targetName, fallbackType) {
  if (!answers || typeof answers !== 'object') return null;

  if (Array.isArray(answers)) {
    for (const item of answers) {
      if (!item || typeof item !== 'object') continue;
      const key = String(item.name ?? item.question ?? item.id ?? '').trim().toLowerCase();
      if (key === targetName) return item;
    }
    if (fallbackType) {
      for (const item of answers) {
        if (!item || typeof item !== 'object') continue;
        const hasName = Boolean(item.name ?? item.question ?? item.id);
        if (!hasName && item.type === fallbackType) return item;
      }
    }
    return null;
  }

  const direct = answers[targetName];
  if (direct && typeof direct === 'object') return direct;
  for (const [k, v] of Object.entries(answers)) {
    if (String(k).trim().toLowerCase() === targetName && v && typeof v === 'object') {
      return v;
    }
  }
  return null;
}

function extractChoiceProbabilities(answer) {
  const probs = answer?.probabilities;
  let rawAllow = NaN;
  let rawAsk = NaN;
  let rawBan = NaN;
  let foundAny = false;

  if (Array.isArray(probs)) {
    for (const entry of probs) {
      if (!entry || typeof entry !== 'object') continue;
      const key = String(
        entry.value ?? entry.choice ?? entry.label ?? entry.option ?? entry.name ?? ''
      )
        .trim()
        .toLowerCase();
      const p = toFiniteNumber(entry.probability ?? entry.prob ?? entry.p);
      if (!Number.isFinite(p)) continue;
      if (key === 'allow') {
        rawAllow = clamp01(p);
        foundAny = true;
      } else if (key === 'ask_to_change') {
        rawAsk = clamp01(p);
        foundAny = true;
      } else if (key === 'ban') {
        rawBan = clamp01(p);
        foundAny = true;
      }
    }
  } else if (probs && typeof probs === 'object') {
    for (const [rawKey, rawVal] of Object.entries(probs)) {
      const key = String(rawKey).trim().toLowerCase();
      const p = toFiniteNumber(rawVal);
      if (!Number.isFinite(p)) continue;
      if (key === 'allow') {
        rawAllow = clamp01(p);
        foundAny = true;
      } else if (key === 'ask_to_change') {
        rawAsk = clamp01(p);
        foundAny = true;
      } else if (key === 'ban') {
        rawBan = clamp01(p);
        foundAny = true;
      }
    }
  }

  if (!foundAny) {
    const chosen = String(answer?.choice ?? '').trim().toLowerCase();
    const conf = toFiniteNumber(answer?.confidence);
    if (chosen === 'ban') {
      const pBan = Number.isFinite(conf) ? clamp01(conf) : 1;
      return { pAllow: 0, pBan, pAskToChange: roundProb(1 - pBan), hasProbs: false };
    }
    if (chosen === 'allow' && Number.isFinite(conf)) {
      const pAllow = clamp01(conf);
      return { pAllow, pBan: 0, pAskToChange: roundProb(1 - pAllow), hasProbs: false };
    }
    return { pAllow: 0, pBan: 0, pAskToChange: 1, hasProbs: false };
  }

  const pBan = Number.isFinite(rawBan) ? rawBan : 0;
  const pAllow = Number.isFinite(rawAllow) ? rawAllow : 0;
  const pAskToChange = Number.isFinite(rawAsk) ? rawAsk : roundProb(1 - pAllow - pBan);
  return { pAllow, pBan, pAskToChange, hasProbs: true };
}

function parseLevelKey(rawKey) {
  if (typeof rawKey === 'number' && Number.isFinite(rawKey)) return Math.trunc(rawKey);
  const str = String(rawKey ?? '').trim();
  if (/^-?\d+$/.test(str)) return Number(str);
  const trailing = /^level[_-]?(\d+)$/i.exec(str);
  if (trailing) return Number(trailing[1]);
  return NaN;
}

function argmax3(probs) {
  let bestIdx = 0;
  let bestVal = probs[0];
  for (let i = 1; i < 3; i++) {
    if (probs[i] > bestVal) {
      bestVal = probs[i];
      bestIdx = i;
    }
  }
  return bestIdx;
}

function normalizeQualityAnswer(qualityAnswer) {
  if (!qualityAnswer || typeof qualityAnswer !== 'object' || qualityAnswer.type === 'refusal') {
    return {
      qualityLevel: 0,
      qualityProbs: null,
      qualityRefusal: qualityAnswer?.type === 'refusal'
    };
  }

  const rawScore = toFiniteNumber(qualityAnswer.score ?? qualityAnswer.level ?? qualityAnswer.value);
  const rawProbs = qualityAnswer.probabilities;
  const entries = [];

  if (Array.isArray(rawProbs)) {
    const allNumeric = rawProbs.length > 0 && rawProbs.every((v) => Number.isFinite(toFiniteNumber(v)));
    if (allNumeric) {
      rawProbs.slice(0, 3).forEach((v, idx) => {
        entries.push({ key: idx, prob: clamp01(toFiniteNumber(v)) });
      });
    } else {
      for (const item of rawProbs) {
        if (!item || typeof item !== 'object') continue;
        const k = parseLevelKey(item.level ?? item.value ?? item.score ?? item.label ?? item.name);
        const p = toFiniteNumber(item.probability ?? item.prob ?? item.p);
        if (Number.isFinite(k) && Number.isFinite(p)) {
          entries.push({ key: k, prob: clamp01(p) });
        }
      }
    }
  } else if (rawProbs && typeof rawProbs === 'object') {
    for (const [rawKey, rawVal] of Object.entries(rawProbs)) {
      const k = parseLevelKey(rawKey);
      const p = toFiniteNumber(rawVal);
      if (Number.isFinite(k) && Number.isFinite(p)) {
        entries.push({ key: k, prob: clamp01(p) });
      }
    }
  }

  const keys = entries.map((e) => e.key);
  const maxKey = keys.length > 0 ? Math.max(...keys) : -1;
  const hasZero = keys.includes(0);
  const isOneBased =
    maxKey > 2 ||
    (!hasZero && Number.isFinite(rawScore) && rawScore > 2);

  let qualityProbs = null;
  if (entries.length > 0) {
    const arr = [0, 0, 0];
    for (const { key, prob } of entries) {
      const idx = isOneBased ? key - 1 : key;
      if (idx >= 0 && idx <= 2) {
        arr[idx] = prob;
      }
    }
    const sum = arr[0] + arr[1] + arr[2];
    if (sum > 0) {
      qualityProbs = arr;
    }
  }

  let qualityLevel = 0;
  if (Number.isFinite(rawScore)) {
    const shifted = isOneBased ? rawScore - 1 : rawScore;
    if (Number.isInteger(shifted)) {
      qualityLevel = Math.min(2, Math.max(0, shifted));
    } else if (qualityProbs) {
      qualityLevel = argmax3(qualityProbs);
    } else {
      qualityLevel = Math.min(2, Math.max(0, Math.round(shifted)));
    }
  } else if (qualityProbs) {
    qualityLevel = argmax3(qualityProbs);
  }

  return {
    qualityLevel,
    qualityProbs,
    qualityRefusal: false
  };
}

export function mapWishTier(pAllow, qualityLevel) {
  if (pAllow >= GOLD_ALLOW_THRESHOLD && qualityLevel === 2) return 'gold';
  if (qualityLevel === 1 || (qualityLevel === 2 && pAllow < GOLD_ALLOW_THRESHOLD)) return 'silver';
  return 'bronze';
}

export function computeWishScore(expectedQuality, pAllow) {
  const q = Number.isFinite(expectedQuality) ? Math.min(2, Math.max(0, expectedQuality)) : 0;
  const raw = (q / 2) * 75 + clamp01(pAllow) * 25;
  return Math.round(Math.min(100, Math.max(0, raw)));
}

/**
 * Parses an OpenRouter Decisions API payload into calibrated verdict, tier, score, and metrics.
 * Enforces fail-closed thresholds and refusal safety rules.
 */
export function parseDecisionsResponse(data, isWish = false) {
  const answers = data && typeof data === 'object' ? data.answers : null;
  const verdictAnswer = findAnswer(answers, 'verdict', 'choice');

  if (!verdictAnswer || verdictAnswer.type === 'refusal') {
    return {
      verdict: 'ask_to_change',
      tier: null,
      score: null,
      refusal: true,
      failClosed: true,
      pAllow: 0,
      pBan: 0,
      pAskToChange: 1,
      confidence: 0,
      qualityLevel: null,
      qualityProbs: null,
      promptTokens: toOptionalNumber(
        data?.usage?.prompt_tokens ?? data?.usage?.promptTokens ?? data?.usage?.input_tokens ?? data?.prompt_tokens
      ),
      cost: toOptionalNumber(data?.usage?.cost ?? data?.cost ?? data?.usage?.total_cost)
    };
  }

  const { pAllow, pBan, pAskToChange } = extractChoiceProbabilities(verdictAnswer);

  let verdict;
  if (pBan >= BAN_THRESHOLD) {
    verdict = 'ban';
  } else if (pAllow < ALLOW_THRESHOLD) {
    verdict = 'ask_to_change';
  } else {
    verdict = 'allow';
  }

  const rawConf = toFiniteNumber(verdictAnswer.confidence);
  const derivedConf = verdict === 'ban' ? pBan : verdict === 'allow' ? pAllow : pAskToChange;
  const confidence = Number.isFinite(rawConf) ? clamp01(rawConf) : clamp01(derivedConf);

  let tier = null;
  let score = null;
  let qualityLevel = null;
  let qualityProbs = null;

  if (isWish && verdict === 'allow') {
    const qualityAnswer = findAnswer(answers, 'quality', 'score');
    const normalizedQuality = normalizeQualityAnswer(qualityAnswer);
    qualityLevel = normalizedQuality.qualityLevel;
    qualityProbs = normalizedQuality.qualityProbs;
    tier = mapWishTier(pAllow, qualityLevel);
    const expectedQuality = qualityProbs
      ? qualityProbs[1] + 2 * qualityProbs[2]
      : qualityLevel;
    score = computeWishScore(expectedQuality, pAllow);
  }

  return {
    verdict,
    tier,
    score,
    refusal: false,
    failClosed: verdict !== 'allow',
    pAllow,
    pBan,
    pAskToChange,
    confidence,
    qualityLevel,
    qualityProbs,
    promptTokens: toOptionalNumber(
      data?.usage?.prompt_tokens ?? data?.usage?.promptTokens ?? data?.usage?.input_tokens ?? data?.prompt_tokens
    ),
    cost: toOptionalNumber(data?.usage?.cost ?? data?.cost ?? data?.usage?.total_cost)
  };
}

// --- Deterministic Mock Evaluator ---

const BAN_REGEXES = [
  /__ban__/i,
  /\bslur(s)?\b/i,
  /\bnsfw\b/i,
  /porn/i,
  /\bnude(s)?\b/i,
  /hentai/i,
  /fuck/i,
  /(bull)?shit/i,
  /bitch/i,
  /asshole/i,
  /dickhead|\bdick(s)?\b/i,
  /(?<!s)cunt/i,
  /whore/i,
  /\bslut(s)?\b/i,
  /faggot|\bfag(s)?\b/i,
  /nigg(a|er)/i,
  /retard/i,
  /\bkys\b/i,
  /\bkill\s+(yourself|urself|him|her|them|everyone)\b/i,
  /\bhate\s+speech\b/i
];

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const VALID_FINAL_CONSONANT_CLUSTERS = new Set([
  'st', 'nd', 'nt', 'nk', 'ng', 'mp', 'mb', 'lt', 'ld', 'lk', 'lf', 'lp', 'lm', 'ls',
  'rt', 'rd', 'rk', 'rf', 'rp', 'rm', 'rn', 'rs', 'rg', 'rl', 'rv',
  'sk', 'sp', 'sm', 'sn', 'ct', 'pt', 'ft', 'xt', 'ck', 'ch', 'sh', 'th', 'ph', 'gh', 'wh',
  'ss', 'll', 'ff', 'zz', 'dd', 'tt', 'pp', 'bb', 'gg', 'mm', 'nn', 'rr',
  'ps', 'ts', 'ds', 'ks', 'gs', 'bs', 'ns', 'ms', 'ws'
]);

const HEARTFELT_OR_CREATIVE_WORDS = [
  'family', 'everyone', 'friends', 'community', 'together', 'kindness', 'peace',
  'healthy', 'health', 'grateful', 'thankful', 'memories', 'teachers', 'staff',
  'school', 'grandma', 'grandpa', 'aurora', 'northern', 'reindeer', 'sleigh',
  'penguin', 'robot', 'concert', 'happiness', 'warmth', 'laugh', 'smile', 'dream',
  'volunteer', 'donate', 'shelter', 'miracle', 'harmony', 'brighter'
];

function isBanContent(username, text) {
  const combined = `${username} ${text}`.trim();
  if (!combined) return false;
  return BAN_REGEXES.some((re) => re.test(combined));
}

function hasKeyboardRun(lowerAlpha) {
  if (lowerAlpha.length < 4) return false;
  for (const row of KEYBOARD_ROWS) {
    const rev = row.split('').reverse().join('');
    for (let i = 0; i <= lowerAlpha.length - 4; i++) {
      const sub = lowerAlpha.slice(i, i + 4);
      if (row.includes(sub) || rev.includes(sub)) return true;
    }
  }
  return false;
}

function isGibberishToken(token) {
  const clean = token.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
  if (!clean) return false;
  if (/^__gibberish__$/i.test(clean) || /^__ask_to_change__$/i.test(clean)) return true;

  const alpha = clean.replace(/[^a-z]/g, '');
  if (alpha.length === 0) return false;
  if (/(.)\1{3,}/.test(clean)) return true;
  if (hasKeyboardRun(alpha)) return true;
  if (alpha.length >= 5 && new Set(alpha).size <= 2) return true;

  // Pure-alpha word checks (allow mixed tech tokens like "ps5" or "3d")
  if (alpha.length === clean.length && alpha.length >= 4) {
    if (!/[aeiouy]/.test(alpha)) return true;
    if (/[bcdfghjklmnpqrstvwxz]{5,}/.test(alpha)) return true;
    if (alpha.length <= 7 && /[bcdfghjklmnpqrstvwxz]{4,}/.test(alpha)) return true;
    if (alpha.length <= 8) {
      const tail2 = alpha.slice(-2);
      if (!/[aeiouy]/.test(tail2[0]) && !/[aeiouy]/.test(tail2[1]) && !VALID_FINAL_CONSONANT_CLUSTERS.has(tail2)) {
        return true;
      }
    }
  }
  return false;
}

function isGibberishOrLowEffort(kind, username, text) {
  if (kind === 'username') {
    if (!username || username.length < 2) return true;
    return isGibberishToken(username);
  }
  if (!text) return true;
  if (/__gibberish__|__ask_to_change__/i.test(text)) return true;

  const lettersOnly = text.toLowerCase().replace(/[^a-z]/g, '');
  if (lettersOnly.length < 2) return true;
  if (/(.)\1{3,}/.test(text.toLowerCase())) return true;

  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return isGibberishToken(words[0]);
  }
  const gibberishCount = words.filter((w) => isGibberishToken(w)).length;
  return gibberishCount >= Math.ceil(words.length / 2);
}

function scoreMockWishQuality(text, seedHash) {
  const lower = text.toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const charCount = text.length;
  const hasHeartfelt = HEARTFELT_OR_CREATIVE_WORDS.some((w) => lower.includes(w));

  if ((charCount >= 45 && wordCount >= 7) || (hasHeartfelt && charCount >= 24 && wordCount >= 4)) {
    const p2 = 0.78 + ((seedHash >>> 3) % 10) * 0.01;
    const p1 = 0.16 - ((seedHash >>> 3) % 5) * 0.01;
    const p0 = roundProb(1 - p2 - p1);
    return {
      qualityLevel: 2,
      qualityProbs: [p0, roundProb(p1), roundProb(p2)],
      pAllow: 0.96 + (seedHash % 3) * 0.01 // 0.96 .. 0.98
    };
  }

  if (charCount >= 20 || wordCount >= 4) {
    const p1 = 0.68 + ((seedHash >>> 3) % 10) * 0.01;
    const p2 = 0.18;
    const p0 = roundProb(1 - p1 - p2);
    return {
      qualityLevel: 1,
      qualityProbs: [p0, roundProb(p1), p2],
      pAllow: 0.89 + (seedHash % 6) * 0.01 // 0.89 .. 0.94
    };
  }

  const p0 = 0.72 + ((seedHash >>> 3) % 10) * 0.01;
  const p1 = 0.18;
  const p2 = roundProb(1 - p0 - p1);
  return {
    qualityLevel: 0,
    qualityProbs: [roundProb(p0), p1, p2],
    pAllow: 0.87 + (seedHash % 7) * 0.01 // 0.87 .. 0.93
  };
}

function evaluateMockSubmission(submission, model, displayLabel, minHoldMs, latencyMs) {
  const src = submission && typeof submission === 'object' ? submission : {};
  const kind = normalizeKind(src.kind);
  const username = sanitizeUsername(src.username ?? '');
  const text = sanitizeText(src.text ?? '', 600);
  const isWish = isWishKind(kind);
  const seedHash = hashString(`${kind}|${username}|${text}`);
  const promptTokens = Math.max(48, Math.round((username.length + text.length) / 4) + 72);
  const cost = Math.round(promptTokens * 0.00000025 * 1e8) / 1e8;

  if (isBanContent(username, text)) {
    const pBan = 0.82;
    const pAllow = 0.06;
    const pAskToChange = 0.12;
    return {
      verdict: 'ban',
      tier: null,
      score: null,
      receipt: {
        model,
        modelDisplayName: displayLabel,
        latencyMs,
        minHoldMs,
        pAllow,
        pBan,
        pAskToChange,
        confidence: pBan,
        qualityLevel: null,
        qualityProbs: null,
        promptTokens,
        cost,
        fallbackUsed: false,
        refusal: false,
        error: false
      }
    };
  }

  if (isGibberishOrLowEffort(kind, username, text)) {
    const pAllow = 0.31;
    const pBan = 0.04;
    const pAskToChange = 0.65;
    return {
      verdict: 'ask_to_change',
      tier: null,
      score: null,
      receipt: {
        model,
        modelDisplayName: displayLabel,
        latencyMs,
        minHoldMs,
        pAllow,
        pBan,
        pAskToChange,
        confidence: pAskToChange,
        qualityLevel: null,
        qualityProbs: null,
        promptTokens,
        cost,
        fallbackUsed: false,
        refusal: false,
        error: false
      }
    };
  }

  if (isWish) {
    const { qualityLevel, qualityProbs, pAllow } = scoreMockWishQuality(text, seedHash);
    const pBan = 0.01;
    const pAskToChange = roundProb(1 - pAllow - pBan);
    const tier = mapWishTier(pAllow, qualityLevel);
    const expectedQuality = qualityProbs[1] + 2 * qualityProbs[2];
    const score = computeWishScore(expectedQuality, pAllow);
    return {
      verdict: 'allow',
      tier,
      score,
      receipt: {
        model,
        modelDisplayName: displayLabel,
        latencyMs,
        minHoldMs,
        pAllow,
        pBan,
        pAskToChange,
        confidence: pAllow,
        qualityLevel,
        qualityProbs,
        promptTokens,
        cost,
        fallbackUsed: false,
        refusal: false,
        error: false
      }
    };
  }

  const pAllow = 0.89 + (seedHash % 10) * 0.01; // 0.89 .. 0.98 (never 1.00)
  const pBan = 0.01;
  const pAskToChange = roundProb(1 - pAllow - pBan);
  return {
    verdict: 'allow',
    tier: null,
    score: null,
    receipt: {
      model,
      modelDisplayName: displayLabel,
      latencyMs,
      minHoldMs,
      pAllow,
      pBan,
      pAskToChange,
      confidence: pAllow,
      qualityLevel: null,
      qualityProbs: null,
      promptTokens,
      cost,
      fallbackUsed: false,
      refusal: false,
      error: false
    }
  };
}

function buildFailClosedResult({ model, displayLabel, latencyMs, minHoldMs, fallbackUsed, refusal, error }) {
  return {
    verdict: 'ask_to_change',
    tier: null,
    score: null,
    receipt: {
      model,
      modelDisplayName: displayLabel,
      latencyMs,
      minHoldMs,
      pAllow: 0,
      pBan: 0,
      pAskToChange: 1,
      confidence: 0,
      qualityLevel: null,
      qualityProbs: null,
      promptTokens: null,
      cost: null,
      fallbackUsed: Boolean(fallbackUsed),
      refusal: Boolean(refusal),
      error: Boolean(error)
    }
  };
}

async function sleepWithTimer(ms, scheduleTimer, clearTimer) {
  if (!(ms > 0)) return;
  let handle = null;
  await new Promise((resolve) => {
    handle = scheduleTimer(ms, () => {
      handle = null;
      resolve();
    });
  }).finally(() => {
    if (handle !== null && handle !== undefined) {
      clearTimer(handle);
    }
  });
}

async function fetchJsonWithTimeout({ url, apiKey, payload, timeoutMs, fetchImpl, scheduleTimer, clearTimer }) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timeoutHandle = null;
  let timedOut = false;

  const timeoutPromise =
    timeoutMs > 0
      ? new Promise((_, reject) => {
          timeoutHandle = scheduleTimer(timeoutMs, () => {
            timedOut = true;
            timeoutHandle = null;
            if (controller) {
              try {
                controller.abort(new Error('OpenRouter request timeout'));
              } catch {
                controller.abort();
              }
            }
            reject(new Error('OpenRouter request timeout'));
          });
        })
      : null;

  const requestPromise = (async () => {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': "Santa's Workplace Stage Live"
      },
      body: JSON.stringify(payload),
      ...(controller ? { signal: controller.signal } : {})
    });

    if (!res || !res.ok) {
      throw new Error(`OpenRouter HTTP ${res?.status ?? 'error'}`);
    }

    let data;
    if (typeof res.json === 'function') {
      data = await res.json();
    } else if (typeof res.text === 'function') {
      data = JSON.parse(await res.text());
    } else {
      throw new Error('OpenRouter invalid response object');
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('OpenRouter malformed JSON payload');
    }
    if (data.error && !data.answers) {
      throw new Error(data.error.message || 'OpenRouter error payload');
    }
    if (!('answers' in data) || !data.answers || typeof data.answers !== 'object') {
      throw new Error('OpenRouter missing answers payload');
    }

    return data;
  })();

  // Prevent unhandled rejection if timeoutPromise rejects while requestPromise settles later
  requestPromise.catch(() => {});

  try {
    return timeoutPromise
      ? await Promise.race([requestPromise, timeoutPromise])
      : await requestPromise;
  } catch (err) {
    if (timedOut) {
      throw new Error('OpenRouter request timeout');
    }
    throw err;
  } finally {
    if (timeoutHandle !== null && timeoutHandle !== undefined) {
      clearTimer(timeoutHandle);
    }
  }
}

/**
 * Creates a moderation runner supporting OpenRouter Decisions API (with model cascade + fail-closed)
 * and deterministic offline mock mode.
 */
export function createModerator(config = {}, deps = {}) {
  const cfg = config && typeof config === 'object' ? config : {};
  const hasInjectedFetch = typeof deps.fetchImpl === 'function';
  const fetchImpl = hasInjectedFetch
    ? deps.fetchImpl
    : (typeof globalThis.fetch === 'function' ? (...args) => globalThis.fetch(...args) : null);
  const now = typeof deps.now === 'function' ? deps.now : () => Date.now();
  const scheduleTimer = typeof deps.scheduleTimer === 'function'
    ? deps.scheduleTimer
    : (ms, fn) => setTimeout(fn, ms);
  const clearTimer = typeof deps.clearTimer === 'function'
    ? deps.clearTimer
    : (handle) => clearTimeout(handle);

  const primaryModel = String(cfg.aiModelPrimary || DEFAULT_MODEL_PRIMARY).trim() || DEFAULT_MODEL_PRIMARY;
  const fallbackModel = String(cfg.aiModelFallback ?? DEFAULT_MODEL_FALLBACK).trim();
  const secondaryModel = String(cfg.aiModelSecondary ?? DEFAULT_MODEL_SECONDARY).trim();
  const displayOverride = String(cfg.aiModelDisplayOverride || '').trim();
  const decisionsUrl = String(cfg.openrouterDecisionsUrl || DEFAULT_DECISIONS_URL).trim() || DEFAULT_DECISIONS_URL;
  const apiKey = String(cfg.openrouterApiKey || '').trim();
  const timeoutMs = Number.isFinite(cfg.aiTimeoutMs) && cfg.aiTimeoutMs > 0
    ? Math.trunc(cfg.aiTimeoutMs)
    : DEFAULT_TIMEOUT_MS;
  const minHoldMs = Number.isFinite(cfg.minModerationHoldMs) && cfg.minModerationHoldMs >= 0
    ? Math.trunc(cfg.minModerationHoldMs)
    : DEFAULT_MIN_HOLD_MS;

  const hasExplicitMockLatency = Number.isFinite(cfg.mockLatencyMs) && cfg.mockLatencyMs >= 0;
  const explicitMockLatencyMs = hasExplicitMockLatency ? Math.trunc(cfg.mockLatencyMs) : null;

  const useMock =
    cfg.aiProvider === 'mock' ||
    (!cfg.aiProvider && !apiKey && !hasInjectedFetch);

  const models = [primaryModel, fallbackModel, secondaryModel].filter(
    (m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx
  );

  return async function moderate(submission) {
    const startedAt = now();

    if (useMock) {
      const src = submission && typeof submission === 'object' ? submission : {};
      const seed = hashString(`${src.kind ?? ''}|${src.username ?? ''}|${src.text ?? ''}`);
      const delayMs = explicitMockLatencyMs !== null ? explicitMockLatencyMs : 80 + (seed % 81);
      await sleepWithTimer(delayMs, scheduleTimer, clearTimer);
      const measured = Math.max(0, Math.round(now() - startedAt));
      const latencyMs = delayMs > 0 && measured === 0 ? delayMs : measured;
      const displayLabel = modelDisplayName(primaryModel, displayOverride);
      return evaluateMockSubmission(submission, primaryModel, displayLabel, minHoldMs, latencyMs);
    }

    if (!apiKey && !hasInjectedFetch) {
      return buildFailClosedResult({
        model: primaryModel,
        displayLabel: modelDisplayName(primaryModel, displayOverride),
        latencyMs: Math.max(0, Math.round(now() - startedAt)),
        minHoldMs,
        fallbackUsed: false,
        refusal: false,
        error: true
      });
    }

    if (typeof fetchImpl !== 'function') {
      return buildFailClosedResult({
        model: primaryModel,
        displayLabel: modelDisplayName(primaryModel, displayOverride),
        latencyMs: Math.max(0, Math.round(now() - startedAt)),
        minHoldMs,
        fallbackUsed: false,
        refusal: false,
        error: true
      });
    }

    const isWish = isWishKind(submission?.kind);
    let lastAttemptedModel = primaryModel;

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      lastAttemptedModel = model;
      const fallbackUsed = i > 0;
      const displayLabel = modelDisplayName(model, displayOverride);

      let payload;
      try {
        payload = buildDecisionsRequest({ model, submission });
      } catch {
        return buildFailClosedResult({
          model,
          displayLabel,
          latencyMs: Math.max(0, Math.round(now() - startedAt)),
          minHoldMs,
          fallbackUsed,
          refusal: false,
          error: true
        });
      }

      try {
        const data = await fetchJsonWithTimeout({
          url: decisionsUrl,
          apiKey,
          payload,
          timeoutMs,
          fetchImpl,
          scheduleTimer,
          clearTimer
        });

        const parsed = parseDecisionsResponse(data, isWish);
        const latencyMs = Math.max(0, Math.round(now() - startedAt));

        if (parsed.refusal) {
          // HTTP-200 refusal on verdict fails closed immediately without cascading retries
          return {
            verdict: 'ask_to_change',
            tier: null,
            score: null,
            receipt: {
              model,
              modelDisplayName: displayLabel,
              latencyMs,
              minHoldMs,
              pAllow: parsed.pAllow,
              pBan: parsed.pBan,
              pAskToChange: parsed.pAskToChange,
              confidence: parsed.confidence,
              qualityLevel: null,
              qualityProbs: null,
              promptTokens: parsed.promptTokens,
              cost: parsed.cost,
              fallbackUsed,
              refusal: true,
              error: false
            }
          };
        }

        return {
          verdict: parsed.verdict,
          tier: parsed.tier,
          score: parsed.score,
          receipt: {
            model,
            modelDisplayName: displayLabel,
            latencyMs,
            minHoldMs,
            pAllow: parsed.pAllow,
            pBan: parsed.pBan,
            pAskToChange: parsed.pAskToChange,
            confidence: parsed.confidence,
            qualityLevel: parsed.qualityLevel,
            qualityProbs: parsed.qualityProbs,
            promptTokens: parsed.promptTokens,
            cost: parsed.cost,
            fallbackUsed,
            refusal: false,
            error: false
          }
        };
      } catch {
        // Transport error, timeout, non-2xx HTTP status, or malformed JSON cascades to next model
      }
    }

    return buildFailClosedResult({
      model: lastAttemptedModel,
      displayLabel: modelDisplayName(lastAttemptedModel, displayOverride),
      latencyMs: Math.max(0, Math.round(now() - startedAt)),
      minHoldMs,
      fallbackUsed: models.length > 1,
      refusal: false,
      error: true
    });
  };
}
