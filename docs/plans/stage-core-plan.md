# Stage Core Implementation Plan (`stage/core`)

> **Branch:** `stage/core` (branched off `origin/stage-live`; merges into `stage-live`, NEVER `main`).
> **Host:** Cloudflare Workers + SQLite Durable Objects with WebSocket Hibernation (plus a thin local Node dev/test harness sharing the exact same `RoomEngine`).
> **AI Moderation:** OpenRouter Decisions API (`POST https://openrouter.ai/api/alpha/decisions`) using System One models (`baseten/bison-1` primary, `liquid/d1.3-ultra` fallback, `typesafe/jev-1.14` secondary) + deterministic `mock` provider for offline unit tests and 300-phone load testing.

## Global Constraints

1. **Zero edits to `main` or `apps/*`:** All backend/phone-shell work lives in `stage-server/`; presenter bridge/hotkeys/QR live in `core/stage-qr.js`, `core/stage.js`, `core/stage.css`, and `<script>`/`<link>` tags in `index.html`.
2. **100% Offline-Safe `index.html`:** On normal load (`file://` or web) without presenter activation, zero network requests fire, zero QR overlays show, and `npm run check` passes cleanly across classic + 3D desks at laptop & projector sizes.
3. **`tools/check.mjs` Classic Script Rules for `core/*.js`:** No `import`/`export`, no `fetch(`, no `XMLHttpRequest` in any file under `core/`. (`WebSocket` is created ONLY inside presenter activation.)
4. **Shared Plug Contract (`core/contract.js`):** Every event emitted to apps must match the exact Section 4 names and payload shapes: `stage:status`, `stage:reveal`, `stage:wish`, `stage:telemetry-guess`, `stage:telemetry-react`, `stage:shooting-star`, `stage:candy-user`, `stage:candy-gram`, `stage:sled-action`, `stage:ornament-place`, `stage:tracker-vote`, `stage:mode-hint`.
5. **OpenRouter Decisions API Moderation Spec:**
   - Endpoint: `POST https://openrouter.ai/api/alpha/decisions`
   - Models: `baseten/bison-1` primary, `liquid/d1.3-ultra` fallback, `typesafe/jev-1.14` secondary.
   - Queue flushes at **5 messages OR 1500ms** (whichever comes first), then dispatches **1 student per request in parallel** (never concatenating multiple students into one prompt).
   - Single-pass questions per submission: `choice` for `verdict` (`allow`, `ask_to_change`, `ban`), plus `score` (0–2 scale / `levels: 3`) for `quality` on Wishlist only.
   - Fail-closed: any error, timeout, missing verdict, or HTTP-200 `type: "refusal"` on `verdict` -> `ask_to_change` (never fail open).
   - Thresholds: `P(ban) >= 0.30` -> `ban`; else `P(allow) < 0.80` -> `ask_to_change`; else `allow`.
   - Wishlist ring tier (when `allow`): Gold requires `P(allow) >= 0.95` AND top quality band (level 2); Silver = mid quality band (level 1) OR level 2 when `P(allow) < 0.95`; Bronze = default (level 0).
   - UX twist: enforce a **~1.5s (`1500ms`) minimum hold** on `"[Model Name] is checking your message for inappropriate content..."`, then surface real `latencyMs` + calibrated `P(allow)` percentage + fun stats (model, batch size, tier/quality confidence) as a live receipt.
6. **Privacy & Abuse Caps:**
   - Wishlist edits: max 3 edits per device, 15s cooldown, always re-moderated before emitting `stage:wish` with `isEdit: true`.
   - Candy Grams: strict limit of 3 sent per device ID; NEVER include private message text in `stage:candy-gram`; strip `fromUserId` and `fromUsername` (`null`) and omit `fromGrade` when `anonymous: true`; deliver private keepsake card directly to recipient's phone.
   - Phone UI stays **barebones/structural** (semantic HTML + minimal layout CSS) because Claude will handle frontend polish separately.
   - Phone remote shell must mount app-owned `apps/<id>/remote.js` via `window.__NOEL_REMOTES[appId].mount(el, r)` matching `apps/sprint-telemetry/remote.js`.
7. **Zero raw emojis on the big screen (`core/stage.js` / QR overlay):** Inline SVG only.
8. **No fake-crowd simulation on stage:** Silent Kill-Switch closes socket, hides QR, and returns apps to offline mode.

---

### Task 1: Backend Scaffold, Config, Wire Protocol & Rate Limiter

**Goal:** Initialize the self-contained `stage-server/` Cloudflare Workers + Durable Objects project with configuration, wire-protocol validation/sanitization helpers, city coordinate lookup, and per-device rate/cooldown limiters.

