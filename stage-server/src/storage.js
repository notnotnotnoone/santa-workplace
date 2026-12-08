/**
 * Pluggable storage adapters (InMemoryStorage + Cloudflare Durable Object SqliteDoStorage).
 * Zero Node-only imports so this runs identically in Cloudflare Workers and Node.js.
 */

import { sanitizeAvatar, sanitizeGrade, sanitizeText, sanitizeUsername } from './protocol.js';

const TIER_RANK = Object.freeze({
  gold: 0,
  silver: 1,
  bronze: 2
});

function normalizeTier(tier) {
  const t = String(tier || 'bronze').trim().toLowerCase();
  return t === 'gold' || t === 'silver' ? t : 'bronze';
}

function normalizeTimestamp(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function normalizeOptionalTimestamp(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function normalizeCount(val, fallback = 0) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : fallback;
}

function normalizeProfile(deviceId, raw, existing, nowTs) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const hasUsername = Object.prototype.hasOwnProperty.call(src, 'username');
  const hasApproved = Object.prototype.hasOwnProperty.call(src, 'usernameApproved');
  const hasAvatar = Object.prototype.hasOwnProperty.call(src, 'avatar');
  const hasGrade = Object.prototype.hasOwnProperty.call(src, 'grade');
  const hasWishId = Object.prototype.hasOwnProperty.call(src, 'wishId');
  const hasEditCount = Object.prototype.hasOwnProperty.call(src, 'wishEditCount');
  const hasLastEdit = Object.prototype.hasOwnProperty.call(src, 'lastWishEditAt');
  const hasCandyCount = Object.prototype.hasOwnProperty.call(src, 'candySentCount');

  const cleanUsername = hasUsername
    ? (src.username ? sanitizeUsername(src.username) || null : null)
    : (existing ? existing.username : null);

  return {
    deviceId: String(deviceId),
    username: cleanUsername,
    usernameApproved: hasApproved
      ? Boolean(src.usernameApproved)
      : (existing ? Boolean(existing.usernameApproved) : false),
    avatar: hasAvatar
      ? sanitizeAvatar(src.avatar, deviceId)
      : (existing ? sanitizeAvatar(existing.avatar, deviceId) : sanitizeAvatar(null, deviceId)),
    grade: hasGrade
      ? (sanitizeGrade(src.grade) ?? null)
      : (existing ? existing.grade : null),
    wishId: hasWishId
      ? (src.wishId ? String(src.wishId) : null)
      : (existing ? existing.wishId : null),
    wishEditCount: hasEditCount
      ? normalizeCount(src.wishEditCount, 0)
      : (existing ? existing.wishEditCount : 0),
    lastWishEditAt: hasLastEdit
      ? normalizeOptionalTimestamp(src.lastWishEditAt)
      : (existing ? existing.lastWishEditAt : null),
    candySentCount: hasCandyCount
      ? normalizeCount(src.candySentCount, 0)
      : (existing ? existing.candySentCount : 0),
    createdAt: existing ? existing.createdAt : normalizeTimestamp(src.createdAt, nowTs),
    updatedAt: normalizeTimestamp(src.updatedAt, nowTs)
  };
}

function cloneProfile(profile) {
  if (!profile) return null;
  return {
    ...profile,
    avatar: { ...profile.avatar }
  };
}

function normalizeWish(wish, existing, nowTs) {
  const src = wish && typeof wish === 'object' ? wish : {};
  const userId = String(src.userId || existing?.userId || '');
  const grade = sanitizeGrade(src.grade) ?? null;
  const latNum = Number(src.lat);
  const lonNum = Number(src.lon);
  const scoreNum = Number(src.score);

  return {
    id: String(src.id),
    userId,
    username: sanitizeUsername(src.username || existing?.username || 'Elf') || 'Elf',
    avatar: sanitizeAvatar(src.avatar, userId),
    grade,
    text: sanitizeText(src.text ?? '', 600),
    city: sanitizeText(src.city || 'Vancouver, Canada', 64) || 'Vancouver, Canada',
    lat: Number.isFinite(latNum) ? latNum : 49.2827,
    lon: Number.isFinite(lonNum) ? lonNum : -123.1207,
    score: Number.isFinite(scoreNum) ? Math.min(100, Math.max(0, Math.round(scoreNum))) : 0,
    tier: normalizeTier(src.tier),
    isEdit: Boolean(src.isEdit),
    createdAt: existing ? existing.createdAt : normalizeTimestamp(src.createdAt, nowTs),
    updatedAt: normalizeTimestamp(src.updatedAt, nowTs)
  };
}

