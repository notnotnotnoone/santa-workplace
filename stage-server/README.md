# Santa's Workplace — Stage Live Backend (`stage-server`)

Realtime WebSocket + SQLite Durable Objects backend and standalone phone remote shell for **Santa's Workplace Stage Live**.

Designed so the desktop/projector app (`index.html`) stays **100% dormant** until the presenter connects with secret hotkeys, while 300+ audience phones join by QR code with AI moderation, per-device rate limits, and strict Candy Gram privacy.

---

## Quick Start (Local Development)

From `stage-server/`:

```sh
npm install
npm run dev
```

This starts the Node HTTP + WebSocket dev server (`src/local-dev-server.mjs`) on `http://127.0.0.1:8787`:

- **Phone join URL:** `http://127.0.0.1:8787/`
- **Presenter WS URL:** `ws://127.0.0.1:8787/ws?role=presenter&token=dev-stage-token`
- **Health check:** `http://127.0.0.1:8787/api/health`

By default, `npm run dev` uses the deterministic offline mock moderator (`AI_PROVIDER=mock`) whenever `OPENROUTER_API_KEY` is unset, and `STAGE_ADMIN_TOKEN=dev-stage-token`.

Optional local dev environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8787` | HTTP/WS port |
| `STAGE_ADMIN_TOKEN` | `dev-stage-token` | Presenter authentication token |
| `AI_PROVIDER` | `mock` (if no API key) / `openrouter` | Moderation provider (`mock` or `openrouter`) |
| `MOCK_LATENCY_MS` | `80–160` deterministic | Fixed mock moderation delay in ms |
| `STAGE_DATA_FILE` | _(none)_ | JSON snapshot path to persist wishes/profiles/bans across restarts |

To test the Cloudflare Worker + Durable Object locally via Wrangler:

```sh
npm run dev:cf
```

> If you edit `public/index.html`, `public/shell.css`, `public/shell.js`, or `public/shell-helpers.js`, re-bundle `src/remote-assets.js` before deploying:
>
> ```sh
> node scripts/sync-remote-assets.mjs
> node scripts/sync-remote-assets.mjs --check
> ```

---

## Tests & 300-Phone Load Test

Run the unit & integration test suite (Node built-in test runner):

```sh
cd stage-server
npm test
```

Run the 320-phone, 6-stage assembly stress & invariant test (`loadtest/run-loadtest.mjs`):

```sh
cd stage-server
npm run loadtest
```

Load test CLI flags:

```sh
node loadtest/run-loadtest.mjs --phones=320 --url=ws://127.0.0.1:8787/ws --token=dev-stage-token
```

- `--phones=<n>`: Simulated concurrent phones (default: `320`).
- `--url=<wsUrl>`: Target server URL. If omitted, auto-spawns `startLocalServer({ port: 0, aiProvider: 'mock', mockLatencyMs: 60 })` and shuts down cleanly on exit.
- `--token=<adminToken>`: Presenter token (defaults to `STAGE_ADMIN_TOKEN` or a generated local token).

From the repository root, run the full desktop OS verification gate:

```sh
npm run check
```

---

## Cloudflare Workers + Durable Objects Deployment

`wrangler.toml` provisions a single-room SQLite-backed Durable Object (`StageRoomDO`, binding `STAGE_ROOM`) with WebSocket Hibernation and alarm-backed moderation flushing.

1. Authenticate Wrangler (first time):

   ```sh
   npx wrangler login
   ```

2. Configure required production secrets from `stage-server/`:

   ```sh
   npx wrangler secret put OPENROUTER_API_KEY
   npx wrangler secret put STAGE_ADMIN_TOKEN
   ```

3. Deploy the Worker + Durable Object:

   ```sh
   npx wrangler deploy
   ```

### OpenRouter Decisions Model & Moderation Configuration

Configured in `wrangler.toml` `[vars]` (override via `wrangler.toml` or `env`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_PROVIDER` | `openrouter` | Moderation mode (`openrouter` or `mock`) |
| `OPENROUTER_DECISIONS_URL` | `https://openrouter.ai/api/alpha/decisions` | OpenRouter Decisions endpoint (System One structured choice + score) |
| `AI_MODEL_PRIMARY` | `baseten/bison-1` | Primary System One moderation model |
| `AI_MODEL_FALLBACK` | `liquid/d1.3-ultra` | First fallback model on timeout / error / malformed response |
| `AI_MODEL_SECONDARY` | `typesafe/jev-1.14` | Secondary fallback model (fail-closed to `ask_to_change` if all fail) |
| `AI_MODEL_DISPLAY_NAME` | _(auto)_ | Optional badge override (defaults: `Bison 1`, `Liquid D1.3 Ultra`, `Jev 1.14`) |
| `AI_TIMEOUT_MS` | `4500` | Per-model Decisions HTTP timeout (ms) |
| `MIN_MODERATION_HOLD_MS` | `1500` | Minimum phone waiting-card hold window (ms) |
| `MODERATION_BATCH_SIZE` | `5` | Flush moderation queue immediately every N items (1 student per request in parallel) |
| `MODERATION_FLUSH_MS` | `1500` | Max queue wait before flushing partial batch (ms) |
| `DEFAULT_REDIRECT_URL` | `""` | Default post-show URL included in `shows_over` when presenter doesn't supply one |