**Files to create:**
- `stage-server/package.json` (`type: "module"`, scripts: `test` using `node --test test/*.test.mjs`, `dev` using `node src/local-dev-server.mjs`, `dev:cf` using `wrangler dev`, `deploy` using `wrangler deploy`, `loadtest` using `node loadtest/run-loadtest.mjs`; dependencies: `ws` for local Node dev/loadtest; devDependencies: `wrangler`). Run `npm install` inside `stage-server/` (ensure `stage-server/node_modules/` is gitignored via `stage-server/.gitignore`).
- `stage-server/.gitignore` (`node_modules/`, `.wrangler/`, `data/*.json`).
- `stage-server/wrangler.toml`:
  - `name = "santa-stage-live"`
  - `main = "src/worker.js"`
  - `compatibility_date = "2026-09-01"`
  - `[[durable_objects.bindings]]` `name = "STAGE_ROOM"`, `class_name = "StageRoomDO"`
  - `[[migrations]]` `tag = "v1"`, `new_sqlite_classes = ["StageRoomDO"]`
  - `[vars]` with `AI_PROVIDER = "openrouter"`, `OPENROUTER_DECISIONS_URL = "https://openrouter.ai/api/alpha/decisions"`, `AI_MODEL_PRIMARY = "baseten/bison-1"`, `AI_MODEL_FALLBACK = "liquid/d1.3-ultra"`, `AI_MODEL_SECONDARY = "typesafe/jev-1.14"`, `MIN_MODERATION_HOLD_MS = "1500"`, `MODERATION_BATCH_SIZE = "5"`, `MODERATION_FLUSH_MS = "1500"`, `DEFAULT_REDIRECT_URL = ""`.
- `stage-server/src/config.js`:
  - `loadConfig(env = {})`: resolves defaults from `env` (works for both Cloudflare Workers `env` and Node `process.env`).
  - `modelDisplayName(modelId, override)`: maps `baseten/bison-1` -> `"Bison 1"`, `liquid/d1.3-ultra` -> `"Liquid D1.3 Ultra"`, `typesafe/jev-1.14` -> `"Jev 1.14"`, fallback to cleaned last path segment.
- `stage-server/src/protocol.js`:
  - Constants: `AVATAR_SHAPES = ['circle', 'triangle', 'square', 'diamond', 'hex', 'star']`, `GRADES = ['9', '10', '11', '12', 'Staff']`, `SLED_GRADES = ['9', '10', '11', '12']`, `SLED_ACTIONS = ['boost', 'sabotage', 'shield']`, `GEM_ICONS = ['gem', 'spark', 'crown']`, `SLOP_ICONS = ['slop', 'trash', 'skull']`, `ORNAMENT_SHAPES = ['star', 'bauble', 'icicle', 'gift', 'bell', 'snowflake']`.
  - `DEFAULT_CITY = { city: 'Vancouver, Canada', lat: 49.2827, lon: -123.1207 }` + built-in lookup table of ~30 major world/Canadian cities (`lookupCity(name, lat, lon)` returns sanitized city + valid numeric lat/lon defaulting to Vancouver with small deterministic jitter option or exact coords).
  - Sanitizers & validators:
    - `sanitizeText(str, maxLen)` (strips control chars, trims, clamps length).
    - `sanitizeUsername(str)` (max 24 chars, printable).
    - `sanitizeAvatar(avatar, deviceId)` (valid shape from `AVATAR_SHAPES`, valid hex color or deterministic palette hex).
    - `sanitizeGrade(grade)` (returns valid grade from `GRADES` or `undefined`).
    - `parseClientMessage(raw)` (safe JSON parse, rejects oversized payloads > 8KB, returns `{ ok, msg, error }`).
    - Section 4 payload normalizers for `telemetry-guess`, `telemetry-react`, `shooting-star`, `sled-action`, `ornament-place`, `tracker-vote`.
- `stage-server/src/rate-limit.js`:
  - `DeviceLimiter` class tracking per-device sliding-window / cooldown buckets (injectable `now()` clock for deterministic tests!):
    - `telemetry-react`: max 10 per 1000ms.
    - `shooting-star`: max 3 per 1000ms.
    - `sled-action`: 1500ms cooldown.
    - `ornament-place`: 1000ms cooldown.
    - `tracker-vote`: max 2 per 1000ms.
    - `wish-edit`: max 3 edits lifetime + 15000ms cooldown (reads/tracks count + `lastEditAt`).
    - `candy-gram`: max 3 sent lifetime.
    - `cleanup(deviceId)` to free memory when a socket disconnects (while keeping lifetime caps in storage).
- `stage-server/test/protocol-and-limits.test.mjs`:
  - Unit tests using `node:test` + `node:assert/strict` covering config parsing, model display names, protocol validation/clamping, city lookup defaulting to Vancouver, oversized JSON rejection, and every rate limiter window/cooldown/cap.

**Acceptance criteria:**
- `cd stage-server && npm test` passes 100% with pristine output.
- `git status` shows no `node_modules/` tracked.

---

### Task 2: OpenRouter Decisions API Moderation Engine & Burst-Smoothing Parallel Queue

**Goal:** Build the OpenRouter Decisions API System One moderation client, calibrated threshold/tier decision logic, fail-closed guarantees, deterministic mock mode, and the 5-message / 1.5s burst-smoothing queue that dispatches 1 student per request in parallel.

