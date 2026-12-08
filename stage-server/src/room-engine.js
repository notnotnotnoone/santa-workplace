/**
 * Platform-agnostic realtime room engine for Santa's Workplace Stage Live.
 * Zero Node-only imports so it runs identically in Cloudflare Durable Objects and Node.js.
 */

import { loadConfig } from './config.js';
import { createModerator } from './moderation.js';
import { ModerationQueue } from './moderation-queue.js';
import {
  lookupCity,
  normalizeSection4Payload,
  normalizeTelemetryGuess,
  parseClientMessage,
  sanitizeAvatar,
  sanitizeGrade,
  sanitizeText,
  sanitizeUsername
} from './protocol.js';
import { DeviceLimiter, LIMIT_RULES } from './rate-limit.js';
import { FoyerDesk } from './foyer.js';
import { InMemoryStorage } from './storage.js';

export const STATUS_DEBOUNCE_MS = 400;

const MAX_WISH_TEXT_LEN = 300;
const MAX_CANDY_TEXT_LEN = 300;
const MAX_WISH_EDITS = LIMIT_RULES['wish-edit'].maxLifetime;
const MAX_CANDY_GRAMS = LIMIT_RULES['candy-gram'].maxLifetime;

const FAST_SECTION4_HANDLERS = Object.freeze({
  telemetry_react: Object.freeze({ kind: 'telemetry-react', event: 'stage:telemetry-react' }),
  shooting_star: Object.freeze({ kind: 'shooting-star', event: 'stage:shooting-star' }),
  sled_action: Object.freeze({ kind: 'sled-action', event: 'stage:sled-action' }),
  ornament_place: Object.freeze({ kind: 'ornament-place', event: 'stage:ornament-place' }),
  tracker_vote: Object.freeze({ kind: 'tracker-vote', event: 'stage:tracker-vote' })
});

export function isSafeRedirectUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  return /^https?:\/\//i.test(trimmed) || /^\/(?![/\\])/.test(trimmed);
}

/**
 * Core room state machine, moderation coordinator, rate-limit enforcer, and event broadcaster.
 */
export class RoomEngine {
  /**
   * @param {{
   *   config?: ReturnType<typeof loadConfig>,
   *   storage?: InMemoryStorage,
   *   moderator?: (submission: object) => Promise<object>,
   *   now?: () => number,
   *   scheduleTimer?: (ms: number, fn: () => void) => unknown,
   *   clearTimer?: (handle: unknown) => void
   * }} [opts]
   */
  constructor(opts = {}) {
    const src = opts && typeof opts === 'object' ? opts : {};
    this.config = src.config ?? loadConfig();
    this.now = typeof src.now === 'function' ? src.now : () => Date.now();
    this.scheduleTimer = typeof src.scheduleTimer === 'function'
      ? src.scheduleTimer
      : (ms, fn) => setTimeout(fn, ms);
    this.clearTimer = typeof src.clearTimer === 'function'
      ? src.clearTimer
      : (handle) => clearTimeout(handle);

    this.storage = src.storage ?? new InMemoryStorage({ now: this.now });
    this.moderator = typeof src.moderator === 'function'
      ? src.moderator
      : createModerator(this.config, {
          now: this.now,
          scheduleTimer: this.scheduleTimer,
          clearTimer: this.clearTimer
        });

    this.limiter = new DeviceLimiter({ now: this.now });
    this.moderationQueue = new ModerationQueue({
      maxBatchSize: this.config.moderationBatchSize,
      flushMs: this.config.moderationFlushMs,
      moderateOne: this.moderator,
      scheduleTimer: this.scheduleTimer,
      clearTimer: this.clearTimer,
      defaultMinHoldMs: this.config.minModerationHoldMs,
      defaultModelDisplayName: this.config.modelDisplayName
    });

    // Every moderation result (phones and foyer) feeds the foyer's live AI Shield stats.
    this.foyer = new FoyerDesk(this);
    const enqueue = this.moderationQueue.enqueue.bind(this.moderationQueue);
    this.moderationQueue.enqueue = (submission) => Promise.resolve(enqueue(submission)).then((result) => {
      try { this.foyer.record(result); } catch { /* stats never break moderation */ }
      return result;
    });

    this.stageActive = false;
    this.activeAppId = 'idle';
    this.activePhase = 'idle';
    this.activePayload = null;

    this._presenters = new Map();
    this._phones = new Map();
    this._phonesByDevice = new Map();
    this._socketIds = new WeakMap();
    this._seq = 0;
    this._stageEpoch = 0;
    this._statusTimer = null;
    this._disposed = false;
  }

