# Claus Street — Build Plan (Phase 1: the Judge Floor)

Spec: [2026-12-06-claus-street-stock-market-design.md](../specs/2026-12-06-claus-street-stock-market-design.md)
Branch: `app/claus-street` (off `main`)

## Scope of this phase

The full offline trading floor a judge sees on Tuesday, polished:

- 6 tickers, instant-fill liquidity pool, 2-second candles, pre-market history so the chart is full on frame one
- 10 North Pole bot traders with distinct personalities, plus occasional crowd stampedes
- Hero chart (KLineChart, vendored) with Candles / Area / Bars, EMA, BOLL, VWAP, VOL, RSI, MACD, trendline, Fib, zoom
- Judge Trade Dock: shares (25% / 50% / ALL IN) and 20-second CALL / PUT options at 2x / 5x / 10x with Cash Out
- Watchlist with sparklines, live leaderboard (Wolves + Bagholders), player-generated news wire
- Bell-to-bell 5-minute session: power hour, closing bell, Market Close Summary, New Session / Free Trade
- Procedural brass bell, fill ticks, whale ping, liquidation buzzer (shared mixer, mutable)
- `replay-data.js` ships as `null`, so no Replay UI appears

## Later phases (not in this PR)

- Phone brokerage (`remote.js`), Stage Live events, `?devcrowd=1` simulator — on `stage-live`
- Assembly Replay (watch / scrub / trade against the gym)

## Build order

1. `vendor/klinecharts/` (v10.1.1 UMD + Apache-2.0 license)
2. `data.js` — tickers, emblems, bot personas, headline copy
3. `engine.js` — pure market engine (no DOM)
4. `bots.js` — the bot floor
5. `chart.js` — KLineChart wrapper themed from `ctx.token`
6. `audio.js` — procedural cues on `ctx.audio`
7. `app.js` + `app.css` — the floor UI
8. Manifest slot, browser check on `file://` and `?desk=3d`, then `npm run check -- --app claus-street`
