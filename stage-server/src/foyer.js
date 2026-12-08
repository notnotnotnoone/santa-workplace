/**
 * The Wonderville foyer: what the desk laptops (and anyone playing at home) share when they are online.
 *
 *   - Visitor sign-in: a username (checked by the AI moderator the first time it is used) plus an OPTIONAL 4-digit
 *     PIN that locks the name so the visitor can reclaim it on another laptop or at home. PINs are hashed with
 *     PBKDF2 and a per-name salt; five wrong tries lock the name for ten minutes. Never a password.
 *   - The living guestbook: a signed-in visitor leaves one wish (editable a few times), moderated by the same
 *     3-model pipeline as the phones, stored with the phone wishes so /api/wishes and the projector see it too.
 *   - The all-day Wolf of Wonderville board: each visitor's best Claus Street net worth for the day (Vancouver time).
 *   - The AI Shield: live moderation telemetry (screened, blocked, model, latency) for the foyer screens to flex.
 *
 * Foyer sockets connect to /ws?role=foyer&deviceId=... with no token: they are public, like phones, but a shared
 * foyer laptop is NEVER banned by device (the next visitor would inherit it). Bad names and wishes are simply
 * refused. Zero Node-only imports so this runs identically in Cloudflare Durable Objects and Node.js.
 */

import { hashString, lookupCity, sanitizeAvatar, sanitizeText, sanitizeUsername } from './protocol.js';

export const FOYER_TIMEZONE = 'America/Vancouver';
export const MAX_FOYER_WISH_LEN = 300;
export const MAX_FOYER_WISH_EDITS = 3;
export const FOYER_WISH_COOLDOWN_MS = 15_000;
export const PIN_MAX_FAILS = 5;
export const PIN_LOCK_MS = 10 * 60_000;
export const SCORE_COOLDOWN_MS = 10_000;
export const MAX_WORTH = 10_000_000;
export const BOARD_KEEP = 50;
export const BOARD_SHOW = 10;
export const WELCOME_WISHES = 400;
const PBKDF2_ITERATIONS = 20_000;
const BURST_LIMIT = 24;          // messages per socket per BURST_WINDOW_MS
const BURST_WINDOW_MS = 10_000;

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

function randomHex(n) {
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  return hex(bytes);
}

/** PBKDF2-SHA256 of a 4-digit PIN with a per-name salt (hex in, hex out). */
export async function hashPin(pin, saltHex, iterations = PBKDF2_ITERATIONS) {
  const subtle = globalThis.crypto.subtle;
  const key = await subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return hex(new Uint8Array(bits));
}

function sameHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const isPin = (pin) => typeof pin === 'string' && /^\d{4}$/.test(pin);

/** Case- and spacing-insensitive identity for a username ("Snow  Queen" and "snow queen" are one visitor). */
export function nameKey(name) {
  return sanitizeUsername(name).toLowerCase();
}

/** Today's date in the foyer's timezone, YYYY-MM-DD. */
export function foyerDay(ts) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: FOYER_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

/** What a foyer screen may see of a wish: no device ids. */
export function toFoyerWish(w) {
  if (!w) return null;
  return {
    id: w.id,
    username: w.username,
    text: w.text,
    city: w.city,
    lat: w.lat,
    lon: w.lon,
    tier: w.tier || 'bronze',
    at: w.updatedAt || w.createdAt || 0,
    source: String(w.userId || '').startsWith('visitor:') ? 'foyer' : 'stage'
  };
}

export class FoyerDesk {
  /**
   * @param {import('./room-engine.js').RoomEngine} room
   */
  constructor(room) {
    this.room = room;
    this.sockets = new Map();
    this._bursts = new WeakMap();
  }

  get storage() { return this.room.storage; }
  get now() { return this.room.now(); }

  /* ---------------------------------------------------------------- key/value helpers */

  _get(key, fallback = null) {
    const v = this.storage.kvGet(key);
    return v === null || v === undefined ? fallback : v;
  }

  _set(key, value) {
    this.storage.kvSet(key, value);
  }

  /* ---------------------------------------------------------------- sockets */

  add(socket, deviceId, opts = {}) {
    const key = this.room._socketKey(socket);
    socket.role = 'foyer';
    socket.deviceId = sanitizeText(deviceId || socket.deviceId, 64) || this.room._nextId('foyer');
    this.sockets.set(key, socket);
    if (opts.silent) return;
    this.room._sendJson(socket, {
      type: 'foyer_welcome',
      day: foyerDay(this.now),
      modelDisplayName: this.room.config.modelDisplayName,
      minHoldMs: this.room.config.minModerationHoldMs,
      shield: this.shield(),
      board: this.board(),
      wishes: this.storage.listWishes().slice(0, WELCOME_WISHES).map(toFoyerWish)
    });
  }

