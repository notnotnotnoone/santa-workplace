# Claus Street (North Pole Stock Exchange) — Design Spec

**Date:** 2026-12-06
**App ID:** `claus-street`
**Title:** `Claus Street` *(subtitle: North Pole Stock Exchange · NPSE)*
**Desk Object:** `quote-terminal` (`kind: 'app'`) — a chunky brass-and-walnut Wall Street quote terminal with a miniature brass opening bell beside it on Santa's 3D Desk.
**Targets:**
- **Offline Judge Mode (`main`):** 100% offline, zero-network full-screen trading floor playable on double-clicked `index.html` (`file://`) and `?desk=3d` against 10 named North Pole bot traders.
- **Stage Live Assembly Mode (`stage-live`):** 300–400 high school students trading live against each other on their phones over school Wi-Fi during a 5-minute assembly event via `docs/stage-live-plan.md`'s Shared Plug, with bots completely disabled so 100% of price action and breaking news is player-generated.

---

## 1. Product Vision & The 5-Second Wow

### Core Concept
A crisp, authentic, deadpan-funny **North Pole Stock Exchange** that connects Santa's Workplace into one shared economy. Six liquid tickers — **3 companies from Santa's Desk + 3 Christmas commodities** — trade live with instant execution, real supply-and-demand price impact, crowd-generated breaking news, and a live leaderboard crowning both the **Top Wolves** and **Biggest Bagholders**.

- **Beginner-proof on frame one:** Anyone who has never traded a stock opens the screen and sees one live chart, their cash/profit, quick size pills (`25%` · `50%` · `ALL IN`), and two big buttons (**BUY** / **SELL**).
- **Finance-bro paradise one tap away:** Toggle **`PRO`** mode for real technical analysis (Candlesticks, SMA/EMA, Bollinger Bands, VWAP, Volume, RSI, MACD, interactive trendlines & Fibonacci retracements) plus **20-second leveraged Options** (`CALL ↑` / `PUT ↓` at `2x` · `5x` · `10x` with live P&L, Cash Out Early, and public liquidation roasts).
- **Zero fake crashes in live mode:** Every price spike, WallStreetBets-style squeeze, crash, whale alert, and liquidation headline comes directly from real player trades.

### The 5-Second Wow
On launch (no splash screen, no "click to enter"), the giant obsidian-and-brass trading floor is immediately alive at 60fps: candlesticks ticking, live buy/sell pressure bar breathing, the 6-ticker watchlist flashing emerald/crimson deltas, and a rolling news wire announcing live trades. The judge's built-in Trade Dock (offline) is ready for an instant one-click Buy or 10x Carrot Call.

---

## 2. The 6 Tickers (Shared Desk Economy)

Six tickers maximize both **WallStreetBets-style crowd squeeze liquidity** (~60 traders per ticker normally, 150+ during a gym squeeze) and **zero-scroll phone ergonomics** (clean 2×3 tap grid):

| Ticker | Name | Category | Base Price | Lore / Desk Tie-In |
| --- | --- | --- | --- | --- |
| `CLAUS` | Claus | Company | `$142.00` | Flagship North Pole luxury hardware empire (direct tie-in to `apps/storefront`). |
| `ELFD` | Elfdeed | Company | `$68.50` | North Pole recruiting & labor monopoly (direct tie-in to `apps/job-board`). |
| `SLGH` | Sleigh Air | Company | `$94.00` | Overnight global aviation & logistics (ties into `apps/santa-tracker`). |
| `CRRT` | Carrots | Commodity | `$18.40` | Reindeer fuel futures; perennial squeeze target. |
| `WRAP` | Wrapping Paper | Commodity | `$12.80` | Seasonal packaging futures; meme-grade volatility. |
| `COAL` | Lump Coal | Commodity | `$31.20` | Naughty-list energy futures; classic panic/doom hedge. |

---

## 3. Visual Direction & Hard Compliance Rules

### Aesthetic ("Inside the Brass Quote Terminal")
- **Palette (defined ONCE at the top of `apps/claus-street/app.css` on `.app-claus-street`):**
  - Deep obsidian terminal surface (`--cs-bg`), recessed slate-black chart wells (`--cs-panel`), hairline etched borders (`--cs-line`), warm brushed brass headers & bell accents (`--cs-brass`), crisp off-white numbers (`--cs-ink`), muted tabular labels (`--cs-muted`), electric emerald gains (`--cs-up`), vivid crimson losses (`--cs-down`), and amber power-hour/liquidation warning (`--cs-warn`).
