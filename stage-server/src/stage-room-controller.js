/**
 * Platform-agnostic Cloudflare Durable Object controller implementing WebSocket Hibernation,
 * SQLite persistence, room-state recovery across hibernation, and alarm-backed moderation flush.
 * Zero Node-only imports and zero `cloudflare:workers` imports so it runs in Workers and Node tests.
 */

import { loadConfig } from './config.js';
import {
  authorizePresenter,
  jsonResponse,
  jsResponse,
  optionsResponse,
  resolveWsRole,
  serializeWishesScript
} from './http-utils.js';
import { sanitizeText } from './protocol.js';
import { RoomEngine } from './room-engine.js';
import { SqliteDoStorage } from './storage.js';

function execRows(sql, query, ...params) {
  const cursor = sql.exec(query, ...params);
  if (!cursor) return [];
  if (typeof cursor.toArray === 'function') return cursor.toArray();
  if (Array.isArray(cursor)) return cursor;
  if (typeof cursor[Symbol.iterator] === 'function') return Array.from(cursor);
  if (Array.isArray(cursor.results)) return cursor.results;
  return [];
}

function defaultCreateWebSocketPair() {
  return new WebSocketPair();
}

function defaultCreateUpgradeResponse(client) {
  return new Response(null, { status: 101, webSocket: client });
}

export class StageRoomController {
  /**
   * @param {object} ctx Cloudflare DurableObjectState (or test double)
   * @param {object} [env] Cloudflare Workers environment bindings/secrets
   * @param {object} [deps] Optional dependency overrides for deterministic testing
   */
  constructor(ctx, env = {}, deps = {}) {
    if (!ctx || !ctx.storage || !ctx.storage.sql) {
      throw new TypeError('StageRoomController requires ctx.storage.sql');
    }
    this.ctx = ctx;
    this.env = env && typeof env === 'object' ? env : {};
    this.config = loadConfig(this.env);
    this._now = typeof deps.now === 'function' ? deps.now : () => Date.now();
    this._createWebSocketPair =
      typeof deps.createWebSocketPair === 'function'
        ? deps.createWebSocketPair
        : defaultCreateWebSocketPair;
    this._createUpgradeResponse =
      typeof deps.createUpgradeResponse === 'function'
        ? deps.createUpgradeResponse
        : defaultCreateUpgradeResponse;

    this._seq = 0;
    this._wsWrappers = new WeakMap();
    this._activeTimers = new Set();
    this._modTimerHandle = null;
    this._scheduledAlarmAt = null;

    const baseScheduleTimer =
      typeof deps.scheduleTimer === 'function'
        ? deps.scheduleTimer
        : (ms, fn) => {
            const delay = Number.isFinite(ms) && ms > 0 ? Math.trunc(ms) : 0;
            const handle = setTimeout(() => {
              this._activeTimers.delete(handle);
              fn();
            }, delay);
            this._activeTimers.add(handle);
            return handle;
          };

    const baseClearTimer =
      typeof deps.clearTimer === 'function'
        ? deps.clearTimer
        : (handle) => {
            if (handle !== null && handle !== undefined) {
              this._activeTimers.delete(handle);
              clearTimeout(handle);
            }
          };

    const scheduleTimer = (ms, fn) => {
      const queue = this.room?.moderationQueue;
      const isModFlushTimer = Boolean(queue && queue.pendingCount > 0 && !queue.hasPendingTimer);
      let handle;
      const wrappedFn = () => {
        if (isModFlushTimer && (handle === undefined || handle === this._modTimerHandle)) {
          this._modTimerHandle = null;
          this._scheduledAlarmAt = null;
        }
        fn();
        this._syncModerationAlarm();
      };
      handle = baseScheduleTimer(ms, wrappedFn);
      if (isModFlushTimer && queue && queue.pendingCount > 0) {
        this._modTimerHandle = handle;
        this._scheduleModerationAlarm(ms);
      }
      return handle;
    };

    const clearTimer = (handle) => {
      baseClearTimer(handle);
      if (handle !== null && handle !== undefined && handle === this._modTimerHandle) {
        this._modTimerHandle = null;
        this._clearModerationAlarm();
      }
    };

    this.storage = new SqliteDoStorage(this.ctx.storage.sql, { now: this._now });
    this._initRoomStateTable();

    this.room = new RoomEngine({
      config: this.config,
      storage: this.storage,
      moderator: deps.moderator,
      now: this._now,
      scheduleTimer,
      clearTimer
    });

    this._restoreRoomState();
    this._rehydrateSockets();
  }

