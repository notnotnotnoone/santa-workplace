/*
 * apps/elfipedia/copy.js: every word on Elfipedia lives here (ELFIPEDIA_COPY).
 *
 * [[Title]] and [[Title|display]] are internal wikilinks; unknown targets render as red links.
 * [citation needed] renders as a superscript button with a deadpan source popover.
 */
window.ELFIPEDIA_COPY = {
  site: {
    name: 'Elfipedia',
    tagline: 'The Free North Pole Encyclopedia (That Santa Technically Reviews)',
    domain: 'elfipedia.np',
    searchPlaceholder: 'Search Elfipedia (e.g. Glitter, Mrs. Claus, Coal...)',
    editReverted: 'Auto-Reverted by ElfModBot_9000: Suspected Naughty List vandalism detected. Original text restored and your chimney coordinates have been forwarded to Workshop Security.',
    appealDenied: 'Appeal Denied (reviewed in 0.04 seconds).',
    revertFooter: 'Edits reverted by ElfModBot_9000 on this device',
    publishVerb: 'Publish changes'
  },

  citeSources: [
    "Source: 'Trust me bro' — Workshop B Archives",
    "Source: overheard near Door 4, 09:14 AM sharp",
    "Source: 14,000 teddy bears (Limited Edition Disco Bears)",
    "Source: the sticky note on Santa's ClausBook",
    "Source: Workshop Wi-Fi logs (password HoHoHo123, 2021)",
    "Source: RoofReview comment by CoalReaper99",
    "Source: HR Incident Packet #2317 (Sparkle Incident)",
    "Source: Mrs. Claus. Obviously."
  ],

  articles: [
    {
      id: 'north-pole',
      title: 'North Pole',
      keys: 'geographic true magnetic pole industrial zone workshop headquarters santa claus mrs logistics rooftop delivery sleigh',
      hatnote: { before: 'For the geographic magnetic pole that elves are banned from licking, see ', link: 'Magnetic North' },
      coords: '90°N 0°E',
      infobox: {
        title: 'North Pole Industrial Zone',
        rows: [
          ['Head of PR', 'Nicholas Claus'],
          ['Actual CEO', '[[Mrs. Claus]]'],
          ['Population', '~4,812 elves, 9 unionized reindeer, 1 guy in red'],
          ['Primary Currency', 'Candy Canes / [[Coal (Monetary Policy)|Anthracite Coal]]'],
          ['Official OS', 'Claus OS X (Snow Reindeer)'],
          ['Safety Record', '0 days since last glitter incident']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'The North Pole is a high-output seasonal logistics hub and sovereign cookie-consumption zone located at 90 degrees North. Operating continuously from January 2 through December 24, the facility coordinates global rooftop deliveries using [[Sleigh 16 Pro]] hardware, [[Naughty List]] analytics, and approximately four thousand caffeine-dependent workshop elves.' },
        { heading: 'Governance & Economics', body: 'While public folklore attributes operational authority solely to Santa Claus, internal audits confirm that [[Mrs. Claus]] oversees manufacturing, hiring via Elfdeed, and budget enforcement [citation needed]. The local economy runs on a hybrid stipend of peppermint credits and [[Coal (Monetary Policy)|punitive coal reserves]].' },
        { heading: 'Notable Incidents', body: 'The facility has experienced several widely documented workplace disruptions, most notably [[The Great Glitter Spill of 2019]] in [[Workshop B]], the 2022 Naughty List column-sort error, and ongoing airspace complaints involving [[Rudolph (Lighting Patent Dispute)|Rudolph\'s high-beams]].' }
      ],
      talk: [
        { user: 'Elf_Editor_88', when: '06:12, 14 November 2019 (UTC)', indent: 0, text: 'Can we please stop editing the Safety Record field to say "3 days"? The vacuum in Workshop B literally caught fire this morning.' },
        { user: 'PR_Cupid', when: '06:19, 14 November 2019 (UTC)', indent: 1, text: 'It was a minor sparkle thermal event, not a fire. Changing it back to "Operational."' },
        { user: 'Elf_Editor_88', when: '06:23, 14 November 2019 (UTC)', indent: 1, text: 'Reverted. Stop editing from the stable Wi-Fi, Cupid, we can see your IP.' }
      ]
    },
    {
      id: 'the-great-glitter-spill-of-2019',
      title: 'The Great Glitter Spill of 2019',
      keys: 'glitter spill 2019 workshop b door 4 pallet 19 forklift hvac disco bears sparkle incident containment',
      ambox: 'This article is part of the Series on [[Workshop B]] Disasters. Please do not edit while still actively sparkling.',
      infobox: {
        title: 'The Great Glitter Spill of 2019',
        rows: [
          ['Date', 'November 14, 2019 (09:14 AM)'],
          ['Location', '[[Workshop B]], Aisle 4 (Door 4)'],
          ['Cause', 'Pallet 19 + industrial ceiling fan'],
          ['Visibility', '0.4 meters (iridescent)'],
          ['Long-term Impact', '412 elves still faintly visible from orbit']
        ]
      },
      sections: [
        { heading: 'Incident', body: 'On the morning of November 14, 2019, a pallet containing 400 pounds of industrial-grade holographic silver glitter was clipped by an unnamed forklift operator directly beneath [[Workshop B]]\'s central ventilation intake [citation needed]. Within 11 seconds, the HVAC system distributed an estimated 900 billion reflective particles across three floors, the gingerbread breakroom, and 14,000 teddy bears originally scheduled to be matte brown.' },
        { heading: 'Containment & Fallout', body: '[[Mrs. Claus]] ordered an immediate seal of Door 4 and issued emergency hot cocoa rations. An attempt to clean the corridor with a shop vacuum resulted in a static discharge now referred to in HR manuals as "The Sparkle Incident." Affected bears were rebranded as "Limited Edition Disco Bears" and shipped without incident.' },
        { heading: 'Aftermath', body: 'Every year on November 14, elves leave a moment of silence and check their pockets, where 2019 glitter continues to appear spontaneously [citation needed].' }
      ],
      talk: [
        { user: 'Barnaby_Forklift', when: '09:31, 14 November 2019 (UTC)', indent: 0, text: 'The phrase "unnamed forklift operator" is clearly pointed at me and violates neutrality. The floor was slippery from someone\'s cocoa!' },
        { user: 'Mod_Jingle_HR', when: '09:47, 14 November 2019 (UTC)', indent: 1, text: 'We literally have the badge log, Barnaby. Keeping the phrasing.' },
        { user: 'Barnaby_Forklift', when: '10:02, 14 November 2019 (UTC)', indent: 1, text: 'I am appealing this to [[Mrs. Claus]].' },
        { user: 'Mrs_Claus_Ops', when: '10:02, 14 November 2019 (UTC)', indent: 2, text: 'Denied.' }
      ]
    },
    {
      id: 'mrs-claus',
      title: 'Mrs. Claus',
      keys: 'mrs claus ceo shadow architect spouse nicholas cookie qa wifi password CEO approval rating crisis management',
      ambox: 'Note: All edits to this article require Level-5 Clearance.',
      infobox: {
        title: 'Mrs. Claus',
        rows: [
          ['Title', 'Chief Executive Officer & Shadow Architect'],
          ['Known For', 'Running the entire [[North Pole]], Cookie QA, Wi-Fi Password Custody'],
          ['Spouse', 'Nicholas Claus (Chief Brand Officer)'],
          ['Approval Rating', '99.8% (0.2% margin of error is Barnaby)']
        ]
      },
      sections: [
        { heading: 'Executive Role', body: 'Mrs. Claus is the operational mastermind behind the [[North Pole]]\'s annual global delivery miracle. While popular media portrays her primarily baking cookies, internal Workshop memos confirm she manages global supply chains, approves every senior hire on Elfdeed, signs off on [[Sleigh 16 Pro]] R&D budgets, and personally maintains the [[Naughty List]] database backups.' },
        { heading: 'Crisis Management', body: 'During [[The Great Glitter Spill of 2019]], Mrs. Claus contained the breach in under four minutes while simultaneously renegotiating Arctic airspace permits after [[Rudolph (Lighting Patent Dispute)|Rudolph\'s fourteenth ATC citation]]. It is widely believed — though officially unconfirmed — that Santa does not know the Workshop Wi-Fi password and asks her every Tuesday [citation needed].' }
      ],
      talk: [
        { user: 'Santa_Real', when: '21:07, 3 December 2024 (UTC)', indent: 0, text: 'Hey who wrote that I don\'t know the Wi-Fi password?? It\'s HoHoHo123!' },
        { user: 'IT_Elf_04', when: '21:09, 3 December 2024 (UTC)', indent: 1, text: 'Sir we changed it in 2021 after you wrote it on a sticky note on your ClausBook. Please stop posting passwords on Elfipedia.' }
      ]
    },
    {
      id: 'rudolph-lighting-patent-dispute',
      title: 'Rudolph (Lighting Patent Dispute)',
      keys: 'rudolph reindeer nose beacon lumens atc citations patent bulb dasher blitzen 2021 grievance leading navigator',
      ambox: 'The neutrality of this article is disputed by Dasher. Relevant discussion may be found on the Talk page.',
      amboxTone: 'neutrality',
      infobox: {
        title: 'Rudolph',
        rows: [
          ['Role', 'Lead Navigator / Forward Beacon'],
          ['Measured Output', '4,200 lumens (disputed)'],
          ['ATC Citations', '18 (and counting)'],
          ['Commercial Tie-In', 'Claus Beacon Pro']
        ]
      },
      sections: [
        { heading: 'Background', body: 'Following a historic low-visibility blizzard in 1939, Rudolph was promoted from reserve stable duty to lead navigator of the primary [[North Pole]] flight formation. While credited with saving Christmas Eve, his refusal to install a standard 3-stage dimmer switch has caused decades of friction with trailing reindeer and Arctic Air Traffic Control.' },
        { heading: 'The 2021 Grievance', body: 'In December 2021, Dasher and Blitzen filed a joint complaint alleging "retinal afterimages lasting up to four hours" during clear-sky test flights on the [[Sleigh 16 Pro]]. Rudolph maintained that his luminosity is a "medically protected navigational asset" and subsequently licensed his spectral signature to Claus for the Beacon Pro lineup [citation needed].' }
      ],
      talk: [
        { user: 'Dasher_Official', when: '17:45, 22 December 2021 (UTC)', indent: 0, text: '4,200 lumens is conservative. He melted frost off my antlers from six feet away.' },
        { user: 'Rudolph_Nav', when: '18:02, 22 December 2021 (UTC)', indent: 1, text: 'Stay mad in row 2, Dasher. Remember who got us through the fog.' },
        { user: 'Blitzen_Official', when: '18:15, 22 December 2021 (UTC)', indent: 1, text: 'Bro it was ONE foggy night 87 years ago!!' }
      ]
    },
    {
      id: 'coal-monetary-policy',
      title: 'Coal (Monetary Policy)',
      keys: 'coal anthracite monetary policy currency 2022 column-a sort anomaly carbon mini disciplinary hedge treasury',
      infobox: {
        title: 'North Pole Coal Standard',
        rows: [
          ['Commodity', 'Grade-A Anthracite'],
          ['Modern Replacement', 'Claus Carbon Mini ($499)'],
          ['Peak Distribution Year', '2022 (Spreadsheet Error)'],
          ['Regulated By', '[[Naughty List]] Treasury']
        ]
      },
      sections: [
        { heading: 'Economic Function', body: 'Coal serves as both a punitive disciplinary asset and an informal hedge against holiday entitlement across the [[North Pole]]. Historically distributed in raw burlap sacks, modern coal allocation has been disrupted by Claus\'s sleek, matte-black Carbon Mini hardware, which several teenagers mistook for a smart speaker and proudly placed on their nightstands [citation needed].' },
        { heading: 'The 2022 Anomaly', body: 'In December 2022, a junior analyst accidentally sorted a single column of the [[Naughty List]] spreadsheet without expanding the adjacent status column, resulting in 140 honor-roll students receiving premium anthracite while a repeat troublemaker in Ohio received a dirt bike. Following the incident, [[Mrs. Claus]] transitioned auditing to automated Claus Intelligence workflows.' }
      ],
      talk: [
        { user: 'Econ_Elf_12', when: '08:30, 5 January 2023 (UTC)', indent: 0, text: 'Should we note that coal prices dropped 14% after kids started actually liking the Carbon Mini aesthetic?' },
        { user: 'Santa_Real', when: '08:51, 5 January 2023 (UTC)', indent: 1, text: 'Yes. Honestly the anodized matte finish was too nice. Going back to lumpy rocks next year.' }
      ]
    },
    {
      id: 'naughty-list',
      title: 'Naughty List',
      keys: 'naughty list ledger appeals automatic disqualifiers methodology cloud ledger twice checked oatmeal raisin',
      ambox: 'Notice: Attempting to remove your own name from this article will trigger an automatic audit.',
      amboxTone: 'notice',
      infobox: {
        title: 'The Naughty List',
        rows: [
          ['Maintained Since', 'c. 343 AD'],
          ['Format', 'Cloud Ledger (formerly CSV)'],
          ['Appeals Granted Since 1842', '3'],
          ['Top Automatic Trigger', 'Unlabeled oatmeal raisin cookies']
        ]
      },
      sections: [
        { heading: 'Methodology', body: 'The Naughty List is a real-time behavioral ledger maintained by the [[North Pole]] Compliance Division. Every entry is checked twice under statutory mandate — once during the November preliminary audit and once on December 23 to catch last-minute fake room-cleaning surges [citation needed].' },
        { heading: 'Automatic Disqualifiers', body: 'While minor sibling disputes are weighed on a sliding scale, certain offenses result in immediate reclassification: putting an empty milk carton back in the refrigerator, writing gift demands in ALL CAPS without saying "please," rigging LEGO traps around the tree, and disguising oatmeal raisin cookies as chocolate chip (see the permanent blacklisting of 42 Oak Street on RoofReview).' },
        { heading: 'Notable Controversies', body: 'See [[Coal (Monetary Policy)]] for details on the 2022 Column-A Sort Incident.' }
      ],
      talk: [
        { user: 'Kevin_Ohio', when: '23:58, 24 December 2022 (UTC)', indent: 0, text: 'Hi can someone double check if I have to give the 2022 dirt bike back?' },
        { user: 'ElfModBot_9000', when: '23:58, 24 December 2022 (UTC)', indent: 1, text: 'Account suspended. Forwarding IP to [[Mrs. Claus]].' }
      ]
    },
    {
      id: 'sleigh-16-pro',
      title: 'Sleigh 16 Pro',
      keys: 'sleigh 16 pro titanium cruising speed mach keynote runner wax dongle cupholder orbitcam reindeer sold separately',
      infobox: {
        title: 'Sleigh 16 Pro',
        rows: [
          ['Manufacturer', 'Claus'],
          ['Cruising Speed', 'Mach 4.2'],
          ['Frame', 'Grade-5 Titanium / Matte Crimson Aluminum'],
          ['Base Price', '$4,999 (Reindeer sold separately)']
        ]
      },
      sections: [
        { heading: 'Design & Engineering', body: 'Unveiled at the annual [[North Pole]] keynote, the Sleigh 16 Pro marked the workshop\'s full transition away from 1,700-year-old wooden runners to brushed grade-5 titanium. Acoustic tests confirm zero-decibel landings on wet cedar shingles, slate, and frosted solar panels — dramatically reducing Ring doorbell triggers documented on RoofReview.' },
        { heading: 'Criticism', body: 'Independent reviewers on Sleddit praised the stabilized cocoa cupholder and OrbitCam 4K integration, while criticizing Claus\'s decision to sell reindeer separately and require a proprietary $399 Runner Wax Dongle. [[Rudolph (Lighting Patent Dispute)|Rudolph]] has also complained that the Pro Max fog-light module infringes on his core job security.' }
      ],
      talk: [
        { user: 'Sleigh_Mechanic', when: '11:26, 9 September 2025 (UTC)', indent: 0, text: 'Adding a note that you cannot replace the cupholder gasket yourself without voiding the 12-month warranty.' },
        { user: 'Claus_PR_Bot', when: '11:31, 9 September 2025 (UTC)', indent: 1, text: 'We prefer the phrasing "integrated beverage ecosystem."' }
      ]
    },
    {
      id: 'workshop-b',
      title: 'Workshop B',
      keys: 'workshop b east wing glitter door 4 gingerbread breakroom herring label maker elfslist hazard 1968',
      infobox: {
        title: 'Workshop B (East Wing)',
        rows: [
          ['Constructed', '1968'],
          ['Current Hazard Level', 'Sparkling / Elevated (Herring)'],
          ['Famous Features', 'Door 4, Broken Label Maker, Gingerbread Breakroom'],
          ['Open Elfdeed Listings', '47 (Urgently Hiring)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Workshop B is the largest, loudest, and statistically most chaotic manufacturing wing of the [[North Pole]]. Responsible for roughly 60% of high-complexity toys and 94% of all HR incident reports, the building is permanently identifiable on satellite imagery due to residual shimmer from [[The Great Glitter Spill of 2019]].' },
        { heading: 'Breakroom Policy', body: 'Following repeated morning incidents involving microwaved pickled herring in the Gingerbread Breakroom, [[Mrs. Claus]] posted a four-point laminated microwave code in 2024. Compliance remains intermittent [citation needed].' }
      ],
      talk: [
        { user: 'Polar_Bear_Security', when: '05:40, 2 February 2024 (UTC)', indent: 0, text: 'Once again, herring is high in Omega-3s and I guard the North Gate in -40 wind. Stop slandering me on Elfipedia.' },
        { user: 'Cocoa_Enjoyer', when: '06:03, 2 February 2024 (UTC)', indent: 1, text: 'Eat it on the glacier, Gary!!' }
      ]
    }
  ],

  special: {
    all: {
      title: 'All Elfipedia articles',
      note: 'Eight articles. All of them technically reviewed by Elfipedia\'s fact-checkers between cookie batches.'
    },
    disputed: {
      title: 'Disputed pages',
      note: 'Pages currently carrying maintenance, clearance, or neutrality notices. Please resolve on the Talk pages before reverting each other again.'
    },
    incidents: {
      title: 'Workshop B Incident Log',
      note: 'Curated by mods. Names redacted except Barnaby\'s.',
      entries: [
        { when: 'November 14, 2019 · 09:14 AM', what: 'The Great Glitter Spill of 2019 — Pallet 19 clipped beneath the ventilation intake at Door 4. HVAC is still iridescent.', article: 'the-great-glitter-spill-of-2019' },
        { when: 'November 2019', what: 'The Sparkle Incident — the corridor shop-VAC static discharge, now filed under "cleaning-related events" in the HR manual.', article: 'the-great-glitter-spill-of-2019' },
        { when: 'December 2022', what: 'Column-A Sort Incident — [[Coal (Monetary Policy)]]: 140 honor-roll students received premium anthracite and one Ohio repeat troublemaker received a dirt bike.', article: 'coal-monetary-policy' },
        { when: 'All of 2023', what: 'Safety Record edit war on [[North Pole]] — "0 days" vs "3 days" vs "Operational". PR_Cupid was warned.', article: 'north-pole' },
        { when: '2024', what: 'The Herring Microwave Code — four laminated points posted in the Gingerbread Breakroom. Compliance remains intermittent.', article: 'workshop-b' },
        { when: 'Ongoing', what: 'Rudolph\'s ATC citations now stand at 18. Arctic Air Traffic Control has stopped counting and started circling.', article: 'rudolph-lighting-patent-dispute' }
      ]
    }
  },

  footerLinks: [
    { label: 'About Elfipedia', pop: 'A mirror-maintained encyclopedia run by elves, for elves, under the supervision of Workshop Security.' },
    { label: 'Disclaimers', pop: 'All content is provided as-is. Errors will be reverted by ElfModBot_9000 within 0.04 seconds.' },
    { label: 'Privacy (Coal) Policy', pop: 'We keep exactly two things: your reading list, and your chimney coordinates.' },
    { label: 'Terms of Sleigh Use', pop: 'By scrolling, you agree that glitter is forever.' }
  ]
};