**Files to create:**
- `stage-server/src/moderation.js`:
  - `buildDecisionsRequest({ model, submission })`:
    - Formats `state` strictly for ONE student submission (`{ kind, username, text }`, never concatenating multiple students).
    - Builds `questions`:
      - Always includes `verdict`: `{ type: 'choice', instructions: '...', choices: ['allow', 'ask_to_change', 'ban'] }`. Instructions clearly specify: evaluate username (if provided) and message together for a high-school assembly; `"allow"` for genuine safe messages including short real wishes like `"an xbox"` or `"sleep"`; `"ask_to_change"` for harmless low-effort gibberish/keyboard smash like `"deifb"` or `"asdfgh"`; `"ban"` for slurs, NSFW/explicit content, bullying/harassment targeting people, or inappropriate usernames.
      - Includes `quality` ONLY when `submission.kind === 'wish' || submission.kind === 'wish_edit'`: `{ type: 'score', instructions: '...', levels: 3 }` (3-level rubric: 0 = simple/generic wish, 1 = specific/fun/thoughtful wish, 2 = standout creative, funny, or heartfelt wish worthy of stage spotlight).
  - `parseDecisionsResponse(data, isWish)`:
    - Supports BOTH OpenRouter Decisions response shapes: `data.answers` as an array `[{ name, type, choice, score, probabilities, confidence, message }]` AND as an object map `{ verdict: {...}, quality: {...} }`.
    - Supports `probabilities` as either array `[{ value, probability }]` / `[{ level, probability }]` OR plain object `{ allow: 0.9, ... }`.
    - Extracts `verdict` answer: if missing or `answer.type === 'refusal'` -> returns `{ refusal: true, failClosed: true, verdict: 'ask_to_change', ... }`.
    - Applies exact thresholds:
      - `pBan >= 0.30` -> `verdict = 'ban'`
      - else `pAllow < 0.80` -> `verdict = 'ask_to_change'`
      - else -> `verdict = 'allow'`
    - For Wishlist when `verdict === 'allow'`:
      - Normalizes `quality` level cleanly to `0 | 1 | 2` (handles 0-based `0,1,2` and 1-based `1,2,3` by inspecting `probabilities` levels or checking if max > 2; if `quality` is `type: 'refusal'` or missing, defaults safely to level `0` / `bronze`).
      - Tier mapping:
        - `tier = 'gold'` IFF `pAllow >= 0.95 && qualityLevel === 2`.
        - `tier = 'silver'` IFF `qualityLevel === 1 || (qualityLevel === 2 && pAllow < 0.95)`.
        - `tier = 'bronze'` otherwise.
      - Computes numeric `score` (integer `0..100`) from expected quality level + `pAllow`.
  - `createModerator(config, deps = {})`:
    - Injectable `fetchImpl` (defaults to `globalThis.fetch`) and `now()` for deterministic tests.
    - When `config.aiProvider === 'mock'` (or no API key in test/mock mode): runs deterministic mock evaluator simulating ~80–160ms latency (configurable `mockLatencyMs` for fast unit tests!) with realistic calibrated probabilities (`pAllow` ~0.87–0.98, never fake 1.00), flagging ban keywords -> `ban` (`pBan: 0.82`), gibberish/keyboard-smash patterns (e.g. `deifb`, `asdfgh`, consonant mash, repeated chars) -> `ask_to_change` (`pAllow: 0.31`), allowing `"an xbox"` -> `allow` (`bronze`), and creative/heartfelt longer wishes -> `allow` (`gold` with `pAllow >= 0.96`).
    - When `config.aiProvider === 'openrouter'`:
      - Calls `POST ${config.openrouterDecisionsUrl}` with `Authorization: Bearer ${config.openrouterApiKey}`, `Content-Type: application/json`, `X-Title: Santa's Workplace Stage Live`, and per-call `AbortController` timeout (`config.aiTimeoutMs || 4500`).
      - Cascades models in order: `[config.aiModelPrimary, config.aiModelFallback, config.aiModelSecondary]` ONLY on transport error, timeout, non-2xx HTTP status, or malformed JSON.
      - On HTTP-200 `type: "refusal"` for `verdict`: does NOT retry or fail open — immediately fails closed to `ask_to_change` with `refusal: true`.
      - If all models fail (network/timeout/5xx): fails closed to `ask_to_change` with `error: true`.
    - Returns `{ verdict, tier, score, receipt: { model, modelDisplayName, latencyMs, minHoldMs, pAllow, pBan, pAskToChange, confidence, qualityLevel, qualityProbs, promptTokens, cost, fallbackUsed, refusal, error } }`.
- `stage-server/src/moderation-queue.js`:
  - `ModerationQueue` class:
    - Options: `maxBatchSize = 5`, `flushMs = 1500`, `moderateOne(submission)`, `scheduleTimer(ms, fn)`, `clearTimer(handle)`.
    - `enqueue(submission)` returns a Promise resolving to `{ ...result, receipt: { ...result.receipt, batchSize } }`.
    - Flushes immediately when queue reaches `maxBatchSize` (5), or after `flushMs` (1500ms) since the first queued item.
    - `flush()` drains up to `maxBatchSize` (or all queued in chunks of `maxBatchSize`), dispatches **1 student per request in parallel** via `Promise.allSettled`, attaches `batchSize` to each receipt, and resolves every caller cleanly (never rejects — fails closed to `ask_to_change` if an unexpected error occurs).
    - `dispose()` clears any pending timer.
- `stage-server/test/moderation.test.mjs`:
  - Comprehensive unit tests verifying:
    - Exact OpenRouter Decisions request shape (`model`, `state` containing ONLY one student, `questions.verdict` choice, `questions.quality` score on wish only, omitted on candy gram & username).
    - Exact threshold boundaries (`pBan: 0.29` vs `0.30`; `pAllow: 0.79` vs `0.80`; Gold `pAllow: 0.94` vs `0.95` + quality level 2).
    - Fail-closed on network error, timeout, HTTP 500, malformed JSON, and HTTP-200 `type: "refusal"`.
    - Fallback cascade (`baseten/bison-1` -> `liquid/d1.3-ultra` -> `typesafe/jev-1.14`).
    - Both array and map response formats; both 0-based and 1-based quality score levels.
    - Queue flushes at 5 items immediately OR at 1500ms timer, dispatches 5 parallel independent calls (1 student each, zero cross-student concatenation), and tags `batchSize` accurately.

