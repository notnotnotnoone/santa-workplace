import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { startLocalServer } from '../src/local-dev-server.mjs';
import {
  REMOTE_CSS,
  REMOTE_HELPERS_JS,
  REMOTE_HTML,
  REMOTE_JS
} from '../src/remote-assets.js';
import { handleWorkerFetch } from '../src/worker-router.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const APPS_DIR = path.resolve(__dirname, '../../apps');

function loadShellHelpers() {
  const code = fs.readFileSync(path.join(PUBLIC_DIR, 'shell-helpers.js'), 'utf8');
  const sandbox = {
    window: {},
    globalThis: null,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Date
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: 'shell-helpers.js' });
  return sandbox.__NOEL_SHELL_HELPERS || sandbox.window.__NOEL_SHELL_HELPERS;
}

test('computeMinHoldRemaining guarantees minimum ~1500ms hold without overshooting slow replies', () => {
  const helpers = loadShellHelpers();
  assert.equal(helpers.computeMinHoldRemaining(1000, 1150, 1500), 1350);
  assert.equal(helpers.computeMinHoldRemaining(1000, 2800, 1500), 0);
  assert.equal(helpers.computeMinHoldRemaining(1000, 2500, 1500), 0);
  assert.equal(helpers.computeMinHoldRemaining(1000, 1000, 1500), 1500);
  assert.equal(helpers.computeMinHoldRemaining(2000, 1500, 1500), 1500);
  assert.equal(helpers.computeMinHoldRemaining(1000, 1200, 0), 0);
  assert.equal(helpers.computeMinHoldRemaining(1000, 1200), 1300);
});

test('formatReceiptStats formats calibrated probabilities, latency, batch size, tier, and score', () => {
  const helpers = loadShellHelpers();
  const formatted = helpers.formatReceiptStats(
    {
      model: 'baseten/bison-1',
      modelDisplayName: 'Bison 1',
      latencyMs: 142,
      minHoldMs: 1500,
      pAllow: 0.964,
      pBan: 0.01,
      pAskToChange: 0.026,
      confidence: 0.964,
      qualityLevel: 2,
      batchSize: 5
    },
    { verdict: 'allow', tier: 'gold', score: 94 }
  );

  assert.equal(formatted.modelDisplayName, 'Bison 1');
  assert.equal(formatted.latencyMs, 142);
  assert.equal(formatted.latencyLabel, '142ms');
  assert.equal(formatted.pAllowPercent, '96.4%');
  assert.equal(formatted.confidencePercent, '96.4%');
  assert.equal(formatted.batchSize, 5);
  assert.equal(formatted.tier, 'gold');
  assert.equal(formatted.score, 94);
  assert.match(formatted.summary, /Bison 1/);
  assert.match(formatted.summary, /142ms/);
  assert.match(formatted.summary, /96\.4%/);
  assert.match(formatted.summary, /Batch 5/i);
  assert.match(formatted.summary, /Gold/i);

  const whole = helpers.formatReceiptStats({
    modelDisplayName: 'Liquid D1.3 Ultra',
    latencyMs: 310,
    pAllow: 0.96,
    confidence: 0.96,
    batchSize: 1,
    fallbackUsed: true
  });
  assert.equal(whole.pAllowPercent, '96%');
  assert.equal(whole.fallbackUsed, true);
  assert.equal(whole.tier, null);
});

test('resolveAutoFollow holds screen while typing and flushes pending switch on submit/cancel', () => {
  const helpers = loadShellHelpers();
  const normalize = (v) => JSON.parse(JSON.stringify(v));

  const immediate = normalize(helpers.resolveAutoFollow('idle', 'idle', 'wishlist-globe', 'idle', false));
  assert.deepEqual(immediate, {
    appId: 'wishlist-globe',
    phase: 'idle',
    changed: true,
    held: false,
    pending: null
  });

  const held = normalize(helpers.resolveAutoFollow('wishlist-globe', 'idle', 'sprint-telemetry', 'guess', true));
  assert.deepEqual(held, {
    appId: 'wishlist-globe',
    phase: 'idle',
    changed: false,
    held: true,
    pending: { appId: 'sprint-telemetry', phase: 'guess' }
  });

  const unchanged = normalize(helpers.resolveAutoFollow('wishlist-globe', 'idle', 'wishlist-globe', 'idle', true));
  assert.deepEqual(unchanged, {
    appId: 'wishlist-globe',
    phase: 'idle',
    changed: false,
    held: false,
    pending: null
  });

  const flushed = normalize(
    helpers.resolveAutoFollow(
      held.appId,
      held.phase,
      held.pending.appId,
      held.pending.phase,
      false
    )
  );
  assert.deepEqual(flushed, {
    appId: 'sprint-telemetry',
    phase: 'guess',
    changed: true,
    held: false,
    pending: null
  });
});

test('nextReconnectDelay applies bounded exponential backoff with jitter capped at 10s', () => {
  const helpers = loadShellHelpers();

  for (let attempt = 0; attempt <= 20; attempt++) {
    const low = helpers.nextReconnectDelay(attempt, () => 0);
    const high = helpers.nextReconnectDelay(attempt, () => 1);
    assert.ok(low >= 250 && low <= 10000, `attempt ${attempt} low=${low}`);
    assert.ok(high >= low && high <= 10000, `attempt ${attempt} high=${high}`);
  }
  assert.equal(helpers.nextReconnectDelay(12, () => 1), 10000);
  assert.ok(helpers.nextReconnectDelay(0, () => NaN) <= 10000);
});

