/*
 * apps/storefront/copy.js: every word, price and picture slot in Claus, Santa's storefront.
 * Classic script: sets one global, STOREFRONT_COPY.
 */
window.STOREFRONT_COPY = {
  brand: 'Claus',
  currency: '$',

  /* The ribbon above the first tile. */
  ribbon: { text: 'Claus Intelligence is now built into Sleigh 16 Pro, WrapBox Studio, and OrbitCam 4K. Zero missed houses.', link: 'Explore' },

  /* Top menu: every item opens a real product flyout. */
  nav: [
    { label: 'Sleigh', product: 'sleigh-pro' },
    { label: 'WrapBox', product: 'wrapbox-studio' },
    { label: 'OrbitCam', product: 'orbitcam-4k' },
    { label: 'TimeMaster', product: 'timemaster' },
    { label: 'FlueScan', product: 'fluescan-pro' },
    { label: 'Beacon', product: 'beacon-pro' },
    { label: 'Sack', product: 'sack-air' },
    { label: 'Carbon', product: 'carbon-mini' },
    { label: 'Carrot Pro', product: 'carrot-pro' }
  ],

  quickLinks: [
    ['Sleigh 16 Pro', 'sleigh-pro'],
    ['WrapBox Studio', 'wrapbox-studio'],
    ['OrbitCam 4K', 'orbitcam-4k'],
    ['Carbon Mini', 'carbon-mini'],
    ['Carrot Pro', 'carrot-pro']
  ],

  /*
   * The catalogue: 9 original North Pole machines and magic gear.
   * Each product has 1 real finish matching its studio photo (the Buy page hides the Finish picker automatically).
   */
  products: {
    'sleigh-pro': {
      name: 'Sleigh 16 Pro', eyebrow: 'New', tagline: 'Titanium runners. Nine-reindeer architecture.',
      lead: 'Built from grade-5 titanium and matte crimson aluminum, Sleigh 16 Pro is the fastest, quietest rooftop vehicle we have ever made. It handles 39 time zones, freezing crosswinds, and steep suburban roofs without waking the dog.',
      from: 4999, heroImg: 'img/sleigh-pro.jpg',
      models: [['Standard (8-Reindeer)', 4999], ['Pro Max (9-Reindeer + Fog Light)', 6499]],
      finishes: [['Ember Red', 'ember', 'img/sleigh-pro.jpg']],
      sizes: [['2B Gifts', 0], ['4B Gifts', 600], ['8B Gifts (Global Max)', 1400]],
      highlights: [
        { title: 'Grade-5 titanium runners. Zero shingle scuffs.', body: 'A tuned suspension lands on wet cedar, slate, and solar panels with less sound than a housecat jumping off a couch.', tint: 'night', img: 'img/hl-sleigh-1.jpg' },
        { title: 'Built for Claus Intelligence.', body: 'Automatically reroutes around sudden snowstorms, newly capped chimneys, and kids who are still staring at the ceiling at 11:48 PM.', tint: 'sky', img: 'img/hl-sleigh-2.jpg' },
        { title: 'Nine-reindeer balance control.', body: 'Spreads pull evenly across Dasher through Rudolph, even when Comet gets distracted by a neighbor with way too many lawn inflatables.', tint: 'ember', img: 'img/hl-sleigh-3.jpg' },
        { title: 'Heated bench. Stabilized cupholder.', body: 'Keeps hot cocoa level through sharp banking turns over the Pacific so you never spill on a velvet coat.', tint: 'pine', img: 'img/hl-sleigh-4.jpg' }
      ],
      bigTitle: 'Mach 4. Zero hoofprints.',
      bigBody: [
        'Wooden runners worked fine for 1,700 winters. Then homeowners installed Ring doorbells, delicate terracotta tiles, and floodlights that turn on if a squirrel sneezes. Sleigh 16 Pro fixes all of it with a single frame of brushed titanium that cuts wind drag by 62 percent and keeps touchdowns completely silent.',
        'The dashboard pulls live updates from OrbitCam 4K and FlueScan Pro before you even descend past the clouds. If a golden retriever wakes up for a midnight drink of water, the route shifts two houses over and circles back ten minutes later.',
        'Every Sleigh 16 Pro ships tuned, waxed, and ready for December 24. Reindeer sold separately.'
      ],
      stats: [['4.2', 'Mach cruising speed'], ['39', 'time zones on one route'], ['0 dB', 'rooftop touchdown']]
    },

    'wrapbox-studio': {
      name: 'WrapBox Studio', eyebrow: 'Built for Claus Intelligence', tagline: '420 bows a minute. Even on a bicycle.',
      lead: 'A desktop wrapping machine built in brushed aluminum for the main workshop floor. Drop in any gift, whether it is a clean square box or a loose six-foot stuffed giraffe, and WrapBox Studio folds crisp 45-degree corners with zero visible tape.',
      from: 2499, heroImg: 'img/wrapbox-studio.jpg',
      models: [['WrapBox Studio', 2499], ['WrapBox Ultra (Oversized Bike Bay)', 3499]],
      finishes: [['Polar Silver', 'silver', 'img/wrapbox-studio.jpg']],
      sizes: [['Standard Ribbon Roll', 0], ['Infinite Spool Module', 400], ['Anti-Glitter Airlock', 700]],
      highlights: [
        { title: 'Hidden-seam tape alignment.', body: 'Hides every strip of tape so cleanly that nobody can find where to start peeling. Good luck opening it quietly at 5:30 AM.', tint: 'night', img: 'img/hl-wrapbox-1.jpg' },
        { title: 'Awkward Shape Engine.', body: 'Powered by Claus Intelligence, WrapBox Studio scans basketballs, acoustic guitars, and unboxed tricycles and invents a clean fold in 0.3 seconds.', tint: 'sky', img: 'img/hl-wrapbox-2.jpg' },
        { title: 'Anti-Glitter Airlock.', body: 'Sealed positive-pressure vents keep holographic silver sparkle strictly on the bow and completely out of Barnaby’s lunchbox.', tint: 'ember', img: 'img/hl-wrapbox-3.jpg' },
        { title: 'Unbroken scissor glide.', body: 'Slices heavyweight foil paper in one smooth pass, which every elf agrees is the best sound in the Northern Hemisphere.', tint: 'pine', img: 'img/hl-wrapbox-4.jpg' }
      ],
      bigTitle: 'Corners so sharp they deserve a keynote.',
      bigBody: [
        'Anyone can wrap a shoebox. Wrapping a toddler’s bicycle with no cardboard box at 2:00 AM on December 23 is what separates a normal person from a North Pole elf. WrapBox Studio takes the worst job in December and turns it into a three-second button press.',
        'Feed in a stack of handwritten wishlists and Claus Intelligence picks the exact paper color each kid likes best, even if they drew their favorite color in the margins with a broken crayon.',
        'Built to run nonstop from November 1 through Christmas Eve without overheating, jamming, or asking for a peppermint bark break.'
      ],
      stats: [['420', 'bows per minute'], ['45.0°', 'corner fold accuracy'], ['0%', 'escaped glitter']]
    },

    'orbitcam-4k': {
      name: 'OrbitCam 4K', eyebrow: 'New', tagline: 'Knows when you are awake. Now in 4K HDR.',
      lead: 'A compact matte-white optical dome built for polar orbit and snowy eaves. OrbitCam 4K streams live Nice-List status straight to Claus TV+ so you never land on a roof while someone is still playing handheld games under the blanket.',
      from: 299, heroImg: 'img/orbitcam-4k.jpg',
      models: [['OrbitCam 4K', 299], ['OrbitCam 4K + Chimney Lens', 449], ['OrbitCam Constellation (All Time Zones)', 999]],
      finishes: [['Fresh Snow', 'frost', 'img/orbitcam-4k.jpg']],
      sizes: [['128 GB Archive', 0], ['1 TB Full December DVR', 150]],
      highlights: [
        { title: 'Under-Blanket Glow Detection.', body: 'Spots the exact blue light of a handheld console hidden under a duvet from 400 meters away in pitch darkness.', tint: 'night', img: 'img/hl-orbitcam-1.jpg' },
        { title: 'Sink-Only Toothbrush Audit.', body: 'Directional mics tell the difference between two full minutes of brushing and running the faucet for six seconds before walking out.', tint: 'sky', img: 'img/hl-orbitcam-2.jpg' },
        { title: 'Closet Truth Sensor.', body: 'Verifies whether a bedroom was actually cleaned or if ten pounds of laundry were shoved behind a sliding door four seconds ago.', tint: 'ember', img: 'img/hl-orbitcam-3.jpg' },
        { title: 'Instant Second-Chance Replay.', body: 'Caught sharing fries with a younger sibling? OrbitCam 4K clips the moment and moves them right back to the Nice List.', tint: 'pine', img: 'img/hl-orbitcam-4.jpg' }
      ],
      bigTitle: 'Always watching. Tastefully, in 4K.',
      bigBody: [
        'For centuries, Santa relied on word of mouth and one exhausted elf perched in a pine tree with brass binoculars. OrbitCam 4K replaces guesswork with sharp 4K HDR video and live Claus TV+ feeds from every neighborhood on Earth.',
        'When a kid swears they were asleep by nine, OrbitCam 4K quietly checks the tape. When they tell their parents they did not eat the last brownie, it checks the crumbs on the counter.',
        'All video stays strictly at the North Pole and auto-deletes on December 26, except for the genuinely funny clips of kids trying to peek inside the hall closet.'
      ],
      stats: [['120', 'frames per second'], ['400 m', 'blanket-glow range'], ['0.4 s', 'Nice-List update']]
    },

    'timemaster': {
      name: 'TimeMaster Pro', eyebrow: 'New', tagline: 'Midnight, stretched to 36 hours.',
      lead: 'A solid titanium desktop and pocket time-dilation dial. One smooth turn slows the clock inside a two-mile bubble, turning an impossible single night into a calm 36-hour route with plenty of time for a second cookie.',
      from: 1299, heroImg: 'img/timemaster.jpg',
      models: [['TimeMaster', 1299], ['TimeMaster Pro (39-Zone Sync)', 1799]],
      finishes: [['Brushed Titanium', 'silver', 'img/timemaster.jpg']],
      sizes: [['Standard 24 to 36 hr', 0], ['Extended 24 to 48 hr (Relaxed Mode)', 300]],
      highlights: [
        { title: 'Glove-friendly titanium dial.', body: 'Machined with deep grip grooves so you can slow time down to 0.08x speed without taking off thick winter mittens.', tint: 'night', img: 'img/hl-timemaster-1.jpg' },
        { title: 'Hallway Freeze Button.', body: 'Hear footsteps on the stairs? Tap the side button once to pause the entire hallway for 90 seconds while you finish setting up the train set.', tint: 'ember', img: 'img/hl-timemaster-2.jpg' },
        { title: 'Zero jet lag.', body: 'Automatically adjusts across the International Date Line so you never accidentally deliver to Samoa twice in the same hour.', tint: 'sky', img: 'img/hl-timemaster-3.jpg' },
        { title: 'Sunrise tap alert.', body: 'Gives your palm a gentle buzz when dawn is four minutes away in Sydney and it is time to wrap up.', tint: 'pine', img: 'img/hl-timemaster-4.jpg' }
      ],
      bigTitle: 'Physics, politely overruled.',
      bigBody: [
        'Visiting two billion homes in one night breaks at least four laws of physics and ruins your knees. TimeMaster Pro solves the scheduling problem with a single titanium dial that slows down the neighborhood while leaving your sleigh at full speed.',
        'Drop it into the Sleigh 16 Pro console or slip it into a coat pocket before heading down a chimney. Wall clocks stop ticking, floorboards stop creaking, and the plate of milk on the coffee table stays at the exact right temperature.',
        'Tested across 140 consecutive Decembers with zero paradoxes and only one minor incident where Tuesday lasted eleven minutes too long in Ohio.'
      ],
      stats: [['36 hrs', 'per single midnight'], ['0.08x', 'slowest time setting'], ['90 s', 'hallway freeze']]
    },

    'fluescan-pro': {
      name: 'FlueScan Pro', eyebrow: '', tagline: 'Every chimney, mapped to the millimeter.',
      lead: 'A cylindrical titanium rooftop scanner that measures tight brick flues before you drop in. In a tenth of a second, FlueScan Pro checks damper position, measures ember heat, and maps every sleeping dog on the ground floor.',
      from: 799, heroImg: 'img/fluescan-pro.jpg',
      models: [['FlueScan Pro', 799], ['FlueScan Ultra (No-Chimney Key Adapter)', 1099]],
      finishes: [['Titanium', 'silver', 'img/fluescan-pro.jpg']],
      sizes: [['Standard LiDAR', 0], ['Thermal Cookie Radar', 200]],
      highlights: [
        { title: 'Millimeter flue mapping.', body: 'Tells you instantly whether an old brick chimney is an easy drop or a deep-breath-and-tuck situation.', tint: 'night', img: 'img/hl-fluescan-1.jpg' },
        { title: 'Golden Retriever Sonar.', body: 'Locates every pet on the first floor through two layers of drywall and predicts bark risk with 99.4 percent accuracy.', tint: 'sky', img: 'img/hl-fluescan-2.jpg' },
        { title: 'Ember and damper alert.', body: 'Flags closed dampers and warm logs three seconds before descent so your boots stay completely un-singed.', tint: 'ember', img: 'img/hl-fluescan-3.jpg' },
        { title: 'Homemade Cookie Check.', body: 'Thermal sensors separate fresh-baked snickerdoodles from store-bought wafers before you even touch the hearth.', tint: 'pine', img: 'img/hl-fluescan-4.jpg' }
      ],
      bigTitle: 'Look before you drop.',
      bigBody: [
        'Modern houses are full of traps: narrow flues, decorative gas logs, and mantelpiece frames balanced half an inch from the edge. FlueScan Pro maps the entire vertical shaft in 0.1 seconds so every entry is clean and quiet.',
        'If a family put out a plate of store-bought cookies, FlueScan Pro does not judge. It simply logs the data and reminds you to take a polite single bite anyway.',
        'For apartments built after 1998 with no chimney at all, FlueScan Ultra pairs directly with the workshop magic key so you can use the front door without waking anyone.'
      ],
      stats: [['0.1 mm', 'flue scan detail'], ['99.4%', 'dog detection rate'], ['0.1 s', 'full-shaft scan']]
    },

    'beacon-pro': {
      name: 'Beacon Pro', eyebrow: 'New', tagline: '4,000 nits of fog-piercing red.',
      lead: 'A brushed aluminum housing fitted with a domed ruby sapphire lens. Beacon Pro cuts through Arctic whiteouts and coastal fog for 12 miles, and snaps straight onto any lead reindeer via MagSafe whenever Rudolph takes a night off.',
      from: 299, heroImg: 'img/beacon-pro.jpg',
      models: [['Beacon Pro', 299], ['Beacon Ultra (Blizzard Rated)', 399]],
      finishes: [['Rudolph Red', 'ember', 'img/beacon-pro.jpg']],
      sizes: [['MagSafe Nose Mount', 0], ['Full Reindeer Harness Kit', 99]],
      highlights: [
        { title: '4,000 nits of ruby clarity.', body: 'Cuts through 12 miles of freezing fog while keeping glare low enough that commercial pilots never have to file a weird report.', tint: 'ember', img: 'img/hl-beacon-1.jpg' },
        { title: 'One-click MagSafe fit.', body: 'Snaps onto Dasher, Blitzen, or Kevin in Stall 10 in one second flat if Rudolph calls in sick.', tint: 'night', img: 'img/hl-beacon-2.jpg' },
        { title: 'Zero heat buildup.', body: 'Cold-sink aluminum keeps the sapphire glass cool to the touch so your lead navigator stays comfortable at 30,000 feet.', tint: 'sky', img: 'img/hl-beacon-3.jpg' },
        { title: 'Ten-minute stable charge.', body: 'Plug in via USB-C between test flights and get a full trans-Pacific run before the reindeer finish their carrots.', tint: 'pine', img: 'img/hl-beacon-4.jpg' }
      ],
      bigTitle: 'Never let fog delay Q4 again.',
      bigBody: [
        'Betting the entire Christmas Eve supply chain on one genetically unusual reindeer was always a huge operational risk. Beacon Pro brings reliable, repeatable fog optics to every single reindeer in the barn.',
        'Milled from a solid block of recycled North Pole aluminum and sealed against sleet down to minus 50 degrees, it handles freezing rain, hail, and enthusiastic sniffing without a scratch.',
        'Rudolph was consulted during testing and gave it four out of five hooves, noting only that his own nose still looks slightly better in photos.'
      ],
      stats: [['4,000', 'peak nits'], ['12 mi', 'blizzard visibility'], ['9', 'compatible reindeer']]
    },

    'sack-air': {
      name: 'Sack Air', eyebrow: '', tagline: 'Impossibly light. Infinitely deep.',
      lead: 'Tailored in matte crimson cashmere-velvet with brushed silver toggles and a bottomless interior pocket. Sack Air holds four billion wrapped gifts while weighing a flat 2.7 pounds on your shoulder.',
      from: 899, heroImg: 'img/sack-air.jpg',
      models: [['2-Billion-Toy', 899], ['4-Billion-Toy Max', 1299]],
      finishes: [['Velvet Ember', 'ember', 'img/sack-air.jpg']],
      sizes: [['Standard Cinch', 0], ['Self-Sorting Interior', 200]],
      highlights: [
        { title: '2.7 pounds, completely full.', body: 'Pack one wooden train or four billion game consoles. Sack Air weighs the exact same amount either way so your lower back survives December.', tint: 'ember', img: 'img/hl-sack-1.jpg' },
        { title: 'Auto-Sort Reach.', body: 'Reach inside and the exact box for the exact living room you are standing in floats straight to your fingers. Zero digging in the dark.', tint: 'night', img: 'img/hl-sack-2.jpg' },
        { title: 'Zero-crush dividers.', body: 'Delicate glass ornaments travel right next to bowling balls without a single cracked corner.', tint: 'sky', img: 'img/hl-sack-3.jpg' },
        { title: 'Soot-proof velvet.', body: 'One quick shake knocks off chimney ash, snow, and accidental snickerdoodle crumbs.', tint: 'pine', img: 'img/hl-sack-4.jpg' }
      ],
      bigTitle: 'Four billion gifts. One shoulder.',
      bigBody: [
        'Old burlap sacks sagged, tore on chimney bricks, and forced you to dig around for ten minutes while a housecat stared at you from the sofa. Sack Air replaces all of that with structured velvet folds and instant spatial sorting.',
        'No matter how full it gets, the outside stays compact enough to fit down a standard 14-inch brick flue without knocking over a single framed family photo on the mantel.',
        'Every Sack Air is stitched at the North Pole and backed by our lifetime seam guarantee, even if you load an entire neighborhood’s worth of trampolines at once.'
      ],
      stats: [['2.7 lbs', 'fully loaded weight'], ['4B', 'gift capacity'], ['0.0 s', 'digging time']]
    },

    'carbon-mini': {
      name: 'Carbon Mini', eyebrow: '', tagline: 'Matte black. Responsibly mined. 40% more disappointing.',
      lead: 'A single sculptural lump of raw anthracite coal, inspected by hand for maximum matte minimalism. When every Second-Chance warning has been ignored, Carbon Mini sends a clear, quiet message without staining the carpet.',
      from: 19, heroImg: 'img/carbon-mini.jpg',
      models: [['Carbon Mini (Single)', 19], ['Carbon Pro (Stocking Pack)', 49], ['Carbon Max (5 lbs)', 99]],
      finishes: [['Obsidian', 'night', 'img/carbon-mini.jpg']],
      sizes: [['Standard Matte', 0], ['Gift Wrapped (Cruel)', 10]],
      highlights: [
        { title: 'Pure matte anthracite.', body: 'No shine, no sparkle, no false hope. Just raw mineral disappointment in a classic stocking-sized block.', tint: 'night', img: 'img/hl-carbon-1.jpg' },
        { title: 'Optional cruel wrapping.', body: 'Have WrapBox Studio hide Carbon Mini inside an oversized video-game box for maximum Christmas-morning silence.', tint: 'ember', img: 'img/hl-carbon-2.jpg' },
        { title: 'Zero-dust clear coat.', body: 'Sealed so parents never have to vacuum black powder out of a white wool stocking at 7:00 AM.', tint: 'sky', img: 'img/hl-carbon-3.jpg' },
        { title: 'Full trade-in value.', body: 'Bring it back next December once they start sharing their fries again and we will swap it for a real gift.', tint: 'pine', img: 'img/hl-carbon-4.jpg' }
      ],
      bigTitle: 'Disappointment, perfected.',
      bigBody: [
        'Honestly, we hate shipping Carbon Mini. Every kid gets automatic Second-Chance Nice List upgrades all year long. We practically beg people to qualify for toys.',
        'Still, if someone hid broccoli inside the couch cushions in October and blamed the family dog with a straight face, standards have to mean something. Carbon Mini makes the point in complete silence.',
        'Available in Single, Stocking Pack, and Carbon Max (five full pounds) for truly historic sibling betrayals.'
      ],
      stats: [['40%', 'more disappointing'], ['0%', 'stocking dust'], ['5 lbs', 'Carbon Max weight']]
    },

    'carrot-pro': {
      name: 'Carrot Pro', eyebrow: '', tagline: 'Organic. Precision-grown. Compatible with all 9 models.',
      lead: 'Grown in Hangar 4 hydroponics under calibrated polar-daylight lamps, Carrot Pro gives the entire reindeer fleet peak crunch and steady climb power across 39 time zones. Grocery-store carrots may reduce altitude by up to 14 percent.',
      from: 49, heroImg: 'img/carrot-pro.jpg',
      models: [['Single', 49], ['Nine-Pack (Full Fleet)', 399]],
      finishes: [['Harvest', 'ember', 'img/carrot-pro.jpg']],
      sizes: [['Standard Crunch', 0], ['Aerospace Crisp', 20]],
      highlights: [
        { title: 'Calibrated beta-carotene.', body: 'Grown for clear night vision over dark oceans so nobody drifts three miles off course over Iceland.', tint: 'ember', img: 'img/hl-carrot-1.jpg' },
        { title: 'Universal nine-reindeer fit.', body: 'Tested and signed off by Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donner, Blitzen, and Rudolph.', tint: 'pine', img: 'img/hl-carrot-2.jpg' },
        { title: 'Certified 68-decibel snap.', body: 'Every single Carrot Pro is acoustically checked for a loud, deeply satisfying crunch before leaving Hangar 4.', tint: 'sky', img: 'img/hl-carrot-3.jpg' },
        { title: 'Zero transit bruising.', body: 'Arrives in a molded recycled tray so the leafy green top looks fresh out of the greenhouse.', tint: 'night', img: 'img/hl-carrot-4.jpg' }
      ],
      bigTitle: 'Fuel for 30,000 feet.',
      bigBody: [
        'Kids leave out supermarket carrots with the best intentions, and the reindeer genuinely appreciate every single one. Still, when you are pulling four billion wrapped gifts against a North Atlantic headwind, ordinary produce just cannot keep up.',
        'Carrot Pro is grown one millimeter at a time in our cleanest hydroponic bay, with balanced water crispness and zero bend.',
        'Important storage note: do not leave an open Nine-Pack near Stall 10. Kevin will eat all nine in under forty seconds and pretend he saw a raccoon do it.'
      ],
      stats: [['68 dB', 'certified crunch'], ['9', 'reindeer supported'], ['+14%', 'headwind climb']]
    }
  },

  /* The three full-width tiles at the top. */
  heroes: [
    { product: 'sleigh-pro', tone: 'light', title: 'Sleigh 16 Pro', sub: 'Titanium runners. Nine-reindeer architecture. Built for Claus Intelligence.', img: 'img/sleigh-pro.jpg', imgSize: '1440 × 520', layout: 'stack' },
    { product: 'wrapbox-studio', tone: 'dark', title: 'WrapBox Studio', sub: '420 bows a minute. Even on an unboxed bicycle.', img: 'img/wrapbox-studio.jpg', imgSize: '1440 × 520', layout: 'stack', buyOnly: true },
    { product: 'orbitcam-4k', tone: 'light', title: 'OrbitCam 4K', sub: 'Knows when you are awake. Now in 4K HDR with Spatial Audio.', img: 'img/orbitcam-4k.jpg', imgSize: '760 × 600', layout: 'side' }
  ],

  /* The two-by-three grid under the heroes. */
  tiles: [
    { product: 'timemaster', tone: 'dark', title: 'TimeMaster Pro', sub: 'Midnight, stretched to 36 hours.', img: 'img/timemaster.jpg', imgSize: '700 × 400', textBottom: true },
    { product: 'fluescan-pro', tone: 'light', title: 'FlueScan Pro', sub: 'Every chimney, mapped to the millimeter.', img: 'img/fluescan-pro.jpg', imgSize: '700 × 400' },
    { product: 'beacon-pro', tone: 'light', title: 'Beacon Pro', sub: '4,000 nits of fog-piercing red.', img: 'img/beacon-pro.jpg', imgSize: '700 × 400' },
    { product: 'sack-air', tone: 'light', title: 'Sack Air', sub: 'Holds 4 billion toys. Weighs 2.7 pounds.', img: 'img/sack-air.jpg', imgSize: '700 × 400' },
    { product: 'carbon-mini', tone: 'dark', title: 'Carbon Mini', sub: 'Responsibly mined. 40% more disappointing.', img: 'img/carbon-mini.jpg', imgSize: '700 × 400' },
    { product: 'carrot-pro', tone: 'light', title: 'Carrot Pro', sub: 'Precision-grown. Compatible with all 9 models.', img: 'img/carrot-pro.jpg', imgSize: '700 × 400' }
  ],

  /* The sliding gallery: Claus TV+ Original Series. */
  gallery: {
    title: 'Claus TV+. Always watching, in 4K.',
    slides: [
      { label: 'Claus TV+', title: 'Did He Brush His Teeth?', note: 'Season 4. He ran the faucet for six seconds and walked out. Streaming in 4K HDR.', cta: 'Stream now', img: 'img/tv-toothbrush.jpg', tint: 'ember' },
      { label: 'Claus TV+', title: 'Asleep (Allegedly)', note: 'An 11:45 PM thriller starring a kid hiding a handheld console under the blanket.', cta: 'Watch now', img: 'img/tv-asleep.jpg', tint: 'night' },
      { label: 'Claus TV+', title: 'The Closet Peek', note: 'Can Timmy locate his wrapped bicycle before December 25? Filmed in Spatial Audio.', cta: 'Watch now', img: 'img/tv-closet.jpg', tint: 'pine' },
      { label: 'Claus TV+', title: 'Shared Her Fries', note: 'The heartwarming documentary that moved one sister from Maybe to Nice in 0.4 seconds.', cta: 'Stream now', img: 'img/tv-fries.jpg', tint: 'sky' },
      { label: 'Claus TV+', title: 'Cookies: Kitchen 4B', note: 'Slow-motion 4K coverage of freshly baked snickerdoodles cooling on the counter.', cta: 'Watch now', img: 'img/tv-cookies.jpg', tint: 'gold' }
    ]
  },

  /* Fallback product page labels and shared bottom section. */
  page: {
    hero: 'Built at the North Pole. Ready for one very long night.',
    highlightsTitle: 'Closer look.',
    highlights: [
      { title: 'Built for Claus Intelligence.', body: 'Automatic Second-Chance Nice List upgrades across every time zone.', tint: 'night', img: 'img/orbitcam-4k.jpg' },
      { title: 'Tested at minus 40 degrees.', body: 'Ready for 30,000 feet, freezing rain, and tight brick flues.', tint: 'sky', img: 'img/sleigh-pro.jpg' }
    ],
    bigTitle: 'Faster. Quieter. Jollier.',
    bigImg: 'img/sleigh-pro.jpg',
    bigBody: 'Every detail of {name} was built for a single 24-hour delivery window across 39 time zones.',
    stats: [['39', 'time zones on one route'], ['0 dB', 'rooftop touchdown'], ['4K HDR', 'Claus TV live feed']],
    whyTitle: 'Literally the only place to buy {name}.',
    why: [
      ['Claus Trade-In', 'Turn in last winter’s sleigh gear for credit toward your next {name}.'],
      ['Free overnight delivery', 'Standard 1-to-2-day shipping. Significantly faster on December 24.'],
      ['Workshop Specialist', 'Shop one on one with a Senior Elf, online or at Hangar 1.'],
      ['Personal setup', 'We transfer your Nice List and calibrate all nine reindeer free.']
    ]
  },

  buy: {
    title: 'Buy {name}',
    modelHeading: 'Model.', modelHint: 'Which is best for your route?',
    finishHeading: 'Finish.', finishHint: 'Pick your favourite.',
    sizeHeading: 'Configuration.', sizeHint: 'How much December is right for you?',
    deliver: 'Free delivery', deliverNote: 'In stock. Arrives between 11:59:00 PM and 11:59:00.004 PM on Dec 24.',
    pickup: 'Workshop Pickup', pickupNote: 'Ready today at North Pole Hangar 1.',
    add: 'Add to Bag'
  },

  bag: {
    title: 'Review your bag.', empty: 'Your bag is empty.', emptyNote: 'Free delivery worldwide is literally our entire business model.',
    flyEmpty: 'Your Bag is empty.', checkout: 'Check Out', checkoutDone: 'Order confirmed. Your sleigh dispatch is scheduled for December 24.',
    subtotal: 'Subtotal', shipping: 'Shipping', free: 'FREE', total: 'Total', remove: 'Remove',
    profile: ['Bag', 'Nice List', 'Orders', 'Workshop ID', 'Sign in']
  },

  footnotes: [
    '1. Sleigh 16 Pro noise testing conducted over 1,400 suburban roofs with sleeping golden retrievers on the ground floor. Reindeer sold separately.',
    '2. Claus Intelligence requires Sleigh 16 Pro, WrapBox Studio, or OrbitCam 4K. Second-Chance Nice List upgrades are automatic and free.',
    '3. OrbitCam 4K "Asleep (Allegedly)" detects glowing handheld screens under blankets up to 400 meters. Footage deletes on December 26.',
    '4. Carrot Pro is grown in Hangar 4 hydroponics. Compatible with Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donner, Blitzen, and Rudolph.',
    '5. Carbon Mini is responsibly mined and intentionally matte. Cruel gift wrapping inside an oversized video-game box is available at checkout.'
  ],

  footer: [
    [{ title: 'Shop and Learn', links: ['Store', 'Sleigh', 'WrapBox', 'OrbitCam', 'TimeMaster', 'FlueScan', 'Beacon', 'Sack', 'Carbon', 'Carrot Pro'] },
     { title: 'Claus Wallet', links: ['Cookie Pay', 'Elf Card', 'North Pole Cash'] }],
    [{ title: 'Account', links: ['Manage Your Workshop ID', 'Claus Store Account', 'Nice List Cloud'] },
     { title: 'Entertainment', links: ['Claus One', 'Claus TV+', 'Claus Carols', 'Workshop Arcade', 'Reindeer Fitness+', 'North Pole News'] }],
    [{ title: 'Claus Store', links: ['Find a Hangar', 'Elf Bar', 'Today at the Pole', 'Sleigh Reservations', 'Winter Camp', 'Claus Trade-In', 'Order Status', 'Shopping Help'] }],
    [{ title: 'For Logistics', links: ['Claus and Delivery', 'Shop for Sleighs'] },
     { title: 'For Elves', links: ['Workshop Gear', 'Shop for WrapBox'] },
     { title: 'For Reindeer', links: ['Flight Operations', 'Shop Carrot Pro'] }],
    [{ title: 'Claus Values', links: ['Accessibility', 'Zero-Scuff Roofs', 'Privacy', 'Second-Chance Policy', 'Cookie Standards'] },
     { title: 'About Claus', links: ['Newsroom', 'Leadership', 'Elfdeed Careers', 'Ethics & Compliance', 'Events', 'Contact Claus'] }]
  ],
  footerMore: 'More ways to shop: Visit Hangar 1 at the North Pole, or leave a note by the fireplace with a plate of cookies.',
  legal: ['Copyright © 2026 Claus Inc. All rights reserved.', 'Privacy Policy', 'Terms of Use', 'Chimney Access', 'Legal', 'Site Map'],
  region: 'North Pole (English)'
};
