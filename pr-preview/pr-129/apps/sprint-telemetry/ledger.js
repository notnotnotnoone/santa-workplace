/*
 * apps/sprint-telemetry/ledger.js
 * The forensic build ledger: un-squashed git + GitHub audit figures that the telemetry tracker does not
 * export (pushed commits, surviving lines on main, stage-live and open-PR lines, direction words).
 * Source: Daniel's audit in issue #55, with lines recounted on main b57024d, stage-live c72d9ba and open PRs #44,
 * #52, #54 (Dec 7) by one rule: code files only, un-squashed; docs, JSON, vendor files, generated
 * data and models, Natural Earth map data and the bundled skill pack in .claude/ are left out. Commits, PRs merged,
 * prompt words and GitHub words read live from the tracker. features (issue #77) lists who outlined and who
 * executed each app, core system, upgrade and polish pass, from the issues, specs, handoffs and PRs.
 * Everything else on the page reads live from window.SANTA_TELEMETRY.
 * Contributor ids match telemetry ids; display names come from the telemetry data.
 * Efficiency cells run on the live telemetry, so a tracker re-run updates them: words per 1M tokens =
 * (prompt words + GitHub words + docsWords) / tokens x 1M, and tokens per surviving line = tokens / lineBase
 * (code on main + stage-live + open PRs).
 */