function toPublicWish(record) {
  if (!record) return null;
  return {
    id: record.id,
    userId: record.userId,
    username: record.username,
    avatar: { ...record.avatar },
    ...(record.grade ? { grade: record.grade } : {}),
    text: record.text,
    city: record.city,
    lat: record.lat,
    lon: record.lon,
    score: record.score,
    tier: record.tier,
    isEdit: Boolean(record.isEdit),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt
  };
}

function normalizeCandyGram(gram, nowTs) {
  const src = gram && typeof gram === 'object' ? gram : {};
  return {
    id: String(src.id),
    fromUserId: src.fromUserId ? String(src.fromUserId) : '',
    fromUsername: sanitizeUsername(src.fromUsername || '') || 'Elf',
    fromGrade: sanitizeGrade(src.fromGrade) ?? null,
    toUserId: String(src.toUserId || ''),
    toUsername: sanitizeUsername(src.toUsername || '') || 'Elf',
    toGrade: sanitizeGrade(src.toGrade) ?? null,
    anonymous: Boolean(src.anonymous),
    text: sanitizeText(src.text ?? '', 600),
    createdAt: normalizeTimestamp(src.createdAt, nowTs)
  };
}

function toPublicCandyGram(record) {
  const anonymous = Boolean(record.anonymous);
  return {
    id: record.id,
    fromUserId: anonymous ? null : record.fromUserId,
    fromUsername: anonymous ? null : record.fromUsername,
    ...(anonymous ? {} : (record.fromGrade ? { fromGrade: record.fromGrade } : {})),
    toUserId: record.toUserId,
    toUsername: record.toUsername,
    ...(record.toGrade ? { toGrade: record.toGrade } : {}),
    anonymous,
    text: record.text,
    createdAt: record.createdAt
  };
}

function toCandyUser(profile) {
  return {
    userId: profile.deviceId,
    username: profile.username,
    avatar: { ...profile.avatar },
    ...(profile.grade ? { grade: profile.grade } : {})
  };
}

function execRows(sql, query, ...params) {
  const cursor = sql.exec(query, ...params);
  if (!cursor) return [];
  if (typeof cursor.toArray === 'function') return cursor.toArray();
  if (Array.isArray(cursor)) return cursor;
  if (typeof cursor[Symbol.iterator] === 'function') return Array.from(cursor);
  if (Array.isArray(cursor.results)) return cursor.results;
  return [];
}

/**
 * Synchronous in-memory storage adapter with JSON-serializable snapshot export/import
 * for local Node dev persistence without Node-only imports.
 */
export class InMemoryStorage {
  /**
   * @param {{ now?: () => number, onChange?: () => void }} [opts]
   */
  constructor(opts = {}) {
    this._now = typeof opts.now === 'function' ? opts.now : () => Date.now();
    this._onChange = typeof opts.onChange === 'function' ? opts.onChange : null;
    this._seq = 0;
    this._bans = new Map();
    this._profiles = new Map();
    this._wishes = new Map();
    this._candyGrams = [];
    this._kv = new Map();
  }

  /** Small JSON key/value store (the foyer's visitors, sessions, board and AI Shield stats). null deletes. */
  kvGet(key) {
    const raw = this._kv.get(String(key));
    return raw === undefined ? null : JSON.parse(raw);
  }

  kvSet(key, value) {
    if (value === null || value === undefined) this._kv.delete(String(key));
    else this._kv.set(String(key), JSON.stringify(value));
    this._notifyChange();
  }

  _notifyChange() {
    if (this._onChange) {
      try {
        this._onChange();
      } catch {
        // Ignore observer errors
      }
    }
  }

  isBanned(deviceId) {
    if (!deviceId) return false;
    return this._bans.has(String(deviceId));
  }

  getBan(deviceId) {
    if (!deviceId) return null;
    const entry = this._bans.get(String(deviceId));
    return entry ? { ...entry } : null;
  }

  banDevice(deviceId, reason = '', now = this._now()) {
    const id = String(deviceId || '').trim();
    if (!id) return null;
    const record = {
      deviceId: id,
      reason: sanitizeText(reason, 200),
      bannedAt: normalizeTimestamp(now, this._now())
    };
    this._bans.set(id, record);
    this._notifyChange();
    return { ...record };
  }

