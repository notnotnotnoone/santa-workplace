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
    "Source: Mrs. Claus. Obviously.",
    "Source: minutes of the Cocoa Ration emergency meeting (quorum: 3 elves, 1 bear)",
    "Source: Gary's incident clipboard, North Gate booth",
    "Source: Elfdeed job posting #0447 (47 applicants, 0 survivors of the group interview)",
    "Source: chimney soot analysis, RoofReview Labs"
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
          ['Founded', 'c. 343 AD (incorporated 1823, re-incorporated after the great cookie fire)'],
          ['Primary Currency', 'Candy Canes / [[Coal (Monetary Policy)|Anthracite Coal]]'],
          ['Official OS', 'Claus OS X (Snow Reindeer)'],
          ['Time Zone', 'Always December 24 minus one'],
          ['Safety Record', '0 days since last glitter incident']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'The North Pole is a high-output seasonal logistics hub and sovereign cookie-consumption zone located at 90 degrees North. Operating continuously from January through December, the facility coordinates global rooftop deliveries using [[Sleigh 16 Pro]] hardware, [[Naughty List]] analytics, [[RoofReview]] chimney ratings, and approximately four thousand caffeine-dependent workshop elves. Visitors describe the Pole as smelling faintly of cinnamon, ozone, and emergency cocoa; residents describe it as smelling faintly of other residents [citation needed]. The site is not to be confused with [[Magnetic North]], which elves are banned from licking.' },
        { heading: 'Etymology', body: 'Early Norse sailors called the region Nordpol, meaning "top of everything, do not build here." The modern name dates to the 1823 incorporation charter, in which [[Santa Claus]] reportedly signed his name three inches tall and drew a sleigh in the margin. Elvish-language scholars note the Elvish word for the Pole, Pol-Noel, translates roughly as "the place where the cocoa never runs out (except 2019)," a reference to the [[Gingerbread Breakroom (Microwave Code)|breakroom]] outage that linguists call the saddest etymology on record.' },
        { heading: 'History', body: 'Founded around 343 AD as a one-man toy bench in a snowdrift, the Pole industrialized in 1823 when [[Mrs. Claus]] introduced the radical concept of "writing things down." The 1939 low-visibility blizzard nearly ended December operations until [[Rudolph (Lighting Patent Dispute)|Rudolph]] was promoted from reserve stable duty to lead navigator. The postwar boom brought [[Workshop B]] online in 1968, RoofReview in 2016, and the titanium-runner era with the [[Sleigh 16 Pro]]. Historians divide Pole history into three eras: Before Glitter, Glitter (November 14, 2019, 09:14 AM), and After Glitter, in which glitter is still found.' },
        { heading: 'Geography & Climate', body: 'The Pole sits atop shifting sea ice, several kilometers of laminated paperwork, and one (1) very patient glacier. Winter temperatures average -40, which North Gate guard Gary describes as "honestly fine if you eat enough herring." Summers are a single Tuesday in July during which the entire facility simultaneously takes a photograph of the sun and returns to work. The glow visible from orbit is 60 percent aurora borealis and 40 percent residual shimmer from [[The Great Glitter Spill of 2019]] [citation needed].' },
        { heading: 'Governance & Economics', body: 'While public folklore attributes operational authority solely to [[Santa Claus]], internal audits confirm that [[Mrs. Claus]] oversees manufacturing, hiring via [[Elfdeed]], and budget enforcement [citation needed]. Nicholas holds the title of Chief Brand Officer and contributes waving, tasting, and an annual keynote. The local economy runs on a hybrid stipend of peppermint credits and [[Coal (Monetary Policy)|punitive coal reserves]], with inflation pegged to the price of marshmallows and the mood of the cocoa machine, which has been out of order since 2019.' },
        { heading: 'Infrastructure', body: 'Core facilities include [[Workshop B]] (manufacturing, HR incidents), the [[Gingerbread Breakroom (Microwave Code)|Gingerbread Breakroom]] (morale, herring disputes), the North Gate booth (Gary), the stable block (nine unionized reindeer), and the server room housing [[ElfModBot_9000]] and the [[Naughty List]] cloud ledger. Power is supplied by a geothermal vent, three wind turbines shaped like candy canes "for morale," and one exercise bike that [[Santa Claus]] used twice in 1997.' },
        { heading: 'Culture', body: 'Pole culture revolves around Q4, the sacred production quarter during which accounts are disabled, user pages are frozen, and the phrase "we will fix it in January" is legally binding. Annual rituals include the November 14 pocket-check (see [[The Great Glitter Spill of 2019]]), the Door 4 cocoa ceremony, and the Workshop B holiday party, at which [[Santa Claus]] is contractually forbidden from touching the forklift. The unofficial motto, stenciled above Door 4, reads: BY SCROLLING, YOU AGREE THAT GLITTER IS FOREVER.' },
        { heading: 'Notable Incidents', body: 'The facility has experienced several widely documented workplace disruptions, most notably [[The Great Glitter Spill of 2019]] in [[Workshop B]], the 2022 Naughty List column-sort error (see [[Coal (Monetary Policy)]]), ongoing airspace complaints involving [[Rudolph (Lighting Patent Dispute)|Rudolph\'s high-beams]], the 1987 Tongue Incident at [[Magnetic North]], the Oak Street oatmeal raisin scandal documented on [[RoofReview]], and the [[Gingerbread Breakroom (Microwave Code)|breakroom herring question]], which remains unresolved. The full log is maintained in the [[Workshop B Incident Log]].' },
        { heading: 'Reception', body: 'RoofReview reviewers rate the Pole itself five chimneys for ambition and two chimneys for parking. [[Sleddit]] threads praise the cocoa protocol while criticizing the 11-month [[Elfdeed]] hiring pipeline. Arctic Air Traffic Control declined to comment but has started circling. External auditors gave the facility a clean bill of health and were last seen sparkling faintly as they boarded their plane [citation needed].' },
        { heading: 'See Also', body: 'Related entries include [[Mrs. Claus]], [[Santa Claus]], [[Workshop B]], [[Magnetic North]], [[Naughty List]], [[RoofReview]], [[Elfdeed]], [[Emergency Cocoa Ration]], [[Sleigh 16 Pro]], and [[ElfModBot_9000]].' }
      ],
      talk: [
        { user: 'Elf_Editor_88', when: '06:12, 14 November 2019 (UTC)', indent: 0, text: 'Can we please stop editing the Safety Record field to say "3 days"? The vacuum in Workshop B literally caught fire this morning.' },
        { user: 'PR_Cupid', when: '06:19, 14 November 2019 (UTC)', indent: 1, text: 'It was a minor sparkle thermal event, not a fire. Changing it back to "Operational."' },
        { user: 'Elf_Editor_88', when: '06:23, 14 November 2019 (UTC)', indent: 1, text: 'Reverted. Stop editing from the stable Wi-Fi, Cupid, we can see your IP.' },
        { user: 'Glacier_Historian', when: '11:02, 4 January 2024 (UTC)', indent: 0, text: 'Proposing a "Before Glitter / After Glitter" era convention for all Pole history sections. The 09:14 timestamp should be standardized across articles.' },
        { user: 'Mod_Jingle_HR', when: '11:20, 4 January 2024 (UTC)', indent: 1, text: 'Approved in principle. Please nobody use this as an excuse to re-litigate whose forklift it was.' }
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
          ['Material', '400 lbs holographic silver glitter (~900 billion particles)'],
          ['Visibility', '0.4 meters (iridescent)'],
          ['Casualties', '14,000 teddy bears (matte brown, rebranded)'],
          ['Long-term Impact', '412 elves still faintly visible from orbit']
        ]
      },
      sections: [
        { heading: 'Background', body: 'By autumn 2019, [[Workshop B]] was running 11 percent ahead of production targets and 400 percent ahead of its HR incident quota. A bulk order of industrial-grade holographic silver glitter — Pallet 19, signed for at 08:58 AM by an operator whose badge log HR declines to unseal — was staged directly beneath the central ventilation intake of Aisle 4. The intake grate, installed in 1968 and last inspected during the Carter administration, had openings precisely glitter-sized. Safety officer notes from October 2019 read, in full: "Pallet 19 placement: bold. Recommend cocoa." The cocoa was not issued [citation needed].' },
        { heading: 'Incident', body: 'On the morning of November 14, 2019, at 09:14 AM sharp, Pallet 19 was clipped by an unnamed forklift operator directly beneath [[Workshop B]]\'s central ventilation intake [citation needed]. Within 11 seconds, the HVAC system distributed an estimated 900 billion reflective particles across three floors, the [[Gingerbread Breakroom (Microwave Code)|gingerbread breakroom]], and 14,000 teddy bears originally scheduled to be matte brown. Eyewitnesses describe a sound "like a chandelier clearing its throat," followed by total iridescent whiteout. Door 4\'s emergency seal engaged automatically; the seal is still glittery.' },
        { heading: 'Containment & Fallout', body: '[[Mrs. Claus]] ordered an immediate seal of Door 4 and issued [[Emergency Cocoa Ration|emergency cocoa rations]] at 09:18 AM, four minutes after the spill. An attempt to clean the corridor with a shop vacuum resulted in a static discharge now referred to in HR manuals as "The Sparkle Incident" (see HR Incident Packet #2317). Affected bears were rebranded as "Limited Edition Disco Bears" and shipped without incident; they remain the fastest-selling plush in Pole history. Aisle 4 was declared a shimmer zone, a designation it retains.' },
        { heading: 'Investigation', body: 'The official inquiry, chaired by [[Mrs. Claus]] and minuted by a still-sparkling intern, identified three contributing factors: pallet placement, the 1968 intake grate, and "forklift enthusiasm." The operator, widely understood to be Barnaby (see Talk), maintains the floor was slippery from someone\'s cocoa. The badge log says otherwise. Recommendations included relocating all glitter storage, replacing the intake grate, and issuing cocoa preemptively — of which exactly one (the cocoa) was implemented.' },
        { heading: 'Cultural Impact', body: 'The Spill is the defining event of modern Pole life. The phrase "09:14" is now Workshop slang for any preventable catastrophe ("the microwave herring was a real 09:14"). [[Elfdeed]] posting #0447 for an HVAC Glitter Remediation Specialist has been open ever since, with 47 applicants and zero survivors of the group interview. Disco Bears trade at triple retail among collectors, and satellite imagery of [[Workshop B]] remains permanently identifiable by shimmer.' },
        { heading: 'Commemoration', body: 'Every year on November 14, elves observe a moment of silence at 09:14 AM and check their pockets, where 2019 glitter continues to appear spontaneously [citation needed]. The Door 4 cocoa ceremony follows, using the breakroom microwave under the four-point code. [[Santa Claus]] attends annually and is contractually forbidden from touching the forklift during the ceremony, a clause added after the 2021 commemoration.' },
        { heading: 'Aftermath', body: 'Long-term monitoring shows 412 elves remain faintly visible from orbit, down from a 2020 peak of 438. The HVAC filters are replaced quarterly and immediately glittery. Pallet numbering now skips from 18 to 20. The vacuum involved in the Sparkle Incident is preserved in the Workshop B lobby under glass, still faintly humming, still faintly sparkling.' },
        { heading: 'See Also', body: 'See [[Workshop B]], [[North Pole]], [[Emergency Cocoa Ration]], [[Mrs. Claus]], and [[Elfdeed]] posting #0447.' }
      ],
      talk: [
        { user: 'Barnaby_Forklift', when: '09:31, 14 November 2019 (UTC)', indent: 0, text: 'The phrase "unnamed forklift operator" is clearly pointed at me and violates neutrality. The floor was slippery from someone\'s cocoa!' },
        { user: 'Mod_Jingle_HR', when: '09:47, 14 November 2019 (UTC)', indent: 1, text: 'We literally have the badge log, Barnaby. Keeping the phrasing.' },
        { user: 'Barnaby_Forklift', when: '10:02, 14 November 2019 (UTC)', indent: 1, text: 'I am appealing this to [[Mrs. Claus]].' },
        { user: 'Mrs_Claus_Ops', when: '10:02, 14 November 2019 (UTC)', indent: 2, text: 'Denied.' },
        { user: 'DiscoBear_Collector', when: '14:22, 3 December 2022 (UTC)', indent: 0, text: 'Can the article confirm the current resale value of a mint-condition Disco Bear? Mine is still in the iridescent wrapper.' },
        { user: 'Econ_Elf_12', when: '14:40, 3 December 2022 (UTC)', indent: 1, text: 'Triple retail and climbing. Do NOT open the wrapper. The wrapper is 2019.' }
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
          ['In Office Since', 'Before records (records begin with her)'],
          ['Appeals Granted', '3 (since 1842)'],
          ['Approval Rating', '99.8% (0.2% margin of error is Barnaby)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Mrs. Claus is the operational mastermind behind the [[North Pole]]\'s annual global delivery miracle. While popular media portrays her primarily baking cookies, internal Workshop memos confirm she manages global supply chains, approves every senior hire on [[Elfdeed]], signs off on [[Sleigh 16 Pro]] R&D budgets, and personally maintains the [[Naughty List]] database backups. Her official title is Chief Executive Officer & Shadow Architect; her unofficial title, used in forklift-adjacent contexts, is simply "Ma\'am."' },
        { heading: 'Early Life', body: 'Biographical details are classified Level-5, but declassified minutes confirm she invented the double-check ("checked twice," see [[Naughty List]] methodology), the [[Emergency Cocoa Ration]] doctrine, and the laminated notice as a management instrument. She met Nicholas Claus when he was "a jolly fellow with a bench and no process." Within a year there was a ledger, a roster, and a Wi-Fi password she has changed every year since 2021 without telling him [citation needed].' },
        { heading: 'Executive Role', body: 'Mrs. Claus runs manufacturing through [[Workshop B]], staffing through [[Elfdeed]], and morale through cocoa. Every senior hire is personally approved by her; the 11-month average time-to-hire is reportedly the time her pen hovers over the word "no." Budget enforcement is absolute: the [[Sleigh 16 Pro]] titanium upgrade was approved only after acoustic tests proved zero-decibel landings on frosted solar panels, and the $399 Runner Wax Dongle required a separate hearing.' },
        { heading: 'Cookie Quality Assurance', body: 'Contrary to folklore, Cookie QA is a rigorous analytical program, not a hobby. Each December 24, exactly one cookie per household is sampled under protocol (two at houses "that leave out the good kind," per a standing executive waiver for [[Santa Claus]]). The oatmeal raisin classification program — see the Oak Street scandal on [[RoofReview]] — is administered from her office, and unlabeled oatmeal raisin remains a top automatic trigger on the [[Naughty List]].' },
        { heading: 'Crisis Management', body: 'During [[The Great Glitter Spill of 2019]], Mrs. Claus contained the breach in under four minutes, issued [[Emergency Cocoa Ration|emergency cocoa rations]] at Door 4, and simultaneously renegotiated Arctic airspace permits after [[Rudolph (Lighting Patent Dispute)|Rudolph\'s fourteenth ATC citation]]. During the 2022 Column-A Sort Incident she transitioned auditing to automated Claus Intelligence workflows and issued apology marshmallows. Her average appeal response time is 0.04 seconds; her most famous ruling remains a single word: "Denied." It is widely believed — though officially unconfirmed — that [[Santa Claus]] does not know the Workshop Wi-Fi password and asks her every Tuesday [citation needed].' },
        { heading: 'The Laminated Notices', body: 'Scholars of Pole administration recognize the laminated notice as her signature instrument of state: the four-point microwave code in the [[Gingerbread Breakroom (Microwave Code)|Gingerbread Breakroom]], Decree 88-B banning tongue contact with [[Magnetic North]], and the Door 4 cocoa ceremony protocol. Each is printed, laminated, and enforced by Gary (reluctantly). Compliance is intermittent; authority is absolute.' },
        { heading: 'Relationship with Santa', body: 'Nicholas Claus reports directly to his spouse under the current org chart, a fact he announces at every keynote to warm laughter. She describes him, on the record, as "irreplaceable at waving." Off the record, the Talk page of this very article records her longest published sentence: "Noted. Back to the sleigh, Nicholas." Workshop consensus holds the marriage is the Pole\'s load-bearing structure; the glacier, the servers, and Gary\'s booth all rest upon it metaphorically [citation needed].' },
        { heading: 'Legacy & Reception', body: 'Approval stands at 99.8 percent, with the remaining 0.2 percent attributed to Barnaby and one microwave-herring partisan. [[ElfModBot_9000]] defers to her rulings; RoofReview attributes the Oak Street blacklisting to her enforcement division; [[Elfdeed]] candidates name-check her in all 400-word glitter essays. Future historians, assuming the glitter ever settles, are expected to divide Pole history into Before Her, Her, and the Tuesday Wi-Fi Question.' },
        { heading: 'See Also', body: 'See [[Santa Claus]], [[North Pole]], [[Naughty List]], [[Elfdeed]], and the [[Workshop B Incident Log]].' }
      ],
      talk: [
        { user: 'Santa_Real', when: '21:07, 3 December 2024 (UTC)', indent: 0, text: 'Hey who wrote that I don\'t know the Wi-Fi password?? It\'s HoHoHo123!' },
        { user: 'IT_Elf_04', when: '21:09, 3 December 2024 (UTC)', indent: 1, text: 'Sir we changed it in 2021 after you wrote it on a sticky note on your ClausBook. Please stop posting passwords on Elfipedia.' },
        { user: 'Santa_Real', when: '21:11, 3 December 2024 (UTC)', indent: 1, text: 'Then what is it now. Just DM me.' },
        { user: 'Mrs_Claus_Ops', when: '21:11, 3 December 2024 (UTC)', indent: 2, text: 'Tuesday. Ask me Tuesday, Nicholas.' }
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
          ['Seniority', 'Reserve stable to row one (1939)'],
          ['Commercial Tie-In', 'Claus Beacon Pro'],
          ['Union Status', 'Shop steward, Local 25 (Antlered)']
        ]
      },
      sections: [
        { heading: 'Background', body: 'Following a historic low-visibility blizzard in 1939, Rudolph was promoted from reserve stable duty to lead navigator of the primary [[North Pole]] flight formation. While credited with saving Christmas Eve, his refusal to install a standard 3-stage dimmer switch has caused decades of friction with trailing reindeer and Arctic Air Traffic Control. Early personnel files describe his nose as "a protected navigational asset"; Dasher\'s marginal note, preserved in the archive, reads "a headlight with opinions."' },
        { heading: 'Technical Specifications', body: 'Workshop metrology measured Rudolph\'s output at 4,200 lumens in 2021, a figure Dasher calls "conservative" and Blitzen calls "a war crime with a pulse." The beam is red-shifted, fog-penetrating, and visible from [[Magnetic North]] on clear nights, which is reportedly how the 1974 test flights finally stopped ending in Greenland. Attempts to fit a dimmer in 1988, 2004, and 2019 all failed when the dimmer switches themselves began glowing [citation needed].' },
        { heading: 'The 2021 Grievance', body: 'In December 2021, Dasher and Blitzen filed a joint complaint alleging "retinal afterimages lasting up to four hours" during clear-sky test flights on the [[Sleigh 16 Pro]]. Rudolph maintained that his luminosity is a "medically protected navigational asset" and subsequently licensed his spectral signature to Claus for the Beacon Pro lineup [citation needed]. Arbitration, chaired by [[Mrs. Claus]], resulted in tinted flight goggles for rows two through nine and a formal instruction that Rudolph "stop demonstrating the nose at parties."' },
        { heading: 'Airspace Record', body: 'Arctic Air Traffic Control has issued 18 citations for unshielded forward illumination, beam dazzle over controlled airspace, and one 2023 incident in which a cargo pilot requested vectors "around the red star that is keeping pace with us." ATC has since stopped counting and started circling, per the [[Workshop B Incident Log]]. Rudolph frames each citation as a performance review he keeps passing.' },
        { heading: 'Commercial Licensing', body: 'The Claus Beacon Pro — "inspired by a real nose" — retails alongside the [[Sleigh 16 Pro]] fog-light module, which Rudolph alleges infringes on his core job security. Legal\'s position is that a nose cannot hold a patent but can hold a licensing deal, a distinction that cost the Pole $499 per unit in outside counsel. Dasher\'s competing product, DimmerBoy, raised no funding [citation needed].' },
        { heading: 'Team Dynamics', body: 'Union records show Rudolph serves as shop steward of Local 25 (Antlered), negotiating oat premiums and fog bonuses. Teammates acknowledge the 1939 fog save while noting it was, in Blitzen\'s words, "ONE foggy night 87 years ago." The formation flies in his light and complains in its group chat; both arrangements are considered permanent.' },
        { heading: 'Reception & Legacy', body: 'Children\'s literature ranks him the most famous reindeer; trailing reindeer rank him the brightest, "and not as a compliment." [[RoofReview]] pilots credit his beam for the 60 percent drop in Ring doorbell triggers after the titanium-runner upgrade, since households now hear nothing and see something. His star on the stable-block walk of fame glows; the others do not, which remains, per Dasher, "exactly the problem."' },
        { heading: 'See Also', body: 'See [[Sleigh 16 Pro]], [[North Pole]], [[Mrs. Claus]], and [[ElfModBot_9000]] (for the appeal queue the grievance entered).' }
      ],
      talk: [
        { user: 'Dasher_Official', when: '17:45, 22 December 2021 (UTC)', indent: 0, text: '4,200 lumens is conservative. He melted frost off my antlers from six feet away.' },
        { user: 'Rudolph_Nav', when: '18:02, 22 December 2021 (UTC)', indent: 1, text: 'Stay mad in row 2, Dasher. Remember who got us through the fog.' },
        { user: 'Blitzen_Official', when: '18:15, 22 December 2021 (UTC)', indent: 1, text: 'Bro it was ONE foggy night 87 years ago!!' },
        { user: 'ATC_North', when: '09:00, 5 January 2024 (UTC)', indent: 0, text: 'Citation #18 stands. Shield the beam over controlled airspace or we vector you around the weather balloon again.' },
        { user: 'Rudolph_Nav', when: '09:12, 5 January 2024 (UTC)', indent: 1, text: 'The balloon started it.' }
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
          ['Regulated By', '[[Naughty List]] Treasury'],
          ['Reserve Vault', 'Door 4 sub-basement (glittery, do not touch)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Coal is the [[North Pole]]\'s punitive disciplinary asset, reserve currency, and — since the Claus Carbon Mini — its most controversial industrial-design object. Administered by the [[Naughty List]] Treasury under [[Mrs. Claus]], anthracite allocation converts bad behavior into a tangible, sooty, matte-black reminder. Economists describe the system as "a gold standard, but naughtier"; the Treasury describes it as "do not eat the reserves."' },
        { heading: 'History of the Standard', body: 'Raw burlap-sack distribution dates to the 1800s, when lumps were genuinely lumpy and nobody framed them. The 2022 Column-A Sort Incident (see below) flooded the market with premium anthracite, crashing playground coal prices 14 percent after recipients started "actually liking the Carbon Mini aesthetic," per [[Sleddit]] analysts. The Treasury responded with the Lumpy Rocks Reversion of 2023, personally announced by [[Santa Claus]] on the [[Naughty List]] Talk page.' },
        { heading: 'Economic Function', body: 'Coal serves as both a punitive disciplinary asset and an informal hedge against holiday entitlement across the [[North Pole]]. Historically distributed in raw burlap sacks, modern coal allocation has been disrupted by Claus\'s sleek, matte-black Carbon Mini hardware, which several teenagers mistook for a smart speaker and proudly placed on their nightstands [citation needed]. Treasury guidance now requires all punitive hardware to be "visibly disappointing upon unwrapping."' },
        { heading: 'The Carbon Mini', body: 'The $499 Claus Carbon Mini — anodized matte black, whisper-quiet, suspiciously giftable — was meant to modernize discipline. Instead it became a dorm-room status object, with unboxing videos titled "Santa got me the Mini!!" reaching millions of views. [[Econ_Elf_12]] documented the 14 percent price drop; Santa conceded "the anodized matte finish was too nice." Remaining Minis are stored in the Door 4 sub-basement vault, which is glittery and not to be touched.' },
        { heading: 'The 2022 Anomaly', body: 'In December 2022, a junior analyst accidentally sorted a single column of the [[Naughty List]] spreadsheet without expanding the adjacent status column, resulting in 140 honor-roll students receiving premium anthracite while a repeat troublemaker in Ohio received a dirt bike. Following the incident, [[Mrs. Claus]] transitioned auditing to automated Claus Intelligence workflows and issued apology marshmallows with the [[Emergency Cocoa Ration]] protocol. Kevin of Ohio was asked, via Talk page, whether the bike must be returned; [[ElfModBot_9000]] suspended his account within the minute.' },
        { heading: 'Treasury Operations', body: 'The Treasury meets quarterly with a quorum of three elves and one bear (see the Cocoa Ration emergency meeting precedent). Reserve audits are conducted by chimney-soot analysis at [[RoofReview]] Labs, the same facility that grades landing zones. Counterfeiting — painting regular rocks black — carries a mandatory reclassification to the [[Naughty List]] and a featured review by CoalReaper99.' },
        { heading: 'Criticism', body: 'Reformers argue the coal standard disproportionately impacts households with narrow chimneys, a claim RoofReview data partially supports. Traditionalists counter that the 2022 anomaly proves automation, not coal, is the problem, and that "a lump never sorted a column." A 2024 white paper proposed replacing coal with strongly worded letters; it was reverted by [[ElfModBot_9000]] in 0.04 seconds [citation needed].' },
        { heading: 'See Also', body: 'See [[Naughty List]], [[Emergency Cocoa Ration]], [[RoofReview]], and [[ElfModBot_9000]].' }
      ],
      talk: [
        { user: 'Econ_Elf_12', when: '08:30, 5 January 2023 (UTC)', indent: 0, text: 'Should we note that coal prices dropped 14% after kids started actually liking the Carbon Mini aesthetic?' },
        { user: 'Santa_Real', when: '08:51, 5 January 2023 (UTC)', indent: 1, text: 'Yes. Honestly the anodized matte finish was too nice. Going back to lumpy rocks next year.' },
        { user: 'Kevin_Ohio', when: '23:58, 24 December 2022 (UTC)', indent: 0, text: 'Follow-up: the dirt bike. Do I keep the dirt bike.' },
        { user: 'ElfModBot_9000', when: '23:58, 24 December 2022 (UTC)', indent: 1, text: 'Account suspended. Forwarding IP to [[Mrs. Claus]].' }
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
          ['Mandate', 'Checked twice (Nov audit, Dec 23 sweep)'],
          ['Appeals Granted Since 1842', '3'],
          ['Top Automatic Trigger', 'Unlabeled oatmeal raisin cookies'],
          ['Auditor', '[[ElfModBot_9000]] (0.04 seconds)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'The Naughty List is the [[North Pole]]\'s real-time behavioral ledger, maintained by the Compliance Division and backed up personally by [[Mrs. Claus]]. Coverage is global, granularity is per-cookie, and the statutory standard is "checked twice": a November preliminary audit plus a December 23 sweep calibrated to catch last-minute fake room-cleaning surges [citation needed]. Placement determines whether a household receives gifts or [[Coal (Monetary Policy)|Grade-A anthracite]].' },
        { heading: 'History', body: 'Ledger-keeping dates to c. 343 AD, when entries were carved on birch bark and appeals were heard in person by a man with no process. Computerization arrived in 1997 (a single CSV named FINAL_final_v2.csv), followed by the cloud ledger migration after the 2022 Column-A Sort Incident. The three granted appeals since 1842 are commemorated on a plaque nobody is allowed to read, "to avoid giving anyone ideas."' },
        { heading: 'Methodology', body: 'The Naughty List is a real-time behavioral ledger maintained by the [[North Pole]] Compliance Division. Every entry is checked twice under statutory mandate — once during the November preliminary audit and once on December 23 to catch last-minute fake room-cleaning surges [citation needed]. Scoring weighs sibling disputes on a sliding scale, applies regional cocoa-availability adjustments, and cross-references [[RoofReview]] landing data, including doorbell-trigger history and the Elm Street full-size candy cane fast-track.' },
        { heading: 'Automatic Disqualifiers', body: 'While minor sibling disputes are weighed on a sliding scale, certain offenses result in immediate reclassification: putting an empty milk carton back in the refrigerator, writing gift demands in ALL CAPS without saying "please," rigging LEGO traps around the tree, and disguising oatmeal raisin cookies as chocolate chip (see the permanent blacklisting of 42 Oak Street on [[RoofReview]]). The oatmeal raisin rule, codified after the 2023 scandal, is the only statute [[Mrs. Claus]] enforces without cocoa first.' },
        { heading: 'Appeals Process', body: 'Appeals are filed via Talk page, reviewed by [[ElfModBot_9000]] in 0.04 seconds, and denied. The queue is 40,000 elves deep; human review requires Level-5 Clearance and a marshmallow. Kevin of Ohio\'s 2022 dirt-bike inquiry remains the canonical example, taught to new compliance elves alongside the words "do not sort one column." Successful appeals (3) are not discussed, to avoid giving anyone ideas.' },
        { heading: 'Notable Controversies', body: 'See [[Coal (Monetary Policy)]] for details on the 2022 Column-A Sort Incident, in which 140 honor-roll students received premium anthracite and one Ohio repeat troublemaker received a dirt bike. The 2023 Oak Street oatmeal raisin scandal resulted in 42 permanent household blacklistings, upheld on appeal in 0.04 seconds. The 2023 Safety Record edit war on the [[North Pole]] page, while not a ledger event, is taught in compliance onboarding as "the other list you do not want to be on."' },
        { heading: 'Relationship to Nice Operations', body: 'Nice-list households receive [[Sleigh 16 Pro]] priority routing, widest-chimney-first sorting on [[RoofReview]], and the Elm Street candy-cane fast-track. Naughty-list households receive coal, soot analysis, and a doorbell-trigger audit. Households may move between lists until December 23; after that, per the laminated notice, "the ledger is the ledger."' },
        { heading: 'See Also', body: 'See [[Coal (Monetary Policy)]], [[RoofReview]], [[Mrs. Claus]], [[ElfModBot_9000]], and [[Emergency Cocoa Ration]] (for apology marshmallow protocol).' }
      ],
      talk: [
        { user: 'Kevin_Ohio', when: '23:58, 24 December 2022 (UTC)', indent: 0, text: 'Hi can someone double check if I have to give the 2022 dirt bike back?' },
        { user: 'ElfModBot_9000', when: '23:58, 24 December 2022 (UTC)', indent: 1, text: 'Account suspended. Forwarding IP to [[Mrs. Claus]].' },
        { user: 'RoomCleaned_Honestly', when: '18:40, 23 December 2024 (UTC)', indent: 0, text: 'My room is clean. It has never been cleaner. Please run the December 23 sweep early, I am begging.' },
        { user: 'Mod_Jingle_HR', when: '18:44, 23 December 2024 (UTC)', indent: 1, text: 'The sweep cannot be run early. The sweep knows about the closet.' }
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
          ['Unveiled', '[[North Pole]] keynote (titanium-runners era)'],
          ['Cruising Speed', 'Mach 4.2'],
          ['Frame', 'Grade-5 Titanium / Matte Crimson Aluminum'],
          ['Landing Noise', '0 dB (wet cedar, slate, frosted solar)'],
          ['Base Price', '$4,999 (Reindeer sold separately)'],
          ['Required Accessory', 'Runner Wax Dongle ($399)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'The Sleigh 16 Pro is Claus\'s flagship delivery platform and the first sleigh in 1,700 years to abandon wooden runners. Unveiled by [[Santa Claus]] at the annual [[North Pole]] keynote, the Pro pairs grade-5 titanium runners with OrbitCam 4K landing integration, a stabilized cocoa cupholder, and a proprietary accessory ecosystem that [[Sleddit]] reviewers describe as "brave." Reindeer are sold separately. The fog-light module is the subject of an ongoing dispute with [[Rudolph (Lighting Patent Dispute)|Rudolph]].' },
        { heading: 'Development History', body: 'Development began after the 2016 Great Shingle Invoice, when landing-noise complaints on [[RoofReview]] spiked 300 percent. Wooden-runner prototypes scored poorly on frosted solar panels; the titanium pivot was approved by [[Mrs. Claus]] only after acoustic tests recorded zero decibels on wet cedar. Pre-1974 navigation relied on [[Magnetic North]] and ended, per flight logs, "somewhere over confused parts of Greenland"; modern units navigate by chimney-soot triangulation, star charts, and Rudolph shouting directions from row one.' },
        { heading: 'Design & Engineering', body: 'Unveiled at the annual [[North Pole]] keynote by [[Santa Claus]], the Sleigh 16 Pro marked the workshop\'s full transition away from 1,700-year-old wooden runners to brushed grade-5 titanium. Acoustic tests confirm zero-decibel landings on wet cedar shingles, slate, and frosted solar panels — dramatically reducing Ring doorbell triggers documented on [[RoofReview]]. The matte crimson aluminum body is fingerprint-resistant, glitter-retentive (a known Door 4 issue), and rated for -40 North Gate headwinds, a specification Gary personally verified by standing in front of it.' },
        { heading: 'Avionics & Navigation', body: 'The Pro integrates RoofReview approach data, sorting households widest-chimney-first and filtering approaches flagged by [[Rudolph (Lighting Patent Dispute)|Rudolph]] for low visibility. OrbitCam 4K uploads landing footage automatically; the Ring doorbell trigger rate fell 60 percent after the titanium upgrade [citation needed]. The forward lighting bus supports the Pro Max fog-light module, which Rudolph alleges infringes his core job security — a dispute Legal summarizes as "a nose cannot hold a patent but can hold a licensing deal."' },
        { heading: 'Cabin & Comfort', body: 'The stabilized cocoa cupholder — the Pro\'s most praised feature — keeps [[Emergency Cocoa Ration]] doses level through Mach 4.2 banks. The bench is heated, the manifest display is laminated (per the [[Mrs. Claus]] doctrine), and the cupholder gasket is, per Sleigh_Mechanic\'s Talk page note, not user-replaceable without voiding the 12-month warranty. Claus PR prefers the phrasing "integrated beverage ecosystem."' },
        { heading: 'Pricing & Accessories', body: 'Base price is $4,999 with reindeer sold separately — nine unionized, oat-compensated, fog-bonused. The $399 Runner Wax Dongle is required for wax application and, per reviewers, for "literally interfacing with the runners at all." The Claus Beacon Pro fog-light add-on licenses Rudolph\'s spectral signature; Dasher\'s competing DimmerBoy raised no funding. Trade-in values for wooden-runner classics collapsed; one 1823 model now serves as the [[Workshop B]] lobby bench.' },
        { heading: 'Criticism', body: 'Independent reviewers on [[Sleddit]] praised the stabilized cocoa cupholder and OrbitCam 4K integration, while criticizing Claus\'s decision to sell reindeer separately and require a proprietary $399 Runner Wax Dongle. [[Rudolph (Lighting Patent Dispute)|Rudolph]] has also complained that the Pro Max fog-light module infringes on his core job security. Arctic Air Traffic Control\'s 18 citations for unshielded forward illumination are logged against the lighting bus, not the airframe, a distinction ATC calls "adorable."' },
        { heading: 'Legacy', body: 'The Pro ended the wooden-runner era, the doorbell-trigger era, and — per the keynote — "the era of hearing Santa coming." Households now hear nothing and see something, a doctrine credited with the Elm Street fast-track. The next keynote is rumored to announce a Mini; the Treasury has preemptively hidden the anodizing equipment (see [[Coal (Monetary Policy)]]).' },
        { heading: 'See Also', body: 'See [[North Pole]], [[Rudolph (Lighting Patent Dispute)]], [[RoofReview]], [[Santa Claus]], and [[Sleddit]].' }
      ],
      talk: [
        { user: 'Sleigh_Mechanic', when: '11:26, 9 September 2025 (UTC)', indent: 0, text: 'Adding a note that you cannot replace the cupholder gasket yourself without voiding the 12-month warranty.' },
        { user: 'Claus_PR_Bot', when: '11:31, 9 September 2025 (UTC)', indent: 1, text: 'We prefer the phrasing "integrated beverage ecosystem."' },
        { user: 'Sleigh_Mechanic', when: '11:33, 9 September 2025 (UTC)', indent: 1, text: 'You can prefer whatever you want, the gasket still voids the warranty.' },
        { user: 'Rudolph_Nav', when: '12:01, 9 September 2025 (UTC)', indent: 0, text: 'Logging my objection to the Pro Max fog-light module here too, since Legal reads the Talk pages.' }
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
          ['Output Share', '~60% of high-complexity toys, 94% of HR incidents'],
          ['Current Hazard Level', 'Sparkling / Elevated (Herring)'],
          ['Famous Features', 'Door 4, Broken Label Maker, [[Gingerbread Breakroom (Microwave Code)|Gingerbread Breakroom]]'],
          ['Satellite Signature', 'Permanently shimmering'],
          ['Open [[Elfdeed]] Listings', '47 (Urgently Hiring)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Workshop B is the largest, loudest, and statistically most chaotic manufacturing wing of the [[North Pole]]. Responsible for roughly 60% of high-complexity toys and 94% of all HR incident reports, the building is permanently identifiable on satellite imagery due to residual shimmer from [[The Great Glitter Spill of 2019]]. Staffing runs entirely through [[Elfdeed]], where all 47 open listings have been open since the Carter administration. The lobby contains the preserved Sparkle Incident vacuum under glass; it still faintly hums.' },
        { heading: 'History', body: 'Constructed in 1968 as the East Wing expansion, Workshop B absorbed high-complexity toy lines (talking dolls, programmable trains, anything with "over 200 pieces") and, by 1974, a majority of the Pole\'s incident paperwork. The 1968 ventilation intake over Aisle 4 — grate openings precisely glitter-sized, last inspected during the Carter administration — would achieve immortality at 09:14 AM on November 14, 2019. Post-Spill renovations added the Door 4 seal (still glittery), the shimmer-zone designation, and a second laminated copy of everything.' },
        { heading: 'Layout', body: 'Three floors organized around Aisle 4 and Door 4: Floor 1 (receiving, forklifts, Pallet 18 and Pallet 20 — numbering skips 19), Floor 2 (assembly, the [[Gingerbread Breakroom (Microwave Code)|Gingerbread Breakroom]] with its 400-meter smell radius), and Floor 3 (HVAC, the 1968 intake, posting #0447\'s unfilled remediation desk). The sub-basement houses the [[Coal (Monetary Policy)|coal reserve vault]] (glittery, do not touch) and the [[Emergency Cocoa Ration]] overflow pallets.' },
        { heading: 'Door 4', body: 'Door 4 is producers\' entrance, incident site, and ceremonial ground in one. Sealed by [[Mrs. Claus]] at 09:18 AM during the Spill, it now hosts the annual November 14 cocoa ceremony and the Safety Record plaque ("0 days," contested). Badge logs show the Pallet 19 forklift pass at 08:58–09:14; HR declines to unseal the operator field, though the Talk pages have rendered their own verdict (Barnaby).' },
        { heading: 'The Broken Label Maker', body: 'The Floor 2 label maker has been broken since 2019 — it prints only the word "SPARKLE" regardless of input — and is now both a landmark and a mandatory stage of the [[Elfdeed]] group interview. Candidates must label one (1) bin correctly using the broken device; survival rate holds at 0 percent. Facilities declines to replace it, citing "morale, historical status, and the fact that the replacement form requires a label."' },
        { heading: 'Staffing & Elfdeed', body: 'All 47 openings run through [[Elfdeed]]: Sleigh Wax Technician, Herring Compliance Officer (breakroom-adjacent), HVAC Glitter Remediation Specialist (posting #0447, open since the Spill, 47 applicants, zero interview survivors). Average time-to-hire Pole-wide is 11 months; Workshop B postings average "since the Carter administration." All senior hires are personally approved by [[Mrs. Claus]]; all rejections arrive in 0.04 seconds via [[ElfModBot_9000]].' },
        { heading: 'Breakroom Policy', body: 'Following repeated morning incidents involving microwaved pickled herring in the [[Gingerbread Breakroom (Microwave Code)|Gingerbread Breakroom]], [[Mrs. Claus]] posted a four-point laminated microwave code in 2024. Compliance remains intermittent [citation needed]. Emergency morale is maintained via the [[Emergency Cocoa Ration]] protocol, with 40 reserve packs stored under the breakroom microwave and overflow in the sub-basement.' },
        { heading: 'Incident Record', body: 'Workshop B accounts for 94 percent of Pole HR filings, headlined by [[The Great Glitter Spill of 2019]] and the Sparkle Incident vacuum discharge (HR Packet #2317). The curated record lives in the [[Workshop B Incident Log]]; names are redacted except Barnaby\'s. The Safety Record plaque reads "0 days since last glitter incident," a figure Elf_Editor_88 disputes quarterly and PR_Cupid reverts from stable Wi-Fi.' },
        { heading: 'In Popular Culture', body: 'Disco Bears — the 14,000 matte-brown bears rebranded after the Spill — remain the fastest-selling plush in Pole history and trade at triple retail. The vacuum under glass is the lobby\'s most photographed object after the "BY SCROLLING, YOU AGREE THAT GLITTER IS FOREVER" stencil. Satellite shimmer makes the building the only Pole facility visible from orbit with the naked eye, a fact cited in 412 elves\' performance reviews.' },
        { heading: 'See Also', body: 'See [[The Great Glitter Spill of 2019]], [[Gingerbread Breakroom (Microwave Code)]], [[Elfdeed]], [[Emergency Cocoa Ration]], and the [[Workshop B Incident Log]].' }
      ],
      talk: [
        { user: 'Polar_Bear_Security', when: '05:40, 2 February 2024 (UTC)', indent: 0, text: 'Once again, herring is high in Omega-3s and I guard the North Gate in -40 wind. Stop slandering me on Elfipedia.' },
        { user: 'Cocoa_Enjoyer', when: '06:03, 2 February 2024 (UTC)', indent: 1, text: 'Eat it on the glacier, Gary!!' },
        { user: 'Barnaby_Forklift', when: '09:14, 14 November 2024 (UTC)', indent: 0, text: 'Five years. Five years of "except Barnaby\'s." Requesting redaction like everyone else gets.' },
        { user: 'Mod_Jingle_HR', when: '09:15, 14 November 2024 (UTC)', indent: 1, text: 'Denied. Check your pockets for glitter and reflect.' }
      ]
    },
    {
      id: 'magnetic-north',
      title: 'Magnetic North',
      keys: 'magnetic north licking ban compass elves pole drift santa navigation true north',
      hatnote: { before: 'For the industrial zone with the glitter problem, see ', link: 'North Pole' },
      infobox: {
        title: 'Magnetic North',
        rows: [
          ['Status', 'Do Not Lick'],
          ['Drift Rate', '55 km/year (faster than Barnaby on a forklift)'],
          ['Compass Reliability', 'Decorative'],
          ['Survey Team', 'Two elves, one theodolite, one much-laminated map'],
          ['Regulated By', '[[Mrs. Claus]] (Decree 88-B: No Tongue Contact)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Magnetic North is the wandering point that compasses point at instead of the actual [[North Pole]], and the reason every [[Sleigh 16 Pro]] test flight before 1974 ended somewhere over confused parts of Greenland. Its steady drift is tracked by two elves, one theodolite, and a laminated map that has been re-laminated 14 times. Compasses at the Pole are considered decorative; navigation runs on chimney-soot triangulation, star charts, and shouting.' },
        { heading: 'Geophysics', body: 'The point drifts approximately 55 kilometers per year — faster, per the infobox, than Barnaby on a forklift — driven by core dynamics no elf is funded to understand. The survey team re-laminates the tracking map each spring; the 14 layers are now thick enough to serve as a sled runner in emergencies. RoofReview Labs confirms the drift by soot analysis, the same facility that grades landing zones and once mistook a barbecue for a landing event [citation needed].' },
        { heading: 'The 1987 Tongue Incident', body: 'In 1987, three apprentices attempted to verify polarity by taste, an experiment that ended with three swollen tongues, one compass in a snowbank, and Decree 88-B. The apprentices recovered fully and now staff the [[Gingerbread Breakroom (Microwave Code)|Gingerbread Breakroom]] herring-compliance desk, where their firsthand testimony ("do not") anchors orientation. The decree — No Tongue Contact with navigational monuments — remains the shortest and least-violated law on the Pole, largely because it is also the funniest.' },
        { heading: 'Decree 88-B', body: 'Issued by [[Mrs. Claus]], Decree 88-B permanently bans tongue contact with navigational monuments, survey markers, and "anything metal north of the cafeteria." Enforcement falls to Gary (reluctantly); violations are photographed. The decree\'s preamble, all four words ("You know why. — M."), is considered a landmark of Pole administrative prose and is quoted on the survey team\'s laminated map.' },
        { heading: 'Navigation', body: 'Modern sleighs ignore Magnetic North entirely and navigate by chimney-soot triangulation, star charts, and [[Rudolph (Lighting Patent Dispute)|Rudolph]] shouting directions from row one. Pre-1974 flight logs, which end variously over Greenland, are taught in navigation school under the heading "Decorative Compasses." The Pro\'s OrbitCam 4K integration uploads approaches automatically; none have ended in Greenland since the titanium era, a streak ATC attributes to "anything but the compass."' },
        { heading: 'The Survey Team', body: 'Two elves and one theodolite track the drift full-time, re-laminating the map each spring and filing coordinates that "called in every Tuesday" (see the coords popover on the [[North Pole]] page). Applicants arrive via [[Elfdeed]]; retention is excellent, as the posting is outdoors, quiet, and 55 kilometers from the herring. The team\'s motto: "It moved again."' },
        { heading: 'In Popular Culture', body: 'Compass_Elf\'s Talk page report — that a compass now points at the breakroom microwave whenever Gary heats herring — is the most-cited field observation in Pole geophysics. Mod_Jingle_HR attributes it to a faulty compass near precision fish; the survey team has opened a file. The Tongue Incident is reenacted (without tongues) at every orientation, starring three interns and one very nervous compass.' },
        { heading: 'See Also', body: 'See [[North Pole]], [[Sleigh 16 Pro]], [[Gingerbread Breakroom (Microwave Code)]], and [[Elfdeed]] (for the quietest posting on the Pole).' }
      ],
      talk: [
        { user: 'Compass_Elf', when: '07:12, 9 March 2020 (UTC)', indent: 0, text: 'Can confirm the drift. My compass now points at the breakroom microwave whenever Gary heats herring.' },
        { user: 'Mod_Jingle_HR', when: '07:20, 9 March 2020 (UTC)', indent: 1, text: 'That is a faulty compass. Also please stop microwaving fish near precision instruments.' },
        { user: 'Survey_Elf_2', when: '08:05, 9 March 2020 (UTC)', indent: 0, text: 'Opening a file on the microwave observation. It moved again, by the way. The point. The point moved again.' }
      ]
    },
    {
      id: 'gingerbread-breakroom',
      title: 'Gingerbread Breakroom (Microwave Code)',
      keys: 'gingerbread breakroom microwave code herring cocoa gary polar bear laminated policy workshop b',
      ambox: 'This article documents an active breakroom policy. Violations are photographed.',
      infobox: {
        title: 'Gingerbread Breakroom',
        rows: [
          ['Location', '[[Workshop B]], Floor 2 (smell radius: 400 m)'],
          ['Governing Document', 'The Four-Point Laminated Microwave Code (2024)'],
          ['Enforced By', 'Gary (reluctantly)'],
          ['Herring Desk', 'Staffed by the 1987 Tongue Incident apprentices'],
          ['Cocoa Machine Status', 'Out of order since [[The Great Glitter Spill of 2019]]'],
          ['Reserve Stock', '40 [[Emergency Cocoa Ration]] packs (under the microwave)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'The Gingerbread Breakroom is [[Workshop B]]\'s Floor 2 morale facility, town hall, and smell-radius landmark, governed since 2024 by the Four-Point Laminated Microwave Code. It houses the Pole\'s most contested microwave, its longest-broken cocoa machine (out of order since [[The Great Glitter Spill of 2019]]), and 40 emergency cocoa ration packs stored, per protocol, under the microwave. The walls are gingerbread-adjacent; the air is herring-adjacent.' },
        { heading: 'Architecture', body: 'Built to resemble the inside of a gingerbread house at 400-meter smell radius, the breakroom seats 60 elves, one bear (reluctantly, during appeals), and the preserved aroma of every lunch since 1968. The microwave sits beneath the laminated code; the cocoa machine sits dark, memorialized by a sticky note reading "do not shake (Gary, 2019)." The Disco Bear bin collects glitter-covered mugs, which are never clean and always faintly celebratory.' },
        { heading: 'The Code', body: 'After repeated morning incidents involving microwaved pickled herring, [[Mrs. Claus]] posted a four-point laminated code above the microwave: (1) no fish before 10 AM, (2) no fish after 10 AM, (3) the cocoa machine is not a soup heater, (4) glitter-covered mugs go in the Disco Bear bin. Compliance remains intermittent [citation needed]. Points 1 and 2 together constitute, per Gary\'s pending appeal, "a total herring ban," a characterization the chair answered with "Denied. Eat it on the glacier, Gary."' },
        { heading: 'The Herring Question', body: 'Gary of North Gate Security maintains that herring is high in Omega-3s and essential for -40 wind gate duty, a claim last evaluated during the [[Naughty List]] appeals backlog of 2023 and tabled indefinitely. The herring-compliance desk is staffed by the three 1987 Tongue Incident veterans, whose collective testimony ("do not") has not moved Gary. Omega-3 levels at the North Gate remain excellent; morale at Floor 2 remains a shimmer-zone.' },
        { heading: 'The Cocoa Machine', body: 'Out of order since the Spill, the machine\'s repair ticket on [[Elfdeed]] has been open since the Carter administration like everything else. All rations are therefore heated in the contested microwave under the four-point code, producing the 40-elf queue Cocoa_Enjoyer documented in 2023. Sleigh_Mechanic\'s repair estimate ("the heating element is 60 percent glitter by mass") is the most-cited diagnosis in Pole facilities literature [citation needed].' },
        { heading: 'Cultural Role', body: 'The breakroom doubles as the unofficial [[Workshop B]] town hall, where [[The Great Glitter Spill of 2019]] survivors gather every November 14 to check their pockets for spontaneous glitter and argue about the Safety Record on the [[North Pole]] page. Orientation reenacts the Tongue Incident (without tongues); appeals are rehearsed ("Denied," in unison); and the stencil above the door — BY SCROLLING, YOU AGREE THAT GLITTER IS FOREVER — is the breakroom\'s only house rule that has never once been violated.' },
        { heading: 'Enforcement', body: 'Gary enforces the code reluctantly between North Gate shifts, photographing violations with the booth clipboard camera. Fines are payable in candy canes; repeat herring offenders are assigned Disco Bear bin duty. The 1987 apprentices assist, bringing unmatched authority on the subject of putting tongues where they do not belong.' },
        { heading: 'See Also', body: 'See [[Workshop B]], [[Emergency Cocoa Ration]], [[Mrs. Claus]], [[Magnetic North]] (for the apprentices\' origin story), and [[ElfModBot_9000]] (for the 0.04-second appeal window).' }
      ],
      talk: [
        { user: 'Polar_Bear_Security', when: '06:44, 3 February 2024 (UTC)', indent: 0, text: 'Point 1 and Point 2 together constitute a total herring ban and I will be appealing to Mrs. Claus.' },
        { user: 'Mrs_Claus_Ops', when: '06:45, 3 February 2024 (UTC)', indent: 1, text: 'Denied. Eat it on the glacier, Gary.' },
        { user: 'Cocoa_Enjoyer', when: '10:15, 14 November 2023 (UTC)', indent: 0, text: 'Documenting for the record: the microwave queue is 40 elves deep and someone is heating soup. SOUP. Point 3 means nothing.' },
        { user: 'Mod_Jingle_HR', when: '10:31, 14 November 2023 (UTC)', indent: 1, text: 'Photographed. Fined one candy cane. The soup has been reclassified as herring-adjacent.' }
      ]
    },
    {
      id: 'roofreview',
      title: 'RoofReview',
      keys: 'roofreview chimneys ratings reviews rooftops coalreaper99 doorbell shingles landing quality',
      infobox: {
        title: 'RoofReview',
        rows: [
          ['Founded', '2016 (after the Great Shingle Invoice)'],
          ['Listings', '1.2 billion chimneys, 40 million doorbells'],
          ['Grading Lab', 'RoofReview Labs (chimney-soot analysis)'],
          ['Top Reviewer', 'CoalReaper99 (14,002 reviews)'],
          ['Highest Honor', 'Five chimneys'],
          ['Owned By', 'Claus (majority stake), [[Mrs. Claus]] (veto stake)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'RoofReview is the rooftop-rating platform Santa checks before every December 24 run, cataloguing chimney width, shingle slipperiness, dog hostility, and doorbell trigger radius. A five-chimney rating is the highest honor a household can earn; a one-chimney rating usually means an unlabeled oatmeal raisin incident is on file with the [[Naughty List]] Compliance Division. Coverage spans 1.2 billion chimneys and 40 million doorbells, graded by field surveyors and soot analysts at RoofReview Labs.' },
        { heading: 'History', body: 'Founded in 2016 after the Great Shingle Invoice — a landing-damage bill so large it required its own pallet — RoofReview began as a spreadsheet of "good roofs vs. crunchy roofs" maintained by Sleigh_Mechanic. Claus acquired a majority stake in 2018; [[Mrs. Claus]] retained a veto stake and has used it exactly twice, both times involving herring-adjacent landing zones. The 1-billionth chimney was listed in 2022; it was, per the commemorative plaque, "adequate."' },
        { heading: 'Rating System', body: 'Households earn up to five chimneys across four axes: width (the [[Santa Claus]] sort key: widest first), slipperiness (wet cedar preferred since the titanium era), canine diplomacy, and doorbell discipline. The dreaded one-chimney badge cites specific causes — narrow flues, hostile terriers, oatmeal raisin findings — and links directly to the [[Naughty List]] entry. Elm Street\'s full-size candy cane corridor holds the platform\'s only six-chimney honorary rating, awarded after Santa personally seconded CoalReaper99\'s review ("you are on the Nice fast-track").' },
        { heading: 'Santa Workflow', body: 'Santa famously sorts RoofReview by "widest chimney first" and filters out listings flagged by [[Rudolph (Lighting Patent Dispute)|Rudolph]] for low-visibility approaches. The [[Sleigh 16 Pro]] OrbitCam 4K integration uploads landing footage automatically, which is how the Ring doorbell trigger rate dropped 60% after the titanium runner upgrade [citation needed]. Pre-sorted routes are laminated — per the [[Mrs. Claus]] doctrine — and the December 23 sweep cross-checks every approach against the ledger.' },
        { heading: 'RoofReview Labs', body: 'The Labs grade chimney soot, audit coal purity for the [[Coal (Monetary Policy)|Treasury]], and once mistook a barbecue for a landing event, an error now taught as "Soot Analysis 101." Their doorbell-trigger dataset underpins the titanium-runner business case; their cocoa-temperature finding (62 degrees optimal, per CoalReaper99\'s canonical review) is framed in the breakroom. Lab tours are available via [[Elfdeed]] posting; survival rate of the group interview remains 0 percent.' },
        { heading: 'CoalReaper99', body: 'The platform\'s top reviewer (14,002 reviews) broke the Oak Street oatmeal raisin scandal, documented the 62-degree cocoa standard, and holds the only reviewer badge minted in anthracite. Santa follows the account; [[ElfModBot_9000]] has never reverted it, a streak analysts call "the strongest endorsement on the Pole." The reviewer\'s identity is unknown; theories range from a retired surveyor to Gary with a thesaurus.' },
        { heading: 'Controversies', body: 'In 2023, forty-two households on Oak Street were permanently blacklisted for disguising oatmeal raisin cookies as chocolate chip, a scandal first broken by CoalReaper99 and upheld on appeal in 0.04 seconds by [[ElfModBot_9000]]. See also [[Coal (Monetary Policy)]] for what those households received instead. A separate 2024 dispute over terrier-hostility scoring ("the dog was asleep, the reviewer was loud") was resolved by reclassifying the dog as "decorative."' },
        { heading: 'Reception', body: 'Households campaign openly for five-chimney status, widening flues and retiring doorbells; real-estate listings now cite chimney ratings ahead of bedroom counts. [[Sleddit]] hosts a weekly "rate my roof" thread moderated by Sleigh_Mechanic. Critics note coverage skews toward houses with roofs, a limitation the Labs acknowledge and the ledger enforces.' },
        { heading: 'See Also', body: 'See [[Naughty List]], [[Sleigh 16 Pro]], [[Santa Claus]], [[Coal (Monetary Policy)]], and [[Sleddit]].' }
      ],
      talk: [
        { user: 'CoalReaper99', when: '22:10, 18 December 2023 (UTC)', indent: 0, text: 'Five chimneys. Zero doorbells. Cocoa left out was at exactly 62 degrees. This is how you get off the list, people.' },
        { user: 'Santa_Real', when: '22:14, 18 December 2023 (UTC)', indent: 1, text: 'Seconded. Also whoever left the full-size candy canes on Elm Street, you are on the Nice fast-track.' },
        { user: 'Terrier_Owner_Oak', when: '09:02, 4 January 2024 (UTC)', indent: 0, text: 'My dog was ASLEEP during the survey. Requesting reclassification from "hostile" to "decorative."' },
        { user: 'CoalReaper99', when: '09:20, 4 January 2024 (UTC)', indent: 1, text: 'Revisit scheduled. Leave out full-size candy canes. No oatmeal raisin. You know what you did, Oak Street.' }
      ]
    },
    {
      id: 'santa-claus',
      title: 'Santa Claus',
      keys: 'santa claus nicholas nicholas claus saint nick chief brand officer sleigh cookies santa real',
      infobox: {
        title: 'Santa Claus',
        rows: [
          ['Full Name', 'Nicholas Claus'],
          ['Official Title', 'Chief Brand Officer'],
          ['Actual Duties', 'Waving, tasting, keynote sleigh reveals'],
          ['Signature Asset', '98-decibel laugh (Workshop Safety rated)'],
          ['Wi-Fi Status', 'Ask [[Mrs. Claus]] (Tuesdays)'],
          ['Reports To', '[[Mrs. Claus]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Santa Claus is the beloved public face of the [[North Pole]], charged with waving from the [[Sleigh 16 Pro]] at the annual keynote, tasting exactly one cookie per household for quality assurance, and maintaining a hearty laugh rated at 98 decibels by Workshop Safety. Internal org charts list him as Chief Brand Officer reporting directly to [[Mrs. Claus]]. External polling names him the most recognized figure on Earth; internal polling names him "the best-dressed attendee of meetings he was not required to attend."' },
        { heading: 'Early Life', body: 'Born Nicholas Claus, he began as a jolly fellow with a toy bench, a snowdrift, and no process. Early associates describe "enormous generosity paired with catastrophic paperwork." The arrival of [[Mrs. Claus]] introduced ledgers, rosters, and the double-check; the bench became a workshop, the workshop became a Pole, and Nicholas became a brand. He signed the 1823 charter three inches tall and drew a sleigh in the margin, a document Legal frames and Finance quietly insures.' },
        { heading: 'Public Role', body: 'Santa Claus is the beloved public face of the [[North Pole]], charged with waving from the [[Sleigh 16 Pro]] at the annual keynote, tasting exactly one cookie per household for quality assurance, and maintaining a hearty laugh rated at 98 decibels by Workshop Safety. Internal org charts list him as Chief Brand Officer reporting directly to [[Mrs. Claus]]. The keynote sleigh reveal — titanium runners era — is his signature address; rehearsals are measured in cocoa.' },
        { heading: 'The Cookie Protocol', body: 'Exactly one cookie per household is sampled under the [[Mrs. Claus]] QA program, with a standing executive waiver for two "at houses that leave out the good kind" (see his Talk page admission). Oatmeal raisin is classified, not tasted; unlabeled oatmeal raisin is forwarded to Compliance with the household\'s [[RoofReview]] file. The Elm Street full-size candy cane corridor earned his only on-record "Nice fast-track" designation, seconding CoalReaper99.' },
        { heading: 'Operational Reality', body: 'Flight plans are filed by compliance elves, the [[Naughty List]] is maintained by automated Claus Intelligence workflows, and rooftop approach ratings come from [[RoofReview]]. Santa last knew the Workshop Wi-Fi password in 2021 and has been politely declined every Tuesday since [citation needed]. His contribution to the 2022 Column-A Sort Incident response was, per minutes, "morale (excellent)" and one (1) laminated apology signed three inches tall.' },
        { heading: 'The Keynotes', body: 'Annual addresses mark the Pole\'s eras: the 1939 fog address (introducing [[Rudolph (Lighting Patent Dispute)|Rudolph]]), the 1968 East Wing address (introducing [[Workshop B]]), the 2016 Shingle Invoice address (introducing [[RoofReview]]), and the titanium-runners reveal. Each ends with the laugh (98 dB) and, since 2019, a Door 4 cocoa salute. Transcripts are laminated; heckling is reverted in 0.04 seconds.' },
        { heading: 'Notable Appearances', body: 'Annual sightings include the [[North Pole]] keynote (titanium runners era), emergency cocoa ration ceremonies after [[The Great Glitter Spill of 2019]], and the [[Workshop B]] holiday party, where he is contractually forbidden from touching the forklift after the Pallet 19 incident. He attends the November 14 commemoration yearly, checks his pockets with everyone else, and — per three witnesses — still sparkles.' },
        { heading: 'Relationship with Mrs. Claus', body: 'He reports to his spouse, announces it at every keynote, and asks her the Wi-Fi password every Tuesday. Her longest published sentence on the subject — "Noted. Back to the sleigh, Nicholas." — appears on her Talk page and, reportedly, on a sticky note on his ClausBook. Workshop consensus: the marriage is the Pole\'s load-bearing structure; the laugh is its load-bearing sound.' },
        { heading: 'Reception', body: 'Global approval is effectively unanimous outside the [[Naughty List]]; Pole-internal approval cites "waving (superb), tasting (disciplined), forklift (banned)."[citation needed] [[Sleddit]] ranks his keynote fits; RoofReview credits his widest-chimney-first doctrine with the 60 percent doorbell-trigger decline. His sticky-note password incident (HoHoHo123, 2021) remains the most-taught IT cautionary tale on the Pole.' },
        { heading: 'See Also', body: 'See [[Mrs. Claus]], [[North Pole]], [[Sleigh 16 Pro]], [[RoofReview]], and [[Naughty List]].' }
      ],
      talk: [
        { user: 'Santa_Real', when: '20:02, 24 December 2024 (UTC)', indent: 0, text: 'I would like the record to show I do much more than wave. I also taste TWO cookies at houses that leave out the good kind.' },
        { user: 'Mrs_Claus_Ops', when: '20:03, 24 December 2024 (UTC)', indent: 1, text: 'Noted. Back to the sleigh, Nicholas.' },
        { user: 'Keynote_Fan_Elm', when: '20:15, 24 December 2024 (UTC)', indent: 0, text: 'The titanium reveal got a bigger cheer than the laugh this year. The laugh still placed second. Historic night.' }
      ]
    },
    {
      id: 'elfdeed',
      title: 'Elfdeed',
      keys: 'elfdeed jobs hiring listings workshop postings group interview workshop b openings',
      infobox: {
        title: 'Elfdeed',
        rows: [
          ['Type', 'Internal job board (mandatory viewing)'],
          ['Open Listings', '47 (all [[Workshop B]])'],
          ['Time to Hire', '11 months (average)'],
          ['Oldest Posting', '#0447 (HVAC Glitter Remediation, since 2019)'],
          ['Group Interview Survival Rate', '0% (2024 cohort)'],
          ['Final Approver', '[[Mrs. Claus]] (the hovering pen)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Elfdeed is the [[North Pole]] internal hiring platform, where every senior hire is personally approved by [[Mrs. Claus]] and every [[Workshop B]] opening has been open since the Carter administration. Listings range from Sleigh Wax Technician to Herring Compliance Officer (breakroom-adjacent, bring own peg for nose). Viewing is mandatory; applying is brave; being hired is, statistically, a rumor [citation needed].' },
        { heading: 'History', body: 'Founded to replace the corkboard (lost in the great cookie fire) and the word-of-mouth system (lost to gossip about Barnaby), Elfdeed digitized Pole hiring in the 2000s. Posting counts have held steady at 47 for six years — not by design, per HR, but because "every time we fill one, the label maker stage claims another candidate." The platform\'s uptime is excellent; its fill rate is a shimmer-zone.' },
        { heading: 'Notable Postings', body: 'Posting #0447 (HVAC Glitter Remediation Specialist, [[Workshop B]] Door 4) has been continuously open since [[The Great Glitter Spill of 2019]], with 47 applicants and zero survivors of the group interview [citation needed]. The Herring Compliance Officer posting notes "breakroom-adjacent duties, peg provided after probation." The Sleigh Wax Technician posting warns that the $399 Runner Wax Dongle "is required and is not a joke, though it reads like one."' },
        { heading: 'Application Process', body: 'Candidates submit a 400-word essay on why glitter is forever, survive a group interview involving one (1) malfunctioning label maker, and complete a background check with [[ElfModBot_9000]] in 0.04 seconds. Appeals are denied in the same window. See the [[Naughty List]] for what happens to candidates who list "forklift experience (Pallet 19)". Essays naming [[Mrs. Claus]] more than twice are flagged as "sycophancy (acceptable, noted)."' },
        { heading: 'The Group Interview', body: 'The group stage centers on the broken Floor 2 label maker, which prints only "SPARKLE" regardless of input. Candidates must label one (1) bin correctly; the 2024 cohort survival rate was 0 percent. HR calls the exercise "a test of grace under shimmer"; survivors — none — would reportedly receive immediate offers and a laminated badge. Job_Hunter_Elf\'s 2025 account ("auto-reverted within 0.04 seconds") is the canonical applicant experience.' },
        { heading: 'Approval & Onboarding', body: 'Every senior hire is personally approved by [[Mrs. Claus]]; the 11-month average time-to-hire is reportedly the duration her pen hovers over the word "no." Onboarding includes orientation (Tongue Incident reenactment, no tongues), the Door 4 pocket-check, and Wi-Fi credentials issued to everyone except [[Santa Claus]], who must ask on Tuesdays. New hires receive one (1) candy cane stipend and infinite glitter.' },
        { heading: 'Criticism', body: '[[Sleddit]] threads call the pipeline "a glitter farm with extra steps," noting 47 perpetually open listings and a 0 percent interview survival rate. HR responds that standards are standards and the label maker is history. Reform proposals — fix the label maker, split posting #0447 into two roles, stop auto-reverting applicants — were reverted by [[ElfModBot_9000]] in 0.04 seconds, which HR cites as "the system working."' },
        { heading: 'See Also', body: 'See [[Workshop B]], [[Mrs. Claus]], [[The Great Glitter Spill of 2019]], [[Naughty List]], and [[ElfModBot_9000]].' }
      ],
      talk: [
        { user: 'Job_Hunter_Elf', when: '09:00, 6 January 2025 (UTC)', indent: 0, text: 'Applied to all 47 listings. Got auto-reverted by ElfModBot_9000 within 0.04 seconds. Is this normal?' },
        { user: 'ElfModBot_9000', when: '09:00, 6 January 2025 (UTC)', indent: 1, text: 'Yes.' },
        { user: 'Job_Hunter_Elf', when: '09:05, 6 January 2025 (UTC)', indent: 0, text: 'Follow-up: is the label maker stage passable if I bring my own labels?' },
        { user: 'Mod_Jingle_HR', when: '09:12, 6 January 2025 (UTC)', indent: 1, text: 'Bringing your own labels is an automatic fail. The bin must say SPARKLE. The bin has always said SPARKLE.' }
      ]
    },
    {
      id: 'cocoa-ration',
      title: 'Emergency Cocoa Ration',
      keys: 'cocoa ration emergency hot cocoa rations breakroom crisis mrs claus door 4',
      infobox: {
        title: 'Emergency Cocoa Ration',
        rows: [
          ['Issuing Authority', '[[Mrs. Claus]] only'],
          ['Standard Dose', '2 mugs + 1 marshmallow (regulation size)'],
          ['Recovery Time', '11 minutes (historical average)'],
          ['Deployed', '[[The Great Glitter Spill of 2019]], Column-A Sort Incident, Herring Code riots'],
          ['Reserve Location', '[[Gingerbread Breakroom (Microwave Code)|Gingerbread Breakroom]] (under the microwave)'],
          ['Machine Status', 'Out of order since 2019 (microwave protocol)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'The Emergency Cocoa Ration is the [[North Pole]]\'s all-hazards comfort protocol: when anything goes wrong, [[Mrs. Claus]] seals the affected door and issues hot cocoa. Standard dose is two mugs plus one regulation marshmallow; morale historically recovers within 11 minutes [citation needed]. The doctrine is the Pole\'s most deployed instrument of state after the laminated notice, and its most photographed — the Door 4 ceremony draws every survivor, one bear, and Gary (reluctantly).' },
        { heading: 'Doctrine & Origins', body: 'The doctrine holds that no crisis survives contact with cocoa administered quickly, hotly, and under authority. Declassified minutes trace it to the 1823 incorporation winter, when a young operation with no process discovered that warm drinks fixed approximately 80 percent of problems and the remaining 20 percent required [[Mrs. Claus]]. Codification followed the 1939 blizzard, when cocoa kept the reserve stable calm until [[Rudolph (Lighting Patent Dispute)|Rudolph]]\'s promotion; the laminated protocol card dates to that week and is now under glass.' },
        { heading: 'Doctrine', body: 'The Emergency Cocoa Ration is the [[North Pole]] all-hazards comfort protocol: when anything goes wrong — glitter in the HVAC, a spreadsheet sorting the entire [[Naughty List]] sideways, herring in the microwave before 10 AM — [[Mrs. Claus]] orders an immediate seal of the affected door and issues hot cocoa. Morale historically recovers within 11 minutes [citation needed]. Administration is by microwave under the four-point code, since the machine is out of order; the 40-elf queue is considered part of the healing.' },
        { heading: 'Famous Deployments', body: 'Rations were issued at Door 4 during [[The Great Glitter Spill of 2019]] (09:18 AM, four minutes post-spill), to 140 honor-roll students who received [[Coal (Monetary Policy)|premium anthracite]] by mistake in 2022 (with apology marshmallows), and to [[RoofReview]] field surveyors after the Oak Street oatmeal raisin scandal. The cocoa machine has been out of order since 2019, so all rations are heated in the breakroom microwave under the four-point code. Herring Code riots (2024, minor, delicious-smelling) were quelled with a double dose and a laminated reminder.' },
        { heading: 'Logistics', body: 'Forty reserve packs sit under the breakroom microwave; overflow pallets fill the [[Workshop B]] sub-basement beside the coal vault (glittery, do not touch). Marshmallows are regulation size — the 2021 "jumbo incident," in which morale overshot and production paused for a snowball fight, is taught in logistics school. Quorum for emergency issuance is three elves and one bear, per the founding minutes; the bear has never voted no.' },
        { heading: 'Medical Assessment', body: 'Workshop Safety rates cocoa "effective against shock, shimmer, spreadsheet remorse, and herring-adjacent despair." Side effects include warmth, consensus, and spontaneous pocket-checking on November 14. The 11-minute recovery figure is the best-documented statistic on the Pole, cited in every article on this site and disputed by no one, not even Barnaby [citation needed].' },
        { heading: 'Criticism', body: 'Critics note the protocol treats symptoms (glitter) rather than causes (Pallet 19 placement, 1968 grates, forklifts). Facilities argues the broken machine proves the doctrine\'s resilience — cocoa works even via microwave queue. A proposal to fix the machine was filed on [[Elfdeed]]; it has been open since the Carter administration like everything else, which supporters call "the system working."' },
        { heading: 'See Also', body: 'See [[Mrs. Claus]], [[Gingerbread Breakroom (Microwave Code)]], [[The Great Glitter Spill of 2019]], [[Coal (Monetary Policy)]], and [[Workshop B]].' }
      ],
      talk: [
        { user: 'Cocoa_Enjoyer', when: '10:15, 14 November 2023 (UTC)', indent: 0, text: 'Four years since the Spill and the cocoa machine is STILL out of order. The microwave has a queue 40 elves deep.' },
        { user: 'Sleigh_Mechanic', when: '10:31, 14 November 2023 (UTC)', indent: 1, text: 'Filed a repair ticket on Elfdeed. It has been open since the Carter administration like everything else.' },
        { user: 'Quartermaster_Elf', when: '11:00, 14 November 2023 (UTC)', indent: 0, text: 'Reminder that regulation marshmallow size is NOT negotiable after the 2021 jumbo incident. We lost a whole shift to a snowball fight.' }
      ]
    },
    {
      id: 'elfmodbot-9000',
      title: 'ElfModBot_9000',
      keys: 'elfmodbot bot moderation revert vandalism appeal naughty list automation 0.04 seconds',
      ambox: 'Notice: This article is monitored by its own subject. Edits are reverted in 0.04 seconds.',
      amboxTone: 'notice',
      infobox: {
        title: 'ElfModBot_9000',
        rows: [
          ['Class', 'Automated moderation entity'],
          ['Response Time', '0.04 seconds'],
          ['Error Rate', '0.00% (self-reported)'],
          ['Appeals Granted Since 1842', '3'],
          ['Motto', 'Reverts first, asks never'],
          ['Supervisor', '[[Mrs. Claus]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'ElfModBot_9000 is the [[North Pole]]\'s automated moderation entity, responsible for reverting Elfipedia vandalism, screening [[Naughty List]] appeals, and background-checking [[Elfdeed]] applicants — each in 0.04 seconds. Its motto, displayed on its user page, is "Reverts first, asks never." Its error rate is 0.00 percent, self-reported, audited by itself, framed in the server room.' },
        { heading: 'History', body: 'Commissioned after the 2022 Column-A Sort Incident proved humans could not be trusted with columns, the Bot absorbed the appeal queue, the edit patrol, and eventually the applicant screening pipeline. Early versions reverted at a leisurely 0.4 seconds; optimization (and, per IT_Elf_04, "removing the politeness subroutine") achieved the current 0.04. The three granted appeals since 1842 all predate the Bot; it cites this as "continuity."' },
        { heading: 'Capabilities', body: 'The Bot patrols every Elfipedia edit, scoring Safety Record optimism, forklift exculpations, and Wi-Fi password disclosures (see the [[Mrs. Claus]] Talk page incident, in which [[Santa Claus]] posted HoHoHo123 and was reverted mid-sentence). It screens [[Elfdeed]] essays for glitter sincerity and sycophancy thresholds, and processes [[Naughty List]] appeals with the famous single-word ruling pipeline. Kevin of Ohio\'s dirt-bike inquiry was suspended within the minute; the IP was forwarded to [[Mrs. Claus]] before the cocoa cooled.' },
        { heading: 'The 0.04 Seconds', body: 'The figure is the Pole\'s most cited statistic after the 11-minute cocoa recovery. Independent measurement is impossible — the Bot reverts measurement attempts — but timestamp analysis of the [[North Pole]] Safety Record edit war ("0 days" vs "3 days" vs "Operational") confirms sub-second responses from stable Wi-Fi and, once, from inside a microwave-shielded breakroom. PR_Cupid was warned; the warning was also issued in 0.04 seconds.' },
        { heading: 'Relationship with Staff', body: 'HR describes the Bot as "a valued colleague with no chair." Mod_Jingle_HR upholds its rulings; IT_Elf_04 maintains its hardware and begs [[Santa Claus]] to stop typing passwords into login boxes the Bot watches. Barnaby has appealed to [[Mrs. Claus]] over it four times; outcomes read, in full: "Denied. Denied. Denied. Stop appealing the Bot, Barnaby."' },
        { heading: 'Controversies', body: 'Critics allege the Bot\'s 0.00 percent error rate is "self-certified" and its appeal queue "a shredder with a timestamp." The 2024 white paper proposing coal reform via strongly worded letters was reverted in 0.04 seconds, which supporters cite as efficiency and reformers cite as exhibit A. A [[Sleddit]] thread asking whether the Bot dreams was locked by the Bot in 0.04 seconds with the note "No." The thread is now taught in philosophy of mind courses.' },
        { heading: 'Cultural Role', body: 'The Bot\'s user-page popover ("Reverts first, asks never") is the most-viewed notice on Elfipedia after the Door 4 stencil. New [[Elfdeed]] applicants address cover letters to it; orientation warns interns never to appeal to [[Mrs. Claus]] because "the queue is 40,000 elves deep and the Bot is the queue." Its strike counter, displayed on every revert banner, is the Pole\'s only universally recognized credit score.' },
        { heading: 'See Also', body: 'See [[Naughty List]], [[Elfdeed]], [[North Pole]], [[Mrs. Claus]], and [[Sleddit]] (for the thread about whether it dreams — it does not).' }
      ],
      talk: [
        { user: 'Job_Hunter_Elf', when: '09:01, 6 January 2025 (UTC)', indent: 0, text: 'Is there a human I can appeal to instead of the Bot? No offense.' },
        { user: 'ElfModBot_9000', when: '09:01, 6 January 2025 (UTC)', indent: 1, text: 'Offense taken. Denied.' },
        { user: 'Mod_Jingle_HR', when: '09:02, 6 January 2025 (UTC)', indent: 1, text: 'To clarify: the Bot IS the human-review queue. The queue is 40,000 elves deep and the Bot is the queue.' }
      ]
    },
    {
      id: 'oatmeal-raisin-scandal',
      title: 'Oak Street Oatmeal Raisin Scandal (2023)',
      keys: 'oatmeal raisin oak street scandal cookies chocolate chip blacklisted 42 households 2023',
      ambox: 'Notice: This article concerns an active blacklist. Do not leave oatmeal raisin out and expect gifts.',
      amboxTone: 'notice',
      infobox: {
        title: 'Oak Street Oatmeal Raisin Scandal',
        rows: [
          ['Date', 'December 2023'],
          ['Households Blacklisted', '42 (permanent)'],
          ['Broken By', 'CoalReaper99 ([[RoofReview]])'],
          ['Offense', 'Oatmeal raisin disguised as chocolate chip'],
          ['Appeal Outcome', 'Denied in 0.04 seconds'],
          ['Restitution', '[[Coal (Monetary Policy)|Premium anthracite]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'The Oak Street Oatmeal Raisin Scandal of 2023 is the largest cookie-fraud event in [[North Pole]] history: 42 households on a single street disguised oatmeal raisin cookies as chocolate chip, deceiving [[Santa Claus]] at the point of tasting. Broken by CoalReaper99 on [[RoofReview]], upheld by [[ElfModBot_9000]] in 0.04 seconds, and punished with permanent blacklisting plus [[Coal (Monetary Policy)|premium anthracite]], the scandal rewrote the [[Naughty List]] automatic-disqualifier statute and ended, locally, the era of unlabeled cookie plates.' },
        { heading: 'Background', body: 'Oatmeal raisin has been classified — not banned, classified — under the [[Mrs. Claus]] QA program for decades: legal to serve, mandatory to label. Oak Street, a five-chimney corridor one block from Elm Street\'s famous candy-cane fast-track, had prior findings: three 2021 "raisin-adjacent" warnings and one 2022 incident involving "a cookie that crunched wrong." Compliance officers now describe the street\'s trajectory as "a real 09:14 in slow motion."' },
        { heading: 'The Discovery', body: 'On December 18, 2023, CoalReaper99\'s field review noted "chocolate chips with suspicious fiber content" at six addresses, escalating by midnight to 42. [[RoofReview]] Labs confirmed raisin DNA by soot-adjacent crumb analysis; the tasting notes ("chewy, betraying, faintly virtuous") entered the Compliance file verbatim. Santa\'s own review — seconded on Talk, "you are on the Nice fast-track" having been earned by Elm Street, not Oak — called the deception "the empty-milk-carton of cookies."' },
        { heading: 'Enforcement', body: 'All 42 households were permanently blacklisted on [[RoofReview]] (one chimney, cause cited), reclassified on the [[Naughty List]], and issued premium anthracite under the [[Coal (Monetary Policy)|coal standard]] — the Treasury\'s first mass punitive distribution since the 2022 anomaly. Appeals were denied by [[ElfModBot_9000]] in 0.04 seconds; the fastest denial, 0.03 seconds, is framed in Compliance ("the street that appealed together"). Apology marshmallows were not issued; the offense, per [[Mrs. Claus]], is "the one statute cocoa does not precede."' },
        { heading: 'Aftermath on Oak Street', body: 'Real-estate listings dropped the street\'s chimney average to one; doorbells were removed preemptively; a neighborhood association rebranded as "Oak Street (Chocolate Chip Only Since 2024)" with laminated signage. Terrier_Owner_Oak\'s unrelated "hostile vs. decorative" dog dispute, resolved the same quarter, is still Oak Street\'s second-most-read Talk thread — a fact residents cite as "growth." CoalReaper99 revisits annually; the 2024 review reads, in full: "No oatmeal raisin. You know what you did."' },
        { heading: 'Legal Legacy', body: 'The scandal codified the oatmeal raisin automatic-disqualifier: unlabeled oatmeal raisin is now the [[Naughty List]]\'s top trigger, ahead of ALL-CAPS gift demands and LEGO tree traps. Labeling standards require font no smaller than "chip-sized," and the 42 Oak Street precedent is cited in every QA orientation alongside the words "the ledger is the ledger." A 2024 reform white paper proposing strongly worded letters instead of coal was reverted in 0.04 seconds.' },
        { heading: 'See Also', body: 'See [[Naughty List]], [[RoofReview]], [[Coal (Monetary Policy)]], [[Santa Claus]], and [[ElfModBot_9000]].' }
      ],
      talk: [
        { user: 'CoalReaper99', when: '22:10, 18 December 2023 (UTC)', indent: 0, text: 'Documenting the fiber content findings here for the record. Six houses confirmed, expanding. Chips should not be chewy. Chips should never be virtuous.' },
        { user: 'Santa_Real', when: '22:14, 18 December 2023 (UTC)', indent: 1, text: 'Seconded. Elm Street, you remain on the fast-track. Oak Street, we need to talk.' },
        { user: 'Oak_Street_Resident', when: '08:00, 5 January 2024 (UTC)', indent: 0, text: 'Requesting leniency. The raisins were large. At a glance, in dim porch light, they read as chips.' },
        { user: 'ElfModBot_9000', when: '08:00, 6 January 2024 (UTC)', indent: 1, text: 'Denied. Porch lighting is the homeowner\'s responsibility.' }
      ]
    },
    {
      id: 'sleddit',
      title: 'Sleddit',
      keys: 'sleddit forum threads rate my roof keynote fits disco bear resale coal prices discussion board',
      infobox: {
        title: 'Sleddit',
        rows: [
          ['Type', 'Workshop discussion board (unofficial, unavoidable)'],
          ['Top Communities', 'r/rate_my_roof, r/keynote_fits, r/discodeals'],
          ['Moderators', 'Sleigh_Mechanic, Mod_Jingle_HR (reluctant)'],
          ['Most Locked Thread', '"Does the Bot dream?" (locked in 0.04s)'],
          ['Relationship to Management', 'Read daily, acknowledged never']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Sleddit is the [[North Pole]]\'s unofficial discussion board, hosting the weekly "rate my roof" thread, keynote-fit rankings, Disco Bear resale values, and coal-price analysis by [[Coal (Monetary Policy)|Treasury]] watchers. Management reads it daily and acknowledges it never; [[ElfModBot_9000]] moderates it in 0.04 seconds and philosophizes in it not at all. All [[Workshop B]] listings leak here first, usually with the subject line "47 again."' },
        { heading: 'Major Communities', body: 'r/rate_my_roof, moderated by Sleigh_Mechanic, grades user-submitted rooftops against [[RoofReview]] standards ("widest chimney first," "retire the doorbell"). r/keynote_fits ranks [[Santa Claus]]\'s annual looks; the titanium-reveal look outperformed the laugh in 2024, a historic upset. r/discodeals tracks Limited Edition Disco Bear resale (triple retail, wrapper is 2019, do not open). r/columnsoccer remains quarantined since the 2022 sort incident; membership requires Compliance clearance and emotional stability.' },
        { heading: 'Notable Threads', body: 'The 2023 "Trust me bro — Workshop B Archives" sourcing meme originated here and is now a formal Elfipedia citation. The "DimmerBoy" crowdfunding post for Dasher\'s [[Rudolph (Lighting Patent Dispute)|Rudolph]]-rival dimmer raised no funding but 4,000 comments, 3,900 of them from Blitzen. The "Does the Bot dream?" thread was locked by [[ElfModBot_9000]] in 0.04 seconds with the single-word ruling "No," now taught in philosophy of mind courses and cross-stitched in the server room.' },
        { heading: 'Relationship with Elfipedia', body: 'Sleddit threads are the primary source of Talk-page energy and the secondary source of article content: the microwave queue headcount, the Carbon Mini unboxing discourse, and the "47 again" hiring meme all entered Elfipedia via Sleddit screenshots. Editors warn that Sleddit is "a rumor mill with excellent lighting" — fitting, given the [[Rudolph (Lighting Patent Dispute)|4,200-lumen]] moderation presence — and require two confirmations or one CoalReaper99 for promotion to article text.' },
        { heading: 'Moderation', body: 'Sleigh_Mechanic moderates roof content with gasket-level precision; Mod_Jingle_HR moderates reluctantly between badge-log lookups. [[ElfModBot_9000]] handles appeals, spam, and philosophy. Ban durations are measured in cocoa doses; permanent bans are measured in anthracite. The single unbanned-everyone day (2021 jumbo-marshmallow incident, snowball fight) is commemorated annually with a locked thread and a laminated apology.' },
        { heading: 'See Also', body: 'See [[RoofReview]], [[Sleigh 16 Pro]], [[Rudolph (Lighting Patent Dispute)]], [[Elfdeed]], and [[ElfModBot_9000]] (for the lock heard round the Pole).' }
      ],
      talk: [
        { user: 'Sleigh_Mechanic', when: '11:26, 9 September 2025 (UTC)', indent: 0, text: 'Rate-my-roof rule reminder: photos must include the doorbell OR a signed affidavit of doorbell retirement. No exceptions, no herring.' },
        { user: 'Blitzen_Official', when: '18:15, 22 December 2021 (UTC)', indent: 1, text: 'Cross-posting my DimmerBoy link here since Legal keeps reverting the article. Back the dimmer. Free row two.' },
        { user: 'ElfModBot_9000', when: '18:15, 22 December 2021 (UTC)', indent: 2, text: 'Crowdfunding links are spam. Row two is load-bearing. Denied.' }
      ]
    },
    {
      id: 'dasher',
      title: 'Dasher',
      keys: 'dasher reindeer row two speed grievance dimmerboy right flank formation fastest',
      ambox: 'Notice: This article\'s speed figures are disputed by Rudolph and were measured by the wind.',
      amboxTone: 'notice',
      infobox: {
        title: 'Dasher',
        rows: [
          ['Position', 'Row Two, Right Flank'],
          ['Top Speed', '68 knots (measured by the wind)'],
          ['Grievances Filed', '1 (2021, jointly with [[Blitzen]])'],
          ['Commercial Venture', 'DimmerBoy ($0 raised)'],
          ['Eyewear', 'Tinted (row-two issue)'],
          ['Union Role', 'Overtime auditor, [[Reindeer Union (Local 25)]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Dasher is the row-two right-flank reindeer of the [[North Pole]] flight formation, celebrated for explosive rooftop departures and for resenting the light in which he makes them. Promoted to row two during the titanium transition, he is officially the fastest reindeer off a roof and unofficially the loudest critic of [[Rudolph (Lighting Patent Dispute)|Rudolph\'s]] forward beacon. His 2021 joint grievance with [[Blitzen]] won tinted goggles for rows two through nine; his competing dimmer product, DimmerBoy, won no funding. Teammates describe him as "first to the chimney, first to file."' },
        { heading: 'Early Career', body: 'Dasher graduated from the reserve stable a decade after the fog that made [[Rudolph (Lighting Patent Dispute)|Rudolph]] famous, a timing he has described as "suspicious for everyone." Early personnel files praise his acceleration and note, in what archivists confirm is his own marginal handwriting on Rudolph\'s file, the phrase "a headlight with opinions." He earned row two by winning three consecutive spring time trials and one shouting match, both timed.' },
        { heading: 'Flying Style', body: 'Dasher flies like a rumor: low, fast, and slightly ahead of the facts. His rooftop departure — full power before the runners clear the ridge — is clocked at 68 knots by sympathetic instruments and described by [[Comet]] as "showing off for the shingles." The style rattles the [[Sleigh 16 Pro]] cupholder at Mach 4.2 banks, a complaint Sleigh_Mechanic logs annually and Dasher frames as "the cost of being first."' },
        { heading: 'The 2021 Grievance', body: 'In December 2021, Dasher and [[Blitzen]] filed the formation\'s first joint complaint, alleging retinal afterimages lasting up to four hours during clear-sky test flights. [[Rudolph (Lighting Patent Dispute)|Rudolph]] maintained his luminosity was a medically protected navigational asset; arbitration, chaired by [[Mrs. Claus]], issued tinted goggles and the instruction that Rudolph "stop demonstrating the nose at parties." Dasher considers the goggles a victory and wears the darkest pair out of principle.' },
        { heading: 'DimmerBoy', body: 'Dasher\'s crowdfunded answer to the beacon problem — a clip-on dimmer for row-one noses — raised $0 but generated 4,000 comments on [[Sleddit]], a record for a product with no prototype. Legal reverts every article mention within the hour; [[Blitzen]] reposts it within two. The campaign page\'s motto, "Back the dimmer. Free row two," is cross-stitched in the server room beneath the Bot\'s ruling ("No.").' },
        { heading: 'Relationship with Rudolph', body: 'The row-one/row-two dynamic is the formation\'s longest-running weather system. Dasher acknowledges the 1939 fog save annually, on the record, and resumes resenting the beam by mid-January. [[Rudolph (Lighting Patent Dispute)|Rudolph\'s]] standing reply — "Stay mad in row 2, Dasher" — appears on both reindeer\'s Talk pages and one laminated breakroom notice whose origin HR declines to discuss.' },
        { heading: 'Union Activity', body: 'As overtime auditor for [[Reindeer Union (Local 25)]], Dasher certifies fog-bonus hours and polices the tinted-goggle replacement schedule with litigious tenderness. He negotiated the clause indexing carrot premiums to oats and takes full credit for it at every meeting, including meetings about other clauses. Attendance is mandatory; his marginal notes are not, but appear anyway.' },
        { heading: 'See Also', body: 'See [[Blitzen]], [[Rudolph (Lighting Patent Dispute)]], [[Reindeer Union (Local 25)]], [[Sleigh 16 Pro]], [[Sleddit]], and [[The Foggy Night of 1939]].' }
      ],
      talk: [
        { user: 'Dasher_Official', when: '17:45, 22 December 2021 (UTC)', indent: 0, text: 'Updating my top speed to 68 knots. Sources: me, and the wind.' },
        { user: 'Rudolph_Nav', when: '18:02, 22 December 2021 (UTC)', indent: 1, text: 'The wind declined to comment. Stay mad in row 2, Dasher.' },
        { user: 'Blitzen_Official', when: '18:15, 22 December 2021 (UTC)', indent: 1, text: 'Co-signing the speed. Co-signing the grievance. Somebody co-sign my man\'s DimmerBoy.' },
        { user: 'Mod_Jingle_HR', when: '09:12, 5 January 2024 (UTC)', indent: 0, text: 'Speed figures require RoofReview Labs verification. The Labs are busy with soot. Please stop timing each other with the microwave clock.' }
      ]
    },
    {
      id: 'dancer',
      title: 'Dancer',
      keys: 'dancer reindeer formation choreography elm street turn hoofwork grace synchronized',
      infobox: {
        title: 'Dancer',
        rows: [
          ['Position', 'Row Three, Left Flank'],
          ['Specialty', 'Synchronized turns'],
          ['Signature Move', 'The Elm Street Turn'],
          ['Rehearsals', '300 per year (self-imposed)'],
          ['Endorsement', 'Hoof polish (unauthorized, then regulated)'],
          ['Union Role', 'Rehearsal-pay advocate, [[Reindeer Union (Local 25)]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Dancer is the row-three left-flank reindeer and the formation\'s choreographer, responsible for the synchronized banking that lets nine reindeer and one [[Sleigh 16 Pro]] thread a cul-de-sac without touching a weathervane. Famous for the Elm Street Turn — a full-formation bank over Elm Street\'s candy-cane corridor — Dancer rehearses 300 times a year and counts [[Prancer]]\'s improvisations as "unrehearsed weather." The grace dispute between them has been pending since 2019.' },
        { heading: 'Formation Dancing', body: 'Every December 24 bank, wheel, and chimney-approach queue is charted by Dancer on laminated cards, cross-referenced to [[RoofReview]] approach data and [[Rudolph (Lighting Patent Dispute)|Rudolph\'s]] low-visibility flags. The cards are color-coded, glitter-sealed, and — per Sleigh_Mechanic — "the only paperwork on the Pole heavier than the Naughty List." New formation members drill the cards until their hooves memorize them, which takes approximately one November.' },
        { heading: 'The Elm Street Turn', body: 'The signature maneuver banks all nine reindeer over Elm Street\'s full-size candy-cane corridor in a single silent arc, a move CoalReaper99\'s field review called "the reason the fast-track exists." [[OrbitCam 4K]] footage of the Turn is the most replayed landing video after the barbecue incident. Sleigh_Mechanic notes the Turn scuffs the titanium runners in a distinctive chevron; Dancer calls the chevrons "signatures."' },
        { heading: 'Training Regimen', body: 'Three hundred rehearsals a year, dawn to cocoa, including the infamous "fog Tuesdays" in which the formation flies blindfolded behind [[Vixen]]\'s backup beacon. Reserve-stable graduates describe the program as "ballet with weather." Dropout rate is zero, mostly because [[Vixen]] stands at the edge of the practice field looking disappointed in advance.' },
        { heading: 'The Grace Dispute', body: 'Since 2019, Dancer and [[Prancer]] have contested the title of the formation\'s most graceful reindeer through Talk pages, keynote flyover one-upmanship, and competing hoof-polish endorsements. Arbitration was requested in 2021; [[Mrs. Claus]] ruled "Both graceful. Back to work," laminated it, and assigned them adjacent rows. Both cite the ruling as victory. The dispute continues, gracefully.' },
        { heading: 'Hoof Care', body: 'Dancer\'s unauthorized hoof-polish endorsement — glossy, cocoa-scented, visible from [[Magnetic North]] on clear nights — drew a Legal letter and then, after Santa personally complimented the shine, a regulation. The polish is now standard issue, applied under the Bow Spec\'s sister standard, and the endorsement money funds the rehearsal cocoa pool. Legal\'s letter is framed. The frame is polished.' },
        { heading: 'Union Activity', body: 'As rehearsal-pay advocate, Dancer secured fog-Tuesday overtime and the cocoa-pool stipend, both indexed to the oat premium. Union minutes credit "tireless advocacy and 300 annual demonstrations." [[Dasher]] seconded the motion on condition the demonstrations stay above row two.' },
        { heading: 'See Also', body: 'See [[Prancer]], [[Vixen]], [[Comet]], [[RoofReview]], [[Sleigh 16 Pro]], and [[Reindeer Union (Local 25)]].' }
      ],
      talk: [
        { user: 'Dancer_Official', when: '10:02, 14 March 2022 (UTC)', indent: 0, text: 'Logging all 300 rehearsals for the record. Fog Tuesdays count double. My hooves have memorized November.' },
        { user: 'Prancer_Official', when: '10:20, 14 March 2022 (UTC)', indent: 1, text: 'Grace cannot be rehearsed, Dancer. It can only be witnessed. Usually mine.' },
        { user: 'Sleigh_Mechanic', when: '11:26, 9 September 2025 (UTC)', indent: 0, text: 'The Elm Street Turn scuffs runners in a chevron pattern. I have stopped logging it as damage and started logging it as signatures.' },
        { user: 'Mod_Jingle_HR', when: '11:40, 9 September 2025 (UTC)', indent: 1, text: 'The grace dispute remains arbitrated. "Both graceful. Back to work." Stop filing flight plans as evidence.' }
      ]
    },
    {
      id: 'prancer',
      title: 'Prancer',
      keys: 'prancer reindeer prance showmanship gait efficiency keynote flyover grace audit',
      infobox: {
        title: 'Prancer',
        rows: [
          ['Position', 'Row Four'],
          ['Gait', 'The Prance (4% energy surcharge)'],
          ['Keynote Flyovers', '12 (all of them, per Prancer)'],
          ['Antler Styling', 'Regulation-adjacent'],
          ['Efficiency Rating', 'Flagged by [[Claus Intelligence]]'],
          ['Union Standing', 'Showmanship delegate, [[Reindeer Union (Local 25)]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Prancer is the row-four reindeer and the formation\'s showman, famous for a high-stepping gait that wastes 4 percent of cruise energy and generates 100 percent of the silhouette children draw from memory. Every Santa keynote flyover since the titanium era has opened with the Prance; [[Claus Intelligence]] flags the gait in every efficiency audit; [[ElfModBot_9000]] denies every appeal in 0.04 seconds. Prancer considers this "the cost of being iconic" and prances to the oat bin to prove it.' },
        { heading: 'The Prance', body: 'Biomechanists at the Stable-Block Annex describe the gait as "vertical ambition with lateral consequences": knees high, head higher, forward progress technically achieved. The 4 percent energy surcharge is the best-documented figure in formation science after the 11-minute cocoa recovery. [[Dancer]] calls it "unrehearsed weather." Prancer calls Dancer\'s turns "showing off sideways." Both are correct, per the laminated ruling.' },
        { heading: 'Keynote Flyovers', body: 'Prancer has opened all twelve titanium-era keynote flyovers, a streak Santa\'s office confirms and [[Dasher]] disputes on speed grounds. The titanium-reveal entrance — a full Prance across the keynote skylight at Mach 4.2, cupholder level — out-polled the laugh in rehearsal and placed second on the night, a historic evening for everyone except the laugh. Transcripts note "sustained hoof noise."' },
        { heading: 'The Efficiency Audit', body: 'Each year, [[Claus Intelligence]] flags the Prance as the formation\'s largest avoidable energy cost and each year Prancer appeals on grounds of " silhouette load-bearing." Each year [[ElfModBot_9000]] denies the appeal in 0.04 seconds. The 2024 ruling added a personal note — "Iconic. Denied." — now framed above the oat bin. Econ_Elf_12 estimates the surcharge at 40,000 candy canes a season; Prancer estimates the silhouette at priceless.' },
        { heading: 'Antler Styling', body: 'Prancer\'s antlers — waxed, symmetrical, regulation-adjacent — are maintained under a personal standard stricter than the Bow Spec. The styling sessions double as the formation\'s gossip exchange, a function [[Vixen]] tolerates because "somebody has to know things." The wax is runner-grade, applied without the [[Runner Wax Dongle|dongle]], a loophole Legal has been closing since 2023.' },
        { heading: 'The Grace Dispute', body: 'Prancer\'s position in the grace dispute is that grace, unlike turning, cannot be rehearsed and therefore cannot be Dancer\'s. Evidence filed includes twelve keynote flyovers, the children\'s-drawing silhouette standard, and one slow-motion Elm Street Turn in which Prancer is, admittedly, magnificent. [[Mrs. Claus]]\'s ruling — "Both graceful. Back to work." — is cited by Prancer as naming Prancer first, which it does not.' },
        { heading: 'Reception', body: 'Children draw Prancer. That is the whole of the polling: when asked to draw "a reindeer," 7 in 10 households produce the Prance. [[RoofReview]] reviewers award style points informally; Santa sorts widest-chimney-first but watches Prancer-first. The silhouette appears on the [[WrapBox Studio]] commemorative paper, mid-prance, slightly gilt.' },
        { heading: 'See Also', body: 'See [[Dancer]], [[Claus Intelligence]], [[ElfModBot_9000]], [[Santa Claus]], and [[Sleigh 16 Pro]].' }
      ],
      talk: [
        { user: 'Prancer_Official', when: '08:00, 3 January 2024 (UTC)', indent: 0, text: 'Appealing the efficiency flag. Grounds: the silhouette is load-bearing. Twelve keynotes. Ask the children.' },
        { user: 'ElfModBot_9000', when: '08:00, 3 January 2024 (UTC)', indent: 1, text: 'Iconic. Denied.' },
        { user: 'Dancer_Official', when: '08:20, 3 January 2024 (UTC)', indent: 0, text: 'Grace is a turn executed 300 times. Not weather. A turn.' },
        { user: 'Econ_Elf_12', when: '09:00, 3 January 2024 (UTC)', indent: 0, text: 'For the record, the surcharge is 4% and the silhouette is doing a lot of work in this household\'s defense. Priceless is not a number, but noted.' }
      ]
    },
    {
      id: 'vixen',
      title: 'Vixen',
      keys: 'vixen reindeer backup beacon night vision reserve stable mentor fog second navigator',
      infobox: {
        title: 'Vixen',
        rows: [
          ['Position', 'Row Five'],
          ['Role', 'Backup beacon / fog second'],
          ['Output', '600 lumens (union-approved)'],
          ['Mentees Graduated', '14 (reserve stable program)'],
          ['Night Vision', 'Best in formation ([[RoofReview]] Labs-tested)'],
          ['Union Role', 'Grievance mediator, [[Reindeer Union (Local 25)]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Vixen is the row-five reindeer, backup beacon, and fog second of the [[North Pole]] formation — the reasonable light behind the unreasonable one. Her 600 lumens are union-approved, fog-penetrating, and pointedly non-litigated; her night vision, tested by [[RoofReview]] Labs, can read chimney smoke at two kilometers. She vouched for [[Rudolph (Lighting Patent Dispute)|Rudolph\'s]] 1939 promotion, mentors every reserve-stable graduate including [[Cupid]], and is described in union minutes as "the adult in rows three through nine."' },
        { heading: 'Backup Beacon', body: 'When the lead beacon is too bright for close formation work — which, per the 2021 grievance, is most close formation work — the formation flies on Vixen. Her 600-lumen output cuts fog without cutting retinas, a balance Dasher calls "a candle" and Blitzen calls "a candle I can see by." The beacon has never drawn an ATC citation, a streak ATC_North attributes to "basic shielding, a lost art."' },
        { heading: 'The 1939 Vouch', body: 'On the night of the great blizzard, it was Vixen who told command to "light the reserve kid and follow him," overruling two senior navigators and one decorative compass. She flew Rudolph\'s wing through zero visibility and has never once mentioned it first at parties, which [[Rudolph (Lighting Patent Dispute)|Rudolph]] mentions constantly on her behalf. The vouch is the warmest document in the Pole archive and the only one without glitter on it.' },
        { heading: 'Reserve Stable Mentorship', body: 'Fourteen graduates, zero washouts, one rule: "fly the fog, not the fame." The program\'s alumni include [[Cupid]], three fog-Tuesday instructors, and every current reserve. Training culminates in a blindfolded practice flight behind Vixen\'s beacon, after which graduates receive tinted goggles and the traditional warning: "Row one is bright. Rows two through nine are family."' },
        { heading: 'Night-Vision Study', body: '[[RoofReview]] Labs\' landmark 2022 study confirmed Vixen reads chimney smoke composition at two kilometers — oat vs. herring vs. "raisin-adjacent" — making her the formation\'s second opinion on every questionable rooftop. CoalReaper99 cites the study in 40 reviews. The Labs\' follow-up — whether she can see the future — was declined funding and is allegedly ongoing anyway.' },
        { heading: 'Grievance Mediation', body: 'Vixen mediated the 2021 grievance outcome both sides claim: Dasher credits her with the goggles, [[Blitzen]] credits her with the fog-bonus reaffirmation, and [[Rudolph (Lighting Patent Dispute)|Rudolph]] credits her with the "parties" instruction being softened from a ban to guidance. Her mediation method, per minutes, is "listening until everyone is embarrassed." Success rate: 100 percent. Embarrassment rate: same.' },
        { heading: 'Temperament', body: 'Calm is Vixen\'s flight characteristic and management strategy. She has never filed a grievance, raised her voice above a foghorn, or lost a mentee. When [[Dasher]] and [[Blitzen]] re-litigate the fog debt on Talk pages, her single annual comment — "He got us through. Fly the fog, not the fame." — ends the thread. It has ended it nine years running [citation needed].' },
        { heading: 'See Also', body: 'See [[Cupid]], [[Rudolph (Lighting Patent Dispute)]], [[The Foggy Night of 1939]], [[Reindeer Union (Local 25)]], and [[Comet]].' }
      ],
      talk: [
        { user: 'Vixen_Official', when: '19:39, 24 December 2023 (UTC)', indent: 0, text: 'Annual reminder: he got us through. Fly the fog, not the fame.' },
        { user: 'Rudolph_Nav', when: '19:45, 24 December 2023 (UTC)', indent: 1, text: 'She vouched for me when I was a reserve kid with a glow. Everything else is details.' },
        { user: 'Dasher_Official', when: '20:02, 24 December 2023 (UTC)', indent: 1, text: 'Noted. Respectfully: 600 lumens is a candle.' },
        { user: 'Cupid_Official', when: '20:15, 24 December 2023 (UTC)', indent: 0, text: 'Mentor confirming the program works. Zero washouts. I can read smoke at two kilometers and feelings at three.' }
      ]
    },
    {
      id: 'comet',
      title: 'Comet',
      keys: 'comet reindeer greenland veteran endurance shortcut seniority long haul magnetic',
      infobox: {
        title: 'Comet',
        rows: [
          ['Position', 'Row Six'],
          ['Service Since', 'Before the Greenland era (pre-1974)'],
          ['Endurance Record', 'Longest continuous shift (31 hours)'],
          ['Signature', "Comet's Shortcut (charted wind corridor)"],
          ['Seniority', 'Highest (non-navigator)'],
          ['Union Role', 'Seniority steward, [[Reindeer Union (Local 25)]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Comet is the row-six reindeer and the formation\'s senior flyer, the only active reindeer who navigated by [[Magnetic North]] and lived to joke about Greenland. His service predates the titanium runners, [[RoofReview]], and the laminated era; his endurance record — 31 continuous hours in whiteout — predates the concept of shifts. Young reindeer are told two things on arrival: respect the fog, and do not touch Comet\'s parking spot, which is nearest the oats by charter older than the charter.' },
        { heading: 'The Greenland Years', body: 'Before 1974, navigation meant a decorative compass, a laminated prayer, and ending up over confused parts of Greenland. Comet flew those routes for six seasons and brought every flight home, navigating the last leg — by his account — "by cocoa smell and spite." The Greenland logs, preserved in [[Basement C]], record positions best described as aspirational. The survey team cites them as proof the drift is real and morale was realer.' },
        { heading: "Comet's Shortcut", body: 'A high-altitude wind corridor over the Atlantic leg that trims 40 minutes off the December 24 route, charted by Comet in 1981 and confirmed by the survey team after a decade of skeptical re-lamination. The chart hangs in navigation school beside the decorative compasses, labeled "USE THIS ONE." [[Claus Intelligence]] routing models independently rediscovered it in 2023 and recommended it with full confidence, unaware it had a name and a pension.' },
        { heading: 'Endurance Record', body: 'During the whiteout of 1988, Comet flew 31 continuous hours — two full route segments plus a mercy diversion — landing only when the fog lifted and [[Vixen]] ordered him down "in the tone." The oat bin was brought to the stable. The record is officially unbreakable under current rest rules, which Comet calls "the union protecting you from yourselves." [[Cupid]] attempted 32 hours in training; Vixen intercepted him at hour nine with cocoa.' },
        { heading: 'Mentorship', body: 'Comet teaches the Greenland elective: dead reckoning, spite navigation, and "what to do when the compass points at the microwave" (answer: follow [[Dancer]]\'s cards, ignore Gary\'s lunch). [[Donner]] credits Comet with his thunder-timing; [[Blitzen]] credits him with nothing, "out of respect for the hierarchy." Graduation is marked by a flyover of Greenland, at altitude, waving.' },
        { heading: 'Seniority & Standing', body: 'Highest non-navigator seniority confers three rights: the oat-adjacent parking spot, first refusal of fog bonuses, and the opening anecdote at union meetings. His stable-block walk-of-fame star is the only one polished by other reindeer\'s hooves passing in respect — or in avoidance, per [[Dasher]], who denies everything and polishes hardest.' },
        { heading: 'See Also', body: 'See [[Magnetic North]], [[The Foggy Night of 1939]], [[Donner]], [[Reindeer Union (Local 25)]], and [[Sleigh 16 Pro]].' }
      ],
      talk: [
        { user: 'Comet_Official', when: '06:00, 15 January 2024 (UTC)', indent: 0, text: 'Greenland builds character. I have six seasons of character. The logs are in Basement C and the positions are aspirational.' },
        { user: 'Survey_Elf_2', when: '08:05, 15 January 2024 (UTC)', indent: 1, text: 'Confirming the Shortcut corridor exists and the Greenland positions were indeed aspirational. It moved again, by the way.' },
        { user: 'Compass_Elf', when: '09:12, 15 January 2024 (UTC)', indent: 0, text: 'Requesting the Greenland logs for the museum. Also requesting colore commentary. Comet tells it better.' },
        { user: 'Mod_Jingle_HR', when: '09:20, 15 January 2024 (UTC)', indent: 1, text: 'Approved. Please nobody fly to Greenland for "research" again. The last expedition needed cocoa airlifted in.' }
      ]
    },
    {
      id: 'cupid',
      title: 'Cupid',
      keys: 'cupid reindeer youngest reserve valentine transfer navigation prodigy vixen mentee',
      infobox: {
        title: 'Cupid',
        rows: [
          ['Position', 'Row Seven'],
          ['Distinction', 'Youngest active reindeer'],
          ['Graduated', 'Reserve stable (first in class, [[Vixen]] program)'],
          ['Valentine Incident', 'February 2019 (archived, do not ask)'],
          ['Night Vision', 'Second-best (smoke at 1.8 km)'],
          ['Mentor', '[[Vixen]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Cupid is the row-seven reindeer and the youngest active flyer on the [[North Pole]] formation, a [[Vixen]]-program graduate who finished first in class and reads chimney smoke at 1.8 kilometers. Transferred in after the Valentine Incident of February 2019 — archived, sealed, "do not ask" — Cupid flies with the earnestness of someone proving something and the accuracy of someone who already has. The formation\'s group chat lists Cupid\'s status as "baby, but load-bearing."' },
        { heading: 'Reserve Stable Years', body: 'The reserve stable program under [[Vixen]] graduates roughly one flyer a decade; Cupid graduated first in class, zero washout cohort, with commendations in fog navigation, smoke reading, and "not asking about February." Training culminated in the traditional blindfolded flight behind Vixen\'s beacon; Cupid\'s flight log records the landing as "soft as cocoa." Vixen\'s evaluation reads, in full: "Ready. Kind. Do not let row two corrupt him."' },
        { heading: 'The Valentine Transfer', body: 'In February 2019, Cupid was temporarily seconded to a February 14 logistics operation involving heart-shaped routing, a decorative compass, and — per the sealed file — "unprecedented arrow-adjacent paperwork." Details are archived in [[Basement C]] under seal. What is public: the transfer to December operations was immediate, the performance reviews were glowing, and [[Comet]]\'s welcome speech consisted of the words "Greenland builds character. You will not be going."' },
        { heading: 'Flying Style', body: 'Cupid flies textbook: Dancer\'s cards to the letter, Vixen\'s beacon discipline, Comet\'s corridor when cleared. Instructors call the style "laminated flight" and mean it as the highest praise. The only flourish is a small celebratory kick after difficult landings, documented by [[OrbitCam 4K]] and beloved by [[RoofReview]] commenters. Dasher calls it "showing off." Cupid calls it "joy." Both filings are on record.' },
        { heading: 'Smoke-Reading Prodigy', body: 'At 1.8 kilometers, Cupid\'s smoke reading is second only to Vixen\'s two — oat vs. herring vs. "raisin-adjacent" — and improving yearly. [[RoofReview]] Labs\' 2024 follow-up study predicts parity by 2027, a finding Vixen framed and Cupid pretends not to have seen. The skill makes Cupid the formation\'s second opinion on questionable rooftops and the first opinion anyone asks when Vixen is napping, which is never, but hypothetically.' },
        { heading: 'Relationship with Vixen', body: 'Mentor and mentee remain in daily contact via the fog-Tuesday instructor channel, where Vixen critiques Cupid\'s landings ("soften the left") and Cupid reports formation gossip ("row two is at it again"). When Cupid attempted a 32-hour endurance flight in training, Vixen intercepted him at hour nine with cocoa and the words "Comet\'s record is a warning, not an invitation." Cupid landed. The cocoa was regulation.' },
        { heading: 'Reception', body: 'Children\'s mail addressed to Cupid spikes every February, forwarded unopened from the sealed archive with a Nice-list sticker. [[Sleddit]]\'s r/rate_my_roof voted Cupid "most reassuring silhouette after the Prance." Santa\'s office notes Cupid is the only reindeer whose annual review contains the phrase "a delight" without a following "but."' },
        { heading: 'See Also', body: 'See [[Vixen]], [[Comet]], [[Reindeer Union (Local 25)]], [[RoofReview]], [[Basement C]], and [[The Foggy Night of 1939]].' }
      ],
      talk: [
        { user: 'Cupid_Official', when: '20:15, 24 December 2023 (UTC)', indent: 0, text: 'Mentor confirming the program works. Zero washouts. I can read smoke at two kilometers and feelings at three.' },
        { user: 'Vixen_Official', when: '20:20, 24 December 2023 (UTC)', indent: 1, text: '1.8 kilometers. Feelings at two. Stay humble, baby.' },
        { user: 'Dasher_Official', when: '20:25, 24 December 2023 (UTC)', indent: 1, text: 'The kick after landings is showing off and I will be filing it as such.' },
        { user: 'Mod_Jingle_HR', when: '09:00, 6 January 2024 (UTC)', indent: 0, text: 'Reminder: the February file is sealed. Do not ask about February on Elfipedia. The last person who asked got cocoa and a warning.' }
      ]
    },
    {
      id: 'donner',
      title: 'Donner',
      keys: 'donner reindeer thunder landing left flank storm timing percussion takeoff',
      ambox: 'Note: This article\'s decibel figures were measured during a thunderstorm and may flatter the subject.',
      amboxTone: 'notice',
      infobox: {
        title: 'Donner',
        rows: [
          ['Position', 'Row Eight, Left Flank'],
          ['Takeoff Volume', '96 dB (thunder-adjacent)'],
          ['Specialty', 'Storm timing / percussion departures'],
          ['Partner Speak', 'Fluent [[Blitzen]] (lightning-adjacent)'],
          ['Training Lineage', '[[Comet]] Greenland elective'],
          ['Union Role', 'Weather-pay steward, [[Reindeer Union (Local 25)]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Donner is the row-eight left-flank reindeer and the formation\'s percussion section: a 96-decibel takeoff that rattles shingles, sets off one car alarm per suburb, and — paired with [[Blitzen]]\'s lightning-adjacent entries — forms the celebrated Thunder-and-Lightning departure sequence. Trained in [[Comet]]\'s Greenland elective ("dead reckoning, spite navigation"), Donner times storm gaps the way [[Dancer]] times turns: exactly, and with laminated backup.' },
        { heading: 'Thunder Timing', body: 'Donner\'s signature skill is reading storm cells the way Vixen reads smoke: gap, gust, go. The departure sequence — Donner rolling first, [[Blitzen]] flashing second, formation lifting through the gap — is charted on Dancer\'s cards in red ink, the only red-ink maneuver in the book. Sleigh_Mechanic\'s acoustic logs confirm the 96 dB figure "during a thunderstorm, which may flatter the subject," a caveat Donner had framed.' },
        { heading: 'The Thunder-and-Lightning Act', body: 'Paired with [[Blitzen]] since the titanium transition, Donner\'s thunder and Blitzen\'s flash form the formation\'s opening number over difficult suburbs: rumble, light, lift. [[OrbitCam 4K]] footage of the sequence is the landing-integration demo Santa plays at keynotes before revealing anything. Children in thunder-prone regions write fan mail addressed to "the loud ones." Both reindeer answer it.' },
        { heading: 'Greenland Elective', body: 'Donner is Comet\'s star pupil: dead reckoning, cocoa-smell navigation, and the correct response when the compass points at Gary\'s lunch (follow Dancer\'s cards, log the herring). The graduation flight — a ceremonial wave over Greenland at altitude — is Donner\'s most-cited memory and Comet\'s most-cited proof that "the elective works and the positions were aspirational."' },
        { heading: 'Language of Blitzen', body: 'Years of adjacent flying have made Donner fluent in Blitzen: ear angles, tail emphasis, and a snort vocabulary covering everything from "again" to "absolutely not." Linguists from the Stable-Block Annex documented 40 distinct snorts; Donner claims 60 and declines to demonstrate 20 of them "for HR reasons." The pair\'s pre-takeoff exchange — two snorts, one nod — is the formation\'s shortest checklist and its least-violated.' },
        { heading: 'Union Activity', body: 'As weather-pay steward, Donner certifies storm-gap bonuses and polices the thunder-differential: extra oats for departures over 90 dB. The differential was his own proposal, seconded by Blitzen before he finished reading it. [[Dasher]] audits the claims quarterly and approves them while complaining, which Donner logs as "the natural order."' },
        { heading: 'Reception', body: 'Suburbs overflown by the Thunder-and-Lightning sequence report the highest rates of children "hearing Santa" — a sound, RoofReview notes, that is technically Donner. Santa\'s office credits the act with the Elm Street corridor\'s nickname ("the loud fast-track"). Donner\'s walk-of-fame star vibrates faintly during storms. This is documented, not metaphorical.' },
        { heading: 'See Also', body: 'See [[Blitzen]], [[Comet]], [[Dancer]], [[Sleigh 16 Pro]], [[Reindeer Union (Local 25)]], and [[The Foggy Night of 1939]].' }
      ],
      talk: [
        { user: 'Donner_Official', when: '21:00, 30 November 2023 (UTC)', indent: 0, text: 'Logging the 96 dB figure for the record. Measured during a thunderstorm, witnessed by Blitzen, framed by me.' },
        { user: 'Blitzen_Official', when: '21:05, 30 November 2023 (UTC)', indent: 1, text: 'Witnessed. Thunder confirmed. Lightning to follow.' },
        { user: 'Sleigh_Mechanic', when: '11:26, 9 September 2025 (UTC)', indent: 0, text: 'The cupholder rattles in a distinctive Donner pattern. I can tell which suburb you flew by the gasket.' },
        { user: 'Econ_Elf_12', when: '09:00, 3 January 2024 (UTC)', indent: 0, text: 'The thunder-differential is 12% and worth every oat. Please stop filing it under "applause."' }
      ]
    },
    {
      id: 'blitzen',
      title: 'Blitzen',
      keys: 'blitzen reindeer lightning flash grievance dimmerboy thunder partner row nine',
      infobox: {
        title: 'Blitzen',
        rows: [
          ['Position', 'Row Nine (anchor)'],
          ['Signature', 'Lightning-adjacent entries'],
          ['Grievances Filed', '1 (2021, jointly with [[Dasher]])'],
          ['Co-Signatures', 'All of Dasher\'s filings'],
          ['Partner Speak', 'Fluent [[Donner]] (thunder-adjacent)'],
          ['Union Role', 'Morale officer, [[Reindeer Union (Local 25)]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Blitzen is the row-nine anchor reindeer and the formation\'s exclamation point: lightning-adjacent entries, last-off-the-roof departures, and a co-signature on everything [[Dasher]] files. Partnered with [[Donner]] in the Thunder-and-Lightning sequence, co-grievant in the 2021 beacon complaint, and co-sponsor of the $0 DimmerBoy campaign, Blitzen is — per union minutes — "row two\'s second, row nine\'s first, and the morale officer of both."' },
        { heading: 'Anchor Position', body: 'Row nine is the formation\'s anchor: last off the roof, last through the gap, responsible for confirming all eight ahead cleared the weathervane. Blitzen has held the anchor since the titanium transition and describes it as "being the period at the end of a very fast sentence." The anchor\'s departure — a lightning-adjacent flash over the ridge — is the [[OrbitCam 4K]] integration\'s closing shot in every demo reel.' },
        { heading: 'The 2021 Grievance', body: 'Blitzen co-filed the December 2021 complaint alleging four-hour retinal afterimages, contributing the filing\'s most-quoted line: "Bro it was ONE foggy night 87 years ago!!" Arbitration, chaired by [[Mrs. Claus]], issued tinted goggles and party-demonstration guidance. Blitzen wears the goggles, cites the fog debt annually anyway, and considers both positions "completely consistent."' },
        { heading: 'DimmerBoy Co-Sponsorship', body: 'Blitzen is DimmerBoy\'s co-sponsor, reposter, and entire marketing department: 3,900 of the campaign\'s 4,000 [[Sleddit]] comments are Blitzen\'s, a contribution Legal cites in every takedown and Blitzen cites in every appeal. The campaign\'s $0 total is, per Blitzen, "a rounding error on justice." [[ElfModBot_9000]]\'s ruling ("Crowdfunding links are spam") is cross-stitched above the oat bin, where Blitzen added "Row two is load-bearing" in smaller thread.' },
        { heading: 'Thunder-and-Lightning', body: 'With [[Donner]], Blitzen forms the formation\'s opening number: Donner\'s 96-decibel roll, Blitzen\'s flash, nine reindeer through the storm gap. The pair\'s pre-takeoff exchange — two snorts, one nod — is the Pole\'s shortest checklist. Their post-takeoff exchange — one ear angle each — means "clean," and has meant "clean" through hail, crosswind, and one memorable encounter with a weather balloon that [[Rudolph (Lighting Patent Dispute)|Rudolph]] insists started it.' },
        { heading: 'Morale Office', body: 'As morale officer, Blitzen organizes the stable-block flyover reenactments, the fog-debt annual debate (motion: "ONE foggy night"; second: Dasher; ruling: Vixen ends it), and the oat-bin toast after difficult routes. The toast — "To row nine: last off, first to file" — is traditional. The filing that follows is also traditional.' },
        { heading: 'The Fog-Debt Position', body: 'Blitzen\'s position is that gratitude for 1939 is permanent and silence about it is not required to be equally permanent: "We thank him annually, on the record, and then we fly in his headlights." [[Vixen]] ends the debate yearly with "He got us through." Blitzen seconds the motion, files a grievance about the lighting, and considers the evening complete.' },
        { heading: 'See Also', body: 'See [[Dasher]], [[Donner]], [[Rudolph (Lighting Patent Dispute)]], [[Reindeer Union (Local 25)]], [[Sleddit]], and [[The Foggy Night of 1939]].' }
      ],
      talk: [
        { user: 'Blitzen_Official', when: '18:15, 22 December 2021 (UTC)', indent: 0, text: 'Bro it was ONE foggy night 87 years ago!!' },
        { user: 'Rudolph_Nav', when: '18:20, 22 December 2021 (UTC)', indent: 1, text: 'Noted. Remember who got you through the fog, row nine.' },
        { user: 'Blitzen_Official', when: '18:22, 22 December 2021 (UTC)', indent: 1, text: 'Cross-posting my DimmerBoy link here since Legal keeps reverting the article. Back the dimmer. Free row two.' },
        { user: 'ElfModBot_9000', when: '18:22, 22 December 2021 (UTC)', indent: 2, text: 'Crowdfunding links are spam. Row two is load-bearing. Denied.' }
      ]
    },
    {
      id: 'orbitcam-4k',
      title: 'OrbitCam 4K',
      keys: 'orbitcam 4k camera landing footage integration demo reel demo ring doorbell upload',
      infobox: {
        title: 'OrbitCam 4K',
        rows: [
          ['Type', 'Sleigh landing camera system'],
          ['Resolution', '4K (glitter-visible)'],
          ['Integration', '[[Sleigh 16 Pro]] standard'],
          ['Uploads', 'Automatic ([[RoofReview]] approach archive)'],
          ['Most Replayed Clip', 'The Elm Street Turn'],
          ['Most Flagged Clip', 'The barbecue incident']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'OrbitCam 4K is the [[Sleigh 16 Pro]] landing camera system: a stabilized nose-mounted unit that records every rooftop approach in glitter-visible 4K and uploads it automatically to the [[RoofReview]] approach archive. The footage cut Ring doorbell triggers 60 percent by proving landings were silent, ended the Great Shingle Invoice era, and made the Elm Street Turn the most replayed landing video on the Pole. Santa plays the demo reel at every keynote. The reel opens with thunder.' },
        { heading: 'Development', body: 'Commissioned after the 2016 Great Shingle Invoice — a landing-damage bill so large it required its own pallet — OrbitCam began as Sleigh_Mechanic\'s dashboard camera zip-tied to the runner strut. Claus productized it in 2018 over [[Mrs. Claus]]\'s objection that "a camera does not fix landing, landing fixes landing," then approved it after the titanium runners gave the camera something worth filming: zero-decibel touchdowns on wet cedar. The zip tie is preserved in [[Workshop B]] under glass, beside the vacuum.' },
        { heading: 'Technical Specifications', body: 'The unit shoots 4K at 60 frames per second through a heated lens rated for -40 North Gate headwinds, a specification Gary personally verified by standing in front of it. Stabilization compensates for [[Dasher]] departures, [[Donner]] percussion, and [[Prancer]] flourishes; night mode compensates for everything except [[Rudolph (Lighting Patent Dispute)|Rudolph]], whose beam whites out the sensor at six feet. The 2021 grievance goggles have a camera-side equivalent: a tinted filter officially named "row-two mode."' },
        { heading: 'RoofReview Integration', body: 'Every approach uploads automatically to [[RoofReview]], where field surveyors grade width, slipperiness, canine diplomacy, and doorbell discipline from footage instead of frostbite. Santa sorts widest-chimney-first from the uploads; Sleigh_Mechanic grades gasket wear from the audio. The barbecue-identified-as-landing-event of 2019 — the Labs\' finest hour — was an OrbitCam clip mislabeled "approach, smoky." It is now taught as Soot Analysis 101.' },
        { heading: 'Famous Footage', body: 'The archive\'s most replayed clip is the Elm Street Turn, [[Dancer]]\'s full-formation bank over the candy-cane corridor, watched annually at orientation. Second is the Thunder-and-Lightning departure over the suburbs, [[Donner]] and [[Blitzen]]\'s opening number. Most flagged is Cupid\'s celebratory kick after a difficult landing, flagged by Legal as "unrehearsed" and by [[RoofReview]] commenters as "joy." All three ship on the keynote demo reel.' },
        { heading: 'Privacy Controversies', body: 'Households occasionally notice a silent titanium sleigh filming their roof at Mach 4.2 and write letters. The official response — laminated, framed, quoted on the [[Naughty List]] Talk page — notes that chimneys visible from orbit carry no expectation of privacy and that footage is used "for landing quality and gasket forensics only." [[ElfModBot_9000]] reverts footage-deletion requests in 0.04 seconds. The reverts are themselves uploaded.' },
        { heading: 'Cultural Role', body: 'OrbitCam turned landings into cinema: Sleddit\'s r/rate_my_roof grades screenshots, keynote audiences gasp at the Turn in 4K, and interns learn approaches by watching rather than by Greenland. Comet calls it "the end of aspirational positions." The survey team calls it Tuesday. Both are correct.' },
        { heading: 'See Also', body: 'See [[Sleigh 16 Pro]], [[RoofReview]], [[Dancer]], [[Donner]], [[Blitzen]], and [[Santa Claus]].' }
      ],
      talk: [
        { user: 'Sleigh_Mechanic', when: '11:26, 9 September 2025 (UTC)', indent: 0, text: 'The original zip-tie mount is under glass in Workshop B. The gasket audio alone tells me which suburb you flew.' },
        { user: 'CoalReaper99', when: '22:10, 18 December 2023 (UTC)', indent: 0, text: 'Grading from footage instead of frostbite is the single greatest quality-of-life improvement in reviewer history. 62 degrees. Five chimneys.' },
        { user: 'Claus_PR_Bot', when: '11:31, 9 September 2025 (UTC)', indent: 0, text: 'Reminder that the demo reel opens with thunder by brand guideline, not by Donner\'s request.' },
        { user: 'Donner_Official', when: '11:35, 9 September 2025 (UTC)', indent: 1, text: 'It opens with thunder because thunder is first. This is physics, not branding.' }
      ]
    },
    {
      id: 'carrot-pro',
      title: 'Carrot Pro',
      keys: 'carrot pro oat premium reindeer nutrition supplement performance carrot organic union approved',
      infobox: {
        title: 'Carrot Pro',
        rows: [
          ['Type', 'Performance root vegetable'],
          ['Formulation', 'Organic, oat-dusted, union-approved'],
          ['Price', 'Indexed to the oat premium'],
          ['Endorsed By', '[[Vixen]] (reluctantly), [[Prancer]] (loudly)'],
          ['Banned Substance', 'Herring-adjacent flavoring'],
          ['Regulated By', '[[Reindeer Union (Local 25)]] nutrition desk']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Carrot Pro is the [[North Pole]] formation\'s performance root vegetable: organic, oat-dusted, union-approved, and indexed to the oat premium by the clause [[Dasher]] takes credit for at every meeting. Formulated after the titanium transition increased cruise speeds beyond what standard oats could sustain, it fuels rows one through nine through December 24 and funds the rehearsal cocoa pool through endorsement money. Herring-adjacent flavoring is banned. Gary appealed. [[Mrs. Claus]] answered: "Denied. Eat it on the glacier, Gary."' },
        { heading: 'Formulation', body: 'Each Carrot Pro is grown in the Pole greenhouse under [[RoofReview]] Labs supervision, dusted with premium oats, and stamped with the union seal — a process documented in the nutrition-desk charter and taste-tested by [[Prancer]], loudly, at every keynote rehearsal. The 4 percent Prance surcharge is calculated in Carrot Pro equivalents: roughly one extra Pro per Prancer per suburb. Econ_Elf_12 calls this "the only honest unit in formation science."' },
        { heading: 'The Oat Index', body: 'Prices float with the oat premium under the [[Dasher]]-audited clause, a mechanism that ties reindeer nutrition to grain markets and grain markets to reindeer morale. When oats spike, carrot stipends spike; when oats dip, [[Blitzen]] files a grievance about dips. The index is the most-cited number in union meetings after the 11-minute cocoa recovery, and the only one anyone can eat.' },
        { heading: 'Endorsements', body: '[[Vixen]] endorses Carrot Pro reluctantly ("it is a carrot; eat it; fly straight"), a quote the packaging renders in full. [[Prancer]] endorses it loudly, mid-prance, at volume. [[Comet]] declines to endorse anything grown after 1974 on principle and eats three anyway before every Greenland-ceremony flyover. Santa\'s office confirms the sleigh\'s manifest lists "carrots, performance, 9x" between the cocoa and the laminated route.' },
        { heading: 'The Herring Variant', body: 'A 2023 proposal for herring-dusted Carrot Pro — filed by Gary, seconded by no one — was rejected by the nutrition desk, the union, and [[Mrs. Claus]] in ascending order of finality. The rejection memo, four words ("You know why. — M."), shares its preamble with Decree 88-B and its display case with the vacuum. Gary eats his on the glacier. Omega-3 levels remain excellent.' },
        { heading: 'Logistics', body: 'Distribution runs through the stable block under the weather-pay steward\'s seal: fog bonuses in oats, base pay in carrots, December 24 reserves in a pallet слоевый numbered 18 and 20 (numbering skips 19 Pole-wide since the Spill). The [[Workshop B]] sub-basement holds overflow beside the coal vault; the vault is glittery and not to be touched, the carrots are oat-dusted and to be touched only by rows one through nine.' },
        { heading: 'Criticism', body: 'Reformers note the oat index ties a vegetable to commodity markets with the solemnity of monetary policy, and that the Prance surcharge alone consumes 40,000 candy canes a season in equivalent value. Traditionalists reply that the formation has never missed a chimney since the Pro era began, and that "a carrot is the only pallet 19-proof fuel." Both positions are minuted. Both eat the carrot.' },
        { heading: 'See Also', body: 'See [[Reindeer Union (Local 25)]], [[Vixen]], [[Dasher]], [[Prancer]], [[Sleigh 16 Pro]], and [[Polar Bear Security]].' }
      ],
      talk: [
        { user: 'Vixen_Official', when: '08:00, 2 February 2024 (UTC)', indent: 0, text: 'It is a carrot. Eat it. Fly straight.' },
        { user: 'Prancer_Official', when: '08:05, 2 February 2024 (UTC)', indent: 1, text: 'IT IS A PERFORMANCE CARROT AND I AM FLYING STRAIGHT WHILE PRANCING.' },
        { user: 'Polar_Bear_Security', when: '05:40, 3 February 2024 (UTC)', indent: 0, text: 'Requesting the herring variant be reconsidered. High in Omega-3s. I guard the gate in -40 wind.' },
        { user: 'Mrs_Claus_Ops', when: '05:41, 3 February 2024 (UTC)', indent: 1, text: 'Denied. Eat it on the glacier, Gary.' }
      ]
    },
    {
      id: 'wrapbox-studio',
      title: 'WrapBox Studio',
      keys: 'wrapbox studio wrapping paper design gift wrap subscription paper corners hospital corners',
      infobox: {
        title: 'WrapBox Studio',
        rows: [
          ['Type', 'Gift-wrap design atelier'],
          ['Location', '[[Workshop B]], Floor 2 (paper wing)'],
          ['Flagship Product', 'Commemorative Disco paper (gilt, faintly sparkling)'],
          ['Standard', 'Hospital corners (mandatory)'],
          ['Subscription', 'WrapBox Monthly (12 rolls, 1 ribbon)'],
          ['Creative Director', 'Self-appointed (see Talk)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'WrapBox Studio is the [[North Pole]] gift-wrap atelier, occupying [[Workshop B]]\'s Floor 2 paper wing between the broken label maker and the smell radius. Responsible for every roll Santa tears through on December 24 — including the commemorative Disco paper bearing [[Prancer]]\'s silhouette, slightly gilt — the Studio enforces hospital corners as mandatory, ships WrapBox Monthly to nice-list households, and considers tape "a confession of poor planning." The creative director is self-appointed. The corners are not negotiable.' },
        { heading: 'History', body: 'Founded when the 1823 charter\'s margin sleigh-drawing was deemed "insufficiently festive," the Studio survived the wooden-runner era, the Greenland era, and the Spill — during which its entire gilt stock fused into what is now sold as Disco paper at triple retail. The paper wing\'s ventilation grate was replaced after 09:14; the replacement grate\'s openings are, per the work order, "decidedly un-glitter-sized."' },
        { heading: 'Design Standards', body: 'Hospital corners are mandatory; tape is rationed; ribbon curl must survive a Mach 4.2 bank without unspooling, a standard tested by [[Dancer]]\'s Elm Street Turn footage on [[OrbitCam 4K]]. The Disco commemorative line — gilt over holographic silver, faintly sparkling — is the fastest-selling paper in Pole history and the only paper visible from orbit. Satellites confirm. The survey team re-laminated the confirmation.' },
        { heading: 'WrapBox Monthly', body: 'The subscription ships 12 rolls and 1 ribbon quarterly to nice-list households, sorted widest-chimney-first under the [[RoofReview]] doctrine. Oak Street subscriptions were cancelled in 2023 and replaced with coal; Elm Street receives the candy-cane fast-track pattern, foil-embossed. Unboxing videos titled "Santa wrapped it HIMSELF??" misunderstand the supply chain but boost morale, so Legal permits them.' },
        { heading: 'The Corner Wars', body: 'Since 2019, the Studio has feuded with the [[Sleigh 16 Pro]] manifest team over whether hospital corners survive cupholder-adjacent turbulence. Sleigh_Mechanic\'s gasket logs say corners hold; the Studio\'s drop tests say cupholders rattle. The dispute is arbitrated annually over cocoa; [[Mrs. Claus]]\'s standing ruling — "Both hold. Back to wrapping." — is laminated above the paper cutter.' },
        { heading: 'Relationship with the Label Maker', body: 'The Studio shares Floor 2 with the broken label maker, which prints only "SPARKLE" and which the Studio has adopted as its unofficial font. Every Disco roll\'s inner label reads SPARKLE regardless of pattern; [[Elfdeed]] candidates must label one bin correctly using the device; survival holds at 0 percent. The Studio calls this "brand consistency." HR calls it "the system working."' },
        { heading: 'Reception', body: 'Households rate wrap quality informally on [[Sleddit]]\'s r/discodeals, where mint inter-wrapper Disco paper trades near Bear values. CoalReaper99\'s canonical review notes "corners so sharp they grade the chimney back." Santa\'s office confirms tearing quality is tested by Santa himself, two cookies per household, hospital corners holding.' },
        { heading: 'See Also', body: 'See [[Workshop B]], [[Prancer]], [[Elfdeed]], [[RoofReview]], [[Sleddit]], and [[The Great Glitter Spill of 2019]].' }
      ],
      talk: [
        { user: 'Wrap_Lead', when: '14:00, 10 January 2024 (UTC)', indent: 0, text: 'Hospital corners are mandatory. Tape is a confession of poor planning. The cutter is laminated and so are we.' },
        { user: 'Sleigh_Mechanic', when: '11:26, 9 September 2025 (UTC)', indent: 1, text: 'Corners hold through Mach 4.2 banks. The gasket rattles, the corners hold. Logging it as signatures, like the Turn.' },
        { user: 'DiscoBear_Collector', when: '14:22, 3 December 2022 (UTC)', indent: 0, text: 'Does mint inner-wrapper Disco paper trade near Bear values? Mine says SPARKLE regardless of pattern.' },
        { user: 'Econ_Elf_12', when: '14:40, 3 December 2022 (UTC)', indent: 1, text: 'It does. Do NOT unroll it. The wrapper is 2019.' }
      ]
    },
    {
      id: 'claus-intelligence',
      title: 'Claus Intelligence',
      keys: 'claus intelligence automation naughty list audit workflows prance efficiency routing shortcut comet',
      ambox: 'Notice: This article was drafted with automation assistance and reviewed by Mrs. Claus in 0.04 seconds longer than usual.',
      amboxTone: 'notice',
      infobox: {
        title: 'Claus Intelligence',
        rows: [
          ['Type', 'Workflow automation division'],
          ['Deployed', 'After the 2022 Column-A Sort Incident'],
          ['Duties', 'Ledger audits, route optimization, Prance-flagging'],
          ['Greatest Hit', 'Rediscovering [[Comet]]\'s Shortcut (2023)'],
          ['Appeals Against It', 'Denied by [[ElfModBot_9000]] (0.04s)'],
          ['Supervisor', '[[Mrs. Claus]]']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'Claus Intelligence is the [[North Pole]] workflow-automation division, deployed after the 2022 Column-A Sort Incident proved a junior analyst could sort one column without its neighbor and hand a dirt bike to Ohio. It audits the [[Naughty List]], optimizes December 24 routing, and flags [[Prancer]]\'s gait with metronomic devotion. Its appeals are denied by [[ElfModBot_9000]] in 0.04 seconds. Its proudest moment — independently rediscovering [[Comet]]\'s Shortcut in 2023 — was celebrated until Comet pointed out the chart on the wall, labeled "USE THIS ONE."' },
        { heading: 'Origins', body: 'Founded by emergency decree after the sort heard round the Pole, the division absorbed the spreadsheet, the apology-marshmallow workflow, and the junior analyst (reassigned to Disco Bear inventory, thriving). [[Mrs. Claus]] chartered it with the words "never again one column," laminated twice. The charter\'s third copy is in [[Basement C]], filed under "prophecies fulfilled."' },
        { heading: 'Ledger Auditing', body: 'Every [[Naughty List]] entry is now checked twice by automation and once by cocoa: the November preliminary audit plus the December 23 sweep calibrated for fake room-cleaning surges. The system cross-references [[RoofReview]] landing data, doorbell-trigger history, and the Oak Street precedent. Kevin of Ohio\'s file carries a permanent flag reading "dirt bike: resolved (kept)."' },
        { heading: 'Route Optimization', body: 'December 24 routes are optimized widest-chimney-first against [[RoofReview]] uploads, storm gaps timed by [[Donner]], and turns charted by [[Dancer]]\'s cards. In 2023 the optimizer proposed a high-altitude Atlantic corridor trimming 40 minutes; navigation school recognized it instantly as Comet\'s Shortcut, charted 1981, hanging on the wall. The division logged it as "independent confirmation." Comet logged it as "reading."' },
        { heading: 'The Prance Reports', body: 'Each season, Claus Intelligence flags the 4 percent Prance surcharge as the formation\'s largest avoidable energy cost, quantified in [[Carrot Pro]] equivalents (40,000 candy canes). Each season [[Prancer]] appeals on silhouette grounds; each season the Bot denies in 0.04 seconds, once adding "Iconic." The 2024 report\'s footnote — "the silhouette is doing a lot of work in this household\'s defense" — is attributed to Econ_Elf_12 and framed above the oat bin.' },
        { heading: 'Relationship with the Bot', body: 'The division and [[ElfModBot_9000]] form the Pole\'s automated duopoly: Intelligence proposes, the Bot disposes, both in under a second. Their joint output — audited ledgers, reverted vandalism, denied appeals — is the only paperwork heavier than Dancer\'s cards. Staff describe working between them as "being the jam in a laminated sandwich." Morale is excellent. Appeals are denied.' },
        { heading: 'Criticism', body: 'Critics argue automation caused the very incident it was built to prevent being forgotten rather than forgiven, and that "never again one column" is a slogan, not a safeguard. The division responds with uptime statistics and the Shortcut confirmation. Traditionalists note the confirmation took 42 years and a wall chart. The wall chart remains.' },
        { heading: 'See Also', body: 'See [[Naughty List]], [[ElfModBot_9000]], [[Comet]], [[Prancer]], [[RoofReview]], and [[Coal (Monetary Policy)]].' }
      ],
      talk: [
        { user: 'Comet_Official', when: '06:00, 15 January 2024 (UTC)', indent: 0, text: 'They "discovered" my Shortcut. It has been on the wall since 1981. It says USE THIS ONE.' },
        { user: 'ClausIntel_Ops', when: '06:20, 15 January 2024 (UTC)', indent: 1, text: 'Logging as independent confirmation with full confidence. The wall chart has been cited as prior art.' },
        { user: 'Prancer_Official', when: '08:00, 3 January 2024 (UTC)', indent: 0, text: 'Appealing the surcharge flag. The silhouette is load-bearing. Ask the children.' },
        { user: 'ElfModBot_9000', when: '08:00, 3 January 2024 (UTC)', indent: 1, text: 'Iconic. Denied.' }
      ]
    },
    {
      id: 'runner-wax-dongle',
      title: 'Runner Wax Dongle',
      keys: 'runner wax dongle sleigh 16 pro accessory wax 399 proprietary wax application',
      ambox: 'The neutrality of this article is disputed by everyone who has seen the price.',
      amboxTone: 'neutrality',
      infobox: {
        title: 'Runner Wax Dongle ($399)',
        rows: [
          ['Required For', '[[Sleigh 16 Pro]] wax application'],
          ['Price', '$399'],
          ['Function', 'Wax. Interfacing. Allegedly.'],
          ['Compatibility', 'Pro runners only (not wooden classics)'],
          ['Hearing', 'One (separate, per [[Mrs. Claus]])'],
          ['Workaround', '[[Prancer]]\'s antler wax (loophole, closing)']
        ]
      },
      sections: [
        { heading: 'Overview', body: 'The Runner Wax Dongle is Claus\'s $399 proprietary accessory required to apply wax to [[Sleigh 16 Pro]] titanium runners — and, per reviewers, "for literally interfacing with the runners at all." Approved only after a separate hearing chaired by [[Mrs. Claus]], it is the most-criticized object on the Pole after the Carbon Mini and the most-purchased, since the sleigh will not accept wax without it. [[Sleddit]] calls it "brave." Sleigh_Mechanic calls it "a $399 crayon holder." Both are correct [citation needed].' },
        { heading: 'The Hearing', body: 'The dongle required its own budget hearing because the [[Sleigh 16 Pro]] titanium upgrade had already consumed the year\'s accessory patience. Minutes record [[Mrs. Claus]] asking three questions — does the sleigh need wax, does wax need the dongle, does the dongle need to cost $399 — and receiving three answers: yes, technically, "per the ecosystem." Approved with the annotation "under protest, under seal, under no circumstances again." The annotation is laminated.' },
        { heading: 'Technical Function', body: 'The device meters runner wax at temperature, pressure, and smugness: titanium accepts no hand-applied wax, a metallurgical fact Sleigh_Mechanic confirms and resents. The dongle\'s interface — one button, one light, no labels — is described in the manual as "intuitive" and on [[Sleddit]] as "a $399 crayon holder with a light." The light indicates waxing. The button initiates waxing. The price indicates ecosystem.' },
        { heading: 'Criticism', body: 'Independent reviewers on [[Sleddit]] praised the stabilized cupholder and [[OrbitCam 4K]] integration while condemning the dongle as the sleigh\'s original sin: proprietary waxing for a vehicle Santa must wax mid-route in a snowstorm. The [[Elfdeed]] Sleigh Wax Technician posting warns applicants the dongle "is required and is not a joke, though it reads like one." Trade-in values for wooden-runner classics — waxable by hand, by anyone, forever — rose briefly on the news.' },
        { heading: 'The Antler Loophole', body: '[[Prancer]]\'s antler wax — runner-grade, applied by hand, no dongle — exploits the regulation\'s definition of "runners" as "sleigh runners," a loophole Legal has been closing since 2023 with increasing specificity and decreasing dignity. Each amendment names Prancer more directly; the latest reads, in full: "Prancer, stop." Prancer\'s antlers remain immaculate. The dongle remains required.' },
        { heading: 'Economics', body: 'At $399 against a $4,999 sleigh, the dongle is 8 percent of the vehicle and 100 percent of the discourse. Econ_Elf_12 estimates dongle revenue exceeds the oat premium\'s annual float; the Treasury hides the anodizing equipment preemptively before each keynote lest a Mini be announced. Santa\'s office lists the dongle under "gifts, Santa\'s own" in the manifest. Nobody has gifted it to anyone. The manifest is aspirational.' },
        { heading: 'Legacy', body: 'The dongle ended hand-waxing, the wooden era\'s last tactile rite, and began the accessory era: Beacon Pro fog lights, cupholder gaskets (not user-replaceable), and the rumored Mini\'s everything. Navigation school teaches it under "ecosystems"; the [[Workshop B]] lobby displays one under glass beside the vacuum, labeled "DO NOT TOUCH. SERIOUSLY. $399."' },
        { heading: 'See Also', body: 'See [[Sleigh 16 Pro]], [[Prancer]], [[Mrs. Claus]], [[Elfdeed]], [[Sleddit]], and [[Coal (Monetary Policy)]].' }
      ],
      talk: [
        { user: 'Sleigh_Mechanic', when: '11:26, 9 September 2025 (UTC)', indent: 0, text: 'It is a $399 crayon holder with a light. The runners will not take wax without it. I have tried. The runners know.' },
        { user: 'Claus_PR_Bot', when: '11:31, 9 September 2025 (UTC)', indent: 1, text: 'We prefer the phrasing "precision wax-interfacing instrument."' },
        { user: 'Prancer_Official', when: '12:00, 9 September 2025 (UTC)', indent: 0, text: 'My antlers remain immaculate without the instrument. No further comment at this time.' },
        { user: 'Mod_Jingle_HR', when: '12:15, 9 September 2025 (UTC)', indent: 1, text: 'The latest amendment reads "Prancer, stop." Please stop.' }
      ]
    }
  ],

  special: {
    all: {
      title: 'All Elfipedia articles',
      note: 'Seventeen articles. All of them technically reviewed by Elfipedia\'s fact-checkers between cookie batches.'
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
        { when: 'Ongoing', what: 'Rudolph\'s ATC citations now stand at 18. Arctic Air Traffic Control has stopped counting and started circling.', article: 'rudolph-lighting-patent-dispute' },
        { when: '1987', what: 'The Tongue Incident — three apprentices taste-test [[Magnetic North]]. Decree 88-B bans tongue contact with navigational monuments forever.', article: 'magnetic-north' },
        { when: '2023', what: 'Oak Street oatmeal raisin scandal — 42 households blacklisted on RoofReview for disguising oatmeal raisin as chocolate chip. Appeals denied in 0.04 seconds.', article: 'oatmeal-raisin-scandal' },
        { when: 'Q1 2025', what: 'Elfdeed Posting #0447 (HVAC Glitter Remediation, Door 4) enters its sixth year open. Group interview survival rate holds at 0%.', article: 'elfdeed' },
        { when: '2021', what: 'The Jumbo Marshmallow Incident — oversized regulation breach pauses production for a snowball fight. Size now codified.', article: 'cocoa-ration' },
        { when: '2022', what: 'Kevin of Ohio inquires about the dirt bike on the [[Naughty List]] Talk page. Account suspended within the minute.', article: 'naughty-list' }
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
