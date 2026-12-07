/*
 * apps/sprint-telemetry/ex5-lineup.js
 * Exhibit 05, The Lineup: the AI models ranked by real share, the four humans sized by what they
 * actually shipped, the forensic build ledger, and the direction ledger with its compute chains.
 * Token, cost, hour and word figures read live from telemetry; git/GitHub audit receipts come from ledger.js.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  ST.ex.lineup = function (section, ctx, M, app) {
    var L = ST.lib;
    var LG = M.ledger || { builders: [], direction: [], chains: [], corrections: [], repo: {} };
    var models = M.models.slice();
    var mvp = models[0];
    var maxTok = mvp ? mvp.tokens : 1;

    function name(id) { return L.esc(M.person(id).name); }
    function dirOf(id) { return (LG.direction || []).filter(function (d) { return M.canonId(d.id) === id; })[0] || {}; }

    /* ---------- AI roster ---------- */
    var mvpCard = mvp ? (
      '<article class="st-mvp">' +
        '<div class="st-mvp-rank">#1 <span>MVP</span></div>' +
        '<div class="st-mvp-main">' +
          '<p class="st-kicker">' + L.esc(mvp.providerName) + '</p>' +
          '<h3 class="st-mvp-name">' + L.esc(mvp.name) + '</h3>' +
          '<div class="st-mvp-share"><b>' + L.fixed(mvp.share, 1) + '%</b><span>of every token in the sprint</span></div>' +
          '<div class="st-bar"><i style="width:' + mvp.share.toFixed(2) + '%"></i></div>' +
        '</div>' +
        '<dl class="st-mvp-dl">' +
          '<div><dt>Tokens</dt><dd>' + L.compact(mvp.tokens, 1) + '</dd></div>' +
          '<div><dt>API value</dt><dd>' + L.usd(mvp.cost, 0) + '</dd></div>' +
          '<div><dt>File edits</dt><dd>' + L.int(mvp.fileEdits) + '</dd></div>' +
          '<div><dt>AI hours</dt><dd>' + L.fixed(mvp.hours, 1) + '</dd></div>' +
          '<div><dt>Chats</dt><dd>' + L.int(mvp.sessions) + '</dd></div>' +
        '</dl>' +
      '</article>') : '';
    var rosterRows = models.slice(1).map(function (m) {
      var pct = m.tokens / maxTok * 100;
      return '<div class="st-ros-row">' +
        '<span class="st-ros-rank">#' + m.rank + '</span>' +
        '<span class="st-ros-name"><i class="st-dot" style="background:var(--st-' + m.slot + ')"></i>' + L.esc(m.name) + '<em>' + L.esc(m.providerName) + '</em></span>' +
        '<span class="st-ros-bar"><i style="width:' + Math.max(0.15, pct).toFixed(3) + '%;background:var(--st-' + m.slot + ')"></i></span>' +
        '<span class="st-ros-num">' + L.fixed(m.share, 1) + '%</span>' +
        '<span class="st-ros-num">' + L.compact(m.tokens, 1) + '</span>' +
        '<span class="st-ros-num">' + L.usd(m.cost, 0) + '</span>' +
        '<span class="st-ros-num">' + L.int(m.fileEdits) + '</span>' +
      '</div>';
    }).join('');

    /* ---------- the humans ---------- */
    var builders = (LG.builders || []).slice().sort(function (a, b) { return b.survivingPct - a.survivingPct; });
    var shareBar = builders.map(function (b) {
      var id = M.canonId(b.id);
      return '<div class="st-share-seg st-share-seg--t' + b.tier + '" style="flex-basis:' + b.survivingPct + '%;--c: var(--st-p-' + id + ')"><span><b>' + name(id) + '</b> ' + L.fixed(b.survivingPct, 1) + '%</span></div>';
    }).join('');

    /* The audit's two efficiency formulas, run on the live telemetry so a tracker re-run updates them. */
    function perWord(id) { var st = M.person(id).stats || {}; return st.humanWordsTyped ? L.int((st.tokens || 0) / st.humanWordsTyped) : '—'; }
    function perLine(id) { var d = dirOf(id), st = M.person(id).stats || {}; return d.lineBase ? L.int((st.tokens || 0) / d.lineBase) : '—'; }

    function humanCard(b) {
      var id = M.canonId(b.id), p = M.person(id), st = p.stats || {}, d = dirOf(id);
      var tok = st.tokens || 0;
      var top = p.topModel ? M.model(p.topModel).name : '—';
      var tier1 = b.tier === 1;
      var own = (b.ownership || []).map(function (o) { return '<li>' + L.esc(o) + '</li>'; }).join('');
      return '<article class="st-human st-human--t' + b.tier + '" style="--c: var(--st-p-' + id + ')">' +
        '<header class="st-human-head">' +
          '<div><h3 class="st-human-name">' + name(id) + '</h3><p class="st-human-handle">@' + L.esc(b.handle) + '</p></div>' +
          '<div class="st-human-share"><b>' + L.fixed(b.survivingPct, 1) + '%</b><span>of surviving code on main</span></div>' +
        '</header>' +
        '<div class="st-bar st-bar--human"><i style="width:' + b.survivingPct + '%"></i></div>' +
        '<div class="st-human-cols">' +
          '<section><p class="st-kicker">Output and scale</p><dl class="st-kv">' +
            '<div><dt>Surviving lines</dt><dd>' + L.int(b.surviving) + '</dd></div>' +
            '<div><dt>Commits, un-squashed</dt><dd>' + L.int(b.commits) + (b.commitsNote ? '<small>' + L.esc(b.commitsNote) + '</small>' : '') + '</dd></div>' +
            '<div><dt>PRs merged</dt><dd>' + L.int(b.prsMerged) + (b.prsOpen ? '<small>' + b.prsOpen + ' open</small>' : '') + '</dd></div>' +
            '<div><dt>Tokens directed</dt><dd>' + L.compact(tok, 1) + '</dd></div>' +
            '<div><dt>API value</dt><dd>' + L.usd(st.costUSD || 0, 0) + '</dd></div>' +
            '<div><dt>Active human hours</dt><dd>' + L.fixed(st.humanActiveHours || 0, 1) + '</dd></div>' +
            '<div><dt>#1 model</dt><dd>' + L.esc(top) + '</dd></div>' +
          '</dl></section>' +
          '<section><p class="st-kicker">Efficiency and steering</p><dl class="st-kv">' +
            '<div><dt>Tokens per surviving line</dt><dd>' + perLine(id) + (d.tokPerLineNote ? '<small>' + L.esc(d.tokPerLineNote) + '</small>' : '') + '</dd></div>' +
            '<div><dt>Tokens per PR merged</dt><dd>' + (b.prsMerged ? L.compact(tok / b.prsMerged, 1) : '—') + '</dd></div>' +
            '<div><dt>Words typed to agents</dt><dd>' + L.int(st.humanWordsTyped || 0) + '</dd></div>' +
            '<div><dt>Tokens per word typed</dt><dd>' + perWord(id) + '</dd></div>' +
            '<div><dt>Direction words</dt><dd>' + (d.directionWords ? L.int(d.directionWords) : '—') + (d.directionWordsNote ? '<small>' + L.esc(d.directionWordsNote) + '</small>' : '') + '</dd></div>' +
            '<div><dt>Compute handoffs</dt><dd>' + (d.handoffs != null ? L.int(d.handoffs) : '—') + '</dd></div>' +
            '<div><dt>PR reviews</dt><dd>' + L.esc(d.reviews || '—') + '</dd></div>' +
          '</dl></section>' +
        '</div>' +
        (own ? '<div class="st-human-own"><p class="st-kicker">What shipped</p><ul>' + own + '</ul></div>' : '') +
      '</article>';
    }

    var t1 = builders.filter(function (b) { return b.tier === 1; }), t2 = builders.filter(function (b) { return b.tier !== 1; });
    var tier1 = t1.map(humanCard).join('');
    var tier2 = t2.map(humanCard).join('');
    function andList(arr) { return arr.length > 1 ? arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1] : arr.join(''); }
    var repo0 = LG.repo || {};
    var tierNote = '<aside class="st-tier-note">' +
      '<p class="st-kicker">How the tiers are set</p>' +
      '<p>By surviving code on main, from the un-squashed audit.</p>' +
      '<p><b>Tier 1</b>, ' + andList(t1.map(function (b) { return name(M.canonId(b.id)); })) + ': ' + L.fixed(repo0.coreShareMain || 0, 1) + '% of main between them' + (repo0.coreShareStage ? ', and ' + L.esc(repo0.coreShareStage) + ' of stage-live and open PRs' : '') + '.</p>' +
      '<p><b>Tier 2</b>, ' + andList(t2.map(function (b) { return name(M.canonId(b.id)); })) + ': the v0.1 alpha prototypes, ' + andList(t2.map(function (b) { return L.fixed(b.survivingPct, 1) + '%'; })) + '.</p>' +
    '</aside>';

    /* ---------- ledgers ---------- */
    var repo = LG.repo || {};
    var ledgerRows = builders.map(function (b) {
      var id = M.canonId(b.id), st = M.person(id).stats || {};
      return '<tr>' +
        '<th scope="row"><i class="st-dot" style="background:var(--st-p-' + id + ')"></i>' + name(id) + '<small>@' + L.esc(b.handle) + '</small></th>' +
        '<td>' + L.int(b.commits) + (b.commitsNote ? '<small>' + L.esc(b.commitsNote) + '</small>' : '') + '</td>' +
        '<td>' + L.int(b.prsMerged) + '<small>' + L.esc(b.prsSplit) + (b.prsOpen ? ' · ' + b.prsOpen + ' open' : '') + '</small></td>' +
        '<td>+' + L.int(b.grossAdd) + ' / -' + L.int(b.grossDel) + (b.grossNote ? '<small>' + L.esc(b.grossNote) + '</small>' : '') + '</td>' +
        '<td><b>' + L.int(b.surviving) + '</b><small>' + L.fixed(b.survivingPct, 1) + '% of main</small></td>' +
        '<td>' + L.esc(b.offMain) + (b.offMainNote ? '<small>' + L.esc(b.offMainNote) + '</small>' : '') + '</td>' +
        '<td>' + L.compact(st.tokens || 0, 1) + ' · ' + L.usd(st.costUSD || 0) + '<small>' + L.fixed(st.agentComputeHours || 0, 2) + 'h agent · ' + L.fixed(st.humanActiveHours || 0, 2) + 'h human' + (b.snapshotNote ? ' · ' + L.esc(b.snapshotNote) : '') + '</small></td>' +
      '</tr>';
    }).join('');
    var dirRows = (LG.direction || []).map(function (d) {
      var id = M.canonId(d.id);
      return '<tr>' +
        '<th scope="row"><i class="st-dot" style="background:var(--st-p-' + id + ')"></i>' + name(id) + '</th>' +
        '<td>' + L.int(d.issues) + '</td>' +
        '<td>' + L.int(d.handoffs) + (d.handoffNote ? '<small>' + L.esc(d.handoffNote) + '</small>' : '') + '</td>' +
        '<td>' + L.esc(d.docs) + (d.docsNote ? '<small>' + L.esc(d.docsNote) + '</small>' : '') + '</td>' +
        '<td>' + L.esc(d.reviews) + '<small>' + L.int(d.ghWords) + ' GitHub words</small></td>' +
        '<td>' + perLine(id) + (d.tokPerLineNote ? '<small>' + L.esc(d.tokPerLineNote) + '</small>' : '') + '</td>' +
        '<td>' + perWord(id) + (d.tokPerWordNote ? '<small>' + L.esc(d.tokPerWordNote) + '</small>' : '') + '</td>' +
        '<td><b>' + L.int(d.directionWords) + '</b>' + (d.directionWordsNote ? '<small>' + L.esc(d.directionWordsNote) + '</small>' : '') + '</td>' +
      '</tr>';
    }).join('');
    var chains = (LG.chains || []).map(function (c) {
      return '<li class="st-chain">' +
        '<p class="st-chain-name">' + L.esc(c.name) + '</p>' +
        '<div class="st-chain-flow">' +
          '<span class="st-chain-step st-chain-step--dir">' + L.esc(c.from) + '</span>' +
          '<svg class="st-chain-arrow" viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6h20M15 1l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>' +
          '<span class="st-chain-step st-chain-step--build">' + L.esc(c.to) + '</span>' +
          (c.after ? '<svg class="st-chain-arrow" viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6h20M15 1l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><span class="st-chain-step st-chain-step--dir">' + L.esc(c.after) + '</span>' : '') +
        '</div>' +
      '</li>';
    }).join('');

    var dTotal = (LG.direction || []).filter(function (d) { return M.canonId(d.id) === 'daniel'; })[0];

    section.innerHTML =
      '<header class="st-ex-head">' +
        '<p class="st-eyebrow">05 · The Lineup</p>' +
        '<h2 class="st-h">The starting lineup, <em>and the four humans</em> who ran it</h2>' +
        '<p class="st-lede">' + L.int(models.length) + ' AI models did the typing. Four students decided what to build, steered every chat, and shipped it.</p>' +
      '</header>' +
      '<div class="st-roster" data-stop>' +
        mvpCard +
        '<div class="st-ros">' +
          '<div class="st-ros-row st-ros-head"><span></span><span>Model</span><span>Share of tokens, linear</span><span>Share</span><span>Tokens</span><span>API value</span><span>File edits</span></div>' +
          rosterRows +
        '</div>' +
      '</div>' +
      '<div class="st-block st-humans" data-stop>' +
        '<div class="st-block-head"><div><h3 class="st-sub">What shipped, and who built it</h3><p class="st-lede">Each name gets the room its work takes up. Share of surviving code on main, from the un-squashed git audit.</p></div></div>' +
        '<div class="st-share">' + shareBar + '</div>' +
        '<p class="st-tier-label"><span>Core architects and builders</span><em>' + L.fixed(repo.coreShareMain || 0, 1) + '% of surviving main · ' + L.esc(repo.coreShareStage || '') + ' of stage-live and open PRs</em></p>' +
        '<div class="st-tier1">' + tier1 + '</div>' +
        '<p class="st-tier-label"><span>v0.1 Alpha prototype contributors</span></p>' +
        '<div class="st-tier2">' + tier2 + tierNote + '</div>' +
      '</div>' +
      '<div class="st-block st-ledger" data-stop>' +
        '<div class="st-block-head"><div><h3 class="st-sub">The build ledger</h3><p class="st-lede">Un-squashed git and GitHub audit: <b>' + L.int(repo.uniqueCommits) + '</b> unique commits across <b>' + L.int(repo.prs) + '</b> pull requests (' + repo.mergedMain + ' merged to main, ' + repo.mergedStage + ' to stage-live, ' + repo.open + ' open, ' + repo.closed + ' closed), ' + L.int(repo.squashDuplicatesDropped) + ' squash duplicates dropped, plus ' + L.int(repo.localUnpushed) + ' local commits not yet pushed.</p></div></div>' +
        '<div class="st-table-wrap"><table class="st-table">' +
          '<thead><tr><th>Builder</th><th>Pushed commits</th><th>PRs merged</th><th>Gross lines</th><th>Surviving on main</th><th>stage-live and open PRs</th><th>Telemetry snapshot</th></tr></thead>' +
          '<tbody>' + ledgerRows + '</tbody>' +
        '</table></div>' +
        '<ul class="st-corrections">' + (LG.corrections || []).map(function (c) { return '<li>' + L.esc(c) + '</li>'; }).join('') + '</ul>' +
      '</div>' +
      '<div class="st-block st-direction" data-stop>' +
        '<div class="st-block-head"><div><h3 class="st-sub">Direction, handoffs and steering</h3><p class="st-lede">Code commits are half the build. Specs, Compute Handoffs, reviews and architecture are the other half' + (dTotal ? ': ' + name('daniel') + ' wrote ' + L.int(dTotal.directionWords) + ' words of direction and packaged ' + L.int(dTotal.handoffs) + ' Compute Handoffs' : '') + '. Lower tokens per line means tighter steering and less throwaway work.</p></div></div>' +
        '<div class="st-table-wrap"><table class="st-table st-table--dir">' +
          '<thead><tr><th>Teammate</th><th>Issues opened</th><th>Compute handoffs</th><th>Repo docs</th><th>PRs reviewed</th><th>Tokens per surviving line</th><th>Tokens per word typed</th><th>Direction words</th></tr></thead>' +
          '<tbody>' + dirRows + '</tbody>' +
        '</table></div>' +
        '<p class="st-kicker st-chains-head">Directed by ' + name('daniel') + ', built with ' + name('jeremy') + '\'s heavy compute</p>' +
        '<ol class="st-chains">' + chains + '</ol>' +
        '<p class="st-note st-ledger-src">Audit receipts: ' + L.esc(LG.asOf || '') + '. Tokens, costs, hours and words: live telemetry.</p>' +
      '</div>';

    /* grow the bars when they first come into view */
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (e) { if (e.isIntersecting) e.target.classList.add('is-in'); });
    }, { root: app.scroller, threshold: 0.25 });
    section.querySelectorAll('.st-roster, .st-humans').forEach(function (n) { io.observe(n); });
    ctx.cleanup(function () { io.disconnect(); });
    return null;
  };
})();