- **Typography:** Tabular lining numerals (`font-variant-numeric: tabular-nums`) everywhere prices, percentages, and P&L tick so numbers never jitter horizontally. Back-row projector scale for the Spotlight price (`clamp(2rem, 3.6vw, 3.8rem)`), % delta pill, and leaderboard rows.
- **Zero slop:** Zero raw emoji anywhere in the UI (crisp custom inline SVGs for ticker emblems, directional arrows, whale icon, bell icon, and geometric trader avatars). Zero purple-gradient backgrounds. No generic SaaS card-soup — hairline-divided Bloomberg/TradingView grid panes that fill 100% of `root` via `ctx.onResize`.
- **CSS & Lifecycle Laws:**
  - All selectors strictly scoped under `.app-claus-street` (desktop) and `.cs-remote` (phone remote).
  - Raw colour literals appear **only** inside the top custom-property palette block; canvas/chart overlays read colours via `ctx.token('--cs-...')`.
  - Classic `<script>` files only (no `import`/`export`, no `fetch`, no CDNs, no remote fonts).
  - Escape key: closes an open Pro drawing/help popover with `e.preventDefault()` if open; otherwise lets the 3D Desk put the app down naturally.

### Open-Source Charting Engine (Offline Vendored)
- **Primary Chart Library: `KLineChart` (Apache 2.0, `https://github.com/klinecharts/KLineChart`)**
  - Saved locally as a classic UMD build in `vendor/klinecharts/klinecharts.min.js` alongside its `LICENSE`.
  - Zero runtime dependencies, 60fps HTML5 Canvas, works identically on `file://` and mobile touchscreens.
  - Provides **out-of-the-box TradingView Pro features** for both the big screen and mobile Pro mode:
    - Chart styles: **Candlesticks**, **Area/Line**, **OHLC Bars**
    - Built-in technical indicators: **MA / EMA**, **BOLL (Bollinger Bands)**, **VOL (Volume Histogram)**, **RSI**, **MACD**, plus custom **VWAP** registered cleanly via `klinecharts.registerIndicator(...)` in `chart.js`
    - Built-in interactive overlays/drawings: **Price Line** (used for live trader Average Entry Price), **Trendline / Ray**, **Horizontal Support/Resistance**, **Fibonacci Retracement**
    - Built-in **Crosshair + OHLCV readout**, smooth mouse-wheel/pinch zoom and drag-pan.
- **Visual Layout Reference:** Inspired by **TradingView** and **OpenCharts** (`dylanpersonguy/OpenCharts`) — dark trading workspace, left/top compact analysis toolbar, uncluttered hero chart, right-hand live watchlist & leaderboard rail, bottom breaking-news tape.
- **Fallback Option:** If mobile bundle budget ever calls for an even smaller footprint, `TradingView Lightweight Charts` (Apache 2.0 standalone UMD, ~45 KB) can render the minimal mobile chart while keeping `KLineChart` on desktop — however, shipping one shared `vendor/klinecharts/klinecharts.min.js` guarantees zero visual mismatch and full Pro indicators on both screens.

---

## 4. Market Mechanics & Crowd Physics

### 4.1 Instant-Fill Automated Market Pool (Zero Stuck Orders)
Instead of a traditional limit-order book (where students get stranded waiting for a counterparty during a 5-minute assembly), every Buy and Sell executes **instantly** against an Automated Liquidity Pool per ticker:

- Each ticker maintains a virtual liquidity depth `L` (scaled dynamically to active trader count `N`: `L = baseDepth * max(1, N / 12)` so 1 judge offline AND 400 students live produce exciting ~2%–18% swings per wave without hitting `$0` or `Infinity`).
- **Buy order** of notional value `V`:
  - Executes instantaneously at current price `P` (with tiny slippage `0.15%` on mega-orders to prevent infinite tap-scalping exploits).
  - Applies upward price impact: `deltaPct = +k * (V / L)`, clamped per single order (`max +4.5%`) so one troll cannot teleport a stock 1000%, while 40 students piling in together genuinely launch a `+60%` WallStreetBets squeeze!
