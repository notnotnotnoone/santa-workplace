/*
 * apps/sprint-telemetry/ledger.js
 * The forensic build ledger: un-squashed git + GitHub audit figures that the telemetry tracker does not
 * export (pushed commits, surviving lines on main, stage-live and open-PR lines, direction words).
 * Source: Daniel's audit in issue #55. Everything else on the page reads live from window.SANTA_TELEMETRY.
 * Contributor ids match telemetry ids; display names come from the telemetry data.
 * Two direction-table cells are the audit's own formulas over telemetry tokens: tokens per word typed
 * (tokens / humanWordsTyped) and tokens per surviving line (tokens / audited lines). Gretsky's row was
 * recomputed with those formulas after his re-run (49ed9a2: 43,426,044 tokens, 4,625 words, 544 lines).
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
      commits: 5, commitsNote: '',
      prsMerged: 3, prsSplit: '3 main (1 closed: #45)', prsOpen: 0,
      grossAdd: 5449, grossDel: 769, grossNote: '',
      surviving: 394, survivingPct: 1.1,
      offMain: '+150 in PR #52', offMainNote: '',
      snapshotNote: '',
      ownership: ['Wishlist Globe v0.1 Alpha (PR #21, #26; 393 surviving lines)', 'Grade Sled Grand Prix v0.1 handoff (PR #45, #52; 150 surviving lines)', 'Telemetry export (PR #35)']
    }
  ],
  corrections: [
    'Un-squashing PR #26 moves 5,888 of 6,281 lines (93.7%) of apps/wishlist-globe on main from a squash commit to Jeremy (d98dbf8).',
    'Off main: 23,013 lines live on stage-live, and 12,514 lines plus 15 Blender models sit in open PRs #44, #52 and #54.',
    '23 unpushed commits (+6,646 / -3,898) sit locally on Daniel\'s app/wishlist-globe-redesign branch.'
  ],
  direction: [
    { id: 'daniel', issues: 7, handoffs: 11, handoffNote: '#30, #37, #39, #40, #55, #56, #49, stage-live plan, PR #45, PR #25, BRIEF-NEON', docs: '36 files · 56,918 words', docsNote: '40 files · 65,143 words with local', reviews: '9 PRs · 12 rounds', ghWords: 22955, tokPerLine: '5,171', tokPerLineNote: '13,283 on the local re-run', tokPerWord: '10,686', tokPerWordNote: '29,853 on the local re-run', directionWords: 98562, directionWordsNote: '106,787 with local' },
    { id: 'jeremy', issues: 6, handoffs: 0, handoffNote: 'executed 9 downstream handoff PRs', docs: '4 files · 11,134 words', docsNote: '6 files · 17,985 words with PR #50', reviews: '3 PRs · 3 rounds', ghWords: 11171, tokPerLine: '26,035', tokPerLineNote: 'snapshot before 19:12 UTC', tokPerWord: '187,398', tokPerWordNote: '', directionWords: 25913, directionWordsNote: '32,764 with PR #50' },
    { id: 'gretsky', issues: 2, handoffs: 2, handoffNote: 'WIP handoffs: #26 co-taste, #45 stub', docs: '0 primary', docsNote: '', reviews: '0 PRs', ghWords: 3577, tokPerLine: '79,827', tokPerLineNote: 'after his Dec 7 re-run', tokPerWord: '9,389', tokPerWordNote: 'after his Dec 7 re-run', directionWords: 7615, directionWordsNote: '' },
    { id: 'kherion', issues: 1, handoffs: 0, handoffNote: '', docs: '0', docsNote: '', reviews: '0 PRs', ghWords: 1761, tokPerLine: '60,366', tokPerLineNote: '', tokPerWord: '693,875', tokPerWordNote: '', directionWords: 1943, directionWordsNote: '' }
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
