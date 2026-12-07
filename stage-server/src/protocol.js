/**
 * Wire protocol constants, sanitizers, city coordinate lookup, and Section 4 payload normalizers.
 * Zero Node-only imports so this runs identically in Cloudflare Workers and Node.js.
 */

export const AVATAR_SHAPES = Object.freeze(['circle', 'triangle', 'square', 'diamond', 'hex', 'star']);
export const AVATAR_PALETTE = Object.freeze([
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
]);

export const GRADES = Object.freeze(['9', '10', '11', '12', 'Staff']);
export const SLED_GRADES = Object.freeze(['9', '10', '11', '12']);
export const SLED_ACTIONS = Object.freeze(['boost', 'sabotage', 'shield']);
export const GEM_ICONS = Object.freeze(['gem', 'spark', 'crown']);
export const SLOP_ICONS = Object.freeze(['slop', 'trash', 'skull']);
export const ORNAMENT_SHAPES = Object.freeze(['star', 'bauble', 'icicle', 'gift', 'bell', 'snowflake']);
export const TRACKER_KINDS = Object.freeze(['detour', 'boost']);

export const MAX_PAYLOAD_BYTES = 8192;

export const DEFAULT_CITY = Object.freeze({
  city: 'Vancouver, Canada',
  lat: 49.2827,
  lon: -123.1207
});

export const CITY_LIST = Object.freeze([
  DEFAULT_CITY,
  { city: 'Victoria, Canada', lat: 48.4284, lon: -123.3656 },
  { city: 'Burnaby, Canada', lat: 49.2488, lon: -122.9805 },
  { city: 'Surrey, Canada', lat: 49.1913, lon: -122.8490 },
  { city: 'Richmond, Canada', lat: 49.1666, lon: -123.1336 },
  { city: 'Kelowna, Canada', lat: 49.8880, lon: -119.4960 },
  { city: 'Calgary, Canada', lat: 51.0447, lon: -114.0719 },
  { city: 'Edmonton, Canada', lat: 53.5461, lon: -113.4938 },
  { city: 'Saskatoon, Canada', lat: 52.1332, lon: -106.6700 },
  { city: 'Winnipeg, Canada', lat: 49.8951, lon: -97.1384 },
  { city: 'Toronto, Canada', lat: 43.6532, lon: -79.3832 },
  { city: 'Ottawa, Canada', lat: 45.4215, lon: -75.6972 },
  { city: 'Montreal, Canada', lat: 45.5017, lon: -73.5673 },
  { city: 'Quebec City, Canada', lat: 46.8139, lon: -71.2080 },
  { city: 'Halifax, Canada', lat: 44.6488, lon: -63.5752 },
  { city: "St. John's, Canada", lat: 47.5615, lon: -52.7126 },
  { city: 'Whitehorse, Canada', lat: 60.7212, lon: -135.0568 },
  { city: 'Yellowknife, Canada', lat: 62.4540, lon: -114.3718 },
  { city: 'Seattle, USA', lat: 47.6062, lon: -122.3321 },
  { city: 'Portland, USA', lat: 45.5152, lon: -122.6784 },
  { city: 'San Francisco, USA', lat: 37.7749, lon: -122.4194 },
  { city: 'Los Angeles, USA', lat: 34.0522, lon: -118.2437 },
  { city: 'New York, USA', lat: 40.7128, lon: -74.0060 },
  { city: 'Chicago, USA', lat: 41.8781, lon: -87.6298 },
  { city: 'London, UK', lat: 51.5072, lon: -0.1276 },
  { city: 'Paris, France', lat: 48.8566, lon: 2.3522 },
  { city: 'Berlin, Germany', lat: 52.5200, lon: 13.4050 },
  { city: 'Reykjavik, Iceland', lat: 64.1466, lon: -21.9426 },
  { city: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503 },
  { city: 'Seoul, South Korea', lat: 37.5665, lon: 126.9780 },
  { city: 'Singapore, Singapore', lat: 1.3521, lon: 103.8198 },
  { city: 'Sydney, Australia', lat: -33.8688, lon: 151.2093 },
  { city: 'Melbourne, Australia', lat: -37.8136, lon: 144.9631 },
  { city: 'Auckland, New Zealand', lat: -36.8485, lon: 174.7633 }
]);