- **Sell order** of notional value `V`:
  - Credits cash instantaneously.
  - Applies downward price impact: `deltaPct = -k * (V / L)`, floored safely at `$0.50` minimum price (stocks never go negative or `NaN`).
- **Gentle Elastic Drift (Idle Stability Only):** No scripted crashes or random fake dumps in live mode. When a ticker has zero volume for several seconds, only a microscopic micro-tick (`±0.05%`) keeps candles printing cleanly on the 2-second candle cadence so the chart stays readable.
- **Candle Aggregation:** Trades aggregate into **2-second OHLCV candles** (yielding ~150 crisp candles over a 5-minute session — fast enough that every gym scream paints a live towering green or red bar immediately!).

### 4.2 Shares & 20-Second Leveraged Options (`CALL` / `PUT`)
- **Starting Capital:** Every participant starts each session with **`$10,000.00`** cash.
- **Shares (`TRADE` tab — Beginner Default):**
  - Instant **BUY** (`25%`, `50%`, `ALL IN` of available cash) and **SELL** (`25%`, `50%`, `ALL IN` of held shares).
  - Tracks weighted **Average Entry Price** per ticker so the chart draws a crisp dashed **Entry Line** and shows live unrealized P&L (`+$420 / +14.2%`).
- **Options (`OPTIONS` tab — Finance-Bro Mode):**
  - Choose direction: **`CALL (BET UP)`** or **`PUT (BET DOWN)`**.
  - Choose stake (`$500`, `$1,500`, `25%`, `50%`, `ALL IN`) and leverage (**`2x` · `5x` · `10x`**).
  - Duration: **20-second live contract** with a ticking progress ring and live unrealized payout.
  - **Market impact:** Opening a `CALL` injects a scaled fraction (`0.4x`) of leveraged notional buy pressure into the pool (simulating dealer delta-hedging!); opening a `PUT` injects sell pressure.
  - **Payout formula:**
    - `movePct = (currentPrice - entryPrice) / entryPrice` (inverted for `PUT`).
    - `pnl = stake * leverage * movePct`.
    - **Liquidation:** If `pnl <= -0.95 * stake`, the contract immediately **liquidates** (`payout = $0`), plays a punchy bust cue on the trader's phone, and emits a **Liquidation Alert** to the big-screen news wire if `stake >= $1,000`.
    - **Cash Out Early / Expiry:** Trader can tap **CASH OUT** at any second before 20s to lock in `max(0, stake + pnl)`, or let it auto-settle at 0s (with a safety cap of `8x` stake on extreme single-contract spikes to keep leaderboard competition tight).
  - Max **2 simultaneous active options** per trader to keep mobile UI uncluttered and prevent spam exploits.

