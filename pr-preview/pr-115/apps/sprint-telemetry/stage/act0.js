/*
 * apps/sprint-telemetry/act0.js
 * Act 0, "One Normal Prompt": the show's opening. Three cues:
 *
 *   0  A clean chat window rises onto the cream stage and Daniel's real prompt types itself into the message field,
 *      verbatim, typo kept ("qeustions" gets a spell-check squiggle once it is fully typed). It sends: the words
 *      lift into a message bubble and three dots wait for the answer.
 *   1  The answer: the window opens up and the real page ChatGPT Free returned renders live in a sandboxed preview
 *      (STX.BASELINE.html, its snow and countdown running), then a receipt stamp lands on it: "~2,850 TOKENS"
 *      (show.baseline.tokens). That number is Act I's divisor.
 *   2  The hold: the whole chat compresses into one small ink square with a gold glow, alone at the exact centre of
 *      the stage, and stays perfectly still until the next click (stage-live's crowd-guessing pause). Act I starts
 *      from this square: SQUARE_PX stage pixels, centred on the stage.
 *
 * Everything is DOM on a 1280 x 800 artboard (board units = px at 1280 x 800), scaled to fit the stage, so it lays
 * out at any size or aspect. No canvas drawing. enter(cue, dir) plays the cue from the previous cue's settled pose;
 * dir -1 and reduced motion jump straight to the settled pose.
 *
 * The preview iframe is sandbox="allow-scripts" with no same-origin access, never takes clicks or focus (so the
 * presenter's clicker keeps driving the show), and is hidden whenever it is off screen.
 */