function normalizeCityKey(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const CITY_LOOKUP = (() => {
  const map = new Map();
  for (const entry of CITY_LIST) {
    const fullKey = normalizeCityKey(entry.city);
    const shortName = entry.city.split(',')[0];
    const shortKey = normalizeCityKey(shortName);
    map.set(fullKey, entry);
    if (!map.has(shortKey)) map.set(shortKey, entry);
  }
  return map;
})();

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Deterministic 32-bit FNV-1a hash for strings.
 */
export function hashString(str) {
  const s = String(str ?? '');
  let hash = 2166136261;
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Normalizes a hex color (#RGB or #RRGGBB) to lowercase #rrggbb, or returns `fallback`.
 */
export function normalizeHexColor(color, fallback = AVATAR_PALETTE[0]) {
  if (typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  const six = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (six) return '#' + six[1].toLowerCase();
  const three = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (three) {
    const [r, g, b] = three[1].toLowerCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

/**
 * Strips ASCII/C1 control chars (converting tabs/newlines to spaces), trims, and clamps length.
 */
export function sanitizeText(str, maxLen = 200) {
  if (str === undefined || str === null) return '';
  const limit = Number.isFinite(maxLen) && maxLen >= 0 ? Math.trunc(maxLen) : 200;
  if (limit === 0) return '';

  const cleaned = String(str)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF\u202A-\u202E]/g, '')
    .trim();

  return cleaned.slice(0, limit).trim();
}

/**
 * Sanitizes a display username (max 24 chars, printable, single-spaced).
 */
export function sanitizeUsername(str) {
  return sanitizeText(str, 24).replace(/\s+/g, ' ').trim();
}

/**
 * Sanitizes an avatar object `{ shape, color }`, falling back deterministically by `deviceId`.
 */
export function sanitizeAvatar(avatar, deviceId = '') {
  const seed = hashString(deviceId || 'noel');
  const fallbackShape = AVATAR_SHAPES[seed % AVATAR_SHAPES.length];
  const fallbackColor = AVATAR_PALETTE[(seed >>> 4) % AVATAR_PALETTE.length];

  const src = avatar && typeof avatar === 'object' ? avatar : {};
  const shape = AVATAR_SHAPES.includes(src.shape) ? src.shape : fallbackShape;
  const color = normalizeHexColor(src.color, fallbackColor);
  return { shape, color };
}

/**
 * Validates a grade string against `GRADES` (`9`, `10`, `11`, `12`, `Staff`).
 * Returns the canonical grade string or `undefined`.
 */
export function sanitizeGrade(grade) {
  if (grade === undefined || grade === null) return undefined;
  const raw = String(grade).trim();
  if (!raw) return undefined;
  if (raw.toLowerCase() === 'staff') return 'Staff';
  return GRADES.includes(raw) ? raw : undefined;
}

function parseFiniteCoord(val, min, max) {
  if (val === undefined || val === null || val === '' || typeof val === 'boolean') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Math.round(n * 10000) / 10000;
}

function applyDeterministicJitter(lat, lon, jitterSeed) {
  if (!jitterSeed) return { lat, lon };
  const h1 = hashString(String(jitterSeed) + ':lat');
  const h2 = hashString(String(jitterSeed) + ':lon');
  const dLat = (((h1 % 1000) / 999) - 0.5) * 0.24;
  const dLon = (((h2 % 1000) / 999) - 0.5) * 0.24;
  const nextLat = Math.max(-90, Math.min(90, Math.round((lat + dLat) * 10000) / 10000));
  const nextLon = Math.max(-180, Math.min(180, Math.round((lon + dLon) * 10000) / 10000));
  return { lat: nextLat, lon: nextLon };
}

/**
 * Looks up a city by name or coordinates, defaulting to Vancouver, Canada.
 * Optionally applies small deterministic jitter when `opts.jitterSeed` is given.
 */
export function lookupCity(name, lat, lon, opts = {}) {
  const cleanName = sanitizeText(name, 64);
  const validLat = parseFiniteCoord(lat, -90, 90);
  const validLon = parseFiniteCoord(lon, -180, 180);

  let base = null;

  if (cleanName) {
    const fullKey = normalizeCityKey(cleanName);
    const shortKey = normalizeCityKey(cleanName.split(',')[0]);
    const matched = CITY_LOOKUP.get(fullKey) || CITY_LOOKUP.get(shortKey);
    if (matched) {
      base = { city: matched.city, lat: matched.lat, lon: matched.lon };
    } else if (validLat !== null && validLon !== null) {
      base = { city: cleanName, lat: validLat, lon: validLon };
    }
  } else if (validLat !== null && validLon !== null) {
    base = { city: DEFAULT_CITY.city, lat: validLat, lon: validLon };
  }

  if (!base) {
    base = { city: DEFAULT_CITY.city, lat: DEFAULT_CITY.lat, lon: DEFAULT_CITY.lon };
  }

  if (opts && opts.jitterSeed) {
    const jittered = applyDeterministicJitter(base.lat, base.lon, opts.jitterSeed);
    return { city: base.city, lat: jittered.lat, lon: jittered.lon };
  }

  return base;
}

/**
 * Safely parses and size-limits an inbound WebSocket message (max 8KB by default).
 */
export function parseClientMessage(raw, maxBytes = MAX_PAYLOAD_BYTES) {
  let str;
  let byteLength;

  if (typeof raw === 'string') {
    str = raw;
    byteLength = textEncoder.encode(str).byteLength;
  } else if (raw instanceof Uint8Array || raw instanceof ArrayBuffer) {
    const view = raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw;
    byteLength = view.byteLength;
    if (byteLength > maxBytes) {
      return { ok: false, error: 'payload_too_large' };
    }
    str = textDecoder.decode(view);
  } else {
    return { ok: false, error: 'invalid_message' };
  }

  if (byteLength > maxBytes) {
    return { ok: false, error: 'payload_too_large' };
  }

  let parsed;
  try {
    parsed = JSON.parse(str);
  } catch {
    return { ok: false, error: 'invalid_json' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'invalid_message' };
  }

  if (typeof parsed.type !== 'string' || parsed.type.trim().length === 0 || parsed.type.length > 64) {
    return { ok: false, error: 'invalid_message' };
  }

  return { ok: true, msg: parsed };
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function toFiniteNumber(val) {
  if (val === undefined || val === null || val === '' || typeof val === 'boolean') return NaN;
  const n = Number(val);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Section 4 normalizer: `telemetry-guess` -> `{ guess: number }`
 */
export function normalizeTelemetryGuess(payload) {
  const src = payload && typeof payload === 'object' ? payload : {};
  const n = toFiniteNumber(src.guess);
  if (!Number.isFinite(n) || n < 0 || n > 1e12) {
    return { ok: false, error: 'invalid_guess' };
  }
  return { ok: true, data: { guess: Math.round(n) } };
}

/**
 * Section 4 normalizer: `telemetry-react` -> `{ side: "gem"|"slop", icon: string }`
 */
export function normalizeTelemetryReact(payload) {
  const src = payload && typeof payload === 'object' ? payload : {};
  const side = src.side === 'gem' || src.side === 'slop' ? src.side : null;
  if (!side) {
    return { ok: false, error: 'invalid_side' };
  }

  const allowed = side === 'gem' ? GEM_ICONS : SLOP_ICONS;
  const rawIcon = typeof src.icon === 'string' ? src.icon.trim() : '';
  const icon = rawIcon === '' ? side : rawIcon;

  if (!allowed.includes(icon)) {
    return { ok: false, error: 'invalid_icon' };
  }

  return { ok: true, data: { side, icon } };
}

/**
 * Section 4 normalizer: `shooting-star` -> `{ color: string, angle?: number, power?: number }`
 */
export function normalizeShootingStar(payload) {
  const src = payload && typeof payload === 'object' ? payload : {};
  const color = normalizeHexColor(src.color, '#fde68a');
  const data = { color };

  const angle = toFiniteNumber(src.angle);
  if (Number.isFinite(angle)) {
    data.angle = Math.round(clamp(angle, -180, 180) * 1000) / 1000;
  }

  const power = toFiniteNumber(src.power);
  if (Number.isFinite(power)) {
    data.power = Math.round(clamp(power, 0, 1) * 1000) / 1000;
  }

  return { ok: true, data };
}

/**
 * Section 4 normalizer: `sled-action` -> `{ grade, action, targetGrade? }`
 */
export function normalizeSledAction(payload) {
  const src = payload && typeof payload === 'object' ? payload : {};
  const grade = src.grade !== undefined && src.grade !== null ? String(src.grade).trim() : '';
  if (!SLED_GRADES.includes(grade)) {
    return { ok: false, error: 'invalid_grade' };
  }

  const action = typeof src.action === 'string' ? src.action.trim() : '';
  if (!SLED_ACTIONS.includes(action)) {
    return { ok: false, error: 'invalid_action' };
  }

  const data = { grade, action };
  if (action === 'sabotage') {
    const targetGrade = src.targetGrade !== undefined && src.targetGrade !== null
      ? String(src.targetGrade).trim()
      : '';
    if (!SLED_GRADES.includes(targetGrade) || targetGrade === grade) {
      return { ok: false, error: 'invalid_target_grade' };
    }
    data.targetGrade = targetGrade;
  }

  return { ok: true, data };
}

/**
 * Section 4 normalizer: `ornament-place` -> `{ shape, color, x, y }`
 */
export function normalizeOrnamentPlace(payload) {
  const src = payload && typeof payload === 'object' ? payload : {};
  const shape = typeof src.shape === 'string' ? src.shape.trim() : '';
  if (!ORNAMENT_SHAPES.includes(shape)) {
    return { ok: false, error: 'invalid_shape' };
  }

  const x = toFiniteNumber(src.x);
  const y = toFiniteNumber(src.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, error: 'invalid_coords' };
  }

  const color = normalizeHexColor(src.color, '#ef4444');
  return {
    ok: true,
    data: {
      shape,
      color,
      x: Math.round(clamp(x, 0, 1) * 10000) / 10000,
      y: Math.round(clamp(y, 0, 1) * 10000) / 10000
    }
  };
}

/**
 * Section 4 normalizer: `tracker-vote` -> `{ kind: "detour"|"boost", choice?: string }`
 */
export function normalizeTrackerVote(payload) {
  const src = payload && typeof payload === 'object' ? payload : {};
  const kind = typeof src.kind === 'string' ? src.kind.trim() : '';
  if (!TRACKER_KINDS.includes(kind)) {
    return { ok: false, error: 'invalid_kind' };
  }

  const choice = sanitizeText(src.choice, 48);
  if (kind === 'detour' && !choice) {
    return { ok: false, error: 'invalid_choice' };
  }

  const data = { kind };
  if (choice) data.choice = choice;
  return { ok: true, data };
}

const SECTION4_NORMALIZERS = Object.freeze({
  'telemetry-guess': normalizeTelemetryGuess,
  'telemetry-react': normalizeTelemetryReact,
  'shooting-star': normalizeShootingStar,
  'sled-action': normalizeSledAction,
  'ornament-place': normalizeOrnamentPlace,
  'tracker-vote': normalizeTrackerVote
});

/**
 * Dispatches Section 4 normalization by event/action kind.
 */
export function normalizeSection4Payload(kind, payload) {
  const fn = SECTION4_NORMALIZERS[kind];
  if (!fn) return { ok: false, error: 'unknown_kind' };
  return fn(payload);
}