### 4.3 100% Player-Generated Breaking News Wire
Zero canned random market crashes in Stage Mode. Every headline on the bottom ticker wire is generated automatically from real trade telemetry:
1. **WHALE ALERT:** Single buy/sell exceeding `$4,000` (or `>= 40%` of trader's net worth) — e.g., *"WHALE ALERT: @maya just dropped $8,400 into CARROTS (`CRRT`)"*.
2. **SQUEEZE / STAMPEDE:** 10+ distinct traders buying the same ticker within 6 seconds (offline: 3+ bots/judge) — e.g., *"CARROT SQUEEZE: 44 traders piling into `CRRT` (+18.4%)"*.
3. **PANIC DUMP:** Rapid sell wave dropping a ticker `>= 7%` in 6 seconds — e.g., *"SELL-OFF: `WRAP` plunges -11.2% as traders stampede for the exits"*.
4. **LIQUIDATION ROAST:** Any `5x` or `10x` option liquidation with stake `>= $1,000` — e.g., *"LIQUIDATED: @tyler just vaporized $4,200 on 10x `WRAP` CALLS"*.
5. **GRADE TAKEOVER (Stage Mode):** When one grade (9 / 10 / 11 / 12 / Staff) holds `>= 55%` of total open shares in a ticker — e.g., *"GRADE 11 NOW CONTROLS 64% OF ALL CARROTS"*.
6. **NEW LEADER:** When `#1` on the leaderboard changes hands — e.g., *"NEW WOLF OF CLAUS STREET: @devon takes #1 at $19,420 (+94.2%)"*.

Rate-limited to at most 1 headline push every 2.5 seconds (prioritizing Liquidations & Squeezes) so 400 simultaneous trades never turn the news wire into unreadable blur.

### 4.4 The 5-Minute Bell-to-Bell Session Arc
1. **Lobby / Pre-Market (Stage Mode only before start):** Big screen displays live tickers at opening prices + live connected trader count; presenter triggers Opening Bell (via `stage:reveal` hotkey or start button). *(In Offline Judge Mode, the floor is already open immediately on load — zero click-to-enter splash!)*
2. **0:00 – 4:00 · Open Trading Floor:** Full trading, dynamic auto-spotlight (automatically switches the hero chart to the ticker with highest 10-second volatility/volume, with a 10-second minimum dwell time so it never flickers; presenter can click any ticker in the watchlist to pin/lock it, and click `AUTO` to resume auto-spotlight).
3. **4:00 – 5:00 · FINAL MINUTE POWER HOUR:** Top clock bar shifts to pulsing brass-amber, subtle tension chime via `ctx.audio`, leaderboard updates highlight the razor-thin gap between `#1`, `#2`, and `#3`.
4. **5:00 · Closing Bell Freeze:** Brass bell chime via `ctx.audio`, all open options auto-settle at closing prices, trading locks, and a crisp **Market Close Summary** overlay displays:
   - **#1 Wolf of Claus Street** (avatar, handle, final net worth & `%` gain)
   - **Biggest Bagholder** (most tragic loss — comedic highlight)
   - **Wildest Mover Stock** (highest peak-to-trough swing)
   - **Richest Grade** (average return across Grades 9 / 10 / 11 / 12 / Staff in Stage Mode)
   - Clean **"Ring Opening Bell (New Session)"** button (and **Free Trade** toggle for offline judges who want to keep experimenting without a timer).

---

## 5. Desktop Projector UI vs. Mobile Brokerage UI

### 5.1 Giant Projector / Laptop Layout (`apps/claus-street/app.js` + `app.css`)
- **Top Status Ribbon (`44px`):** `NPSE · CLAUS STREET` wordmark, live session timer (`03:42` / `POWER HOUR` / `FREE TRADE`), active trader counter (`10 Elf Desks` offline → `384 Live Traders` in Stage Mode), Spotlight mode toggle (`AUTO` / `LOCKED`), and sound mute toggle.
- **Main Stage Split (Responsive `ctx.onResize` grid):**
  - **Left / Center (~70% width):**
    - **Spotlight Header:** Ticker emblem SVG, Name, huge live price, green/red `%` change, 24s Volume, and **Buy/Sell Crowd Pressure Bar**.
    - **Pro Analysis Toolbar (compact 1-row strip):** Chart type (`Candles` · `Area` · `Bars`), Indicators (`EMA` · `BOLL` · `VWAP` · `VOL` · `RSI` · `MACD`), Drawing tools (`Trendline` · `Fib` · `Clear`), Timeframe zoom (`1m` · `3m` · `ALL`).
    - **Hero `KLineChart` Canvas:** Full fluid height with live entry-price line (in offline judge mode) and whale/squeeze event badges.
    - **Offline Judge Trade Dock (visible in Offline Mode ONLY; automatically hidden during Stage Mode so the gym projector stays pure spectator TV!):** Compact bottom trading strip letting the judge trade Shares (`25% / 50% / ALL IN`, `BUY / SELL`) and 20s Options (`CALL / PUT`, `2x / 5x / 10x`) + see their live Net Worth, Entry Price, and Active Contracts.
  - **Right Rail (~30% width, min `290px`):**
    - **6-Ticker Watchlist:** All 6 tickers stacked cleanly with mini sparkline, live price, `%` delta, and active spotlight indicator. Clicking any row locks the Hero Chart onto that stock.
    - **Live Leaderboard:** Top 5 **Wolves** + Bottom 3 **Bagholders** (geometric SVG avatar, trader handle, grade badge in Stage Mode, Net Worth & `%` return).
- **Bottom Breaking News Tape (`36px`):** Smooth marquee/toast wire of player-generated alerts.

### 5.2 Student Phone Brokerage App (`apps/claus-street/remote.js` + `remote.css`)
Designed to feel like a sleek, dead-serious mobile brokerage (**Robinhood × TradingView Mobile**) that loads instantly on scan with zero login wall:
- **Top Portfolio Header:** Your Net Worth (`$11,420`), live P&L badge (`+$1,420 · +14.2%`), and live school rank pill (`#14 / 382`).
- **2×3 Ticker Switcher Strip:** One tap switches between `CLAUS`, `ELFD`, `SLGH`, `CRRT`, `WRAP`, `COAL` with live green/red `%` badges (zero horizontal scrolling).
- **Interactive Local Chart Zone:**
  - Powered by the same offline `KLineChart` instance driven purely by the lightweight 1 Hz price snapshot broadcast (zero heavy streaming over Wi-Fi!).
  - Shows live price, green/red delta, and a dashed **Your Avg Buy** price line whenever you hold shares.
  - **One-tap `PRO` Pill** in the chart corner expands a sleek single-row **Finance-Bro Analysis Bar**: toggle `Candles / Line`, `EMA`, `BOLL`, `RSI`, `MACD`, `VOL`, and touch-scrub crosshair OHLCV readout!
- **Two Clean Action Tabs at the Bottom:**
  - **`TRADE` (Default — Beginner-Proof):** Live shares owned + quick size pills (`25%` · `50%` · `ALL IN`) + massive thumb-friendly **BUY** & **SELL** buttons + one-line plain-English hint for first-time buyers.
  - **`OPTIONS` (Finance-Bro Mode):** `CALL (UP)` / `PUT (DOWN)` toggle + leverage selector (`2x` · `5x` · `10x`) + stake pills + active 20-second contract cards with live ticking P&L bar and instant **CASH OUT** button.
- **Slide-Up Holdings Pill:** Compact bar showing all open positions (`CRRT +22%`, `CLAUS -4%`) and an optional one-tap **"Claim Trader Tag"** drawer (validated through Core's batched AI checker if they want their custom handle on the gym projector; otherwise automatically uses a fun North Pole handle like `Frosty Hawk #42` + their geometric avatar).

### 5.3 Post-Show "Assembly Replay" & Trade-Against-the-Gym
After the live school presentation, Claus Street supports **both** the playable offline floor AND an immortalized replay of the real gym session — with zero network calls:
- **Default on load:** Always opens straight into the **Live Offline Floor** (playable immediately against the 10 North Pole elf desks).
- **One-Click Capture on Stage:** At the Closing Bell in Stage Mode (or via `?devcrowd=1`), a discrete presenter export button downloads a compact classic JS file (`replay-data.js` setting `window.CLAUS_STREET_REPLAY = { date, traderCount, candles, headlines, podium, gradeStandings }` — ~20–40 KB total for all 6 tickers' 150 candles + top events).
- **Zero UI Before the Assembly:** `apps/claus-street/replay-data.js` ships empty (`window.CLAUS_STREET_REPLAY = null`) for Tuesday judging, so no Replay button or tab appears for judges.
- **Unlocked After the Assembly:** Dropping the captured `replay-data.js` into the repo unlocks a clean **`ASSEMBLY REPLAY`** mode toggle right in the top status ribbon with two experiences:
  1. **Watch & Scrub:** Play/pause/scrub (`1x` / `2x` / `4x`) through the actual 5-minute gym session, watching the real Carrot squeezes, breaking-news liquidation roasts, and the real school leaderboard unfold in sync.
  2. **Trade Against the Gym:** Hit **"Trade This Replay"** to drop into the real assembly's historical price tape with `$10,000` (using the offline Trade Dock!) and see if you can beat the actual `#1 Wolf of Claus Street` from the assembly!

---

## 6. Architecture, Module Boundaries & Data Flow

Clean isolation inside `apps/claus-street/` so every unit has one clear job and can be reasoned about or tested independently:

| File | Responsibility | Dependencies |
| --- | --- | --- |
| `vendor/klinecharts/klinecharts.min.js` | Offline UMD charting engine (`window.klinecharts`) + Apache-2.0 `LICENSE` | None |
| `apps/claus-street/data.js` | Static definitions: the 6 tickers, base prices, SVG icon paths, offline bot personas, and headline templates | None |
| `apps/claus-street/replay-data.js` | Optional captured assembly session snapshot (`window.CLAUS_STREET_REPLAY = null` before the show; classic JS so zero `fetch` calls ever fire) | None |
| `apps/claus-street/engine.js` | Pure deterministic **Market Engine**: liquidity pool pricing, 2s OHLCV candle builder, share portfolios, 20s leveraged options settlement & liquidation, leaderboard ranking, crowd-event headline detector, and compact Replay export/playback driver | `data.js` only (zero DOM!) |
| `apps/claus-street/bots.js` | Offline **North Pole Bot Floor**: 10 named elf/reindeer traders with distinct personalities (momentum chaser, carrot hoarder, 10x degen intern, value whale) that submit normal orders into `engine.js`. Completely paused/unmounted when Stage Mode is active | `engine.js`, `data.js` |
| `apps/claus-street/chart.js` | Thin wrapper around `window.klinecharts` handling theme binding via `ctx.token`, candle updates, Pro indicator toggles (`EMA`, `BOLL`, `VWAP`, `VOL`, `RSI`, `MACD`), drawing tools, average entry price lines, resize, and clean disposal | `window.klinecharts` |
| `apps/claus-street/audio.js` | Procedural Web Audio cues built strictly on `ctx.audio.context` → `ctx.audio.output`: brass opening/closing bell, crisp trade fill tick, whale bass ping, liquidation buzzer, power-hour tick (respects mute + `ctx.cleanup`) | `ctx.audio` |
| `apps/claus-street/app.js` | Desktop/Projector UI shell registered via `NOEL.registerApp({ id: 'claus-street', mount })`: layout, Watchlist, Leaderboard, News Wire, Auto-Spotlight, Offline Judge Trade Dock, Session Timer, and `?devcrowd=1` simulator drawer | `engine.js`, `bots.js`, `chart.js`, `audio.js`, `data.js` |
| `apps/claus-street/app.css` | All desktop styles scoped strictly under `.app-claus-street`, with raw colour tokens declared once at the top | None |
| `apps/claus-street/remote.js` & `remote.css` | Self-contained Stage Live phone brokerage screen (`window.NOEL_REMOTES['claus-street']`), mountable both inside Core's phone remote shell and inside the local `?devcrowd=1` side-by-side phone preview | `chart.js`, `data.js` |

### Manifest Slot (`core/manifest.js`)
```js
{ id: 'claus-street', title: 'Claus Street', owner: 'daniel', kind: 'app', object: 'quote-terminal', blurb: 'North Pole Stock Exchange: live crowd-driven trading floor for Claus, Elfdeed, Sleigh Air, and holiday commodities.', mobile: false }
```
*(The Desk App stays `mobile: false` by default per `constitution.md §7`, while `apps/claus-street/remote.js` serves the dedicated touch-first Stage Live phone brokerage experience.)*

### Stage Live Shared Plug Contract (`stage-live` branch only, add-only in `core/contract.js`)
> **Branch Safety Boundary:** On `main` (Tuesday offline judging), `apps/claus-street/app.js` checks `Boolean(NOEL.contract && NOEL.contract().events['stage:status'])` before wiring Stage Mode listeners — ensuring **zero `[NOEL]` undeclared-event errors** on `main` while plugging seamlessly into `stage-live` with zero rewrites!

New add-only events declared on `stage-live` (`core/contract.js`):
- **`stage:market-user`** *(Core → App)* — `{ userId: string, username: string, avatar: object, grade?: string }`
  Registers or updates a student trader's display name/avatar/grade (idempotent on reconnect; preserves existing portfolio).
- **`stage:market-order`** *(Core → App)* — `{ userId: string, ticker: string, kind: 'buy'|'sell'|'call'|'put'|'cashout', amountPct?: number, stake?: number, leverage?: 2|5|10, contractId?: string }`
  Executes a validated student trade in `engine.js`.
- **Reuses existing Shared Plug events:**
  - `stage:status` (`{ active, connectedCount }`) — switches instantly between Offline Bot Mode (`active: false`) and Live 100%-Student Stage Mode (`active: true`); silent Kill-Switch restores Offline Mode cleanly.
  - `stage:reveal` (`{ appId }`) — presenter hotkey rings the Opening Bell / resets a fresh 5-minute assembly round.
  - `stage:mode-hint` *(App → Core, 1 Hz throttled)* — `{ appId: 'claus-street', phase: 'lobby'|'open'|'power-hour'|'closed', payload: { secLeft, prices: { CLAUS, ELFD, SLGH, CRRT, WRAP, COAL }, deltas: {...}, spotlight, top5, totalTraders, lastHeadline } }`. Core forwards this tiny ~300-byte snapshot to connected phones so every phone updates its local chart and rank smoothly without saturating school Wi-Fi. *(Individual portfolio confirmation returns on each trader's order response or periodic per-user sync from Core.)*

---

## 7. Reliability, Edge Cases & Anti-Exploit Safeguards

- **400 Simultaneous Taps (Burst Batching):** Incoming `stage:market-order` events during a frame are processed deterministically in `engine.js`, while DOM/chart repaints are throttled to animation frames (`ctx.frame`) and Watchlist/Leaderboard DOM diffs update at max **4 Hz** — guaranteeing silky 60fps on an old laptop.
- **Anti-Spam & Exploit Guards:**
  - `350ms` per-user order cooldown prevents autoclicker exploits.
  - `0.15%` micro-slippage on rapid buy→sell round-trips prevents zero-risk infinite price-pumping loops.
  - `max +4.5% / -4.5%` single-order price clamp + `$0.50` floor + `8x` single-option payout cap prevents broken numbers (`NaN`, `Infinity`, negative cash).
  - Strict validation on all inbound order fields (`ticker` allowlist, finite positive amounts, `leverage ∈ {2, 5, 10}`).
- **Wi-Fi Drop / Reconnect:** Portfolios live by persistent `userId` (device ID) in `engine.js` for the entire session, so a student whose phone disconnects and reloads immediately gets their exact cash, shares, active options, and rank back.
- **Offline Storage:** Judge's best 5-minute offline net worth persists via `ctx.store.get/set('bestNetWorth', 10000)`.
- **Reduced Motion:** When `ctx.env.reducedMotion` is true, disables ticker-tape continuous scrolling (switches to clean static headline banner) and power-hour pulse animations.
- **Audio Cleanup:** Never creates its own `AudioContext`; routes exclusively through `ctx.audio.context` / `ctx.audio.output` and stops/disconnects every oscillator in `ctx.cleanup`.

---

## 8. Testing & Verification Plan

1. **Offline Quality Gate (`main` & `stage-live`):**
   - Double-click `index.html` over `file://` and open `index.html?desk=3d#app=claus-street`.
   - Verify 5-second wow: live candles, ticking prices, working Buy/Sell, working 20s `CALL`/`PUT` at `2x`/`5x`/`10x`, working Pro indicators (`EMA`, `BOLL`, `RSI`, `MACD`, Trendline), working Closing Bell summary, and zero leaks on app close.
   - Run `npm run check -- --app claus-street` — must pass with zero console errors, zero network requests, zero CSS scope/colour violations, zero overflow at laptop & projector sizes, and clean `.check/claus-street-*.png` screenshots.
2. **Hidden Dev Crowd Simulator (`?devcrowd=1` — invisible in normal/judge mode):**
   - Opens a collapsible floating dev drawer with:
     - **Spawn 50 / 150 / 400 simulated student phones**
     - **Trigger "Carrot Squeeze" Raid** (80 phones pile into `CRRT` over 4 seconds)
     - **Trigger "Wrapping Paper Panic Dump" & "10x Liquidation Storm"**
     - **Trigger Opening Bell / Jump to Power Hour (`0:15` left) / Kill-Switch**
     - **Live Side-by-Side Interactive Phone Frame (`390×780`)** mounting the real `apps/claus-street/remote.js` so we can trade on the phone screen and watch the big projector chart move instantaneously at 60fps.
3. **Engine & Replay Unit Checks:** Verify math invariants (no negative cash, no `NaN` prices, exact average entry calculation, exact option liquidation & early cash-out payout, clean bot teardown on `stage:status { active: true }`, and lossless Replay export → Watch/Scrub → Trade-Against-the-Gym round-trip).