test('isSafeRedirectUrl, mapOutboundWireType, pickNextAvatar, and escapeXml behave safely', () => {
  const helpers = loadShellHelpers();

  assert.equal(helpers.isSafeRedirectUrl('https://santa.example/thanks'), true);
  assert.equal(helpers.isSafeRedirectUrl('http://127.0.0.1:8080/'), true);
  assert.equal(helpers.isSafeRedirectUrl('/aftershow'), true);
  assert.equal(helpers.isSafeRedirectUrl('/desk'), true);
  assert.equal(helpers.isSafeRedirectUrl('//evil.example'), false);
  assert.equal(helpers.isSafeRedirectUrl('/\\evil.example'), false);
  assert.equal(helpers.isSafeRedirectUrl('java\tscript:alert(1)'), false);
  assert.equal(helpers.isSafeRedirectUrl('javascript:alert(1)'), false);
  assert.equal(helpers.isSafeRedirectUrl('data:text/html,hi'), false);
  assert.equal(helpers.isSafeRedirectUrl('https://santa.example/\x00thanks'), false);
  assert.equal(helpers.isSafeRedirectUrl(''), false);

  assert.equal(helpers.mapOutboundWireType('telemetry-guess'), 'telemetry_guess');
  assert.equal(helpers.mapOutboundWireType('telemetry_guess'), 'telemetry_guess');
  assert.equal(helpers.mapOutboundWireType('telemetry-react'), 'telemetry_react');
  assert.equal(helpers.mapOutboundWireType('shooting-star'), 'shooting_star');
  assert.equal(helpers.mapOutboundWireType('sled-action'), 'sled_action');
  assert.equal(helpers.mapOutboundWireType('ornament-place'), 'ornament_place');
  assert.equal(helpers.mapOutboundWireType('tracker-vote'), 'tracker_vote');
  assert.equal(helpers.mapOutboundWireType('wish-submit'), 'wish_submit');
  assert.equal(helpers.mapOutboundWireType('wish-edit'), 'wish_edit');
  assert.equal(helpers.mapOutboundWireType('candy-gram'), 'candy_gram_send');
  assert.equal(helpers.mapOutboundWireType('candy-gram-send'), 'candy_gram_send');
  assert.equal(helpers.mapOutboundWireType('profile-update'), 'profile_update');
  assert.equal(helpers.mapOutboundWireType('unknown_evt'), null);

  const av1 = { shape: 'circle', color: '#ef4444' };
  const av2 = helpers.pickNextAvatar(av1, () => 0);
  assert.notEqual(av2.shape + av2.color, av1.shape + av1.color);
  assert.ok(helpers.AVATAR_SHAPES.includes(av2.shape));
  assert.ok(helpers.AVATAR_PALETTE.includes(av2.color));

  assert.equal(helpers.escapeXml('<script>"a&b\'</script>'), '&lt;script&gt;&quot;a&amp;b&#39;&lt;/script&gt;');
});

test('remote-assets.js matches public/ files verbatim and both Worker & local dev server serve all assets', async () => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(PUBLIC_DIR, 'shell.css'), 'utf8');
  const helpersJs = fs.readFileSync(path.join(PUBLIC_DIR, 'shell-helpers.js'), 'utf8');
  const shellJs = fs.readFileSync(path.join(PUBLIC_DIR, 'shell.js'), 'utf8');

  assert.equal(REMOTE_HTML, html);
  assert.equal(REMOTE_CSS, css);
  assert.equal(REMOTE_HELPERS_JS, helpersJs);
  assert.equal(REMOTE_JS, shellJs);

  // Classic script syntax & zero external CDNs/fonts/raw emojis
  new vm.Script(helpersJs, { filename: 'shell-helpers.js' });
  new vm.Script(shellJs, { filename: 'shell.js' });

  for (const [name, content] of [
    ['index.html', html],
    ['shell.css', css],
    ['shell-helpers.js', helpersJs],
    ['shell.js', shellJs]
  ]) {
    const stripped = content
      .replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    assert.equal(/https?:\/\//i.test(stripped), false, `${name} must have zero external URLs`);
    assert.equal(/@import\s+/i.test(content), false, `${name} must have zero CSS @import`);
    assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(content), false, `${name} must have zero raw emojis`);
  }
  assert.equal(/\bimport\s+|\bexport\s+/m.test(helpersJs), false, 'shell-helpers.js must be classic script');
  assert.equal(/\bimport\s+|\bexport\s+/m.test(shellJs), false, 'shell.js must be classic script');

  // Verify Cloudflare Worker router serves every asset referenced by index.html
  const routes = [
    ['/', html, /text\/html/],
    ['/index.html', html, /text\/html/],
    ['/shell.css', css, /text\/css/],
    ['/shell-helpers.js', helpersJs, /javascript/],
    ['/shell.js', shellJs, /javascript/]
  ];

  for (const [pathname, expectedBody, typeRe] of routes) {
    const res = await handleWorkerFetch(new Request(`https://stage.example${pathname}`), {});
    assert.equal(res.status, 200, `Worker ${pathname} status`);
    assert.match(res.headers.get('content-type') || '', typeRe);
    assert.equal(await res.text(), expectedBody, `Worker ${pathname} body matches public/`);
  }

  // Verify local-dev-server serves every asset cleanly too
  const srv = await startLocalServer({ port: 0, aiProvider: 'mock', mockLatencyMs: 0 });
  try {
    for (const [pathname, expectedBody, typeRe] of routes) {
      const res = await fetch(`${srv.url}${pathname}`);
      assert.equal(res.status, 200, `Local dev ${pathname} status`);
      assert.match(res.headers.get('content-type') || '', typeRe);
      assert.equal(await res.text(), expectedBody, `Local dev ${pathname} body matches public/`);
    }
  } finally {
    await srv.close();
  }
});