  remove(socket) {
    return this.sockets.delete(this.room._socketKey(socket));
  }

  has(socket) {
    return this.sockets.has(this.room._socketKey(socket));
  }

  count() {
    return this.sockets.size;
  }

  broadcast(obj) {
    if (this.sockets.size === 0) return;
    const raw = JSON.stringify(obj);
    for (const sock of this.sockets.values()) {
      try { sock.send(raw); } catch { /* broken socket: close handlers clean it up */ }
    }
  }

  /** A wish from anywhere (phone or foyer) was approved: every foyer screen plants it. */
  broadcastWish(wish) {
    const record = wish && wish.id ? this.storage.getWish(wish.id) || wish : wish;
    this.broadcast({ type: 'foyer_wish', wish: toFoyerWish(record) });
  }

  _burstOk(socket) {
    const now = this.now;
    let b = this._bursts.get(socket);
    if (!b || now - b.start > BURST_WINDOW_MS) {
      b = { start: now, n: 0 };
      this._bursts.set(socket, b);
    }
    b.n += 1;
    return b.n <= BURST_LIMIT;
  }

  /* ---------------------------------------------------------------- the AI Shield */

  shield() {
    const s = this._get('shield', null) || { screened: 0, allowed: 0, blocked: 0, latencySum: 0, latencyN: 0, lastLatencyMs: null };
    return {
      screened: s.screened,
      allowed: s.allowed,
      blocked: s.blocked,
      lastLatencyMs: s.lastLatencyMs,
      avgLatencyMs: s.latencyN ? Math.round(s.latencySum / s.latencyN) : null,
      model: s.model || this.room.config.modelDisplayName
    };
  }

  /** Every moderation result (phones and foyer alike) feeds the Shield. */
  record(result) {
    if (!result || typeof result !== 'object') return;
    const s = this._get('shield', null) || { screened: 0, allowed: 0, blocked: 0, latencySum: 0, latencyN: 0, lastLatencyMs: null };
    s.screened += 1;
    if (result.verdict === 'allow') s.allowed += 1; else s.blocked += 1;
    const r = result.receipt || {};
    if (Number.isFinite(r.latencyMs) && r.latencyMs > 0 && !r.error) {
      s.latencySum += r.latencyMs;
      s.latencyN += 1;
      s.lastLatencyMs = Math.round(r.latencyMs);
    }
    if (r.modelDisplayName) s.model = r.modelDisplayName;
    this._set('shield', s);
    this.broadcast({ type: 'foyer_shield', shield: this.shield() });
  }

  /* ---------------------------------------------------------------- the Wolf of Wonderville board */

  board(day = foyerDay(this.now)) {
    const rows = this._get(`board:${day}`, []);
    return { day, rows: rows.slice(0, BOARD_SHOW).map((r) => ({ name: r.name, worth: r.worth, ret: r.ret, at: r.at })) };
  }

  /* ---------------------------------------------------------------- sessions */

  _visitor(key) { return key ? this._get(`visitor:${key}`, null) : null; }

  _session(token) {
    if (typeof token !== 'string' || !/^[0-9a-f]{48}$/.test(token)) return null;
    const s = this._get(`session:${token}`, null);
    if (!s) return null;
    const v = this._visitor(s.key);
    return v ? { token, visitor: v } : null;
  }

  _openSession(visitor) {
    const token = randomHex(24);
    this._set(`session:${token}`, { key: visitor.key, at: this.now });
    return token;
  }

  _reply(socket, obj) {
    this.room._sendJson(socket, obj);
  }

  /* ---------------------------------------------------------------- messages */

  async handle(socket, msg) {
    if (!this._burstOk(socket)) {
      this._reply(socket, { type: 'action_error', requestId: sanitizeText(msg.requestId, 64) || undefined, code: 'slow_down' });
      return;
    }
    switch (msg.type) {
      case 'visitor_sign_in': return this._signIn(socket, msg);
      case 'visitor_resume': return this._resume(socket, msg);
      case 'visitor_sign_out': return this._signOut(socket, msg);
      case 'foyer_wish': return this._wish(socket, msg);
      case 'wolf_score': return this._score(socket, msg);
      default:
        this._reply(socket, { type: 'action_error', code: 'unknown_type' });
    }
  }