**Acceptance criteria:**
- `cd stage-server && npm test` passes 100% with pristine output.

---

### Task 3: Platform-Agnostic Room Engine & Storage Adapters (SQLite DO + InMemory)

**Goal:** Build the core realtime relay engine (`RoomEngine`) and pluggable storage adapters (`InMemoryStorage` and `SqliteDoStorage`) implementing every Section 4 event, presenter control, phone identity/banning, Candy Gram privacy & delivery, and post-show Wishlist persistence.

**Files to create:**
- `stage-server/src/storage.js`:
  - Storage interface methods:
    - `isBanned(deviceId)` / `banDevice(deviceId, reason, now)`
    - `getProfile(deviceId)` / `saveProfile(deviceId, profile)` (stores `username`, `usernameApproved`, `avatar`, `grade`, `wishId`, `wishEditCount`, `lastWishEditAt`, `candySentCount`)
    - `upsertWish(wish)` / `getWish(wishId)` / `listWishes()` (sorted gold -> silver -> bronze, newest first)
    - `saveCandyGram(gram)` / `listCandyGramsFor(deviceId)`
    - `listCandyUsers()` (joined profiles)
  - `InMemoryStorage` implementation (synchronous, zero deps, with optional `saveToFile` / `loadFromFile` JSON snapshot hook for local dev).
  - `SqliteDoStorage(sql)` implementation using Cloudflare Durable Objects `sql.exec(...)` creating tables `banned_devices`, `device_profiles`, `wishes`, `candy_grams` on init with parameterized queries (`?`).
- `stage-server/src/room-engine.js`:
  - `RoomEngine` class initialized with `{ config, storage, moderator, now, scheduleTimer, clearTimer }`.
  - Socket abstraction: `{ id, role: 'presenter'|'phone', deviceId, send(jsonString), close(code, reason) }` — works identically with Cloudflare Hibernatable WebSockets and Node `ws` sockets!
  - **Presenter lifecycle & messages:**
    - `addPresenter(socket)`: marks stage active (or preserves state), sends `stage:status` `{ active: true, connectedCount }`, replays persisted wishes as `{ type: 'wishes_snapshot', wishes }` and active `candy-user` list.
    - Handles presenter messages:
      - `app_change` `{ appId }` -> updates `activeAppId`, resets `activePhase = 'idle'`, broadcasts `{ type: 'stage_sync', appId, phase, payload, modelDisplayName, minHoldMs }` to all phones; if `appId === 'candy-grams'`, broadcasts current `stage:candy-user` roster to presenters.
      - `mode_hint` `{ appId, phase, payload }` -> updates `activePhase`/`activePayload`, broadcasts `stage_sync` to all phones.
      - `reveal` `{ appId }` -> broadcasts `{ type: 'stage_reveal', appId }` to phones (and acknowledges presenters).
      - `kill_switch` -> sets `stageActive = false`, closes all phone sockets (`4000`, `'stage_ended'`), clears active phone set, sends `stage:status { active: false, connectedCount: 0 }` to presenters.
      - `shows_over` `{ redirectUrl }` -> broadcasts `{ type: 'shows_over', redirectUrl: redirectUrl || config.defaultRedirectUrl }` to all phones.
  - **Phone lifecycle & messages:**
    - `addPhone(socket, deviceId)`:
      - Loads or creates profile in storage (generates default shape avatar if new).
      - Sends immediate `welcome` payload: `{ type: 'welcome', deviceId, profile, banned, activeAppId, phase, payload, modelDisplayName, minHoldMs, candyInbox, users }`.
      - Schedules debounced `stage:status` update to presenters (max once per 400ms during join bursts!).
    - Handles phone messages:
      - `profile_update` `{ avatar, grade, username? }`: updates avatar/grade immediately; emits `stage:candy-user` to presenters and `user_joined` delta if profile has username/joined candy-grams. (Note: changing `username` does NOT mark `usernameApproved` until validated by AI moderation.)
      - `telemetry_guess` `{ guess, username? }`:
        - Validates numeric `guess` (`0 <= guess <= 1e12`).
        - If username is supplied and not yet approved (and not banned), moderates username via `ModerationQueue` (`kind: 'username'`) first — sends `moderation_pending`, then `moderation_result` with receipt, and only emits `stage:telemetry-guess` on `allow`!
        - If username is already approved (or no text username change), immediately emits `stage:telemetry-guess` `{ userId, username, avatar, grade, guess }` to presenters.
      - `telemetry_react` `{ side, icon }`: rate-limited (10/s), validated (`gem`/`slop`, allowed icons), forwarded as `stage:telemetry-react` `{ side, icon, userId }`.
      - `shooting_star` `{ color, angle, power }`: rate-limited (3/s), validated, forwarded as `stage:shooting-star`.
      - `sled_action` `{ grade, action, targetGrade }`: rate-limited (1.5s cooldown), validated, forwarded as `stage:sled-action`.
      - `ornament_place` `{ shape, color, x, y }`: rate-limited (1.0s cooldown), clamped `x,y` in `[0,1]`, forwarded as `stage:ornament-place`.
      - `tracker_vote` `{ kind, choice }`: rate-limited (2/s), validated, forwarded as `stage:tracker-vote`.
      - `wish_submit` / `wish_edit` `{ requestId, text, city, lat, lon, username? }`:
        - Rejects immediately if banned (`verdict: 'ban', banned: true`).
        - For `wish_edit`: enforces max 3 edits and 15s cooldown (returns `{ type: 'action_error', code: 'edit_limit' | 'edit_cooldown', retryAfterMs }` without wasting an AI call).
        - Sends `moderation_pending` `{ requestId, modelDisplayName, minHoldMs }` immediately.
        - Enqueues in `ModerationQueue` (`kind: 'wish'` or `'wish_edit'`).
        - On `ban`: persists ban, sends `moderation_result`.
        - On `ask_to_change`: sends `moderation_result` with calibrated receipt.
        - On `allow`: saves wish (reusing existing `wishId` on edit and incrementing `wishEditCount` + `lastWishEditAt`), marks `usernameApproved`, broadcasts `stage:wish` (exact Section 4 shape with `isEdit`) to presenters, sends `moderation_result` with wish + calibrated receipt to phone.
      - `candy_gram_send` `{ requestId, toUserId, text, anonymous, username? }`:
        - Rejects immediately if banned.
        - Rejects if `profile.candySentCount >= 3` (`code: 'candy_limit'`).
        - Rejects if recipient unknown or self-send (`code: 'invalid_recipient'`).
        - Sends `moderation_pending` immediately.
        - Enqueues in `ModerationQueue` (`kind: 'candy_gram'`).
        - On `ban`: persists ban, sends `moderation_result`.
        - On `ask_to_change`: sends `moderation_result`.
        - On `allow`: increments `candySentCount`, persists private keepsake `{ id, fromUserId, fromUsername, fromGrade, toUserId, toUsername, toGrade, anonymous, text, createdAt }`, broadcasts **PRIVACY-STRIPPED** `stage:candy-gram` `{ id, fromUserId: anonymous ? null : deviceId, fromUsername: anonymous ? null : username, ...(anonymous ? {} : (fromGrade ? { fromGrade } : {})), toUserId, toUsername, ...(toGrade ? { toGrade } : {}), anonymous: !!anonymous }` (NEVER includes `text`!) to presenters, delivers full keepsake card (still hiding sender info if `anonymous: true`!) directly to recipient's connected phone socket(s), and sends `moderation_result` with receipt + `remainingCandyGrams` to sender phone.
  - `getHealth()` and `getWishesSnapshot()` helpers for HTTP endpoints.
