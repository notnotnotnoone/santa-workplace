/* Claus Street: static data. The six tickers, their emblems, the ten North Pole bot traders, and the
 * wire's headline copy. Plain data only (no DOM, no logic), read by engine.js, bots.js and app.js. */
window.CLAUS_STREET_DATA = (() => {
  // Six tickers: three Desk companies, three Christmas commodities. `depth` scales how hard orders move the price.
  const TICKERS = [
    { id: 'CLAUS', name: 'Claus', kind: 'Company', base: 142.0, depth: 1.25, vol: 0.9, word: 'CLAUS', note: 'North Pole luxury hardware' },
    { id: 'ELFD', name: 'Elfdeed', kind: 'Company', base: 68.5, depth: 1.0, vol: 1.0, word: 'ELFDEED', note: 'Recruiting & elf labor' },
    { id: 'SLGH', name: 'Sleigh Air', kind: 'Company', base: 94.0, depth: 1.1, vol: 1.0, word: 'SLEIGH AIR', note: 'Overnight global logistics' },
    { id: 'CRRT', name: 'Carrots', kind: 'Commodity', base: 18.4, depth: 0.8, vol: 1.3, word: 'CARROT', note: 'Reindeer fuel futures' },
    { id: 'WRAP', name: 'Wrapping Paper', kind: 'Commodity', base: 12.8, depth: 0.7, vol: 1.5, word: 'WRAPPING PAPER', note: 'Seasonal packaging futures' },
    { id: 'COAL', name: 'Lump Coal', kind: 'Commodity', base: 31.2, depth: 0.9, vol: 1.1, word: 'COAL', note: 'Naughty-list energy futures' }
  ];

  // 24×24 stroke emblems (drawn in currentColor).
  const EMBLEMS = {
    CLAUS: '<path d="M4 18h16"/><path d="M5 15.5 4 7.5l4.5 3.5L12 5l3.5 6L20 7.5l-1 8z"/><circle cx="12" cy="13" r="1.2"/>',
    ELFD: '<path d="M4.5 19h15"/><path d="M6.5 19c.8-6 4-11.2 10.5-12.4-1.6 3.4-1.6 7.6-.6 12.4"/><circle cx="18.2" cy="5.6" r="1.6"/><path d="M8 16h9"/>',
    SLGH: '<path d="M3 16.5h14.5a3.5 3.5 0 0 0 3.5-3.5"/><path d="M5 16.5V11h9l2.5 5.5"/><path d="M8 11V8.5h4.5"/><path d="M3 19.5h15"/>',
    CRRT: '<path d="M16.6 7.4 5 19c-.7-3.4.4-7.2 3.4-10.2s5.9-2.2 8.2-1.4z"/><path d="M16.6 7.4l3-3.4M16.6 7.4l.6-4.2M16.6 7.4l4.2-.4"/><path d="M8.6 12.6l1.6 1.2M7 15.6l1.4 1"/>',
    WRAP: '<rect x="4" y="10" width="16" height="10" rx="1"/><rect x="3" y="7" width="18" height="3" rx="1"/><path d="M12 7v13"/><path d="M12 7c-1.6-3.4-5.6-3.6-5.6-1.2S12 7 12 7zm0 0c1.6-3.4 5.6-3.6 5.6-1.2S12 7 12 7z"/>',
    COAL: '<path d="M5.5 10 11 5l6.5 2 3 6.5-3 6-8.5.8-4.5-5z"/><path d="M11 5l1.2 7 5.3-5M12.2 12l-5.8 4.3M12.2 12l8.3 1.5M12.2 12l-3 8.3"/>'
  };

  const ICONS = {
    up: '<path d="M12 5l6 7h-4v7h-4v-7H6z"/>',
    down: '<path d="M12 19l-6-7h4V5h4v7h4z"/>',
    bell: '<path d="M6 17h12l-1.5-2V10a4.5 4.5 0 0 0-9 0v5z"/><path d="M10.5 19.5a1.6 1.6 0 0 0 3 0"/><path d="M12 4v1.5"/>',
    whale: '<path d="M3 13c0 3.5 3.5 6 8.5 6 4.6 0 7.6-2.6 8.4-6.2.3-1.2 1.6-1.5 2.1-.6-.1-2-1.4-3.6-3-4.2.4 1.2-.2 2.5-1.4 2.9C14.2 12.4 9.5 9.5 6 10.2 4.2 10.6 3 11.6 3 13z"/><circle cx="7.5" cy="13.4" r=".8"/><path d="M10 6.5c0-1.6 1-2.5 1-2.5M10 6.5c-.8-1.2-2.2-1.4-2.2-1.4"/>',
    fire: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6 0-3 2-4.8 3.2-6.6.6 1.6 1.6 2.4 2.6 2.6-.4-3 .8-5.6 3.2-8 0 3 4 5.2 4 11 0 3.6-2.6 7-6.5 7z"/>',
    skull: '<path d="M12 3.5c-4.4 0-7.5 3-7.5 7 0 2.4 1.2 4 2.8 5v3h9.4v-3c1.6-1 2.8-2.6 2.8-5 0-4-3.1-7-7.5-7z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10.5 18.5V16M13.5 18.5V16"/>',
    crown: '<path d="M4 18h16"/><path d="M5 15.5 4 7.5l4.5 3.5L12 5l3.5 6L20 7.5l-1 8z"/>',
    sound: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    lock: '<rect x="5.5" y="11" width="13" height="9" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
    auto: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.7"/><path d="M20 4v4.7h-4.7"/><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.3"/><path d="M4 20v-4.7h4.7"/>',
    trend: '<path d="M4 18 20 6"/><circle cx="4" cy="18" r="1.6"/><circle cx="20" cy="6" r="1.6"/>',
    fib: '<path d="M4 5h16M4 9.5h16M4 13h16M4 19h16"/><path d="M6 19 18 5"/>',
    clear: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>',
    people: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3.4 2.8-5 5.5-5s4.9 1.6 5.5 5"/><circle cx="16.5" cy="9.5" r="2.4"/><path d="M15.5 14.2c2.6-.3 4.6 1.2 5 4.3"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>'
  };

  /* The ten bot traders on the offline floor. `style` picks a brain in bots.js; `pace` is seconds between
   * moves; `size` is the share of cash they like to put in per buy; `favs` are tickers they lean toward. */
  const BOTS = [
    { id: 'bot-tinsel', name: 'Tinsel Vance', handle: 'tinsel', desk: 'Momentum Desk', style: 'momentum', pace: [2.2, 4.5], size: [0.18, 0.4], favs: [] },
    { id: 'bot-marzipan', name: 'Marzipan Holt', handle: 'marzipan', desk: 'Carrot Hoarder', style: 'hoarder', pace: [3, 6], size: [0.15, 0.3], favs: ['CRRT'] },
    { id: 'bot-jingle', name: 'Intern Jingle', handle: 'intern_jingle', desk: '10x Degen Intern', style: 'degen', pace: [3, 6], size: [0.12, 0.3], favs: ['WRAP', 'CRRT'] },
    { id: 'bot-comet', name: 'Comet Capital', handle: 'comet_capital', desk: 'Value Whale', style: 'whale', pace: [4, 8], size: [0.35, 0.6], favs: ['CLAUS', 'SLGH'] },
    { id: 'bot-dasha', name: 'Dasha Frostwell', handle: 'dasha', desk: 'Contrarian', style: 'contrarian', pace: [2.5, 5], size: [0.15, 0.3], favs: [] },
    { id: 'bot-gumdrop', name: 'Gumdrop Okafor', handle: 'gumdrop', desk: 'Scalper', style: 'scalper', pace: [1.2, 2.6], size: [0.08, 0.16], favs: [] },
    { id: 'bot-nutmeg', name: 'Nutmeg Rask', handle: 'nutmeg', desk: 'Doom Hedger', style: 'doom', pace: [3, 6], size: [0.15, 0.35], favs: ['COAL'] },
    { id: 'bot-blitz', name: 'Blitzen Partners', handle: 'blitzen_lp', desk: 'Swing Options', style: 'swing', pace: [3.5, 7], size: [0.12, 0.25], favs: ['SLGH', 'ELFD'] },
    { id: 'bot-sprocket', name: 'Sprocket Lee', handle: 'sprocket', desk: 'Wrapping Paper Maxi', style: 'maxi', pace: [3, 6], size: [0.3, 1], favs: ['WRAP'] },
    { id: 'bot-cocoa', name: 'Auntie Cocoa', handle: 'auntie_cocoa', desk: 'Buy & Hold', style: 'holder', pace: [5, 9], size: [0.1, 0.2], favs: ['CLAUS', 'ELFD', 'SLGH'] }
  ];

  const YOU = { id: 'you', name: 'You', handle: 'you', desk: 'Your Desk' };

  const COPY = {
    title: 'Claus Street',
    subtitle: 'North Pole Stock Exchange',
    wordmark: 'NPSE',
    tradersLabel: 'Elf Desks',
    freeTrade: 'FREE TRADE',
    powerHour: 'POWER HOUR',
    closed: 'MARKET CLOSED',
    hintBuy: 'Pick a size, then BUY. If the price goes up, you make money.',
    hintOptions: 'Bet on the next 20 seconds. Leverage multiplies wins and losses.',
    summaryTitle: 'Closing Bell',
    newSession: 'Ring Opening Bell',
    keepTrading: 'Free Trade',
    headlines: {
      open: 'OPENING BELL: Claus Street is open. Six tickers, ten desks, five minutes.',
      power: 'POWER HOUR: one minute left on the floor.',
      close: 'CLOSING BELL: trading is halted. All open contracts settled.',
      freeTrade: 'FREE TRADE: the clock is off. Trade as long as you like.'
    }
  };

  return { TICKERS, EMBLEMS, ICONS, BOTS, YOU, COPY, START_CASH: 10000, SESSION_SECONDS: 300, POWER_HOUR_SECONDS: 60 };
})();
