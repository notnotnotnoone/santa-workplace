import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { startLocalServer } from '../src/local-dev-server.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

const STAGE_QR_SRC = fs.readFileSync(path.join(REPO_ROOT, 'core/stage-qr.js'), 'utf8');
const STAGE_JS_SRC = fs.readFileSync(path.join(REPO_ROOT, 'core/stage.js'), 'utf8');
const STAGE_CSS_SRC = fs.readFileSync(path.join(REPO_ROOT, 'core/stage.css'), 'utf8');
const NOEL_JS_SRC = fs.readFileSync(path.join(REPO_ROOT, 'core/noel.js'), 'utf8');
const CONTRACT_JS_SRC = fs.readFileSync(path.join(REPO_ROOT, 'core/contract.js'), 'utf8');
const INDEX_HTML_SRC = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');

function loadQrOnly() {
  const win = { NOEL: {} };
  const ctx = vm.createContext({
    window: win,
    NOEL: win.NOEL,
    Math,
    Array,
    Object,
    String,
    Number,
    Error
  });
  vm.runInContext(STAGE_QR_SRC, ctx);
  return win.NOEL.stageQR;
}

/* ------------------------------------------------------------------ independent ISO/IEC 18004 decoder for test verification */

const TEST_VERSIONS = [
  null,
  { v: 1,  total: 26,  g1c: 1, g1d: 16, g2c: 0, g2d: 0,  ec: 10, align: [] },
  { v: 2,  total: 44,  g1c: 1, g1d: 28, g2c: 0, g2d: 0,  ec: 16, align: [6, 18] },
  { v: 3,  total: 70,  g1c: 1, g1d: 44, g2c: 0, g2d: 0,  ec: 26, align: [6, 22] },
  { v: 4,  total: 100, g1c: 2, g1d: 32, g2c: 0, g2d: 0,  ec: 18, align: [6, 26] },
  { v: 5,  total: 134, g1c: 2, g1d: 43, g2c: 0, g2d: 0,  ec: 24, align: [6, 30] },
  { v: 6,  total: 172, g1c: 4, g1d: 27, g2c: 0, g2d: 0,  ec: 16, align: [6, 34] },
  { v: 7,  total: 196, g1c: 4, g1d: 31, g2c: 0, g2d: 0,  ec: 18, align: [6, 22, 38] },
  { v: 8,  total: 242, g1c: 2, g1d: 38, g2c: 2, g2d: 39, ec: 22, align: [6, 24, 42] },
  { v: 9,  total: 292, g1c: 3, g1d: 36, g2c: 2, g2d: 37, ec: 22, align: [6, 26, 46] },
  { v: 10, total: 346, g1c: 4, g1d: 43, g2c: 1, g2d: 44, ec: 26, align: [6, 28, 50] }
];

const TEST_GF_EXP = new Array(255);
const TEST_GF_LOG = new Array(256).fill(0);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    TEST_GF_EXP[i] = x;
    TEST_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
}
function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return TEST_GF_EXP[(TEST_GF_LOG[a] + TEST_GF_LOG[b]) % 255];
}
function polyEval(coeffs, x) {
  let y = 0;
  for (const c of coeffs) {
    y = gfMul(y, x) ^ c;
  }
  return y;
}

const TEST_MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

