/*
 * core/stage-qr.js: Offline ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1-10).
 * Classic IIFE script (no import/export, no network calls).
 * Exposes NOEL.stageQR = { encode(text) -> { version, size, mask, modules }, toSvg(text, opts) -> svgString }.
 */
(function (root) {
  'use strict';

  var MAX_BYTES = 213; // Version 10-M Byte mode capacity

  // Level M version table (ISO/IEC 18004 Table 7 & Table 9):
  // total = total codewords, g1c/g1d = Group 1 blocks/data, g2c/g2d = Group 2 blocks/data, ec = EC codewords per block.
  var VERSIONS = [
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

  // GF(256) log/antilog tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
  var GF_EXP = new Array(512);
  var GF_LOG = new Array(256);
  (function initGalois() {
    var x = 1;
    var i;
    GF_LOG[0] = 0;
    for (i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_EXP[i + 255] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    GF_EXP[510] = GF_EXP[0];
    GF_EXP[511] = GF_EXP[1];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  var rsGenCache = {};
  function rsGenerator(ecCount) {
    if (rsGenCache[ecCount]) return rsGenCache[ecCount];
    var g = [1];
    var i, j, next;
    for (i = 0; i < ecCount; i++) {
      next = new Array(g.length + 1);
      for (j = 0; j < next.length; j++) next[j] = 0;
      for (j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= gfMul(g[j], GF_EXP[i]);
      }
      g = next;
    }
    rsGenCache[ecCount] = g;
    return g;
  }

  function rsRemainder(data, ecCount) {
    var gen = rsGenerator(ecCount);
    var rem = new Array(ecCount);
    var i, j, factor;
    for (i = 0; i < ecCount; i++) rem[i] = 0;
    for (i = 0; i < data.length; i++) {
      factor = data[i] ^ rem[0];
      for (j = 0; j < ecCount - 1; j++) rem[j] = rem[j + 1];
      rem[ecCount - 1] = 0;
      if (factor !== 0) {
        for (j = 0; j < ecCount; j++) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  function utf8Bytes(str) {
    var out = [];
    var i, c, c2, cp;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff) {
        if (i + 1 < str.length) {
          c2 = str.charCodeAt(i + 1);
          if (c2 >= 0xdc00 && c2 <= 0xdfff) {
            cp = 0x10000 + (((c - 0xd800) << 10) | (c2 - 0xdc00));
            out.push(
              0xf0 | (cp >> 18),
              0x80 | ((cp >> 12) & 0x3f),
              0x80 | ((cp >> 6) & 0x3f),
              0x80 | (cp & 0x3f)
            );
            i++;
            continue;
          }
        }
        out.push(0xef, 0xbf, 0xbd);
      } else if (c >= 0xdc00 && c <= 0xdfff) {
        out.push(0xef, 0xbf, 0xbd);
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  function dataCodewordCount(spec) {
    return spec.g1c * spec.g1d + spec.g2c * spec.g2d;
  }

  function selectVersion(byteLen) {
    var v, spec, totalDataBits, headerBits, capBytes;
    for (v = 1; v < VERSIONS.length; v++) {
      spec = VERSIONS[v];
      totalDataBits = dataCodewordCount(spec) * 8;
      headerBits = 4 + (v <= 9 ? 8 : 16);
      capBytes = Math.floor((totalDataBits - headerBits) / 8);
      if (byteLen <= capBytes) return spec;
    }
    throw new Error('QR payload exceeds maximum capacity (' + MAX_BYTES + ' UTF-8 bytes)');
  }

  function buildDataCodewords(bytes, spec) {
    var totalData = dataCodewordCount(spec);
    var totalBits = totalData * 8;
    var bits = [];
    var i, b, term;

    function pushBits(val, len) {
      for (var k = len - 1; k >= 0; k--) {
        bits.push((val >>> k) & 1);
      }
    }

    pushBits(4, 4); // Byte mode indicator (0100)
    pushBits(bytes.length, spec.v <= 9 ? 8 : 16);
    for (i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }

    term = Math.min(4, totalBits - bits.length);
    for (i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    var cw = [];
    for (i = 0; i < bits.length; i += 8) {
      b = 0;
      for (var k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
      cw.push(b);
    }
    var pad = [0xec, 0x11];
    var p = 0;
    while (cw.length < totalData) {
      cw.push(pad[p]);
      p ^= 1;
    }
    return cw;
  }

  function interleaveCodewords(dataCw, spec) {
    var blocks = [];
    var offset = 0;
    var i, slice;
    for (i = 0; i < spec.g1c; i++) {
      slice = dataCw.slice(offset, offset + spec.g1d);
      offset += spec.g1d;
      blocks.push({ data: slice, ec: rsRemainder(slice, spec.ec) });
    }
    for (i = 0; i < spec.g2c; i++) {
      slice = dataCw.slice(offset, offset + spec.g2d);
      offset += spec.g2d;
      blocks.push({ data: slice, ec: rsRemainder(slice, spec.ec) });
    }

    var out = [];
    var maxDataLen = spec.g2c > 0 ? spec.g2d : spec.g1d;
    var b;
    for (i = 0; i < maxDataLen; i++) {
      for (b = 0; b < blocks.length; b++) {
        if (i < blocks[b].data.length) out.push(blocks[b].data[i]);
      }
    }
    for (i = 0; i < spec.ec; i++) {
      for (b = 0; b < blocks.length; b++) {
        out.push(blocks[b].ec[i]);
      }
    }
    return out;
  }

  function bchFormatInfo(maskId) {
    // Level M = 00 -> 5-bit data = (0 << 3) | maskId
    var data = maskId & 7;
    var d = data << 10;
    for (var bit = 14; bit >= 10; bit--) {
      if ((d >>> bit) & 1) d ^= 0x537 << (bit - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersionInfo(version) {
    var d = version << 12;
    for (var bit = 17; bit >= 12; bit--) {
      if ((d >>> bit) & 1) d ^= 0x1f25 << (bit - 12);
    }
    return (version << 12) | d;
  }

  var MASKS = [
    function (r, c) { return (r + c) % 2 === 0; },
    function (r)    { return r % 2 === 0; },
    function (_, c) { return c % 3 === 0; },
    function (r, c) { return (r + c) % 3 === 0; },
    function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
    function (r, c) { return ((r * c) % 2) + ((r * c) % 3) === 0; },
    function (r, c) { return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; },
    function (r, c) { return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; }
  ];

  function createMatrix(size, fill) {
    var m = new Array(size);
    for (var r = 0; r < size; r++) {
      var row = new Array(size);
      for (var c = 0; c < size; c++) row[c] = fill;
      m[r] = row;
    }
    return m;
  }

  function cloneMatrix(m) {
    var out = new Array(m.length);
    for (var r = 0; r < m.length; r++) out[r] = m[r].slice();
    return out;
  }

  function drawFunctionPatterns(spec) {
    var size = 4 * spec.v + 17;
    var modules = createMatrix(size, 0);
    var isFunc = createMatrix(size, false);

    function setFunc(r, c, dark) {
      modules[r][c] = dark ? 1 : 0;
      isFunc[r][c] = true;
    }

    // 3 Finder patterns + 1-module white separators
    var finders = [[0, 0], [0, size - 7], [size - 7, 0]];
    var f, dr, dc, rr, cc, dark;
    for (f = 0; f < finders.length; f++) {
      var top = finders[f][0];
      var left = finders[f][1];
      for (dr = -1; dr <= 7; dr++) {
        for (dc = -1; dc <= 7; dc++) {
          rr = top + dr;
          cc = left + dc;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
          if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
            setFunc(rr, cc, 0);
          } else {
            dark = dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
              (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
            setFunc(rr, cc, dark ? 1 : 0);
          }
        }
      }
    }

    // Alignment patterns (Version >= 2)
    var align = spec.align;
    var ar, ac, r0, c0;
    for (ar = 0; ar < align.length; ar++) {
      for (ac = 0; ac < align.length; ac++) {
        r0 = align[ar];
        c0 = align[ac];
        if ((r0 <= 8 && c0 <= 8) || (r0 <= 8 && c0 >= size - 8) || (r0 >= size - 8 && c0 <= 8)) {
          continue;
        }
        for (dr = -2; dr <= 2; dr++) {
          for (dc = -2; dc <= 2; dc++) {
            dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1 ? 1 : 0;
            setFunc(r0 + dr, c0 + dc, dark);
          }
        }
      }
    }

    // Timing patterns
    for (var i = 8; i < size - 8; i++) {
      dark = (i % 2 === 0) ? 1 : 0;
      if (!isFunc[6][i]) setFunc(6, i, dark);
      if (!isFunc[i][6]) setFunc(i, 6, dark);
    }

    // Dark module
    setFunc(size - 8, 8, 1);

    // Reserve format information strips
    for (i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunc(8, i, 0);
        setFunc(i, 8, 0);
      }
    }
    for (i = 0; i < 7; i++) setFunc(size - 1 - i, 8, 0);
    for (i = 0; i < 8; i++) setFunc(8, size - 8 + i, 0);

    // Version information (Version >= 7)
    if (spec.v >= 7) {
      var verBits = bchVersionInfo(spec.v);
      for (i = 0; i < 18; i++) {
        var bit = (verBits >>> i) & 1;
        var a = Math.floor(i / 3);
        var b = size - 11 + (i % 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    return { size: size, modules: modules, isFunc: isFunc };
  }

  function placeDataBits(modules, isFunc, codewords) {
    var size = modules.length;
    var totalBits = codewords.length * 8;
    var bitIdx = 0;
    var dir = -1;
    var col, row, dc, cc, bit;

    for (col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (row = dir < 0 ? size - 1 : 0; row >= 0 && row < size; row += dir) {
        for (dc = 0; dc < 2; dc++) {
          cc = col - dc;
          if (!isFunc[row][cc]) {
            bit = bitIdx < totalBits ? ((codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1) : 0;
            modules[row][cc] = bit;
            bitIdx++;
          }
        }
      }
      dir = -dir;
    }
  }

  function applyFormatBits(modules, maskId) {
    var size = modules.length;
    var fmt = bchFormatInfo(maskId);
    var i, bit;
    // Bit 14 (MSB) down to 0 (LSB)
    for (i = 0; i < 15; i++) {
      bit = (fmt >>> i) & 1;
      // Copy 1 (top-left)
      if (i < 6) modules[i][8] = bit;
      else if (i < 8) modules[i + 1][8] = bit;
      else if (i === 8) modules[8][7] = bit;
      else modules[8][14 - i] = bit;

      // Copy 2 (top-right and bottom-left)
      if (i < 8) modules[8][size - 1 - i] = bit;
      else modules[size - 15 + i][8] = bit;
    }
  }

  function scorePenalty(modules) {
    var size = modules.length;
    var penalty = 0;
    var r, c, runVal, runLen, darkCount = 0;

    // N1: 5+ consecutive same-color modules in rows and columns
    for (r = 0; r < size; r++) {
      runVal = modules[r][0];
      runLen = 1;
      for (c = 1; c < size; c++) {
        if (modules[r][c] === runVal) {
          runLen++;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runVal = modules[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }

    for (c = 0; c < size; c++) {
      runVal = modules[0][c];
      runLen = 1;
      for (r = 1; r < size; r++) {
        if (modules[r][c] === runVal) {
          runLen++;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runVal = modules[r][c];
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }

    // N2: 2x2 same-color blocks
    for (r = 0; r < size - 1; r++) {
      for (c = 0; c < size - 1; c++) {
        var v = modules[r][c];
        if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }

    // N3: 1:1:3:1:1 finder-like pattern with 4 light modules on either side
    function matchFinderWindow(getter, len) {
      var hits = 0;
      for (var i = 0; i <= len - 11; i++) {
        if (
          getter(i) === 1 && getter(i + 1) === 0 && getter(i + 2) === 1 &&
          getter(i + 3) === 1 && getter(i + 4) === 1 && getter(i + 5) === 0 &&
          getter(i + 6) === 1 && getter(i + 7) === 0 && getter(i + 8) === 0 &&
          getter(i + 9) === 0 && getter(i + 10) === 0
        ) hits++;
        if (
          getter(i) === 0 && getter(i + 1) === 0 && getter(i + 2) === 0 &&
          getter(i + 3) === 0 && getter(i + 4) === 1 && getter(i + 5) === 0 &&
          getter(i + 6) === 1 && getter(i + 7) === 1 && getter(i + 8) === 1 &&
          getter(i + 9) === 0 && getter(i + 10) === 1
        ) hits++;
      }
      return hits;
    }

    for (r = 0; r < size; r++) {
      penalty += 40 * matchFinderWindow(function (i) { return modules[r][i]; }, size);
      for (c = 0; c < size; c++) {
        if (modules[r][c]) darkCount++;
      }
    }
    for (c = 0; c < size; c++) {
      penalty += 40 * matchFinderWindow(function (i) { return modules[i][c]; }, size);
    }

    // N4: dark ratio deviation from 50%
    var pct = (darkCount * 100) / (size * size);
    var prev5 = Math.floor(pct / 5) * 5;
    var next5 = prev5 + 5;
    penalty += Math.min(Math.abs(prev5 - 50), Math.abs(next5 - 50)) * 2;

    return penalty;
  }

  function encode(text) {
    var input = text == null ? '' : String(text);
    if (!input.length) throw new Error('QR payload must not be empty');
    var bytes = utf8Bytes(input);
    var spec = selectVersion(bytes.length);
    var dataCw = buildDataCodewords(bytes, spec);
    var finalCw = interleaveCodewords(dataCw, spec);

    var base = drawFunctionPatterns(spec);
    placeDataBits(base.modules, base.isFunc, finalCw);

    var bestMask = 0;
    var bestPenalty = Infinity;
    var bestModules = null;
    var m, r, c, candidate, pen;

    for (m = 0; m < 8; m++) {
      candidate = cloneMatrix(base.modules);
      var fn = MASKS[m];
      for (r = 0; r < base.size; r++) {
        for (c = 0; c < base.size; c++) {
          if (!base.isFunc[r][c] && fn(r, c)) {
            candidate[r][c] ^= 1;
          }
        }
      }
      applyFormatBits(candidate, m);
      pen = scorePenalty(candidate);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestMask = m;
        bestModules = candidate;
      }
    }

    return {
      version: spec.v,
      size: base.size,
      mask: bestMask,
      modules: bestModules
    };
  }

  function escapeXmlAttr(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function toSvg(text, opts) {
    var o = opts && typeof opts === 'object' ? opts : {};
    var margin = typeof o.margin === 'number' && o.margin >= 0 ? Math.floor(o.margin) : 4;
    var dark = typeof o.dark === 'string' && o.dark ? o.dark : '#090b0f';
    var light = typeof o.light === 'string' && o.light ? o.light : '#ffffff';
    var qr = encode(text);
    var size = qr.size;
    var full = size + margin * 2;
    var parts = [];
    var r, c, start, run;

    for (r = 0; r < size; r++) {
      var row = qr.modules[r];
      c = 0;
      while (c < size) {
        if (!row[c]) {
          c++;
          continue;
        }
        start = c;
        while (c < size && row[c]) c++;
        run = c - start;
        parts.push('M' + (start + margin) + ',' + (r + margin) + 'h' + run + 'v1h-' + run + 'z');
      }
    }

    var cls = typeof o.className === 'string' && o.className ? ' class="' + escapeXmlAttr(o.className) + '"' : '';
    var label = escapeXmlAttr('QR code for ' + String(text));
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + full + ' ' + full + '"' +
      cls + ' role="img" aria-label="' + label + '" shape-rendering="crispEdges">' +
      '<rect width="' + full + '" height="' + full + '" fill="' + escapeXmlAttr(light) + '"/>' +
      '<path d="' + parts.join('') + '" fill="' + escapeXmlAttr(dark) + '"/>' +
      '</svg>'
    );
  }

  var host = root.NOEL || (root.NOEL = {});
  host.stageQR = {
    encode: encode,
    toSvg: toSvg,
    maxBytes: MAX_BYTES
  };
})(typeof window !== 'undefined' ? window : globalThis);