(function () {
  'use strict';

  var STX = window.STX = window.STX || {};
  STX.acts = STX.acts || {};

  var BOARD_W = 1280;
  var BOARD_H = 800;
  var WIN = [{ w: 980, h: 390 }, { w: 1140, h: 740 }]; // the chat window on cue 0 and cue 1, board units
  var TYPING = { h: 440, field: 146 };                  // taller while the two-line message is being typed
  var FIELD_REST = 96;                                  // the empty message field, one line tall
  var RADIUS = 26;                                      // window corner, board units
  var SQUARE_PX = 14;                                   // the held square, stage pixels (Act I inherits it)
  var SQUARE_RADIUS_PX = 3;
  var STAMP = { x: 318, y: 238, rot: -7 };              // stamp centre from the board centre, board units
  var TYPO = 'qeustions';                               // marked with a squiggle, never corrected

  /* ------------------------------------------------------------------ pure helpers (tested in node) */

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* show.baseline.tokens -> '~2,850 TOKENS'; missing -> '~— TOKENS'. */
  function fmtStamp(show) {
    var t = show && show.baseline ? show.baseline.tokens : null;
    return '~' + (isNum(t) ? Math.round(t).toLocaleString('en-US') : '—') + ' TOKENS';
  }

  /*
   * When each character lands, in seconds from the first keystroke: a steady human rhythm with a little fixed
   * unevenness (the same on every replay), a breath after each space and a longer one after the comma.
   */
  function typingTimes(text) {
    var times = [];
    var t = 0;
    var s = String(text || '');
    for (var i = 0; i < s.length; i++) {
      times.push(t);
      var jitter = ((i * 9301 + 49297) % 233280) / 233280;
      var c = s.charAt(i);
      t += 0.036 + jitter * 0.026 + (c === ' ' ? 0.05 : 0) + (c === ',' ? 0.2 : 0);
    }
    return { times: times, total: s.length ? t : 0 };
  }

  /* The first n characters as HTML; the typo word gets its squiggle once it is complete. */
  function typedHtml(text, n, typo) {
    var shown = String(text).slice(0, Math.max(0, n));
    var i = typo ? String(text).indexOf(typo) : -1;
    if (i < 0 || shown.length < i + typo.length) return esc(shown);
    return esc(shown.slice(0, i)) + '<span class="a0-typo">' + esc(typo) + '</span>' + esc(shown.slice(i + typo.length));
  }

  /* Artboard -> stage scale: the whole 1280 x 800 board always fits. */
  function boardScale(w, h) {
    var s = Math.min(w / BOARD_W, h / BOARD_H);
    return isNum(s) && s > 0 ? s : 0.01;
  }

  /* ------------------------------------------------------------------ the act */

  var SEND_SVG =
    '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" focusable="false">' +
    '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.4" ' +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function mount(layer, api) {
    var gsap = api.gsap || null;
    var ctx = api.ctx;
    var show = api.show;
    var ascii = api.ascii;
    var sfx = api.sfx;
    var reduced = !!(ctx && ctx.env && ctx.env.reducedMotion);
    var base = STX.BASELINE || {};
    var prompt = typeof base.prompt === 'string' ? base.prompt : '';
    var pageHtml = typeof base.html === 'string' ? base.html : '';

    layer.innerHTML =
      '<div class="a0-board">' +
        '<div class="a0-win">' +
          '<div class="a0-shade"></div>' +
          '<div class="a0-face">' +
            '<div class="a0-content">' +
              '<div class="a0-bar"><span class="a0-lights"><i></i><i></i><i></i></span>' +
                '<span class="a0-source">ChatGPT Free</span></div>' +
              '<div class="a0-bubble">' + esc(prompt) + '</div>' +
              '<div class="a0-thinking" aria-hidden="true"><i></i><i></i><i></i></div>' +
              '<div class="a0-preview"><div class="a0-page"></div></div>' +
              '<div class="a0-composer"><div class="a0-field">' +
                '<span class="a0-text"><span class="a0-typed"></span><span class="a0-caret"></span></span>' +
                '<span class="a0-send">' + SEND_SVG + '</span>' +
              '</div></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="a0-stamp"><div class="a0-stamp-ink">' + esc(fmtStamp(show)) + '</div></div>' +
      '</div>' +
      '<div class="a0-square"><div class="a0-glow"></div></div>';

    function q(sel) { return layer.querySelector(sel); }
    var win = q('.a0-win');
    var shade = q('.a0-shade');
    var face = q('.a0-face');
    var content = q('.a0-content');
    var bubble = q('.a0-bubble');
    var thinking = q('.a0-thinking');
    var preview = q('.a0-preview');
    var page = q('.a0-page');
    var composer = q('.a0-composer');
    var field = q('.a0-field');
    var text = q('.a0-text');
    var typed = q('.a0-typed');
    var send = q('.a0-send');
    var stamp = q('.a0-stamp');
    var square = q('.a0-square');
    var glow = q('.a0-glow');
    var MINE = [win, shade, face, content, bubble, thinking, preview, composer, field, text, send, stamp, square, glow];

    var W = 0;
    var H = 0;
    var s = 1;
    var cueNow = 0;

    /* -------------------------------------------- setting styles (GSAP when present, a plain fallback if not) */

    var XF = ['x', 'y', 'xPercent', 'yPercent', 'scale', 'rotation'];
    function put(el, props) {
      if (gsap) { gsap.set(el, props); return; }
      var t = el.__a0xf || (el.__a0xf = { x: 0, y: 0, xPercent: 0, yPercent: 0, scale: 1, rotation: 0 });
      var moved = false;
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (XF.indexOf(k) >= 0) { t[k] = v; moved = true; return; }
        el.style[k] = typeof v === 'number' && /^(width|height|borderRadius)$/.test(k) ? v + 'px' : v;
      });
      if (moved) {
        el.style.transform = 'translate(' + t.xPercent + '%,' + t.yPercent + '%) translate(' + t.x + 'px,' + t.y +
          'px) rotate(' + t.rotation + 'deg) scale(' + t.scale + ')';
      }
    }
    function killMine() { if (gsap) gsap.killTweensOf(MINE); }
    function token(name) { return ctx && typeof ctx.token === 'function' ? ctx.token(name) : ''; }

    /* -------------------------------------------- the ChatGPT page (built once, hidden when off screen) */

    var frame = null;
    if (pageHtml) {
      frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.setAttribute('tabindex', '-1');
      frame.setAttribute('title', 'The page ChatGPT Free wrote for the prompt');
      frame.style.display = 'none';
      frame.srcdoc = pageHtml;
      page.appendChild(frame);
    }
    function showPage(on) { if (frame) frame.style.display = on ? '' : 'none'; }

    function setTyped(n) { typed.innerHTML = typedHtml(prompt, n, TYPO); }

    /* -------------------------------------------- stage geometry (stage px, from the top-left) */

    function stampPoint() { return { x: W / 2 + STAMP.x * s, y: H / 2 + STAMP.y * s }; }
    function dimFor(cue) {
      if (!ascii || typeof ascii.dim !== 'function') return;
      if (cue >= 2 || !W) { ascii.dim([]); return; }
      var w = WIN[cue].w * s;
      var h = (cue === 0 ? TYPING.h : WIN[cue].h) * s;
      var pad = 18 * s;
      ascii.dim([{ x: W / 2 - w / 2 - pad, y: H / 2 - h / 2 - pad, w: w + pad * 2, h: h + pad * 2 }]);
    }
    function mode(name) { if (ascii && typeof ascii.setMode === 'function') ascii.setMode(name); }

    /* -------------------------------------------- settled poses */

    function pose(cue) {
      killMine();
      var w = WIN[Math.min(cue, 1)];
      var held = cue >= 2;
      put(win, { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 1, opacity: held ? 0 : 1,
        visibility: held ? 'hidden' : 'visible', width: w.w, height: w.h, borderRadius: RADIUS });
      put(shade, { opacity: 1 });
      put(face, { backgroundColor: token('--stx-cream') });
      put(content, { opacity: 1 });
      put(bubble, { opacity: 1, x: 0, y: 0, scale: 1 });
      put(thinking, { opacity: cue === 0 ? 1 : 0 });
      put(composer, { opacity: cue === 0 ? 1 : 0, y: 0 });
      put(field, { minHeight: FIELD_REST });
      put(text, { opacity: 1, y: 0 });
      put(send, { scale: 1 });
      composer.classList.remove('is-typing');
      setTyped(0);
      put(preview, { opacity: cue === 1 ? 1 : 0, clipPath: 'inset(0% 0% 0% 0%)' });
      showPage(cue === 1);
      put(stamp, { xPercent: -50, yPercent: -50, x: 0, y: 0, rotation: STAMP.rot, scale: 1, opacity: cue === 1 ? 1 : 0 });
      put(square, { opacity: held ? 1 : 0 });
      put(glow, { opacity: held ? 1 : 0 });
      mode(held ? 'calm' : 'breathe');
      dimFor(cue);
    }

    /* -------------------------------------------- the three cues, played */

    function playType() {
      pose(0);
      put(win, { opacity: 0, y: 30, scale: 0.97, height: TYPING.h });
      put(field, { minHeight: TYPING.field });
      put(bubble, { opacity: 0 });
      put(thinking, { opacity: 0 });
      var rhythm = typingTimes(prompt);
      var start = 0.95;
      var sendAt = start + rhythm.total + 0.45;
      var tl = api.track(gsap.timeline());
      tl.to(win, { opacity: 1, y: 0, scale: 1, duration: 0.9, ease: 'expo.out' }, 0.12);
      tl.call(function () { composer.classList.add('is-typing'); }, null, start);
      rhythm.times.forEach(function (t, i) { tl.call(setTyped, [i + 1], start + t); });
      tl.to(send, { scale: 0.86, duration: 0.09, ease: 'power2.out' }, sendAt)
        .to(send, { scale: 1, duration: 0.26, ease: 'power3.out' }, sendAt + 0.09)
        .to(text, { opacity: 0, y: -22, duration: 0.2, ease: 'power2.in' }, sendAt + 0.04)
        .fromTo(bubble, { opacity: 0, y: 70, scale: 0.92 },
          { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: 'expo.out' }, sendAt + 0.1)
        .call(function () {
          setTyped(0);
          composer.classList.remove('is-typing');
          put(text, { opacity: 1, y: 0 });
        }, null, sendAt + 0.3)
        .to(win, { height: WIN[0].h, duration: 0.7, ease: 'power3.inOut' }, sendAt + 0.3)
        .to(field, { minHeight: FIELD_REST, duration: 0.7, ease: 'power3.inOut' }, sendAt + 0.3)
        .to(thinking, { opacity: 1, duration: 0.45, ease: 'power1.out' }, sendAt + 0.85);
    }

    function stampLanded() {
      if (sfx && typeof sfx.thud === 'function') sfx.thud();
      if (ascii && typeof ascii.ripple === 'function') {
        var p = stampPoint();
        ascii.ripple(p.x, p.y, 0.7);
      }
    }

    function playRender() {
      pose(0);
      put(stamp, { opacity: 0 });
      dimFor(1);
      var tl = api.track(gsap.timeline());
      tl.to(thinking, { opacity: 0, duration: 0.2, ease: 'power1.out' }, 0)
        .to(composer, { opacity: 0, y: 18, duration: 0.3, ease: 'power2.in' }, 0)
        .to(win, { width: WIN[1].w, height: WIN[1].h, duration: 0.9, ease: 'power3.inOut' }, 0.08)
        .call(showPage, [true], 0.6)
        .fromTo(preview, { opacity: 0, clipPath: 'inset(0% 0% 100% 0%)' },
          { opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: 1.0, ease: 'power3.out' }, 0.72)
        .fromTo(stamp, { opacity: 0, scale: 1.6, rotation: STAMP.rot - 10 },
          { opacity: 1, scale: 1, rotation: STAMP.rot, duration: 0.2, ease: 'power3.in' }, 2.0)
        .call(stampLanded, null, 2.2)
        .to(win, { y: 4, duration: 0.07, ease: 'power2.out' }, 2.2)
        .to(win, { y: 0, duration: 0.4, ease: 'power3.out' }, 2.27);
    }

    function playHold() {
      pose(1);
      var sq = SQUARE_PX / s;
      var land = 1.25;
      var tl = api.track(gsap.timeline());
      tl.to(stamp, { opacity: 0, scale: 0.5, x: -STAMP.x * 0.55, y: -STAMP.y * 0.55, duration: 0.5, ease: 'power3.in' }, 0)
        .to(content, { opacity: 0, duration: 0.38, ease: 'power2.in' }, 0)
        .to(win, { width: sq, height: sq, borderRadius: SQUARE_RADIUS_PX / s, duration: 1.13, ease: 'power4.inOut' }, 0.12)
        .to(shade, { opacity: 0, duration: 0.7, ease: 'power2.in' }, 0.3)
        .to(face, { backgroundColor: token('--stx-ink'), duration: 0.55, ease: 'power1.inOut' }, 0.62)
        .call(function () { mode('calm'); dimFor(2); }, null, 0.6)
        .set(square, { opacity: 1 }, land)
        .set(win, { opacity: 0, visibility: 'hidden' }, land)
        .call(function () {
          showPage(false);
          if (ascii && typeof ascii.ripple === 'function') ascii.ripple(W / 2, H / 2, 0.3);
        }, null, land)
        .fromTo(glow, { opacity: 0 }, { opacity: 1, duration: 1.1, ease: 'power2.out' }, land);
    }

    /* -------------------------------------------- act interface */

    function placeSquare() {
      square.style.left = Math.round(W / 2 - SQUARE_PX / 2) + 'px';
      square.style.top = Math.round(H / 2 - SQUARE_PX / 2) + 'px';
    }

    function resize(w, h) {
      W = w;
      H = h;
      s = boardScale(w, h);
      layer.style.setProperty('--a0-s', String(s));
      placeSquare();
      dimFor(cueNow);
    }

    function enter(cue, dir) {
      cueNow = Math.max(0, Math.min(2, cue | 0));
      if (dir === -1 || reduced || !gsap) { pose(cueNow); return; }
      if (cueNow === 0) playType();
      else if (cueNow === 1) playRender();
      else playHold();
    }

    function destroy() {
      killMine();
      if (frame) { frame.remove(); frame = null; }
      if (ascii && typeof ascii.dim === 'function') ascii.dim([]);
    }

    resize(layer.clientWidth || 1280, layer.clientHeight || 800);
    pose(0);

    return { enter: enter, frame: function () {}, resize: resize, destroy: destroy };
  }

  STX.acts.act0 = {
    id: 'act0',
    cues: 3,
    mount: mount,
    helpers: { fmtStamp: fmtStamp, typingTimes: typingTimes, typedHtml: typedHtml, boardScale: boardScale }
  };
})();