window.__ST_LEDGER = {
  asOf: 'Issue #55 audit, lines recounted on main b57024d and open PRs on Dec 7',
  repo: {
    uniqueCommits: 300,
    squashDuplicatesDropped: 21,
    prs: 49, mergedMain: 41, mergedStage: 2, open: 5, closed: 2,
    localUnpushed: 0, localBranch: '',
    coreShareMain: 98.5, coreShareStage: '99.5%'
  },
  builders: [
    {
      id: 'daniel', handle: 'notnotnotnoone', tier: 1,
      commits: 160, commitsNote: '',
      prsMerged: 23, prsSplit: '22 main + 1 stage-live', prsOpen: 0,
      grossAdd: 50145, grossDel: 7537, grossNote: '+6,646 / -3,898 local',
      surviving: 29645, survivingPct: 62.1,
      offMain: '+18,848 on stage-live', offMainNote: '',
      snapshotNote: 'Local re-run: 557.9M tokens · $197.86 · 22.19h agent · 30.63h human',
      ownership: [
        'Core OS (noel.js, contract.js, ctx.audio, check.mjs)',
        'Desk 3D phases 0, 1, 1.5 and 2',
        'Stage Core: live relay server, AI moderation, offline QR, 320-phone load test',
        'Workshop Telemetry (PR #12, #13, #17, #23)',
        'Claus Storefront and Elfdeed (PR #46, #49)',
        'Polar Observatory final pass (PR #27)',
        'Shared world: Wishlist Globe redesign and Santa Tracker rebuild on one Earth (PR #59)',
        'Claus Street (PR #64), Santa Tracker and Wishlist Globe polish (PR #75)',
        'ClausBook, with Elfdeed, the Storefront, Sleddit and Elfipedia as its sites (PR #78)'
      ]
    },
    {
      id: 'jeremy', handle: 'EvoCat123', tier: 1,
      commits: 109, commitsNote: '',
      prsMerged: 13, prsSplit: '12 main + 1 stage-live', prsOpen: 4,
      grossAdd: 40085, grossDel: 9775, grossNote: '+27,741 / -5,522 without PR #50',
      surviving: 17349, survivingPct: 36.4,
      offMain: '+1,621 on stage-live', offMainNote: '+11,550 in open PRs #44, #52, #54 (+15 Blender models)',
      snapshotNote: '',
      ownership: [
        'Polar Observatory (PR #6, #10)',
        'Wishlist Globe rebuild (PR #26): 5,234 lines still on main, 3,438 of them now the shared world engine',
        'Workshop Telemetry aurora redesign (PR #60, #66, #70)',
        'Telemetry un-squashed overhaul (PR #41) and live crowd (PR #38)',
        'Desk phase 1.5 ladder and sky (PR #28)',
        'Storefront studio photos (PR #51, #57)',
        'Candy Grams (PR #44), Grade Sled Grand Prix (PR #52, 97.1% of PR)',
        'Desk phase 3 Blender decorations (PR #54, 15 models)'
      ]
    },
    {
      id: 'kherion', handle: 'heybroski12', tier: 2,
      commits: 16, commitsNote: '',
      prsMerged: 3, prsSplit: '3 main', prsOpen: 0,
      grossAdd: 2488, grossDel: 377, grossNote: '',
      surviving: 218, survivingPct: 0.5,
      offMain: '0', offMainNote: '',
      snapshotNote: '',
      ownership: ['Santa Tracker Flight Atlas v0.1 Alpha (PR #16, #22)', 'Telemetry export (PR #48)']
    },
    {
      id: 'gretsky', handle: 'Zefa77', tier: 2,
      commits: 15, commitsNote: '',
      prsMerged: 4, prsSplit: '4 main (1 closed: #45)', prsOpen: 0,
      grossAdd: 5469, grossDel: 775, grossNote: '',
      surviving: 488, survivingPct: 1.0,
      offMain: '+148 in PR #52', offMainNote: '',
      snapshotNote: '',
      ownership: [
        'Wishlist Globe v0.1 Alpha (PR #21, #26; 416 lines still on main)',
        'Grade Sled Grand Prix v0.1 handoff (PR #45, #52; 148 lines in the open PR)',
        'Telemetry export (PR #35)',
        'Storefront fallback images and Claus TV+ scrim (PR #61), keyboard access (87db25d)'
      ]
    }
  ],
  corrections: [
    'Un-squashing PR #26 credits 5,234 lines still on main to Jeremy and 177 to Gretsky, from the PR\'s original head (d98dbf8). 3,438 of Jeremy\'s now live in core/world, where PR #59 moved the globe\'s engine.',
    'PR #78 moved Elfdeed and the Storefront into ClausBook and rewrote their stylesheets; lines it carried over are traced back to whoever first wrote them (git blame -C on those two folders only).',
    'Off main: 20,469 code lines live on stage-live, and 11,698 code lines plus 15 Blender models sit in open PRs #44, #52 and #54.',
    'Daniel\'s 23 local commits on app/wishlist-globe-redesign were pushed and merged as PR #59.',
    'Lines are code files only. Docs, JSON, vendor files, generated data and models, Natural Earth map data and the bundled skill pack in .claude/ are left out.'
  ],
  /* Whose code is in each project: every code line traced to its author with git blame -w. A project is its own
     folder plus its own tests, tracker and build scripts (apps/<id>/, core/desk3d/ + tools/models/, stage-server/ +
     core/stage*). Merged work is read on main b57024d and stage-live c72d9ba; open PRs #44 (e453512), #52 (557ba4f)
     and #54 (b65b70a) are test-merged onto their target branch as they stand. ClausBook's four sites each keep a row. PR #26 was the only
     squash merge holding two people's commits; its lines are credited from the PR's original head (d98dbf8).
     where: 'main' or 'stage' = merged; 'open' = an open pull request. openPr marks a merged project that an open
     PR adds to; mergedLines is then its split counting merged work only. */
  apps: {
    asOf: 'main b57024d, stage-live c72d9ba and open PRs #44, #52, #54 on Dec 7',
    list: [
      { id: 'stage-live', name: 'Stage Live', where: 'stage', lines: { daniel: 18794 }, note: 'The phone link for the gym show: relay server, moderation and QR join, merged to the stage-live branch (PR #47).' },
      { id: 'sprint-telemetry', name: 'Workshop Telemetry', where: 'main', lines: { jeremy: 7585, daniel: 2491, gretsky: 11 }, note: 'Includes the stats tracker and the live-crowd screens merged to stage-live (PR #38).' },
      { id: 'clausbook', name: 'ClausBook', where: 'main', lines: { daniel: 3124 }, note: 'The Claus OS X laptop that hosts the parody sites (PR #78). Its four sites, Storefront, Elfdeed, Sleddit and Elfipedia, each keep their own row.' },
      { id: 'desk-3d', name: '3D Desk', where: 'main', openPr: 54, lines: { jeremy: 4293, daniel: 2419 }, mergedLines: { daniel: 2484, jeremy: 116 }, note: 'Counts open PR #54: 15 Blender decorations and the 2,097 lines of Blender scripts that build them.' },
      { id: 'polar-observatory', name: 'Polar Observatory', where: 'main', lines: { jeremy: 5842, daniel: 494 } },
      { id: 'sled-grand-prix', name: 'Grade Sled Grand Prix', where: 'open', pr: 52, lines: { jeremy: 4390, gretsky: 147 }, note: 'Includes its tests. Gretsky\'s v0.1 start (PR #45) is still in it.' },
      { id: 'wishlist-globe', name: 'Wishlist Globe', where: 'main', lines: { jeremy: 1796, daniel: 891, gretsky: 416 }, note: 'PR #26 was squash-merged under Gretsky\'s name; its lines are credited from the PR\'s original commits.' },
      { id: 'claus-street', name: 'Claus Street', where: 'main', lines: { daniel: 3027 } },
      { id: 'santa-tracker', name: 'Santa Tracker', where: 'main', lines: { daniel: 2619, kherion: 217 } },
      { id: 'candy-grams', name: 'Candy Grams', where: 'open', pr: 44, lines: { jeremy: 2561 } },
      { id: 'sleddit', name: 'Sleddit', where: 'main', lines: { daniel: 2462 }, note: 'A site inside ClausBook (PR #78); its own PR #71 was folded into it.' },
      { id: 'job-board', name: 'Elfdeed', where: 'main', lines: { daniel: 2418 }, note: 'Now a site inside ClausBook (PR #78).' },
      { id: 'storefront', name: 'Storefront', where: 'main', lines: { daniel: 1952, gretsky: 61, jeremy: 19 }, note: 'Now the Claus site inside ClausBook (PR #78). Photos are not lines: Jeremy made 5 product photos and 4 Claus TV+ stills, Daniel 4 studio photos.' },
      { id: 'elfipedia', name: 'Elfipedia', where: 'main', lines: { daniel: 1882 }, note: 'A site inside ClausBook (PR #78); its own PR #74 was folded into it.' }
    ],
    notYet: 'Not counted: open PR #50 (the telemetry stage show), which clashes with the redesign now on main.'
  },
  direction: [
    { id: 'daniel', issues: 12, handoffs: 16, handoffNote: '#30, #37, #39, #40, #55, #56, #63, #67, #68, #69, #77, #49, stage-live plan, PR #45, PR #25, BRIEF-NEON', docs: '43 files · 69,005 words', docsWords: 69005, reviews: '9 PRs · 12 rounds', lineBase: 48493, tokPerLineNote: 'about 11,505 on the local re-run' },
    { id: 'jeremy', issues: 6, handoffs: 0, handoffNote: 'executed 11 handoffs and relays', docs: '7 files · 11,362 words', docsWords: 11362, reviews: '3 PRs · 3 rounds', lineBase: 30520, tokPerLineNote: '' },
    { id: 'gretsky', issues: 2, handoffs: 2, handoffNote: 'WIP handoffs: #26 co-taste, #45 stub', docs: '1 file · 2 words', docsWords: 2, reviews: '0 PRs', lineBase: 636, tokPerLineNote: '' },
    { id: 'kherion', issues: 1, handoffs: 0, handoffNote: '', docs: '0', docsWords: 0, reviews: '0 PRs', lineBase: 218, tokPerLineNote: '' }
  ],
  /* The steering map's one caveat, shown under it. */
  steerNote: 'Daniel\'s stats file predates his latest local re-run (557.9M tokens), so his compute bar will grow once he pushes it.',
  /* Features outlined vs executed (issue #77): every app, core system, major upgrade and polish pass.
     outlined = who wrote the idea, brief, spec or handoff; executed = who built, rescued or polished it.
     handoff = a documented baton pass (handoff issue, plan or WIP PR) to someone else. kind: core, app, upgrade, polish. */
  features: [
    { id: 'core-os', name: 'Core OS', kind: 'core', outlined: ['daniel'], executed: ['daniel'], refs: 'constitution, noel.js, contract.js, #4' },
    { id: 'desk-0', name: 'Desk 3D phase 0: groundwork', kind: 'core', outlined: ['daniel'], executed: ['daniel'], refs: '#9' },
    { id: 'desk-1', name: 'Desk 3D phase 1: the desk stands', kind: 'core', outlined: ['daniel'], executed: ['daniel'], refs: '#19' },
    { id: 'desk-15', name: 'Desk 3D phase 1.5: the Outside', kind: 'core', outlined: ['daniel'], executed: ['daniel', 'jeremy'], refs: '#28', note: 'Jeremy built the Outside speed ladder and sky' },
    { id: 'desk-2', name: 'Desk 3D phase 2: the desk works', kind: 'core', outlined: ['daniel'], executed: ['daniel'], refs: '#29' },
    { id: 'desk-3', name: 'Desk 3D phase 3: Blender decorations', kind: 'core', outlined: ['daniel'], executed: ['jeremy'], handoff: true, open: true, refs: '#25, #30 → #54', note: 'Style spec (4,786 words) and handover → 15 Blender models' },
    { id: 'stage-live', name: 'Stage Live: phone relay and moderation', kind: 'core', outlined: ['daniel'], executed: ['daniel'], refs: 'stage-live plan → #47' },
    { id: 'tracker', name: 'Telemetry tracker', kind: 'core', outlined: ['daniel'], executed: ['daniel'], refs: '#12, #17' },
    { id: 'tracker-honest', name: 'Tracker rescue: honest, un-squashed stats', kind: 'upgrade', outlined: ['daniel'], executed: ['jeremy'], handoff: true, refs: '#37 → #41', note: 'Handoff (946 words) → un-squashed PR recovery' },
    { id: 'shared-world', name: 'Shared world: one Earth for two apps', kind: 'upgrade', outlined: ['daniel'], executed: ['daniel'], refs: '#59' },
    { id: 'polar', name: 'Polar Observatory', kind: 'app', outlined: ['jeremy', 'daniel'], executed: ['jeremy'], refs: '#2 → #6, #10', note: 'Jeremy\'s idea and spec, Daniel\'s fast track and plan review' },
    { id: 'polar-final', name: 'Polar Observatory final pass', kind: 'polish', outlined: ['daniel'], executed: ['daniel'], refs: '#27' },
    { id: 'telemetry', name: 'Workshop Telemetry', kind: 'app', outlined: ['daniel'], executed: ['daniel'], refs: '#11 → #13, #23' },
    { id: 'telemetry-crowd', name: 'Telemetry live crowd', kind: 'upgrade', outlined: ['daniel'], executed: ['jeremy'], handoff: true, refs: 'stage-live plan → #38' },
    { id: 'telemetry-aurora', name: 'Telemetry aurora redesign', kind: 'upgrade', outlined: ['daniel'], executed: ['jeremy'], handoff: true, refs: '#55 → #60, #66' },
    { id: 'telemetry-projects', name: 'Telemetry: whose code is in each project', kind: 'upgrade', outlined: ['jeremy'], executed: ['jeremy'], refs: '#70, #72' },
    { id: 'globe-v01', name: 'Wishlist Globe v0.1', kind: 'app', outlined: ['gretsky'], executed: ['gretsky'], refs: '#20 → #21' },
    { id: 'globe-rebuild', name: 'Wishlist Globe rebuild', kind: 'upgrade', outlined: ['gretsky', 'daniel'], executed: ['jeremy'], handoff: true, refs: '#26', note: 'Gretsky and Daniel\'s taste direction → 116-minute rebuild' },
    { id: 'globe-fix', name: 'Wishlist Globe speed fix and paper airplane', kind: 'polish', outlined: ['daniel'], executed: ['daniel'], refs: '#62' },
    { id: 'santa-tracker', name: 'Santa Tracker flight atlas', kind: 'app', outlined: ['kherion', 'daniel'], executed: ['kherion'], refs: '#15 → #16, #22', note: 'Kherion\'s idea and spec, Daniel\'s brief' },
    { id: 'tracker-polish', name: 'Santa Tracker and Wishlist Globe polish', kind: 'polish', outlined: ['daniel'], executed: ['daniel'], refs: '#75' },
    { id: 'storefront', name: 'Claus Storefront', kind: 'app', outlined: ['daniel'], executed: ['daniel'], refs: '#49' },
    { id: 'storefront-photos', name: 'Storefront studio photos and TV+ stills', kind: 'upgrade', outlined: ['daniel'], executed: ['jeremy'], handoff: true, refs: '#49, #56 → #51, #57' },
    { id: 'storefront-fallback', name: 'Storefront fallback images and TV+ scrim', kind: 'polish', outlined: ['daniel'], executed: ['gretsky'], handoff: true, refs: '#56 → #61' },
    { id: 'storefront-keys', name: 'Storefront keyboard access', kind: 'polish', outlined: ['gretsky'], executed: ['gretsky'], refs: '87db25d' },
    { id: 'elfdeed', name: 'Elfdeed', kind: 'app', outlined: ['daniel'], executed: ['daniel'], refs: '#46' },
    { id: 'claus-street', name: 'Claus Street', kind: 'app', outlined: ['daniel'], executed: ['daniel'], refs: '#64' },
    { id: 'candy-grams', name: 'Candy Grams', kind: 'app', outlined: ['daniel'], executed: ['jeremy'], handoff: true, open: true, refs: 'stage-live plan, #36 → #44' },
    { id: 'sled', name: 'Grade Sled Grand Prix', kind: 'app', outlined: ['gretsky', 'daniel', 'jeremy'], executed: ['jeremy', 'gretsky'], handoff: true, open: true, refs: '#45 → #52', note: 'Gretsky\'s WIP handoff, Daniel\'s 870 words of game ideas, Jeremy\'s spec and build' },
    { id: 'sleddit', name: 'Sleddit', kind: 'app', outlined: ['daniel'], executed: ['daniel'], refs: '#67 → #71, #78', note: 'Shipped as a site inside ClausBook' },
    { id: 'elfipedia', name: 'Elfipedia', kind: 'app', outlined: ['daniel'], executed: ['daniel'], refs: '#69 → #74, #78', note: 'Shipped as a site inside ClausBook' },
    { id: 'clausbook', name: 'ClausBook', kind: 'app', outlined: ['daniel'], executed: ['daniel'], refs: '#63 → #78' }
  ]
};