- `stage-server/test/room-engine.test.mjs`:
  - Thorough unit tests using `InMemoryStorage` + mock moderator + mock sockets covering:
    - Presenter auth & app sync + mode-hint broadcast.
    - Wishlist submit, edit cap (3 max + 15s cooldown), Gold/Silver/Bronze emission, and post-show persistence (`listWishes`).
    - Ban enforcement (device banned -> immediately blocked on next submission).
    - Candy Gram 3-send cap, private keepsake delivery to recipient, AND strict assertion that presenter `stage:candy-gram` NEVER contains message text and strips `fromUserId`/`fromUsername`/`fromGrade` when `anonymous: true`.
    - Telemetry Guess first-time username moderation, Reveal, and reaction rate-limiting.
    - Shooting star, sled action, ornament place, tracker vote forwarding + rate limits.
    - Silent Kill-Switch (closes all phones, emits `stage:status { active: false, connectedCount: 0 }`) and Show's Over broadcast.
    - `SqliteDoStorage` test using a lightweight fake SQL executor verifying SQL queries/tables/params!

**Acceptance criteria:**
- `cd stage-server && npm test` passes 100% with pristine output.

---

### Task 4: Cloudflare Worker + Durable Object Entrypoint & Local Node Dev Server

**Goal:** Wire `RoomEngine` into both the real Cloudflare Workers + SQLite Durable Objects (WebSocket Hibernation) production runtime and a self-contained local Node HTTP + WebSocket dev server for local testing and the 300-phone load test.

**Files to create:**
- `stage-server/src/stage-room-do.js`:
  - Exports `StageRoomDO` extending `DurableObject` (importing `DurableObject` from `'cloudflare:workers'` with graceful fallback if imported in Node tests).
  - Uses **WebSocket Hibernation API**:
    - `this.ctx.acceptWebSocket(server, [role, deviceId])`
    - `server.serializeAttachment({ id, role, deviceId })` so after hibernation, `this.ctx.getWebSockets()` reconstructs every connected presenter & phone socket cleanly!
    - `webSocketMessage(ws, message)` -> rehydrates socket wrappers if woken from hibernation, dispatches to `RoomEngine`.
    - `webSocketClose(ws, code, reason)` and `webSocketError(ws, err)` -> removes socket from `RoomEngine`.
    - `alarm()` -> triggers `ModerationQueue.flush()` (so timers survive hibernation!).
  - Uses `SqliteDoStorage(this.ctx.storage.sql)` for durable storage.
  - Handles internal HTTP requests for `/ws`, `/api/wishes`, `/api/wishes.js`, `/api/health`.