  async _signIn(socket, msg) {
    const requestId = sanitizeText(msg.requestId, 64) || this.room._nextId('req');
    const name = sanitizeUsername(msg.username);
    const key = nameKey(name);
    const pin = msg.pin === undefined || msg.pin === null || msg.pin === '' ? null : String(msg.pin);
    const fail = (code, extra = {}) => this._reply(socket, { type: 'visitor_result', requestId, ok: false, code, ...extra });

    if (key.length < 2) return fail('bad_name');
    if (pin !== null && !isPin(pin)) return fail('bad_pin');

    const existing = this._visitor(key);
    if (existing) {
      if (existing.pinHash) {
        if (pin === null) return fail('pin_required', { name: existing.name });
        const lock = this._get(`pinfail:${key}`, null);
        if (lock && lock.until > this.now) return fail('locked', { retryAfterMs: lock.until - this.now });
        const tryHash = await hashPin(pin, existing.pinSalt);
        if (!sameHex(tryHash, existing.pinHash)) {
          const expired = Boolean(lock && lock.until && lock.until <= this.now);
          const fails = (lock && !expired ? lock.count || 0 : 0) + 1;
          this._set(`pinfail:${key}`, { count: fails, until: fails >= PIN_MAX_FAILS ? this.now + PIN_LOCK_MS : 0 });
          return fail('wrong_pin', { triesLeft: Math.max(0, PIN_MAX_FAILS - fails) });
        }
        this._set(`pinfail:${key}`, null);
      } else if (pin !== null) {
        // an open (no-PIN) name can be locked by whoever is using it now
        existing.pinSalt = randomHex(16);
        existing.pinHash = await hashPin(pin, existing.pinSalt);
        existing.updatedAt = this.now;
        this._set(`visitor:${key}`, existing);
      }
      const token = this._openSession(existing);
      return this._reply(socket, { type: 'visitor_result', requestId, ok: true, token, name: existing.name, hasPin: Boolean(existing.pinHash), created: false, wish: toFoyerWish(this.storage.getWish(existing.wishId)) });
    }

    // A brand-new name: the AI moderator looks at it once, with the same flex the phones get.
    this._reply(socket, {
      type: 'moderation_pending',
      requestId,
      kind: 'username',
      modelDisplayName: this.room.config.modelDisplayName,
      minHoldMs: this.room.config.minModerationHoldMs
    });
    const result = await this.room.moderationQueue.enqueue({ kind: 'username', username: name, text: '' });
    if (this.room._disposed) return;
    if (result.verdict !== 'allow') {
      return fail(result.verdict === 'ban' ? 'name_blocked' : 'name_rejected', { receipt: result.receipt });
    }
    // two laptops racing for the same new name: the first one wins, the second signs into it like any open name
    const raced = this._visitor(key);
    const visitor = raced || { key, name, pinHash: null, pinSalt: null, wishId: null, wishEdits: 0, lastWishAt: 0, createdAt: this.now, updatedAt: this.now };
    if (!raced && pin !== null) {
      visitor.pinSalt = randomHex(16);
      visitor.pinHash = await hashPin(pin, visitor.pinSalt);
    }
    if (!raced) this._set(`visitor:${key}`, visitor);
    if (raced && raced.pinHash) return fail('pin_required', { name: raced.name });
    const token = this._openSession(visitor);
    this._reply(socket, { type: 'visitor_result', requestId, ok: true, token, name: visitor.name, hasPin: Boolean(visitor.pinHash), created: !raced, receipt: result.receipt, wish: null });
  }

  _resume(socket, msg) {
    const requestId = sanitizeText(msg.requestId, 64) || undefined;
    const s = this._session(msg.token);
    if (!s) return this._reply(socket, { type: 'visitor_result', requestId, ok: false, code: 'signed_out' });
    this._reply(socket, { type: 'visitor_result', requestId, ok: true, token: s.token, name: s.visitor.name, hasPin: Boolean(s.visitor.pinHash), created: false, resumed: true, wish: toFoyerWish(this.storage.getWish(s.visitor.wishId)) });
  }

  _signOut(socket, msg) {
    if (this._session(msg.token)) this._set(`session:${msg.token}`, null);
    this._reply(socket, { type: 'visitor_signed_out', requestId: sanitizeText(msg.requestId, 64) || undefined });
  }

