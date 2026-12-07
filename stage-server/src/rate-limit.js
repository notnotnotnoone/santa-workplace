/**
 * Per-device sliding-window, cooldown, and lifetime cap rate limiter.
 * Zero Node-only imports; supports an injectable `now()` clock for deterministic tests.
 */

export const LIMIT_RULES = Object.freeze({
  'telemetry-react': Object.freeze({ kind: 'window', max: 10, windowMs: 1000 }),
  'shooting-star': Object.freeze({ kind: 'window', max: 3, windowMs: 1000 }),
  'sled-action': Object.freeze({ kind: 'cooldown', cooldownMs: 1500 }),
  'ornament-place': Object.freeze({ kind: 'cooldown', cooldownMs: 1000 }),
  'tracker-vote': Object.freeze({ kind: 'window', max: 2, windowMs: 1000 }),
  'wish-edit': Object.freeze({ kind: 'wish-edit', maxLifetime: 3, cooldownMs: 15000 }),
  'candy-gram': Object.freeze({ kind: 'candy-gram', maxLifetime: 3 })
});

export class DeviceLimiter {
  /**
   * @param {{ now?: () => number }} [opts]
   */
  constructor(opts = {}) {
    this.now = typeof opts.now === 'function' ? opts.now : () => Date.now();
    /** @type {Map<string, { windows: Map<string, number[]>, cooldowns: Map<string, number> }>} */
    this._ephemeral = new Map();
    /** @type {Map<string, { wishEditCount: number, lastWishEditAt: number | null, candySentCount: number }>} */
    this._lifetime = new Map();
  }

  get activeDeviceCount() {
    return this._ephemeral.size;
  }

  _getEphemeral(deviceId, create = false) {
    let entry = this._ephemeral.get(deviceId);
    if (!entry && create) {
      entry = { windows: new Map(), cooldowns: new Map() };
      this._ephemeral.set(deviceId, entry);
    }
    return entry;
  }

  _getLifetime(deviceId, create = false) {
    let entry = this._lifetime.get(deviceId);
    if (!entry && create) {
      entry = { wishEditCount: 0, lastWishEditAt: null, candySentCount: 0 };
      this._lifetime.set(deviceId, entry);
    }
    return entry;
  }

  _resolveWishEditState(deviceId, state) {
    const internal = this._getLifetime(deviceId, false);
    if (state && typeof state === 'object') {
      const rawCount = state.count ?? state.wishEditCount ?? 0;
      const count = Number.isFinite(Number(rawCount)) ? Math.max(0, Math.trunc(Number(rawCount))) : 0;
      const rawLast = state.lastEditAt !== undefined ? state.lastEditAt : state.lastWishEditAt;
      const lastEditAt = rawLast !== undefined && rawLast !== null && Number.isFinite(Number(rawLast))
        ? Number(rawLast)
        : null;
      return { count, lastEditAt };
    }
    return {
      count: internal ? internal.wishEditCount : 0,
      lastEditAt: internal ? internal.lastWishEditAt : null
    };
  }

  _resolveCandyState(deviceId, state) {
    const internal = this._getLifetime(deviceId, false);
    if (typeof state === 'number' && Number.isFinite(state)) {
      return Math.max(0, Math.trunc(state));
    }
    if (state && typeof state === 'object') {
      const rawCount = state.count ?? state.candySentCount ?? 0;
      return Number.isFinite(Number(rawCount)) ? Math.max(0, Math.trunc(Number(rawCount))) : 0;
    }
    return internal ? internal.candySentCount : 0;
  }

