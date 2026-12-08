/*
 * apps/sprint-telemetry/plaques.js
 * Museum plaques for Workshop Telemetry (issue #110). Nobody stands next to the laptop to narrate it, so each of the
 * exhibits gets a short "Why this matters" card in plain English right under its heading, with one-click "Try it"
 * chips that scroll to the real control and press it, and a few hover-to-explain terms. Every number is read live from
 * the same model the exhibits use, so the story can never disagree with the charts.
 *
 * Mounted by app.js after the exhibits are built: ST.plaques(sections, M, ctx, app).
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  /* A hoverable (and keyboard-focusable) term with a plain-English explanation. */
  function term(word, tip) {
    return '<span class="st-term" tabindex="0" data-tip="' + ST.lib.esc(tip) + '">' + word + '</span>';
  }

  function build(M) {
    var L = ST.lib;
    var B = M.baseline || { tokens: 2850 };
    var lines = M.lines || { gross: M.linesAdded, surviving: M.survivingLines, rewriteRatio: M.linesAdded / Math.max(1, M.survivingLines) };
    var E = M.engine || { total: 0, cats: {} };
    var peak = M.swarmPeak;
    var lr = M.longest;
    var burn = M.burn;
    var apps = window.NOEL ? NOEL.slots().filter(function (s) { return s.kind === 'app'; }).length : 6;
    var websites = Math.floor(M.totalTokens / (B.tokens || 2850));

    return {
      scale: {
        lead: 'A ' + term('token', 'A token is a small chunk of text, roughly three quarters of a word. It is what an AI reads and writes, and what it is billed by.') +
          ' is the unit an AI reads and writes. ' + L.int(M.totalTokens) + ' of them is not one clever prompt.',
        body: 'It is four high school students from an intro web class steering AI agents for a whole weekend, until they had built an entire operating system with ' +
          apps + ' apps on its desk. For scale: one normal ChatGPT answer is about ' + L.int(B.tokens || 2850) + ' tokens. This weekend was ' + L.int(websites) + ' of those.',
        tries: [
          { label: 'Pull back', sel: '.st-zoom-play', hint: 'and watch one website turn into ' + L.int(websites), press: true },
          { label: 'Drop them again', sel: '.st-books-replay', hint: 'the Harry Potter books, one mark per book', press: true }
        ]
      },
      sessions: {
        lead: 'Most people talk to an AI one chat at a time. Here, many chats ran side by side, like the desks in a real engineering studio.',
        body: (peak ? 'At the peak, ' + L.int(peak.agents) + ' ' + term('AI agents', 'An AI agent is an AI that can use tools and act on its own: run commands, edit files, even hire helper agents.') + ' were working at the same moment. ' : '') +
          (lr ? 'One run kept going for ' + Math.round(lr.minutes) + ' minutes and ' + L.int(lr.toolCalls) + ' steps without a human touching a key. ' : '') +
          'That is the difference between asking a chatbot a question and managing a team.',
        tries: [
          peak && { label: 'Peak swarm', sel: '[data-spot="swarm"]', hint: 'the busiest moment', press: true },
          burn && { label: 'Peak madness hour', sel: '[data-spot="burn"]', hint: 'the hour that burned the most', press: true },
          lr && { label: 'Zero-touch run', sel: '[data-spot="run"]', hint: 'the longest stretch with no human', press: true },
          { label: 'Click any bar', hint: 'to inspect that chat', plain: true }
        ]
      },
      actions: {
        lead: 'The AI did not just write text and stop. It ran commands, read files, edited code and fixed its own mistakes.',
        body: L.int(E.total) + ' autonomous actions, each one a spark on the wall' +
          (E.cats && E.cats.browser ? ', and ' + L.int(E.cats.browser) + ' of them were the AI opening a real browser to look at its own work' : '') +
          '. An action that checks the result and tries again is what makes an ' + term('agent', 'A chatbot answers once. An agent acts, looks at what happened, and keeps going until the job is done.') + ' different from a chatbot.',
        tries: [
          { label: 'Browser checks', sel: '.st-pill[data-k="browser"]', hint: 'filter to the AI inspecting its own screen', press: true },
          { label: 'Replay the weekend', sel: '.st-wall-play', hint: 'watch every action land in order', press: true }
        ]
      },
      codebase: {
        lead: L.int(lines.gross) + ' lines written to keep ' + L.int(lines.surviving) + '. That sounds wasteful. It is the opposite.',
        body: 'A ' + term('rewrite ratio', 'Lines written divided by lines still in the app. A ratio near 1 would mean every first draft was kept, which is lucky or sloppy.') +
          ' of ' + L.fixed(lines.rewriteRatio, 1) + ' means the weak drafts were thrown away and rebuilt until they were good. It is the proof of real iteration, testing and standards, not lucky one-shot output. ' +
          'In the blueprint below, every box is a file: the bigger the box, the more of it survived, and the brighter it glows, the more often it was rewritten.',
        tries: [
          { label: 'Hover the glowing boxes', sel: '.st-bp', hint: 'to see which file each one is', plain: false, press: false }
        ]
      },
      lineup: {
        lead: 'The AI did the typing. Four students did the thinking: what to build, how it should feel, what looked ugly, and what to throw away.',
        body: L.int(M.models.length) + ' AI models, four humans and ' + apps + ' apps on this desk. Direction and taste came from people, heavy compute came from the models, and neither works alone. ' +
          'That pairing is how a class of high school students shipped a whole operating system in one weekend.',
        tries: [
          { label: 'Who outlined, who shipped', sel: '.st-humans', hint: 'the four humans', press: false },
          { label: 'Steering vs compute', sel: '.st-steer', hint: 'who guided and who executed', press: false }
        ]
      }
    };
  }

  ST.plaques = function (sections, M, ctx, app) {
    var L = ST.lib;
    var copy;
    try { copy = build(M); } catch (e) { return; } // the story is a bonus: never take an exhibit down with it
    var keys = ['scale', 'sessions', 'actions', 'codebase', 'lineup'];

    keys.forEach(function (key, i) {
      var section = sections[i];
      var c = copy[key];
      if (!section || !c) return;
      var after = section.querySelector('.st-hero, .st-ex-head');
      if (!after) return;

      var plaque = document.createElement('aside');
      plaque.className = 'st-plaque';
      plaque.setAttribute('data-stop', '');
      plaque.setAttribute('aria-label', 'Why this matters');
      plaque.innerHTML =
        '<p class="st-plaque-tag"><i aria-hidden="true"></i>Why this matters</p>' +
        '<p class="st-plaque-lead">' + c.lead + '</p>' +
        '<p class="st-plaque-body">' + c.body + '</p>' +
        '<div class="st-plaque-try"><span class="st-plaque-try-k">Try it</span><div class="st-plaque-chips"></div></div>';
      after.parentNode.insertBefore(plaque, after.nextSibling);

      var chips = plaque.querySelector('.st-plaque-chips');
      c.tries.filter(Boolean).forEach(function (t) {
        var chip;
        if (t.plain) {
          chip = document.createElement('span');
          chip.className = 'st-chip is-plain';
        } else {
          chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'st-chip';
          ctx.on(chip, 'click', function () {
            var target = section.querySelector(t.sel);
            if (!target) return;
            var block = target.closest('[data-stop]') || target;
            app.glideTo(Math.max(0, app.offsetIn(block) - 72));
            if (t.press) ctx.timeout(function () { target.click(); }, ctx.env.reducedMotion ? 60 : 700);
          });
        }
        chip.innerHTML = '<b>' + L.esc(t.label) + '</b><span>' + L.esc(t.hint) + '</span>';
        chips.appendChild(chip);
      });
    });

    /* A few of the big numbers explain themselves on hover or focus. */
    function addTip(node, tip) {
      if (!node || node.classList.contains('st-term')) return;
      node.classList.add('st-term', 'st-term--block');
      node.setAttribute('tabindex', '0');
      node.setAttribute('data-tip', tip);
    }
    var root = sections[0] && sections[0].closest('.app-sprint-telemetry');
    if (root) {
      addTip(root.querySelector('.st-hero-num'), 'Tokens: the small chunks of text an AI reads and writes. This is every one the four students’ AI agents processed.');
      addTip(root.querySelector('.st-act-total'), 'Each action is one thing the AI did on its own: run a command, read a file, edit code, open a browser.');
      addTip(root.querySelector('.st-code-stats div:nth-child(4)'), 'Lines written for every line still in the app. Higher means more drafts were thrown away and redone.');
    }
  };
})();