  async _wish(socket, msg) {
    const requestId = sanitizeText(msg.requestId, 64) || this.room._nextId('req');
    const s = this._session(msg.token);
    const fail = (code, extra = {}) => this._reply(socket, { type: 'foyer_wish_result', requestId, ok: false, code, ...extra });
    if (!s) return fail('signed_out');
    const text = sanitizeText(msg.text, MAX_FOYER_WISH_LEN);
    if (text.length < 2) return fail('empty');

    const v = s.visitor;
    const isEdit = Boolean(v.wishId);
    if (isEdit) {
      if ((v.wishEdits || 0) >= MAX_FOYER_WISH_EDITS) return fail('edit_limit');
      const wait = (v.lastWishAt || 0) + FOYER_WISH_COOLDOWN_MS - this.now;
      if (wait > 0) return fail('cooldown', { retryAfterMs: wait });
    }

    const kind = isEdit ? 'wish_edit' : 'wish';
    this._reply(socket, { type: 'moderation_pending', requestId, kind, modelDisplayName: this.room.config.modelDisplayName, minHoldMs: this.room.config.minModerationHoldMs });
    const result = await this.room.moderationQueue.enqueue({ kind, username: v.name, text });
    if (this.room._disposed) return;
    if (result.verdict !== 'allow') {
      return fail(result.verdict === 'ban' ? 'wish_blocked' : 'ask_to_change', { verdict: result.verdict, receipt: result.receipt });
    }

    const latest = this._visitor(v.key) || v;
    const nowTs = this.now;
    const wishId = latest.wishId || `wish_v_${hashString(latest.key).toString(36)}_${randomHex(3)}`;
    const existingWish = this.storage.getWish(wishId);
    const loc = lookupCity(msg.city, msg.lat, msg.lon, { jitterSeed: wishId });
    const saved = this.storage.upsertWish({
      id: wishId,
      userId: `visitor:${latest.key}`,
      username: latest.name,
      avatar: sanitizeAvatar(null, latest.key),
      text,
      city: loc.city,
      lat: loc.lat,
      lon: loc.lon,
      score: Number.isFinite(result.score) ? result.score : 0,
      tier: result.tier || 'bronze',
      isEdit: Boolean(existingWish),
      createdAt: existingWish ? existingWish.createdAt : nowTs,
      updatedAt: nowTs
    });
    latest.wishId = wishId;
    if (existingWish) latest.wishEdits = (latest.wishEdits || 0) + 1;
    latest.lastWishAt = nowTs;
    latest.updatedAt = nowTs;
    this._set(`visitor:${latest.key}`, latest);

    // the projector (presenters) gets the usual stage:wish; every foyer screen gets it through broadcastWish
    this.room._broadcastStageEvent('stage:wish', {
      id: saved.id, userId: saved.userId, username: saved.username, avatar: saved.avatar, text: saved.text,
      city: saved.city, lat: saved.lat, lon: saved.lon, score: saved.score, tier: saved.tier, isEdit: saved.isEdit
    });
    this._reply(socket, {
      type: 'foyer_wish_result', requestId, ok: true, wish: toFoyerWish(saved),
      remainingEdits: Math.max(0, MAX_FOYER_WISH_EDITS - (latest.wishEdits || 0)), receipt: result.receipt
    });
  }

  _score(socket, msg) {
    const requestId = sanitizeText(msg.requestId, 64) || undefined;
    const s = this._session(msg.token);
    if (!s) return this._reply(socket, { type: 'wolf_result', requestId, ok: false, code: 'signed_out' });
    const worth = Number(msg.worth);
    if (!Number.isFinite(worth) || worth <= 0 || worth > MAX_WORTH) return this._reply(socket, { type: 'wolf_result', requestId, ok: false, code: 'bad_score' });
    const v = s.visitor;
    const last = this._get(`scoreat:${v.key}`, 0);
    if (this.now - last < SCORE_COOLDOWN_MS) return this._reply(socket, { type: 'wolf_result', requestId, ok: false, code: 'cooldown' });
    this._set(`scoreat:${v.key}`, this.now);

    const day = foyerDay(this.now);
    const rows = this._get(`board:${day}`, []);
    const rounded = Math.round(worth * 100) / 100;
    const ret = Number.isFinite(Number(msg.ret)) ? Math.round(Number(msg.ret) * 10000) / 10000 : rounded / 10000 - 1;
    const at = rows.findIndex((r) => r.key === v.key);
    let improved = false;
    if (at < 0) { rows.push({ key: v.key, name: v.name, worth: rounded, ret, at: this.now }); improved = true; }
    else if (rounded > rows[at].worth) { rows[at] = { key: v.key, name: v.name, worth: rounded, ret, at: this.now }; improved = true; }
    rows.sort((a, b) => b.worth - a.worth || a.at - b.at);
    if (rows.length > BOARD_KEEP) rows.length = BOARD_KEEP;
    this._set(`board:${day}`, rows);
    const rank = rows.findIndex((r) => r.key === v.key) + 1;
    this._reply(socket, { type: 'wolf_result', requestId, ok: true, improved, rank: rank || null, board: this.board(day) });
    if (improved) this.broadcast({ type: 'foyer_board', board: this.board(day) });
  }
}