  getProfile(deviceId) {
    if (!deviceId) return null;
    return cloneProfile(this._profiles.get(String(deviceId)) || null);
  }

  saveProfile(deviceId, profile) {
    const id = String(deviceId || '').trim();
    if (!id) throw new Error('deviceId is required');
    const existing = this._profiles.get(id) || null;
    const seq = existing ? existing._seq : ++this._seq;
    const normalized = normalizeProfile(id, profile, existing, this._now());
    this._profiles.set(id, { ...normalized, _seq: seq });
    this._notifyChange();
    return cloneProfile(normalized);
  }

  upsertWish(wish) {
    if (!wish || !wish.id) throw new Error('wish.id is required');
    const id = String(wish.id);
    const existing = this._wishes.get(id) || null;
    const normalized = normalizeWish(wish, existing, this._now());
    const seq = ++this._seq;
    this._wishes.set(id, { ...normalized, _seq: seq });
    this._notifyChange();
    return toPublicWish(normalized);
  }

  getWish(wishId) {
    if (!wishId) return null;
    return toPublicWish(this._wishes.get(String(wishId)) || null);
  }

  listWishes() {
    const records = [...this._wishes.values()];
    records.sort((a, b) => {
      const rankDiff = (TIER_RANK[a.tier] ?? 2) - (TIER_RANK[b.tier] ?? 2);
      if (rankDiff !== 0) return rankDiff;
      if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt;
      if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt;
      return b._seq - a._seq;
    });
    return records.map(toPublicWish);
  }

  saveCandyGram(gram) {
    if (!gram || !gram.id) throw new Error('gram.id is required');
    const normalized = normalizeCandyGram(gram, this._now());
    const record = { ...normalized, _seq: ++this._seq };
    this._candyGrams.push(record);
    this._notifyChange();
    return toPublicCandyGram(record);
  }

  listCandyGramsFor(deviceId) {
    if (!deviceId) return [];
    const target = String(deviceId);
    const matches = this._candyGrams.filter((g) => g.toUserId === target);
    matches.sort((a, b) => {
      if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt;
      return b._seq - a._seq;
    });
    return matches.map(toPublicCandyGram);
  }

  listCandyUsers() {
    const profiles = [...this._profiles.values()]
      .filter((p) => !this._bans.has(p.deviceId) && Boolean(p.username) && Boolean(p.usernameApproved))
      .sort((a, b) => a._seq - b._seq);
    return profiles.map(toCandyUser);
  }

  /**
   * Returns a JSON-serializable snapshot of all storage collections for local dev persistence.
   */
  exportSnapshot() {
    return {
      version: 1,
      bans: [...this._bans.values()].map((b) => ({ ...b })),
      profiles: [...this._profiles.values()].map(({ _seq, ...rest }) => cloneProfile(rest)),
      wishes: [...this._wishes.values()].map(({ _seq, ...rest }) => ({
        ...rest,
        avatar: { ...rest.avatar }
      })),
      candyGrams: this._candyGrams.map(({ _seq, ...rest }) => ({ ...rest })),
      kv: Object.fromEntries(this._kv)
    };
  }

  /**
   * Hydrates storage from a snapshot created by `exportSnapshot()`.
   */
  importSnapshot(data) {
    this._bans.clear();
    this._profiles.clear();
    this._wishes.clear();
    this._candyGrams = [];
    this._kv.clear();
    this._seq = 0;

    if (!data || typeof data !== 'object') return;

    if (data.kv && typeof data.kv === 'object') {
      for (const [k, v] of Object.entries(data.kv)) if (typeof v === 'string') this._kv.set(k, v);
    }

    if (Array.isArray(data.bans)) {
      for (const b of data.bans) {
        if (b && b.deviceId) {
          this._bans.set(String(b.deviceId), {
            deviceId: String(b.deviceId),
            reason: sanitizeText(b.reason || '', 200),
            bannedAt: normalizeTimestamp(b.bannedAt, this._now())
          });
        }
      }
    }

    if (Array.isArray(data.profiles)) {
      for (const p of data.profiles) {
        if (p && p.deviceId) {
          const id = String(p.deviceId);
          const normalized = normalizeProfile(id, p, null, this._now());
          this._profiles.set(id, { ...normalized, _seq: ++this._seq });
        }
      }
    }

    if (Array.isArray(data.wishes)) {
      for (const w of data.wishes) {
        if (w && w.id) {
          const normalized = normalizeWish(w, null, this._now());
          this._wishes.set(normalized.id, { ...normalized, _seq: ++this._seq });
        }
      }
    }

    if (Array.isArray(data.candyGrams)) {
      for (const g of data.candyGrams) {
        if (g && g.id) {
          const normalized = normalizeCandyGram(g, this._now());
          this._candyGrams.push({ ...normalized, _seq: ++this._seq });
        }
      }
    }
  }
}