/* --- Lightweight DOM + WebSocket Harness for shell.js Behavioral Tests --- */

function createMiniDom() {
  const byId = new Map();
  let headEl;
  let bodyEl;

  class MiniElement {
    constructor(tagName, id = '') {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.id = id;
      this.className = '';
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.listeners = new Map();
      this.style = {};
      this.hidden = false;
      this.disabled = false;
      this.value = '';
      this.checked = false;
      this.type = '';
      this.href = '';
      this.src = '';
      this.rel = '';
      this.download = '';
      this.tabIndex = -1;
      this._textContent = '';
      if (id) byId.set(id, this);
    }

    get firstChild() {
      return this.children[0] || null;
    }

    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join('');
    }

    set textContent(v) {
      this.children = [];
      this._textContent = String(v ?? '');
    }

    set innerHTML(v) {
      // Only cleared via '' or static markup inside trusted remote.js
      this.children = [];
      this._textContent = '';
      if (typeof v === 'string' && v.trim() !== '') {
        this._rawMarkup = v;
        if (/str-view--guess/.test(v)) {
          // Populate minimal queryable children when sprint-telemetry remote.js mounts
          const makeChild = (cls, tag = 'div') => {
            const el = new MiniElement(tag);
            el.className = cls;
            this.children.push(el);
            return el;
          };
          makeChild('str-readout', 'output');
          makeChild('str-compact', 'p');
          makeChild('str-slider', 'input');
          makeChild('str-input', 'input');
          makeChild('str-lock', 'button');
          makeChild('str-locked', 'p');
          const gemSide = makeChild('str-side str-side--gem');
          const gemChips = new MiniElement('div');
          gemChips.className = 'str-chips';
          const gemHit = new MiniElement('button');
          gemHit.className = 'str-hit';
          gemHit.setAttribute('data-side', 'gem');
          const gemIcon = new MiniElement('span');
          gemIcon.className = 'str-hit-icon';
          const gemCount = new MiniElement('span');
          gemCount.className = 'str-hit-count';
          gemHit.children.push(gemIcon, gemCount);
          gemSide.children.push(gemChips, gemHit);

          const slopSide = makeChild('str-side str-side--slop');
          const slopChips = new MiniElement('div');
          slopChips.className = 'str-chips';
          const slopHit = new MiniElement('button');
          slopHit.className = 'str-hit';
          slopHit.setAttribute('data-side', 'slop');
          const slopIcon = new MiniElement('span');
          slopIcon.className = 'str-hit-icon';
          const slopCount = new MiniElement('span');
          slopCount.className = 'str-hit-count';
          slopHit.children.push(slopIcon, slopCount);
          slopSide.children.push(slopHit, slopChips);
        }
      }
    }

    get innerHTML() {
      return this._rawMarkup || '';
    }

    appendChild(child) {
      if (!child) return child;
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      if (child.id) byId.set(child.id, child);
      return child;
    }

    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) this.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    }

    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'id') {
        this.id = String(v);
        byId.set(this.id, this);
      }
    }

    getAttribute(k) {
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    }

    removeAttribute(k) {
      this.attrs.delete(k);
    }

    get classList() {
      const self = this;
      return {
        add(cls) {
          const set = new Set(self.className.split(/\s+/).filter(Boolean));
          set.add(cls);
          self.className = [...set].join(' ');
        },
        remove(cls) {
          const set = new Set(self.className.split(/\s+/).filter(Boolean));
          set.delete(cls);
          self.className = [...set].join(' ');
        },
        toggle(cls, force) {
          const set = new Set(self.className.split(/\s+/).filter(Boolean));
          const has = set.has(cls);
          const next = force === undefined ? !has : Boolean(force);
          if (next) set.add(cls);
          else set.delete(cls);
          self.className = [...set].join(' ');
          return next;
        },
        contains(cls) {
          return self.className.split(/\s+/).filter(Boolean).includes(cls);
        }
      };
    }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }

    removeEventListener(type, fn) {
      const list = this.listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx !== -1) list.splice(idx, 1);
    }

    dispatchEvent(type, eventObj = {}) {
      const ev = {
        type,
        target: this,
        preventDefault() {},
        stopPropagation() {},
        ...eventObj
      };
      for (const fn of (this.listeners.get(type) || []).slice()) {
        fn(ev);
      }
    }

    click() {
      this.dispatchEvent('click');
    }

    focus() {}

    _matchesSelector(sel) {
      const attrMatch = /^(\.[a-z0-9_-]+)\[data-side="([^"]+)"\]$/i.exec(sel);
      if (attrMatch) {
        return this._matchesSelector(attrMatch[1]) && this.getAttribute('data-side') === attrMatch[2];
      }
      if (sel.startsWith('.')) {
        const parts = sel.split('.');
        const classes = this.className.split(/\s+/).filter(Boolean);
        return parts.filter(Boolean).every((c) => classes.includes(c));
      }
      return this.tagName.toLowerCase() === sel.toLowerCase();
    }

    querySelectorAll(selector) {
      const parts = selector.trim().split(/\s+/);
      const out = [];
      const walk = (node, depth) => {
        for (const ch of node.children) {
          if (ch._matchesSelector(parts[depth])) {
            if (depth === parts.length - 1) out.push(ch);
            else walk(ch, depth + 1);
          }
          walk(ch, depth);
        }
      };
      walk(this, 0);
      return out;
    }

    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  headEl = new MiniElement('head');
  bodyEl = new MiniElement('body');

  const ids = [
    ['app', 'div'],
    ['stage-remote-root', 'main'],
    ['stage-status', 'span'],
    ['shell-conn-indicator', 'div'],
    ['shell-avatar-btn', 'button'],
    ['shell-avatar-icon', 'span'],
    ['shell-username-label', 'span'],
    ['shell-grade-select', 'select'],
    ['shell-inbox-btn', 'button'],
    ['shell-inbox-count', 'span'],
    ['shell-sticky-banner', 'div'],
    ['shell-sticky-text', 'span'],
    ['shell-sticky-switch', 'button'],
    ['shell-banned-banner', 'div'],
    ['shell-ended-banner', 'div'],
    ['shell-reconnect-btn', 'button'],
    ['shell-moderation-card', 'section'],
    ['shell-mod-heading', 'h2'],
    ['shell-mod-message', 'p'],
    ['shell-mod-verdict', 'div'],
    ['shell-mod-detail', 'p'],
    ['shell-mod-receipt', 'dl'],
    ['shell-mod-close', 'button'],
    ['shell-username-modal', 'section'],
    ['shell-username-form', 'form'],
    ['shell-username-input', 'input'],
    ['shell-username-error', 'p'],
    ['shell-username-cancel', 'button'],
    ['shell-username-submit', 'button'],
    ['shell-inbox-panel', 'section'],
    ['shell-inbox-list', 'div'],
    ['shell-inbox-close', 'button'],
    ['shell-show-over', 'section'],
    ['shell-over-status', 'p'],
    ['shell-over-link', 'a']
  ];
  for (const [id, tag] of ids) {
    new MiniElement(tag, id);
  }
  byId.get('shell-sticky-banner').hidden = true;
  byId.get('shell-banned-banner').hidden = true;
  byId.get('shell-ended-banner').hidden = true;
  byId.get('shell-moderation-card').hidden = true;
  byId.get('shell-username-modal').hidden = true;
  byId.get('shell-inbox-panel').hidden = true;
  byId.get('shell-show-over').hidden = true;

  const doc = {
    head: headEl,
    body: bodyEl,
    cookie: '',
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new MiniElement(tag),
    createElementNS: (_ns, tag) => new MiniElement(tag),
    MiniElement
  };
  return { doc, byId, headEl };
}