---

## Presenter Controls (`core/stage.js`)

The desktop OS (`index.html`) ships completely offline-safe (`file://`) and creates **zero** WebSockets or overlays until activated.

### Secret Hotkeys

| Hotkey | Action |
| --- | --- |
| `Alt+Shift+Q` | Toggle live QR Join overlay (auto-connects Stage Mode; opens Setup modal if no server URL is configured) |
| `Alt+Shift+R` | Trigger **Reveal** (`stage_reveal` / `stage:reveal`) for the active app |
| `Alt+Shift+O` | Trigger **Show's Over** (`shows_over`) — shows goodbye & optional redirect link on phones without closing sockets |
| `Alt+Shift+K` | Trigger **Silent Kill-Switch** (`kill_switch`) — closes all phone sockets (`4000`), resets room to `idle`, emits `stage:status { active: false, connectedCount: 0 }`, and shuts down Stage Mode locally |
| `Alt+Shift+C` | Toggle Stage Live Setup modal (Server WebSocket URL, Admin Token, Join URL, Redirect URL) |
| `Esc` | Close the QR overlay or Setup modal without ending the Stage session |

### `?stage=` Query Parameters

Pre-configure the presenter laptop by appending query parameters to `index.html`:

- `?stage=<wsUrl>` — Stage Live WebSocket URL (e.g., `?stage=wss://santa-stage.workers.dev/ws` or `ws://127.0.0.1:8787/ws`; also accepts `https://`, `http://`, or `host:port`, and extracts an embedded `&token=` if present).
- `?stageToken=<token>` — Presenter `STAGE_ADMIN_TOKEN` (overrides any token inside `?stage=`).
- `?stageJoin=<url>` — Optional phone join URL for the QR code if hosted on a different URL than the Worker origin.
- `?stageRedirect=<url>` — Optional post-show redirect URL sent when pressing `Alt+Shift+O`.

Example:

```text
index.html?desk=3d&stage=wss://santa-stage.workers.dev/ws&stageToken=YOUR_TOKEN
```

---

## Post-Show Wishlist Exports & Health

All approved wishes remain persisted in SQLite (`StageRoomDO`) after the assembly ends (even after `kill_switch`) and can be exported via HTTP:

- **`GET /api/wishes`** — Returns JSON `{ wishes: [...], count, generatedAt }` sorted by tier (`gold` -> `silver` -> `bronze`) and recency.
- **`GET /api/wishes.js`** — Returns an XSS-escaped classic `<script>` defining `window.__NOEL_STAGE_WISHES = [...];` so the static `file://` site can embed saved assembly wishes offline via `<script src="wishes.js"></script>`.
- **`GET /api/health`** — Returns `{ ok, active, activeAppId, phase, connectedCount, presenterCount, wishCount, candyUserCount, modelDisplayName }`.

## Wonderville foyer (`role=foyer`)

The desk laptops in the foyer (and anyone playing the site at home) connect to `/ws?role=foyer&deviceId=<id>`.
No token: they are public like phones, but a shared foyer laptop is never device-banned; bad names and wishes are
just refused. See `src/foyer.js`.

| Client message | What it does | Reply |
| --- | --- | --- |
| `visitor_sign_in { requestId, username, pin? }` | New names go through the AI moderator once. An optional 4-digit PIN (PBKDF2-hashed with a per-name salt, 5 wrong tries lock the name for 10 minutes) locks the name so it can be reclaimed on another laptop or at home. | `moderation_pending` (new names), then `visitor_result { ok, token, name, hasPin, wish? }` or `{ ok: false, code }` |
| `visitor_resume { token }` / `visitor_sign_out { token }` | Pick a session back up after a reload, or end it. | `visitor_result` / `visitor_signed_out` |
| `foyer_wish { requestId, token, text, city, lat?, lon? }` | One wish per visitor (3 edits, 15 s apart), moderated like phone wishes and stored with them, so `/api/wishes` and the projector (`stage:wish`) see it too. | `moderation_pending`, then `foyer_wish_result` |
| `wolf_score { token, worth, ret? }` | The visitor's best Claus Street net worth for the day (America/Vancouver). | `wolf_result { ok, improved, rank, board }` |

Server pushes to every foyer socket: `foyer_welcome { day, shield, board, wishes, modelDisplayName, minHoldMs }`
on connect, then `foyer_wish`, `foyer_board` and `foyer_shield { screened, allowed, blocked, lastLatencyMs,
avgLatencyMs, model }` (every moderation, phones included) as they happen. Wishes sent to foyer screens carry no
device ids.