  _nextId(prefix) {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return `${prefix}_${globalThis.crypto.randomUUID()}`;
    }
    this._seq += 1;
    return `${prefix}_${this.now().toString(36)}_${this._seq.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  _socketKey(socket) {
    if (socket && socket.id !== undefined && socket.id !== null && socket.id !== '') {
      return String(socket.id);
    }
    let assigned = this._socketIds.get(socket);
    if (!assigned) {
      this._seq += 1;
      assigned = `sock_${this._seq}`;
      this._socketIds.set(socket, assigned);
    }
    return assigned;
  }

  _sendJson(socket, obj) {
    if (!socket || typeof socket.send !== 'function') return;
    try {
      socket.send(JSON.stringify(obj));
    } catch {
      // Broken socket will be cleaned up by close/error handlers
    }
  }

  _broadcastPresenters(obj) {
    if (this._presenters.size === 0) return;
    const raw = JSON.stringify(obj);
    for (const sock of this._presenters.values()) {
      try {
        sock.send(raw);
      } catch {
        // Ignore broken socket
      }
    }
  }

  _broadcastPhones(obj) {
    if (this._phones.size === 0) return;
    const raw = JSON.stringify(obj);
    for (const sock of this._phones.values()) {
      try {
        sock.send(raw);
      } catch {
        // Ignore broken socket
      }
    }
  }

  _broadcastStageEvent(eventName, payload) {
    this._broadcastPresenters({ type: eventName, payload });
    if (eventName === 'stage:wish') this.foyer.broadcastWish(payload);
  }

  /** A foyer laptop (or a home visitor's desk): public, never device-banned. See foyer.js. */
  addFoyer(socket, deviceId, opts = {}) {
    if (!socket) return;
    this.foyer.add(socket, deviceId, opts);
  }

  _sendToDevice(deviceId, obj) {
    const sockets = this._phonesByDevice.get(deviceId);
    if (!sockets || sockets.size === 0) return;
    const raw = JSON.stringify(obj);
    for (const sock of sockets.values()) {
      try {
        sock.send(raw);
      } catch {
        // Ignore broken socket
      }
    }
  }

  _sendToSocketOrDevice(socket, deviceId, obj) {
    const key = this._socketKey(socket);
    if (this._phones.has(key)) {
      this._sendJson(socket, obj);
      return;
    }
    this._sendToDevice(deviceId, obj);
  }

  getConnectedPhoneCount() {
    return this._phonesByDevice.size;
  }

  _clearStatusTimer() {
    if (this._statusTimer !== null && this._statusTimer !== undefined) {
      const handle = this._statusTimer;
      this._statusTimer = null;
      this.clearTimer(handle);
    }
  }

  _scheduleStatusUpdate() {
    if (this._disposed) return;
    if (this._statusTimer !== null && this._statusTimer !== undefined) return;
    this._statusTimer = this.scheduleTimer(STATUS_DEBOUNCE_MS, () => {
      this._statusTimer = null;
      if (this._disposed) return;
      this._broadcastStageEvent('stage:status', {
        active: this.stageActive,
        connectedCount: this.getConnectedPhoneCount()
      });
    });
  }

  _ensureProfile(deviceId) {
    let profile = this.storage.getProfile(deviceId);
    if (!profile) {
      const nowTs = this.now();
      profile = this.storage.saveProfile(deviceId, {
        deviceId,
        username: null,
        usernameApproved: false,
        avatar: sanitizeAvatar(null, deviceId),
        grade: null,
        wishId: null,
        wishEditCount: 0,
        lastWishEditAt: null,
        candySentCount: 0,
        createdAt: nowTs,
        updatedAt: nowTs
      });
    }
    return profile;
  }

  _toCandyUser(profile) {
    return {
      userId: profile.deviceId,
      username: profile.username,
      avatar: { ...profile.avatar },
      ...(profile.grade ? { grade: profile.grade } : {})
    };
  }

  _announceCandyUser(profile) {
    if (!profile || !profile.username || !profile.usernameApproved) return;
    if (this.storage.isBanned(profile.deviceId)) return;
    const candyUser = this._toCandyUser(profile);
    this._broadcastStageEvent('stage:candy-user', candyUser);
    this._broadcastPhones({ type: 'user_joined', user: candyUser });
  }

  _bannedReceipt() {
    return {
      model: this.config.aiModelPrimary,
      modelDisplayName: this.config.modelDisplayName,
      latencyMs: 0,
      minHoldMs: this.config.minModerationHoldMs,
      pAllow: 0,
      pBan: 1,
      pAskToChange: 0,
      confidence: 1,
      qualityLevel: null,
      qualityProbs: null,
      promptTokens: 0,
      cost: 0,
      fallbackUsed: false,
      refusal: false,
      error: false,
      batchSize: 1
    };
  }

  _buildStageSyncPayload() {
    return {
      type: 'stage_sync',
      appId: this.activeAppId,
      phase: this.activePhase,
      payload: this.activePayload,
      modelDisplayName: this.config.modelDisplayName,
      minHoldMs: this.config.minModerationHoldMs
    };
  }

  /**
   * Registers a presenter socket, activates Stage Mode, and replays status, wishes, and candy users.
   */
  addPresenter(socket, opts = {}) {
    if (!socket) return;
    const key = this._socketKey(socket);
    socket.role = 'presenter';
    this._presenters.set(key, socket);
    if (!opts.preserveState) {
      this.stageActive = true;
    }

    if (opts.silent) return;

    this._sendJson(socket, {
      type: 'stage:status',
      payload: {
        active: this.stageActive,
        connectedCount: this.getConnectedPhoneCount()
      }
    });

    this._sendJson(socket, {
      type: 'wishes_snapshot',
      wishes: this.storage.listWishes()
    });

    const users = this.storage.listCandyUsers();
    this._sendJson(socket, {
      type: 'candy_users_snapshot',
      users
    });
    for (const user of users) {
      this._sendJson(socket, {
        type: 'stage:candy-user',
        payload: user
      });
    }
  }

  removePresenter(socket) {
    if (!socket) return false;
    const key = this._socketKey(socket);
    return this._presenters.delete(key);
  }

  /**
   * Registers a phone socket, ensures its persisted profile, sends `welcome`,
   * and schedules a debounced `stage:status` update to presenters.
   */
  addPhone(socket, deviceId, opts = {}) {
    if (!socket) return null;
    const resolvedId = sanitizeText(deviceId || socket.deviceId, 64) || this._nextId('dev');
    const key = this._socketKey(socket);
    socket.role = 'phone';
    socket.deviceId = resolvedId;

    this._phones.set(key, socket);
    let deviceSockets = this._phonesByDevice.get(resolvedId);
    if (!deviceSockets) {
      deviceSockets = new Map();
      this._phonesByDevice.set(resolvedId, deviceSockets);
    }
    deviceSockets.set(key, socket);

    const profile = this._ensureProfile(resolvedId);
    const banned = this.storage.isBanned(resolvedId);

    if (!opts.silent) {
      this._sendJson(socket, {
        type: 'welcome',
        deviceId: resolvedId,
        profile,
        banned,
        activeAppId: this.activeAppId,
        phase: this.activePhase,
        payload: this.activePayload,
        modelDisplayName: this.config.modelDisplayName,
        minHoldMs: this.config.minModerationHoldMs,
        candyInbox: this.storage.listCandyGramsFor(resolvedId),
        users: this.storage.listCandyUsers()
      });
      this._scheduleStatusUpdate();
    }

    return profile;
  }

  removePhone(socket) {
    if (!socket) return false;
    const key = this._socketKey(socket);
    const existing = this._phones.get(key);
    if (!existing) return false;

    this._phones.delete(key);
    const deviceId = existing.deviceId;
    const deviceSockets = this._phonesByDevice.get(deviceId);
    if (deviceSockets) {
      deviceSockets.delete(key);
      if (deviceSockets.size === 0) {
        this._phonesByDevice.delete(deviceId);
        this.limiter.cleanup(deviceId);
      }
    }

    this._scheduleStatusUpdate();
    return true;
  }

  removeSocket(socket) {
    if (!socket) return false;
    if (socket.role === 'foyer' || this.foyer.has(socket)) {
      return this.foyer.remove(socket);
    }
    if (socket.role === 'presenter' || this._presenters.has(this._socketKey(socket))) {
      return this.removePresenter(socket);
    }
    return this.removePhone(socket);
  }

  async handleMessage(socket, raw) {
    if (!socket || this._disposed) return;

    const parsed = parseClientMessage(raw);
    if (!parsed.ok) {
      this._sendJson(socket, { type: 'action_error', code: parsed.error });
      return;
    }

    const msg = parsed.msg;
    if (msg.type === 'ping') {
      this._sendJson(socket, { type: 'pong', ts: this.now() });
      return;
    }

    const key = this._socketKey(socket);
    if (socket.role === 'foyer' || this.foyer.has(socket)) {
      await this.foyer.handle(socket, msg);
      return;
    }
    if (socket.role === 'presenter' || this._presenters.has(key)) {
      this._handlePresenterMessage(socket, msg);
      return;
    }

    if (!this._phones.has(key)) {
      return;
    }

    await this._handlePhoneMessage(socket, msg);
  }

  _handlePresenterMessage(_socket, msg) {
    switch (msg.type) {
      case 'app_change': {
        this.activeAppId = sanitizeText(msg.appId, 64) || 'idle';
        this.activePhase = 'idle';
        this.activePayload = null;
        this._broadcastPhones(this._buildStageSyncPayload());

        if (this.activeAppId === 'candy-grams') {
          const users = this.storage.listCandyUsers();
          for (const user of users) {
            this._broadcastStageEvent('stage:candy-user', user);
          }
        }
        return;
      }

      case 'mode_hint': {
        const nextAppId = sanitizeText(msg.appId, 64);
        if (nextAppId) this.activeAppId = nextAppId;
        this.activePhase = sanitizeText(msg.phase, 64) || 'idle';
        this.activePayload =
          msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload)
            ? msg.payload
            : null;
        this._broadcastPhones(this._buildStageSyncPayload());
        return;
      }

      case 'reveal': {
        const appId = sanitizeText(msg.appId, 64) || this.activeAppId;
        const payload = { type: 'stage_reveal', appId };
        this._broadcastPhones(payload);
        this._broadcastPresenters(payload);
        return;
      }

      case 'kill_switch': {
        this._stageEpoch += 1;
        this.stageActive = false;
        this.activeAppId = 'idle';
        this.activePhase = 'idle';
        this.activePayload = null;
        this._clearStatusTimer();

        const phoneSockets = [...this._phones.values()];
        const deviceIds = [...this._phonesByDevice.keys()];
        this._phones.clear();
        this._phonesByDevice.clear();

        for (const sock of phoneSockets) {
          try {
            sock.close(4000, 'stage_ended');
          } catch {
            // Ignore already-closed sockets
          }
        }
        for (const deviceId of deviceIds) {
          this.limiter.cleanup(deviceId);
        }

        this._broadcastStageEvent('stage:status', {
          active: false,
          connectedCount: 0
        });
        return;
      }

      case 'shows_over': {
        const requested = typeof msg.redirectUrl === 'string' ? msg.redirectUrl.trim() : '';
        const fallback = isSafeRedirectUrl(this.config.defaultRedirectUrl)
          ? this.config.defaultRedirectUrl.trim()
          : '';
        const candidate = requested || fallback;
        const redirectUrl = isSafeRedirectUrl(candidate) ? candidate : fallback;
        this._broadcastPhones({ type: 'shows_over', redirectUrl });
        return;
      }

      default:
        return;
    }
  }

  async _handlePhoneMessage(socket, msg) {
    const deviceId = socket.deviceId;
    const fastSpec = FAST_SECTION4_HANDLERS[msg.type];
    if (fastSpec) {
      this._handleFastSection4Action(socket, deviceId, msg, fastSpec);
      return;
    }

    switch (msg.type) {
      case 'profile_update':
        this._handleProfileUpdate(socket, deviceId, msg);
        return;

      case 'telemetry_guess':
        await this._handleTelemetryGuess(socket, deviceId, msg);
        return;

      case 'wish_submit':
      case 'wish_edit':
        await this._handleWishSubmission(socket, deviceId, msg);
        return;

      case 'candy_gram_send':
        await this._handleCandyGramSend(socket, deviceId, msg);
        return;

      default:
        this._sendJson(socket, { type: 'action_error', code: 'unknown_message_type' });
    }
  }

  _handleFastSection4Action(socket, deviceId, msg, spec) {
    if (this.storage.isBanned(deviceId)) {
      this._sendJson(socket, { type: 'action_error', code: 'banned', action: spec.kind });
      return;
    }

    const norm = normalizeSection4Payload(spec.kind, msg);
    if (!norm.ok) {
      this._sendJson(socket, { type: 'action_error', code: norm.error, action: spec.kind });
      return;
    }

    const limit = this.limiter.consume(deviceId, spec.kind);
    if (!limit.allowed) {
      this._sendJson(socket, {
        type: 'action_error',
        code: limit.code,
        action: spec.kind,
        retryAfterMs: limit.retryAfterMs
      });
      return;
    }

    this._broadcastStageEvent(spec.event, {
      ...norm.data,
      userId: deviceId
    });
  }

  _handleProfileUpdate(socket, deviceId, msg) {
    const profile = this._ensureProfile(deviceId);
    const banned = this.storage.isBanned(deviceId);

    if (msg.avatar !== undefined) {
      profile.avatar = sanitizeAvatar(msg.avatar, deviceId);
    }
    if (Object.prototype.hasOwnProperty.call(msg, 'grade')) {
      profile.grade = sanitizeGrade(msg.grade) ?? null;
    }
    if (msg.username !== undefined) {
      const nextUsername = sanitizeUsername(msg.username);
      if (nextUsername !== (profile.username || '')) {
        profile.username = nextUsername || null;
        profile.usernameApproved = false;
      }
    }

    profile.updatedAt = this.now();
    const saved = this.storage.saveProfile(deviceId, profile);
    this._sendJson(socket, { type: 'profile_updated', profile: saved });

    if (!banned && saved.username && saved.usernameApproved) {
      this._announceCandyUser(saved);
    }
  }

  _resolveSubmissionUsername(msg, profile) {
    const suppliedName = msg.username !== undefined && msg.username !== null
      ? sanitizeUsername(msg.username)
      : '';
    if (suppliedName) return suppliedName;
    return profile.username || '';
  }

  _publicUsername(profile) {
    return profile && profile.usernameApproved && profile.username
      ? profile.username
      : 'Elf';
  }

  _handleNonAllowModerationResult(socket, deviceId, requestId, kind, result, banReason) {
    if (this.storage.isBanned(deviceId) || result.verdict === 'ban') {
      if (!this.storage.isBanned(deviceId)) {
        this.storage.banDevice(deviceId, banReason, this.now());
      }
      this._sendToSocketOrDevice(socket, deviceId, {
        type: 'moderation_result',
        requestId,
        kind,
        verdict: 'ban',
        banned: true,
        receipt: result.receipt
      });
      return true;
    }

    if (result.verdict !== 'allow') {
      this._sendToSocketOrDevice(socket, deviceId, {
        type: 'moderation_result',
        requestId,
        kind,
        verdict: 'ask_to_change',
        banned: false,
        receipt: result.receipt
      });
      return true;
    }

    return false;
  }

  async _handleTelemetryGuess(socket, deviceId, msg) {
    const requestId = sanitizeText(msg.requestId, 64) || null;
    const norm = normalizeTelemetryGuess(msg);
    if (!norm.ok) {
      this._sendJson(socket, {
        type: 'action_error',
        ...(requestId ? { requestId } : {}),
        code: norm.error
      });
      return;
    }

    const profile = this._ensureProfile(deviceId);
    const banned = this.storage.isBanned(deviceId);
    const suppliedName = msg.username !== undefined && msg.username !== null
      ? sanitizeUsername(msg.username)
      : '';

    const needsUsernameModeration = suppliedName
      ? (suppliedName !== profile.username || !profile.usernameApproved)
      : Boolean(profile.username && !profile.usernameApproved);

    const nameToModerate = suppliedName || profile.username || '';

    if (banned) {
      if (needsUsernameModeration) {
        this._sendJson(socket, {
          type: 'moderation_result',
          ...(requestId ? { requestId } : {}),
          kind: 'username',
          verdict: 'ban',
          banned: true,
          receipt: this._bannedReceipt()
        });
      } else {
        this._sendJson(socket, {
          type: 'action_error',
          ...(requestId ? { requestId } : {}),
          code: 'banned'
        });
      }
      return;
    }

    if (!needsUsernameModeration) {
      this._broadcastStageEvent('stage:telemetry-guess', {
        userId: deviceId,
        username: this._publicUsername(profile),
        avatar: profile.avatar,
        ...(profile.grade ? { grade: profile.grade } : {}),
        guess: norm.data.guess
      });
      return;
    }

    const activeRequestId = requestId || this._nextId('req');
    const epoch = this._stageEpoch;
    this._sendToSocketOrDevice(socket, deviceId, {
      type: 'moderation_pending',
      requestId: activeRequestId,
      kind: 'username',
      modelDisplayName: this.config.modelDisplayName,
      minHoldMs: this.config.minModerationHoldMs
    });

    const result = await this.moderationQueue.enqueue({
      kind: 'username',
      username: nameToModerate,
      text: ''
    });
    if (this._disposed || epoch !== this._stageEpoch) return;

    if (this._handleNonAllowModerationResult(
      socket,
      deviceId,
      activeRequestId,
      'username',
      result,
      'moderation_ban_username'
    )) {
      return;
    }

    const latestProfile = this._ensureProfile(deviceId);
    const nameChangedOrNew = nameToModerate !== latestProfile.username || !latestProfile.usernameApproved;
    latestProfile.username = nameToModerate;
    latestProfile.usernameApproved = true;
    latestProfile.updatedAt = this.now();
    const saved = this.storage.saveProfile(deviceId, latestProfile);

    if (nameChangedOrNew) {
      this._announceCandyUser(saved);
    }

    this._broadcastStageEvent('stage:telemetry-guess', {
      userId: deviceId,
      username: this._publicUsername(saved),
      avatar: saved.avatar,
      ...(saved.grade ? { grade: saved.grade } : {}),
      guess: norm.data.guess
    });

    this._sendToSocketOrDevice(socket, deviceId, {
      type: 'moderation_result',
      requestId: activeRequestId,
      kind: 'username',
      verdict: 'allow',
      banned: false,
      profile: saved,
      receipt: result.receipt
    });
  }

  async _handleWishSubmission(socket, deviceId, msg) {
    const requestId = sanitizeText(msg.requestId, 64) || this._nextId('req');
    const isEditMsg = msg.type === 'wish_edit';
    const profile = this._ensureProfile(deviceId);
    const effectiveEdit = isEditMsg || Boolean(profile.wishId);
    const modKind = effectiveEdit ? 'wish_edit' : 'wish';

    if (this.storage.isBanned(deviceId)) {
      this._sendToSocketOrDevice(socket, deviceId, {
        type: 'moderation_result',
        requestId,
        kind: modKind,
        verdict: 'ban',
        banned: true,
        receipt: this._bannedReceipt()
      });
      return;
    }

    if (effectiveEdit) {
      const editLimit = this.limiter.check(deviceId, 'wish-edit', {
        count: profile.wishEditCount,
        lastEditAt: profile.lastWishEditAt
      });
      if (!editLimit.allowed) {
        this._sendJson(socket, {
          type: 'action_error',
          requestId,
          code: editLimit.code,
          retryAfterMs: editLimit.retryAfterMs
        });
        return;
      }
    }

    const text = sanitizeText(msg.text, MAX_WISH_TEXT_LEN);
    const candidateUsername = this._resolveSubmissionUsername(msg, profile);
    const epoch = this._stageEpoch;

    this._sendToSocketOrDevice(socket, deviceId, {
      type: 'moderation_pending',
      requestId,
      kind: modKind,
      modelDisplayName: this.config.modelDisplayName,
      minHoldMs: this.config.minModerationHoldMs
    });

    const result = await this.moderationQueue.enqueue({
      kind: modKind,
      username: candidateUsername,
      text
    });
    if (this._disposed || epoch !== this._stageEpoch) return;

    if (this._handleNonAllowModerationResult(
      socket,
      deviceId,
      requestId,
      modKind,
      result,
      'moderation_ban_wish'
    )) {
      return;
    }

    const latestProfile = this._ensureProfile(deviceId);
    const hadWish = Boolean(latestProfile.wishId);
    const actionIsEdit = isEditMsg || hadWish;

    if (actionIsEdit) {
      const recheck = this.limiter.check(deviceId, 'wish-edit', {
        count: latestProfile.wishEditCount,
        lastEditAt: latestProfile.lastWishEditAt
      });
      if (!recheck.allowed) {
        this._sendToSocketOrDevice(socket, deviceId, {
          type: 'action_error',
          requestId,
          code: recheck.code,
          retryAfterMs: recheck.retryAfterMs
        });
        return;
      }
    }

    const nowTs = this.now();
    const wishId = latestProfile.wishId || this._nextId('wish');
    const existingWish = this.storage.getWish(wishId);
    const loc = lookupCity(msg.city, msg.lat, msg.lon, { jitterSeed: wishId });

    let announcedNewUser = false;
    if (candidateUsername) {
      announcedNewUser = candidateUsername !== latestProfile.username || !latestProfile.usernameApproved;
      latestProfile.username = candidateUsername;
      latestProfile.usernameApproved = true;
    }
    latestProfile.wishId = wishId;
    if (actionIsEdit) {
      latestProfile.wishEditCount = (latestProfile.wishEditCount || 0) + 1;
      latestProfile.lastWishEditAt = nowTs;
      this.limiter.record(deviceId, 'wish-edit', nowTs);
    }
    latestProfile.updatedAt = nowTs;
    const savedProfile = this.storage.saveProfile(deviceId, latestProfile);

    if (announcedNewUser) {
      this._announceCandyUser(savedProfile);
    }

    const savedWish = this.storage.upsertWish({
      id: wishId,
      userId: deviceId,
      username: this._publicUsername(savedProfile),
      avatar: savedProfile.avatar,
      ...(savedProfile.grade ? { grade: savedProfile.grade } : {}),
      text,
      city: loc.city,
      lat: loc.lat,
      lon: loc.lon,
      score: Number.isFinite(result.score) ? result.score : 0,
      tier: result.tier || 'bronze',
      isEdit: actionIsEdit,
      createdAt: existingWish ? existingWish.createdAt : nowTs,
      updatedAt: nowTs
    });

    const stageWishPayload = {
      id: savedWish.id,
      userId: savedWish.userId,
      username: savedWish.username,
      avatar: savedWish.avatar,
      ...(savedWish.grade ? { grade: savedWish.grade } : {}),
      text: savedWish.text,
      city: savedWish.city,
      lat: savedWish.lat,
      lon: savedWish.lon,
      score: savedWish.score,
      tier: savedWish.tier,
      isEdit: savedWish.isEdit
    };

    this._broadcastStageEvent('stage:wish', stageWishPayload);

    this._sendToSocketOrDevice(socket, deviceId, {
      type: 'moderation_result',
      requestId,
      kind: modKind,
      verdict: 'allow',
      banned: false,
      wish: stageWishPayload,
      profile: savedProfile,
      remainingEdits: Math.max(0, MAX_WISH_EDITS - savedProfile.wishEditCount),
      receipt: result.receipt
    });
  }

  async _handleCandyGramSend(socket, deviceId, msg) {
    const requestId = sanitizeText(msg.requestId, 64) || this._nextId('req');
    const profile = this._ensureProfile(deviceId);

    if (this.storage.isBanned(deviceId)) {
      this._sendToSocketOrDevice(socket, deviceId, {
        type: 'moderation_result',
        requestId,
        kind: 'candy_gram',
        verdict: 'ban',
        banned: true,
        receipt: this._bannedReceipt()
      });
      return;
    }

    const candyLimit = this.limiter.check(deviceId, 'candy-gram', {
      count: profile.candySentCount
    });
    if (!candyLimit.allowed) {
      this._sendJson(socket, {
        type: 'action_error',
        requestId,
        code: 'candy_limit',
        retryAfterMs: 0
      });
      return;
    }

    const toUserId = sanitizeText(msg.toUserId, 64);
    const recipient = toUserId ? this.storage.getProfile(toUserId) : null;
    if (
      !toUserId ||
      toUserId === deviceId ||
      !recipient ||
      !recipient.username ||
      !recipient.usernameApproved ||
      this.storage.isBanned(toUserId)
    ) {
      this._sendJson(socket, {
        type: 'action_error',
        requestId,
        code: 'invalid_recipient'
      });
      return;
    }

    const text = sanitizeText(msg.text, MAX_CANDY_TEXT_LEN);
    const anonymous = Boolean(msg.anonymous);
    const candidateUsername = this._resolveSubmissionUsername(msg, profile);
    const epoch = this._stageEpoch;

    this._sendToSocketOrDevice(socket, deviceId, {
      type: 'moderation_pending',
      requestId,
      kind: 'candy_gram',
      modelDisplayName: this.config.modelDisplayName,
      minHoldMs: this.config.minModerationHoldMs
    });

    const result = await this.moderationQueue.enqueue({
      kind: 'candy_gram',
      username: candidateUsername,
      text
    });
    if (this._disposed || epoch !== this._stageEpoch) return;

    if (this._handleNonAllowModerationResult(
      socket,
      deviceId,
      requestId,
      'candy_gram',
      result,
      'moderation_ban_candy_gram'
    )) {
      return;
    }

    const latestProfile = this._ensureProfile(deviceId);
    const recheck = this.limiter.check(deviceId, 'candy-gram', {
      count: latestProfile.candySentCount
    });
    if (!recheck.allowed) {
      this._sendToSocketOrDevice(socket, deviceId, {
        type: 'action_error',
        requestId,
        code: 'candy_limit',
        retryAfterMs: 0
      });
      return;
    }

    const latestRecipient = this.storage.getProfile(toUserId);
    if (
      this.storage.isBanned(toUserId) ||
      !latestRecipient ||
      !latestRecipient.username ||
      !latestRecipient.usernameApproved
    ) {
      this._sendToSocketOrDevice(socket, deviceId, {
        type: 'action_error',
        requestId,
        code: 'invalid_recipient'
      });
      return;
    }

    const nowTs = this.now();

    let announcedNewUser = false;
    if (candidateUsername) {
      announcedNewUser = candidateUsername !== latestProfile.username || !latestProfile.usernameApproved;
      latestProfile.username = candidateUsername;
      latestProfile.usernameApproved = true;
    }
    latestProfile.candySentCount = (latestProfile.candySentCount || 0) + 1;
    latestProfile.updatedAt = nowTs;
    this.limiter.record(deviceId, 'candy-gram', nowTs);
    const savedProfile = this.storage.saveProfile(deviceId, latestProfile);

    if (announcedNewUser) {
      this._announceCandyUser(savedProfile);
    }

    const gramId = this._nextId('gram');
    const senderName = this._publicUsername(savedProfile);

    const storedGram = this.storage.saveCandyGram({
      id: gramId,
      fromUserId: deviceId,
      fromUsername: senderName,
      ...(savedProfile.grade ? { fromGrade: savedProfile.grade } : {}),
      toUserId,
      toUsername: latestRecipient.username,
      ...(latestRecipient.grade ? { toGrade: latestRecipient.grade } : {}),
      anonymous,
      text,
      createdAt: nowTs
    });

    // Privacy-stripped Section 4 broadcast to presenters: NEVER includes `text`;
    // strips `fromUserId`, `fromUsername`, and `fromGrade` when `anonymous: true`.
    const stageGramPayload = {
      id: gramId,
      fromUserId: anonymous ? null : deviceId,
      fromUsername: anonymous ? null : senderName,
      ...(anonymous ? {} : (savedProfile.grade ? { fromGrade: savedProfile.grade } : {})),
      toUserId,
      toUsername: latestRecipient.username,
      ...(latestRecipient.grade ? { toGrade: latestRecipient.grade } : {}),
      anonymous
    };
    this._broadcastStageEvent('stage:candy-gram', stageGramPayload);

    // Deliver full keepsake card (still hiding sender info if anonymous) to recipient's connected phone socket(s)
    this._sendToDevice(toUserId, {
      type: 'candy_gram_received',
      gram: storedGram
    });

    this._sendToSocketOrDevice(socket, deviceId, {
      type: 'moderation_result',
      requestId,
      kind: 'candy_gram',
      verdict: 'allow',
      banned: false,
      gram: {
        id: gramId,
        toUserId,
        toUsername: latestRecipient.username,
        anonymous,
        createdAt: nowTs
      },
      profile: savedProfile,
      remainingCandyGrams: Math.max(0, MAX_CANDY_GRAMS - savedProfile.candySentCount),
      receipt: result.receipt
    });
  }

  /**
   * Flushes any pending items in the ModerationQueue immediately (for DO `alarm()` after hibernation).
   */
  flushModeration() {
    return this.moderationQueue.flush();
  }

  /**
   * Health summary for HTTP `/api/health`.
   */
  getHealth() {
    return {
      ok: true,
      active: this.stageActive,
      activeAppId: this.activeAppId,
      phase: this.activePhase,
      connectedCount: this.getConnectedPhoneCount(),
      presenterCount: this._presenters.size,
      foyerCount: this.foyer.count(),
      wishCount: this.storage.listWishes().length,
      candyUserCount: this.storage.listCandyUsers().length,
      modelDisplayName: this.config.modelDisplayName
    };
  }

  /**
   * Post-show persisted Wishlist snapshot for HTTP `/api/wishes` and `/api/wishes.js`.
   */
  getWishesSnapshot() {
    const wishes = this.storage.listWishes();
    return {
      wishes,
      count: wishes.length,
      generatedAt: this.now()
    };
  }

  /**
   * Clears all pending timers (status debounce timer + moderation queue timer) for clean shutdown.
   */
  dispose() {
    this._disposed = true;
    this._clearStatusTimer();
    this.moderationQueue.dispose();
  }
}
