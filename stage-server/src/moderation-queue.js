/**
 * Burst-smoothing parallel moderation queue.
 * Flushes at `maxBatchSize` (default 5) OR `flushMs` (default 1500ms) since first queued item,
 * dispatching 1 student submission per moderation request in parallel.
 * Zero Node-only imports so this runs identically in Cloudflare Workers and Node.js.
 */

export const DEFAULT_MAX_BATCH_SIZE = 5;
export const DEFAULT_FLUSH_MS = 1500;

function parsePositiveInt(val, fallback, min = 1) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const truncated = Math.trunc(n);
  return truncated >= min ? truncated : fallback;
}

function buildQueueFailClosedResult({ batchSize, minHoldMs, modelDisplayName }) {
  return {
    verdict: 'ask_to_change',
    tier: null,
    score: null,
    receipt: {
      model: 'unknown',
      modelDisplayName,
      latencyMs: 0,
      minHoldMs,
      pAllow: 0,
      pBan: 0,
      pAskToChange: 1,
      confidence: 0,
      qualityLevel: null,
      qualityProbs: null,
      promptTokens: null,
      cost: null,
      fallbackUsed: false,
      refusal: false,
      error: true,
      batchSize
    }
  };
}

function invokeModerateSafely(moderateOne, submission) {
  if (typeof moderateOne !== 'function') {
    return Promise.reject(new Error('moderateOne function is required'));
  }
  try {
    return Promise.resolve(moderateOne(submission));
  } catch (err) {
    return Promise.reject(err);
  }
}

export class ModerationQueue {
  constructor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    this.maxBatchSize = parsePositiveInt(opts.maxBatchSize, DEFAULT_MAX_BATCH_SIZE, 1);
    this.flushMs = parsePositiveInt(opts.flushMs, DEFAULT_FLUSH_MS, 0);
    this._moderateOne = opts.moderateOne;
    this._scheduleTimer = typeof opts.scheduleTimer === 'function'
      ? opts.scheduleTimer
      : (ms, fn) => setTimeout(fn, ms);
    this._clearTimer = typeof opts.clearTimer === 'function'
      ? opts.clearTimer
      : (handle) => clearTimeout(handle);
    this._defaultMinHoldMs = parsePositiveInt(opts.defaultMinHoldMs, 1500, 0);
    this._defaultModelDisplayName = String(opts.defaultModelDisplayName || 'AI Moderator');

    this._pending = [];
    this._timerHandle = null;
    this._disposed = false;
  }

  get pendingCount() {
    return this._pending.length;
  }

  get hasPendingTimer() {
    return this._timerHandle !== null && this._timerHandle !== undefined;
  }

  _clearActiveTimer() {
    if (this._timerHandle !== null && this._timerHandle !== undefined) {
      const handle = this._timerHandle;
      this._timerHandle = null;
      this._clearTimer(handle);
    }
  }

  _ensureFlushTimer() {
    if (this._timerHandle !== null && this._timerHandle !== undefined) return;
    this._timerHandle = this._scheduleTimer(this.flushMs, () => {
      this._timerHandle = null;
      void this.flush();
    });
  }

  /**
   * Enqueues a single student submission and returns a Promise that always resolves
   * (never rejects) with `{ ...result, receipt: { ...result.receipt, batchSize } }`.
   */
  enqueue(submission) {
    if (this._disposed) {
      return Promise.resolve(
        buildQueueFailClosedResult({
          batchSize: 1,
          minHoldMs: this._defaultMinHoldMs,
          modelDisplayName: this._defaultModelDisplayName
        })
      );
    }

    return new Promise((resolve) => {
      this._pending.push({ submission, resolve });

      if (this._pending.length >= this.maxBatchSize) {
        this._clearActiveTimer();
        void this.flush();
      } else {
        this._ensureFlushTimer();
      }
    });
  }

  async _dispatchBatch(batch) {
    const batchSize = batch.length;
    const settled = await Promise.allSettled(
      batch.map((item) => invokeModerateSafely(this._moderateOne, item.submission))
    );

    const results = [];
    for (let i = 0; i < batch.length; i++) {
      const item = batch[i];
      const outcome = settled[i];

      let payload;
      if (
        outcome.status === 'fulfilled' &&
        outcome.value &&
        typeof outcome.value === 'object' &&
        typeof outcome.value.verdict === 'string'
      ) {
        const res = outcome.value;
        const baseReceipt = res.receipt && typeof res.receipt === 'object' ? res.receipt : {};
        payload = {
          ...res,
          receipt: {
            ...baseReceipt,
            batchSize
          }
        };
      } else {
        payload = buildQueueFailClosedResult({
          batchSize,
          minHoldMs: this._defaultMinHoldMs,
          modelDisplayName: this._defaultModelDisplayName
        });
      }

      results.push(payload);
      try {
        item.resolve(payload);
      } catch {
        // Ignore caller callback errors
      }
    }
    return results;
  }

  /**
   * Drains queued items in chunks of `maxBatchSize`, dispatching 1 student per request in parallel.
   * Never rejects; unexpected failures resolve fail-closed to `ask_to_change`.
   */
  async flush() {
    this._clearActiveTimer();
    if (this._pending.length === 0) return [];

    const chunkPromises = [];
    while (this._pending.length > 0) {
      const batch = this._pending.splice(0, this.maxBatchSize);
      chunkPromises.push(this._dispatchBatch(batch));
    }

    const nested = await Promise.all(chunkPromises);
    return nested.flat();
  }

  /**
   * Clears any pending flush timer and resolves remaining queued items fail-closed cleanly.
   */
  dispose() {
    this._disposed = true;
    this._clearActiveTimer();

    if (this._pending.length > 0) {
      const remaining = this._pending.splice(0, this._pending.length);
      const batchSize = remaining.length;
      for (const item of remaining) {
        item.resolve(
          buildQueueFailClosedResult({
            batchSize,
            minHoldMs: this._defaultMinHoldMs,
            modelDisplayName: this._defaultModelDisplayName
          })
        );
      }
    }
  }
}