function decodeQrMatrix(modules) {
  const size = modules.length;
  const version = (size - 17) / 4;
  assert.equal(Number.isInteger(version), true);
  const spec = TEST_VERSIONS[version];
  assert.ok(spec, `Unsupported version ${version}`);

  // Read both 15-bit format strips
  let fmt1 = 0;
  let fmt2 = 0;
  for (let i = 0; i < 15; i++) {
    const b1 = i < 6 ? modules[i][8] : i < 8 ? modules[i + 1][8] : i === 8 ? modules[8][7] : modules[8][14 - i];
    const b2 = i < 8 ? modules[8][size - 1 - i] : modules[size - 15 + i][8];
    fmt1 |= (b1 & 1) << i;
    fmt2 |= (b2 & 1) << i;
  }
  assert.equal(fmt1, fmt2, 'Format info copies 1 and 2 must match');

  const unmaskedFmt = fmt1 ^ 0x5412;
  // Verify BCH(15, 5) remainder == 0
  let rem = unmaskedFmt;
  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >>> bit) & 1) rem ^= 0x537 << (bit - 10);
  }
  assert.equal(rem, 0, 'Format BCH syndrome must be zero');

  const fmtData = unmaskedFmt >>> 10;
  const ecLevel = (fmtData >>> 3) & 0x3;
  const maskId = fmtData & 0x7;
  assert.equal(ecLevel, 0, 'ECC level must be M (00)');

  // Verify Golay(18, 6) version info if version >= 7
  if (version >= 7) {
    let v1 = 0;
    let v2 = 0;
    for (let i = 0; i < 18; i++) {
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      v1 |= (modules[a][b] & 1) << i;
      v2 |= (modules[b][a] & 1) << i;
    }
    assert.equal(v1, v2, 'Version info copies must match');
    assert.equal(v1 >>> 12, version, 'Version bits must match matrix size');
    let vRem = v1;
    for (let bit = 17; bit >= 12; bit--) {
      if ((vRem >>> bit) & 1) vRem ^= 0x1f25 << (bit - 12);
    }
    assert.equal(vRem, 0, 'Version Golay syndrome must be zero');
  }

  // Mark function modules independently to extract data modules
  const isFunc = Array.from({ length: size }, () => Array(size).fill(false));
  for (let r = 0; r <= 8; r++) {
    for (let c = 0; c <= 8; c++) isFunc[r][c] = true;
  }
  for (let r = 0; r <= 8; r++) {
    for (let c = size - 8; c < size; c++) isFunc[r][c] = true;
  }
  for (let r = size - 8; r < size; r++) {
    for (let c = 0; c <= 8; c++) isFunc[r][c] = true;
  }
  for (let i = 0; i < size; i++) {
    isFunc[6][i] = true;
    isFunc[i][6] = true;
  }
  for (const r0 of spec.align) {
    for (const c0 of spec.align) {
      if ((r0 <= 8 && c0 <= 8) || (r0 <= 8 && c0 >= size - 8) || (r0 >= size - 8 && c0 <= 8)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          isFunc[r0 + dr][c0 + dc] = true;
        }
      }
    }
  }
  if (version >= 7) {
    for (let i = 0; i < 18; i++) {
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      isFunc[a][b] = true;
      isFunc[b][a] = true;
    }
  }

  // Extract bits in zigzag order and unmask
  const maskFn = TEST_MASKS[maskId];
  const bits = [];
  let dir = -1;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let row = dir < 0 ? size - 1 : 0; row >= 0 && row < size; row += dir) {
      for (let dc = 0; dc < 2; dc++) {
        const cc = col - dc;
        if (!isFunc[row][cc]) {
          bits.push((modules[row][cc] ^ (maskFn(row, cc) ? 1 : 0)) & 1);
        }
      }
    }
    dir = -dir;
  }

  const codewords = [];
  for (let i = 0; i + 7 < bits.length && codewords.length < spec.total; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    codewords.push(b);
  }
  assert.equal(codewords.length, spec.total);

  // De-interleave blocks
  const blockCount = spec.g1c + spec.g2c;
  const blocks = [];
  for (let i = 0; i < spec.g1c; i++) blocks.push({ data: new Array(spec.g1d), ec: new Array(spec.ec) });
  for (let i = 0; i < spec.g2c; i++) blocks.push({ data: new Array(spec.g2d), ec: new Array(spec.ec) });

  let pos = 0;
  const maxDataLen = spec.g2c > 0 ? spec.g2d : spec.g1d;
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < blockCount; b++) {
      if (i < blocks[b].data.length) blocks[b].data[i] = codewords[pos++];
    }
  }
  for (let i = 0; i < spec.ec; i++) {
    for (let b = 0; b < blockCount; b++) {
      blocks[b].ec[i] = codewords[pos++];
    }
  }
  assert.equal(pos, spec.total);

  // Verify Reed-Solomon syndrome == 0 for every block
  const allDataCw = [];
  for (const blk of blocks) {
    const fullBlock = blk.data.concat(blk.ec);
    for (let j = 0; j < spec.ec; j++) {
      assert.equal(
        polyEval(fullBlock, TEST_GF_EXP[j]),
        0,
        `RS syndrome S_${j} must be zero in Version ${version}`
      );
    }
    allDataCw.push(...blk.data);
  }

  // Decode Byte mode payload
  const dataBits = [];
  for (const cw of allDataCw) {
    for (let k = 7; k >= 0; k--) dataBits.push((cw >>> k) & 1);
  }
  const readInt = (offset, len) => {
    let val = 0;
    for (let i = 0; i < len; i++) val = (val << 1) | dataBits[offset + i];
    return val;
  };
  const mode = readInt(0, 4);
  assert.equal(mode, 4, 'Mode indicator must be Byte (0100)');
  const countBits = version <= 9 ? 8 : 16;
  const byteLen = readInt(4, countBits);
  const bytes = new Uint8Array(byteLen);
  let cursor = 4 + countBits;
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = readInt(cursor, 8);
    cursor += 8;
  }
  return new TextDecoder().decode(bytes);
}

function assertFinderAt(modules, top, left) {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const expected =
        r === 0 || r === 6 || c === 0 || c === 6 ||
        (r >= 2 && r <= 4 && c >= 2 && c <= 4)
          ? 1
          : 0;
      assert.equal(
        modules[top + r][left + c],
        expected,
        `Finder mismatch at (${top + r}, ${left + c})`
      );
    }
  }
}

/* ------------------------------------------------------------------ lightweight DOM / EventTarget harness for core/stage.js */

