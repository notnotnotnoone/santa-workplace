/*
 * apps/clausbook/sites/sites.js: every website Sleighfari knows about. One line per site.
 *
 * Adding a parody site:
 *   1. Make a folder here, sites/<id>/, with app.js + app.css (any other files the site loads itself).
 *      app.js calls CLAUSBOOK.registerSite({ id: '<id>', className: '<root class>', mount(root, ctx) { ... } }).
 *      `ctx` is the same as an App's ctx (on, frame, timeout, interval, onResize, cleanup, store, audio, env,
 *      token, window.setTitle), scoped to one browser tab: closing or leaving the tab cleans it all up.
 *      An existing App moves over by swapping NOEL.registerApp for CLAUSBOOK.registerSite.
 *   2. app.css: every selector starts `.app-clausbook .<root class>`; raw colours only as custom properties in one
 *      `.app-clausbook { ... }` block at the top (name them with your own prefix, e.g. --sf-, so sites never clash).
 *   3. Add a line below. That is all: Top Sites, the Bookmarks Bar, address-bar autocomplete, the redirects
 *      in `aliases` and (with dock: true) a Dock shortcut all read this list.
 *
 * Fields:
 *   id       folder name under sites/ (and the id passed to registerSite)
 *   domain   what the address bar shows, always ending in .np
 *   title    tab, bookmark and Top Sites label
 *   blurb    one line, shown in autocomplete
 *   aliases  real-world addresses that jump here (no https://, no www.)
 *   preview  optional picture for the Top Sites wall, inside the site folder
 *   icon     optional Dock / Top Sites icon: a key of the ClausBook icon set ('claus', 'elfdeed', 'sleddit', 'elfipedia', 'claus-street') or omit for a
 *            plain glossy tile with the site's initial
 *   dock     true to also put a shortcut in the Dock
 */
window.CLAUSBOOK_SITES = [
  { id: 'claus', domain: 'claus.np', title: 'Claus', blurb: 'Sleigh Pro, ClausBook, Claus TV+ and more', aliases: ['apple.com', 'apple', 'claus'], preview: 'preview.jpg', icon: 'claus', dock: true },
  { id: 'elfdeed', domain: 'elfdeed.np', title: 'Elfdeed', blurb: 'Jobs for elves, by elves', aliases: ['indeed.com', 'indeed', 'linkedin.com', 'linkedin', 'elfdeed'], preview: 'preview.jpg', icon: 'elfdeed', dock: true },
  { id: 'sleddit', domain: 'sleddit.np', title: 'Sleddit', blurb: 'Where anonymous workshop elves vent', aliases: ['reddit.com', 'reddit', 'old.reddit.com', 'sleddit'], preview: 'preview.jpg', icon: 'sleddit', dock: true },
  { id: 'elfipedia', domain: 'elfipedia.np', title: 'Elfipedia', blurb: 'The Free North Pole Encyclopedia', aliases: ['wikipedia.org', 'wikipedia', 'en.wikipedia.org', 'wiki', 'elfipedia'], preview: 'preview.jpg', icon: 'elfipedia', dock: true },
  { id: 'claus-street', domain: 'claus-street.np', title: 'Claus Street', blurb: 'The North Pole Stock Exchange: a live holiday trading floor', aliases: ['robinhood.com', 'robinhood', 'wallstreet', 'stocks', 'claus-street', 'clausstreet'], icon: 'claus-street', dock: true }
];
