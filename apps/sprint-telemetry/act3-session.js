/*
 * apps/sprint-telemetry/act3-session.js
 * Act III's event script: Jeramy's real Claude Code session that rebuilt the Wishlist Globe on 2026-12-06,
 * extracted once by hand from his local session log (the log itself is not shipped) and checked by
 * STX.validateAct3 (act3-check.js). Times are UTC, copied from the log. Paths are repo-relative.
 *
 * The run: the human answered the agent's one setup question at 17:06:19 UTC (asked at 17:01:21). The stopwatch
 * starts at the agent's next step and stops when `npm run check -- --app wishlist-globe` printed PASS. No human
 * message arrives in between, so humanTouches is 0.
 *
 * Counts:
 *   minutes     wall-clock minutes from startedAt to endedAt (105.4, rounded).
 *   steps       tool calls in the window: 319 by the agent + 34 by its helper agents (a data writer and the
 *               reviewer), the same basis as the tracker's longestAutonomousRun.
 *   filesEdited files the run changed in the project: `git status` at 18:46:57 lists 10 files in
 *               apps/wishlist-globe/ plus the build plan in docs/. Scratch scripts outside the project are not counted.
 * These differ from highlights.longestAutonomousRun (116 active min, 391 calls), which runs from the opening prompt
 * (16:58) to the next human message (18:58) and also counts the agent's pre-question setup and post-PASS checks.
 *
 * Honesty notes for the act (from the log):
 *   - fail: every `npm run check` in this run passed, so the failure shown is a real one the agent hit in its own
 *     browser test: a shader that would not compile ('uL' undeclared, 18:00:10). It added the missing line in
 *     earth.js, the re-run surfaced a second one ('uSnow' undeclared), it fixed that in town.js, and the 18:13 tour
 *     rendered all 12 views with no shader errors. The net::ERR_FILE_NOT_FOUND line seen in those test runs was not
 *     used: the agent judged it harmless (an asset from the unmerged Santa Tracker app) and never fixed it.
 *   - look: the agent's real looks at the app were screenshots from a headless Chromium tour (shoot.cjs), which it
 *     opened and judged. Its 18:46 try in the built-in browser did not show the app (the pane was hidden), so it
 *     is not used.
 *   - review: the reviewer helper was sent at 18:47:22; its verdict ("Ready to merge? With fixes.") arrived at
 *     18:59, after the run ended and after the human's next message. So the act may show the reviewer being sent and
 *     the final check PASS, but must not claim the reviewer approved.
 */
window.STX = window.STX || {};

STX.ACT3 = {
  source: 'Claude Code · Wishlist Globe rebuild · 2026-12-06',
  task: "go to github and work on gretzkay's handoff called wishlist globe",
  startedAt: '2026-12-06T17:06:29.570Z',
  endedAt: '2026-12-06T18:51:55.494Z',
  minutes: 105,
  steps: 353,
  filesEdited: 11,
  humanTouches: 0,
  beats: [
    {
      kind: 'task',
      t: '2026-12-06T17:06:29.570Z',
      label: "Takes Gretsky's handoff and sets up its own copy",
      lines: [
        'git worktree add --track -b app/wishlist-globe',
        'npm install --no-audit --no-fund',
        'npm run check -- --app wishlist-globe'
      ]
    },
    {
      kind: 'read',
      t: '2026-12-06T17:07:04.192Z',
      label: 'Reads the app and the core files it must obey',
      lines: [
        'apps/wishlist-globe/app.js',
        'index.html',
        'core/manifest.js',
        'core/contract.js',
        'core/noel.js',
        'tools/check.mjs'
      ]
    },
    {
      kind: 'write',
      t: '2026-12-06T17:24:01.068Z',
      label: 'Writes the globe maths from scratch',
      lines: [
        'apps/wishlist-globe/geo.js',
        'var R = 6371000;',
        'var D2R = Math.PI / 180;',
        'var KM_PER_DEG = R * D2R / 1000; // 111.19 km',
        'function hash(str) { // FNV-1a, 32 bit',
        'h = Math.imul(h, 16777619);'
      ]
    },
    {
      kind: 'fail',
      t: '2026-12-06T18:00:10.568Z',
      label: 'A shader will not compile, so it fixes its own code',
      error: "ERROR: 0:141: 'uL' : undeclared identifier",
      lines: [
        '$ node shoot.cjs shots 01-globe',
        "ERROR: 0:141: 'uL' : undeclared identifier",
        'fix earth.js: + uniform float uL;',
        "ERROR: 0:70: 'uSnow' : undeclared identifier",
        'fix town.js: + uniform float uSnow;',
        're-run 18:13: all 12 views, 0 shader errors'
      ]
    },
    {
      kind: 'look',
      t: '2026-12-06T18:13:19.437Z',
      label: 'Opens the app in a real browser and looks at it',
      lines: [
        '$ node shoot.cjs shots',
        'chromium: index.html?desk=3d#app=wishlist-globe',
        'look: shots/01-globe.png',
        'look: shots/03-cities-europe.png',
        'look: shots/05-tokyo-40km.png',
        'look: shots/06-tokyo-8km.png'
      ]
    },
    {
      kind: 'review',
      t: '2026-12-06T18:47:22.840Z',
      label: 'Sends a reviewer agent, then runs the final check',
      lines: [
        'Agent: Review Wishlist Globe rebuild',
        '$ npm run check -- --app wishlist-globe',
        'PASS'
      ]
    }
  ]
};