function makeFakeDomEnv(options = {}) {
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
  void stripComments;

  const storageMap = new Map();
  if (options.initialStorage) {
    for (const [k, v] of Object.entries(options.initialStorage)) {
      storageMap.set(k, v);
    }
  }

  const windowListeners = new Map();
  let nextTimerId = 1;
  let timeoutsCreated = 0;
  let intervalsCreated = 0;
  const activeTimers = new Map();
  const createdSockets = [];
  const toasts = [];
  const stageRevealEvents = [];
  const stageStatusEvents = [];
  const stageWishEvents = [];

  class FakeElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.className = '';
      this.dataset = {};
      this.attributes = {};
      this.children = [];
      this.parentNode = null;
      this.hidden = false;
      this.value = '';
      this.type = '';
      this.tabIndex = -1;
      this.listeners = new Map();
      this._textContent = '';
      this._innerHTML = '';
    }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k === 'class') this.className = String(v);
    }
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null;
    }
    get textContent() {
      return this._textContent;
    }
    set textContent(v) {
      this._textContent = String(v ?? '');
    }
    get innerHTML() {
      return this._innerHTML;
    }
    set innerHTML(html) {
      this._innerHTML = String(html);
      this.children = [];
      buildTreeFromHtml(this, this._innerHTML);
    }
    appendChild(child) {
      if (child.parentNode) {
        const idx = child.parentNode.children.indexOf(child);
        if (idx !== -1) child.parentNode.children.splice(idx, 1);
      }
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    addEventListener(type, fn) {
      const list = this.listeners.get(type) || [];
      list.push(fn);
      this.listeners.set(type, list);
    }
    dispatchEvent(ev) {
      const list = this.listeners.get(ev.type) || [];
      for (const fn of list.slice()) fn(ev);
    }
    focus() {
      document.activeElement = this;
    }
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    querySelectorAll(sel) {
      const results = [];
      const visit = (el) => {
        for (const ch of el.children) {
          if (matchesSelector(ch, sel)) results.push(ch);
          visit(ch);
        }
      };
      visit(this);
      return results;
    }
  }

  function matchesSelector(el, sel) {
    if (sel.startsWith('.')) {
      const cls = sel.slice(1);
      return el.className.split(/\s+/).includes(cls);
    }
    const inputName = /^input\[name="([^"]+)"\]$/.exec(sel);
    if (inputName) {
      return el.tagName === 'INPUT' && el.getAttribute('name') === inputName[1];
    }
    const dataAct = /^\[data-act="([^"]+)"\]$/.exec(sel);
    if (dataAct) {
      return el.getAttribute('data-act') === dataAct[1];
    }
    return el.tagName.toLowerCase() === sel.toLowerCase();
  }

  function buildTreeFromHtml(parent, html) {
    // Parse simple static HTML fragments used in core/stage.js cleanly for unit tests
    const tagRe = /<(\/?)([a-z0-9-]+)([^>]*)>/gi;
    const stack = [parent];
    let m;
    while ((m = tagRe.exec(html)) !== null) {
      const isClose = m[1] === '/';
      const tag = m[2].toLowerCase();
      const attrStr = m[3] || '';
      const selfClosing = attrStr.endsWith('/');
      if (isClose) {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const el = new FakeElement(tag);
      const attrRe = /([a-z0-9-]+)(?:="([^"]*)")?/gi;
      let am;
      while ((am = attrRe.exec(attrStr)) !== null) {
        const k = am[1];
        const v = am[2] !== undefined ? am[2] : '';
        if (k === 'hidden') el.hidden = true;
        else if (k === 'type') el.type = v;
        else if (k === 'class') el.className = v;
        el.setAttribute(k, v);
      }
      stack[stack.length - 1].appendChild(el);
      if (!selfClosing && tag !== 'input') {
        stack.push(el);
      }
    }
  }

  const body = new FakeElement('body');
  const head = new FakeElement('head');
  const documentElement = new FakeElement('html');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const document = {
    body,
    head,
    documentElement,
    activeElement: body,
    createElement: (tag) => new FakeElement(tag),
    contains: (node) => documentElement.contains(node),
    querySelector: (sel) => documentElement.querySelector(sel),
    querySelectorAll: (sel) => documentElement.querySelectorAll(sel)
  };

  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0; // CONNECTING
      this.sent = [];
      this.closedWith = null;
      this.onopen = null;
      this.onmessage = null;
      this.onerror = null;
      this.onclose = null;
      createdSockets.push(this);
    }
    send(data) {
      this.sent.push(JSON.parse(data));
    }
    close(code = 1000, reason = '') {
      this.readyState = 3;
      this.closedWith = { code, reason };
      if (typeof this.onclose === 'function') {
        this.onclose({ code, reason });
      }
    }
    _open() {
      this.readyState = 1;
      if (typeof this.onopen === 'function') this.onopen({});
    }
    _receive(obj) {
      if (typeof this.onmessage === 'function') {
        this.onmessage({ data: JSON.stringify(obj) });
      }
    }
    _drop(code = 1006, reason = '') {
      this.readyState = 3;
      if (typeof this.onclose === 'function') this.onclose({ code, reason });
    }
  }

  const WebSocketCtor = options.WebSocket || FakeWebSocket;
  const search = options.search || '';
  const location = {
    protocol: options.protocol || 'file:',
    origin: options.origin || 'null',
    search,
    pathname: '/index.html',
    href: options.href || ('file:///index.html' + search)
  };

  const trackedSetTimeout = (fn, ms) => {
    timeoutsCreated++;
    const id = nextTimerId++;
    const real = setTimeout(() => {
      activeTimers.delete(id);
      fn();
    }, ms);
    activeTimers.set(id, { kind: 'timeout', real, fn, ms });
    return id;
  };
  const trackedClearTimeout = (id) => {
    const entry = activeTimers.get(id);
    if (entry) {
      clearTimeout(entry.real);
      activeTimers.delete(id);
    }
  };
  const trackedSetInterval = (fn, ms) => {
    intervalsCreated++;
    const id = nextTimerId++;
    const real = setInterval(fn, ms);
    activeTimers.set(id, { kind: 'interval', real, fn, ms });
    return id;
  };
  const trackedClearInterval = (id) => {
    const entry = activeTimers.get(id);
    if (entry) {
      clearInterval(entry.real);
      activeTimers.delete(id);
    }
  };

  const windowObj = {
    document,
    location,
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    },
    matchMedia: () => ({ matches: false }),
    WebSocket: WebSocketCtor,
    URL,
    URLSearchParams,
    ResizeObserver: class { observe() {} disconnect() {} },
    performance: { now: () => Date.now() },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    setTimeout: options.realTimers === false ? (fn, ms) => {
      timeoutsCreated++;
      const id = nextTimerId++;
      activeTimers.set(id, { kind: 'timeout', fn, ms });
      return id;
    } : trackedSetTimeout,
    clearTimeout: options.realTimers === false ? (id) => activeTimers.delete(id) : trackedClearTimeout,
    setInterval: options.realTimers === false ? (fn, ms) => {
      intervalsCreated++;
      const id = nextTimerId++;
      activeTimers.set(id, { kind: 'interval', fn, ms });
      return id;
    } : trackedSetInterval,
    clearInterval: options.realTimers === false ? (id) => activeTimers.delete(id) : trackedClearInterval,
    console,
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    JSON,
    Promise,
    Error,
    addEventListener(type, fn, capture) {
      const list = windowListeners.get(type) || [];
      list.push({ fn, capture: !!capture });
      windowListeners.set(type, list);
    },
    removeEventListener(type, fn, capture) {
      const list = windowListeners.get(type) || [];
      windowListeners.set(
        type,
        list.filter((e) => e.fn !== fn || e.capture !== !!capture)
      );
    }
  };
  windowObj.window = windowObj;
  windowObj.globalThis = windowObj;

  const sandbox = vm.createContext(windowObj);

  vm.runInContext(NOEL_JS_SRC, sandbox);
  vm.runInContext(CONTRACT_JS_SRC, sandbox);
  vm.runInContext(STAGE_QR_SRC, sandbox);
  vm.runInContext(STAGE_JS_SRC, sandbox);

  const NOEL = windowObj.NOEL;
  NOEL.host = {
    isPhone: () => false,
    create(opts) {
      return {
        body: document.createElement('div'),
        setTitle() {},
        focus() {},
        close() { opts.onClose(); }
      };
    }
  };
  NOEL.events.on('desk:notify', (p) => toasts.push(p));
  NOEL.events.on('stage:reveal', (p) => stageRevealEvents.push(p));
  NOEL.events.on('stage:status', (p) => stageStatusEvents.push(p));
  NOEL.events.on('stage:wish', (p) => stageWishEvents.push(p));

  function dispatchKey(opts) {
    const ev = {
      type: 'keydown',
      key: opts.key || '',
      code: opts.code || '',
      altKey: !!opts.altKey,
      shiftKey: !!opts.shiftKey,
      ctrlKey: !!opts.ctrlKey,
      metaKey: !!opts.metaKey,
      isComposing: !!opts.isComposing,
      repeat: !!opts.repeat,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; }
    };
    const list = windowListeners.get('keydown') || [];
    for (const entry of list.filter((e) => e.capture)) {
      entry.fn(ev);
      if (ev.propagationStopped) return ev;
    }
    for (const entry of list.filter((e) => !e.capture)) {
      entry.fn(ev);
      if (ev.propagationStopped) return ev;
    }
    return ev;
  }

  return {
    NOEL,
    window: windowObj,
    document,
    storageMap,
    createdSockets,
    toasts,
    stageRevealEvents,
    stageStatusEvents,
    stageWishEvents,
    dispatchKey,
    metrics: () => ({
      wsCreated: createdSockets.length,
      timeoutsCreated,
      intervalsCreated,
      activeTimers: activeTimers.size,
      bodyChildren: body.children.length
    }),
    cleanup() {
      for (const s of createdSockets) {
        try {
          if (typeof s.close === 'function' && s.readyState !== 3) s.close();
        } catch {}
      }
      for (const entry of activeTimers.values()) {
        if (entry.real) {
          clearTimeout(entry.real);
          clearInterval(entry.real);
        }
      }
      activeTimers.clear();
    }
  };
}