/**
 * Cloudflare Durable Objects SQLite storage adapter (`this.ctx.storage.sql`).
 * All parameterized queries strictly use `?` placeholders and never pass `undefined`.
 */
export class SqliteDoStorage {
  /**
   * @param {{ exec: (query: string, ...bindings: unknown[]) => unknown }} sql
   * @param {{ now?: () => number }} [opts]
   */
  constructor(sql, opts = {}) {
    if (!sql || typeof sql.exec !== 'function') {
      throw new TypeError('SqliteDoStorage requires a SQL executor with exec(query, ...params)');
    }
    this._sql = sql;
    this._now = typeof opts.now === 'function' ? opts.now : () => Date.now();
    this._initSchema();
  }

  /** Small JSON key/value store (the foyer's visitors, sessions, board and AI Shield stats). null deletes. */
  kvGet(key) {
    const rows = execRows(this._sql, 'SELECT v FROM foyer_kv WHERE k = ?', String(key));
    if (!rows.length || typeof rows[0].v !== 'string') return null;
    try {
      return JSON.parse(rows[0].v);
    } catch {
      return null;
    }
  }

  kvSet(key, value) {
    if (value === null || value === undefined) {
      execRows(this._sql, 'DELETE FROM foyer_kv WHERE k = ?', String(key));
      return;
    }
    execRows(
      this._sql,
      'INSERT INTO foyer_kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
      String(key),
      JSON.stringify(value)
    );
  }

  _initSchema() {
    this._sql.exec(`
      CREATE TABLE IF NOT EXISTS foyer_kv (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL
      )
    `);
    this._sql.exec(`
      CREATE TABLE IF NOT EXISTS banned_devices (
        device_id TEXT PRIMARY KEY,
        reason TEXT NOT NULL DEFAULT '',
        banned_at INTEGER NOT NULL
      )
    `);

    this._sql.exec(`
      CREATE TABLE IF NOT EXISTS device_profiles (
        device_id TEXT PRIMARY KEY,
        username TEXT,
        username_approved INTEGER NOT NULL DEFAULT 0,
        avatar_shape TEXT NOT NULL,
        avatar_color TEXT NOT NULL,
        grade TEXT,
        wish_id TEXT,
        wish_edit_count INTEGER NOT NULL DEFAULT 0,
        last_wish_edit_at INTEGER,
        candy_sent_count INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);

    this._sql.exec(`
      CREATE TABLE IF NOT EXISTS wishes (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        avatar_shape TEXT NOT NULL,
        avatar_color TEXT NOT NULL,
        grade TEXT,
        text TEXT NOT NULL,
        city TEXT NOT NULL,
        lat REAL NOT NULL,
        lon REAL NOT NULL,
        score INTEGER NOT NULL,
        tier TEXT NOT NULL,
        is_edit INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);

    this._sql.exec(`
      CREATE INDEX IF NOT EXISTS idx_wishes_tier_time
      ON wishes (tier, updated_at DESC, created_at DESC)
    `);

    this._sql.exec(`
      CREATE TABLE IF NOT EXISTS candy_grams (
        id TEXT PRIMARY KEY,
        from_user_id TEXT NOT NULL,
        from_username TEXT NOT NULL,
        from_grade TEXT,
        to_user_id TEXT NOT NULL,
        to_username TEXT NOT NULL,
        to_grade TEXT,
        anonymous INTEGER NOT NULL DEFAULT 0,
        text TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `);

    this._sql.exec(`
      CREATE INDEX IF NOT EXISTS idx_candy_grams_to
      ON candy_grams (to_user_id, created_at DESC)
    `);
  }

  _rowToProfile(row) {
    if (!row) return null;
    return {
      deviceId: row.device_id,
      username: row.username ?? null,
      usernameApproved: Boolean(row.username_approved),
      avatar: {
        shape: row.avatar_shape,
        color: row.avatar_color
      },
      grade: row.grade ?? null,
      wishId: row.wish_id ?? null,
      wishEditCount: normalizeCount(row.wish_edit_count, 0),
      lastWishEditAt: row.last_wish_edit_at ?? null,
      candySentCount: normalizeCount(row.candy_sent_count, 0),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at)
    };
  }

