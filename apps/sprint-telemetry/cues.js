/*
 * apps/sprint-telemetry/cues.js
 * The cue engine: where the presenter is in the show (act index, cue index within the act).
 * Pure logic, no DOM. Tested in tests/cues.test.mjs.
 *
 *   var cues = STX.createCueEngine([{ id: 'act0', cues: 4 }, ...]);
 *   cues.onChange(function (state, dir) { ... });   // dir: 1 forward, -1 back, 0 replay
 *   cues.next(); cues.prev(); cues.replay(); cues.goto(2, 0);
 *
 * Each call moves at most one cue and fires onChange synchronously, so a presenter mashing the clicker
 * produces exactly one change per real move and nothing at either end (next()/prev() return false there).
 */
(function () {
  'use strict';
  window.STX = window.STX || {};

  function createCueEngine(acts) {
    var list = (acts || []).map(function (a) {
      var n = Math.floor(Number(a && a.cues));
      return { id: String(a && a.id), cues: n >= 1 ? n : 1 };
    });
    var act = 0;
    var cue = 0;
    var listeners = [];

    function state() {
      return list.length ? { act: act, cue: cue, id: list[act].id } : null;
    }

    /* Each listener gets its own snapshot, so one listener mutating it cannot confuse the next. */
    function fire(dir) {
      listeners.slice().forEach(function (fn) { fn(state(), dir); });
    }

    function next() {
      if (!list.length) return false;
      if (cue < list[act].cues - 1) cue++;
      else if (act < list.length - 1) { act++; cue = 0; }
      else return false;
      fire(1);
      return true;
    }

    function prev() {
      if (!list.length) return false;
      if (cue > 0) cue--;
      else if (act > 0) { act--; cue = list[act].cues - 1; }
      else return false;
      fire(-1);
      return true;
    }

    function replay() {
      if (list.length) fire(0);
    }

    function goto(actIndex, cueIndex) {
      if (!list.length) return;
      var a = Math.max(0, Math.min(list.length - 1, Math.floor(Number(actIndex)) || 0));
      var c = Math.max(0, Math.min(list[a].cues - 1, Math.floor(Number(cueIndex)) || 0));
      var dir = a > act || (a === act && c > cue) ? 1 : a === act && c === cue ? 0 : -1;
      act = a;
      cue = c;
      fire(dir);
    }

    function onChange(fn) {
      listeners.push(fn);
      return function () {
        var i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      };
    }

    return { state: state, next: next, prev: prev, replay: replay, goto: goto, onChange: onChange };
  }

  window.STX.createCueEngine = createCueEngine;
})();