test('shell.js E2E simulation: deviceId persistence, avatar/grade, sticky typing, 1.5s AI hold, sprint-telemetry mount, XSS & Show\'s Over', async () => {
  const { doc, byId, headEl } = createMiniDom();
  const helpersCode = fs.readFileSync(path.join(PUBLIC_DIR, 'shell-helpers.js'), 'utf8');
  const shellCode = fs.readFileSync(path.join(PUBLIC_DIR, 'shell.js'), 'utf8');
  const telemetryRemoteCode = fs.readFileSync(path.join(APPS_DIR, 'sprint-telemetry/remote.js'), 'utf8');

  let nowMs = 10_000;
  let nextTimerId = 1;
  const timers = new Map();
  const intervals = new Map();
  const storageMap = new Map();
  const sockets = [];
  const locations = [];
  const windowListeners = new Map();

  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      this.listeners = new Map();
      sockets.push(this);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    removeEventListener(type, fn) {
      const list = this.listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx !== -1) list.splice(idx, 1);
    }
    send(raw) {
      this.sent.push(JSON.parse(raw));
    }
    close(code, reason) {
      this.readyState = 3;
      this._emit('close', { code: code ?? 1000, reason: reason || '' });
    }
    _emit(type, payload = {}) {
      for (const fn of (this.listeners.get(type) || []).slice()) {
        fn(payload);
      }
    }
    _open() {
      this.readyState = 1;
      this._emit('open', {});
    }
    _serverSend(obj) {
      this._emit('message', { data: JSON.stringify(obj) });
    }
  }

  const sandbox = {
    window: null,
    document: doc,
    globalThis: null,
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v))
    },
    location: {
      protocol: 'https:',
      host: 'stage.example',
      assign: (url) => locations.push(url)
    },
    navigator: {},
    performance: { now: () => nowMs },
    WebSocket: FakeWebSocket,
    Date: class extends Date {
      static now() {
        return nowMs;
      }
    },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Set,
    Map,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, runAt: nowMs + Math.max(0, Number(ms) || 0) });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => {
      const id = nextTimerId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval: (id) => intervals.delete(id),
    addEventListener: (type, fn) => {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    removeEventListener: () => {}
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  // Hook script loading for /apps/sprint-telemetry/remote.js inside the sandbox
  const origAppend = headEl.appendChild.bind(headEl);
  headEl.appendChild = (child) => {
    origAppend(child);
    if (child.tagName === 'SCRIPT') {
      if (child.src === '/apps/sprint-telemetry/remote.js') {
        queueMicrotask(() => {
          vm.runInNewContext(telemetryRemoteCode, sandbox, { filename: 'sprint-telemetry/remote.js' });
          if (typeof child.onload === 'function') child.onload();
        });
      } else {
        queueMicrotask(() => {
          if (typeof child.onerror === 'function') child.onerror();
        });
      }
    } else if (child.tagName === 'LINK') {
      queueMicrotask(() => {
        if (typeof child.onerror === 'function') child.onerror();
      });
    }
  };

  vm.runInNewContext(helpersCode, sandbox, { filename: 'shell-helpers.js' });
  vm.runInNewContext(shellCode, sandbox, { filename: 'shell.js' });

  // 1. Persistent deviceId in both localStorage and cookie, WS URL includes it
  const deviceId = storageMap.get('noel_device_id');
  assert.ok(deviceId && deviceId.startsWith('dev_'));
  assert.match(doc.cookie, new RegExp(`noel_device_id=${deviceId}`));
  assert.equal(sockets.length, 1);
  assert.equal(sockets[0].url, `wss://stage.example/ws?role=phone&deviceId=${encodeURIComponent(deviceId)}`);

  // 2. Open socket & deliver welcome with XSS payload username and 1 candy gram
  const ws = sockets[0];
  ws._open();
  ws._serverSend({
    type: 'welcome',
    deviceId,
    profile: {
      deviceId,
      username: '<img src=x onerror=alert(1)>',
      usernameApproved: true,
      avatar: { shape: 'hex', color: '#10b981' },
      grade: '11',
      wishId: null,
      wishEditCount: 0,
      candySentCount: 0
    },
    banned: false,
    activeAppId: 'wishlist-globe',
    phase: 'idle',
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500,
    candyInbox: [
      {
        id: 'g1',
        fromUserId: null,
        fromUsername: null,
        toUserId: deviceId,
        toUsername: '<img src=x>',
        anonymous: true,
        text: '<script>alert("xss")</script> Happy holidays!',
        createdAt: nowMs
      }
    ],
    users: []
  });

  // Allow microtasks from loadAppRemoteScript('wishlist-globe') (none -> fallback mounts)
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(byId.get('shell-username-label').textContent, '<img src=x onerror=alert(1)>');
  assert.equal(byId.get('shell-inbox-count').textContent, '1');
  assert.equal(byId.get('app').getAttribute('data-app'), 'wishlist-globe');

  // 3. Avatar shuffle + Grade picker send profile_update
  byId.get('shell-avatar-btn').click();
  const gradeEl = byId.get('shell-grade-select');
  gradeEl.value = '12';
  gradeEl.dispatchEvent('change');
  const updates = ws.sent.filter((m) => m.type === 'profile_update');
  assert.ok(updates.some((m) => m.avatar && m.avatar.shape));
  assert.ok(updates.some((m) => m.grade === '12'));

  // 4. Sticky typing: type in wishlist textarea, then stage_sync moves to sprint-telemetry
  const root = byId.get('stage-remote-root');
  const wishTextarea = root.querySelector('textarea');
  assert.ok(wishTextarea, 'wishlist fallback textarea mounted');
  wishTextarea.value = 'Warm mittens for everyone in town';
  wishTextarea.dispatchEvent('input');

  ws._serverSend({
    type: 'stage_sync',
    appId: 'sprint-telemetry',
    phase: 'guess',
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500
  });

  assert.equal(byId.get('app').getAttribute('data-app'), 'wishlist-globe', 'sticky typing holds current screen');
  assert.equal(byId.get('shell-sticky-banner').hidden, false);
  assert.match(byId.get('shell-sticky-text').textContent, /Workshop Telemetry/);

  // 5. Submit wish & verify intentional ~1.5s AI flex hold
  const wishForm = root.querySelector('form');
  wishForm.dispatchEvent('submit');

  const wishMsg = ws.sent.find((m) => m.type === 'wish_submit');
  assert.ok(wishMsg, 'wish_submit sent over WS');
  assert.equal(wishMsg.text, 'Warm mittens for everyone in town');
  assert.equal(byId.get('shell-moderation-card').hidden, false);
  assert.equal(
    byId.get('shell-mod-message').textContent,
    'Bison 1 is checking your message for inappropriate content...'
  );

  // Fast AI response arrives only 150ms later
  nowMs += 150;
  ws._serverSend({
    type: 'moderation_result',
    requestId: wishMsg.requestId,
    kind: 'wish',
    verdict: 'allow',
    banned: false,
    remainingEdits: 3,
    wish: { id: 'w1', tier: 'gold', score: 94 },
    receipt: {
      model: 'baseten/bison-1',
      modelDisplayName: 'Bison 1',
      latencyMs: 142,
      minHoldMs: 1500,
      pAllow: 0.964,
      confidence: 0.964,
      batchSize: 5
    }
  });

  // Before remaining 1350ms passes, verdict must STILL be hidden!
  assert.equal(byId.get('shell-mod-verdict').hidden, true);

  // Advance virtual clock to 1500ms total and flush hold timer
  nowMs += 1350;
  for (const [id, entry] of [...timers.entries()]) {
    if (entry.runAt <= nowMs) {
      timers.delete(id);
      entry.fn();
    }
  }

  assert.equal(byId.get('shell-mod-verdict').hidden, false);
  assert.equal(byId.get('shell-mod-verdict').getAttribute('data-verdict'), 'allow');
  assert.match(byId.get('shell-mod-receipt').textContent, /96\.4%/);
  assert.match(byId.get('shell-mod-receipt').textContent, /GOLD/);

  // Submitting allow cleared typing and flushed pending stage_sync to sprint-telemetry!
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(byId.get('app').getAttribute('data-app'), 'sprint-telemetry');
  assert.equal(byId.get('shell-sticky-banner').hidden, true);

  // 6. Native apps/sprint-telemetry/remote.js mounted inside .app-sprint-telemetry & mapped r.send
  const appMount = byId.get('shell-app-mount');
  assert.ok(appMount.className.split(/\s+/).includes('app-sprint-telemetry'));
  const lockBtn = appMount.querySelector('.str-lock');
  assert.ok(lockBtn, 'native sprint-telemetry remote mounted');
  lockBtn.click();
  const guessMsg = ws.sent.find((m) => m.type === 'telemetry_guess');
  assert.ok(guessMsg, 'kebab telemetry-guess mapped to telemetry_guess wire message');
  assert.equal(typeof guessMsg.guess, 'number');

  // Phase change preserves mounted remote without remounting
  ws._serverSend({ type: 'stage_sync', appId: 'sprint-telemetry', phase: 'react' });
  assert.equal(appMount.querySelector('.str').getAttribute('data-phase'), 'react');

  // 7. Switching apps cleanly tests all other fallback screens (observatory, candy-grams, sled, tree, tracker)
  for (const nextId of ['polar-observatory', 'candy-grams', 'sled-grand-prix', 'ornament-tree', 'santa-tracker']) {
    ws._serverSend({ type: 'stage_sync', appId: nextId, phase: 'idle' });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(byId.get('app').getAttribute('data-app'), nextId);
    assert.ok(byId.get('shell-app-mount').className.includes(`app-${nextId}`));
  }

  // 8. Candy gram received safely updates inbox without HTML execution
  ws._serverSend({
    type: 'candy_gram_received',
    gram: {
      id: 'g2',
      fromUserId: 'dev-2',
      fromUsername: '<b>Bob</b>',
      toUserId: deviceId,
      toUsername: 'You',
      anonymous: false,
      text: 'Nice sled race!',
      createdAt: nowMs
    }
  });
  assert.equal(byId.get('shell-inbox-count').textContent, '2');

  // 9. Show's Over honors safe https: redirect
  ws._serverSend({ type: 'shows_over', redirectUrl: 'https://santa.example/thanks' });
  assert.equal(byId.get('shell-show-over').hidden, false);
  assert.equal(byId.get('shell-over-link').hidden, false);
  assert.equal(byId.get('shell-over-link').href, 'https://santa.example/thanks');
  nowMs += 1600;
  for (const [id, entry] of [...timers.entries()]) {
    if (entry.runAt <= nowMs) {
      timers.delete(id);
      entry.fn();
    }
  }
  assert.deepEqual(locations, ['https://santa.example/thanks']);

  // Clean up intervals/timers
  for (const id of [...intervals.keys()]) intervals.delete(id);
  for (const id of [...timers.keys()]) timers.delete(id);
});

