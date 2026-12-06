/**
 * Configuration loader and AI model display name formatter.
 * Zero Node-only imports so this runs identically in Cloudflare Workers and Node.js.
 */

const MODEL_DISPLAY_MAP = Object.freeze({
  'baseten/bison-1': 'Bison 1',
  'liquid/d1.3-ultra': 'Liquid D1.3 Ultra',
  'typesafe/jev-1.14': 'Jev 1.14'
});

const DEFAULTS = Object.freeze({
  AI_PROVIDER: 'openrouter',
  OPENROUTER_DECISIONS_URL: 'https://openrouter.ai/api/alpha/decisions',
  AI_MODEL_PRIMARY: 'baseten/bison-1',
  AI_MODEL_FALLBACK: 'liquid/d1.3-ultra',
  AI_MODEL_SECONDARY: 'typesafe/jev-1.14',
  AI_TIMEOUT_MS: 4500,
  MIN_MODERATION_HOLD_MS: 1500,
  MODERATION_BATCH_SIZE: 5,
  MODERATION_FLUSH_MS: 1500,
  DEFAULT_REDIRECT_URL: ''
});

function parseIntSetting(raw, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const rounded = Math.trunc(n);
  if (rounded < min || rounded > max) return fallback;
  return rounded;
}

function cleanString(raw, fallback = '') {
  if (raw === undefined || raw === null) return fallback;
  return String(raw).trim();
}

/**
 * Maps a model identifier (e.g. "baseten/bison-1") to a human-readable display name.
 * If `override` is a non-empty string, returns the trimmed override.
 */
export function modelDisplayName(modelId, override) {
  if (typeof override === 'string' && override.trim().length > 0) {
    return override.trim();
  }
  const normalized = cleanString(modelId);
  if (!normalized) return 'AI Moderator';

  const exact = MODEL_DISPLAY_MAP[normalized.toLowerCase()];
  if (exact) return exact;

  const tail = normalized.includes('/') ? normalized.split('/').pop() : normalized;
  const words = tail
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  if (words.length === 0) return 'AI Moderator';

  return words
    .map((word) => (/^[a-z]/i.test(word) ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

/**
 * Resolves runtime configuration from `env` (Cloudflare Workers `env` or Node `process.env`).
 */
export function loadConfig(env = {}) {
  const src = env && typeof env === 'object' ? env : {};

  const aiProviderRaw = cleanString(src.AI_PROVIDER, DEFAULTS.AI_PROVIDER).toLowerCase();
  const aiProvider = aiProviderRaw === 'mock' ? 'mock' : 'openrouter';

  const openrouterApiKey = cleanString(src.OPENROUTER_API_KEY, '');
  const openrouterDecisionsUrl = cleanString(
    src.OPENROUTER_DECISIONS_URL,
    DEFAULTS.OPENROUTER_DECISIONS_URL
  ) || DEFAULTS.OPENROUTER_DECISIONS_URL;

  const aiModelPrimary = cleanString(src.AI_MODEL_PRIMARY, DEFAULTS.AI_MODEL_PRIMARY) || DEFAULTS.AI_MODEL_PRIMARY;
  const aiModelFallback = cleanString(src.AI_MODEL_FALLBACK, DEFAULTS.AI_MODEL_FALLBACK) || DEFAULTS.AI_MODEL_FALLBACK;
  const aiModelSecondary = cleanString(src.AI_MODEL_SECONDARY, DEFAULTS.AI_MODEL_SECONDARY) || DEFAULTS.AI_MODEL_SECONDARY;
  const aiModelDisplayOverride = cleanString(src.AI_MODEL_DISPLAY_NAME, '');

  const aiTimeoutMs = parseIntSetting(src.AI_TIMEOUT_MS, DEFAULTS.AI_TIMEOUT_MS, { min: 100, max: 60000 });
  const minModerationHoldMs = parseIntSetting(src.MIN_MODERATION_HOLD_MS, DEFAULTS.MIN_MODERATION_HOLD_MS, { min: 0, max: 30000 });
  const moderationBatchSize = parseIntSetting(src.MODERATION_BATCH_SIZE, DEFAULTS.MODERATION_BATCH_SIZE, { min: 1, max: 50 });
  const moderationFlushMs = parseIntSetting(src.MODERATION_FLUSH_MS, DEFAULTS.MODERATION_FLUSH_MS, { min: 50, max: 30000 });

  const defaultRedirectUrl = cleanString(src.DEFAULT_REDIRECT_URL, DEFAULTS.DEFAULT_REDIRECT_URL);
  const stageAdminToken = cleanString(src.STAGE_ADMIN_TOKEN, '');

  const hasMockLatency = src.MOCK_LATENCY_MS !== undefined && src.MOCK_LATENCY_MS !== null && String(src.MOCK_LATENCY_MS).trim() !== '';
  const mockLatencyMs = hasMockLatency
    ? parseIntSetting(src.MOCK_LATENCY_MS, 100, { min: 0, max: 30000 })
    : undefined;

  return {
    aiProvider,
    openrouterApiKey,
    openrouterDecisionsUrl,
    aiModelPrimary,
    aiModelFallback,
    aiModelSecondary,
    aiModelDisplayOverride,
    modelDisplayName: modelDisplayName(aiModelPrimary, aiModelDisplayOverride),
    aiTimeoutMs,
    minModerationHoldMs,
    moderationBatchSize,
    moderationFlushMs,
    defaultRedirectUrl,
    stageAdminToken,
    ...(mockLatencyMs !== undefined ? { mockLatencyMs } : {})
  };
}