  _rowToWish(row) {
    if (!row) return null;
    return toPublicWish({
      id: row.id,
      userId: row.user_id,
      username: row.username,
      avatar: {
        shape: row.avatar_shape,
        color: row.avatar_color
      },
      grade: row.grade ?? null,
      text: row.text,
      city: row.city,
      lat: Number(row.lat),
      lon: Number(row.lon),
      score: Number(row.score),
      tier: normalizeTier(row.tier),
      isEdit: Boolean(row.is_edit),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at)
    });
  }

  _rowToCandyGram(row) {
    if (!row) return null;
    return toPublicCandyGram({
      id: row.id,
      fromUserId: row.from_user_id,
      fromUsername: row.from_username,
      fromGrade: row.from_grade ?? null,
      toUserId: row.to_user_id,
      toUsername: row.to_username,
      toGrade: row.to_grade ?? null,
      anonymous: Boolean(row.anonymous),
      text: row.text,
      createdAt: Number(row.created_at)
    });
  }

  isBanned(deviceId) {
    if (!deviceId) return false;
    const rows = execRows(
      this._sql,
      'SELECT device_id, reason, banned_at FROM banned_devices WHERE device_id = ?',
      String(deviceId)
    );
    return rows.length > 0;
  }

  getBan(deviceId) {
    if (!deviceId) return null;
    const rows = execRows(
      this._sql,
      'SELECT device_id, reason, banned_at FROM banned_devices WHERE device_id = ?',
      String(deviceId)
    );
    if (rows.length === 0) return null;
    const row = rows[0];
    return {
      deviceId: row.device_id,
      reason: row.reason || '',
      bannedAt: Number(row.banned_at)
    };
  }

  banDevice(deviceId, reason = '', now = this._now()) {
    const id = String(deviceId || '').trim();
    if (!id) return null;
    const cleanReason = sanitizeText(reason, 200);
    const bannedAt = normalizeTimestamp(now, this._now());
    execRows(
      this._sql,
      `INSERT INTO banned_devices (device_id, reason, banned_at)
       VALUES (?, ?, ?)
       ON CONFLICT(device_id) DO UPDATE SET
         reason = excluded.reason,
         banned_at = excluded.banned_at`,
      id,
      cleanReason,
      bannedAt
    );
    return { deviceId: id, reason: cleanReason, bannedAt };
  }

  getProfile(deviceId) {
    if (!deviceId) return null;
    const rows = execRows(
      this._sql,
      `SELECT device_id, username, username_approved, avatar_shape, avatar_color, grade, wish_id, wish_edit_count, last_wish_edit_at, candy_sent_count, created_at, updated_at
       FROM device_profiles WHERE device_id = ?`,
      String(deviceId)
    );
    return rows.length > 0 ? this._rowToProfile(rows[0]) : null;
  }

  saveProfile(deviceId, profile) {
    const id = String(deviceId || '').trim();
    if (!id) throw new Error('deviceId is required');
    const existing = this.getProfile(id);
    const normalized = normalizeProfile(id, profile, existing, this._now());

    execRows(
      this._sql,
      `INSERT INTO device_profiles (
         device_id, username, username_approved, avatar_shape, avatar_color,
         grade, wish_id, wish_edit_count, last_wish_edit_at, candy_sent_count,
         created_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(device_id) DO UPDATE SET
         username = excluded.username,
         username_approved = excluded.username_approved,
         avatar_shape = excluded.avatar_shape,
         avatar_color = excluded.avatar_color,
         grade = excluded.grade,
         wish_id = excluded.wish_id,
         wish_edit_count = excluded.wish_edit_count,
         last_wish_edit_at = excluded.last_wish_edit_at,
         candy_sent_count = excluded.candy_sent_count,
         updated_at = excluded.updated_at`,
      normalized.deviceId,
      normalized.username,
      normalized.usernameApproved ? 1 : 0,
      normalized.avatar.shape,
      normalized.avatar.color,
      normalized.grade,
      normalized.wishId,
      normalized.wishEditCount,
      normalized.lastWishEditAt,
      normalized.candySentCount,
      normalized.createdAt,
      normalized.updatedAt
    );

    return cloneProfile(normalized);
  }

  upsertWish(wish) {
    if (!wish || !wish.id) throw new Error('wish.id is required');
    const existing = this.getWish(String(wish.id));
    const normalized = normalizeWish(wish, existing, this._now());

    execRows(
      this._sql,
      `INSERT INTO wishes (
         id, user_id, username, avatar_shape, avatar_color,
         grade, text, city, lat, lon, score, tier, is_edit,
         created_at, updated_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         user_id = excluded.user_id,
         username = excluded.username,
         avatar_shape = excluded.avatar_shape,
         avatar_color = excluded.avatar_color,
         grade = excluded.grade,
         text = excluded.text,
         city = excluded.city,
         lat = excluded.lat,
         lon = excluded.lon,
         score = excluded.score,
         tier = excluded.tier,
         is_edit = excluded.is_edit,
         updated_at = excluded.updated_at`,
      normalized.id,
      normalized.userId,
      normalized.username,
      normalized.avatar.shape,
      normalized.avatar.color,
      normalized.grade,
      normalized.text,
      normalized.city,
      normalized.lat,
      normalized.lon,
      normalized.score,
      normalized.tier,
      normalized.isEdit ? 1 : 0,
      normalized.createdAt,
      normalized.updatedAt
    );

    return toPublicWish(normalized);
  }

  getWish(wishId) {
    if (!wishId) return null;
    const rows = execRows(
      this._sql,
      `SELECT id, user_id, username, avatar_shape, avatar_color, grade, text, city, lat, lon, score, tier, is_edit, created_at, updated_at
       FROM wishes WHERE id = ?`,
      String(wishId)
    );
    return rows.length > 0 ? this._rowToWish(rows[0]) : null;
  }

  listWishes() {
    const rows = execRows(
      this._sql,
      `SELECT id, user_id, username, avatar_shape, avatar_color, grade, text, city, lat, lon, score, tier, is_edit, created_at, updated_at
       FROM wishes
       ORDER BY CASE tier WHEN 'gold' THEN 0 WHEN 'silver' THEN 1 ELSE 2 END ASC, updated_at DESC, created_at DESC, rowid DESC`
    );
    return rows.map((row) => this._rowToWish(row));
  }

  saveCandyGram(gram) {
    if (!gram || !gram.id) throw new Error('gram.id is required');
    const normalized = normalizeCandyGram(gram, this._now());

    execRows(
      this._sql,
      `INSERT INTO candy_grams (
         id, from_user_id, from_username, from_grade,
         to_user_id, to_username, to_grade, anonymous, text, created_at
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      normalized.id,
      normalized.fromUserId,
      normalized.fromUsername,
      normalized.fromGrade,
      normalized.toUserId,
      normalized.toUsername,
      normalized.toGrade,
      normalized.anonymous ? 1 : 0,
      normalized.text,
      normalized.createdAt
    );

    return toPublicCandyGram(normalized);
  }

  listCandyGramsFor(deviceId) {
    if (!deviceId) return [];
    const rows = execRows(
      this._sql,
      `SELECT id, from_user_id, from_username, from_grade, to_user_id, to_username, to_grade, anonymous, text, created_at
       FROM candy_grams
       WHERE to_user_id = ?
       ORDER BY created_at DESC, rowid DESC`,
      String(deviceId)
    );
    return rows.map((row) => this._rowToCandyGram(row));
  }

  listCandyUsers() {
    const rows = execRows(
      this._sql,
      `SELECT p.device_id, p.username, p.username_approved, p.avatar_shape, p.avatar_color, p.grade, p.wish_id, p.wish_edit_count, p.last_wish_edit_at, p.candy_sent_count, p.created_at, p.updated_at
       FROM device_profiles p
       LEFT JOIN banned_devices b ON b.device_id = p.device_id
       WHERE b.device_id IS NULL
         AND p.username IS NOT NULL
         AND p.username != ''
         AND p.username_approved = 1
       ORDER BY p.created_at ASC, p.rowid ASC`
    );
    return rows.map((row) => toCandyUser(this._rowToProfile(row)));
  }
}