  _evaluate(deviceId, action, state, mutate) {
    if (!deviceId || typeof deviceId !== 'string') {
      return { ok: false, allowed: false, code: 'invalid_device', retryAfterMs: 0 };
    }

    const rule = LIMIT_RULES[action];
    if (!rule) {
      return { ok: false, allowed: false, code: 'unknown_action', retryAfterMs: 0 };
    }

    const t = this.now();

    if (rule.kind === 'window') {
      const bucket = this._getEphemeral(deviceId, mutate);
      const rawTimestamps = bucket ? bucket.windows.get(action) || [] : [];
      const cutoff = t - rule.windowMs;
      const active = rawTimestamps.filter((ts) => ts > cutoff);

      if (bucket && active.length !== rawTimestamps.length) {
        bucket.windows.set(action, active);
      }

      if (active.length >= rule.max) {
        const retryAfterMs = Math.max(1, active[0] + rule.windowMs - t);
        return { ok: false, allowed: false, code: 'rate_limited', retryAfterMs, remaining: 0 };
      }

      if (mutate) {
        active.push(t);
        bucket.windows.set(action, active);
      }

      return {
        ok: true,
        allowed: true,
        code: null,
        retryAfterMs: 0,
        remaining: rule.max - active.length
      };
    }

    if (rule.kind === 'cooldown') {
      const bucket = this._getEphemeral(deviceId, mutate);
      const lastAt = bucket ? bucket.cooldowns.get(action) : undefined;

      if (lastAt !== undefined) {
        const elapsed = t - lastAt;
        if (elapsed < rule.cooldownMs) {
          const retryAfterMs = Math.max(1, rule.cooldownMs - Math.max(0, elapsed));
          return { ok: false, allowed: false, code: 'cooldown', retryAfterMs };
        }
      }

      if (mutate) {
        bucket.cooldowns.set(action, t);
      }

      return { ok: true, allowed: true, code: null, retryAfterMs: 0 };
    }

    if (rule.kind === 'wish-edit') {
      const { count, lastEditAt } = this._resolveWishEditState(deviceId, state);
      if (count >= rule.maxLifetime) {
        return {
          ok: false,
          allowed: false,
          code: 'edit_limit',
          retryAfterMs: 0,
          remaining: 0
        };
      }

      if (lastEditAt !== null) {
        const elapsed = t - lastEditAt;
        if (elapsed < rule.cooldownMs) {
          const retryAfterMs = Math.max(1, rule.cooldownMs - Math.max(0, elapsed));
          return {
            ok: false,
            allowed: false,
            code: 'edit_cooldown',
            retryAfterMs,
            remaining: rule.maxLifetime - count
          };
        }
      }

      let nextCount = count;
      if (mutate) {
        nextCount = count + 1;
        const life = this._getLifetime(deviceId, true);
        life.wishEditCount = nextCount;
        life.lastWishEditAt = t;
      }

      return {
        ok: true,
        allowed: true,
        code: null,
        retryAfterMs: 0,
        remaining: Math.max(0, rule.maxLifetime - nextCount)
      };
    }

    if (rule.kind === 'candy-gram') {
      const count = this._resolveCandyState(deviceId, state);
      if (count >= rule.maxLifetime) {
        return {
          ok: false,
          allowed: false,
          code: 'candy_limit',
          retryAfterMs: 0,
          remaining: 0
        };
      }

      let nextCount = count;
      if (mutate) {
        nextCount = count + 1;
        const life = this._getLifetime(deviceId, true);
        life.candySentCount = nextCount;
      }

      return {
        ok: true,
        allowed: true,
        code: null,
        retryAfterMs: 0,
        remaining: Math.max(0, rule.maxLifetime - nextCount)
      };
    }

    return { ok: false, allowed: false, code: 'unknown_action', retryAfterMs: 0 };
  }

  /**
   * Non-mutating limit check for `action` on `deviceId`.
   */
  check(deviceId, action, state) {
    return this._evaluate(deviceId, action, state, false);
  }

  /**
   * Checks and consumes one quota unit if allowed.
   */
  consume(deviceId, action, state) {
    return this._evaluate(deviceId, action, state, true);
  }

  /**
   * Explicitly records a completed lifetime action (e.g. after AI moderation approves a wish edit).
   */
  record(deviceId, action, at = this.now()) {
    if (!deviceId || typeof deviceId !== 'string') return;
    const life = this._getLifetime(deviceId, true);
    if (action === 'wish-edit') {
      life.wishEditCount += 1;
      life.lastWishEditAt = at;
    } else if (action === 'candy-gram') {
      life.candySentCount += 1;
    } else {
      this._evaluate(deviceId, action, undefined, true);
    }
  }

  /**
   * Frees transient sliding-window and cooldown memory when a socket disconnects,
   * while leaving lifetime cap state intact (authoritative lifetime caps live in storage).
   */
  cleanup(deviceId) {
    if (!deviceId) return;
    this._ephemeral.delete(deviceId);
  }
}
