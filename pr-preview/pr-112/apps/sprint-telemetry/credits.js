/*
 * apps/sprint-telemetry/credits.js
 * Pure sums for Exhibit 05 (issue #77): features outlined vs executed, and words per 1M AI tokens.
 * No DOM, no state. Classic script: registers window.__ST.credits. Tested in tools/tests/sprint-telemetry-credits.test.mjs.
 */
(function () {
  'use strict';
  var ST = window.__ST = window.__ST || { ex: {} };

  /* Each person counts once per feature on each track: outlined (idea, brief, spec, handoff) and executed (built). */
  function tally(features) {
    var out = { total: 0, outlined: {}, executed: {}, handoffs: 0 };
    (features || []).forEach(function (f) {
      out.total++;
      if (f.handoff) out.handoffs++;
      uniq(f.outlined).forEach(function (id) { out.outlined[id] = (out.outlined[id] || 0) + 1; });
      uniq(f.executed).forEach(function (id) { out.executed[id] = (out.executed[id] || 0) + 1; });
    });
    return out;
  }

  function uniq(list) {
    var seen = {};
    return (list || []).filter(function (id) { if (seen[id]) return false; seen[id] = true; return true; });
  }

  function touches(feature, id) {
    return (feature.outlined || []).indexOf(id) >= 0 || (feature.executed || []).indexOf(id) >= 0;
  }

  /* Words directing = prompt words + GitHub words + docs words. perM is null when there are no tokens to divide by. */
  function steering(rows) {
    return (rows || []).map(function (r) {
      var words = (r.promptWords || 0) + (r.githubWords || 0) + (r.docsWords || 0);
      var tokens = r.tokens || 0;
      return { id: r.id, tokens: tokens, words: words, perM: tokens > 0 ? words / tokens * 1e6 : null };
    });
  }

  function teamPerM(points) {
    var w = 0, t = 0;
    (points || []).forEach(function (p) { w += p.words || 0; t += p.tokens || 0; });
    return t > 0 ? w / t * 1e6 : 0;
  }

  ST.credits = { tally: tally, touches: touches, steering: steering, teamPerM: teamPerM };
})();
