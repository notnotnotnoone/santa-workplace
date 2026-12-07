/*
 * apps/storefront/copy.js: every word, price and picture slot in the Storefront, in one place.
 * Classic script: sets one global, STOREFRONT_COPY.
 *
 * EVERYTHING HERE IS PLACEHOLDER (lorem ipsum). Neon owns the real names, taglines and jokes:
 * edit the strings below and the whole store updates. Nothing else needs touching.
 *
 * Pictures: every `img` is a slot. Leave it '' to show the grey placeholder (it prints its ideal size),
 * or set it to a path inside this folder, for example 'img/hero-1.jpg' (works offline from file://).
 * Picture slots: heroes[].img, tiles[].img, gallery.slides[].img, page.highlights[].img, page.bigImg,
 * products[id].heroImg (product page), and a third item on each finish (Buy page + bag), for example
 * ['Silver', 'silver', 'img/laptop-silver.png'].
 * `tone` picks the tile background: 'light' (grey), 'white', or 'dark' (black).
 */
window.STOREFRONT_COPY = {
  brand: 'Lorem',
  currency: '$',

  /* The ribbon above the first tile. Set text to '' to hide it. */
  ribbon: { text: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.', link: 'Shop' },

  /* Top menu. Each item opens a flyout on hover. `product` links the flyout to a product below. */
  nav: [
    { label: 'Store', columns: [
      { title: 'Lorem', big: true, links: ['Lorem ipsum', 'Dolor sit', 'Amet', 'Consectetur', 'Adipiscing'] },
      { title: 'Quick Links', links: ['Lorem a Store', 'Order Status', 'Ipsum Help', 'Dolor'] },
      { title: 'Sit Amet Stores', links: ['Consectetur', 'Adipiscing', 'Elit'] } ] },
    { label: 'Lorem', product: 'lorem-pro' },
    { label: 'Ipsum', product: 'ipsum' },
    { label: 'Dolor', product: 'dolor' },
    { label: 'Sit', product: 'sit-watch' },
    { label: 'Amet', product: 'amet' },
    { label: 'Elit', product: 'elit-pro' },
    { label: 'Sed Do', product: 'sed' },
    { label: 'Tempor', columns: [
      { title: 'Explore Tempor', big: true, links: ['Tempor+', 'Incididunt', 'Ut Labore', 'Magna', 'Aliqua'] },
      { title: 'Support', links: ['Manage Your Tempor', 'Tempor Support'] } ] },
    { label: 'Accessories', product: 'veniam' },
    { label: 'Support', columns: [
      { title: 'Explore Support', big: true, links: ['Lorem', 'Ipsum', 'Dolor', 'Sit', 'Amet'] },
      { title: 'Get Help', links: ['Community', 'Check Coverage', 'Repair'] },
      { title: 'Helpful Topics', links: ['Get Ipsum', 'Manage Your Account', 'Billing'] } ] }
  ],

  quickLinks: ['Find a Store', 'Lorem Pro', 'Ipsum Gift Cards', 'Dolor Sit', 'Amet Consectetur'],

  /*
   * The catalogue. One entry per product.
   *   from     lowest price (number)
   *   models   the first choice on the Buy page: [name, price]
   *   finishes colour swatches: [name, swatch key from the palette in app.css: silver|night|frost|ember|pine|gold|blush|sky]
   *   sizes    second choice on the Buy page: [name, price added]
   */
  products: {
    'lorem-pro': { name: 'Lorem Pro', eyebrow: 'New', tagline: 'Lorem ipsum. Dolor sit amet.', from: 1999, heroImg: '',
      models: [['14-inch', 1999], ['16-inch', 2499]],
      finishes: [['Silver', 'silver'], ['Night', 'night']],
      sizes: [['512 Lorem', 0], ['1 Ipsum', 200], ['2 Ipsum', 600]] },
    'lorem-air': { name: 'Lorem Air', eyebrow: '', tagline: 'Consectetur. Adipiscing. Elit.', from: 1099,
      models: [['13-inch', 1099], ['15-inch', 1299]],
      finishes: [['Frost', 'frost'], ['Silver', 'silver'], ['Gold', 'gold'], ['Night', 'night']],
      sizes: [['256 Lorem', 0], ['512 Lorem', 200], ['1 Ipsum', 400]] },
    'ipsum': { name: 'Ipsum', eyebrow: '', tagline: 'Lorem ipsum dolor sit amet, consectetur.', from: 349,
      models: [['Ipsum', 349], ['Ipsum Air', 599], ['Ipsum Pro', 999]],
      finishes: [['Sky', 'sky'], ['Blush', 'blush'], ['Gold', 'gold'], ['Silver', 'silver']],
      sizes: [['128 Lorem', 0], ['256 Lorem', 100], ['512 Lorem', 300]] },
    'dolor': { name: 'Dolor 26 Pro', eyebrow: 'New', tagline: 'Lorem ipsum dolor sit amet consectetur.', from: 999,
      models: [['Dolor 26 Pro', 999], ['Dolor 26 Pro Max', 1199]],
      finishes: [['Ember', 'ember'], ['Night', 'night'], ['Silver', 'silver'], ['Pine', 'pine']],
      sizes: [['256 Lorem', 0], ['512 Lorem', 200], ['1 Ipsum', 400]] },
    'sit-watch': { name: 'Sit Series 12', eyebrow: '', tagline: 'Sed do eiusmod tempor incididunt.', from: 399,
      models: [['42 mm', 399], ['46 mm', 429]],
      finishes: [['Night', 'night'], ['Silver', 'silver'], ['Blush', 'blush'], ['Gold', 'gold']],
      sizes: [['Sport Band', 0], ['Sport Loop', 0], ['Milanese', 100]] },
    'amet': { name: 'Amet Vision', eyebrow: '', tagline: 'Ut labore et dolore magna aliqua.', from: 3499,
      models: [['Amet Vision', 3499]],
      finishes: [['Silver', 'silver']],
      sizes: [['256 Lorem', 0], ['512 Lorem', 200], ['1 Ipsum', 400]] },
    'elit-pro': { name: 'Elit Pro 3', eyebrow: '', tagline: 'Ut enim ad minim veniam, quis nostrud.', from: 249,
      models: [['Elit 4', 129], ['Elit Pro 3', 249], ['Elit Max', 549]],
      finishes: [['Frost', 'frost'], ['Night', 'night']],
      sizes: [['Standard', 0], ['With Engraving', 0]] },
    'sed': { name: 'Sed mini', eyebrow: '', tagline: 'Duis aute irure dolor in reprehenderit.', from: 99,
      models: [['Sed mini', 99], ['Sed', 299], ['Sed TV', 129]],
      finishes: [['Frost', 'frost'], ['Night', 'night'], ['Sky', 'sky'], ['Ember', 'ember']],
      sizes: [['One', 0], ['Two-pack', 99]] },
    'veniam': { name: 'Veniam Case', eyebrow: '', tagline: 'Excepteur sint occaecat cupidatat.', from: 49,
      models: [['For Dolor 26 Pro', 49], ['For Dolor 26 Pro Max', 49]],
      finishes: [['Pine', 'pine'], ['Ember', 'ember'], ['Night', 'night'], ['Sky', 'sky']],
      sizes: [['Standard', 0]] }
  },

  /* The three full-width tiles at the top. */
  heroes: [
    { product: 'dolor', tone: 'light', title: 'Dolor', sub: 'Lorem ipsum dolor sit amet consectetur ever.', img: '', imgSize: '1440 × 520', layout: 'stack' },
    { product: 'lorem-pro', tone: 'dark', title: 'Lorem Pro', sub: 'Consectetur adipiscing elit.', img: '', imgSize: '1440 × 520', layout: 'stack', buyOnly: true },
    { product: 'ipsum', tone: 'light', title: 'Ipsum', sub: 'Now with the speed of lorem ipsum and double the dolor.', img: '', imgSize: '760 × 600', layout: 'side' }
  ],

  /* The two-by-three grid under the heroes. */
  tiles: [
    { product: 'elit-pro', tone: 'light', title: 'Elit Pro 3', sub: 'The lorem ipsum in-dolor sit amet consectetur.', img: '', imgSize: '700 × 400' },
    { product: 'sit-watch', tone: 'dark', title: 'Sit Series 12', sub: 'The most accurate lorem ipsum in a dolor.', img: '', imgSize: '700 × 400', textBottom: true },
    { product: 'lorem-air', tone: 'light', title: 'Lorem Air', sub: 'Amazing lorem. Surprising ipsum.', img: '', imgSize: '700 × 400' },
    { product: 'ipsum', tone: 'sky', title: 'Ipsum Air', sub: 'Now supercharged by lorem.', img: '', imgSize: '700 × 400' },
    { product: 'amet', tone: 'light', title: 'Amet Vision', sub: 'Lorem it. Ipsum it. Dolor it.', img: '', imgSize: '700 × 400', learnOnly: true },
    { product: 'sed', tone: 'light', title: 'Sed mini', sub: 'Sit amet consectetur adipiscing with every dolor.', img: '', imgSize: '700 × 400' }
  ],

  /* The sliding gallery. */
  gallery: {
    title: 'Endless lorem ipsum.',
    slides: [
      { label: 'Lorem+', title: 'Sit amet, consectetur', note: 'Lorem ipsum dolor sit amet, consectetur adipiscing.', cta: 'Stream now', img: '', tint: 'ember' },
      { label: 'Ipsum', title: 'Dolor sit amet', note: 'Sed do eiusmod tempor incididunt ut labore.', cta: 'Watch now', img: '', tint: 'pine' },
      { label: 'Dolor', title: 'Magna aliqua', note: 'Ut enim ad minim veniam, quis nostrud.', cta: 'Listen now', img: '', tint: 'sky' },
      { label: 'Sit', title: 'Ullamco laboris', note: 'Duis aute irure dolor in reprehenderit.', cta: 'Play now', img: '', tint: 'gold' },
      { label: 'Amet', title: 'Excepteur sint', note: 'Occaecat cupidatat non proident, sunt in culpa.', cta: 'Watch now', img: '', tint: 'night' }
    ]
  },

  /* Product page sections (shared by every product; {name} is replaced). */
  page: {
    hero: 'Lorem ipsum. Dolor sit amet.',
    highlightsTitle: 'Get the highlights.',
    highlights: [
      { title: 'Lorem ipsum dolor sit amet.', tint: 'night', img: '' },
      { title: 'Consectetur adipiscing, all day long.', tint: 'sky', img: '' },
      { title: 'Sed do eiusmod tempor. In every {name}.', tint: 'ember', img: '' },
      { title: 'Ut labore et dolore magna aliqua.', tint: 'pine', img: '' }
    ],
    bigTitle: 'Lorem. Ipsum. Dolor.',
    bigImg: '',
    bigBody: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
    stats: [['2×', 'lorem ipsum'], ['22 hrs', 'dolor sit amet'], ['48 MP', 'consectetur']],
    whyTitle: 'Why {brand} is the best place to buy {name}.',
    why: [
      ['Lorem ipsum', 'Dolor sit amet consectetur. Get credit toward your next {name}.'],
      ['Free delivery', 'And free returns. Lorem ipsum dolor sit amet.'],
      ['Ipsum Specialist', 'Shop one on one with a Specialist, online or in a store.'],
      ['Personal setup', 'Sed do eiusmod tempor incididunt ut labore.']
    ]
  },

  buy: {
    title: 'Buy {name}',
    modelHeading: 'Model.', modelHint: 'Which is best for you?',
    finishHeading: 'Finish.', finishHint: 'Pick your favourite.',
    sizeHeading: 'Lorem.', sizeHint: 'How much ipsum is right for you?',
    deliver: 'Free delivery', deliverNote: 'In stock and ships in 1 to 2 days.',
    pickup: 'Pickup', pickupNote: 'Lorem ipsum dolor today.',
    add: 'Add to Bag'
  },

  bag: {
    title: 'Review your bag.', empty: 'Your bag is empty.', emptyNote: 'Lorem ipsum dolor sit amet.',
    flyEmpty: 'Your Bag is empty.', checkout: 'Check Out', checkoutDone: 'Lorem ipsum. Your order is on its way.',
    subtotal: 'Subtotal', shipping: 'Shipping', free: 'FREE', total: 'Total', remove: 'Remove',
    profile: ['Bag', 'Favourites', 'Orders', 'Account', 'Sign in']
  },

  footnotes: [
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
    'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum. Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam.',
    'Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit, sed quia consequuntur magni dolores eos qui ratione voluptatem sequi nesciunt.',
    'Neque porro quisquam est, qui dolorem ipsum quia dolor sit amet, consectetur, adipisci velit.'
  ],

  footer: [
    [{ title: 'Lorem and Ipsum', links: ['Store', 'Lorem', 'Ipsum', 'Dolor', 'Sit', 'Amet', 'Elit', 'Sed Do', 'Accessories', 'Gift Cards'] },
     { title: 'Dolor Sit', links: ['Amet', 'Consectetur', 'Adipiscing', 'Elit'] }],
    [{ title: 'Account', links: ['Lorem Ipsum Dolor', 'Sit Amet Account', 'Consectetur'] },
     { title: 'Tempor', links: ['Tempor One', 'Tempor TV', 'Tempor Music', 'Tempor Arcade', 'Tempor Fitness+', 'Tempor News+', 'Incididunt', 'Labore', 'Magna Aliqua'] }],
    [{ title: 'Store', links: ['Lorem a Store', 'Ipsum Bar', 'Dolor at Sit', 'Amet Reservations', 'Consectetur Camp', 'Store App', 'Adipiscing Elit', 'Sed Do Program', 'Eiusmod In', 'Tempor', 'Incididunt Deals', 'Order Status', 'Shopping Help'] }],
    [{ title: 'For Lorem', links: ['Lorem and Ipsum', 'Shop for Lorem'] },
     { title: 'For Dolor', links: ['Dolor and Sit', 'Shop for Amet', 'Shop for Elit'] },
     { title: 'For Sed', links: ['Sed and Eiusmod'] },
     { title: 'For Tempor', links: ['Tempor and Labore', 'Shop for Magna', 'Shop for Aliqua Veniam'] }],
    [{ title: 'Lorem Values', links: ['Accessibility', 'Ipsum', 'Dolor', 'Sit and Amet', 'Privacy', 'Consectetur Adipiscing'] },
     { title: 'About Lorem', links: ['Newsroom', 'Ipsum Dolor', 'Sit Amet', 'Consectetur', 'Adipiscing & Elit', 'Events', 'Contact Lorem'] }]
  ],
  footerMore: 'Lorem ipsum dolor: Sit amet consectetur or adipiscing elit near you. Or call 1-800-LOR-IPSUM.',
  legal: ['Copyright © 2026 Lorem Inc. All rights reserved.', 'Privacy', 'Terms', 'Lorem and Ipsum', 'Legal', 'Site Map'],
  region: 'North Pole (English)'
};