test('shell.js rejects unsafe shows_over redirect URLs, handles first-time username modal, and sticky Switch button', async () => {
  const { doc, byId, headEl } = createMiniDom();
  const helpersCode = fs.readFileSync(path.join(PUBLIC_DIR, 'shell-helpers.js'), 'utf8');
  const shellCode = fs.readFileSync(path.join(PUBLIC_DIR, 'shell.js'), 'utf8');

  let nowMs = 20_000;
  let nextTimerId = 1;
  const timers = new Map();
  const intervals = new Map();
  const storageMap = new Map();
  const sockets = [];
  const locations = [];

  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      this.listeners = new Map();
      sockets.push(this);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    removeEventListener() {}
    send(raw) {
      this.sent.push(JSON.parse(raw));
    }
    close(code, reason) {
      this.readyState = 3;
      this._emit('close', { code: code ?? 1000, reason: reason || '' });
    }
    _emit(type, payload = {}) {
      for (const fn of (this.listeners.get(type) || []).slice()) fn(payload);
    }
    _open() {
      this.readyState = 1;
      this._emit('open', {});
    }
    _serverSend(obj) {
      this._emit('message', { data: JSON.stringify(obj) });
    }
  }

  const sandbox = {
    window: null,
    document: doc,
    globalThis: null,
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v))
    },
    location: {
      protocol: 'http:',
      host: '127.0.0.1:8787',
      assign: (url) => locations.push(url)
    },
    navigator: {},
    WebSocket: FakeWebSocket,
    Date: class extends Date {
      static now() { return nowMs; }
    },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Set,
    Map,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, runAt: nowMs + Math.max(0, Number(ms) || 0) });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => {
      const id = nextTimerId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval: (id) => intervals.delete(id),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const origAppend = headEl.appendChild.bind(headEl);
  headEl.appendChild = (child) => {
    origAppend(child);
    queueMicrotask(() => { if (typeof child.onerror === 'function') child.onerror(); });
  };

  vm.runInNewContext(helpersCode, sandbox, { filename: 'shell-helpers.js' });
  vm.runInNewContext(shellCode, sandbox, { filename: 'shell.js' });

  const ws = sockets[0];
  ws._open();
  ws._serverSend({
    type: 'welcome',
    deviceId: 'dev_fresh_user',
    profile: {
      deviceId: 'dev_fresh_user',
      username: null,
      usernameApproved: false,
      avatar: { shape: 'star', color: '#38bdf8' },
      grade: null,
      wishId: null,
      wishEditCount: 0,
      candySentCount: 0
    },
    banned: false,
    activeAppId: 'wishlist-globe',
    phase: 'idle',
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500,
    candyInbox: [],
    users: []
  });

  await new Promise((r) => setTimeout(r, 15));

  // Submitting wish without username opens username modal first
  const root = byId.get('stage-remote-root');
  const wishInput = root.querySelector('textarea');
  wishInput.value = 'Snowy morning walk';
  wishInput.dispatchEvent('input');
  root.querySelector('form').dispatchEvent('submit');

  assert.equal(byId.get('shell-username-modal').hidden, false);
  assert.equal(ws.sent.filter((m) => m.type === 'wish_submit').length, 0);

  // Fill username modal and submit -> sends wish_submit with username attached
  byId.get('shell-username-input').value = 'Maya';
  byId.get('shell-username-form').dispatchEvent('submit');
  const sentWish = ws.sent.find((m) => m.type === 'wish_submit');
  assert.ok(sentWish);
  assert.equal(sentWish.username, 'Maya');
  assert.equal(sentWish.text, 'Snowy morning walk');
  assert.equal(byId.get('shell-username-modal').hidden, true);

  // Sticky Switch button jumps immediately even while typing
  wishInput.value = 'Editing another wish';
  wishInput.dispatchEvent('input');
  ws._serverSend({ type: 'stage_sync', appId: 'polar-observatory', phase: 'idle' });
  assert.equal(byId.get('app').getAttribute('data-app'), 'wishlist-globe');
  byId.get('shell-sticky-switch').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(byId.get('app').getAttribute('data-app'), 'polar-observatory');
  assert.equal(byId.get('shell-sticky-banner').hidden, true);

  // Unsafe shows_over redirect URLs (scheme bypasses & open redirects) do NOT navigate
  for (const unsafeUrl of ['javascript:alert(1)', 'java\tscript:alert(1)', '/\\evil.example', '//evil.example']) {
    ws._serverSend({ type: 'shows_over', redirectUrl: unsafeUrl });
    assert.equal(byId.get('shell-show-over').hidden, false);
    assert.equal(byId.get('shell-over-link').hidden, true);
  }
  nowMs += 2000;
  for (const [id, entry] of [...timers.entries()]) {
    if (entry.runAt <= nowMs) {
      timers.delete(id);
      entry.fn();
    }
  }
  assert.equal(locations.length, 0);

  for (const id of [...intervals.keys()]) intervals.delete(id);
  for (const id of [...timers.keys()]) timers.delete(id);
});