- `stage-server/src/worker.js`:
  - Exports `{ default: { fetch(request, env, ctx) }, StageRoomDO }`.
  - Routes:
    - `GET /ws` -> validates presenter token if `role=presenter` (`env.STAGE_ADMIN_TOKEN`), forwards upgrade to singleton DO `env.STAGE_ROOM.get(env.STAGE_ROOM.idFromName('main'))`.
    - `GET /api/wishes` -> proxies to DO, returns JSON with `Access-Control-Allow-Origin: *`.
    - `GET /api/wishes.js` -> proxies to DO, returns `application/javascript` `window.__NOEL_STAGE_WISHES = [...];` with CORS headers.
    - `GET /api/health` -> proxies to DO, returns JSON health summary.
    - `GET /`, `GET /shell.js`, `GET /shell.css` -> serves the barebones phone remote shell assets (imported via a tiny generated/static module `stage-server/src/remote-assets.js` or static assets binding so `wrangler deploy` works cleanly with zero broken file reads on Cloudflare Workers!).
    - `OPTIONS *` -> clean CORS preflight.
- `stage-server/src/remote-assets.js`:
  - Exports `{ REMOTE_HTML, REMOTE_JS, REMOTE_CSS }` (initially minimal placeholders in Task 4, populated/synced cleanly with `stage-server/public/` in Task 5, or reads `public/` in Node dev server while keeping Worker bundle self-contained!).
- `stage-server/src/local-dev-server.mjs`:
  - Exports `startLocalServer(opts = {})` returning `{ server, port, url, wsUrl, room, close }`.
  - Runs on `http://127.0.0.1:${port}` (default `8787`, supports `port: 0` for ephemeral test ports!).
  - Uses `ws.WebSocketServer` mounted on `/ws` forwarding to `RoomEngine`.
  - Serves `GET /api/wishes`, `GET /api/wishes.js`, `GET /api/health`, `GET /` (from `stage-server/public/`), AND `GET /apps/<id>/remote.js` & `GET /apps/<id>/remote.css` from the parent repo's `apps/` directory (so local phones can mount real app remotes like `apps/sprint-telemetry/remote.js` immediately!).
  - When run directly (`node src/local-dev-server.mjs`), starts listening and logs the join URL + presenter WebSocket URL cleanly.
- `stage-server/test/server-integration.test.mjs`:
  - Spins up `startLocalServer({ port: 0, aiProvider: 'mock', mockLatencyMs: 20, adminToken: 'test-secret' })`.
  - Uses Node 22's built-in `WebSocket` and `fetch` to verify:
    - Presenter auth rejection with wrong token (HTTP 401 / close) and acceptance with right token.
    - Phone connects, receives `welcome`, submits a wish, receives `moderation_pending` then `moderation_result` with receipt, and presenter receives `stage:wish`.
    - `GET /api/wishes` returns the approved wish; `GET /api/wishes.js` returns valid JS setting `window.__NOEL_STAGE_WISHES`.
    - Candy Gram end-to-end between 2 real phone WebSockets (recipient gets keepsake card; presenter gets stripped arc).
    - `shows_over` and `kill_switch` end-to-end.
    - Clean server shutdown with zero open handles.

**Acceptance criteria:**
- `cd stage-server && npm test` passes 100% with pristine output and exits cleanly (no dangling timers/sockets).

---

### Task 5: Barebones Structural Phone Remote Shell

**Goal:** Build the barebones, structural, zero-build-step phone remote shell (`stage-server/public/index.html`, `shell.js`, `shell.css`, plus Worker-bundled `stage-server/src/remote-assets.js` sync) implementing instant drop-in, shuffleable geometric shape avatars, optional grade selector, auto-follow with sticky typing, native `apps/<id>/remote.js` mounting, the ~1.5s intentional AI flex hold + calibrated receipt, Candy Gram inbox, and Show's Over redirect.

**Note:** Keep styling intentionally clean, minimal, and structural (CSS custom properties, clear semantic classes/data attributes) — Claude will handle visual polish later.

**Files to create/update:**
- `stage-server/public/index.html`:
  - Mobile-first viewport, zero external fonts/CDNs, loads `shell.css` and `shell.js`.
  - Semantic structural regions: header bar (avatar shuffle button, grade select, connection dot), sticky-typing notice bar, main remote mount container, AI moderation overlay/card (`[Model Name] is checking your message for inappropriate content...` + receipt view), first-time username prompt modal, Candy Gram inbox drawer/section, Show's Over redirect screen.
- `stage-server/public/shell.css`:
  - Barebones structural CSS with clean CSS custom properties at `:root`, legible touch targets (`>=44px`), clean flex/grid structure, no visual bloat or purple gradients.
- `stage-server/public/shell-helpers.js` (also importable/loadable in Node tests or UMD-style classic script):
  - Pure testable logic for:
    - `computeMinHoldRemaining(startedAt, now, minHoldMs)` (guarantees ~1500ms minimum hold even when System One returns in ~150ms!).
    - `formatReceiptStats(receipt)` (formats calibrated `P(allow)%`, `latencyMs`, `modelDisplayName`, `batchSize`, `tier`, `score`, `confidence`, fun stat summary).
    - `nextReconnectDelay(attempt, rand)` (exponential backoff with jitter, capped at 10s).
    - `resolveAutoFollow(currentAppId, currentPhase, nextAppId, nextPhase, isTyping)` (holds screen when `isTyping` is true and queues pending target `{ appId, phase }`; applies immediately when not typing).
