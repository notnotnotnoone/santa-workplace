/* Claus Street: static data. The six tickers, their emblems, the thirteen North Pole bot desks, the Insider
 * Tip rumor deck, and the wire's headline copy. Plain data only (no DOM, no logic), read by engine.js, bots.js and app.js. */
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
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    signal: '<circle cx="12" cy="12" r="1.6"/><path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    knit: '<circle cx="9" cy="14" r="5"/><path d="M5.5 11.5c2 1 5 1 7 0M4.5 15c2.5 1 6.5 1 9 0"/><path d="M13 10l7-6M15 12l6-4"/>'
  };

  /* The thirteen bot desks on the offline floor (twelve elves and one grandma). `style` picks a brain in bots.js; `pace` is seconds between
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
    { id: 'bot-juniper', name: 'Juniper Vale', handle: 'juniper', desk: 'Headline Chaser', style: 'momentum', pace: [2, 4], size: [0.2, 0.45], favs: [] },
    { id: 'bot-pepper', name: 'Pepper Nakamura', handle: 'pepper', desk: 'Night Shift Scalper', style: 'scalper', pace: [1.4, 3], size: [0.08, 0.18], favs: [] },
    { id: 'bot-clove', name: 'Clove Ferreira', handle: 'clove', desk: 'Panic Seller', style: 'contrarian', pace: [2.5, 5.5], size: [0.15, 0.32], favs: [] },
    // The benchmark: buys a little of the big three, then goes to knit. Losing to her is the joke.
    { id: 'bot-cocoa', name: 'Auntie Cocoa', handle: 'auntie_cocoa', desk: 'Buy & Hold', style: 'holder', pace: [5, 9], size: [0.1, 0.2], favs: ['CLAUS', 'ELFD', 'SLGH'], grandma: true }
  ];

  /* Insider Tips. Each rumor hits YOUR wire first; the elves hear it when the countdown runs out, then the floor
   * stampedes. `lvl` is how much decoding it takes (3 = plain, 7 = deep North Pole lore): it sets the tag, the head
   * start and the size of the move. `moves` is what the floor does at 0s. Never show the ticker before then. */
  const RUMOR_STYLES = {
    wire: 'Terminal Wire',
    breakroom: 'Overheard',
    dispatch: 'Dispatch Radio',
    feed: 'Elfdeed Feed',
    manifest: 'Customs Manifest',
    tabloid: 'North Pole Tabloid'
  };

  const r = (lvl, style, text, ...moves) => ({ lvl, style, text, moves: moves.map(m => ({ t: m.slice(0, -1), dir: m.slice(-1) === '+' ? 1 : -1 })) });
  const RUMORS = [
    // Style 1: Deadpan Wall Street / Terminal Wire
    r(3, 'wire', 'Workshop HR leaks sudden hiring freeze across all seasonal divisions.', 'ELFD-'),
    r(4, 'wire', 'North Pole Forestry reports record spruce pulp surplus heading into December 20.', 'WRAP-'),
    r(5.5, 'wire', 'Unconfirmed: Arctic customs just detained 40 shipping crates of matte crimson titanium.', 'CLAUS-'),
    r(6, 'wire', 'Internal memo: Workshop engineering confirms WrapBox Ultra passed 45-degree corner stress testing ahead of schedule.', 'CLAUS+'),
    r(7, 'wire', 'Thermal satellites spot three straight hours of black smoke rising from Stocking Quality Control.', 'COAL+'),
    // Style 2: Overheard Breakroom / Workplace Gossip
    r(4, 'breakroom', 'Overheard in Workshop B: “We’re completely out of bows and foil—tell them to start using newspaper.”', 'WRAP+'),
    r(5, 'breakroom', 'Breakroom chatter: “They just doubled overtime pay for anyone willing to work the midnight toy belt.”', 'ELFD+'),
    r(5.5, 'breakroom', 'Sticky note on the breakroom fridge: “Stop asking Barnaby to cover—half the floor just updated their resumes.”', 'ELFD+'),
    r(6.5, 'breakroom', 'Heard outside Hangar 1: “The red-nosed one refuses to stand up until we bring out the crunchy stuff.”', 'SLGH-', 'CRRT+'),
    r(6.5, 'breakroom', 'Overheard near the chimney bay: “Half the kids in Vancouver forgot to brush for two full minutes again.”', 'COAL+'),
    // Style 3: Aviation / North Pole Dispatch Radio
    r(3.5, 'dispatch', 'Dispatch Advisory: Record tailwinds across all 39 time zones—zero rooftop turbulence forecast tonight.', 'SLGH+'),
    r(4.5, 'dispatch', 'Runway 2 closed for emergency barn quarantine; ground crews scrambling for extra winter feed.', 'SLGH-', 'CRRT+'),
    r(5.5, 'dispatch', 'OrbitCam 4K overnight audit logs massive spike in kids hiding handheld consoles under blankets.', 'COAL+', 'WRAP-'),
    r(6.5, 'dispatch', 'Polar Radar: Four optical domes just blinked offline simultaneously over the Pacific.', 'CLAUS-'),
    // Style 4: Elfdeed / Social Feed Crossover
    r(4.5, 'feed', 'Trending on Elfdeed: “Just got my signing bonus doubled to switch departments. Agree?”', 'ELFD+'),
    r(5.5, 'feed', 'Santa just posted a 600-word essay on “work-life jingle”—glassdoor ratings plummeting.', 'ELFD-'),
    r(6, 'feed', 'Barnaby Jingle just turned on #OpenToWork and 240 glitter techs liked it in three minutes.', 'ELFD+', 'WRAP-'),
    // Style 5: Leaked Shipping / Customs Manifest
    r(4.5, 'manifest', 'Port of Svalbard clears 18,000 tons of black gravel labeled “URGENT — STOCKING FILLER.”', 'COAL+'),
    r(5.5, 'manifest', 'Three freight trains of heavyweight holographic foil just got priority clearance straight to the main floor.', 'WRAP+'),
    r(6, 'manifest', 'Sector 4 greenhouses just flipped to 24-hour floodlights after an emergency requisition from the stables.', 'CRRT+'),
    r(7, 'manifest', 'Leaked invoice: “4,000,000 brushed-titanium bells — express air freight — charge to Secret Keynote Budget.”', 'CLAUS+'),
    // Style 6: North Pole Tabloid
    r(4.5, 'tabloid', 'SPOTTED: Santa walking out of the Nice List archive shaking his head with a giant red Sharpie.', 'COAL+'),
    r(5.5, 'tabloid', 'RUMOR: Comet got spooked by a 14-foot inflatable lawn T-Rex during test trials—mechanics sprinting to Runway 2.', 'SLGH-'),
    r(6.5, 'tabloid', 'PAPARAZZI: Top workshop chefs spotted panic-buying every orange vegetable south of the Arctic Circle.', 'CRRT+'),
    // Extra pool (same six styles, same calibration) so a second and third session stay fresh.
    r(3, 'wire', 'Sleigh Air cancels every test flight tonight after a fog bank swallows the whole runway.', 'SLGH-'),
    r(3.5, 'wire', 'Claus confirms the Sleigh 16 Pro ships on time, in every color, with no waitlist.', 'CLAUS+'),
    r(5, 'wire', 'Reindeer Nutrition Board quietly raises the recommended daily crunch intake by 40 percent.', 'CRRT+'),
    r(6, 'wire', 'Workshop audit: tape dispensers on Line 3 have been running dry since Tuesday and nobody filed a ticket.', 'WRAP+'),
    r(4, 'breakroom', 'Overheard at the cocoa machine: “The Nice List came in long this year. Like, really long.”', 'COAL-'),
    r(6, 'breakroom', 'Breakroom whiteboard, in all caps: “WHO KEEPS LEAVING THE STABLE DOORS OPEN AT NIGHT.”', 'SLGH-'),
    r(3.5, 'dispatch', 'Dispatch: All nine reindeer cleared fit to fly. Vet signs off with “never seen them this fast.”', 'SLGH+'),
    r(7, 'dispatch', 'Ground control asks the pilots to stop circling the vegetable plots on approach. Again.', 'CRRT+'),
    r(5, 'feed', 'Elfdeed poll: 71 percent of toy-belt elves say they would “never leave the Workshop, honestly.”', 'ELFD-'),
    r(6.5, 'feed', 'Mrs. Claus declares this “the year of the big bow” and asks every department for three per gift.', 'WRAP+'),
    r(5, 'manifest', 'Manifest flag: 600 pallets of pre-cut ribbon held at the border pending a glitter inspection.', 'WRAP+'),
    r(6.5, 'manifest', 'Shipping log: Claus orders 90,000 velvet display stands for a “retail event” it has not announced.', 'CLAUS+'),
    r(4, 'tabloid', 'EXCLUSIVE: Santa seen leaving the Coal Mine HQ after a three-hour lunch, smiling for some reason.', 'COAL+'),
    r(7, 'tabloid', 'SCANDAL: Rudolph’s agent confirms the nose is “on a break” after a dimmer-switch incident. Fog rolls in Friday.', 'SLGH-')
  ];

  /* Level -> tag, head start (seconds before the elves hear) and how hard the floor moves at 0s. */
  const TIP_LEVELS = [
    { max: 3.9, tag: 'FLASH', move: 0.075 },
    { max: 5.9, tag: 'RUMOR', move: 0.12 },
    { max: 9, tag: 'WHISPER', move: 0.17 }
  ];
  // Generous, doubled reaction windows: a stranger has to read, decode, pick a ticker, pick a bet and commit.
  const TIP_SECONDS = { 3: 6, 3.5: 7, 4: 9, 4.5: 9.5, 5: 10, 5.5: 11, 6: 13, 6.5: 14, 7: 16 };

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
      open: 'OPENING BELL: Claus Street is open. Six tickers, thirteen desks, five minutes. Watch your wire for tips.',
      power: 'POWER HOUR: one minute left on the floor.',
      close: 'CLOSING BELL: trading is halted. All open contracts settled.',
      freeTrade: 'FREE TRADE: the clock is off. Trade as long as you like.'
    }
  };

  return { TICKERS, EMBLEMS, ICONS, BOTS, YOU, COPY, RUMORS, RUMOR_STYLES, TIP_LEVELS, TIP_SECONDS, START_CASH: 10000, SESSION_SECONDS: 300, POWER_HOUR_SECONDS: 60 };
})();