  _nextUuid() {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
    this._seq += 1;
    return `${this._now().toString(36)}_${this._seq.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  _initRoomStateTable() {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS stage_room_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        stage_active INTEGER NOT NULL DEFAULT 0,
        active_app_id TEXT NOT NULL DEFAULT 'idle',
        active_phase TEXT NOT NULL DEFAULT 'idle',
        active_payload TEXT
      )
    `);
  }

  _restoreRoomState() {
    const rows = execRows(
      this.ctx.storage.sql,
      'SELECT stage_active, active_app_id, active_phase, active_payload FROM stage_room_state WHERE id = 1'
    );
    if (rows.length === 0) return;

    const row = rows[0];
    this.room.stageActive = Boolean(row.stage_active);
    this.room.activeAppId = String(row.active_app_id || 'idle');
    this.room.activePhase = String(row.active_phase || 'idle');

    if (typeof row.active_payload === 'string' && row.active_payload.length > 0) {
      try {
        const parsed = JSON.parse(row.active_payload);
        this.room.activePayload =
          parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
      } catch {
        this.room.activePayload = null;
      }
    } else {
      this.room.activePayload = null;
    }
  }

  _saveRoomState() {
    const payloadJson =
      this.room.activePayload !== null && this.room.activePayload !== undefined
        ? JSON.stringify(this.room.activePayload)
        : null;

    execRows(
      this.ctx.storage.sql,
      `INSERT INTO stage_room_state (id, stage_active, active_app_id, active_phase, active_payload)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         stage_active = excluded.stage_active,
         active_app_id = excluded.active_app_id,
         active_phase = excluded.active_phase,
         active_payload = excluded.active_payload`,
      this.room.stageActive ? 1 : 0,
      String(this.room.activeAppId || 'idle'),
      String(this.room.activePhase || 'idle'),
      payloadJson
    );
  }

  _scheduleModerationAlarm(delayMs = this.config.moderationFlushMs) {
    const queue = this.room?.moderationQueue;
    if (!queue || queue.pendingCount <= 0) return;

    const delay = Number.isFinite(delayMs) && delayMs > 0 ? Math.trunc(delayMs) : 0;
    const fireAt = this._now() + delay;
    if (this._scheduledAlarmAt !== null && this._scheduledAlarmAt > this._now()) {
      return;
    }

    this._scheduledAlarmAt = fireAt;
    const setAlarm = this.ctx.storage?.setAlarm;
    if (typeof setAlarm === 'function') {
      Promise.resolve(setAlarm.call(this.ctx.storage, fireAt)).catch(() => {});
    }
  }

  _clearModerationAlarm() {
    if (this._scheduledAlarmAt === null) return;
    this._scheduledAlarmAt = null;
    const deleteAlarm = this.ctx.storage?.deleteAlarm;
    if (typeof deleteAlarm === 'function') {
      Promise.resolve(deleteAlarm.call(this.ctx.storage)).catch(() => {});
    }
  }

  _syncModerationAlarm() {
    const queue = this.room?.moderationQueue;
    if (!queue) return;
    if (queue.pendingCount > 0 && queue.hasPendingTimer) {
      if (this._scheduledAlarmAt === null || (this._modTimerHandle === null && this._scheduledAlarmAt <= this._now())) {
        this._scheduleModerationAlarm(this.config.moderationFlushMs);
      }
    } else if (queue.pendingCount === 0 && this._scheduledAlarmAt !== null) {
      this._clearModerationAlarm();
    }
  }

  _wrapWebSocket(ws, att) {
    const existing = this._wsWrappers.get(ws);
    if (existing) return existing;

    const wrapper = {
      id: String(att?.id || `ws_${this._nextUuid()}`),
      role: att?.role === 'presenter' || att?.role === 'foyer' ? att.role : 'phone',
      deviceId: att?.deviceId ? String(att.deviceId) : null,
      send(raw) {
        ws.send(raw);
      },
      close(code, reason) {
        try {
          ws.close(code, reason);
        } catch {
          // Ignore already-closed WebSocket
        }
      }
    };

    this._wsWrappers.set(ws, wrapper);
    return wrapper;
  }

  _rehydrateSockets() {
    if (typeof this.ctx.getWebSockets !== 'function') return;
    const sockets = this.ctx.getWebSockets();
    if (!Array.isArray(sockets)) return;

    for (const ws of sockets) {
      if (!ws || this._wsWrappers.has(ws)) continue;
      if (typeof ws.readyState === 'number' && ws.readyState > 1) continue;

      const att =
        typeof ws.deserializeAttachment === 'function' ? ws.deserializeAttachment() : null;
      if (!att || (att.role !== 'presenter' && att.role !== 'phone' && att.role !== 'foyer')) continue;

      const wrapper = this._wrapWebSocket(ws, att);
      if (att.role === 'presenter') {
        this.room.addPresenter(wrapper, { preserveState: true, silent: true });
      } else if (att.role === 'foyer') {
        this.room.addFoyer(wrapper, att.deviceId, { silent: true });
      } else {
        this.room.addPhone(wrapper, att.deviceId, { preserveState: true, silent: true });
      }
    }
  }

  _ensureSocketRegistered(ws) {
    this._rehydrateSockets();
    let wrapper = this._wsWrappers.get(ws);
    if (wrapper) return wrapper;

    const att =
      typeof ws?.deserializeAttachment === 'function' ? ws.deserializeAttachment() : null;
    if (!att || (att.role !== 'presenter' && att.role !== 'phone' && att.role !== 'foyer')) {
      return null;
    }

    wrapper = this._wrapWebSocket(ws, att);
    if (att.role === 'presenter') {
      this.room.addPresenter(wrapper, { preserveState: true, silent: true });
    } else if (att.role === 'foyer') {
      this.room.addFoyer(wrapper, att.deviceId, { silent: true });
    } else {
      this.room.addPhone(wrapper, att.deviceId, { preserveState: true, silent: true });
    }
    return wrapper;
  }

  async fetch(request) {
    this._rehydrateSockets();

    if (request.method === 'OPTIONS') {
      return optionsResponse();
    }

    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/ws') {
      if (request.method !== 'GET') {
        return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
      }

      const roleCheck = resolveWsRole(url);
      if (!roleCheck.ok) {
        return jsonResponse({ ok: false, error: roleCheck.error }, 400);
      }

      if (roleCheck.role === 'presenter') {
        const auth = authorizePresenter(
          url,
          request.headers?.get?.('authorization') ?? '',
          this.env.STAGE_ADMIN_TOKEN
        );
        if (!auth.ok) {
          return jsonResponse({ ok: false, error: auth.error }, auth.status);
        }
      }

      const upgrade = request.headers?.get?.('upgrade');
      if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
        return jsonResponse({ ok: false, error: 'upgrade_required' }, 426);
      }

      const pair = this._createWebSocketPair();
      const client = pair[0];
      const server = pair[1];

      if (roleCheck.role === 'presenter') {
        const socketId = `pres_${this._nextUuid()}`;
        const att = { id: socketId, role: 'presenter', deviceId: null };
        this.ctx.acceptWebSocket(server, ['presenter', socketId]);
        if (typeof server.serializeAttachment === 'function') {
          server.serializeAttachment(att);
        }
        const wrapper = this._wrapWebSocket(server, att);
        this.room.addPresenter(wrapper);
        this._saveRoomState();
      } else if (roleCheck.role === 'foyer') {
        const deviceId = sanitizeText(url.searchParams.get('deviceId') || '', 64) || `foyer_${this._nextUuid()}`;
        const socketId = `foyer_${this._nextUuid()}`;
        const att = { id: socketId, role: 'foyer', deviceId };
        this.ctx.acceptWebSocket(server, ['foyer', deviceId]);
        if (typeof server.serializeAttachment === 'function') {
          server.serializeAttachment(att);
        }
        const wrapper = this._wrapWebSocket(server, att);
        this.room.addFoyer(wrapper, deviceId);
      } else {
        const rawDeviceId = url.searchParams.get('deviceId') || '';
        const deviceId = sanitizeText(rawDeviceId, 64) || `dev_${this._nextUuid()}`;
        const socketId = `phone_${this._nextUuid()}`;
        const att = { id: socketId, role: 'phone', deviceId };
        this.ctx.acceptWebSocket(server, ['phone', deviceId]);
        if (typeof server.serializeAttachment === 'function') {
          server.serializeAttachment(att);
        }
        const wrapper = this._wrapWebSocket(server, att);
        this.room.addPhone(wrapper, deviceId);
      }

      return this._createUpgradeResponse(client);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
    }

    if (pathname === '/api/health') {
      return jsonResponse(this.room.getHealth(), 200);
    }

    if (pathname === '/api/wishes') {
      return jsonResponse(this.room.getWishesSnapshot(), 200);
    }

    if (pathname === '/api/wishes.js') {
      return jsResponse(serializeWishesScript(this.room.getWishesSnapshot()), 200);
    }

    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  }

  async webSocketMessage(ws, message) {
    const wrapper = this._ensureSocketRegistered(ws);
    if (!wrapper) return;

    const handlePromise = this.room.handleMessage(wrapper, message);
    this._syncModerationAlarm();
    await handlePromise;
    this._syncModerationAlarm();

    if (wrapper.role === 'presenter') {
      this._saveRoomState();
    }
  }

  _handleSocketDisconnect(ws) {
    this._rehydrateSockets();
    const wrapper = this._wsWrappers.get(ws);
    if (wrapper) {
      this.room.removeSocket(wrapper);
      this._wsWrappers.delete(ws);
      return;
    }

    const att =
      typeof ws?.deserializeAttachment === 'function' ? ws.deserializeAttachment() : null;
    if (!att || (att.role !== 'presenter' && att.role !== 'phone' && att.role !== 'foyer')) {
      return;
    }

    const removed = att.id
      ? this.room.removeSocket({
          id: String(att.id),
          role: att.role,
          deviceId: att.deviceId ? String(att.deviceId) : null
        })
      : false;

    if (!removed && att.role === 'phone' && this.room.stageActive && this.room._presenters.size > 0) {
      this.room._scheduleStatusUpdate();
    }
  }

  async webSocketClose(ws) {
    this._handleSocketDisconnect(ws);
  }

  async webSocketError(ws) {
    this._handleSocketDisconnect(ws);
    try {
      ws.close(1011, 'socket_error');
    } catch {
      // Ignore already-closed WebSocket
    }
  }

  async alarm() {
    this._modTimerHandle = null;
    this._scheduledAlarmAt = null;
    this._rehydrateSockets();
    await this.room.flushModeration();
    this._syncModerationAlarm();
  }

  dispose() {
    this._modTimerHandle = null;
    this._scheduledAlarmAt = null;
    for (const handle of this._activeTimers) {
      clearTimeout(handle);
    }
    this._activeTimers.clear();
    this.room.dispose();
  }
}
