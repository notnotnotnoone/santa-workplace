/*
 * apps/clausbook/art.js: the ClausBook's picture set, drawn as inline SVG (no emoji, no image files).
 *
 * One hidden sprite holds every gradient and icon once; the rest of the app draws with <use href="#cb-i-...">.
 * Colours come from the palette in app.css (var(--cb-...)), never written here.
 * Classic script: sets one global, CLAUSBOOK_ART.
 */
(function () {
  'use strict';

  function st(o, v, a) { return '<stop offset="' + o + '" style="stop-color:var(--cb-' + v + ')' + (a != null ? ';stop-opacity:' + a : '') + '"/>'; }
  function lg(id, x1, y1, x2, y2, stops) {
    return '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '">' + stops.join('') + '</linearGradient>';
  }
  function rg(id, cx, cy, r, stops, fx, fy) {
    return '<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '"' +
      (fx != null ? ' fx="' + fx + '" fy="' + fy + '"' : '') + '>' + stops.join('') + '</radialGradient>';
  }
  function f(v, a) { return 'style="fill:var(--cb-' + v + ')' + (a != null ? ';fill-opacity:' + a : '') + '"'; }
  function s(v, w, a) { return 'style="fill:none;stroke:var(--cb-' + v + ');stroke-width:' + w + (a != null ? ';stroke-opacity:' + a : '') + '"'; }
  function sym(id, body, vb) { return '<symbol id="cb-i-' + id + '" viewBox="' + (vb || '0 0 128 128') + '">' + body + '</symbol>'; }

  /* The Claus emblem: the same six-armed snowflake the Claus store wears. */
  var FLAKE = '<g fill="none" stroke="currentColor" stroke-linecap="round">' +
    '<path d="M0-7.5V7.5M-6.5-3.75 6.5 3.75M-6.5 3.75 6.5-3.75"/>' +
    '<path d="M-2-6 0-4 2-6M-2 6 0 4 2 6M-6.2-.9-3.5-2-4.2-4.6M6.2.9 3.5 2 4.2 4.6M-6.2.9-3.5 2-4.2 4.6M6.2-.9 3.5-2 4.2-4.6"/></g>';

  var defs = [
    /* shared */
    lg('cbg-gloss', 0, 0, 0, 1, [st(0, 'white', 0.95), st(1, 'white', 0.05)]),
    lg('cbg-floor', 0, 0, 0, 1, [st(0, 'black', 0.45), st(1, 'black', 0)]),
    rg('cbg-shadow', 0.5, 0.5, 0.5, [st(0, 'black', 0.5), st(1, 'black', 0)]),
    lg('cbg-chrome', 0, 0, 0, 1, [st(0, 'chrome-1'), st(0.45, 'chrome-2'), st(0.55, 'chrome-3'), st(1, 'chrome-1')]),
    lg('cbg-chrome-ring', 0, 0, 0, 1, [st(0, 'chrome-1'), st(0.5, 'chrome-3'), st(1, 'chrome-4')]),
    /* Sleighfari */
    rg('cbg-dial', 0.5, 0.42, 0.62, [st(0, 'aqua-1'), st(0.45, 'aqua-2'), st(0.85, 'aqua-4'), st(1, 'aqua-5')]),
    lg('cbg-needle-n', 0, 0, 1, 0, [st(0, 'red-1'), st(0.5, 'red-2'), st(0.5, 'red-3'), st(1, 'red-2')]),
    lg('cbg-needle-s', 0, 0, 1, 0, [st(0, 'white'), st(0.5, 'snow-2'), st(0.5, 'chrome-2'), st(1, 'white')]),
    /* Claus bag */
    lg('cbg-bag', 0, 0, 1, 1, [st(0, 'white'), st(0.55, 'snow-2'), st(1, 'chrome-3')]),
    lg('cbg-bag-side', 0, 0, 1, 0, [st(0, 'chrome-2'), st(1, 'chrome-3')]),
    /* Elfdeed case */
    lg('cbg-case', 0, 0, 0, 1, [st(0, 'elf-1'), st(0.5, 'elf-2'), st(1, 'elf-3')]),
    lg('cbg-gold', 0, 0, 0, 1, [st(0, 'gold-1'), st(1, 'gold-2')]),
    /* Notes */
    lg('cbg-note', 0, 0, 0, 1, [st(0, 'yellow-1'), st(1, 'yellow-2')]),
    lg('cbg-note-b', 0, 0, 0, 1, [st(0, 'blue-note'), st(1, 'aqua-1')]),
    lg('cbg-note-p', 0, 0, 0, 1, [st(0, 'pink-1'), st(1, 'pink-2')]),
    /* Trash */
    lg('cbg-bin', 0, 0, 1, 0, [st(0, 'chrome-3', 0.9), st(0.3, 'chrome-1', 0.55), st(0.7, 'chrome-2', 0.5), st(1, 'chrome-4', 0.9)]),
    lg('cbg-paper', 0, 0, 1, 1, [st(0, 'white'), st(1, 'snow-2')]),
    /* Portrait */
    rg('cbg-pic-bg', 0.5, 0.3, 0.9, [st(0, 'teal'), st(0.6, 'night-2'), st(1, 'night-1')]),
    rg('cbg-face', 0.45, 0.4, 0.6, [st(0, 'skin'), st(1, 'skin-2')]),
    lg('cbg-hat', 0, 0, 1, 1, [st(0, 'red-1'), st(0.5, 'red-2'), st(1, 'red-3')]),
    lg('cbg-beard', 0, 0, 0, 1, [st(0, 'white'), st(1, 'snow-2')]),
    /* Weather */
    lg('cbg-aur', 0, 1, 0, 0, [st(0, 'emerald', 0.95), st(0.6, 'teal', 0.5), st(1, 'ice', 0)]),
    rg('cbg-moon', 0.4, 0.35, 0.7, [st(0, 'white'), st(1, 'snow-2')]),
    /* Firewall shield */
    lg('cbg-shield', 0, 0, 0, 1, [st(0, 'red-1'), st(0.55, 'red-2'), st(1, 'red-3')]),
    /* Sleddit */
    rg('cbg-sled', 0.5, 0.32, 0.7, [st(0, 'orange-1'), st(0.6, 'orange-2'), st(1, 'orange-3')]),
    /* Elfipedia */
    rg('cbg-wiki', 0.42, 0.34, 0.7, [st(0, 'white'), st(0.7, 'snow-2'), st(1, 'chrome-3')]),
    /* Claus Street */
    lg('cbg-street', 0, 0, 0, 1, [st(0, 'chrome-4'), st(0.5, 'night-2'), st(1, 'night-1')])
  ].join('');

  var GLOSS_DOT = '<ellipse cx="64" cy="40" rx="40" ry="24" fill="url(#cbg-gloss)" opacity=".55"/>';

  var ticks = '';
  for (var k = 0; k < 24; k++) {
    var big = k % 6 === 0;
    ticks += '<line x1="64" y1="' + (big ? 22 : 24) + '" x2="64" y2="' + (big ? 31 : 28) + '" transform="rotate(' + (k * 15) + ' 64 64)" ' + s('white', big ? 2.6 : 1.4, big ? 0.95 : 0.7) + ' stroke-linecap="round"/>';
  }

  var symbols = [
    sym('flake', '<g transform="translate(8 8)" stroke-width="1.5">' + FLAKE + '</g>', '0 0 16 16'),

    sym('sleighfari',
      '<ellipse cx="64" cy="118" rx="44" ry="6" fill="url(#cbg-shadow)"/>' +
      '<circle cx="64" cy="64" r="58" fill="url(#cbg-chrome-ring)"/>' +
      '<circle cx="64" cy="64" r="54" fill="url(#cbg-chrome)"/>' +
      '<circle cx="64" cy="64" r="47" fill="url(#cbg-dial)"/>' +
      ticks +
      '<g transform="rotate(40 64 64)">' +
        '<path d="M64 18 72 64H56Z" fill="url(#cbg-needle-n)"/>' +
        '<path d="M56 64H72L64 110Z" fill="url(#cbg-needle-s)"/>' +
      '</g>' +
      '<circle cx="64" cy="64" r="7.5" ' + f('white') + '/>' +
      '<g transform="translate(64 64) scale(.62)" style="color:var(--cb-aqua-4)" stroke-width="2.2">' + FLAKE + '</g>' +
      '<path d="M22 50a44 44 0 0 1 84 0c-10-8-25-13-42-13S32 42 22 50Z" fill="url(#cbg-gloss)" opacity=".75"/>'),

    sym('claus',
      '<ellipse cx="64" cy="120" rx="42" ry="5" fill="url(#cbg-shadow)"/>' +
      '<path d="M44 40c0-14 8-24 20-24s20 10 20 24" ' + s('chrome-4', 4) + ' stroke-linecap="round"/>' +
      '<path d="M96 38 108 46 104 116 92 118Z" fill="url(#cbg-bag-side)"/>' +
      '<path d="M22 38H96L92 118H26Z" fill="url(#cbg-bag)"/>' +
      '<path d="M22 38H96L95.4 50H22.6Z" ' + f('white', 0.7) + '/>' +
      '<path d="M44 40c0 6 2 9 4 10M84 40c0 6-2 9-4 10" ' + s('chrome-4', 3) + ' stroke-linecap="round"/>' +
      '<circle cx="48" cy="50" r="2.6" ' + f('chrome-4') + '/><circle cx="80" cy="50" r="2.6" ' + f('chrome-4') + '/>' +
      '<g transform="translate(59 84) scale(2.5)" style="color:var(--cb-ink)" stroke-width="1.4">' + FLAKE + '</g>' +
      '<path d="M22 38H96L94 70C70 62 46 64 24 74Z" fill="url(#cbg-gloss)" opacity=".35"/>'),

    sym('elfdeed',
      '<ellipse cx="64" cy="118" rx="48" ry="6" fill="url(#cbg-shadow)"/>' +
      '<path d="M48 36V28a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v8" ' + s('elf-3', 6) + '/>' +
      '<rect x="12" y="34" width="104" height="78" rx="12" fill="url(#cbg-case)"/>' +
      '<rect x="12.5" y="34.5" width="103" height="77" rx="11.5" ' + s('white', 1, 0.35) + '/>' +
      '<path d="M12 66H116" ' + s('elf-3', 3, 0.8) + '/>' +
      '<rect x="54" y="58" width="20" height="16" rx="3" fill="url(#cbg-gold)"/>' +
      '<rect x="58" y="64" width="12" height="3" rx="1.5" ' + f('elf-3', 0.6) + '/>' +
      '<path d="M24 34h80a12 12 0 0 1 12 12v8c-30-10-74-10-104 0v-8a12 12 0 0 1 12-12Z" fill="url(#cbg-gloss)" opacity=".55"/>' +
      '<g transform="translate(96 92) scale(.9)"><path d="M0-12 10 8H-10Z" ' + f('emerald') + '/><circle cx="0" cy="-13" r="3.4" ' + f('white') + '/><rect x="-11" y="6" width="22" height="5" rx="2.5" ' + f('white') + '/></g>'),

    sym('sleddit',
      '<ellipse cx="64" cy="120" rx="42" ry="5" fill="url(#cbg-shadow)"/>' +
      '<circle cx="64" cy="62" r="54" fill="url(#cbg-sled)"/>' +
      '<circle cx="64" cy="62" r="53.5" ' + s('white', 1, 0.35) + '/>' +
      '<path d="M30 72H86c8 0 12-6 12-12" ' + s('white', 6) + ' stroke-linecap="round"/>' +
      '<path d="M38 72V60M58 72V60M78 72V60" ' + s('white', 5) + ' stroke-linecap="round"/>' +
      '<path d="M34 60H82l-6-18H46Z" ' + f('white') + '/>' +
      '<circle cx="86" cy="34" r="6" ' + f('white') + '/><path d="M70 42 84 34" ' + s('white', 3) + ' stroke-linecap="round"/>' +
      '<path d="M16 56a48 44 0 0 1 96 0C98 44 82 38 64 38S30 44 16 56Z" fill="url(#cbg-gloss)" opacity=".6"/>'),

    sym('elfipedia',
      '<ellipse cx="64" cy="120" rx="40" ry="5" fill="url(#cbg-shadow)"/>' +
      '<circle cx="64" cy="62" r="54" fill="url(#cbg-wiki)"/>' +
      '<g ' + s('chrome-4', 1.6, 0.55) + '><path d="M10 62H118M64 8V116"/><path d="M64 8C40 30 40 94 64 116M64 8C88 30 88 94 64 116"/><path d="M18 34C46 44 82 44 110 34M18 90C46 80 82 80 110 90"/></g>' +
      '<path d="M64 8C93.8 8 118 32.2 118 62 104 54 96 40 96 26 86 30 82 22 78 10Z" ' + f('white') + ' opacity=".9"/>' +
      '<text x="64" y="80" text-anchor="middle" style="font:bold 50px Georgia,serif;fill:var(--cb-ink)">E</text>' +
      '<path d="M18 50a48 44 0 0 1 92 0C96 40 80 34 64 34S32 40 18 50Z" fill="url(#cbg-gloss)" opacity=".6"/>'),

    sym('claus-street',
      '<ellipse cx="64" cy="120" rx="46" ry="5" fill="url(#cbg-shadow)"/>' +
      '<rect x="10" y="10" width="108" height="108" rx="26" fill="url(#cbg-street)"/>' +
      '<rect x="10.5" y="10.5" width="107" height="107" rx="25.5" ' + s('white', 1, 0.35) + '/>' +
      '<path d="M26 40H102M26 64H102M26 88H102" ' + s('chrome-4', 1.4, 0.55) + '/>' +
      '<path d="M26 92 46 72 62 82 84 52 102 34" ' + s('emerald', 7) + ' stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M88 32H104V48" ' + s('emerald', 7) + ' stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="46" cy="72" r="4.6" ' + f('gold-1') + '/><circle cx="84" cy="52" r="4.6" ' + f('gold-1') + '/>' +
      '<path d="M16 50a48 38 0 0 1 96 0C98 40 82 34 64 34S30 40 16 50Z" fill="url(#cbg-gloss)" opacity=".5"/>'),

    sym('notes',
      '<ellipse cx="64" cy="118" rx="44" ry="5" fill="url(#cbg-shadow)"/>' +
      '<rect x="30" y="14" width="82" height="82" rx="3" transform="rotate(9 71 55)" fill="url(#cbg-note-b)"/>' +
      '<rect x="20" y="20" width="82" height="82" rx="3" transform="rotate(-5 61 61)" fill="url(#cbg-note-p)"/>' +
      '<g transform="rotate(-2 64 70)">' +
        '<path d="M18 30H106V100L94 112H18Z" fill="url(#cbg-note)"/>' +
        '<path d="M94 112V100H106Z" ' + f('yellow-3') + '/>' +
        '<path d="M18 30H106V40H18Z" ' + f('yellow-3', 0.55) + '/>' +
        '<path d="M28 56H92M28 68H96M28 80H84M28 92H70" ' + s('ink-3', 2.6, 0.55) + ' stroke-linecap="round"/>' +
      '</g>'),

    sym('trash',
      '<ellipse cx="64" cy="120" rx="36" ry="5" fill="url(#cbg-shadow)"/>' +
      '<path d="M30 34 38 114H90L98 34Z" fill="url(#cbg-bin)"/>' +
      '<g ' + s('chrome-4', 1.1, 0.55) + '>' +
        '<path d="M38 34 44 114M46 34 50 114M54 34 56 114M62 34 62 114M70 34 68 114M78 34 74 114M86 34 80 114M94 34 86 114"/>' +
        '<path d="M31 46H97M32 58H96M33.5 70H94.5M35 82H93M36 94H92M37 106H91"/>' +
      '</g>' +
      '<circle cx="52" cy="34" r="12" fill="url(#cbg-paper)"/><path d="M44 30 52 36 58 28M46 40l6-4" ' + s('chrome-3', 1.2) + '/>' +
      '<circle cx="74" cy="30" r="13" fill="url(#cbg-paper)"/><path d="M66 26 76 34 82 24M70 38l8-6" ' + s('chrome-3', 1.2) + '/>' +
      '<circle cx="62" cy="40" r="9" fill="url(#cbg-paper)"/>' +
      '<ellipse cx="64" cy="34" rx="34" ry="6" ' + s('chrome-3', 3) + '/>' +
      '<ellipse cx="64" cy="33.4" rx="34" ry="6" ' + s('chrome-1', 1.2, 0.9) + '/>' +
      '<path d="M38 114H90" ' + s('chrome-4', 3) + ' stroke-linecap="round"/>'),

    sym('portrait',
      '<rect width="120" height="120" fill="url(#cbg-pic-bg)"/>' +
      '<path d="M0 40C30 26 70 44 120 24V0H0Z" ' + f('emerald', 0.18) + '/>' +
      '<path d="M0 30C40 18 80 36 120 14" ' + s('ice', 3, 0.25) + '/>' +
      '<path d="M26 120C26 96 40 86 60 86S94 96 94 120Z" fill="url(#cbg-hat)"/>' +
      '<path d="M32 62C30 84 40 106 60 108 80 106 90 84 88 62 84 74 74 78 60 78 46 78 36 74 32 62Z" fill="url(#cbg-beard)"/>' +
      '<ellipse cx="60" cy="62" rx="21" ry="22" fill="url(#cbg-face)"/>' +
      '<circle cx="47" cy="68" r="6" ' + f('rose', 0.45) + '/><circle cx="73" cy="68" r="6" ' + f('rose', 0.45) + '/>' +
      '<path d="M49 59q4-4 8 0M63 59q4-4 8 0" ' + s('ink', 2.4) + ' stroke-linecap="round"/>' +
      '<path d="M60 70c-9-1-15 2-19 8 6 1 13-1 19-5 6 4 13 6 19 5-4-6-10-9-19-8Z" fill="url(#cbg-beard)"/>' +
      '<circle cx="60" cy="67" r="4.2" ' + f('rose') + '/>' +
      '<path d="M36 46C38 24 54 12 74 16 90 20 100 32 102 46 94 36 86 32 78 34 68 30 50 34 36 46Z" fill="url(#cbg-hat)"/>' +
      '<path d="M86 22C98 22 104 30 104 40" ' + s('red-2', 10) + ' stroke-linecap="round"/>' +
      '<circle cx="104" cy="46" r="8" ' + f('white') + '/>' +
      '<rect x="32" y="40" width="56" height="12" rx="6" fill="url(#cbg-beard)"/>' +
      '<path d="M48 22C58 16 70 16 80 20" ' + s('white', 3, 0.35) + ' stroke-linecap="round"/>', '0 0 120 120'),

    sym('weather',
      '<path d="M4 58C20 30 30 50 44 24S70 30 76 8L76 60H4Z" fill="url(#cbg-aur)"/>' +
      '<circle cx="54" cy="24" r="13" fill="url(#cbg-moon)"/>' +
      '<circle cx="60" cy="20" r="11" ' + f('weather-2') + '/>' +
      '<g ' + f('white') + '><circle cx="18" cy="14" r="1.2"/><circle cx="30" cy="8" r=".9"/><circle cx="70" cy="40" r="1"/><circle cx="10" cy="30" r=".8"/></g>', '0 0 80 64'),

    sym('shield',
      '<path d="M64 8 112 26V60c0 30-20 50-48 62C36 110 16 90 16 60V26Z" fill="url(#cbg-shield)"/>' +
      '<path d="M64 8 112 26V60c0 4-.4 8-1 11.6C90 52 46 50 17 62.4 16.4 61.6 16 60.8 16 60V26Z" fill="url(#cbg-gloss)" opacity=".45"/>' +
      '<g transform="translate(64 66) scale(3.4)" style="color:var(--cb-white)" stroke-width="1.6">' + FLAKE + '</g>'),

    sym('doc',
      '<path d="M26 10H76L100 34V118H26Z" fill="url(#cbg-paper)"/>' +
      '<path d="M76 10V34H100Z" ' + f('chrome-2') + '/>' +
      '<path d="M26 10H76L100 34V118H26Z" ' + s('chrome-3', 1.5) + '/>' +
      '<path d="M38 52H88M38 64H88M38 76H80M38 88H86M38 100H70" ' + s('chrome-3', 2.4) + ' stroke-linecap="round"/>'),

    sym('crumple',
      '<path d="M30 30 52 18 78 24 100 20 104 48 96 70 106 98 80 108 54 102 26 110 22 82 30 60 20 44Z" fill="url(#cbg-paper)"/>' +
      '<path d="M30 30 50 46 52 18M78 24 66 52 100 20M50 46 66 52 96 70M66 52 54 102M22 82 50 70 30 60M50 70 80 108M96 70 80 86 106 98" ' + s('chrome-3', 1.4, 0.8) + ' stroke-linejoin="round"/>' +
      '<path d="M38 64H70M40 74H82M46 84H74" ' + s('red-2', 2, 0.55) + ' stroke-linecap="round"/>'),

    sym('topsites', '<g ' + f('ink-2') + '><rect x="1" y="2" width="5" height="4" rx=".8"/><rect x="7.5" y="2" width="5" height="4" rx=".8"/><rect x="14" y="2" width="5" height="4" rx=".8"/>' +
      '<rect x="1" y="8" width="5" height="4" rx=".8"/><rect x="7.5" y="8" width="5" height="4" rx=".8"/><rect x="14" y="8" width="5" height="4" rx=".8"/></g>', '0 0 20 14'),
    sym('back', '<path d="M10 3 5 8l5 5" ' + s('ink-2', 2.2) + ' stroke-linecap="round" stroke-linejoin="round"/>', '0 0 16 16'),
    sym('fwd', '<path d="m6 3 5 5-5 5" ' + s('ink-2', 2.2) + ' stroke-linecap="round" stroke-linejoin="round"/>', '0 0 16 16'),
    sym('reload', '<path d="M12.6 6.2A5 5 0 1 0 13 9" ' + s('ink-2', 1.8) + ' stroke-linecap="round"/><path d="M13.6 2.6v4.2H9.4" ' + s('ink-2', 1.8) + ' stroke-linecap="round" stroke-linejoin="round"/>', '0 0 16 16'),
    sym('home', '<path d="M2.5 8 8 3l5.5 5M4.5 6.6V13h2.8V9.8h1.4V13h2.8V6.6" ' + s('ink-2', 1.6) + ' stroke-linecap="round" stroke-linejoin="round"/>', '0 0 16 16'),
    sym('plus', '<path d="M8 3.5v9M3.5 8h9" ' + s('ink-2', 1.6) + ' stroke-linecap="round"/>', '0 0 16 16'),
    sym('x', '<path d="m4.5 4.5 7 7m0-7-7 7" style="fill:none;stroke:currentColor;stroke-width:1.6" stroke-linecap="round"/>', '0 0 16 16'),
    sym('search', '<circle cx="6.5" cy="6.5" r="4.2" style="fill:none;stroke:currentColor;stroke-width:1.7"/><path d="m9.7 9.7 4 4" style="fill:none;stroke:currentColor;stroke-width:2" stroke-linecap="round"/>', '0 0 16 16'),
    sym('wifi', '<g style="fill:none;stroke:currentColor;stroke-width:1.6" stroke-linecap="round"><path d="M1.5 6.4a9.6 9.6 0 0 1 15 0"/><path d="M4 9a6 6 0 0 1 10 0"/></g>' +
      '<g transform="translate(9 13) scale(.42)" stroke-width="2.4">' + FLAKE + '</g>', '0 0 18 18'),
    sym('sound', '<path d="M2 6.5h3l4-3.5v12l-4-3.5H2Z" style="fill:currentColor"/><path d="M11.5 6a3.6 3.6 0 0 1 0 6M13.6 3.8a6.8 6.8 0 0 1 0 10.4" style="fill:none;stroke:currentColor;stroke-width:1.5" stroke-linecap="round"/>', '0 0 18 18'),
    sym('mute', '<path d="M2 6.5h3l4-3.5v12l-4-3.5H2Z" style="fill:currentColor"/><path d="m11.5 6.5 5 5m0-5-5 5" style="fill:none;stroke:currentColor;stroke-width:1.5" stroke-linecap="round"/>', '0 0 18 18'),
    sym('lock', '<rect x="3" y="7" width="10" height="7.5" rx="1.6" style="fill:currentColor"/><path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" style="fill:none;stroke:currentColor;stroke-width:1.6"/>', '0 0 16 16'),
    sym('arrow', '<path d="M3 8h9M8.5 4l4 4-4 4" style="fill:none;stroke:currentColor;stroke-width:1.8" stroke-linecap="round" stroke-linejoin="round"/>', '0 0 16 16'),
    sym('chev', '<path d="m6 3.5 4.5 4.5L6 12.5" style="fill:none;stroke:currentColor;stroke-width:1.6" stroke-linecap="round" stroke-linejoin="round"/>', '0 0 16 16'),
    sym('check', '<path d="m3.5 8.5 3 3 6-7" style="fill:none;stroke:currentColor;stroke-width:1.8" stroke-linecap="round" stroke-linejoin="round"/>', '0 0 16 16'),
    sym('globe', '<circle cx="8" cy="8" r="6.2" style="fill:none;stroke:currentColor;stroke-width:1.2"/><path d="M1.8 8h12.4M8 1.8c-3.2 3.4-3.2 9 0 12.4M8 1.8c3.2 3.4 3.2 9 0 12.4" style="fill:none;stroke:currentColor;stroke-width:1.1"/>', '0 0 16 16')
  ].join('');

  window.CLAUSBOOK_ART = {
    sprite: '<svg class="cb-sprite" aria-hidden="true" focusable="false"><defs>' + defs + '</defs>' + symbols + '</svg>',
    use: function (name, cls) {
      return '<svg class="' + (cls || 'cb-ic') + '" aria-hidden="true" focusable="false"><use href="#cb-i-' + name + '"/></svg>';
    }
  };
})();