/* ------------------------------------------------------------------ tests */

test('static checks: classic scripts only, zero network calls, zero emojis, index.html wired', () => {
  const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
  for (const [name, src] of [
    ['core/stage-qr.js', STAGE_QR_SRC],
    ['core/stage.js', STAGE_JS_SRC]
  ]) {
    const clean = stripComments(src);
    assert.equal(/^\s*(import|export)\s/m.test(clean), false, `${name} must not use ES module import/export`);
    assert.equal(/\bimport\s*\(/.test(clean), false, `${name} must not use dynamic import()`);
    assert.equal(/\bfetch\s*\(/.test(clean), false, `${name} must not use fetch()`);
    assert.equal(/\bXMLHttpRequest\b/.test(clean), false, `${name} must not use XMLHttpRequest`);
  }

  const emojiRe = /\p{Extended_Pictographic}/u;
  assert.equal(emojiRe.test(STAGE_QR_SRC), false, 'core/stage-qr.js must contain zero raw emojis');
  assert.equal(emojiRe.test(STAGE_JS_SRC), false, 'core/stage.js must contain zero raw emojis');
  assert.equal(emojiRe.test(STAGE_CSS_SRC), false, 'core/stage.css must contain zero raw emojis');

  assert.equal(/type=["']module["']/.test(INDEX_HTML_SRC), false);
  assert.equal(/(src|href)=["']https?:/.test(INDEX_HTML_SRC), false);
  assert.match(INDEX_HTML_SRC, /<link\s+rel="stylesheet"\s+href="core\/shell\.css">\s*<link\s+rel="stylesheet"\s+href="core\/stage\.css">/);
  assert.match(INDEX_HTML_SRC, /<script\s+src="core\/stage-qr\.js"><\/script>\s*<script\s+src="core\/stage\.js"><\/script>\s*<script\s+src="core\/boot\.js"><\/script>/);
});

test('stage-qr: valid QR sizes, finder/timing/alignment patterns, determinism & ISO/IEC 18004 full decode across Versions 1-10', () => {
  const qr = loadQrOnly();

  // Sample URLs & exact boundary payloads covering Versions 1 through 10 (up to 213 UTF-8 bytes)
  const cases = [
    { text: 'https://a.co', expectedVersion: 1, expectedSize: 21 },
    { text: '12345678901234', expectedVersion: 1, expectedSize: 21 },
    { text: '123456789012345', expectedVersion: 2, expectedSize: 25 },
    { text: 'https://santa.example.workers.dev', expectedVersion: 3, expectedSize: 29 },
    { text: 'https://santa.example.workers.dev/?room=north-pole', expectedVersion: 4, expectedSize: 33 },
    { text: 'https://santa.example.workers.dev/?room=north-pole&join=grade-12&theme=aurora', expectedVersion: 5, expectedSize: 37 },
    { text: 'https://santa.example.workers.dev/?room=north-pole&join=grade-12&theme=aurora&v=' + 'x'.repeat(18), expectedVersion: 6, expectedSize: 41 },
    { text: 'https://santa.example.workers.dev/?v=' + 'a'.repeat(80), expectedVersion: 7, expectedSize: 45 },
    { text: 'https://santa.example.workers.dev/?v=' + 'b'.repeat(110), expectedVersion: 8, expectedSize: 49 },
    { text: 'https://santa.example.workers.dev/?v=' + 'c'.repeat(135), expectedVersion: 9, expectedSize: 53 },
    { text: 'https://santa.example.workers.dev/?v=' + 'd'.repeat(170), expectedVersion: 10, expectedSize: 57 },
    { text: 'https://noel.example/?city=Québec&msg=Ångström' }
  ];

  for (const tc of cases) {
    const encoded = qr.encode(tc.text);
    const { size, modules, version } = encoded;
    if (tc.expectedVersion) assert.equal(version, tc.expectedVersion);
    if (tc.expectedSize) assert.equal(size, tc.expectedSize);
    assert.equal(size, 4 * version + 17);
    assert.equal(modules.length, size);
    for (const row of modules) assert.equal(row.length, size);

    // Finder patterns in top-left, top-right, bottom-left corners
    assertFinderAt(modules, 0, 0);
    assertFinderAt(modules, 0, size - 7);
    assertFinderAt(modules, size - 7, 0);

    // 1-module white separators around finders
    for (let i = 0; i < 8; i++) {
      assert.equal(modules[7][i], 0);
      assert.equal(modules[i][7], 0);
      assert.equal(modules[7][size - 1 - i], 0);
      assert.equal(modules[i][size - 8], 0);
      assert.equal(modules[size - 8][i], 0);
      assert.equal(modules[size - 1 - i][7], 0);
    }

    // Timing patterns on row 6 and col 6
    for (let i = 8; i < size - 8; i++) {
      const bit = i % 2 === 0 ? 1 : 0;
      assert.equal(modules[6][i], bit);
      assert.equal(modules[i][6], bit);
    }

    // Dark module
    assert.equal(modules[size - 8][8], 1);

    // Full independent decode + Reed-Solomon syndrome verification
    const decoded = decodeQrMatrix(modules);
    assert.equal(decoded, tc.text, `Decoded QR text must match input for "${tc.text}"`);
  }

  // Determinism & SVG checks
  const sample = 'https://santa.example.workers.dev/?a=1&b=2';
  const enc1 = qr.encode(sample);
  const enc2 = qr.encode(sample);
  assert.deepEqual(enc1, enc2);

  const svg1 = qr.toSvg(sample);
  const svg2 = qr.toSvg(sample);
  assert.equal(svg1, svg2);
  const expectedFull = enc1.size + 8; // default margin = 4 on both sides
  assert.match(svg1, new RegExp(`^<svg xmlns="http://www\\.w3\\.org/2000/svg" viewBox="0 0 ${expectedFull} ${expectedFull}"`));
  assert.match(svg1, /role="img"/);
  assert.match(svg1, /aria-label="QR code for https:\/\/santa\.example\.workers\.dev\/\?a=1&amp;b=2"/);
  assert.match(svg1, /<rect width="\d+" height="\d+" fill="#ffffff"\/>/);
  assert.match(svg1, /<path d="M[^"]+" fill="#090b0f"\/>/);

  // Guard invalid payloads
  assert.throws(() => qr.encode(''), /empty/i);
  assert.throws(() => qr.encode('x'.repeat(214)), /capacity/i);
});

test('stage.js: 100% dormant on load, config modal fallback, URL derivation, hotkeys, Escape & Kill-Switch', () => {
  const env = makeFakeDomEnv({ realTimers: false });
  try {
    // 100% dormant on initial load
    assert.deepEqual(env.metrics(), {
      wsCreated: 0,
      timeoutsCreated: 0,
      intervalsCreated: 0,
      activeTimers: 0,
      bodyChildren: 0
    });
    assert.equal(env.NOEL.stage.isActive(), false);
    assert.equal(env.stageStatusEvents.length, 0);

    // Subscriptions do not leak when opening/closing an app
    env.NOEL.defineSlots([{ id: 'probe-app', title: 'Probe', owner: 'test' }]);
    env.NOEL.registerApp({ id: 'probe-app', mount() {} });
    const baseSubs = env.NOEL._debug.subscriptions();
    env.NOEL.open('probe-app');
    assert.equal(env.NOEL.stage.activeApp(), 'probe-app');
    env.NOEL.close('probe-app');
    assert.equal(env.NOEL.stage.activeApp(), 'idle');
    assert.equal(env.NOEL._debug.subscriptions(), baseSubs);

    // Wrong modifiers are ignored
    const plainQ = env.dispatchKey({ key: 'q', code: 'KeyQ' });
    assert.equal(plainQ.defaultPrevented, false);
    assert.equal(env.metrics().wsCreated, 0);

    const ctrlAltShiftQ = env.dispatchKey({ key: 'Q', code: 'KeyQ', altKey: true, shiftKey: true, ctrlKey: true });
    assert.equal(ctrlAltShiftQ.defaultPrevented, false);
    assert.equal(env.NOEL.stage.isConfigOpen(), false);

    // Alt+Shift+Q with NO server URL opens presenter config modal without creating any WebSocket
    const openCfg = env.dispatchKey({ key: 'Œ', code: 'KeyQ', altKey: true, shiftKey: true });
    assert.equal(openCfg.defaultPrevented, true);
    assert.equal(env.NOEL.stage.isConfigOpen(), true);
    assert.equal(env.NOEL.stage.isQrOpen(), false);
    assert.equal(env.metrics().wsCreated, 0);

    // Escape closes config modal cleanly and calls preventDefault() so underlying 3D app stays open
    const escCfg = env.dispatchKey({ key: 'Escape', code: 'Escape' });
    assert.equal(escCfg.defaultPrevented, true);
    assert.equal(escCfg.propagationStopped, true);
    assert.equal(env.NOEL.stage.isConfigOpen(), false);
    assert.equal(env.document.body.children.length, 0);

    // Configure server URL + Admin Token (persisted in localStorage['noel:stage:config'])
    env.NOEL.stage.configure({
      wsUrl: 'wss://santa.example.workers.dev/ws',
      token: 'super-secret-token',
      redirectUrl: 'https://santa.example/thanks'
    });
    const saved = JSON.parse(env.storageMap.get('noel:stage:config'));
    assert.equal(saved.wsUrl, 'wss://santa.example.workers.dev/ws');
    assert.equal(saved.token, 'super-secret-token');

    // Derived Join URL strips /ws and NEVER leaks admin token
    assert.equal(env.NOEL.stage._debug.resolveJoinUrl(), 'https://santa.example.workers.dev/');
    assert.equal(
      env.NOEL.stage._debug.buildPresenterWsUrl(),
      'wss://santa.example.workers.dev/ws?role=presenter&token=super-secret-token'
    );

    // Still dormant until Alt+Shift+Q!
    assert.equal(env.metrics().wsCreated, 0);
    assert.equal(env.NOEL.stage.isActive(), false);

    // Open probe-app BEFORE activating, then press Alt+Shift+Q
    env.NOEL.open('probe-app');
    env.dispatchKey({ key: 'Œ', code: 'KeyQ', altKey: true, shiftKey: true });
    assert.equal(env.NOEL.stage.isActive(), true);
    assert.equal(env.NOEL.stage.isQrOpen(), true);
    assert.equal(env.createdSockets.length, 1);

    const sock = env.createdSockets[0];
    assert.equal(sock.url, 'wss://santa.example.workers.dev/ws?role=presenter&token=super-secret-token');

    // Verify QR overlay DOM: crisp SVG, short URL, zero admin buttons, zero emojis
    const qrDom = env.document.querySelector('.stage-qr');
    assert.ok(qrDom);
    assert.match(qrDom.querySelector('.stage-qr__frame').innerHTML, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.equal(qrDom.querySelector('.stage-qr__url').textContent, 'santa.example.workers.dev');
    assert.equal(qrDom.querySelector('.stage-qr__count').textContent, '0 phones connected');

    // Open socket and verify initial app_change sync
    sock._open();
    assert.deepEqual(sock.sent[0], { type: 'app_change', appId: 'probe-app' });

    // Inbound stage:status updates connected phone count live
    sock._receive({ type: 'stage:status', payload: { active: true, connectedCount: 37 } });
    assert.equal(qrDom.querySelector('.stage-qr__count').textContent, '37 phones connected');

    // Escape closes QR overlay while keeping Stage Mode & WebSocket active
    const escQr = env.dispatchKey({ key: 'Escape', code: 'Escape' });
    assert.equal(escQr.defaultPrevented, true);
    assert.equal(env.NOEL.stage.isQrOpen(), false);
    assert.equal(env.NOEL.stage.isActive(), true);

    // Alt+Shift+R emits stage:reveal locally AND sends reveal over WS, ignoring echo duplicate
    const plain = (v) => JSON.parse(JSON.stringify(v));
    env.dispatchKey({ key: '‰', code: 'KeyR', altKey: true, shiftKey: true });
    assert.equal(env.stageRevealEvents.length, 1);
    assert.deepEqual(plain(env.stageRevealEvents[0]), { appId: 'probe-app' });
    assert.deepEqual(sock.sent[1], { type: 'reveal', appId: 'probe-app' });
    sock._receive({ type: 'stage_reveal', appId: 'probe-app' });
    assert.equal(env.stageRevealEvents.length, 1, 'must not double-emit stage:reveal from server echo');

    // Mode-hint forwarding + all 10 stage:* inbound translations
    const allStageEvents = [];
    for (const evName of [
      'stage:telemetry-guess', 'stage:telemetry-react', 'stage:shooting-star',
      'stage:candy-user', 'stage:candy-gram', 'stage:sled-action',
      'stage:ornament-place', 'stage:tracker-vote'
    ]) {
      env.NOEL.events.on(evName, (p) => allStageEvents.push({ evName, p: plain(p) }));
    }
    env.NOEL.events.emit('stage:mode-hint', { appId: 'probe-app', phase: 'react' });
    assert.deepEqual(sock.sent[2], { type: 'mode_hint', appId: 'probe-app', phase: 'react' });

    sock._receive({ type: 'stage:telemetry-guess', payload: { userId: 'u1', username: 'Ada', avatar: {}, guess: 123 } });
    sock._receive({ type: 'stage:telemetry-react', payload: { side: 'gem', icon: 'gem', userId: 'u1' } });
    sock._receive({ type: 'stage:shooting-star', payload: { color: '#fde68a', userId: 'u1' } });
    sock._receive({ type: 'stage:candy-user', payload: { userId: 'u1', username: 'Ada', avatar: {} } });
    sock._receive({ type: 'stage:candy-gram', payload: { id: 'g1', fromUserId: null, fromUsername: null, toUserId: 'u2', toUsername: 'Leo', anonymous: true } });
    sock._receive({ type: 'stage:sled-action', payload: { grade: '11', action: 'boost', userId: 'u1' } });
    sock._receive({ type: 'stage:ornament-place', payload: { shape: 'star', color: '#ef4444', x: 0.5, y: 0.5, userId: 'u1' } });
    sock._receive({ type: 'stage:tracker-vote', payload: { kind: 'boost', userId: 'u1' } });
    assert.equal(allStageEvents.length, 8);

    // wishes_snapshot deduplicates unchanged wishes across reconnects
    const sampleWish = {
      id: 'w_1',
      userId: 'u_1',
      username: 'Maya',
      avatar: { shape: 'star', color: '#ef4444' },
      text: 'Snow day!',
      city: 'Vancouver, Canada',
      lat: 49.28,
      lon: -123.12,
      score: 92,
      tier: 'silver',
      isEdit: false
    };
    sock._receive({ type: 'wishes_snapshot', wishes: [sampleWish] });
    sock._receive({ type: 'wishes_snapshot', wishes: [sampleWish] });
    assert.equal(env.stageWishEvents.length, 1);
    sock._receive({ type: 'wishes_snapshot', wishes: [{ ...sampleWish, text: 'Snow day + cocoa!', isEdit: true }] });
    assert.equal(env.stageWishEvents.length, 2);

    // Opening wishlist-globe replays cached live wishes
    env.NOEL.defineSlots([{ id: 'wishlist-globe', title: 'Wishlist Globe', owner: 'test' }]);
    env.NOEL.registerApp({ id: 'wishlist-globe', mount() {} });
    env.NOEL.open('wishlist-globe');
    assert.equal(env.stageWishEvents.length, 3);
    assert.equal(env.stageWishEvents[2].text, 'Snow day + cocoa!');

    // Alt+Shift+O sends shows_over with configured redirectUrl
    env.dispatchKey({ key: 'Ø', code: 'KeyO', altKey: true, shiftKey: true });
    assert.deepEqual(sock.sent[4], { type: 'shows_over', redirectUrl: 'https://santa.example/thanks' });

    // Alt+Shift+C toggles config dialog
    env.dispatchKey({ key: 'Ç', code: 'KeyC', altKey: true, shiftKey: true });
    assert.equal(env.NOEL.stage.isConfigOpen(), true);
    env.dispatchKey({ key: 'Escape', code: 'Escape' });
    assert.equal(env.NOEL.stage.isConfigOpen(), false);

    // Alt+Shift+K: silent Kill-Switch -> hides overlay, sends kill_switch, closes WS, zero reconnect, zero toasts
    env.dispatchKey({ key: 'Q', code: 'KeyQ', altKey: true, shiftKey: true });
    assert.equal(env.NOEL.stage.isQrOpen(), true);
    env.dispatchKey({ key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    assert.equal(env.NOEL.stage.isActive(), false);
    assert.equal(env.NOEL.stage.isQrOpen(), false);
    assert.equal(env.document.body.children.length, 0);
    assert.deepEqual(sock.sent[5], { type: 'kill_switch' });
    assert.ok(sock.closedWith, 'WebSocket must be closed on Kill-Switch');
    assert.equal(env.metrics().activeTimers, 0, 'all ping & reconnect timers must be cleared on Kill-Switch');
    assert.deepEqual(plain(env.stageStatusEvents[env.stageStatusEvents.length - 1]), { active: false, connectedCount: 0 });
    assert.equal(env.toasts.length, 0, 'Kill-Switch must be completely silent (zero toasts)');
  } finally {
    env.cleanup();
  }
});

test('stage.js end-to-end with live local-dev-server: auth, phone count, wish, reveal, shows_over, kill_switch', async () => {
  const srv = await startLocalServer({
    port: 0,
    aiProvider: 'mock',
    mockLatencyMs: 10,
    adminToken: 'live-test-token',
    env: { MODERATION_FLUSH_MS: '40' }
  });

  let env = null;
  let phone = null;

  try {
    env = makeFakeDomEnv({
      WebSocket,
      search: `?stage=${encodeURIComponent(srv.wsUrl)}&stageToken=live-test-token`
    });

    phone = new WebSocket(`${srv.wsUrl}?role=phone&deviceId=dev-stage-test`);
    const phoneMessages = [];
    phone.addEventListener('message', (ev) => phoneMessages.push(JSON.parse(String(ev.data))));
    await new Promise((resolve, reject) => {
      phone.addEventListener('open', resolve, { once: true });
      phone.addEventListener('error', reject, { once: true });
    });

    const waitFor = async (pred, timeoutMs = 4000) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (pred()) return;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error('Timed out waiting for condition');
    };

    // Still dormant despite ?stage= query parameter!
    assert.equal(env.NOEL.stage.isActive(), false);
    assert.equal(env.metrics().wsCreated, 0);

    // Trigger Alt+Shift+KeyQ -> connects presenter WebSocket & shows QR
    env.dispatchKey({ key: 'Q', code: 'KeyQ', altKey: true, shiftKey: true });
    assert.equal(env.NOEL.stage.isActive(), true);
    assert.equal(env.NOEL.stage.isQrOpen(), true);

    // Wait for live stage:status with connectedCount === 1
    await waitFor(() => env.NOEL.stage.connectedCount() === 1);
    assert.equal(
      env.document.querySelector('.stage-qr__count').textContent,
      '1 phone connected'
    );

    // Open wishlist-globe -> phone receives stage_sync
    env.NOEL.defineSlots([{ id: 'wishlist-globe', title: 'Wishlist Globe', owner: 'test' }]);
    env.NOEL.registerApp({ id: 'wishlist-globe', mount() {} });
    env.NOEL.open('wishlist-globe');
    await waitFor(() => phoneMessages.some((m) => m.type === 'stage_sync' && m.appId === 'wishlist-globe'));

    // Phone submits wish -> presenter receives stage:wish on NOEL.events
    phone.send(JSON.stringify({
      type: 'wish_submit',
      requestId: 'req-live-1',
      username: 'Aria',
      text: 'Aurora lights for everyone!',
      city: 'Vancouver'
    }));
    await waitFor(() => env.stageWishEvents.some((w) => w.username === 'Aria'));

    // Presenter triggers Reveal -> phone receives stage_reveal
    env.dispatchKey({ key: 'R', code: 'KeyR', altKey: true, shiftKey: true });
    await waitFor(() => phoneMessages.some((m) => m.type === 'stage_reveal' && m.appId === 'wishlist-globe'));

    // Presenter triggers Show's Over -> phone receives shows_over
    env.NOEL.stage.configure({ redirectUrl: 'https://santa.example/done' });
    env.dispatchKey({ key: 'O', code: 'KeyO', altKey: true, shiftKey: true });
    await waitFor(() => phoneMessages.some((m) => m.type === 'shows_over' && m.redirectUrl === 'https://santa.example/done'));

    // Presenter triggers Kill-Switch -> shuts down silently
    env.dispatchKey({ key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
    assert.equal(env.NOEL.stage.isActive(), false);
    assert.equal(env.NOEL.stage.isQrOpen(), false);
    assert.equal(env.toasts.length, 0);
  } finally {
    if (phone) { try { phone.close(); } catch {} }
    if (env) env.cleanup();
    await srv.close();
  }
});

test('stage.js regression: synchronous stage:mode-hint during mount() is preserved across app:opened', async () => {
  // 1) Unit test: dormant mount -> activate, AND active mount -> app_change followed by mode_hint
  const env = makeFakeDomEnv({ realTimers: false });
  try {
    env.NOEL.stage.configure({ wsUrl: 'wss://santa.example.workers.dev/ws', token: 'tok' });
    env.NOEL.defineSlots([
      { id: 'sync-mount-app', title: 'Sync Mount', owner: 'test' },
      { id: 'plain-app', title: 'Plain App', owner: 'test' }
    ]);
    env.NOEL.registerApp({
      id: 'sync-mount-app',
      mount(_root, ctx) {
        ctx.events.emit('stage:mode-hint', {
          appId: 'sync-mount-app',
          phase: 'countdown',
          payload: { round: 1 }
        });
      }
    });
    env.NOEL.registerApp({ id: 'plain-app', mount() {} });

    // Case A: mount runs while dormant -> app:opened preserves activeModeHint -> activate sends app_change then mode_hint
    env.NOEL.open('sync-mount-app');
    env.dispatchKey({ key: 'Q', code: 'KeyQ', altKey: true, shiftKey: true });
    const sock = env.createdSockets[0];
    sock._open();
    assert.deepEqual(sock.sent, [
      { type: 'app_change', appId: 'sync-mount-app' },
      { type: 'mode_hint', appId: 'sync-mount-app', phase: 'countdown', payload: { round: 1 } }
    ]);

    // Case B: close and re-open while Stage Mode is ALREADY active -> app_change MUST be followed by mode_hint
    env.NOEL.close('sync-mount-app');
    sock.sent.length = 0;
    env.NOEL.open('sync-mount-app');
    const tail = sock.sent.slice(-2);
    assert.deepEqual(tail, [
      { type: 'app_change', appId: 'sync-mount-app' },
      { type: 'mode_hint', appId: 'sync-mount-app', phase: 'countdown', payload: { round: 1 } }
    ]);

    // Case C: opening a different app without mount-time mode-hint clears the previous app's hint
    env.NOEL.close('sync-mount-app');
    sock.sent.length = 0;
    env.NOEL.open('plain-app');
    assert.deepEqual(sock.sent, [{ type: 'app_change', appId: 'plain-app' }]);

    env.dispatchKey({ key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
  } finally {
    env.cleanup();
  }

  // 2) Live RoomEngine verification: phone receives the initial mount phase instead of 'idle'
  const srv = await startLocalServer({
    port: 0,
    aiProvider: 'mock',
    mockLatencyMs: 10,
    adminToken: 'sync-test-tok'
  });
  let liveEnv = null;
  let phone = null;
  try {
    liveEnv = makeFakeDomEnv({
      WebSocket,
      search: `?stage=${encodeURIComponent(srv.wsUrl)}&stageToken=sync-test-tok`
    });
    phone = new WebSocket(`${srv.wsUrl}?role=phone&deviceId=dev-sync-mount`);
    const phoneMessages = [];
    phone.addEventListener('message', (ev) => phoneMessages.push(JSON.parse(String(ev.data))));
    await new Promise((resolve, reject) => {
      phone.addEventListener('open', resolve, { once: true });
      phone.addEventListener('error', reject, { once: true });
    });

    liveEnv.NOEL.defineSlots([{ id: 'sync-mount-app', title: 'Sync Mount', owner: 'test' }]);
    liveEnv.NOEL.registerApp({
      id: 'sync-mount-app',
      mount(_root, ctx) {
        ctx.events.emit('stage:mode-hint', { appId: 'sync-mount-app', phase: 'ornaments' });
      }
    });

    // Activate Stage Mode first, wait for presenter WS open, then open sync-mount-app
    liveEnv.dispatchKey({ key: 'Q', code: 'KeyQ', altKey: true, shiftKey: true });
    const waitFor = async (pred, timeoutMs = 4000) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (pred()) return;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error('Timed out waiting for condition');
    };
    await waitFor(() => liveEnv.NOEL.stage._debug.wsState() === 'open');

    liveEnv.NOEL.open('sync-mount-app');
    await waitFor(() =>
      phoneMessages.some((m) => m.type === 'stage_sync' && m.appId === 'sync-mount-app' && m.phase === 'ornaments')
    );
    assert.equal(srv.room.activeAppId, 'sync-mount-app');
    assert.equal(srv.room.activePhase, 'ornaments');

    liveEnv.dispatchKey({ key: 'K', code: 'KeyK', altKey: true, shiftKey: true });
  } finally {
    if (phone) { try { phone.close(); } catch {} }
    if (liveEnv) liveEnv.cleanup();
    await srv.close();
  }
});
