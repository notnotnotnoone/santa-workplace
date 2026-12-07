/**
 * Pure, framework-free helpers for the Santa's Workplace Stage Live phone shell.
 * Classic UMD-style script so it runs directly in browsers via <script> and in Node tests.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.__NOEL_SHELL_HELPERS = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var AVATAR_SHAPES = ['circle', 'triangle', 'square', 'diamond', 'hex', 'star'];
  var AVATAR_PALETTE = [
    '#ef4444',
    '#f97316',
    '#f59e0b',
    '#84cc16',
    '#10b981',
    '#14b8a6',
    '#06b6d4',
    '#3b82f6',
    '#ec4899',
    '#e11d48'
  ];
  var GRADES = ['9', '10', '11', '12', 'Staff'];
  var SLED_GRADES = ['9', '10', '11', '12'];
  var ORNAMENT_SHAPES = ['star', 'bauble', 'icicle', 'gift', 'bell', 'snowflake'];

  var CITY_OPTIONS = [
    'Vancouver, Canada',
    'Victoria, Canada',
    'Burnaby, Canada',
    'Surrey, Canada',
    'Richmond, Canada',
    'Kelowna, Canada',
    'Calgary, Canada',
    'Edmonton, Canada',
    'Saskatoon, Canada',
    'Winnipeg, Canada',
    'Toronto, Canada',
    'Ottawa, Canada',
    'Montreal, Canada',
    'Quebec City, Canada',
    'Halifax, Canada',
    "St. John's, Canada",
    'Whitehorse, Canada',
    'Yellowknife, Canada',
    'Seattle, USA',
    'Portland, USA',
    'San Francisco, USA',
    'Los Angeles, USA',
    'New York, USA',
    'Chicago, USA',
    'London, UK',
    'Paris, France',
    'Berlin, Germany',
    'Reykjavik, Iceland',
    'Tokyo, Japan',
    'Seoul, South Korea',
    'Singapore, Singapore',
    'Sydney, Australia',
    'Melbourne, Australia',
    'Auckland, New Zealand'
  ];

  var APP_LABELS = {
    idle: 'North Pole Stage',
    'wishlist-globe': 'Wishlist Globe',
    'sprint-telemetry': 'Workshop Telemetry',
    'polar-observatory': 'Polar Observatory',
    'candy-grams': 'Virtual Candy Grams',
    'sled-grand-prix': 'Grade Sled Grand Prix',
    'ornament-tree': 'Giant Ornament Tree',
    'santa-tracker': 'Santa Tracker'
  };

  var WIRE_TYPE_MAP = {
    'profile-update': 'profile_update',
    profile_update: 'profile_update',
    'wish-submit': 'wish_submit',
    wish_submit: 'wish_submit',
    'wish-edit': 'wish_edit',
    wish_edit: 'wish_edit',
    'telemetry-guess': 'telemetry_guess',
    telemetry_guess: 'telemetry_guess',
    'telemetry-react': 'telemetry_react',
    telemetry_react: 'telemetry_react',
    'shooting-star': 'shooting_star',
    shooting_star: 'shooting_star',
    'candy-gram': 'candy_gram_send',
    'candy-gram-send': 'candy_gram_send',
    candy_gram_send: 'candy_gram_send',
    'sled-action': 'sled_action',
    sled_action: 'sled_action',
    'ornament-place': 'ornament_place',
    ornament_place: 'ornament_place',
    'tracker-vote': 'tracker_vote',
    tracker_vote: 'tracker_vote',
    ping: 'ping'
  };

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function formatPercent(prob) {
    var p = Number(prob);
    if (!Number.isFinite(p)) return '0%';
    var pct = Math.round(clamp(p, 0, 1) * 1000) / 10;
    return (pct % 1 === 0 ? String(Math.round(pct)) : pct.toFixed(1)) + '%';
  }

  function capitalizeWord(word) {
    if (!word) return '';
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }

  /**
   * Computes remaining AI flex hold delay (ms) so fast replies still satisfy `minHoldMs`.
   */
  function computeMinHoldRemaining(startedAt, now, minHoldMs) {
    var hold = minHoldMs === undefined || minHoldMs === null || !Number.isFinite(Number(minHoldMs))
      ? 1500
      : Math.max(0, Number(minHoldMs));
    var start = Number(startedAt);
    var current = Number(now);
    var elapsed = Number.isFinite(start) && Number.isFinite(current)
      ? Math.max(0, current - start)
      : 0;
    return Math.max(0, Math.round(hold - elapsed));
  }

  /**
   * Formats a moderation receipt into display-ready calibration metrics and summary copy.
   */
  function formatReceiptStats(receipt, extra) {
    var r = receipt && typeof receipt === 'object' ? receipt : {};
    var ex = extra && typeof extra === 'object' ? extra : {};

    var modelDisplayName = String(r.modelDisplayName || r.model || 'AI Moderator').trim() || 'AI Moderator';
    var latencyRaw = Number(r.latencyMs);
    var latencyMs = Number.isFinite(latencyRaw) && latencyRaw >= 0 ? Math.round(latencyRaw) : 0;
    var latencyLabel = latencyMs + 'ms';

    var pAllow = Number.isFinite(Number(r.pAllow)) ? clamp(Number(r.pAllow), 0, 1) : 0;
    var pBan = Number.isFinite(Number(r.pBan)) ? clamp(Number(r.pBan), 0, 1) : 0;
    var pAskToChange = Number.isFinite(Number(r.pAskToChange)) ? clamp(Number(r.pAskToChange), 0, 1) : 0;
    var confidence = Number.isFinite(Number(r.confidence)) ? clamp(Number(r.confidence), 0, 1) : pAllow;

    var pAllowPercent = formatPercent(pAllow);
    var confidencePercent = formatPercent(confidence);

    var batchRaw = Number(r.batchSize);
    var batchSize = Number.isFinite(batchRaw) && batchRaw >= 1 ? Math.trunc(batchRaw) : 1;

    var tierRaw = ex.tier !== undefined && ex.tier !== null ? ex.tier : r.tier;
    var tierNormalized = typeof tierRaw === 'string' ? tierRaw.trim().toLowerCase() : '';
    var tier = tierNormalized === 'gold' || tierNormalized === 'silver' || tierNormalized === 'bronze'
      ? tierNormalized
      : null;

    var scoreRaw = ex.score !== undefined && ex.score !== null ? Number(ex.score) : Number(r.score);
    var score = Number.isFinite(scoreRaw) ? clamp(Math.round(scoreRaw), 0, 100) : null;

    var qualityRaw = Number(r.qualityLevel);
    var qualityLevel = Number.isFinite(qualityRaw) ? Math.trunc(qualityRaw) : null;

    var fallbackUsed = Boolean(r.fallbackUsed);
    var refusal = Boolean(r.refusal);
    var error = Boolean(r.error);

    var parts = [
      modelDisplayName,
      latencyLabel,
      'P(allow) ' + pAllowPercent,
      'Confidence ' + confidencePercent,
      'Batch ' + batchSize
    ];
    if (tier) {
      parts.push(capitalizeWord(tier) + (score !== null ? ' (' + score + '/100)' : ' tier'));
    } else if (score !== null) {
      parts.push('Score ' + score + '/100');
    }
    if (fallbackUsed) {
      parts.push('Fallback model');
    }
    if (refusal) {
      parts.push('Fail-closed safety hold');
    } else if (error) {
      parts.push('Fail-closed fallback');
    }

    return {
      modelDisplayName: modelDisplayName,
      latencyMs: latencyMs,
      latencyLabel: latencyLabel,
      pAllow: pAllow,
      pAllowPercent: pAllowPercent,
      pBan: pBan,
      pAskToChange: pAskToChange,
      confidence: confidence,
      confidencePercent: confidencePercent,
      batchSize: batchSize,
      tier: tier,
      score: score,
      qualityLevel: qualityLevel,
      fallbackUsed: fallbackUsed,
      refusal: refusal,
      error: error,
      summary: parts.join(' | ')
    };
  }

  /**
   * Exponential backoff with jitter, capped at 10,000ms.
   */
  function nextReconnectDelay(attempt, rand) {
    var n = Number.isFinite(Number(attempt)) ? Math.max(0, Math.trunc(Number(attempt))) : 0;
    var rRaw = typeof rand === 'function' ? Number(rand()) : Math.random();
    var unit = Number.isFinite(rRaw) ? clamp(rRaw, 0, 1) : 0.5;
    var cappedBase = Math.min(10000, 500 * Math.pow(2, Math.min(n, 10)));
    var delay = Math.round(cappedBase * (0.75 + 0.25 * unit));
    return clamp(delay, 250, 10000);
  }

  /**
   * Resolves auto-follow transitions while respecting sticky typing locks.
   */
  function resolveAutoFollow(currentAppId, currentPhase, nextAppId, nextPhase, isTyping) {
    var curApp = String(currentAppId || 'idle').trim() || 'idle';
    var curPhase = String(currentPhase || 'idle').trim() || 'idle';
    var targetApp = String(nextAppId || 'idle').trim() || 'idle';
    var targetPhase = String(nextPhase || 'idle').trim() || 'idle';

    var hasDiff = targetApp !== curApp || targetPhase !== curPhase;
    if (!hasDiff) {
      return {
        appId: curApp,
        phase: curPhase,
        changed: false,
        held: false,
        pending: null
      };
    }

    if (isTyping) {
      return {
        appId: curApp,
        phase: curPhase,
        changed: false,
        held: true,
        pending: { appId: targetApp, phase: targetPhase }
      };
    }

    return {
      appId: targetApp,
      phase: targetPhase,
      changed: true,
      held: false,
      pending: null
    };
  }

  /**
   * Validates Show's Over redirect URLs (allows https://, http://, or single-leading-/ paths).
   */
  function isSafeRedirectUrl(url) {
    if (typeof url !== 'string') return false;
    var trimmed = url.trim();
    if (!trimmed) return false;
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
    return /^https?:\/\//i.test(trimmed) || /^\/(?![/\\])/.test(trimmed);
  }

  /**
   * Maps app-contract action kinds (kebab-case or snake_case) to RoomEngine wire types.
   */
  function mapOutboundWireType(kind) {
    if (typeof kind !== 'string') return null;
    var key = kind.trim();
    return Object.prototype.hasOwnProperty.call(WIRE_TYPE_MAP, key)
      ? WIRE_TYPE_MAP[key]
      : null;
  }

  /**
   * Returns a human-friendly title for an appId.
   */
  function getAppLabel(appId) {
    var id = String(appId || 'idle').trim() || 'idle';
    if (Object.prototype.hasOwnProperty.call(APP_LABELS, id)) {
      return APP_LABELS[id];
    }
    return id
      .split('-')
      .filter(Boolean)
      .map(capitalizeWord)
      .join(' ') || 'North Pole Stage';
  }

  /**
   * Picks a fresh geometric shape + palette color distinct from the current avatar when possible.
   */
  function pickNextAvatar(currentAvatar, rand) {
    var rFn = typeof rand === 'function' ? rand : Math.random;
    var cur = currentAvatar && typeof currentAvatar === 'object' ? currentAvatar : {};
    var shapeIdx = Math.floor(clamp(Number(rFn()) || 0, 0, 0.999999) * AVATAR_SHAPES.length);
    var colorIdx = Math.floor(clamp(Number(rFn()) || 0, 0, 0.999999) * AVATAR_PALETTE.length);
    var shape = AVATAR_SHAPES[shapeIdx];
    var color = AVATAR_PALETTE[colorIdx];
    if (shape === cur.shape && color === cur.color) {
      shape = AVATAR_SHAPES[(shapeIdx + 1) % AVATAR_SHAPES.length];
      color = AVATAR_PALETTE[(colorIdx + 1) % AVATAR_PALETTE.length];
    }
    return { shape: shape, color: color };
  }

  function formatCompactNumber(n) {
    var val = Number(n);
    if (!Number.isFinite(val)) return '0';
    if (val >= 1e9) return (val / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
    if (val >= 1e6) return (val / 1e6).toFixed(val >= 1e8 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (val >= 1e3) return Math.round(val / 1e3) + 'K';
    return String(Math.round(val));
  }

  function escapeXml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return {
    AVATAR_SHAPES: AVATAR_SHAPES,
    AVATAR_PALETTE: AVATAR_PALETTE,
    GRADES: GRADES,
    SLED_GRADES: SLED_GRADES,
    ORNAMENT_SHAPES: ORNAMENT_SHAPES,
    CITY_OPTIONS: CITY_OPTIONS,
    computeMinHoldRemaining: computeMinHoldRemaining,
    formatReceiptStats: formatReceiptStats,
    nextReconnectDelay: nextReconnectDelay,
    resolveAutoFollow: resolveAutoFollow,
    isSafeRedirectUrl: isSafeRedirectUrl,
    mapOutboundWireType: mapOutboundWireType,
    getAppLabel: getAppLabel,
    pickNextAvatar: pickNextAvatar,
    formatCompactNumber: formatCompactNumber,
    escapeXml: escapeXml
  };
});