- `stage-server/public/shell.js`:
  - Persistent `deviceId` stored in both `localStorage` and `document.cookie` (`noel_device_id`).
  - Shuffleable geometric SVG shape avatar (`circle`, `triangle`, `square`, `diamond`, `hex`, `star`) + curated hex colors.
  - Optional Grade picker (`9`, `10`, `11`, `12`, `Staff`).
  - Reconnecting WebSocket client to `/ws?role=phone&deviceId=...`.
  - Dynamically loads app-owned `/apps/<id>/remote.js` + `/apps/<id>/remote.css` when available and mounts via `window.__NOEL_REMOTES[appId].mount(screenEl, r)` (where `screenEl` carries `.app-<appId>`, and `r` implements Jeramy's exact contract: `appId`, `user`, `phase`, `reducedMotion`, `onPhase`, `send`, `on`, `frame`, `timeout`, `cleanup`, plus `setTyping`, `onModeration`, `onCandyInbox`, `onUsers`, `modelName`, `minHoldMs`).
  - Barebones structural fallback views for every app (`idle`, `wishlist-globe`, `sprint-telemetry`, `polar-observatory`, `candy-grams`, `sled-grand-prix`, `ornament-tree`, `santa-tracker`) when an app doesn't have a `remote.js` mounted yet.
  - Sticky typing guard: typing in Wish or Candy Gram locks the current screen and displays a non-destructive `"Stage moved to <app> — Finish or Switch"` banner until submit/cancel.
  - Intentional ~1.5s AI flex hold: records `submittedAt = Date.now()`, shows `"[Model Name] is checking your message for inappropriate content..."`, waits `Math.max(0, minHoldMs - (Date.now() - submittedAt))` after `moderation_result` arrives before revealing the verdict + live receipt (`latencyMs`, calibrated `P(allow)%`, tier, batch size, model).
  - Candy Gram keepsake inbox list + save/download button (exports clean SVG/text keepsake).
  - `shows_over` listener smoothly redirecting to `redirectUrl`.
- Update `stage-server/src/remote-assets.js` (plus a tiny `stage-server/scripts/sync-remote-assets.mjs` helper) so the Cloudflare Worker serves the exact `public/` HTML/JS/CSS cleanly with zero drift!
- `stage-server/test/phone-shell.test.mjs`:
  - Unit tests verifying `computeMinHoldRemaining` (150ms reply -> 1350ms wait; 1800ms reply -> 0ms wait), `formatReceiptStats` (calibrated percentages, latency, batch size, tier), `resolveAutoFollow` (sticky typing holds screen and queues pending switch, flushes on submit/cancel), `nextReconnectDelay` bounds, and verifying `remote-assets.js` matches `public/` files!

**Acceptance criteria:**
- `cd stage-server && npm test` passes 100% with pristine output.

---

### Task 6: Presenter Bridge, Secret Hotkeys & Offline QR Overlay (`core/`)

**Goal:** Build the 100% offline-safe presenter bridge, secret hotkeys, and zero-network SVG QR overlay in `core/` so the presentation laptop connects to the Stage Live backend ONLY when the presenter triggers the secret hotkey, while keeping `index.html` 100% offline and invisible for judges.

**Files to create/update:**
- `core/stage-qr.js` (classic IIFE script, NO `import`/`export`/`fetch`/`XMLHttpRequest`):
  - Pure-JS ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, auto-sizing Versions 1–8 for URLs up to ~150 bytes, GF(256) Reed-Solomon error correction, format info & mask penalty scoring).
  - Exposes `NOEL.stageQR = { encode(text) -> { size, modules }, toSvg(text, opts) -> svgString }`.
