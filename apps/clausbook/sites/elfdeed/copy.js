/*
 * Elfdeed copy (drop-in replacement for apps/job-board/copy.js on branch app/job-board).
 * Classic script: sets one global, JOB_BOARD_COPY.
 */
window.JOB_BOARD_COPY = {
  brand: 'Elfdeed',
  windowTitle: 'Elfdeed',

  /* Top bar: every item is live */
  topSearch: 'Search jobs, elves, or posts',
  nav: [
    { id: 'home', label: 'Home', icon: 'home', active: true },
    { id: 'jobs', label: 'Jobs', icon: 'case' },
    { id: 'messaging', label: 'Messaging', icon: 'chat' }
  ],
  me: 'Me',
  business: 'For Santa',
  premium: 'Try Elfdeed Premium (Free Cocoa)',
  meMenu: {
    view: 'View Profile',
    sections: [
      { title: 'Account', items: ['Settings & Chimney Privacy', 'Elf Help Center', 'Language (North Pole)'] },
      { title: 'Manage', items: ['Posts & Glitter Activity', 'Job Posting Account'] }
    ],
    signOut: 'Sign Out (Requires Santa Approval)'
  },

  /* Search band */
  what: 'What',
  whatPlaceholder: 'Job title, keywords, or department',
  wherePlaceholder: 'North Pole, Workshop B, or "rooftop"',
  searchButton: 'Find jobs',
  chips: [
    { key: 'pay', label: 'Pay', options: ['$40,000+', '$55,000+', '$70,000+', '$85,000+'] },
    { key: 'easy', label: 'Easy Apply', toggle: true },
    { key: 'type', label: 'Job type', options: ['Full-time', 'Part-time', 'Contract', 'Seasonal'] },
    { key: 'level', label: 'Experience level', options: ['Entry level', 'Mid level', 'Senior Elf'] },
    { key: 'encouraged', label: 'Encouraged to apply', options: ['No chimney record', 'Brings own mittens'] },
    { key: 'date', label: 'Date posted', options: ['Last 24 hours', 'Last 3 days', 'Last 7 days', 'Last 14 days'] }
  ],

  /* Results list */
  listHeading: 'North Pole jobs',
  sortBy: 'Sort by:',
  sortRelevance: 'relevance',
  sortDate: 'date',
  easyBadge: 'Easy Apply',
  newBadge: 'New',
  appliedBadge: 'Applied',
  urgent: 'Urgently hiring',
  saveLabel: 'Save job',
  hideLabel: 'Not interested',
  hidden: 'Job hidden. We will stop showing you this chimney.',
  undo: 'Undo',
  noResults: 'No jobs matched "{q}" at the North Pole.',
  noResultsHint: 'Try searching "glitter", "reindeer", "cookie", or clearing a filter.',
  pageOf: 'Page {n} of jobs',

  /* Detail pane */
  apply: 'Apply now',
  applied: 'Applied',
  share: 'Share',
  reviews: '{n} reviews',
  jobDetails: 'Job details',
  jobDetailsNote: 'Here is how the role aligns with your Workshop ID and December stamina.',
  pay: 'Pay',
  jobType: 'Job type',
  shift: 'Shift & schedule',
  location: 'Location',
  benefits: 'Benefits',
  benefitsNote: 'Pulled from the official North Pole Elf Handbook',
  fullDescription: 'Full job description',
  hiringTeam: 'Meet the hiring team',
  message: 'Message',
  connect: 'Connect',
  people: 'Elves you may know here',
  aboutCompany: 'About the department',
  follow: 'Follow',
  followers: '{n} followers',
  report: 'Report this listing to Mrs. Claus',
  pending: 'Pending',
  following: 'Following',

  /* Toasts */
  savedToast: 'Job saved to your Nice List.',
  unsavedToast: 'Removed from saved jobs.',
  connectToast: 'Invitation sent. Fingers crossed.',
  followToast: 'Following department updates.',
  view: 'View',

  /* Left rail */
  profile: {
    name: 'Barnaby Jingle',
    headline: 'Senior Glitter Removal Specialist | Open to Literally Anything Else',
    place: 'North Pole, Workshop B',
    company: 'Santa Corp'
  },
  rail: [
    { key: 'all', icon: 'list', label: 'All North Pole Jobs' },
    { key: 'saved', icon: 'bookmark', label: 'Saved Jobs' },
    { key: 'applied', icon: 'edit', label: 'My Applications' }
  ],
  railCopyright: 'Elfdeed Corporation © 2026',

  /* LinkedIn-style Home Feed */
  feed: {
    placeholder: 'Share a workshop update, humblebrag, or mild December complaint...',
    postButton: 'Post',
    like: 'Agree?',
    liked: 'Agreed',
    comment: 'Comment',
    commentPlaceholder: 'Add a comment...',
    commentSend: 'Reply',
    posts: [
      {
        id: 'p1', author: 'Santa Claus', headline: 'Founder & CEO, Santa Corp | Scaling Joy Globally | 1,700+ Consecutive Q4 Beats', when: '2h', likes: 14209,
        body: 'Someone asked me how we deliver 2 billion packages in one night without burning out.\n\nSimple. We do not have "work-life balance." We have work-life jingle.\n\nI wake up at 4:00 AM every day, eat 6 raw candy canes, and cold-call chimneys. Most elves are not ready for this conversation. Agree?',
        comments: [
          { author: 'Donner', headline: 'VP of Left Turns', text: 'Louder for the reindeer in the back.' },
          { author: 'Barnaby Jingle', headline: 'Senior Glitter Removal Specialist', text: 'Boss, the breakroom coffee machine is still frozen solid.' }
        ]
      },
      {
        id: 'p2', author: 'Barnaby Jingle', headline: 'Senior Glitter Removal Specialist | Open to Literally Anything Else', when: '4h', likes: 842,
        body: 'Day 47 of finding silver glitter in my lunchbox.\n\nI do not even work in the glitter department anymore. I moved to Building B in October. Honestly at this point I am 14% sparkle and I have made peace with it. #WorkshopLife #OpenToWork',
        comments: [
          { author: 'Mrs. Claus', headline: 'VP of Culinary Operations & HR', text: 'Have you tried our complimentary lint roller station in Hallway 2?' }
        ]
      },
      {
        id: 'p3', author: 'Jingle McSparkle', headline: 'Ex-Workshop | 10x Gift Wrapper | Building in Stealth', when: '6h', likes: 3104,
        body: 'I am humbled, honored, and deeply blessed to announce that after 140 winters in Ribbon Operations, I am taking my talents to Mrs. Claus Ventures as Chief Marshmallow Evangelist.\n\nI did not get here by cutting corners. I got here by folding them at a crisp 45-degree angle. Drop a "congrats" below so the algorithm boosts my ego.',
        comments: [
          { author: 'Bowsley Crisp', headline: 'Floor Coordinator', text: 'Congrats! Please stop taking the good scissors when you leave.' }
        ]
      },
      {
        id: 'p4', author: 'Kevin Hoof', headline: 'Backup Sleigh Puller | Reserve Bench (Stall 10)', when: '8h', likes: 1920,
        body: 'Another December, another warm email from Flight Ops saying "we will definitely call you if Blitzen pulls a hamstring."\n\nSitting in Stall 10 eating lukewarm hay, watching the starting nine do press interviews, and refreshing my inbox. Stay humble, I guess.',
        comments: [
          { author: 'Rudolph', headline: 'Principal Illumination Engineer', text: 'Keep grinding bro! Your time is coming! (sent from my heated private paddock)' }
        ]
      },
      {
        id: 'p5', author: 'Frosty the Snowman', headline: 'Fractional CFO | Seasonal Thought Leader', when: '1d', likes: 5612,
        body: 'Yesterday I melted in a client meeting.\n\nDid I panic? No. I pivoted to a liquid asset strategy.\n\nStop fearing Q2 climate shifts. Start monetizing puddles. #GrowthMindset #WinterLeadership',
        comments: []
      },
      {
        id: 'p6', author: 'Tinsel McBang', headline: 'Staff QA Engineer, Loud Gifts Division', when: '1d', likes: 2411,
        body: 'Just quality-tested 600 plastic drum sets in a row.\n\nMy ears are gently ringing in C-sharp. If a toddler opens a drum set at 6:14 AM on Christmas morning, just know I suffered first so their parents would not suffer alone.',
        comments: []
      },
      {
        id: 'p7', author: 'Rudolph', headline: 'Principal Illumination Engineer | Keynote Speaker', when: '2d', likes: 9830,
        body: 'They laughed at my nose. They would not let me join their reindeer games.\n\nThree foggy winters later, they needed me to rescue their entire Q4 supply chain.\n\nMoral of the story: never dim your personal brand just because legacy management does not understand disruption.',
        comments: [
          { author: 'Dasher', headline: 'Lead Antler Velocity', text: 'Bro that was 80 years ago, we literally apologized in 1947.' }
        ]
      },
      {
        id: 'p8', author: 'Jack Frost', headline: 'Head of Cold Outreach', when: '2d', likes: 412,
        body: 'Just got rejected by 47 living room windows in a row.\n\nLove that for me. Every "closed blind" is just a "not yet." Stay frosty, kings. #ColdCalls #Hustle',
        comments: []
      },
      {
        id: 'p9', author: 'Pippin Twinkle', headline: 'Director of Tangled Assets (Workshop Basement B2)', when: '3d', likes: 1588,
        body: 'Small update for everyone asking about the fairy lights:\n\nWe pulled the storage bin out on Tuesday. It is now one solid glowing orb with its own gravitational field. Three interns looked at it, nodded politely, and immediately updated their Elfdeed profiles to "Open to Easter."\n\nAnyway, we are urgently hiring. Free cocoa.',
        comments: []
      },
      {
        id: 'p10', author: 'The Grinch', headline: 'Chief Disruption Officer | Formerly Mount Crumpit', when: '4d', likes: 6205,
        body: 'Thrilled to share that I have stepped down from ruining Christmas to enter management consulting.\n\nExcited to help enterprise teams streamline Q1 synergy and reduce holiday overhead by 30%. My heart grew three sizes, and so did my hourly rate.',
        comments: []
      }
    ]
  },

  /* Easy apply modal */
  modal: {
    title: 'Apply to {company}',
    steps: ['Contact info', 'Resume', 'Screening questions'],
    contact: 'Contact info',
    email: 'Email address',
    emailValue: 'barnaby.jingle@northpole.org',
    phoneCountry: 'Country code',
    phoneCountryValue: 'North Pole (+0)',
    phone: 'Mobile phone number',
    required: '* Indicates required',
    resume: 'Resume',
    resumeNote: 'Be sure to include an updated resume (glitter-free PDF preferred).',
    resumeFile: 'Barnaby_Elf_Resume_FINAL_v4_2026.pdf',
    resumeMeta: 'Uploaded 2 days ago',
    upload: 'Upload resume',
    questions: 'Additional questions',
    questionText: 'Are you legally permitted to descend an uninspected brick chimney at 2:00 AM?',
    yes: 'Yes',
    no: 'No',
    years: 'How many winters of experience do you have pretending fruitcake is a good gift?',
    review: 'Review your application. Once submitted, your pointy shoes will be embroidered immediately.',
    follow: 'Follow {company} to stay up to date with mandatory December cheer.',
    next: 'Next',
    back: 'Back',
    reviewBtn: 'Review',
    submit: 'Submit application',
    sentTitle: 'Application sent',
    sentBody: 'Your application was sent to {company}. Expect a response sometime between now and next December.',
    done: 'Done',
    discardTitle: 'Discard application?',
    discardBody: 'Your progress will not be saved, and you will stay in Glitter Removal forever.',
    discard: 'Discard',
    keep: 'Keep editing'
  },

  /* Messaging dock */
  messaging: 'Messaging',
  searchMessages: 'Search messages',
  conversations: [
    { name: 'Santa Claus', line: 'Quick sync? Need you to circle back on the 400M Lego sets before Friday.', when: 'Dec 4', reply: 'Love the hustle. Adding a 6:00 AM standup to your calendar right now.' },
    { name: 'Rudolph', line: 'Hey, do you have a USB-C cable for my nose? Leaving for Tokyo in 20.', when: 'Dec 2', reply: 'Lifesaver. I owe you two cinnamon apples.' },
    { name: 'Kevin (Stall 10)', line: 'Still on the reserve bench. Eating lukewarm hay. Hope you are well.', when: 'Nov 29', reply: 'Thanks for replying. Literally nobody else checks Stall 10.' },
    { name: 'Mrs. Claus (HR)', line: 'Gentle reminder: the peppermint bark in Breakroom B is for morale, not currency.', when: 'Nov 27', reply: 'Noted in your Workshop file. Have a warm cocoa on me.' },
    { name: 'Jack Frost', line: 'Love your profile! Quick 15-min chat about an exciting Cold Outreach role?', when: 'Nov 21', reply: 'Awesome, sending a frosty calendar invite for 4:30 AM.' }
  ],

  /* Fallback description */
  description: {
    intro: 'We are a fast-paced, mission-driven North Pole team scaling holiday joy across 39 time zones on a single hard deadline. We move fast, break ornaments, and treat every December like a Series A crunch.',
    sections: [
      { title: 'What you will do:', items: [
        'Collaborate cross-functionally with Toy Assembly, Reindeer Operations, and Chimney Logistics.',
        'Maintain upbeat holiday synergy during mandatory 6:00 AM carol standups.',
        'Escalate critical snowstorms, missing mittens, and tangled ribbon incidents promptly.',
        'Deliver measurable cheer with zero tolerance for waking the family dog.'
      ] },
      { title: 'What we are looking for:', items: [
        'Demonstrated grace under extreme December pressure and sub-zero wind chill.',
        'Strong communication skills, especially when negotiating with tired reindeer.',
        'Ability to lift 40 lbs of assorted plastic action figures without sighing loudly.'
      ] },
      { title: 'Perks & benefits:', items: [
        'Unlimited hot cocoa (peppermint marshmallows unlocked on Fridays).',
        'Full dental coverage (strongly recommended given the candy cane quota).'
      ] }
    ],
    outro: 'Santa Corp is an equal-opportunity workshop. Pointy shoes provided on day one.'
  },
  aboutText: 'Operating continuously from the North Pole for over 1,700 winters, our division combines old-world craftsmanship with aggressive Q4 logistics. Zero missed Christmases and counting.',

  /* 12 Indeed-style job listings */
  jobs: [
    {
      id: 'j1', title: 'Fairy Light Untangler (Temporary / Possibly Forever)', company: 'Workshop Basement LLC',
      location: 'North Pole, B2', zip: '00001', salary: '$22 - $28 an hour', type: 'Full-time', rating: 3.4, reviews: 212, easy: true, isNew: true, urgent: true,
      tags: ['Full-time', '40 hrs/week', 'Unlimited Cocoa', 'No Sunlight', '401(k)'],
      benefits: ['401(k)', 'Unlimited Hot Cocoa', 'Ergonomic Stool', 'Dental', 'Free Band-Aids'],
      facets: { pay: 45000, type: 'Full-time', level: 'Entry level', encouraged: 'Brings own mittens', days: 0 },
      hiring: { name: 'Pippin Twinkle', title: 'Director of Tangled Assets' }, followers: '1,284',
      description: {
        intro: 'We pulled the holiday light bin out of Basement B2 last Tuesday. It is no longer strands of lights-it is one solid, glowing sphere. The previous three interns quietly transferred to the Easter Bunny’s team.',
        sections: [
          { title: 'Responsibilities:', items: [
            'Stare calmly into a 600-foot knot of warm-white LEDs until a loose end reveals itself.',
            'Identify the one single dead bulb taking down an entire 40-foot strand.',
            'Resist the urge to simply buy new lights (Finance already said no).'
          ] },
          { title: 'Qualifications:', items: [
            'Patience bordering on spiritual enlightenment.',
            'Tiny, dexterous fingers and zero history of throwing tangled cords across the room.'
          ] }
        ],
        outro: 'Honestly, if you finish even half the bin before December 24, we will name a cocoa mug after you.'
      }
    },
    {
      id: 'j2', title: 'Naughty/Nice Appeals Auditor', company: 'Global Ethics Board',
      location: 'Remote', zip: '', salary: '$85,000 - $110,000 a year', type: 'Full-time', rating: 4.4, reviews: 87, easy: true, isNew: true, urgent: true,
      tags: ['Full-time', 'Remote', 'High-Stakes', '401(k)'],
      benefits: ['Remote Work', '401(k) Match', 'Dental & Vision', 'Paid Dec 26 Recovery Day'],
      facets: { pay: 85000, type: 'Full-time', level: 'Senior Elf', encouraged: 'No chimney record', days: 1 },
      hiring: { name: 'Eleanor Holly', title: 'VP of Moral Compliance' }, followers: '52,910',
      description: {
        intro: 'Every December, millions of children submit urgent appeals claiming "my brother started it" or "the dog knocked over the vase." We need a sharp, fair-minded auditor to review the evidence.',
        sections: [
          { title: 'What you will do:', items: [
            'Review 4K Claus TV clips and handwritten apology letters written in shaky crayon.',
            'Determine whether sharing one French fry offsets three weeks of not putting away laundry.',
            'Approve Second-Chance Nice List upgrades with speed and warmth.'
          ] },
          { title: 'Requirements:', items: [
            '3+ winters in sibling dispute mediation or family court.',
            'Ability to stay objective even when the kid draws a really cute picture of Santa.'
          ] }
        ],
        outro: 'We lean Nice whenever possible, unless they hid broccoli inside a couch cushion.'
      }
    },
    {
      id: 'j3', title: 'Toy Drum Quality Assurance Tester', company: 'Loud Gifts Division',
      location: 'Workshop Floor 3', zip: '00003', salary: '$58,000 - $72,000 a year', type: 'Full-time', rating: 3.7, reviews: 1048, easy: true, isNew: false,
      tags: ['Full-time', 'Earplugs Provided', '401(k)', 'Quiet Room Access'],
      benefits: ['Industrial Earplugs', 'Soundproof Nap Pod', '401(k)', 'Hearing Coverage'],
      facets: { pay: 58000, type: 'Full-time', level: 'Mid level', encouraged: 'Brings own mittens', days: 3 },
      hiring: { name: 'Tinsel McBang', title: 'Staff QA Lead' }, followers: '8,431',
      description: {
        intro: 'Parents dread them. Toddlers love them. Someone has to hit 600 plastic drum sets in a row to make sure they survive until at least December 26.',
        sections: [
          { title: 'Day-to-day:', items: [
            'Test plastic drums, toy trumpets, and battery-powered fire trucks at maximum volume.',
            'Verify that the "off" switch is adequately hidden from exhausted parents.',
            'Log structural failures while your ears gently ring in C-sharp.'
          ] },
          { title: 'Requirements:', items: [
            'High tolerance for rhythmic chaos and joyful shrieking.',
            'Prior experience in percussion or living next to a middle-school band room.'
          ] }
        ],
        outro: 'Includes complimentary chamomile tea at the end of every shift.'
      }
    },
    {
      id: 'j4', title: 'Backup Reindeer - Reserve Bench (Stall 10)', company: 'Sleigh Flight Operations',
      location: 'North Pole Stables', zip: '00002', salary: '$26 - $31 an hour', type: 'Contract', rating: 3.5, reviews: 418, easy: true, isNew: false,
      tags: ['Contract', 'Lukewarm Hay', 'On-Call', 'Carrot Pro Stipend'],
      benefits: ['Heated Stall', 'Carrot Pro Stipend', 'Antler Polishing'],
      facets: { pay: 54000, type: 'Contract', level: 'Entry level', encouraged: 'Brings own mittens', days: 5 },
      hiring: { name: 'Kevin Hoof', title: 'Reserve Bench Coordinator' }, followers: '2,145',
      description: {
        intro: 'Be ready to step into the starting nine at a moment’s notice-just in case Blitzen pulls a hamstring or Comet gets distracted by a particularly shiny roof.',
        sections: [
          { title: 'What you will actually do:', items: [
            'Sit in Stall 10 eating lukewarm hay and refreshing Elfdeed while watching the main squad do interviews.',
            'Run two laps around the paddock whenever Santa walks by so you look game-ready.',
            'Maintain an upbeat attitude during the annual "maybe next year, buddy" speech.'
          ] },
          { title: 'Requirements:', items: [
            'Valid supersonic antler endorsement (or strong enthusiasm).',
            'Zero jealousy toward Rudolph’s brand deals.'
          ] }
        ],
        outro: 'Honestly a pretty chill gig if you enjoy podcasts and quiet winters.'
      }
    },
    {
      id: 'j5', title: 'Lead Chimney Clearance Specialist', company: 'Santa Logistics, Inc',
      location: 'Rooftop, Global', zip: '00000', salary: '$72,000 - $88,000 a year', type: 'Full-time', rating: 4.1, reviews: 356, easy: true, isNew: false,
      tags: ['Full-time', 'Night Shift', 'Soot Bonus', '401(k)'],
      benefits: ['Dry Cleaning Stipend', '401(k)', 'Hazard Pay (Dogs)', 'Zero-Scuff Boots'],
      facets: { pay: 70000, type: 'Full-time', level: 'Mid level', encouraged: 'No chimney record', days: 2 },
      hiring: { name: 'Kris Kringle', title: 'Chief Delivery Officer' }, followers: '104,532',
      description: {
        intro: 'Pre-inspect tight brick flues, modern apartments with zero fireplaces, and suspiciously warm embers ahead of the December 24 global drop.',
        sections: [
          { title: 'Responsibilities:', items: [
            'Fit smoothly through 14-inch flues without knocking over a single mantelpiece photo.',
            'Deploy emergency magic-key protocols for buildings built after 1998.',
            'Bribe golden retrievers silently using approved bacon-scented biscuits.'
          ] }
        ],
        outro: 'Must be comfortable with heights, soot, and creaky hardwood floorboards.'
      }
    },
    {
      id: 'j6', title: 'Chief Cookie & Milk Inspector', company: 'Mrs. Claus Culinary Group',
      location: 'On-Site (Next to Oven)', zip: '00004', salary: '$95,000 - $125,000 a year', type: 'Full-time', rating: 4.9, reviews: 23, easy: true, isNew: true,
      tags: ['Full-time', 'Unlimited Snickerdoodles', 'Full Dental', '401(k)'],
      benefits: ['Unlimited Baked Goods', 'Premium Dental', 'Lactaid Stipend', '401(k)'],
      facets: { pay: 95000, type: 'Full-time', level: 'Senior Elf', encouraged: 'No chimney record', days: 1 },
      hiring: { name: 'Mrs. Claus', title: 'VP of Culinary Operations' }, followers: '19,066',
      description: {
        intro: 'Lead taste-testing and structural dunk-integrity audits across every cookie batch leaving the North Pole kitchen and arriving via living room plates.',
        sections: [
          { title: 'Responsibilities:', items: [
            'Distinguish homemade chocolate chip from store-bought in a single blind bite.',
            'Measure optimal milk-to-cookie soak windows down to the half-second.',
            'Politely flag raisins masquerading as chocolate chips as a Priority-1 incident.'
          ] }
        ],
        outro: 'Our highest-rated role on Elfdeed. Turnover is 0%.'
      }
    },
    {
      id: 'j7', title: 'Senior Glitter Containment Engineer', company: 'Wrapping & Ribbon Co.',
      location: 'Hybrid in North Pole', zip: '00005', salary: '$78,000 - $92,000 a year', type: 'Full-time', rating: 3.6, reviews: 159, easy: false, isNew: false,
      tags: ['Full-time', 'Hazmat Apron', '401(k)', 'Lint Rollers'],
      benefits: ['Unlimited Lint Rollers', '401(k)', 'Vision Insurance', 'Paid Laundry'],
      facets: { pay: 78000, type: 'Full-time', level: 'Senior Elf', encouraged: 'Brings own mittens', days: 4 },
      hiring: { name: 'Barnaby Jingle', title: 'Outgoing Lead (Please Replace Me)' }, followers: '7,780',
      description: {
        intro: 'Somebody dropped one open jar of holographic silver glitter in Bay 4 back in 2019. We are still finding it in the cafeteria soup. We need an engineer who can finally stop the spread.',
        sections: [
          { title: 'What you will do:', items: [
            'Design airlock protocols between Gift Wrap and the Breakroom.',
            'Audit wrapping paper for unauthorized micro-sparkle shedding.',
            'Accept gracefully that you will still sparkle faintly in July.'
          ] }
        ],
        outro: 'Please apply. Barnaby has been trying to transfer out since October.'
      }
    },
    {
      id: 'j8', title: 'Sleigh Roof-Shingle Liability Adjuster', company: 'Polar Mutual Insurance',
      location: 'Remote', zip: '', salary: '$71,500 a year', type: 'Full-time', rating: 4.2, reviews: 64, easy: false, isNew: false,
      tags: ['Full-time', 'Remote', '401(k)', 'Quiet Desk'],
      benefits: ['Remote Work', '401(k)', 'Health & Dental', 'Paid January Sabbatical'],
      facets: { pay: 70000, type: 'Full-time', level: 'Mid level', encouraged: 'No chimney record', days: 6 },
      hiring: { name: 'Gretchen Frost', title: 'Claims Partner' }, followers: '612',
      description: {
        intro: 'Nine supersonic reindeer landing on wet cedar shingles occasionally leaves a hoofprint. You handle the paperwork smoothly before homeowners wake up.',
        sections: [
          { title: 'Responsibilities:', items: [
            'Process rooftop skid-mark claims and accidentally bumped satellite dishes.',
            'Coordinate overnight shingle-patching elves with 100% discretion.',
            'Kindly remind Dasher to stop doing donuts over cul-de-sacs.'
          ] }
        ],
        outro: 'Zero travel required. Great role if you prefer spreadsheets over blizzards.'
      }
    },
    {
      id: 'j9', title: 'Chief Elf Culture & Morale Officer', company: 'Santa Corp',
      location: 'North Pole, Workshop A', zip: '00001', salary: '$67,307.04 a year', type: 'Full-time', rating: 3.9, reviews: 305, easy: true, isNew: false,
      tags: ['Full-time', 'Mandatory Singing', 'Peppermint Bark', '401(k)'],
      benefits: ['Peppermint Bark Budget', '401(k)', 'Front-Row Caroling', 'Cocoa Fountain'],
      facets: { pay: 67000, type: 'Full-time', level: 'Mid level', encouraged: 'No chimney record', days: 7 },
      hiring: { name: 'Jingle McSparkle', title: 'VP of Synergy & Cheer' }, followers: '14,200',
      description: {
        intro: 'Keep workshop spirits sky-high during peak Q4 crunch using upbeat slack channels, surprise marshmallow drops, and vague promises of a "super chill January."',
        sections: [
          { title: 'Responsibilities:', items: [
            'Lead energetic 6:00 AM standups without making eye contact with the tired elves in the back.',
            'Organize ugly sweater contests (every sweater here is already ugly, get creative).',
            'Champion our core value: "We do not have work-life balance, we have work-life jingle."'
          ] }
        ],
        outro: 'Ideal for someone who genuinely uses three exclamation marks in emails.'
      }
    },
    {
      id: 'j10', title: 'Seasonal Gift Wrapper (45-Degree Corners)', company: 'Ribbon Ops Express',
      location: 'North Pole, Floor 1', zip: '00001', salary: '$19 - $23 an hour', type: 'Seasonal', rating: 3.8, reviews: 2931, easy: true, isNew: true, urgent: true,
      tags: ['Seasonal', '30 hrs/week', 'Tape Provided', 'Fast-Paced'],
      benefits: ['Unlimited Scotch Tape', 'Warm Mittens', 'Overtime Cocoa'],
      facets: { pay: 40000, type: 'Seasonal', level: 'Entry level', encouraged: 'Brings own mittens', days: 1 },
      hiring: { name: 'Bowsley Crisp', title: 'Floor Coordinator' }, followers: '3,207',
      description: {
        intro: 'Wrap rectangular boxes at 420 bows per minute-and occasionally confront a bicycle, a basketball, or a giant stuffed giraffe with zero cardboard box.',
        sections: [
          { title: 'Responsibilities:', items: [
            'Achieve razor-sharp 45-degree folds with zero visible tape edges.',
            'Improvise dignified wrapping solutions for awkwardly shaped sports equipment.',
            'Never let the scissors stop gliding mid-cut.'
          ] }
        ],
        outro: 'Great seasonal role! Free wrapping paper scraps for personal use.'
      }
    },
    {
      id: 'j11', title: 'Cold Outreach Account Executive', company: 'Jack Frost Ventures',
      location: 'Remote (Below 32°F)', zip: '', salary: '$62,000 - $84,000 a year', type: 'Full-time', rating: 3.3, reviews: 41, easy: true, isNew: false,
      tags: ['Full-time', 'Commission', 'Remote', 'Uncapped Ice'],
      benefits: ['Uncapped Commission', 'Flexible Frost Hours', '401(k)'],
      facets: { pay: 62000, type: 'Full-time', level: 'Mid level', encouraged: 'Brings own mittens', days: 9 },
      hiring: { name: 'Jack Frost', title: 'Head of Cold Outreach' }, followers: '930',
      description: {
        intro: 'Knock on 47 living room windows a day and turn every "closed blind" into a frosty conversation. Stay frosty, kings.',
        sections: [
          { title: 'Responsibilities:', items: [
            'Generate inbound chills across suburban neighborhoods before sunrise.',
            'Maintain a positive hustle mindset even when homeowners turn up the thermostat.',
            'Post at least three inspirational frost-themed LinkedIn threads per week.'
          ] }
        ],
        outro: 'We are looking for hungry self-starters who thrive in literal cold calls.'
      }
    },
    {
      id: 'j12', title: 'Part-Time Snowball Aerodynamics Intern', company: 'North Pole R&D',
      location: 'Outdoor Test Range', zip: '00009', salary: '$32 an hour', type: 'Part-time', rating: 4.6, reviews: 98, easy: true, isNew: false,
      tags: ['Part-time', '20 hrs/week', 'Outdoor', 'Mittens Included'],
      benefits: ['Heated Mittens', 'Hot Soup Lunch', 'Sledding Privileges'],
      facets: { pay: 40000, type: 'Part-time', level: 'Entry level', encouraged: 'Brings own mittens', days: 11 },
      hiring: { name: 'Frosty Snowman', title: 'Fractional CFO & R&D Advisor' }, followers: '4,418',
      description: {
        intro: 'Test optimal powder-to-slush compaction ratios and sled downhill velocities on Hill 7. Yes, this is a real paid job.',
        sections: [
          { title: 'Responsibilities:', items: [
            'Measure snowball flight arcs in crosswinds up to 35 mph.',
            'Test prototype sleds and shout "wheee" at consistent decibels for audio calibration.',
            'Keep Frosty away from the outdoor space heaters during design reviews.'
          ] }
        ],
        outro: 'Bring waterproof boots and a strong throwing arm.'
      }
    }
  ]
};
