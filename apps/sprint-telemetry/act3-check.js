/*
 * apps/sprint-telemetry/act3-check.js
 * STX.validateAct3(script) -> string[]: the honesty check for Act III's session script (act3-session.js).
 * Returns [] when the script is fit for the stage, otherwise plain-English problems. Never throws.
 * Rules: exactly six beats in the order task, read, write, fail, look, review; every beat time inside
 * [startedAt, endedAt] and in order; zero human touches; minutes and steps are positive whole numbers;
 * no private local paths (/Users/, /private/) anywhere; each beat has 1 to 6 lines of at most 60 characters.
 */
window.STX = window.STX || {};

(function () {
  'use strict';

  var KINDS = ['task', 'read', 'write', 'fail', 'look', 'review'];
  var MAX_LINES = 6;
  var MAX_LINE_CHARS = 60;
  var PRIVATE_PATH = /\/Users\/|\/private\//;

  function isPositiveInt(n) {
    return typeof n === 'number' && isFinite(n) && Math.floor(n) === n && n > 0;
  }

  function timeOf(iso) {
    return typeof iso === 'string' ? Date.parse(iso) : NaN;
  }

  // Every string anywhere in the script, with a readable address, so a private path cannot hide in a new field.
  function eachString(value, where, fn) {
    if (typeof value === 'string') fn(value, where);
    else if (Array.isArray(value)) value.forEach(function (v, i) { eachString(v, where + '[' + i + ']', fn); });
    else if (value && typeof value === 'object') {
      Object.keys(value).forEach(function (k) { eachString(value[k], where ? where + '.' + k : k, fn); });
    }
  }

  STX.validateAct3 = function (script) {
    var out = [];
    if (!script || typeof script !== 'object' || Array.isArray(script)) return ['the script is not an object'];

    if (script.humanTouches !== 0) out.push('humanTouches must be 0 (got ' + String(script.humanTouches) + ')');
    ['minutes', 'steps', 'filesEdited'].forEach(function (key) {
      if (!isPositiveInt(script[key])) out.push(key + ' must be a positive whole number (got ' + String(script[key]) + ')');
    });
    if (typeof script.task !== 'string' || !script.task.trim()) out.push('task must be a non-empty line');

    var start = timeOf(script.startedAt);
    var end = timeOf(script.endedAt);
    var timesOk = isFinite(start) && isFinite(end);
    if (!isFinite(start)) out.push('startedAt is not an ISO time');
    if (!isFinite(end)) out.push('endedAt is not an ISO time');
    if (timesOk && end <= start) { out.push('endedAt must be after startedAt'); timesOk = false; }

    var beats = script.beats;
    if (!Array.isArray(beats)) {
      out.push('beats must be a list of ' + KINDS.length);
      beats = [];
    } else if (beats.length !== KINDS.length) {
      out.push('beats must be exactly ' + KINDS.length + ' (' + KINDS.join(', ') + '), got ' + beats.length);
    }

    var prev = -Infinity;
    beats.forEach(function (beat, i) {
      var name = 'beat ' + (i + 1);
      if (!beat || typeof beat !== 'object') { out.push(name + ' is not an object'); return; }
      if (i < KINDS.length && beat.kind !== KINDS[i]) {
        out.push(name + ' kind must be "' + KINDS[i] + '" (got "' + String(beat.kind) + '"); order is ' + KINDS.join(', '));
      }
      name += ' (' + String(beat.kind) + ')';
      if (typeof beat.label !== 'string' || !beat.label.trim()) out.push(name + ' needs a label');

      var t = timeOf(beat.t);
      if (!isFinite(t)) out.push(name + ' time is not an ISO time');
      else {
        if (timesOk && t < start) out.push(name + ' is before startedAt (outside the run)');
        if (timesOk && t > end) out.push(name + ' is after endedAt (outside the run)');
        if (t < prev) out.push(name + ' is out of order (earlier than the beat before it)');
        prev = t;
      }

      if (!Array.isArray(beat.lines) || beat.lines.length < 1 || beat.lines.length > MAX_LINES) {
        out.push(name + ' needs 1 to ' + MAX_LINES + ' lines');
      } else {
        beat.lines.forEach(function (line, j) {
          if (typeof line !== 'string') out.push(name + ' line ' + (j + 1) + ' is not text');
          else if (line.length > MAX_LINE_CHARS) out.push(name + ' line ' + (j + 1) + ' is over ' + MAX_LINE_CHARS + ' characters');
        });
      }
    });

    eachString(script, '', function (text, where) {
      if (PRIVATE_PATH.test(text)) out.push(where + ' contains a private local path; use a repo-relative path');
    });

    return out;
  };
})();
