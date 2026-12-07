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

    /* ---------- the humans: features outlined vs executed (issue #77) ---------- */
    /* Every app, core system, upgrade and polish pass is one feature. Each person counts once per feature on each
       track: outlined (idea, brief, spec, handoff) and executed (built, rescued, polished). Blueprint = outlined,
       solid = executed, everywhere in this exhibit. */
    var CR = ST.credits;
    var FEATS = LG.features || [];
    var TL = CR.tally(FEATS);
    function credOf(id) { return { o: TL.outlined[id] || 0, x: TL.executed[id] || 0 }; }
    function touchedBy(ids) { return FEATS.filter(function (f) { return ids.some(function (id) { return CR.touches(f, id); }); }).length; }
    var builders = (LG.builders || []).slice().sort(function (a, b) {
      var ca = credOf(M.canonId(a.id)), cb = credOf(M.canonId(b.id));
      return (cb.o + cb.x) - (ca.o + ca.x) || b.survivingPct - a.survivingPct;
    });
    function track(key) {
      var sum = builders.reduce(function (s, b) { return s + (TL[key][M.canonId(b.id)] || 0); }, 0) || 1;
      return builders.map(function (b) {
        var id = M.canonId(b.id), n = TL[key][id] || 0, pct = n / sum * 100;
        if (!n) return '';
        var label = pct >= 14 ? '<b>' + name(id) + '</b>' + n : (pct >= 2.5 ? '<b>' + n + '</b>' : '');
        return '<span class="st-track-seg' + (key === 'outlined' ? ' st-bp' : '') + (pct < 14 ? ' is-narrow' : '') + '" style="flex-grow:' + n + ';--c: var(--st-p-' + id + ')" title="' + name(id) + ': ' + n + ' ' + key + '">' + label + '</span>';
      }).join('');
    }
    var tracks =
      '<div class="st-tracks">' +
        '<span class="st-track-k"><i class="st-bp" aria-hidden="true"></i>Features outlined &amp; directed</span>' +
        '<div class="st-track st-track--out">' + track('outlined') + '</div>' +
        '<span class="st-track-k"><i aria-hidden="true"></i>Features executed &amp; shipped</span>' +
        '<div class="st-track st-track--exe">' + track('executed') + '</div>' +
      '</div>' +
      '<p class="st-track-legend">' + builders.map(function (b) {
        var id = M.canonId(b.id), c = credOf(id);
        return '<span><i class="st-dot" style="background:var(--st-p-' + id + ')"></i><b>' + name(id) + '</b>' + c.o + ' outlined · ' + c.x + ' executed</span>';
      }).join('') + '</p>';

    /* Steering: human words (typed to agents + GitHub + docs) per 1M AI tokens. Higher = more deliberate direction. */
    var steer = CR.steering(builders.map(function (b) {
      var id = M.canonId(b.id), st = M.person(id).stats || {};
      return { id: id, tokens: st.tokens || 0, promptWords: st.humanWordsTyped || 0, githubWords: st.githubWords || 0, docsWords: dirOf(id).docsWords || 0 };
    }));
    function steerOf(id) { return steer.filter(function (s) { return s.id === id; })[0] || { id: id, tokens: 0, words: 0, perM: null }; }
    function perMText(p) { return p == null ? '—' : L.int(Math.round(p)); }

    /* The audit's two efficiency formulas, run on the live telemetry so a tracker re-run updates them. */
    function perWord(id) { var st = M.person(id).stats || {}; return st.humanWordsTyped ? L.int((st.tokens || 0) / st.humanWordsTyped) : '—'; }
    function perLine(id) { var d = dirOf(id), st = M.person(id).stats || {}; return d.lineBase ? L.int((st.tokens || 0) / d.lineBase) : '—'; }
    /* Commits and PRs merged read live from the tracker when it has them; the ledger value (and its note) is the fallback. */
    function liveOf(b, key) { var st = M.person(M.canonId(b.id)).stats || {}; return st[key] != null ? { n: st[key], live: true } : { n: b[key], live: false }; }

    function humanCard(b) {
      var id = M.canonId(b.id), p = M.person(id), st = p.stats || {}, d = dirOf(id), c = credOf(id), s = steerOf(id);
      var tok = st.tokens || 0, total = TL.total || 1;
      var top = p.topModel ? M.model(p.topModel).name : '—';
      var cm = liveOf(b, 'commits'), pm = liveOf(b, 'prsMerged');
      var own = (b.ownership || []).map(function (o) { return '<li>' + L.esc(o) + '</li>'; }).join('');
      return '<article class="st-human st-human--t' + b.tier + '" style="--c: var(--st-p-' + id + ')">' +
        '<header class="st-human-head">' +
          '<div><h3 class="st-human-name">' + name(id) + '</h3><p class="st-human-handle">@' + L.esc(b.handle) + '</p></div>' +
        '</header>' +
        '<p class="st-oe"><span><b>' + c.o + '</b>Outlined</span><i aria-hidden="true">·</i><span><b>' + c.x + '</b>Executed</span></p>' +
        '<div class="st-oe-pills">' +
          '<span class="st-oe-k">Outlined</span><span class="st-bar st-bar--out"><i class="st-bp" style="width:' + (c.o / total * 100).toFixed(2) + '%"></i></span><span class="st-oe-n">' + c.o + ' of ' + TL.total + '</span>' +
          '<span class="st-oe-k">Executed</span><span class="st-bar st-bar--exe"><i style="width:' + (c.x / total * 100).toFixed(2) + '%"></i></span><span class="st-oe-n">' + c.x + ' of ' + TL.total + '</span>' +
        '</div>' +
        '<div class="st-human-cols">' +
          '<section><p class="st-kicker">Receipts</p><dl class="st-kv">' +
            '<div><dt>Surviving lines on main</dt><dd>' + L.int(b.surviving) + '<small>' + L.fixed(b.survivingPct, 1) + '% of main</small></dd></div>' +
            '<div><dt>Commits, un-squashed</dt><dd>' + L.int(cm.n) + (!cm.live && b.commitsNote ? '<small>' + L.esc(b.commitsNote) + '</small>' : '') + '</dd></div>' +
            '<div><dt>PRs merged</dt><dd>' + L.int(pm.n) + (b.prsOpen ? '<small>' + b.prsOpen + ' open</small>' : '') + '</dd></div>' +
            '<div><dt>Tokens directed</dt><dd>' + L.compact(tok, 1) + '</dd></div>' +
            '<div><dt>API value</dt><dd>' + L.usd(st.costUSD || 0, 0) + '</dd></div>' +
            '<div><dt>Active human hours</dt><dd>' + L.fixed(st.humanActiveHours || 0, 1) + '</dd></div>' +
            '<div><dt>#1 model</dt><dd>' + L.esc(top) + '</dd></div>' +
          '</dl></section>' +
          '<section><p class="st-kicker">Steering</p><dl class="st-kv">' +
            '<div><dt>Words per 1M tokens</dt><dd>' + perMText(s.perM) + '<small>higher means more steering</small></dd></div>' +
            '<div><dt>Words typed to agents</dt><dd>' + L.int(st.humanWordsTyped || 0) + '</dd></div>' +
            '<div><dt>Docs and specs</dt><dd>' + L.int(d.docsWords || 0) + ' words</dd></div>' +
            '<div><dt>GitHub words</dt><dd>' + L.int(st.githubWords || 0) + '</dd></div>' +
            '<div><dt>Compute handoffs</dt><dd>' + (d.handoffs != null ? L.int(d.handoffs) : '—') + (!d.handoffs && d.handoffNote ? '<small>' + L.esc(d.handoffNote) + '</small>' : '') + '</dd></div>' +
            '<div><dt>PR reviews</dt><dd>' + L.esc(d.reviews || '—') + '</dd></div>' +
            '<div><dt>Tokens per surviving line</dt><dd>' + perLine(id) + (d.tokPerLineNote ? '<small>' + L.esc(d.tokPerLineNote) + '</small>' : '') + '</dd></div>' +
          '</dl></section>' +
        '</div>' +
        (own ? '<div class="st-human-own"><p class="st-kicker">What shipped</p><ul>' + own + '</ul></div>' : '') +
      '</article>';
    }

    var t1 = builders.filter(function (b) { return b.tier === 1; }), t2 = builders.filter(function (b) { return b.tier !== 1; });
    var t1ids = t1.map(function (b) { return M.canonId(b.id); }), t2ids = t2.map(function (b) { return M.canonId(b.id); });
    var tier1 = t1.map(humanCard).join('');
    var tier2 = t2.map(humanCard).join('');
    function andList(arr) { return arr.length > 1 ? arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1] : arr.join(''); }
    var tierNote = '<aside class="st-tier-note">' +
      '<p class="st-kicker">How the tiers are set</p>' +
      '<p>By features outlined and executed: every app, core system, upgrade and polish pass.</p>' +
      '<p><b>Tier 1</b>, ' + andList(t1ids.map(name)) + ': ' + touchedBy(t1ids) + ' of ' + TL.total + ' features between them.</p>' +
      '<p><b>Tier 2</b>, ' + andList(t2ids.map(name)) + ': the v0.1 alpha prototypes, polish passes and co-builds, ' + andList(t2ids.map(function (id) { return touchedBy([id]); })) + ' features.</p>' +
    '</aside>';

    /* ---------- ledgers ---------- */
    var repo = LG.repo || {}, hist = M.history || {}, gh = M.github || {};
    var ledgerRows = builders.map(function (b) {
      var id = M.canonId(b.id), st = M.person(id).stats || {}, cm = liveOf(b, 'commits'), pm = liveOf(b, 'prsMerged');
      return '<tr>' +
        '<th scope="row"><i class="st-dot" style="background:var(--st-p-' + id + ')"></i>' + name(id) + '<small>@' + L.esc(b.handle) + '</small></th>' +
        '<td>' + L.int(cm.n) + (!cm.live && b.commitsNote ? '<small>' + L.esc(b.commitsNote) + '</small>' : '') + '</td>' +
        '<td>' + L.int(pm.n) + '<small>' + (pm.live ? '' : L.esc(b.prsSplit)) + (b.prsOpen ? (pm.live ? '' : ' · ') + b.prsOpen + ' open' : '') + '</small></td>' +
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

    /* ---------- who led each project ---------- */
    /* Each project counts once. Its split is the share of its code lines each person wrote; whoever wrote the most
       led it. The projects-led percentage is projects led / projects listed, the same part-of-a-whole sum as every
       share. Open pull requests are listed (striped) and counted, and a second tally counts merged work only. */
    var AP = LG.apps || null, appsBlock = '';
    if (AP && AP.list && AP.list.length) {
      var splitOf = function (lines) {
        var parts = Object.keys(lines).map(function (k) { return { id: M.canonId(k), n: lines[k] }; });
        var tot = parts.reduce(function (s, p) { return s + p.n; }, 0) || 1;
        parts.forEach(function (p) { p.pct = p.n / tot * 100; });
        parts.sort(function (x, y) { return y.n - x.n; });
        return { tot: tot, parts: parts, lead: parts[0].id };
      };
      var tally = function (list) {
        var t = {};
        list.forEach(function (x) { t[x.lead] = (t[x.lead] || 0) + 1; });
        return { t: t, ids: Object.keys(t).sort(function (x, y) { return t[y] - t[x]; }) };
      };
      var apps = AP.list.map(function (a) {
        var s = splitOf(a.lines);
        s.a = a;
        s.open = a.where === 'open';
        s.merged = s.open ? null : (a.mergedLines ? splitOf(a.mergedLines) : s);
        /* the lead rests on an open PR when the project is one, or when the open PR changes who leads it */
        s.leadIsOpen = s.open || (s.merged && s.merged.lead !== s.lead);
        return s;
      }).sort(function (x, y) { return y.tot - x.tot; });
      var led = tally(apps);
      var mergedOnly = apps.filter(function (x) { return x.merged; }).map(function (x) { return x.merged; });
      var ledMerged = tally(mergedOnly);
      var ledCards = led.ids.map(function (id) {
        return '<div class="st-led" style="--c: var(--st-p-' + id + ')">' +
          '<b>' + L.fixed(led.t[id] / apps.length * 100, 0) + '%</b>' +
          '<span><strong>' + name(id) + '</strong> led ' + led.t[id] + ' of ' + apps.length + ' projects</span>' +
        '</div>';
      }).join('');
      var mergedLine = mergedOnly.length < apps.length ?
        '<p class="st-led-merged">Merged work only (' + mergedOnly.length + ' projects): ' + ledMerged.ids.map(function (id) {
          return name(id) + ' led ' + ledMerged.t[id] + ' (' + L.fixed(ledMerged.t[id] / mergedOnly.length * 100, 0) + '%)';
        }).join(', ') + '.</p>' : '';
      var tiles = led.ids.map(function (id) {
        /* merged work first, then the striped open-PR tiles, so each person's run reads solid then striped */
        return apps.filter(function (x) { return x.lead === id; }).sort(function (x, y) { return x.leadIsOpen - y.leadIsOpen; }).map(function (x) {
          return '<i' + (x.leadIsOpen ? ' class="is-open"' : '') + ' style="--c: var(--st-p-' + id + ')" title="' + L.esc(x.a.name) + '"></i>';
        }).join('');
      }).join('');
      var rows = apps.map(function (x, k) {
        var segs = x.parts.map(function (p) {
          return '<i style="flex-basis:' + p.pct.toFixed(3) + '%;--c: var(--st-p-' + p.id + ')"></i>';
        }).join('');
        var split = x.parts.map(function (p) {
          return '<span><i class="st-dot" style="background:var(--st-p-' + p.id + ')"></i>' + name(p.id) + ' ' + L.fixed(p.pct, 1) + '%</span>';
        }).join('');
        var tag = x.open ? 'Open PR #' + x.a.pr : (x.a.openPr ? 'With open PR #' + x.a.openPr : (x.a.where === 'stage' ? 'On stage-live' : ''));
        var note = x.a.note || '';
        if (x.a.mergedLines) {
          note += (note ? ' ' : '') + 'Merged today: ' + x.merged.parts.map(function (p) { return M.person(p.id).name + ' ' + L.fixed(p.pct, 1) + '%'; }).join(', ') + '.';
        }
        return '<li class="st-app' + (x.open ? ' is-open' : '') + '" style="--c: var(--st-p-' + x.lead + ');--k:' + k + '">' +
          '<span class="st-app-name">' + L.esc(x.a.name) + (tag ? '<em class="st-app-tag">' + L.esc(tag) + '</em>' : '') + '</span>' +
          '<span class="st-app-bar">' + segs + '</span>' +
          '<span class="st-app-lead"><b>' + L.fixed(x.parts[0].pct, 1) + '%</b>' + name(x.lead) + '</span>' +
          '<span class="st-app-lines">' + L.int(x.tot) + ' lines</span>' +
          '<span class="st-app-split">' + split + '</span>' +
          (note ? '<span class="st-app-note">' + L.esc(note) + '</span>' : '') +
        '</li>';
      }).join('');
      appsBlock =
        '<div class="st-block st-apps" data-stop>' +
          '<div class="st-block-head"><div><h3 class="st-sub">Who led each project</h3><p class="st-lede">Every project counts once. Each bar is one project\'s code, split by who wrote it; whoever wrote the most of it led it. Striped means an open pull request, not merged yet.</p></div></div>' +
          '<div class="st-led-row">' + ledCards + '<div class="st-led-tiles" aria-hidden="true">' + tiles + '</div></div>' +
          mergedLine +
          '<ol class="st-app-list">' + rows + '</ol>' +
          '<p class="st-note">Code lines in each project, traced to their authors in the git history: ' + L.esc(AP.asOf || 'main') + '. Each project counts its own folder plus its own tests, tracker and build scripts; images, generated data and vendor files are left out. ' + L.esc(AP.notYet || '') + '</p>' +
        '</div>';
    }

    /* ---------- Blueprint vs Bricks: one tile per feature ---------- */
    /* Left half = who outlined and directed it (blueprint), right half = who executed and built it (solid).
       A pill lights up every tile a teammate touched; pressing it again goes back to All. */
    var ARROW = '<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6h20M15 1l6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
    var KIND = { core: 'Core system', app: 'App', upgrade: 'Upgrade' };
    function sameSet(a, b) { a = a || []; b = b || []; return a.length === b.length && a.every(function (x) { return b.indexOf(x) >= 0; }); }
    function names(ids) { return (ids || []).map(function (id) { id = M.canonId(id); return '<span style="color:var(--st-p-' + id + ')">' + name(id) + '</span>'; }).join(' + '); }
    function slices(ids, bp) { return (ids || []).map(function (id) { id = M.canonId(id); return '<i' + (bp ? ' class="st-bp"' : '') + ' data-p="' + id + '" style="--c: var(--st-p-' + id + ')"></i>'; }).join(''); }
    var openN = FEATS.filter(function (f) { return f.open; }).length;
    var wallTiles = FEATS.map(function (f, k) {
      var people = [];
      (f.outlined || []).concat(f.executed || []).forEach(function (id) { id = M.canonId(id); if (people.indexOf(id) < 0) people.push(id); });
      var solo = sameSet(f.outlined, f.executed);
      var who = solo ? names(f.outlined) : names(f.outlined) + '<span class="st-tile-arrow">' + ARROW + '<span class="st-vh"> handed to </span></span>' + names(f.executed);
      var kind = f.kind === 'polish' ? '<em class="st-tile-badge st-tile-badge--polish">Polish pass</em>' : '<em class="st-tile-kind">' + L.esc(KIND[f.kind] || '') + '</em>';
      return '<li class="st-tile' + (solo ? ' is-solo' : '') + '" data-who="' + people.join(' ') + '" style="--k:' + k + '">' +
        '<span class="st-tile-band" aria-hidden="true"><span class="st-tile-half">' + slices(f.outlined, true) + '</span><span class="st-tile-half">' + slices(f.executed, false) + '</span></span>' +
        '<span class="st-tile-name">' + L.esc(f.name) + '</span>' +
        '<span class="st-tile-who">' + who + '</span>' +
        (f.note ? '<span class="st-tile-note">' + L.esc(f.note) + '</span>' : '') +
        '<span class="st-tile-foot">' + kind +
          (f.handoff ? '<em class="st-tile-badge st-tile-badge--handoff">Handoff</em>' : '') +
          (f.open ? '<em class="st-tile-badge st-tile-badge--open">Open PR</em>' : '') +
          '<span class="st-tile-refs">' + L.esc(f.refs || '') + '</span>' +
        '</span>' +
      '</li>';
    }).join('');
    var wallSummary = '<b>' + TL.total + '</b> features · <b>' + TL.handoffs + '</b> Compute Handoffs · <b>' + openN + '</b> still in open pull requests';
    function wallCountFor(id) {
      var c = credOf(id);
      return '<b>' + name(id) + '</b>: ' + touchedBy([id]) + ' of ' + TL.total + ' features, ' + c.o + ' outlined and ' + c.x + ' executed';
    }
    var wallBlock =
      '<div class="st-block st-wall" data-stop>' +
        '<div class="st-block-head"><div><h3 class="st-sub">Blueprint vs Bricks</h3><p class="st-lede">One tile per feature. The left half is who outlined and directed it, the right half is who executed and built it. One colour is a solo ship; two colours is a baton pass. Pick a teammate to light up their footprint.</p></div></div>' +
        '<div class="st-wall-bar">' +
          '<div class="st-seg st-wall-pills" role="group" aria-label="Light up one teammate\'s features">' +
            '<button type="button" class="is-on" data-who="all" aria-pressed="true" style="--c: var(--st-ink)">All</button>' +
            builders.map(function (b) { var id = M.canonId(b.id); return '<button type="button" data-who="' + id + '" aria-pressed="false" style="--c: var(--st-p-' + id + ')"><i class="st-dot"></i>' + name(id) + '</button>'; }).join('') +
          '</div>' +
          '<span class="st-wall-key"><span><i class="st-bp" aria-hidden="true"></i>Outlined</span><span><i aria-hidden="true"></i>Executed</span></span>' +
        '</div>' +
        '<p class="st-wall-count" aria-live="polite">' + wallSummary + '</p>' +
        '<ol class="st-wall-grid">' + wallTiles + '</ol>' +
      '</div>';

    /* ---------- Steering vs Compute: human words against AI tokens, both axes linear ---------- */
    var steerPts = steer.filter(function (s) { return s.tokens > 0; });
    var teamM = CR.teamPerM(steerPts);
    var steerList = steer.map(function (s) {
      return '<li style="--c: var(--st-p-' + s.id + ')">' +
        '<span class="st-steer-who"><i class="st-dot"></i>' + name(s.id) + '</span>' +
        '<span class="st-steer-big">' + perMText(s.perM) + '</span>' +
        '<span class="st-steer-unit">words per 1M tokens</span>' +
        '<small>' + L.int(s.words) + ' words · ' + L.compact(s.tokens, 1) + ' tokens</small>' +
      '</li>';
    }).join('');
    var steerBlock =
      '<div class="st-block st-steer" data-stop>' +
        '<div class="st-block-head"><div><h3 class="st-sub">Steering vs Compute</h3><p class="st-lede">Every word a teammate wrote to direct the work (prompts to agents, specs and docs, GitHub reviews and handoffs) against the AI compute it took to build. Above the team line is high-signal steering; below it, heavy-compute execution. The studio ran on both.</p></div></div>' +
        '<div class="st-steer-plot"></div>' +
        '<ol class="st-steer-list">' + steerList + '</ol>' +
        '<p class="st-note st-steer-note">Words per 1M tokens = (words typed to agents + GitHub words + docs words) ÷ tokens × 1,000,000. Higher means more deliberate steering for each unit of compute. Team average: ' + L.int(Math.round(teamM)) + '. Both axes are linear. ' + L.esc(LG.steerNote || '') + '</p>' +
      '</div>';

    function tick(v) {
      var u = v >= 1e9 ? [1e9, 'B'] : v >= 1e6 ? [1e6, 'M'] : v >= 1e3 ? [1e3, 'K'] : [1, ''];
      return (Math.round(v / u[0] * 10) / 10) + u[1];
    }
    function niceStep(max, n) {
      var raw = max / n, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), k = raw / p;
      return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 2.5 ? 2.5 : k <= 5 ? 5 : 10) * p;
    }
    function drawSteer() {
      var host = section.querySelector('.st-steer-plot');
      if (!host) return;
      var W = Math.max(320, Math.round(host.clientWidth || 960));
      var H = Math.round(Math.min(560, Math.max(300, W * 0.46)));
      var m = { l: W < 600 ? 54 : 74, r: 20, t: 16, b: 50 };
      var pw = W - m.l - m.r, ph = H - m.t - m.b;
      var xMax = Math.max.apply(null, steerPts.map(function (p) { return p.tokens; }).concat([1])) * 1.08;
      var yMax = Math.max.apply(null, steerPts.map(function (p) { return p.words; }).concat([1])) * 1.12;
      function X(v) { return m.l + v / xMax * pw; }
      function Y(v) { return m.t + ph - v / yMax * ph; }
      var out = [];
      /* the high-signal zone: everything above the team-average line */
      if (teamM > 0) {
        var ex = xMax, ey = teamM * xMax / 1e6;
        if (ey > yMax) { ey = yMax; ex = yMax * 1e6 / teamM; }
        var zone = [[0, 0], [ex, ey]].concat(ex >= xMax ? [[xMax, yMax]] : []).concat([[0, yMax]]);
        out.push('<polygon class="st-steer-zone" points="' + zone.map(function (q) { return X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); }).join(' ') + '"/>');
      }
      var xs = niceStep(xMax, W < 600 ? 3 : 5), ys = niceStep(yMax, 4), v;
      for (v = xs; v <= xMax; v += xs) out.push('<line class="st-steer-grid" x1="' + X(v).toFixed(1) + '" y1="' + m.t + '" x2="' + X(v).toFixed(1) + '" y2="' + (m.t + ph) + '"/>');
      for (v = ys; v <= yMax; v += ys) out.push('<line class="st-steer-grid" x1="' + m.l + '" y1="' + Y(v).toFixed(1) + '" x2="' + (m.l + pw) + '" y2="' + Y(v).toFixed(1) + '"/>');
      for (v = 0; v <= xMax; v += xs) out.push('<text class="st-steer-tick" x="' + X(v).toFixed(1) + '" y="' + (m.t + ph + 20) + '" text-anchor="middle">' + tick(v) + '</text>');
      for (v = 0; v <= yMax; v += ys) out.push('<text class="st-steer-tick" x="' + (m.l - 10) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + tick(v) + '</text>');
      out.push('<path class="st-steer-axis" d="M' + m.l + ' ' + m.t + 'V' + (m.t + ph) + 'H' + (m.l + pw) + '"/>');
      out.push('<text class="st-steer-title" x="' + (m.l + pw) + '" y="' + (H - 6) + '" text-anchor="end">AI compute burned, tokens →</text>');
      out.push('<text class="st-steer-title" transform="rotate(-90)" x="' + (-(m.t + ph / 2)).toFixed(1) + '" y="14" text-anchor="middle">Human words directing →</text>');
      if (teamM > 0) {
        out.push('<line class="st-steer-avg" x1="' + X(0) + '" y1="' + Y(0) + '" x2="' + X(ex).toFixed(1) + '" y2="' + Y(ey).toFixed(1) + '"/>');
        out.push('<text class="st-steer-zlabel" x="' + (m.l + Math.min(pw * 0.46, (X(ex) - m.l) * 0.45)).toFixed(1) + '" y="' + (m.t + 18) + '">High-signal steering</text>');
        out.push('<text class="st-steer-zlabel st-steer-zlabel--low" x="' + (m.l + pw - 12) + '" y="' + (m.t + ph - 14) + '" text-anchor="end">Heavy-compute execution</text>');
        /* the line's own label rides along it, just above, so it never crosses the dashes */
        var ax = X(0) + (X(ex) - X(0)) * 0.7, ay = Y(0) + (Y(ey) - Y(0)) * 0.7, ang = Math.atan2(Y(ey) - Y(0), X(ex) - X(0)) * 180 / Math.PI;
        out.push('<text class="st-steer-avglabel" x="' + ax.toFixed(1) + '" y="' + (ay - 8).toFixed(1) + '" text-anchor="middle" transform="rotate(' + ang.toFixed(2) + ' ' + ax.toFixed(1) + ' ' + ay.toFixed(1) + ')">Team average, ' + L.int(Math.round(teamM)) + ' words per 1M tokens</text>');
      }
      /* labels sit beside their dots; any two that would touch are pushed apart, then kept inside the plot */
      var labs = steerPts.map(function (p, k) {
        var sub = perMText(p.perM) + ' words per 1M tokens';
        var w = Math.max(M.person(p.id).name.length * 9, sub.length * 6.9) + 6;
        var x = X(p.tokens), y = Y(p.words);
        var side = x + 14 + w > m.l + pw ? 'left' : 'right';
        return { p: p, k: k, x: x, y: y, ly: y, w: w, sub: sub, side: side, x0: side === 'right' ? x + 14 : x - 14 - w };
      });
      var lo = m.t + 20, hi = m.t + ph - 22, gap = 40;
      for (var it = 0; it < 60; it++) {
        var moved = false;
        for (var i = 0; i < labs.length; i++) {
          for (var j = i + 1; j < labs.length; j++) {
            var a = labs[i], b = labs[j];
            if (a.x0 + a.w < b.x0 || b.x0 + b.w < a.x0) continue;
            var dy = b.ly - a.ly;
            if (Math.abs(dy) >= gap) continue;
            var dir = dy > 0 || (dy === 0 && a.y <= b.y) ? 1 : -1, push = (gap - Math.abs(dy)) / 2 + 0.5;
            a.ly -= push * dir; b.ly += push * dir; moved = true;
          }
        }
        labs.forEach(function (l) { l.ly = Math.min(hi, Math.max(lo, l.ly)); });
        if (!moved) break;
      }
      labs.forEach(function (l) {
        var tx = l.side === 'right' ? l.x0 : l.x0 + l.w, anchor = l.side === 'right' ? 'start' : 'end';
        var lead = Math.abs(l.ly - l.y) > 8 ? '<line class="st-steer-lead" x1="' + l.x.toFixed(1) + '" y1="' + l.y.toFixed(1) + '" x2="' + (l.side === 'right' ? l.x0 - 3 : l.x0 + l.w + 3).toFixed(1) + '" y2="' + l.ly.toFixed(1) + '"/>' : '';
        out.push('<g class="st-steer-pt" style="--c: var(--st-p-' + l.p.id + ');--k:' + l.k + '">' + lead +
          '<circle class="st-steer-halo" cx="' + l.x.toFixed(1) + '" cy="' + l.y.toFixed(1) + '" r="15"/>' +
          '<circle class="st-steer-dot" cx="' + l.x.toFixed(1) + '" cy="' + l.y.toFixed(1) + '" r="7"/>' +
          '<text class="st-steer-name" x="' + tx.toFixed(1) + '" y="' + (l.ly - 3).toFixed(1) + '" text-anchor="' + anchor + '">' + name(l.p.id) + '</text>' +
          '<text class="st-steer-sub" x="' + tx.toFixed(1) + '" y="' + (l.ly + 14).toFixed(1) + '" text-anchor="' + anchor + '">' + l.sub + '</text>' +
        '</g>');
      });
      var label = 'Steering vs Compute map. ' + steer.map(function (s) { return M.person(s.id).name + ': ' + perMText(s.perM) + ' words per 1M tokens'; }).join('; ') + '.';
      host.innerHTML = '<svg class="st-steer-svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + L.esc(label) + '">' + out.join('') + '</svg>';
    }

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
        '<div class="st-block-head"><div><h3 class="st-sub">Who outlined it, and who shipped it</h3><p class="st-lede">Every app, core system, upgrade and polish pass counts as one feature: ' + TL.total + ' in all. The top track is who brainstormed, specced or handed each one off; the bottom track is who built, rescued or polished it. ' + TL.handoffs + ' of them were Compute Handoffs, one teammate\'s blueprint built by another.</p></div></div>' +
        tracks +
        '<p class="st-note st-track-note">Each track splits its own credits. A feature outlined by two people gives each of them one, so a track can hold more credits than features.</p>' +
        '<p class="st-tier-label"><span>Core architects and builders</span><em>' + touchedBy(t1ids) + ' of ' + TL.total + ' features outlined or executed between them</em></p>' +
        '<div class="st-tier1">' + tier1 + '</div>' +
        '<p class="st-tier-label"><span>v0.1 Alpha prototype contributors</span></p>' +
        '<div class="st-tier2">' + tier2 + tierNote + '</div>' +
      '</div>' +
      wallBlock +
      steerBlock +
      appsBlock +
      '<div class="st-block st-ledger" data-stop>' +
        '<div class="st-block-head"><div><h3 class="st-sub">The build ledger</h3><p class="st-lede">Un-squashed git and GitHub: <b>' + L.int(hist.commitsCounted || repo.uniqueCommits) + '</b> unique commits across <b>' + L.int(gh.prsTotal || repo.prs) + '</b> pull requests, ' + L.int(gh.prsMerged != null ? gh.prsMerged : repo.mergedMain + repo.mergedStage) + ' merged; ' + L.int(hist.squashCopiesDropped != null ? hist.squashCopiesDropped : repo.squashDuplicatesDropped) + ' squash duplicates dropped' + (repo.localUnpushed ? ', plus ' + L.int(repo.localUnpushed) + ' local commits not yet pushed' : '') + '.</p></div></div>' +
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
    section.querySelectorAll('.st-roster, .st-humans, .st-steer, .st-apps').forEach(function (n) { io.observe(n); });
    drawSteer();
    ctx.onResize(drawSteer);
    /* the wall is tall, so it wakes as soon as its first row shows */
    var ioWall = new IntersectionObserver(function (en) {
      en.forEach(function (e) { if (e.isIntersecting) e.target.classList.add('is-in'); });
    }, { root: app.scroller, threshold: 0.04 });
    section.querySelectorAll('.st-wall').forEach(function (n) { ioWall.observe(n); });
    ctx.cleanup(function () { io.disconnect(); ioWall.disconnect(); });

    /* the wall's teammate filter */
    var wall = section.querySelector('.st-wall');
    if (wall) {
      var tileEls = wall.querySelectorAll('.st-tile'), sliceEls = wall.querySelectorAll('.st-tile-half i');
      var pillEls = wall.querySelectorAll('.st-wall-pills button'), countEl = wall.querySelector('.st-wall-count');
      var activeWho = 'all';
      var setWho = function (who) {
        activeWho = who;
        var all = who === 'all';
        wall.classList.toggle('is-filtered', !all);
        wall.style.setProperty('--lit', all ? 'var(--st-ink)' : 'var(--st-p-' + who + ')');
        tileEls.forEach(function (t) { t.classList.toggle('is-lit', !all && (' ' + t.dataset.who + ' ').indexOf(' ' + who + ' ') >= 0); });
        sliceEls.forEach(function (s) { s.classList.toggle('is-me', !all && s.dataset.p === who); });
        pillEls.forEach(function (p) { var on = p.dataset.who === who; p.classList.toggle('is-on', on); p.setAttribute('aria-pressed', String(on)); });
        countEl.innerHTML = all ? wallSummary : wallCountFor(who);
      };
      ctx.on(wall.querySelector('.st-wall-pills'), 'click', function (e) {
        var btn = e.target.closest('button[data-who]');
        if (!btn) return;
        setWho(btn.dataset.who === activeWho ? 'all' : btn.dataset.who);
      });
    }
    return null;
  };
})();
