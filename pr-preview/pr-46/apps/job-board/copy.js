/*
 * apps/job-board/copy.js: every word on the Job Board, in one place.
 *
 * Placeholder text (lorem ipsum) until Neon's copy pass. Neon owns the name, the jokes and every string here;
 * replace values freely, nothing in app.js needs to change. Keep the shapes (arrays stay arrays, ids stay ids).
 * Numbers and money are kept realistic on purpose: the page should look exactly like the real thing.
 *
 * Classic script: sets one global, JOB_BOARD_COPY.
 */
window.JOB_BOARD_COPY = {
  brand: 'lorem',
  windowTitle: 'Lorem Ipsum',

  /* Top bar */
  topSearch: 'Lorem',
  nav: [
    { id: 'home', label: 'Lorem', icon: 'home' },
    { id: 'network', label: 'Ipsum Dolor', icon: 'people' },
    { id: 'jobs', label: 'Dolor', icon: 'case', active: true },
    { id: 'messaging', label: 'Sit Amet', icon: 'chat' },
    { id: 'notifications', label: 'Consectetur', icon: 'bell', badge: 4 }
  ],
  me: 'Me',
  business: 'Lorem Ipsum',
  premium: 'Lorem ipsum dolor sit',
  meMenu: {
    view: 'Lorem ipsum',
    sections: [
      { title: 'Lorem', items: ['Ipsum dolor', 'Sit amet consectetur', 'Adipiscing elit'] },
      { title: 'Dolor', items: ['Tempor incididunt', 'Labore et dolore'] }
    ],
    signOut: 'Lorem ipsum'
  },

  /* Search band */
  what: 'Lorem ipsum',
  whatPlaceholder: 'Lorem ipsum, dolor, sit amet',
  wherePlaceholder: 'Lorem, ipsum, dolor, or "sit"',
  searchButton: 'Lorem',
  chips: [
    { key: 'pay', label: 'Lorem', options: ['$40,000+', '$55,000+', '$70,000+', '$85,000+'] },
    { key: 'easy', label: 'Lorem ipsum', toggle: true },
    { key: 'type', label: 'Dolor sit', options: ['Lorem ipsum', 'Dolor sit', 'Amet', 'Consectetur'] },
    { key: 'level', label: 'Amet consectetur', options: ['Lorem ipsum', 'Dolor sit', 'Amet elit'] },
    { key: 'encouraged', label: 'Adipiscing elit', options: ['Sed do eiusmod', 'Tempor incididunt'] },
    { key: 'date', label: 'Sed do eiusmod', options: ['Lorem 24 ipsum', 'Lorem 3 ipsum', 'Lorem 7 ipsum', 'Lorem 14 ipsum'] }
  ],

  /* Results list */
  listHeading: 'lorem ipsum',
  sortBy: 'Sort by:',
  sortRelevance: 'relevance',
  sortDate: 'date',
  easyBadge: 'Lorem ipsum',
  newBadge: 'Lorem',
  appliedBadge: 'Lorem ipsum',
  urgent: 'Lorem ipsum dolor',
  saveLabel: 'Lorem ipsum',
  hideLabel: 'Dolor sit amet',
  hidden: 'Lorem ipsum dolor sit amet.',
  undo: 'Lorem',
  noResults: 'Lorem ipsum "{q}" dolor sit amet consectetur.',
  noResultsHint: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor.',
  pageOf: 'Lorem {n} ipsum',

  /* Detail pane */
  apply: 'Lorem ipsum dolor',
  applied: 'Lorem ipsum',
  share: 'Lorem',
  reviews: '{n} lorem',
  jobDetails: 'Lorem ipsum',
  jobDetailsNote: 'Lorem ipsum dolor sit amet consectetur adipiscing elit.',
  pay: 'Lorem',
  jobType: 'Ipsum dolor',
  shift: 'Sit amet',
  location: 'Consectetur',
  benefits: 'Adipiscing elit',
  benefitsNote: 'Lorem ipsum dolor sit amet',
  fullDescription: 'Lorem ipsum dolor sit',
  hiringTeam: 'Lorem ipsum dolor',
  message: 'Lorem',
  connect: 'Ipsum',
  people: 'Lorem ipsum dolor sit',
  aboutCompany: 'Lorem ipsum',
  follow: 'Lorem',
  followers: '{n} lorem',
  report: 'Lorem ipsum dolor',
  pending: 'Dolor',
  following: 'Lorem ipsum',

  /* Toasts */
  savedToast: 'Lorem ipsum dolor.',
  unsavedToast: 'Lorem ipsum sit amet.',
  connectToast: 'Lorem ipsum dolor sit amet.',
  followToast: 'Lorem ipsum consectetur.',
  view: 'Lorem',

  /* Left rail */
  profile: {
    name: 'Lorem Ipsum',
    headline: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit',
    place: 'Lorem Ipsum, Dolor',
    company: 'Lorem Ipsum Dolor'
  },
  rail: [
    { icon: 'list', label: 'Lorem ipsum' },
    { icon: 'bookmark', label: 'Dolor sit' },
    { icon: 'chart', label: 'Amet consectetur' },
    { icon: 'edit', label: 'Adipiscing elit' }
  ],
  railFooter: ['Lorem', 'Ipsum', 'Dolor sit', 'Amet', 'Consectetur', 'Adipiscing elit', 'Sed do', 'Eiusmod'],
  railCopyright: 'Lorem Ipsum © 2026',

  /* Easy apply modal */
  modal: {
    title: 'Lorem ipsum {company}',
    steps: ['Lorem ipsum', 'Dolor sit', 'Amet consectetur'],
    contact: 'Lorem ipsum',
    email: 'Lorem ipsum',
    emailValue: 'lorem@ipsum.dolor',
    phoneCountry: 'Lorem ipsum',
    phoneCountryValue: 'Lorem (+1)',
    phone: 'Dolor sit amet',
    required: '* Lorem ipsum dolor',
    resume: 'Lorem',
    resumeNote: 'Lorem ipsum dolor sit amet consectetur.',
    resumeFile: 'Lorem_Ipsum_2026.pdf',
    resumeMeta: 'Lorem 2 ipsum',
    upload: 'Lorem ipsum',
    questions: 'Lorem ipsum',
    questionText: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit?',
    yes: 'Lorem',
    no: 'Ipsum',
    years: 'Lorem ipsum dolor sit amet?',
    review: 'Lorem ipsum dolor sit amet consectetur adipiscing elit.',
    follow: 'Lorem ipsum {company} dolor sit amet.',
    next: 'Lorem',
    back: 'Ipsum',
    reviewBtn: 'Dolor',
    submit: 'Lorem ipsum',
    sentTitle: 'Lorem ipsum dolor',
    sentBody: 'Lorem ipsum dolor sit amet {company}, consectetur adipiscing elit.',
    done: 'Lorem',
    discardTitle: 'Lorem ipsum?',
    discardBody: 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do.',
    discard: 'Lorem',
    keep: 'Ipsum'
  },

  /* Messaging dock */
  messaging: 'Lorem',
  searchMessages: 'Lorem ipsum',
  conversations: [
    { name: 'Lorem Ipsum', line: 'Lorem ipsum dolor sit amet, consectetur adipiscing.', when: 'Dec 4' },
    { name: 'Dolor Sitamet', line: 'Sed do eiusmod tempor incididunt ut labore.', when: 'Dec 2' },
    { name: 'Amet Consectetur', line: 'Ut enim ad minim veniam, quis nostrud.', when: 'Nov 29' },
    { name: 'Adipiscing Elit', line: 'Duis aute irure dolor in reprehenderit.', when: 'Nov 27' },
    { name: 'Tempor Incididunt', line: 'Excepteur sint occaecat cupidatat non proident.', when: 'Nov 21' }
  ],

  /* Used for any job with no description of its own */
  description: {
    intro: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
    sections: [
      { title: 'Lorem ipsum:', items: [
        'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore.',
        'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.',
        'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium.',
        'Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit.'
      ] },
      { title: 'Dolor sit amet:', items: [
        'Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet.',
        'Ut enim ad minima veniam, quis nostrum exercitationem ullam corporis.',
        'Quis autem vel eum iure reprehenderit qui in ea voluptate velit esse.'
      ] },
      { title: 'Consectetur:', items: [
        'At vero eos et accusamus et iusto odio dignissimos ducimus.',
        'Nam libero tempore, cum soluta nobis est eligendi optio.'
      ] }
    ],
    outro: 'Temporibus autem quibusdam et aut officiis debitis aut rerum necessitatibus saepe eveniet ut et voluptates repudiandae sint et molestiae non recusandae.'
  },
  aboutText: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation.',

  /*
   * The jobs. facets drive the filter chips: pay (minimum salary number), type/level/encouraged (an option
   * label from chips above), days (how many days ago it was posted). tags are the grey pills on the card.
   */
  jobs: [
    { id: 'j1', title: 'Lorem Ipsum Dolor', company: 'Lorem Ipsum, Inc', location: 'Lorem, IL', zip: '62411', salary: '$22 - $28 an hour', type: 'Full-time', rating: 4.1, reviews: 212, easy: true, isNew: false,
      tags: ['Lorem ipsum', '40 ipsum per dolor', '401(k)', 'Lorem ipsum', '401(k) dolor', 'Sit amet'], benefits: ['401(k)', 'Lorem ipsum', '401(k) dolor', 'Sit amet', 'Consectetur', 'Adipiscing elit'],
      facets: { pay: 50000, type: 'Lorem ipsum', level: 'Dolor sit', encouraged: 'Sed do eiusmod', days: 1 }, hiring: { name: 'Lorem Dolor', title: 'Ipsum Dolor Sit Amet' }, followers: '1,284' },
    { id: 'j2', title: 'Consectetur Adipiscing Series', company: 'Dolor of Sitamet', location: 'Ipsum City, MO', zip: '65101', salary: '$67,307.04 a year', type: 'Full-time', rating: 3.7, reviews: 1048, easy: false, isNew: true,
      tags: ['Lorem ipsum', 'Dolor sit', 'Amet consectetur'], benefits: ['Lorem ipsum', 'Dolor sit', 'Amet consectetur', 'Adipiscing'],
      facets: { pay: 67000, type: 'Lorem ipsum', level: 'Amet elit', encouraged: 'Tempor incididunt', days: 3 }, hiring: { name: 'Sitamet Lorem', title: 'Dolor Sit Amet' }, followers: '52,910' },
    { id: 'j3', title: 'Sed Eiusmod Tempor Series', company: 'Dolor of Sitamet', location: 'Ipsum City, MO', zip: '65101', salary: '$67,307.04 a year', type: 'Full-time', rating: 3.7, reviews: 1048, easy: false, isNew: false,
      tags: ['Lorem ipsum', 'Dolor sit', 'Amet consectetur'], benefits: ['Lorem ipsum', 'Dolor sit', 'Amet consectetur'],
      facets: { pay: 67000, type: 'Lorem ipsum', level: 'Amet elit', encouraged: 'Tempor incididunt', days: 5 }, hiring: { name: 'Sitamet Lorem', title: 'Dolor Sit Amet' }, followers: '52,910' },
    { id: 'j4', title: 'Incididunt Labore', company: 'Magna Aliqua Group', location: 'Remote', zip: '', salary: '$85,000 - $110,000 a year', type: 'Full-time', rating: 4.4, reviews: 87, easy: true, isNew: true, urgent: true,
      tags: ['Lorem ipsum', 'Dolor sit amet', 'Consectetur'], benefits: ['Lorem ipsum', 'Dolor sit amet', 'Consectetur', 'Elit sed'],
      facets: { pay: 85000, type: 'Lorem ipsum', level: 'Amet elit', encouraged: 'Sed do eiusmod', days: 0 }, hiring: { name: 'Magna Ipsum', title: 'Aliqua Dolor Lead' }, followers: '8,431' },
    { id: 'j5', title: 'Ut Enim Minim Veniam', company: 'Quis Nostrud', location: 'Exercitation, CA 94103', zip: '94103', salary: '$32 an hour', type: 'Part-time', rating: 4.0, reviews: 356, easy: true, isNew: false,
      tags: ['Dolor sit', '20 ipsum per dolor', 'Amet'], benefits: ['Amet', 'Lorem ipsum'],
      facets: { pay: 40000, type: 'Dolor sit', level: 'Lorem ipsum', encouraged: 'Sed do eiusmod', days: 6 }, hiring: { name: 'Nostrud Quis', title: 'Lorem Ipsum Manager' }, followers: '3,207' },
    { id: 'j6', title: 'Ullamco Laboris Nisi', company: 'Aliquip Commodo Co.', location: 'Consequat, TX', zip: '73301', salary: '$58,000 - $72,000 a year', type: 'Full-time', rating: 3.9, reviews: 64, easy: false, isNew: false,
      tags: ['Lorem ipsum', 'Dolor sit', '401(k)', 'Amet consectetur'], benefits: ['401(k)', 'Lorem ipsum', 'Dolor sit'],
      facets: { pay: 58000, type: 'Lorem ipsum', level: 'Dolor sit', encouraged: 'Tempor incididunt', days: 9 }, hiring: { name: 'Commodo Lorem', title: 'Ipsum Partner' }, followers: '612' },
    { id: 'j7', title: 'Duis Aute Irure Dolor', company: 'Reprehenderit Labs', location: 'Voluptate, WA 98101', zip: '98101', salary: '$95,000 - $125,000 a year', type: 'Full-time', rating: 4.6, reviews: 23, easy: true, isNew: true,
      tags: ['Lorem ipsum', 'Dolor sit amet', 'Consectetur', '401(k) dolor'], benefits: ['401(k) dolor', 'Lorem ipsum', 'Dolor sit amet', 'Consectetur', 'Adipiscing elit'],
      facets: { pay: 95000, type: 'Lorem ipsum', level: 'Amet elit', encouraged: 'Sed do eiusmod', days: 2 }, hiring: { name: 'Irure Voluptate', title: 'Dolor Sit Director' }, followers: '19,066' },
    { id: 'j8', title: 'Cillum Dolore Fugiat', company: 'Nulla Pariatur', location: 'Hybrid lorem in Excepteur, NY', zip: '10001', salary: '$26 - $31 an hour', type: 'Contract', rating: 3.5, reviews: 418, easy: true, isNew: false,
      tags: ['Amet', '6 lorem dolor', 'Lorem ipsum'], benefits: ['Lorem ipsum'],
      facets: { pay: 54000, type: 'Amet', level: 'Lorem ipsum', encouraged: 'Tempor incididunt', days: 12 }, hiring: { name: 'Pariatur Nulla', title: 'Ipsum Recruiter' }, followers: '2,145' },
    { id: 'j9', title: 'Sint Occaecat Cupidatat', company: 'Proident Sunt', location: 'Culpa, OR', zip: '97201', salary: '$71,500 a year', type: 'Full-time', rating: 4.2, reviews: 159, easy: false, isNew: false,
      tags: ['Lorem ipsum', 'Dolor sit', 'Amet consectetur', 'Adipiscing'], benefits: ['Dolor sit', 'Amet consectetur', 'Adipiscing'],
      facets: { pay: 71000, type: 'Lorem ipsum', level: 'Dolor sit', encouraged: 'Sed do eiusmod', days: 4 }, hiring: { name: 'Occaecat Sint', title: 'Lorem Dolor Lead' }, followers: '7,780' },
    { id: 'j10', title: 'Officia Deserunt Mollit', company: 'Anim Est Laborum', location: 'Remote in Laborum, CO', zip: '', salary: '$19 - $23 an hour', type: 'Seasonal', rating: 3.8, reviews: 2931, easy: true, isNew: true, urgent: true,
      tags: ['Consectetur', '30 ipsum per dolor', 'Lorem ipsum'], benefits: ['Lorem ipsum', 'Consectetur'],
      facets: { pay: 42000, type: 'Consectetur', level: 'Lorem ipsum', encouraged: 'Sed do eiusmod', days: 1 }, hiring: { name: 'Mollit Anim', title: 'Dolor Sit Coordinator' }, followers: '104,532' },
    { id: 'j11', title: 'Perspiciatis Unde Omnis', company: 'Natus Error Partners', location: 'Voluptatem, MA 02108', zip: '02108', salary: '$78,000 - $92,000 a year', type: 'Full-time', rating: 4.3, reviews: 41, easy: false, isNew: false,
      tags: ['Lorem ipsum', 'Dolor sit amet', '401(k)'], benefits: ['401(k)', 'Lorem ipsum', 'Dolor sit amet'],
      facets: { pay: 78000, type: 'Lorem ipsum', level: 'Amet elit', encouraged: 'Tempor incididunt', days: 13 }, hiring: { name: 'Omnis Natus', title: 'Ipsum Dolor Manager' }, followers: '930' },
    { id: 'j12', title: 'Nemo Enim Ipsam', company: 'Voluptas Aspernatur', location: 'Odit, GA', zip: '30301', salary: '$48,000 - $56,000 a year', type: 'Full-time', rating: 4.0, reviews: 305, easy: true, isNew: false,
      tags: ['Lorem ipsum', 'Dolor sit', 'Amet'], benefits: ['Dolor sit', 'Amet'],
      facets: { pay: 48000, type: 'Lorem ipsum', level: 'Lorem ipsum', encouraged: 'Sed do eiusmod', days: 7 }, hiring: { name: 'Ipsam Nemo', title: 'Lorem Ipsum Partner' }, followers: '4,418' }
  ]
};