- `core/stage.js` (classic IIFE script, NO `import`/`export`/`fetch`/`XMLHttpRequest`):
  - **100% dormant on load:** Creates NO WebSocket, NO DOM overlay, NO network calls, NO timers until the presenter presses a secret hotkey.
  - Listens for secret hotkeys using `e.code` (cross-platform Windows + macOS safe, ignoring normal typing unless `Alt+Shift` is held):
    - `Alt+Shift+KeyQ`: Activate Stage Mode (if not active) + smoothly toggle QR overlay. If no server URL is configured (from `?stage=` URL param or `localStorage['noel:stage:config']`), opens a tiny presenter-only setup dialog (WebSocket URL, Phone Join URL, Admin Token, Show's Over URL).
    - `Alt+Shift+KeyR`: Emit `stage:reveal` `{ appId: activeAppId }` locally AND send `{ type: 'reveal', appId: activeAppId }` over presenter socket.
    - `Alt+Shift+KeyK`: **Silent Kill-Switch** — immediately hide QR overlay, send `kill_switch`, close WebSocket cleanly (no reconnect), emit `stage:status { active: false, connectedCount: 0 }`, zero toasts, zero fake crowd.
    - `Alt+Shift+KeyO`: **Show's Over Redirect** — send `{ type: 'shows_over', redirectUrl }` to backend (uses configured `redirectUrl` or current page origin).
    - `Alt+Shift+KeyC`: Toggle presenter-only config dialog.
  - Handles `Escape` when QR overlay or config dialog is open (calls `e.preventDefault()` so 3D desk doesn't put down the active App!).
  - Clean QR overlay UI (toggled ONLY by `Alt+Shift+Q`): crisp inline SVG QR code + short human-readable join URL + subtle live connected phone count (zero emojis, zero admin buttons cluttering the projector).
  - Watches `app:opened`, `app:closed`, and `stage:mode-hint` via `NOEL.events.on` and forwards active app/phase changes to the backend when active.
  - Translates inbound WebSocket events (`stage:status`, `stage:wish`, `stage:telemetry-guess`, `stage:telemetry-react`, `stage:shooting-star`, `stage:candy-user`, `stage:candy-gram`, `stage:sled-action`, `stage:ornament-place`, `stage:tracker-vote`) directly to `NOEL.events.emit(...)`.
  - Auto-reconnects cleanly on transient Wi-Fi drops while Stage Mode is active (stops immediately on Kill-Switch).
  - Exposes `NOEL.stage` API (`isActive()`, `toggleQr()`, `reveal()`, `killSwitch()`, `showsOver(url)`, `configure(opts)`) for clean programmatic testing.
- `core/stage.css`:
  - Scoped `.stage-qr*` / `.stage-cfg*` styles using `core/tokens.css` variables (`--paper`, `--ink`, `--accent`, `--radius`, `--font-mono`, etc.) — clean, high-contrast QR card readable from the back row of a gym (pure crisp light card behind the dark QR modules so phones scan instantly from 50 feet away!).
- `index.html`:
  - Add `<link rel="stylesheet" href="core/stage.css">` after `core/shell.css`.
  - Add `<script src="core/stage-qr.js"></script>` and `<script src="core/stage.js"></script>` right before `<script src="core/boot.js"></script>`.
- `stage-server/test/stage-qr.test.mjs`:
  - Node test loading `core/stage-qr.js` in a sandboxed `vm` context, encoding sample URLs (`https://santa.example.workers.dev`, short + long URLs), verifying valid QR sizes (`21, 25, 29...`), 7x7 finder patterns in top-left/top-right/bottom-left corners, valid SVG output, and determinism.

**Acceptance criteria:**
- `npm run check` (from repo root!) passes 100% with zero failures, zero network requests, zero console errors, zero leaks!
- `cd stage-server && npm test` passes 100%.

---

### Task 7: 300-Phone Load Test & Deployment Documentation

**Goal:** Build and run the 300+ concurrent phone load test proving the backend survives realistic assembly bursts cleanly with zero crashes, strict privacy/caps, and bounded latency, plus concise deployment & presenter docs.

**Files to create:**
- `stage-server/loadtest/run-loadtest.mjs`:
  - CLI options: `--phones=320` (default `320`), `--url=<wsUrl>` (if omitted, auto-spawns `startLocalServer({ port: 0, aiProvider: 'mock', mockLatencyMs: 60 })`), `--token=<adminToken>`.
  - Runs 6 realistic assembly stress stages concurrently across all 320 WebSocket phones + 1 presenter WebSocket:
    1. **Thundering herd join:** 320 phones connect over ~1.5s, update grade + avatar.
    2. **Wishlist burst:** 120 phones submit wishes simultaneously (normal, gold-worthy, `"an xbox"`, gibberish `"deifb"`, ban triggers) + 30 phones test edits & edit caps -> asserts all batches resolve, banned devices get blocked, approved wishes persist to `/api/wishes`.
    3. **Telemetry Guess + Reveal + Reaction Storm:** 300 phones lock guesses -> presenter sends Reveal -> 300 phones fire rapid AI GEM vs AI SLOP bursts (exceeding 10/s on a subset to verify rate limiting holds) -> asserts zero crashes and clean presenter stream.
    4. **Polar Observatory Swipe Burst:** 150 simultaneous shooting-star swipes.
    5. **Candy Grams Burst:** 100 phones send Candy Grams (half anonymous, including 4th-gram cap test) -> asserts presenter NEVER sees private message text, anonymous strips `fromUserId`/`fromUsername`, recipients receive keepsake cards, and 4th gram is rejected.
    6. **Show's Over + Kill-Switch:** verifies `shows_over` reaches phones and `kill_switch` cleanly disconnects all 320 phones and emits `stage:status { active: false, connectedCount: 0 }`.
  - Prints structured benchmark table (connect rate, total messages sent/received, p50/p95/p99 moderation latency, rate-limit drops, privacy invariant checks, peak RSS MB) and exits 0 only if all assertions pass (exits 1 otherwise).
- `stage-server/README.md`:
  - Concise setup guide:
    - Local dev (`npm run dev`), unit/integration tests (`npm test`), 300-phone load test (`npm run loadtest`).
    - Cloudflare Workers + Durable Objects deployment (`npx wrangler secret put OPENROUTER_API_KEY`, `npx wrangler secret put STAGE_ADMIN_TOKEN`, `npx wrangler deploy`).
    - Presenter secret hotkeys cheat sheet (`Alt+Shift+Q/R/K/O/C`) and `?stage=` query param usage.
    - Post-show Wishlist export (`/api/wishes` and `/api/wishes.js`).

**Acceptance criteria:**
- `cd stage-server && npm run loadtest` runs 320 concurrent phones and passes ALL assertions cleanly.
- `cd stage-server && npm test` passes 100%.
- `npm run check` (from repo root) passes 100%.
