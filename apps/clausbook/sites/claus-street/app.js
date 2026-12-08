/* apps/clausbook/sites/claus-street/app.js: Claus Street (claus-street.np), the North Pole Stock Exchange, a Sleighfari site
 * inside ClausBook (the brass quote terminal on the desk). The walk-up floor: six live
 * tickers trading against twelve elf desks and Auntie Cocoa, Insider Tips that hit YOUR wire before the elves hear
 * them, a TradingView-style hero chart, the Trade Dock (shares and 20-second leveraged options, all on hotkeys), a
 * live leaderboard, a player-generated news wire, and a five-minute bell-to-bell session. Market maths: engine.js.
 * Bots: bots.js. Tips: tips.js. Chart: chart.js. Sound: audio.js. */
(() => {
  const assetBase = new URL('.', document.currentScript.src);
  const FILES = ['data.js', 'engine.js', 'bots.js', 'tips.js', 'chart.js', 'audio.js', 'replay-data.js'];
  const VENDOR = '../../../../vendor/klinecharts/klinecharts.min.js';
  const scripts = new Map();

  function loadScript(file, ready) {
    if (ready && ready()) return Promise.resolve();
    if (!scripts.has(file)) {
      const pending = new Promise((resolve, reject) => {
        const tag = document.createElement('script');
        tag.src = new URL(file, assetBase).href;
        tag.onload = () => { tag.remove(); resolve(); };
        tag.onerror = () => { tag.remove(); reject(new Error(`Missing ${file}`)); };
        document.head.append(tag);
      }).catch(error => { scripts.delete(file); throw error; });
      scripts.set(file, pending);
    }
    return scripts.get(file);
  }

  const loadAll = () => loadScript(VENDOR, () => !!window.klinecharts)
    .then(() => FILES.reduce((chain, f) => chain.then(() => loadScript(f)), Promise.resolve()));

  /* ------------------------------------------------------------------ formatting */

  const money = (v, dp = 2) => (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const signedMoney = (v, dp = 0) => (v >= 0 ? '+' : '-') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const pct = (v, dp = 2) => (v >= 0 ? '+' : '') + (v * 100).toFixed(dp) + '%';
  const shares = v => v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  const compact = v => v >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + Math.round(v);
  const escapeHtml = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const tone = v => (v > 0.00005 ? 'up' : v < -0.00005 ? 'down' : 'flat');

  function mulberry(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  /* A geometric trader avatar from the handle: one of four shapes, one of six colours, a rotation. */
  function avatar(handle, you) {
    const h = hash(handle);
    const shape = h % 4;
    const col = you ? 'you' : String(1 + ((h >>> 3) % 6));
    const rot = ((h >>> 7) % 4) * 15;
    const shapes = [
      '<circle cx="12" cy="12" r="6.5"/>',
      '<path d="M12 4.5 19.5 12 12 19.5 4.5 12z"/>',
      '<path d="M12 4.8 18.6 8.6v6.8L12 19.2l-6.6-3.8V8.6z"/>',
      '<path d="M12 5 19.2 18H4.8z"/>'
    ];
    return `<svg class="cs-avatar" data-av="${col}" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="6"/><g transform="rotate(${rot} 12 12)">${shapes[shape]}</g></svg>`;
  }

  /* ------------------------------------------------------------------ the app */

  CLAUSBOOK.registerSite({
    id: 'claus-street',
    className: 'app-claus-street',
    mount(root, ctx) {
      root.innerHTML = '<div class="cs-boot"><span class="cs-boot-dot"></span>Opening the floor</div>';
      let gone = false;
      ctx.cleanup(() => { gone = true; });
      loadAll().then(() => {
        if (!gone) build(root, ctx);
      }).catch(error => {
        if (gone) return;
        root.innerHTML = '<div class="cs-boot">The quote terminal could not start.</div>';
        console.error('[claus-street]', error);
      });
    }
  });

  function build(root, ctx) {
    const D = window.CLAUS_STREET_DATA;
    const IDS = D.TICKERS.map(t => t.id);
    const DEF = Object.fromEntries(D.TICKERS.map(t => [t.id, t]));
    const icon = (name, cls) => `<svg class="cs-ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${D.ICONS[name]}</svg>`;
    const emblem = (id, cls) => `<svg class="cs-emblem ${cls || ''}" data-t="${id}" viewBox="0 0 24 24" aria-hidden="true">${D.EMBLEMS[id]}</svg>`;
    const reduced = !!(ctx.env && ctx.env.reducedMotion);

    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const rng = mulberry(seed);
    const epoch = Math.floor(Date.now() / 2000) * 2000;
    // depthScale 1.8: the elves' everyday orders ripple instead of rip, so the big moves come from Insider Tips.
    const engine = window.ClausStreetEngine.create({ data: D, rng, epoch, depthScale: 1.8 });
    engine.addTrader({ id: D.YOU.id, name: D.YOU.name, handle: D.YOU.handle, desk: D.YOU.desk });
    const bots = window.ClausStreetBots.create(engine, D, rng);
    ctx.cleanup(() => bots.dispose());
    const tips = window.ClausStreetTips.create(engine, bots, D, rng, {
      bag: ctx.store.get('tipBag', null),
      save: bag => ctx.store.set('tipBag', bag)
    });

    const sound = window.ClausStreetAudio.create(ctx, ctx.store.get('muted', false));
    ctx.cleanup(() => sound.dispose());
    // Browsers keep sound locked until the visitor interacts, so the mixer is only touched after a gesture.
    const arm = () => sound.arm();
    ctx.on(root, 'pointerdown', arm);
    ctx.on(window, 'keydown', arm);

    const ui = {
      spot: 'CRRT', auto: true, lastSwitch: 0,
      tab: 'trade', size: 0.5, slev: 1, dir: 'call', lev: 5, stake: 1500,
      pro: false, type: 'candle', zoom: '3m', drawing: null,
      best: ctx.store.get('bestNetWorth', D.START_CASH),
      tipsSeen: 0, tipsRight: 0, tipSecond: -1
    };

    root.innerHTML = `
      <div class="cs-floor">
        <header class="cs-ribbon">
          <div class="cs-brand">
            ${icon('bell', 'cs-brand-bell')}
            <span class="cs-brand-mark">${D.COPY.wordmark}</span>
            <span class="cs-brand-name">${D.COPY.title}</span>
            <span class="cs-brand-sub">${D.COPY.subtitle}</span>
          </div>
          <div class="cs-clock" data-clock>
            <span class="cs-clock-label" data-clock-label>SESSION 1 · OPEN</span>
            <span class="cs-clock-time" data-clock-time>05:00</span>
            <span class="cs-clock-bar"><span data-clock-bar></span></span>
          </div>
          <div class="cs-ribbon-right">
            <span class="cs-traders">${icon('people')}<b data-traders>10</b> ${D.COPY.tradersLabel}</span>
            <button class="cs-chip" data-auto type="button" title="Spotlight follows the busiest ticker">${icon('auto')}<span>AUTO</span></button>
            <button class="cs-chip cs-chip-icon" data-mute type="button" aria-label="Sound"></button>
          </div>
        </header>

        <main class="cs-stage">
          <section class="cs-main">
            <div class="cs-spot">
              <div class="cs-spot-id">
                <span class="cs-spot-emblem" data-spot-emblem></span>
                <div>
                  <p class="cs-spot-name"><span data-spot-name></span> <span class="cs-spot-ticker" data-spot-ticker></span></p>
                  <p class="cs-spot-note" data-spot-note></p>
                </div>
              </div>
              <div class="cs-spot-price">
                <span class="cs-price" data-spot-price>$0.00</span>
                <span class="cs-delta" data-spot-delta></span>
              </div>
              <dl class="cs-spot-stats">
                <div><dt>Open</dt><dd data-stat="open"></dd></div>
                <div><dt>High</dt><dd data-stat="hi"></dd></div>
                <div><dt>Low</dt><dd data-stat="lo"></dd></div>
                <div><dt>Vol 24s</dt><dd data-stat="vol"></dd></div>
              </dl>
              <div class="cs-pressure" aria-label="Crowd pressure">
                <div class="cs-pressure-labels"><span>BUY <b data-buy>50%</b></span><span><b data-sell>50%</b> SELL</span></div>
                <div class="cs-pressure-bar"><span data-pressure></span></div>
              </div>
            </div>

            <div class="cs-tools" role="toolbar" aria-label="Chart tools">
              <div class="cs-seg" data-group="type">
                <button type="button" data-type="candle" class="is-on">Candles</button>
                <button type="button" data-type="area">Area</button>
                <button type="button" data-type="ohlc">Bars</button>
              </div>
              <div class="cs-seg" data-group="zoom">
                <button type="button" data-zoom="1m">1m</button>
                <button type="button" data-zoom="3m" class="is-on">3m</button>
                <button type="button" data-zoom="all">ALL</button>
              </div>
              <button type="button" class="cs-pro" data-pro aria-pressed="false">PRO</button>
              <div class="cs-pro-tools" data-pro-tools>
                <div class="cs-seg" data-group="ind">
                  ${['EMA', 'BOLL', 'VWAP', 'VOL', 'RSI', 'MACD'].map(n => `<button type="button" data-ind="${n}">${n}</button>`).join('')}
                </div>
                <div class="cs-seg" data-group="draw">
                  <button type="button" data-draw="segment" title="Trendline: click two points">${icon('trend')}<span>Trend</span></button>
                  <button type="button" data-draw="fibonacciLine" title="Fibonacci: click two points">${icon('fib')}<span>Fib</span></button>
                  <button type="button" data-clear title="Clear drawings">${icon('clear')}</button>
                </div>
              </div>
              <span class="cs-tools-hint" data-draw-hint hidden>Click two points on the chart · Esc to cancel</span>
            </div>

            <div class="cs-chart-well" data-well>
              <div class="cs-chart" data-chart></div>
              <div class="cs-spot-flash" data-flash hidden></div>
              <div class="cs-tip" data-tip hidden aria-live="polite">
                <div class="cs-tip-head">
                  <span class="cs-tip-badge">${icon('signal')}<span>Insider Tip</span></span>
                  <span class="cs-tip-tag" data-tip-tag></span>
                  <span class="cs-tip-src" data-tip-src></span>
                  <span class="cs-tip-only" data-tip-only>Only your desk has this</span>
                </div>
                <p class="cs-tip-text" data-tip-text></p>
                <div class="cs-tip-foot" data-tip-foot>
                  <span class="cs-tip-bar"><span data-tip-bar></span></span>
                  <span class="cs-tip-count" data-tip-count></span>
                </div>
                <div class="cs-tip-result" data-tip-result hidden></div>
                <p class="cs-tip-help" data-tip-help hidden>Which ticker is it about? Press <kbd>1</kbd>&ndash;<kbd>6</kbd> to pick it, then <kbd>C</kbd> to bet up or <kbd>P</kbd> to bet down.</p>
              </div>
              <div class="cs-toasts" data-toasts aria-live="polite"></div>
            </div>

            <section class="cs-dock" data-dock>
              <div class="cs-wallet">
                <p class="cs-label">Net worth</p>
                <p class="cs-worth" data-worth>$10,000.00</p>
                <p class="cs-pnl" data-pnl>+$0 · +0.00%</p>
                <p class="cs-wallet-row"><span>Cash <b data-cash></b></span><span>Rank <b data-rank></b></span><span>Best <b data-best></b></span></p>
              </div>

              <div class="cs-ticket">
                <p class="cs-keys" aria-label="Keyboard shortcuts"><span><kbd>1</kbd>&ndash;<kbd>6</kbd> ticker</span><span><kbd>B</kbd> buy / cover</span><span><kbd>S</kbd> sell / short</span><span><kbd>L</kbd> leverage</span><span><kbd>X</kbd> close</span><span><kbd>C</kbd><kbd>P</kbd> call / put</span></p>
                <div class="cs-tabs" role="tablist">
                  <button type="button" role="tab" data-tab="trade" class="is-on">Trade</button>
                  <button type="button" role="tab" data-tab="options">Options <span class="cs-tab-tag">20s</span></button>
                </div>

                <div class="cs-pane" data-pane="trade">
                  <p class="cs-position" data-position></p>
                  <div class="cs-row cs-lev-row">
                    <span class="cs-lev-k">Leverage <kbd>L</kbd></span>
                    <div class="cs-seg cs-slev" data-group="slev">
                      <button type="button" data-slev="1" class="is-on">1x</button>
                      <button type="button" data-slev="2">2x</button>
                      <button type="button" data-slev="5">5x</button>
                      <button type="button" data-slev="10">10x</button>
                    </div>
                    <span class="cs-lev-note" data-lev-note></span>
                  </div>
                  <div class="cs-row">
                    <div class="cs-seg cs-sizes" data-group="size">
                      <button type="button" data-size="0.25">25%</button>
                      <button type="button" data-size="0.5" class="is-on">50%</button>
                      <button type="button" data-size="1">ALL IN</button>
                    </div>
                    <button type="button" class="cs-go cs-buy" data-buy-btn><span class="cs-go-main"><span data-buy-word>BUY</span> <span data-t-label></span></span><span class="cs-go-sub" data-buy-sub></span><kbd>B</kbd></button>
                    <button type="button" class="cs-go cs-sell" data-sell-btn><span class="cs-go-main"><span data-sell-word>SHORT</span> <span data-t-label></span></span><span class="cs-go-sub" data-sell-sub></span><kbd>S</kbd></button>
                  </div>
                </div>

                <div class="cs-pane" data-pane="options" hidden>
                  <div class="cs-row cs-row-wrap">
                    <div class="cs-seg cs-dir" data-group="dir">
                      <button type="button" data-dir="call" class="is-on is-up">${icon('up')}CALL<kbd>C</kbd></button>
                      <button type="button" data-dir="put" class="is-down">${icon('down')}PUT<kbd>P</kbd></button>
                    </div>
                    <div class="cs-seg" data-group="lev">
                      <button type="button" data-lev="2">2x</button>
                      <button type="button" data-lev="5" class="is-on">5x</button>
                      <button type="button" data-lev="10">10x</button>
                    </div>
                    <div class="cs-seg" data-group="stake">
                      <button type="button" data-stake="500">$500</button>
                      <button type="button" data-stake="1500" class="is-on">$1,500</button>
                      <button type="button" data-stake="0.25">25%</button>
                      <button type="button" data-stake="0.5">50%</button>
                      <button type="button" data-stake="1">ALL IN</button>
                    </div>
                  </div>
                  <div class="cs-row">
                    <button type="button" class="cs-go cs-open" data-open-btn><span class="cs-go-main" data-open-label></span><span class="cs-go-sub" data-open-sub></span><kbd>O</kbd></button>
                  </div>
                </div>
              </div>

              <div class="cs-contracts" data-contracts></div>
            </section>
          </section>

          <aside class="cs-rail">
            <section class="cs-watch">
              <h2 class="cs-rail-title">Watchlist <span data-spot-mode>AUTO SPOTLIGHT</span></h2>
              <ol class="cs-watch-list" data-watch>
                ${IDS.map((id, i) => `
                  <li><button type="button" class="cs-watch-row" data-row="${id}" title="Press ${i + 1}">
                    ${emblem(id)}
                    <span class="cs-watch-id"><b>${id}<kbd>${i + 1}</kbd></b><span>${escapeHtml(DEF[id].name)}</span></span>
                    <svg class="cs-spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path data-spark-fill></path><polyline data-spark></polyline></svg>
                    <span class="cs-watch-num"><b data-price></b><span class="cs-pill" data-change></span></span>
                  </button></li>`).join('')}
              </ol>
            </section>
            <section class="cs-board">
              <h2 class="cs-rail-title">Top Wolves</h2>
              <ol class="cs-board-list" data-wolves></ol>
              <h2 class="cs-rail-title cs-rail-title-down">Biggest Bagholders</h2>
              <ol class="cs-board-list" data-bags></ol>
              <ol class="cs-board-list cs-board-you" data-you-row></ol>
            </section>
          </aside>
        </main>

        <footer class="cs-tape">
          <span class="cs-tape-label">${icon('bell')}NPSE WIRE</span>
          <div class="cs-tape-track" data-tape aria-live="polite"></div>
        </footer>

        <div class="cs-summary" data-summary hidden>
          <div class="cs-summary-card" role="dialog" aria-labelledby="cs-summary-title">
            <div class="cs-summary-main">
              <p class="cs-summary-kicker">${icon('bell')}${D.COPY.subtitle}</p>
              <h2 id="cs-summary-title" class="cs-summary-title">${D.COPY.summaryTitle}</h2>
              <div class="cs-summary-grid" data-summary-grid></div>
              <p class="cs-summary-you" data-summary-you></p>
              <div class="cs-summary-actions">
                <button type="button" class="cs-go cs-bell-btn" data-new-session>${icon('bell')}<span class="cs-go-main">${D.COPY.newSession}</span></button>
                <button type="button" class="cs-chip cs-free-btn" data-free>${D.COPY.keepTrading}</button>
              </div>
            </div>
            <aside class="cs-wolf" aria-label="Wolf of Wonderville, today's board">
              <p class="cs-wolf-kicker">${icon('crown')}<span>Wolf of Wonderville</span><i class="cs-wolf-live" data-wolf-live>Live</i></p>
              <p class="cs-wolf-sub" data-wolf-sub></p>
              <ol class="cs-wolf-list" data-wolf-list></ol>
              <div class="cs-wolf-you" data-wolf-you></div>
            </aside>
          </div>
        </div>
      </div>`;

    const $ = sel => root.querySelector(sel);
    const $$ = sel => Array.from(root.querySelectorAll(sel));
    const el = {
      floor: $('.cs-floor'), clock: $('[data-clock]'), clockLabel: $('[data-clock-label]'), clockTime: $('[data-clock-time]'), clockBar: $('[data-clock-bar]'),
      traders: $('[data-traders]'), auto: $('[data-auto]'), mute: $('[data-mute]'),
      spotEmblem: $('[data-spot-emblem]'), spotName: $('[data-spot-name]'), spotTicker: $('[data-spot-ticker]'), spotNote: $('[data-spot-note]'),
      price: $('[data-spot-price]'), delta: $('[data-spot-delta]'), flash: $('[data-flash]'),
      stat: Object.fromEntries($$('[data-stat]').map(n => [n.dataset.stat, n])),
      buyPct: $('[data-buy]'), sellPct: $('[data-sell]'), pressure: $('[data-pressure]'),
      chart: $('[data-chart]'), pro: $('[data-pro]'), proTools: $('[data-pro-tools]'), drawHint: $('[data-draw-hint]'),
      worth: $('[data-worth]'), pnl: $('[data-pnl]'), cash: $('[data-cash]'), rank: $('[data-rank]'), best: $('[data-best]'),
      levNote: $('[data-lev-note]'), buyWord: $('[data-buy-word]'), sellWord: $('[data-sell-word]'),
      position: $('[data-position]'), buyBtn: $('[data-buy-btn]'), sellBtn: $('[data-sell-btn]'), buySub: $('[data-buy-sub]'), sellSub: $('[data-sell-sub]'),
      openBtn: $('[data-open-btn]'), openLabel: $('[data-open-label]'), openSub: $('[data-open-sub]'),
      contracts: $('[data-contracts]'), wolves: $('[data-wolves]'), bags: $('[data-bags]'), youRow: $('[data-you-row]'),
      spotMode: $('[data-spot-mode]'), tape: $('[data-tape]'), toasts: $('[data-toasts]'),
      summary: $('[data-summary]'), summaryGrid: $('[data-summary-grid]'), summaryYou: $('[data-summary-you]'),
      wolfList: $('[data-wolf-list]'), wolfYou: $('[data-wolf-you]'), wolfSub: $('[data-wolf-sub]'), wolfLive: $('[data-wolf-live]'),
      well: $('[data-well]'), tip: $('[data-tip]'), tipTag: $('[data-tip-tag]'), tipSrc: $('[data-tip-src]'), tipOnly: $('[data-tip-only]'),
      tipText: $('[data-tip-text]'), tipFoot: $('[data-tip-foot]'), tipBar: $('[data-tip-bar]'), tipCount: $('[data-tip-count]'),
      tipResult: $('[data-tip-result]'), tipHelp: $('[data-tip-help]')
    };
    const rows = Object.fromEntries(IDS.map(id => {
      const row = root.querySelector(`[data-row="${id}"]`);
      return [id, { row, price: row.querySelector('[data-price]'), change: row.querySelector('[data-change]'), spark: row.querySelector('[data-spark]'), sparkFill: row.querySelector('[data-spark-fill]'), last: 0 }];
    }));

    /* ---------------------------------------------------------------- chart */

    const chart = window.ClausStreetChart.create(el.chart, { tok: ctx.token });
    ctx.cleanup(() => chart.dispose());
    const badges = Object.fromEntries(IDS.map(id => [id, []]));
    let entryShown = null;

    function showTicker(id, manual) {
      if (manual) setAuto(false);
      if (ui.spot === id && chartReady) return;
      ui.spot = id;
      ui.lastSwitch = engine.time();
      cancelDrawing();
      chart.setTicker(id, engine.candles, 2);
      chart.clearBadges();
      badges[id].forEach(b => chart.badge(b.ts, b.value, b.text, b.kind));
      entryShown = undefined;
      el.spotEmblem.innerHTML = emblem(id, 'cs-emblem-big');
      el.spotName.textContent = DEF[id].name;
      el.spotTicker.textContent = id;
      el.spotNote.textContent = `${DEF[id].kind} · ${DEF[id].note}`;
      $$('[data-t-label]').forEach(n => { n.textContent = id; });
      IDS.forEach(t => rows[t].row.classList.toggle('is-spot', t === id));
      lastPrice = null;
      renderSpot(true);
      renderDock();
    }
    let chartReady = false;
    let lastPrice = null;

    function setAuto(on) {
      ui.auto = on;
      el.auto.classList.toggle('is-locked', !on);
      el.auto.innerHTML = on ? `${icon('auto')}<span>AUTO</span>` : `${icon('lock')}<span>LOCKED</span>`;
      el.auto.title = on ? 'Spotlight follows the busiest ticker' : 'Spotlight is locked. Click to follow the busiest ticker again';
      el.spotMode.textContent = on ? 'AUTO SPOTLIGHT' : 'LOCKED';
      if (on) ui.lastSwitch = -99;
    }

    function addBadge(id, text, kind) {
      const c = engine.candles(id);
      const last = c[c.length - 1];
      const prev = badges[id][badges[id].length - 1];
      if (prev && prev.ts === last.timestamp) return; // one badge per candle, so labels never stack
      const b = { ts: last.timestamp, value: kind === 'down' ? last.low : last.high, text, kind };
      badges[id].push(b);
      if (badges[id].length > 10) badges[id].shift();
      if (id === ui.spot) chart.badge(b.ts, b.value, b.text, b.kind);
    }

    /* ---------------------------------------------------------------- drawing */

    function cancelDrawing() {
      if (!ui.drawing) return;
      chart.raw.removeOverlay({ id: ui.drawing });
      endDrawing();
    }
    function endDrawing() {
      ui.drawing = null;
      el.drawHint.hidden = true;
      $$('[data-draw]').forEach(b => b.classList.remove('is-on'));
    }

    /* ---------------------------------------------------------------- toasts & flash */

    function toast(html, kind) {
      const n = document.createElement('div');
      n.className = `cs-toast is-${kind || 'info'}`;
      n.innerHTML = html;
      el.toasts.prepend(n);
      while (el.toasts.children.length > 3) el.toasts.lastChild.remove();
      ctx.timeout(() => n.classList.add('is-leaving'), 2600);
      ctx.timeout(() => n.remove(), 3000);
    }

    let flashTimer = 0;
    function flash(text, kind, ico) {
      el.flash.hidden = false;
      el.flash.className = `cs-spot-flash is-${kind}`;
      el.flash.innerHTML = `${icon(ico)}<span>${escapeHtml(text)}</span>`;
      flashTimer = 2.6;
    }

    /* ---------------------------------------------------------------- the wire */

    const tape = [];
    const TAPE_SPEED = 64;
    const TAPE_ICON = { whale: 'whale', squeeze: 'fire', dump: 'down', liquidation: 'skull', leader: 'crown', session: 'bell', payday: 'up', tip: 'signal', print: null };

    function headline(ev) {
      const n = document.createElement('span');
      n.className = `cs-tape-item is-${ev.kind}`;
      const ico = TAPE_ICON[ev.kind];
      n.innerHTML = `${ico ? icon(ico) : '<span class="cs-tape-dot"></span>'}<span>${escapeHtml(ev.text)}</span>`;
      if (reduced) {
        el.tape.replaceChildren(n);
        n.style.transform = 'translateX(12px)';
        return;
      }
      el.tape.append(n);
      const w = n.offsetWidth;
      const view = el.tape.clientWidth;
      const prev = tape[tape.length - 1];
      const x = prev ? Math.max(view, prev.x + prev.w + 56) : view * 0.35;
      tape.push({ n, x, w });
      n.style.transform = `translateX(${x}px)`;
    }

    function stepTape(dt) {
      if (reduced || !tape.length) return;
      const view = el.tape.clientWidth;
      const last = tape[tape.length - 1];
      const backlog = Math.max(0, last.x + last.w - view);
      const speed = TAPE_SPEED + Math.min(140, backlog * 0.08);
      for (let i = tape.length - 1; i >= 0; i--) {
        const t = tape[i];
        t.x -= speed * dt;
        if (t.x + t.w < 0) { t.n.remove(); tape.splice(i, 1); continue; }
        t.n.style.transform = `translateX(${t.x.toFixed(1)}px)`;
      }
    }

    /* ---------------------------------------------------------------- insider tips */

    const arrow = dir => icon(dir > 0 ? 'up' : 'down');

    /* Were you in before the elves? Right: an option or shares pointing the way the tip went. Wrong: pointing the
     * other way. Out: nothing on those tickers. */
    function readTip(tip) {
      const me = engine.trader(D.YOU.id);
      const open = engine.contracts(D.YOU.id).filter(o => o.status === 'open');
      let right = false;
      let wrong = false;
      tip.moves.forEach(m => {
        open.forEach(o => { if (o.ticker === m.t) { if ((o.dir === 'call') === (m.dir > 0)) right = true; else wrong = true; } });
        const h = me && me.holdings[m.t];
        if (h) { if ((m.dir > 0) === (h.side !== 'short')) right = true; else wrong = true; }
      });
      return right ? 'right' : wrong ? 'wrong' : 'out';
    }

    function showTip(tip) {
      ui.tipSecond = -1;
      el.tip.hidden = false;
      el.tip.className = `cs-tip is-live is-${tip.tag.toLowerCase()}`;
      void el.tip.offsetWidth;
      el.tip.classList.add('is-in');
      el.well.classList.add('has-tip');
      el.tipTag.textContent = tip.tag;
      el.tipSrc.textContent = tip.style;
      el.tipOnly.textContent = 'Only your desk has this';
      el.tipText.textContent = tip.text;
      el.tipFoot.hidden = false;
      el.tipResult.hidden = true;
      el.tipHelp.hidden = ui.tipsSeen >= 2;
      ui.tipsSeen++;
      sound.tip();
      renderTip(tip);
    }

    function renderTip(tip) {
      el.tipBar.style.transform = `scaleX(${(tip.left / tip.total).toFixed(4)})`;
      const sec = Math.ceil(tip.left);
      if (sec === ui.tipSecond) return;
      ui.tipSecond = sec;
      el.tipCount.innerHTML = `Elves hear this in <b>${sec}s</b>&hellip;`;
      el.tip.classList.toggle('is-hot', sec <= 3);
      if (sec <= 3 && sec > 0) sound.tick();
    }

    function publicTip(tip) {
      const verdict = readTip(tip);
      if (verdict === 'right') ui.tipsRight++;
      el.tip.classList.remove('is-live', 'is-hot');
      el.tip.classList.add('is-public', `is-${verdict}`);
      el.tipOnly.textContent = 'The elves heard it';
      el.tipFoot.hidden = true;
      el.tipHelp.hidden = true;
      const chips = tip.moves.map(m => `<span class="cs-tip-chip is-${m.dir > 0 ? 'up' : 'down'}">${emblem(m.t)}<b>${m.t}</b>${arrow(m.dir)}<span>${m.dir > 0 ? 'UP' : 'DOWN'}</span></span>`).join('');
      const said = { right: `${icon('check')}<span>You were in before the elves.</span>`, wrong: `${icon('skull')}<span>Wrong way. The floor went against you.</span>`, out: `<span>You sat this one out.</span>` }[verdict];
      el.tipResult.innerHTML = `<span class="cs-tip-public">${icon('bell')}Public on the floor</span>${chips}<span class="cs-tip-verdict">${said}</span>`;
      el.tipResult.hidden = false;
      sound.hit();
      if (verdict === 'right') sound.payday();
      if (ui.auto) showTicker(tip.moves[0].t, false);
      tip.moves.forEach(m => addBadge(m.t, 'TIP', m.dir > 0 ? 'up' : 'down'));
      if (!reduced) {
        el.floor.classList.remove('is-rip');
        void el.floor.offsetWidth;
        el.floor.classList.add('is-rip');
      }
    }

    function hideTip() {
      el.tip.classList.remove('is-in');
      el.well.classList.remove('has-tip');
      ctx.timeout(() => { if (!el.tip.classList.contains('is-in')) el.tip.hidden = true; }, 320);
    }

    function handleTip(ev) {
      if (ev.type === 'tip') showTip(ev.tip);
      else if (ev.type === 'tip-public') publicTip(ev.tip);
      else if (ev.type === 'tip-done' || ev.type === 'tip-cancel') hideTip();
    }

    /* ---------------------------------------------------------------- events from the engine */

    const BADGE = { whale: 'WHALE', squeeze: 'SQUEEZE', dump: 'SELL-OFF', liquidation: 'LIQUIDATED', payday: 'PAYDAY' };

    function handle(ev) {
      if (ev.type === 'headline') {
        headline(ev);
        if (ev.ticker && BADGE[ev.kind]) {
          const kind = ev.kind === 'dump' || ev.kind === 'liquidation' ? 'down' : ev.kind === 'whale' ? 'warn' : 'up';
          addBadge(ev.ticker, BADGE[ev.kind], kind);
          if (ev.ticker === ui.spot) flash(ev.text, kind, TAPE_ICON[ev.kind]);
        }
        if (ev.kind === 'whale') sound.whale();
        if (ev.kind === 'liquidation') sound.liquidation();
        if (ev.kind === 'leader') sound.payday();
        return;
      }
      if (ev.type === 'fill' && ev.trader === D.YOU.id) {
        const up = ev.side === 'buy' || ev.side === 'cover';
        sound.fill(up ? 'buy' : 'sell');
        const word = { buy: 'Bought', sell: 'Sold', short: 'Shorted', cover: 'Covered' }[ev.side] || 'Filled';
        const levTag = ev.lev > 1 ? ` at ${ev.lev}x` : '';
        const result = (ev.side === 'sell' || ev.side === 'cover') ? ` · <b class="is-${tone(ev.pnl)}">${signedMoney(ev.pnl)}</b>` : ` · ${money(ev.value, 0)}`;
        toast(`${icon(up ? 'up' : 'down')}<span>${word} <b>${shares(ev.qty)} ${ev.ticker}</b>${levTag} at <b>${money(ev.price)}</b>${result}</span>`, up ? 'up' : 'down');
        return;
      }
      if (ev.type === 'margin-call' && ev.trader === D.YOU.id) {
        if (ui.lastCall !== ev.ticker) sound.fill('sell');
        ui.lastCall = ev.ticker;
        toast(`${icon('down')}<span><b>Margin call:</b> your ${ev.lev}x ${ev.side} on ${ev.ticker} is close to its liquidation price ${money(ev.liq)}. Close it with <kbd>X</kbd> or ride it.</span>`, 'warn');
        return;
      }
      if (ev.type === 'liquidated' && ev.trader === D.YOU.id) {
        sound.liquidation();
        toast(`${icon('skull')}<span><b>Liquidated.</b> Your ${ev.lev}x ${ev.side} on ${ev.ticker} was closed by the floor${ev.back > 0 ? ` · ${money(ev.back, 0)} back` : ''}</span>`, 'down');
        el.floor.classList.remove('is-bust');
        void el.floor.offsetWidth;
        if (!reduced) el.floor.classList.add('is-bust');
        return;
      }
      if (ev.type === 'option-open' && ev.contract.trader === D.YOU.id) {
        sound.fill(ev.contract.dir === 'call' ? 'buy' : 'sell');
        const o = ev.contract;
        toast(`${icon(o.dir === 'call' ? 'up' : 'down')}<span>Opened <b>${o.lev}x ${o.ticker} ${o.dir === 'call' ? 'CALL' : 'PUT'}</b> · ${money(o.stake, 0)} for 20s</span>`, o.dir === 'call' ? 'up' : 'down');
        return;
      }
      if (ev.type === 'option-settle' && ev.contract.trader === D.YOU.id) {
        const o = ev.contract;
        const net = o.payout - o.stake;
        if (o.status === 'liquidated') {
          sound.liquidation();
          toast(`${icon('skull')}<span><b>Liquidated.</b> ${o.lev}x ${o.ticker} ${o.dir === 'call' ? 'CALL' : 'PUT'} lost ${money(o.stake, 0)}</span>`, 'down');
          el.floor.classList.remove('is-bust');
          void el.floor.offsetWidth;
          if (!reduced) el.floor.classList.add('is-bust');
        } else {
          if (net > 0) sound.payday();
          toast(`${icon(net >= 0 ? 'up' : 'down')}<span>${o.status === 'cashed' ? 'Cashed out' : 'Settled'} <b>${o.lev}x ${o.ticker}</b> · ${signedMoney(net)}</span>`, net >= 0 ? 'up' : 'down');
        }
        return;
      }
      if (ev.type === 'session') {
        if (ev.phase === 'open') { sound.bell(2); hideSummary(); tips.restart(); ui.tipsSeen = 0; ui.tipsRight = 0; }
        if (ev.phase === 'power') sound.bell(1);
        if (ev.phase === 'closed') { sound.bell(3); showSummary(ev.summary); }
        if (ev.phase === 'free') hideSummary();
        el.floor.dataset.phase = ev.phase;
      }
    }

    /* ---------------------------------------------------------------- orders from the judge */

    function stakeAmount() {
      const cash = engine.trader(D.YOU.id).cash;
      return ui.stake <= 1 ? cash * ui.stake : Math.min(ui.stake, cash);
    }

    const REASON = {
      closed: 'The market is closed.', cooldown: 'Easy there. One order at a time.', cash: 'Not enough cash.',
      shares: 'You have no shares to sell.', max: 'Two contracts at a time. Cash one out first.',
      noshort: 'You have no short to cover.', long: 'Sell your shares first, then you can short it.',
      short: 'Cover your short first, then you can buy it.', leverage: 'Pick 1x, 2x, 5x or 10x.'
    };

    function refuse(r) {
      if (r.ok || r.reason === 'cooldown') return;
      toast(`<span>${REASON[r.reason] || 'Order refused.'}</span>`, 'warn');
    }

    function claimSpot() { if (ui.auto) setAuto(false); }

    function sideHeld() { const h = engine.trader(D.YOU.id).holdings[ui.spot]; return h ? (h.side || 'long') : null; }
    /* B bets up: buy (or add to a long), or cover a short. S bets down: sell a long, or open (or add to) a short. */
    function buy() {
      claimSpot();
      const kind = sideHeld() === 'short' ? 'cover' : 'buy';
      refuse(engine.trade(D.YOU.id, { kind, ticker: ui.spot, pct: ui.size, lev: ui.slev }));
      renderDock();
    }
    function sell() {
      claimSpot();
      const kind = sideHeld() === 'long' ? 'sell' : 'short';
      refuse(engine.trade(D.YOU.id, { kind, ticker: ui.spot, pct: ui.size, lev: ui.slev }));
      renderDock();
    }
    /* Closes the whole share position on this ticker. Returns false when there is none. */
    function closeShares() {
      const side = sideHeld();
      if (!side) return false;
      claimSpot();
      refuse(engine.trade(D.YOU.id, { kind: side === 'short' ? 'cover' : 'sell', ticker: ui.spot, pct: 1 }));
      renderDock();
      return true;
    }
    function setSlev(v) { ui.slev = v; pickIn('slev', 'slev', String(v)); renderDock(); }
    function openOption() {
      claimSpot();
      refuse(engine.openOption(D.YOU.id, { ticker: ui.spot, dir: ui.dir, lev: ui.lev, stake: stakeAmount() }));
      renderDock();
    }

    /* ---------------------------------------------------------------- clicks */

    function pickIn(group, attr, value) {
      root.querySelectorAll(`[data-group="${group}"] [data-${attr}]`).forEach(b => b.classList.toggle('is-on', b.dataset[attr] === String(value)));
    }

    ctx.on(root, 'click', e => {
      const b = e.target.closest('button');
      if (!b || !root.contains(b)) return;
      const d = b.dataset;
      if (d.row) return showTicker(d.row, true);
      if (b === el.auto) { setAuto(!ui.auto); return; }
      if (b === el.mute) { sound.setMuted(!sound.isMuted()); ctx.store.set('muted', sound.isMuted()); renderMute(); return; }
      if (d.type) { ui.type = d.type; pickIn('type', 'type', d.type); chart.setType(d.type); return; }
      if (d.zoom) { ui.zoom = d.zoom; pickIn('zoom', 'zoom', d.zoom); chart.zoom(d.zoom); return; }
      if (b === el.pro) { setPro(!ui.pro); return; }
      if (d.ind) { b.classList.toggle('is-on', chart.toggleIndicator(d.ind)); return; }
      if (d.draw) {
        cancelDrawing();
        claimSpot(); // a drawing belongs to this ticker, so the spotlight stops wandering
        ui.drawing = chart.raw.createOverlay({ name: d.draw, groupId: 'drawings', onDrawEnd: () => { endDrawing(); return false; } });
        b.classList.add('is-on');
        el.drawHint.hidden = false;
        return;
      }
      if (b.hasAttribute('data-clear')) { cancelDrawing(); chart.clearDrawings(); return; }
      if (d.tab) { setTab(d.tab); return; }
      if (d.size) { ui.size = Number(d.size); pickIn('size', 'size', d.size); renderDock(); return; }
      if (d.slev) { setSlev(Number(d.slev)); return; }
      if (b.hasAttribute('data-close-pos')) { closeShares(); return; }
      if (d.dir) { setDir(d.dir); renderDock(); return; }
      if (d.lev) { ui.lev = Number(d.lev); pickIn('lev', 'lev', d.lev); renderDock(); return; }
      if (d.stake) { ui.stake = Number(d.stake); pickIn('stake', 'stake', d.stake); renderDock(); return; }
      if (b === el.buyBtn) return buy();
      if (b === el.sellBtn) return sell();
      if (b === el.openBtn) return openOption();
      if (d.cashout) { refuse(engine.cashOut(D.YOU.id, d.cashout)); renderDock(); return; }
      if (b.hasAttribute('data-new-session')) { engine.startSession(); return; }
      if (b.hasAttribute('data-free')) { engine.freeTrade(); return; }
    });

    function setPro(on) {
      ui.pro = on;
      el.pro.classList.toggle('is-on', on);
      el.pro.setAttribute('aria-pressed', String(on));
      el.proTools.classList.toggle('is-open', on);
      if (!on) cancelDrawing();
    }

    function setTab(tab) {
      ui.tab = tab;
      el.floor.dataset.tab = tab;
      $$('[data-tab]').forEach(t => t.classList.toggle('is-on', t.dataset.tab === tab));
      $$('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== tab; });
      renderDock();
    }

    /* A button the keyboard just pressed gets the same punch a click would, so hotkeys feel physical. */
    function punch(node) {
      if (!node || reduced) return;
      node.classList.remove('is-kbd');
      void node.offsetWidth;
      node.classList.add('is-kbd');
    }

    function setDir(dir) { ui.dir = dir; pickIn('dir', 'dir', dir); }

    /* X cashes out the contract on the ticker you are looking at, else the newest one. */
    function cashOutTarget() {
      const open = engine.contracts(D.YOU.id).filter(o => o.status === 'open');
      return open.filter(o => o.ticker === ui.spot).pop() || open.pop() || null;
    }

    ctx.on(window, 'keydown', e => {
      if (e.key === 'Escape') {
        if (ui.drawing) { e.preventDefault(); cancelDrawing(); }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (!el.summary.hidden) return;
      const k = e.key.toLowerCase();
      if (k >= '1' && k <= '6' && k.length === 1) {
        const id = IDS[Number(k) - 1];
        showTicker(id, true);
        punch(rows[id].row);
      } else if (k === 'b') { setTab('trade'); buy(); punch(el.buyBtn); }
      else if (k === 's') { setTab('trade'); sell(); punch(el.sellBtn); }
      else if (k === 'l') {
        setTab('trade');
        const L = [1, 2, 5, 10];
        setSlev(L[(L.indexOf(ui.slev) + 1) % L.length]);
        punch(root.querySelector(`[data-slev="${ui.slev}"]`));
      }
      else if (k === 'o') { setTab('options'); openOption(); punch(el.openBtn); }
      else if (k === 'c' || k === 'p') {
        setTab('options');
        setDir(k === 'c' ? 'call' : 'put');
        openOption();
        punch(el.openBtn);
        punch(root.querySelector(`[data-dir="${ui.dir}"]`));
      } else if (k === 'x') {
        if (ui.tab === 'trade' && closeShares()) return;
        const o = cashOutTarget();
        if (o) {
          punch(el.contracts.querySelector(`[data-cashout="${o.id}"]`));
          refuse(engine.cashOut(D.YOU.id, o.id));
          renderDock();
        }
      } else if (k === 'arrowdown' || k === 'arrowup') {
        e.preventDefault();
        const i = IDS.indexOf(ui.spot);
        showTicker(IDS[(i + (k === 'arrowdown' ? 1 : IDS.length - 1)) % IDS.length], true);
      }
    });

    /* ---------------------------------------------------------------- rendering */

    function renderMute() {
      const m = sound.isMuted();
      el.mute.innerHTML = icon(m ? 'mute' : 'sound');
      el.mute.setAttribute('aria-label', m ? 'Sound off' : 'Sound on');
      el.mute.classList.toggle('is-off', m);
    }

    function renderSpot(force) {
      const s = engine.stats(ui.spot);
      if (force || lastPrice === null || Math.abs(s.price - lastPrice) > 1e-9) {
        if (lastPrice !== null && !force && !reduced) {
          el.price.classList.remove('is-tick-up', 'is-tick-down');
          void el.price.offsetWidth;
          el.price.classList.add(s.price > lastPrice ? 'is-tick-up' : 'is-tick-down');
        }
        lastPrice = s.price;
        el.price.textContent = money(s.price);
      }
      const t = tone(s.change);
      el.delta.className = `cs-delta is-${t}`;
      el.delta.innerHTML = `${icon(s.change >= 0 ? 'up' : 'down')}<span>${pct(s.change)}</span><span class="cs-delta-abs">${signedMoney(s.price - s.open, 2)}</span>`;
      el.stat.open.textContent = money(s.open);
      el.stat.hi.textContent = money(s.hi);
      el.stat.lo.textContent = money(s.lo);
      el.stat.vol.textContent = compact(s.vol24);
      const b = Math.round(s.buyShare * 100);
      el.buyPct.textContent = b + '%';
      el.sellPct.textContent = (100 - b) + '%';
      el.pressure.style.width = b + '%';
    }

    function renderWatch() {
      IDS.forEach(id => {
        const s = engine.stats(id);
        const r = rows[id];
        r.price.textContent = money(s.price);
        const t = tone(s.change);
        r.change.className = `cs-pill is-${t}`;
        r.change.textContent = pct(s.change);
        if (r.last && Math.abs(s.price - r.last) / r.last > 0.0015 && !reduced) {
          r.row.classList.remove('is-flash-up', 'is-flash-down');
          void r.row.offsetWidth;
          r.row.classList.add(s.price > r.last ? 'is-flash-up' : 'is-flash-down');
        }
        r.last = s.price;
        const c = engine.candles(id).slice(-60);
        let lo = Infinity;
        let hi = -Infinity;
        c.forEach(k => { lo = Math.min(lo, k.close); hi = Math.max(hi, k.close); });
        const span = hi - lo || 1;
        const pts = c.map((k, i) => `${(i / (c.length - 1) * 100).toFixed(1)},${(26 - (k.close - lo) / span * 24).toFixed(1)}`);
        r.spark.setAttribute('points', pts.join(' '));
        r.sparkFill.setAttribute('d', `M0,28 L${pts.join(' L')} L100,28 Z`);
        r.row.dataset.tone = c[c.length - 1].close >= c[0].close ? 'up' : 'down';
      });
    }

    function boardRow(r, rank) {
      const you = r.id === D.YOU.id;
      return `<li class="cs-board-row${you ? ' is-you' : ''}">
        <span class="cs-rank">${rank}</span>
        ${avatar(r.handle, you)}
        <span class="cs-who"><b>${you ? 'You' : '@' + escapeHtml(r.handle)}</b><span>${escapeHtml(r.desk)}</span></span>
        <span class="cs-board-num"><b>${money(r.worth, 0)}</b><span class="is-${tone(r.ret)}">${pct(r.ret, 1)}</span></span>
      </li>`;
    }

    function renderBoard(board) {
      const n = board.length;
      el.wolves.innerHTML = board.slice(0, 5).map((r, i) => boardRow(r, i + 1)).join('');
      el.bags.innerHTML = board.slice(-3).reverse().map((r, i) => boardRow(r, n - i)).join('');
      const youAt = board.findIndex(r => r.id === D.YOU.id);
      const shown = youAt < 5 || youAt >= n - 3;
      el.youRow.innerHTML = shown ? '' : boardRow(board[youAt], youAt + 1);
    }

    function ring(frac, t) {
      const r = 15;
      const len = 2 * Math.PI * r;
      return `<svg class="cs-ring is-${t}" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="${r}" class="cs-ring-track"/><circle cx="18" cy="18" r="${r}" class="cs-ring-fill" stroke-dasharray="${len.toFixed(2)}" stroke-dashoffset="${(len * (1 - frac)).toFixed(2)}"/></svg>`;
    }

    let contractsKey = null;
    function renderContracts() {
      const list = engine.contracts(D.YOU.id).filter(o => o.status === 'open' || engine.time() - o.closed < 3).slice(-2);
      const key = list.map(o => o.id + o.status).join('|') + '|' + ui.spot;
      el.floor.classList.toggle('has-contracts', list.length > 0);
      if (key !== contractsKey) {
        contractsKey = key;
        const slots = [];
        const target = cashOutTarget();
        for (let i = 0; i < 2; i++) {
          const o = list[i];
          if (!o) {
            slots.push(`<div class="cs-contract is-empty"><span>${i === 0 ? '20-second options settle on their own. Cash out any time.' : 'Second contract slot'}</span></div>`);
            continue;
          }
          slots.push(`<div class="cs-contract" data-c="${o.id}">
            <span class="cs-contract-ring" data-ring></span>
            <span class="cs-contract-id"><b>${o.lev}x ${o.ticker} ${o.dir === 'call' ? 'CALL' : 'PUT'}</b><span>${money(o.stake, 0)} at ${money(o.entry)}</span></span>
            <span class="cs-contract-pnl" data-cpnl></span>
            ${o.status === 'open' ? `<button type="button" class="cs-cashout" data-cashout="${o.id}">CASH OUT <b data-cval></b>${target && target.id === o.id ? '<kbd>X</kbd>' : ''}</button>` : `<span class="cs-contract-done">${o.status === 'liquidated' ? 'LIQUIDATED' : o.status === 'cashed' ? 'CASHED' : 'SETTLED'}</span>`}
          </div>`);
        }
        el.contracts.innerHTML = `<p class="cs-label">Your contracts</p>${slots.join('')}`;
      }
      list.forEach(o => {
        const card = el.contracts.querySelector(`[data-c="${o.id}"]`);
        if (!card) return;
        const net = o.status === 'open' ? o.value - o.stake : o.payout - o.stake;
        const t = tone(net);
        card.dataset.tone = t;
        card.querySelector('[data-ring]').innerHTML = o.status === 'open'
          ? ring(o.left / engine.constants.OPTION_SECONDS, t) + `<span class="cs-ring-num">${Math.ceil(o.left)}</span>`
          : ring(0, t);
        card.querySelector('[data-cpnl]').innerHTML = `<b class="is-${t}">${signedMoney(net)}</b><span>${pct(net / o.stake, 0)}</span>`;
        const v = card.querySelector('[data-cval]');
        if (v) v.textContent = money(o.value, 0);
      });
    }

    function renderDock() {
      const me = engine.trader(D.YOU.id);
      if (!me) return;
      const worth = engine.netWorth(D.YOU.id);
      const ret = worth / D.START_CASH - 1;
      el.worth.textContent = money(worth);
      el.pnl.className = `cs-pnl is-${tone(ret)}`;
      el.pnl.textContent = `${signedMoney(worth - D.START_CASH)} · ${pct(ret)}`;
      el.cash.textContent = money(me.cash, 0);
      el.best.textContent = money(Math.max(ui.best, worth), 0);

      const closed = engine.clock().phase === 'closed';
      const h = me.holdings[ui.spot];
      const price = engine.price(ui.spot);
      const pos = engine.position ? engine.position(D.YOU.id, ui.spot) : null;
      const side = h ? (h.side || 'long') : null;
      if (h && pos) {
        const lev = pos.lev || 1;
        const health = pos.health == null ? 1 : pos.health;
        el.position.innerHTML =
          `<span class="cs-side is-${side}">${side === 'short' ? 'SHORT' : 'LONG'}${lev > 1 ? ' ' + lev + 'x' : ''}</span>` +
          `<b>${shares(pos.qty)} ${ui.spot}</b> · avg <b>${money(pos.avg)}</b> · <b class="is-${tone(pos.pnl)}">${signedMoney(pos.pnl)} (${pct(pos.ret, 1)})</b>` +
          (pos.liq != null ? ` · liq <b class="cs-liq">${money(pos.liq)}</b><span class="cs-health${health < 0.35 ? ' is-low' : ''}"><i style="width:${(health * 100).toFixed(0)}%"></i></span>` : '') +
          `<button type="button" class="cs-close-pos" data-close-pos>CLOSE <kbd>X</kbd></button>`;
      } else if (h) {
        const gain = (price - h.avg) * h.qty;
        el.position.innerHTML = `You own <b>${shares(h.qty)} ${ui.spot}</b> · avg <b>${money(h.avg)}</b> · <b class="is-${tone(gain)}">${signedMoney(gain)} (${pct(price / h.avg - 1, 1)})</b>`;
      } else {
        el.position.innerHTML = `<span class="cs-hint">BUY if you think ${ui.spot} goes up, SHORT if you think it goes down. Leverage multiplies the win and the risk.</span>`;
      }
      const lev = side ? (h.lev || 1) : ui.slev;
      el.levNote.textContent = side
        ? (lev > 1 ? `This position is ${lev}x` : 'This position is 1x')
        : (ui.slev > 1 ? `Liquidated after a ${(90 / ui.slev).toFixed(0)}% move against you` : 'No borrowing, no liquidation');
      const shareStake = me.cash * ui.size;
      const part = ui.size >= 1 ? 1 : ui.size;
      el.buyWord.textContent = side === 'short' ? 'COVER' : (side === 'long' ? 'BUY MORE' : 'BUY');
      el.sellWord.textContent = side === 'long' ? 'SELL' : (side === 'short' ? 'SHORT MORE' : 'SHORT');
      el.buySub.textContent = side === 'short' ? `close ${Math.round(part * 100)}%` : (shareStake >= 1 ? money(shareStake, 0) + (lev > 1 ? ` x${lev} = ${money(shareStake * lev, 0)}` : '') : 'no cash');
      el.sellSub.textContent = side === 'long' ? money(h.qty * part * price, 0) : (shareStake >= 1 ? money(shareStake, 0) + (lev > 1 ? ` x${lev} = ${money(shareStake * lev, 0)}` : '') : 'no cash');
      el.buyBtn.disabled = closed || (side !== 'short' && shareStake < 1);
      el.sellBtn.disabled = closed || (side !== 'long' && shareStake < 1);

      const stake = stakeAmount();
      const dirWord = ui.dir === 'call' ? 'CALL' : 'PUT';
      el.openLabel.innerHTML = `OPEN ${ui.lev}x ${ui.spot} ${dirWord}`;
      el.openSub.textContent = stake >= 1 ? `${money(stake, 0)} stake · ${ui.dir === 'call' ? 'wins if it rises' : 'wins if it falls'} · bust at ${(95 / ui.lev).toFixed(1)}% against` : 'no cash';
      el.openBtn.classList.toggle('is-put', ui.dir === 'put');
      const open = engine.contracts(D.YOU.id).filter(o => o.status === 'open').length;
      el.openBtn.disabled = closed || stake < 1 || open >= 2;

      if (h && ui.spot) {
        if (entryShown !== h.avg) { chart.setEntry(h.avg); entryShown = h.avg; }
      } else if (entryShown !== null) {
        chart.setEntry(null);
        entryShown = null;
      }
      renderContracts();
    }

    function renderClock() {
      const c = engine.clock();
      el.floor.dataset.phase = c.phase;
      if (c.free) {
        el.clockLabel.textContent = 'NO CLOCK';
        el.clockTime.textContent = D.COPY.freeTrade;
        el.clockBar.style.width = '100%';
        return;
      }
      const left = Math.ceil(c.left);
      const mm = String(Math.floor(left / 60)).padStart(2, '0');
      const ss = String(left % 60).padStart(2, '0');
      el.clockTime.textContent = c.phase === 'closed' ? D.COPY.closed : `${mm}:${ss}`;
      el.clockLabel.textContent = c.phase === 'power' ? `SESSION ${c.number} · ${D.COPY.powerHour}` : c.phase === 'closed' ? `SESSION ${c.number} · CLOSED` : `SESSION ${c.number} · OPEN`;
      el.clockBar.style.width = `${(c.left / D.SESSION_SECONDS * 100).toFixed(2)}%`;
    }

    /* ---------------------------------------------------------------- the closing bell */

    function hideSummary() { el.summary.hidden = true; }

    function showSummary(s) {
      const board = s.board;
      const youAt = board.findIndex(r => r.id === D.YOU.id);
      const you = board[youAt];
      const record = you.worth > ui.best;
      if (record) { ui.best = you.worth; ctx.store.set('bestNetWorth', Math.round(you.worth * 100) / 100); }
      const card = (label, cls, ico, who, value, sub) => `
        <div class="cs-award ${cls}">
          <p class="cs-award-label">${icon(ico)}${label}</p>
          <p class="cs-award-who">${who}</p>
          <p class="cs-award-value">${value}</p>
          <p class="cs-award-sub">${sub}</p>
        </div>`;
      const name = r => (r.id === D.YOU.id ? 'You' : '@' + escapeHtml(r.handle));
      el.summaryGrid.innerHTML =
        card('#1 Wolf of Claus Street', 'is-wolf', 'crown', `${avatar(s.wolf.handle, s.wolf.id === D.YOU.id)}${name(s.wolf)}`, money(s.wolf.worth, 0), pct(s.wolf.ret, 1)) +
        card('Biggest Bagholder', 'is-bag', 'skull', `${avatar(s.bagholder.handle, s.bagholder.id === D.YOU.id)}${name(s.bagholder)}`, money(s.bagholder.worth, 0), pct(s.bagholder.ret, 1)) +
        card('Wildest Mover', 'is-wild', 'fire', `${emblem(s.wild.ticker)}${escapeHtml(s.wild.name)}`, `${(s.wild.swing * 100).toFixed(1)}% swing`, `closed ${pct(s.wild.change, 1)}`);
      const cocoa = board.find(r => r.id === 'bot-cocoa');
      const gap = cocoa ? you.worth - cocoa.worth : 0;
      const grandma = !cocoa ? '' : gap >= 0
        ? `<span class="cs-summary-line">${icon('knit')}<span>You beat Auntie Cocoa by <b>${money(gap, 0)}</b>. She is taking it well.</span></span>`
        : `<span class="cs-summary-line is-roast">${icon('knit')}<span>Auntie Cocoa bought once and went to knit. She beat you by <b>${money(-gap, 0)}</b>.</span></span>`;
      const tipsLine = ui.tipsSeen ? `<span class="cs-summary-line">${icon('signal')}<span>Insider tips you beat the elves on: <b>${ui.tipsRight} of ${ui.tipsSeen}</b></span></span>` : '';
      el.summaryYou.innerHTML = `<span class="cs-summary-line"><span>You finished <b>#${youAt + 1} of ${board.length}</b> at <b>${money(you.worth, 0)}</b> (<span class="is-${tone(you.ret)}">${pct(you.ret, 1)}</span>)${record ? ' · <b class="cs-record">New personal best</b>' : ` · Best <b>${money(ui.best, 0)}</b>`}</span></span>${tipsLine}${grandma}`;
      el.summary.hidden = false;
      // the all-day board: this Closing Bell is the visitor's entry (their best of the day stays)
      wolf.pending = { worth: Math.round(you.worth * 100) / 100, ret: you.ret };
      wolf.status = null;
      if (ctx.state.get('visitor.name')) postScore();
      renderWolf();
    }

    /* ---------------------------------------------------------------- Wolf of Wonderville (all day, core/foyer.js) */

    const wolf = { pending: null, status: null };

    function postScore() {
      if (!wolf.pending) return;
      const p = wolf.pending;
      wolf.pending = null;
      p.worth = Math.min(1e7, p.worth); // core/foyer.js refuses anything above $10M
      wolf.status = { posting: true, worth: p.worth };
      ctx.events.emit('foyer:score', p);
    }

    function renderWolf() {
      const board = ctx.state.get('foyer.board') || { rows: [] };
      const online = !!ctx.state.get('foyer.online');
      const name = ctx.state.get('visitor.name');
      const me = name ? name.toLowerCase() : null;
      el.wolfLive.hidden = !online;
      el.wolfSub.textContent = online ? 'Today\'s best, across every foyer laptop' : 'Today\'s best on this laptop';
      const rows = (board.rows || []).slice(0, 8);
      el.wolfList.innerHTML = rows.length
        ? rows.map((r, i) => `<li class="cs-wolf-row${me && String(r.name).toLowerCase() === me ? ' is-you' : ''}${i === 0 ? ' is-top' : ''}">
            <span class="cs-wolf-rank">${i === 0 ? icon('crown') : i + 1}</span>
            <span class="cs-wolf-name">${escapeHtml(r.name)}</span>
            <b class="cs-wolf-worth">${money(r.worth, 0)}</b></li>`).join('')
        : `<li class="cs-wolf-empty">No wolves yet today. The first Closing Bell takes the crown.</li>`;
      const st = wolf.status;
      let you = '';
      if (wolf.pending && !name) {
        you = `<button type="button" class="cs-chip cs-wolf-sign" data-wolf-sign>${icon('crown')}Sign in to post ${money(wolf.pending.worth, 0)}</button>`;
      } else if (st && st.posting) {
        you = `<p class="cs-wolf-note">Posting ${money(st.worth, 0)}...</p>`;
      } else if (st && st.ok) {
        you = st.improved
          ? `<p class="cs-wolf-note is-good">${st.rank ? `You're <b>#${st.rank}</b> today, ${escapeHtml(name || 'wolf')}.` : 'Posted.'}</p>`
          : `<p class="cs-wolf-note">Posted. Your best today is still higher${st.rank ? ` (<b>#${st.rank}</b>)` : ''}.</p>`;
      } else if (st && st.code) {
        you = `<p class="cs-wolf-note is-bad">${st.code === 'signed_out' ? 'You were signed out before it posted.' : st.code === 'cooldown' ? 'Posted a moment ago. Try the next bell.' : 'That score could not go on the board.'}</p>`;
      } else if (!name) {
        you = `<p class="cs-wolf-note">Sign in on the desk to join the board.</p>`;
      }
      el.wolfYou.innerHTML = you;
    }

    ctx.on(el.wolfYou, 'click', e => {
      if (!e.target.closest('[data-wolf-sign]') || !wolf.pending) return;
      ctx.events.emit('visitor:sign-in', { reason: `Sign in to put your ${money(wolf.pending.worth, 0)} on today's Wolf of Wonderville board.` });
    });
    ctx.state.watch('foyer.board', renderWolf);
    ctx.state.watch('foyer.online', renderWolf);
    ctx.state.watch('visitor.name', name => {
      if (name && wolf.pending && !el.summary.hidden) postScore();
      renderWolf();
    });
    ctx.events.on('foyer:score-status', s => {
      if (!wolf.status || !wolf.status.posting) return;
      wolf.status = s;
      renderWolf();
    });

    /* ---------------------------------------------------------------- the loop */

    let uiClock = 0;
    let chartClock = 0;
    let spotClock = 0;
    let lastSecond = -1;

    ctx.frame(dt => {
      engine.tick(dt);
      bots.step(dt);
      tips.step(dt);
      tips.drain().forEach(handleTip);
      engine.drain().forEach(handle);
      const live = tips.phase() === 'live' ? tips.current() : null;
      if (live) renderTip(live);

      chartClock += dt;
      if (chartClock >= 0.1) {
        chartClock = 0;
        const c = engine.candles(ui.spot);
        chart.update(c[c.length - 1]);
      }

      spotClock += dt;
      if (spotClock >= 1) {
        spotClock = 0;
        if (ui.auto && engine.time() - ui.lastSwitch >= 10) {
          let best = ui.spot;
          let score = engine.stats(ui.spot).activity * 1.25;
          IDS.forEach(id => { const a = engine.stats(id).activity; if (a > score) { score = a; best = id; } });
          if (best !== ui.spot) showTicker(best, false);
        }
      }

      if (flashTimer > 0) {
        flashTimer -= dt;
        if (flashTimer <= 0) el.flash.hidden = true;
      }

      uiClock += dt;
      if (uiClock >= 0.25) {
        uiClock = 0;
        renderSpot(false);
        renderWatch();
        const board = engine.leaderboard();
        renderBoard(board);
        el.rank.textContent = `#${board.findIndex(r => r.id === D.YOU.id) + 1} of ${board.length}`;
        renderDock();
        renderClock();
        const c = engine.clock();
        const sec = c.left == null ? -1 : Math.ceil(c.left);
        if (c.phase === 'power' && sec !== lastSecond && sec <= 10 && sec > 0) sound.tick();
        lastSecond = sec;
      }

      stepTape(dt);
    });

    ctx.onResize(({ width, height }) => {
      el.floor.classList.toggle('is-narrow', width < 1360);
      el.floor.classList.toggle('is-mid', width < 1440); // a 1366px Chromebook squeezes the Open/High/Low row
      el.floor.classList.toggle('is-tight', width < 900);
      el.floor.classList.toggle('is-short', height < 700);
      if (chartReady) chart.resize();
    });

    el.traders.textContent = String(D.BOTS.length);
    renderMute();
    setAuto(true);
    showTicker(ui.spot, false);
    chartReady = true;
    renderWatch();
    renderDock();
    renderClock();
    ctx.window.setTitle(`${D.COPY.title} · ${D.COPY.subtitle}`);
  }
})();
