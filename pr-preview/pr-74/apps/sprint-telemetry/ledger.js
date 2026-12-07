/*
 * apps/sprint-telemetry/ledger.js
 * The forensic build ledger: un-squashed git + GitHub audit figures that the telemetry tracker does not
 * export (pushed commits, surviving lines on main, stage-live and open-PR lines, direction words).
 * Source: Daniel's audit in issue #55. Everything else on the page reads live from window.SANTA_TELEMETRY.
 * Contributor ids match telemetry ids; display names come from the telemetry data.
 * The direction table's two efficiency cells are the audit's formulas run on the live telemetry, so a
 * tracker re-run updates them: tokens per word typed = tokens / humanWordsTyped, and tokens per surviving
 * line = tokens / lineBase, the audit's line count (surviving on main + stage-live + open PRs).
 */
window.__ST_LEDGER = {
  asOf: 'Issue #55 audit, 2026-12-07',
  repo: {
    uniqueCommits: 222,
    squashDuplicatesDropped: 21,
    prs: 37, mergedMain: 29, mergedStage: 2, open: 4, closed: 2,
    localUnpushed: 23, localBranch: 'app/wishlist-globe-redesign',
    coreShareMain: 93.0, coreShareStage: '99%+'
  },
  builders: [
    {
      id: 'daniel', handle: 'notnotnotnoone', tier: 1,
      commits: 122, commitsNote: '+23 local',
      prsMerged: 20, prsSplit: '19 main + 1 stage-live', prsOpen: 0,
      grossAdd: 50145, grossDel: 7537, grossNote: '+6,646 / -3,898 local',
      surviving: 20615, survivingPct: 58.8,
      offMain: '+21,392 on stage-live', offMainNote: '+4,959 local',
      snapshotNote: 'Local re-run: 557.9M tokens · $197.86 · 22.19h agent · 30.63h human',
      ownership: [
        'Core OS (noel.js, contract.js, ctx.audio, check.mjs)',
        'Desk 3D phases 0, 1, 1.5 and 2',
        'Stage Core: live relay server, AI moderation, offline QR, 320-phone load test',
        'Workshop Telemetry (PR #12, #13, #17, #23)',
        'Claus Storefront and Elfdeed (PR #46, #49)',
        'Polar Observatory final pass (PR #27)',
        'Santa Tracker polish passes and practice-flight rebuild (local)'
      ]
    },
    {
      id: 'jeremy', handle: 'EvoCat123', tier: 1,
      commits: 79, commitsNote: '56 without PR #50',
      prsMerged: 5, prsSplit: '4 main + 1 stage-live', prsOpen: 4,
      grossAdd: 40085, grossDel: 9775, grossNote: '+27,741 / -5,522 without PR #50',
      surviving: 11981, survivingPct: 34.2,
      offMain: '+1,621 on stage-live', offMainNote: '+12,364 in open PRs #44, #52, #54 (+15 Blender models)',
      snapshotNote: 'Snapshot taken before 19:12 UTC on Dec 6',
      ownership: [
        'Polar Observatory (PR #6, #10)',
        'Wishlist Globe rebuild (PR #26, 93.7% surviving)',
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
      surviving: 2092, survivingPct: 6.0,
      offMain: '0', offMainNote: '',
      snapshotNote: '',
      ownership: ['Santa Tracker Flight Atlas v0.1 Alpha (PR #16, #22)', 'Telemetry export (PR #48)']
    },
    {
      id: 'gretsky', handle: 'Zefa77', tier: 2,
      commits: 14, commitsNote: '',
      prsMerged: 4, prsSplit: '4 main (1 closed: #45)', prsOpen: 0,
      grossAdd: 5469, grossDel: 775, grossNote: '',
      surviving: 414, survivingPct: 1.1,
      offMain: '+150 in PR #52', offMainNote: '',
      snapshotNote: '',
      ownership: [
        'Wishlist Globe v0.1 Alpha (PR #21, #26; 393 surviving lines)',
        'Grade Sled Grand Prix v0.1 handoff (PR #45, #52; 150 surviving lines)',
        'Telemetry export (PR #35)',
        'Storefront fallback images and Claus TV+ scrim (PR #61)'
      ]
    }
  ],
  corrections: [
    'Un-squashing PR #26 moves 5,888 of 6,281 lines (93.7%) of apps/wishlist-globe on main from a squash commit to Jeremy (d98dbf8).',
    'Off main: 23,013 lines live on stage-live, and 12,514 lines plus 15 Blender models sit in open PRs #44, #52 and #54.',
    '23 unpushed commits (+6,646 / -3,898) sit locally on Daniel\'s app/wishlist-globe-redesign branch.'
  ],
  /* Who wrote each project: every code line traced to its author with git blame -w. A project is its own folder
     plus its own tests, tracker and build scripts (apps/<id>/, core/desk3d/ + tools/models/, stage-server/ +
     core/stage*). Images, generated data and model files, and vendor files are left out. Merged work is read on
     main b3ac0be and stage-live c72d9ba; open PRs #44 (e453512), #52 (557ba4f), #54 (b65b70a) and #71 (8250402) are
     test-merged onto their target branch as they stand. PR #26 was the only squash merge holding two people's
     commits; its lines are credited from the PR's original head (d98dbf8).
     where: 'main' or 'stage' = merged; 'open' = an open pull request. openPr marks a merged project that an open
     PR adds to; mergedLines is then its split counting merged work only. */
  apps: {
    asOf: 'main b3ac0be, stage-live c72d9ba and open PRs #44, #52, #54, #71 on Dec 7',
    list: [
      { id: 'stage-live', name: 'Stage Live', where: 'stage', lines: { daniel: 18964 }, note: 'The phone link for the gym show: relay server, moderation and QR join, merged to the stage-live branch (PR #47).' },
      { id: 'sprint-telemetry', name: 'Workshop Telemetry', where: 'main', lines: { jeremy: 7526, daniel: 2606, gretsky: 11 }, note: 'Includes the stats tracker and the live-crowd screens merged to stage-live (PR #38).' },
      { id: 'desk-3d', name: '3D Desk', where: 'main', openPr: 54, lines: { jeremy: 4293, daniel: 2419 }, mergedLines: { daniel: 2484, jeremy: 116 }, note: 'Counts open PR #54: 15 Blender decorations and the 2,097 lines of Blender scripts that build them.' },
      { id: 'polar-observatory', name: 'Polar Observatory', where: 'main', lines: { jeremy: 5842, daniel: 494 } },
      { id: 'sled-grand-prix', name: 'Grade Sled Grand Prix', where: 'open', pr: 52, lines: { jeremy: 4390, gretsky: 147 }, note: 'Includes its tests. Gretsky\'s v0.1 start (PR #45) is still in it.' },
      { id: 'wishlist-globe', name: 'Wishlist Globe', where: 'main', lines: { jeremy: 1796, daniel: 867, gretsky: 416 }, note: 'PR #26 was squash-merged under Gretsky\'s name; its lines are credited from the PR\'s original commits.' },
      { id: 'claus-street', name: 'Claus Street', where: 'main', lines: { daniel: 3027 } },
      { id: 'santa-tracker', name: 'Santa Tracker', where: 'main', lines: { daniel: 2544, kherion: 217 } },
      { id: 'candy-grams', name: 'Candy Grams', where: 'open', pr: 44, lines: { jeremy: 2561 } },
      { id: 'sleddit', name: 'Sleddit', where: 'open', pr: 71, lines: { daniel: 2253 } },
      { id: 'job-board', name: 'Elfdeed', where: 'main', lines: { daniel: 2413 } },
      { id: 'storefront', name: 'Storefront', where: 'main', lines: { daniel: 2126, gretsky: 20, jeremy: 19 }, note: 'Photos are not lines: Jeremy made 5 product photos and 4 Claus TV+ stills, Daniel 4 studio photos.' }
    ],
    notYet: 'Not counted: open PR #50 (the telemetry stage show), which clashes with the redesign now on main.'
  },
  direction: [
    { id: 'daniel', issues: 7, handoffs: 11, handoffNote: '#30, #37, #39, #40, #55, #56, #49, stage-live plan, PR #45, PR #25, BRIEF-NEON', docs: '36 files · 56,918 words', docsNote: '40 files · 65,143 words with local', reviews: '9 PRs · 12 rounds', ghWords: 22955, lineBase: 42007, tokPerLineNote: '13,283 on the local re-run', tokPerWordNote: '29,853 on the local re-run', directionWords: 98562, directionWordsNote: '106,787 with local' },
    { id: 'jeremy', issues: 6, handoffs: 0, handoffNote: 'executed 9 downstream handoff PRs', docs: '4 files · 11,134 words', docsNote: '6 files · 17,985 words with PR #50', reviews: '3 PRs · 3 rounds', ghWords: 11171, lineBase: 25966, tokPerLineNote: '', tokPerWordNote: '', directionWords: 25913, directionWordsNote: '32,764 with PR #50' },
    { id: 'gretsky', issues: 2, handoffs: 2, handoffNote: 'WIP handoffs: #26 co-taste, #45 stub', docs: '0 primary', docsNote: '', reviews: '0 PRs', ghWords: 3577, lineBase: 544, tokPerLineNote: '', tokPerWordNote: '', directionWords: 7615, directionWordsNote: '' },
    { id: 'kherion', issues: 1, handoffs: 0, handoffNote: '', docs: '0', docsNote: '', reviews: '0 PRs', ghWords: 1761, lineBase: 2092, tokPerLineNote: '', tokPerWordNote: '', directionWords: 1943, directionWordsNote: '' }
  ],
  chains: [
    { name: 'Polar Observatory', from: 'Daniel: issue #2 fast-track and plan reviews (864 words)', to: 'Jeremy: PR #6 and PR #10 (376.4M tokens)', after: 'Daniel: PR #27 final pass, PR #28 desk Outside link' },
    { name: 'Wishlist Globe', from: 'Daniel + Gretsky: taste direction; Daniel: conflict merge (14e80c6)', to: 'Jeremy: PR #26 (116-min run, 142.4M tokens, 93.7% surviving)', after: '' },
    { name: 'Telemetry, honest stats', from: 'Daniel: issue #37 handoff (827 + 119 words)', to: 'Jeremy: PR #41 (7 commits, un-squashed PR recovery)', after: '' },
    { name: 'Stage Live and Candy Grams', from: 'Daniel: stage-live plan (4,233 words), issue #36, contract.js, stage-server (PR #47)', to: 'Jeremy: PR #38 live crowd, PR #44 Candy Grams', after: 'Redirected by Daniel\'s 561-word review' },
    { name: 'Grade Sled Grand Prix', from: 'Gretsky: PR #45 WIP; Daniel: 870 words inventing Collective Grade Votes and Reindeer Reins Rhythm', to: 'Jeremy: PR #52 (14 commits, 97.1% surviving)', after: '' },
    { name: 'Desk phase 3 decorations', from: 'Daniel: PR #25 style spec (4,786 words), issue #30 handoff (558 words)', to: 'Jeremy: PR #54 (15 Blender scripts, 15 models)', after: '' },
    { name: 'Claus Storefront photos', from: 'Daniel: PR #49 (4 studio photos + handoff); issue #56 handoff (1,941 words)', to: 'Jeremy: PR #51 (last 5 photos), PR #57 (4 of 5 Claus TV+ stills)', after: '' }
  ]
};