test('shell.js regression: socket close (transient 1006 and kill-switch 4000) and timeout mid-moderation never soft-lock UI', async () => {
  const { doc, byId, headEl } = createMiniDom();
  const helpersCode = fs.readFileSync(path.join(PUBLIC_DIR, 'shell-helpers.js'), 'utf8');
  const shellCode = fs.readFileSync(path.join(PUBLIC_DIR, 'shell.js'), 'utf8');

  let nowMs = 30_000;
  let nextTimerId = 1;
  const timers = new Map();
  const intervals = new Map();
  const storageMap = new Map();
  const sockets = [];
  const windowListeners = new Map();

  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      this.listeners = new Map();
      sockets.push(this);
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    removeEventListener() {}
    send(raw) {
      this.sent.push(JSON.parse(raw));
    }
    close(code, reason) {
      this.readyState = 3;
      this._emit('close', { code: code ?? 1000, reason: reason || '' });
    }
    _emit(type, payload = {}) {
      for (const fn of (this.listeners.get(type) || []).slice()) fn(payload);
    }
    _open() {
      this.readyState = 1;
      this._emit('open', {});
    }
    _serverSend(obj) {
      this._emit('message', { data: JSON.stringify(obj) });
    }
  }

  const sandbox = {
    window: null,
    document: doc,
    globalThis: null,
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v))
    },
    location: { protocol: 'https:', host: 'stage.example', assign: () => {} },
    navigator: {},
    WebSocket: FakeWebSocket,
    Date: class extends Date {
      static now() { return nowMs; }
    },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Set,
    Map,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, runAt: nowMs + Math.max(0, Number(ms) || 0) });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => {
      const id = nextTimerId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval: (id) => intervals.delete(id),
    addEventListener: (type, fn) => {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    removeEventListener: () => {}
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const origAppend = headEl.appendChild.bind(headEl);
  headEl.appendChild = (child) => {
    origAppend(child);
    queueMicrotask(() => { if (typeof child.onerror === 'function') child.onerror(); });
  };

  vm.runInNewContext(helpersCode, sandbox, { filename: 'shell-helpers.js' });
  vm.runInNewContext(shellCode, sandbox, { filename: 'shell.js' });

  const flushTimersDue = () => {
    for (const [id, entry] of [...timers.entries()]) {
      if (entry.runAt <= nowMs) {
        timers.delete(id);
        entry.fn();
      }
    }
  };

  // Connect & enter wishlist-globe
  const ws1 = sockets[0];
  ws1._open();
  ws1._serverSend({
    type: 'welcome',
    deviceId: 'dev_resilience',
    profile: {
      deviceId: 'dev_resilience',
      username: 'Ari',
      usernameApproved: true,
      avatar: { shape: 'circle', color: '#38bdf8' },
      grade: '10',
      wishId: null,
      wishEditCount: 0,
      candySentCount: 0
    },
    banned: false,
    activeAppId: 'wishlist-globe',
    phase: 'idle',
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500,
    candyInbox: [],
    users: []
  });
  await new Promise((r) => setTimeout(r, 15));

  const root = byId.get('stage-remote-root');
  const wishInput = root.querySelector('textarea');
  wishInput.value = 'Hot chocolate for robotics club';
  wishInput.dispatchEvent('input');
  root.querySelector('form').dispatchEvent('submit');

  // Pending moderation screen opens with Close hidden while checking
  assert.equal(byId.get('shell-moderation-card').hidden, false);
  assert.equal(byId.get('shell-mod-close').hidden, true);

  // 1) Transient Wi-Fi drop (code 1006) mid-moderation unlocks dismissible error UI
  ws1.close(1006, 'wifi_drop');
  assert.equal(byId.get('shell-moderation-card').hidden, false);
  assert.equal(byId.get('shell-mod-heading').textContent, 'Connection lost');
  assert.equal(byId.get('shell-mod-close').hidden, false, 'Close button must unlock on disconnect');

  byId.get('shell-mod-close').click();
  assert.equal(byId.get('shell-moderation-card').hidden, true, 'User can dismiss error modal');

  // Auto-reconnect arrives and allows fresh submission
  nowMs += 1000;
  flushTimersDue();
  assert.equal(sockets.length, 2);
  const ws2 = sockets[1];
  ws2._open();
  ws2._serverSend({
    type: 'welcome',
    deviceId: 'dev_resilience',
    profile: {
      deviceId: 'dev_resilience',
      username: 'Ari',
      usernameApproved: true,
      avatar: { shape: 'circle', color: '#38bdf8' },
      grade: '10',
      wishId: null,
      wishEditCount: 0,
      candySentCount: 0
    },
    banned: false,
    activeAppId: 'wishlist-globe',
    phase: 'idle',
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500,
    candyInbox: [],
    users: []
  });
  await new Promise((r) => setTimeout(r, 15));

  // 2) Submit again, then presenter triggers kill_switch (code 4000) mid-moderation
  root.querySelector('textarea').value = 'Snow day please';
  root.querySelector('textarea').dispatchEvent('input');
  root.querySelector('form').dispatchEvent('submit');
  assert.equal(byId.get('shell-moderation-card').hidden, false);
  assert.equal(byId.get('shell-mod-close').hidden, true);

  ws2.close(4000, 'stage_ended');
  assert.equal(byId.get('shell-moderation-card').hidden, true, 'kill_switch hides moderation modal immediately');
  assert.equal(byId.get('shell-mod-close').hidden, false);
  assert.equal(byId.get('shell-ended-banner').hidden, false, 'stage-ended banner is cleanly visible');

  // 3) Reconnect manually, submit again, and verify 12s safety timeout prevents silent deadlock
  byId.get('shell-reconnect-btn').click();
  assert.equal(sockets.length, 3);
  const ws3 = sockets[2];
  ws3._open();
  ws3._serverSend({
    type: 'welcome',
    deviceId: 'dev_resilience',
    profile: {
      deviceId: 'dev_resilience',
      username: 'Ari',
      usernameApproved: true,
      avatar: { shape: 'circle', color: '#38bdf8' },
      grade: '10',
      wishId: null,
      wishEditCount: 0,
      candySentCount: 0
    },
    banned: false,
    activeAppId: 'wishlist-globe',
    phase: 'idle',
    modelDisplayName: 'Bison 1',
    minHoldMs: 1500,
    candyInbox: [],
    users: []
  });
  await new Promise((r) => setTimeout(r, 15));

  root.querySelector('textarea').value = 'Quiet study hall snacks';
  root.querySelector('textarea').dispatchEvent('input');
  root.querySelector('form').dispatchEvent('submit');
  assert.equal(byId.get('shell-moderation-card').hidden, false);
  assert.equal(byId.get('shell-mod-close').hidden, true);

  // Advance past 12s safety timeout with zero response
  nowMs += 12500;
  flushTimersDue();
  assert.equal(byId.get('shell-moderation-card').hidden, false);
  assert.equal(byId.get('shell-mod-heading').textContent, 'Check timed out');
  assert.equal(byId.get('shell-mod-close').hidden, false);

  // Dismiss via Escape key
  for (const fn of (windowListeners.get('keydown') || [])) {
    fn({ key: 'Escape' });
  }
  assert.equal(byId.get('shell-moderation-card').hidden, true);

  for (const id of [...intervals.keys()]) intervals.delete(id);
  for (const id of [...timers.keys()]) timers.delete(id);
});
