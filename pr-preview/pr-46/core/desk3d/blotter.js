/*
 * core/desk3d/blotter.js: the Blotter, the paper sheet on the desk that the labels are written on. Daniel-owned.
 * Placeholder art, drawn once on a canvas: a plain paper tone, a ruled margin, one blotter corner sketched in
 * pencil (the far-left one, which the Seat sees at rest), and a small pencilled note about the search shortcut in the
 * front-right corner. The style pass replaces it.
 * Units are metres; the desk top is at y 0.75, its front edge at z 0.6.
 */
(function () {
  'use strict';

  var BLOTTER = {
    size: [1.9, 0.9],
    y: 0.7505,        // a hair above the desk top
    z: 0,             // centred on the desk, so its front edge sits 15 cm back from the desk's
    px: 2048,         // texture width; the height follows the sheet's aspect
    margin: 0.05,     // the ruled margin's inset from the edge
    rule: 0.003,      // line widths
    pencil: 0.0025,
    hatch: 0.0015,
    corner: 0.16,     // leg of the pencil-drawn corner triangle
    hatchGap: 0.012,
    hint: { at: [0.84, 0.41], size: 0.032, turn: 0.015 }, // the search note, right-aligned at (x, z) in metres: text height, turn
    wobble: 0.005,   // how far a pencil stroke strays from its straight line
    anisotropy: 16    // crisp at the Seat's grazing angle; three.js clamps it to the GPU's maximum
  };

  /* Seeded, so the pencil wobbles the same way every load (stable screenshots). */
  function random(seed) {
    return function () {
      seed = seed * 16807 % 2147483647;
      return seed / 2147483647;
    };
  }

  /* One pencil stroke from a to b (canvas px): a slight bow and loose ends, like a quick hand. */
  function stroke(g, ax, ay, bx, by, rnd, wobble) {
    var j = function () { return (rnd() - 0.5) * wobble; };
    g.beginPath();
    g.moveTo(ax + j(), ay + j());
    g.quadraticCurveTo((ax + bx) / 2 + j(), (ay + by) / 2 + j(), bx + j(), by + j());
    g.stroke();
  }

  /* The far-left blotter corner (canvas top-left): a triangle, outlined twice over and hatched. */
  function pencilCorner(g, k) {
    var c = BLOTTER.corner * k;
    var inset = BLOTTER.pencil * k * 2;
    var wobble = BLOTTER.wobble * k;
    var rnd = random(1225);
    g.strokeStyle = NOEL.desk3d.PLACEHOLDER.pencil;
    g.lineCap = 'round';

    g.globalAlpha = 0.8;
    g.lineWidth = BLOTTER.pencil * k;
    for (var pass = 0; pass < 2; pass++) {
      stroke(g, c, inset, inset, c, rnd, wobble);     // the diagonal
      stroke(g, inset, inset, c, inset, rnd, wobble); // along the far edge
      stroke(g, inset, inset, inset, c, rnd, wobble); // along the left edge
    }

    g.save();
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(c, 0);
    g.lineTo(0, c);
    g.closePath();
    g.clip();
    g.globalAlpha = 0.5;
    g.lineWidth = BLOTTER.hatch * k;
    for (var t = -c; t < c; t += BLOTTER.hatchGap * k) stroke(g, t, 0, t + c, c, rnd, wobble / 2);
    g.restore();
    g.globalAlpha = 1;
  }

  /* A small pencilled note in the front-left corner about the search shortcut (search.js). */
  function searchHint(g, k) {
    var h = BLOTTER.hint;
    g.save();
    g.translate((h.at[0] + BLOTTER.size[0] / 2) * k, (h.at[1] + BLOTTER.size[1] / 2) * k);
    g.rotate(h.turn);
    g.globalAlpha = 0.75;
    g.fillStyle = NOEL.desk3d.PLACEHOLDER.pencil;
    g.font = '500 ' + Math.round(h.size * k) + 'px Caveat, cursive';
    g.textAlign = 'right';
    g.fillText('Ctrl K or / to search', 0, 0);
    g.restore();
  }

  function buildBlotter(scene) {
    var P = NOEL.desk3d.PLACEHOLDER;
    var w = BLOTTER.size[0];
    var h = BLOTTER.size[1];
    var k = BLOTTER.px / w; // canvas px per metre
    var canvas = document.createElement('canvas');
    canvas.width = BLOTTER.px;
    canvas.height = Math.round(h * k);
    var g = canvas.getContext('2d');

    g.fillStyle = P.paper;
    g.fillRect(0, 0, canvas.width, canvas.height);

    var m = BLOTTER.margin * k;
    g.strokeStyle = P.rule;
    g.lineWidth = BLOTTER.rule * k;
    g.strokeRect(m, m, canvas.width - 2 * m, canvas.height - 2 * m);

    pencilCorner(g, k);
    searchHint(g, k);

    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = BLOTTER.anisotropy;
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture }));
    mesh.rotation.x = -Math.PI / 2; // flat on the desk; the canvas top is the far edge
    mesh.position.set(0, BLOTTER.y, BLOTTER.z);
    scene.add(mesh);
    return mesh;
  }

  NOEL.desk3d.buildBlotter = buildBlotter;
})();
