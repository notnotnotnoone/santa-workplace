/*
 * core/desk3d/labels.js: the handwritten labels on the Blotter, in the embedded Caveat font. Daniel-owned.
 * fontReady (a Promise, created on first read) loads the font from vendor/caveat (a data URL, so it works from a
 * double-clicked file). It always resolves: if the font fails, the labels fall back to the browser's cursive and
 * the desk never hangs.
 * makeLabel draws one label on a canvas and lays it flat on the Blotter as an unlit, semi-transparent plane. The text
 * is drawn in white and tinted by the material's colour, so it can go from pencil (grey, faint) to ink (dark, solid):
 * it starts in pencil, and feel.js inks it. The caller places it in x and z and adds it to the scene.
 */
(function () {
  'use strict';

  var LABEL = {
    width: 0.31,      // default width in metres (about 794 canvas px); the height follows the text's aspect
    pxPerMetre: 2560, // canvas resolution: 256 px per 0.1 m
    y: 0.751,         // just above the Blotter (y 0.7505)
    weight: '500',
    opacity: 0.8,     // pencil; feel.js inks it to 1
    pad: 8,           // canvas px around the ink, so antialiasing and mipmaps never clip it
    anisotropy: 16    // crisp at the Seat's grazing angle; three.js clamps it to the GPU's maximum
  };

  /* Created on first use (the 3D desk's mount), so the classic desk does no font work. */
  var fontReady = null;
  function loadFont() {
    try {
      var face = new FontFace('Caveat', 'url(' + NOEL_FONTS.caveat + ')', { weight: LABEL.weight });
      document.fonts.add(face);
      return face.load().then(function () {}, warnFallback);
    } catch (e) {
      warnFallback();
      return Promise.resolve();
    }
  }

  function warnFallback() {
    console.warn('[NOEL] the Caveat font did not load; labels use cursive');
  }

  function font(px) {
    return LABEL.weight + ' ' + px + 'px Caveat, cursive';
  }

  /* A label plane lying on the Blotter, `opts.width` metres wide, text fitted to its width. */
  function makeLabel(text, opts) {
    var width = (opts && opts.width) || LABEL.width;
    var pad = LABEL.pad;
    var canvas = document.createElement('canvas');
    var g = canvas.getContext('2d');

    // Measure the ink at 100 px, then scale the font so the ink fills the canvas width.
    g.font = font(100);
    var m = g.measureText(text);
    canvas.width = Math.round(width * LABEL.pxPerMetre);
    var scale = (canvas.width - 2 * pad) / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
    canvas.height = Math.ceil((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * scale) + 2 * pad;

    g.font = font((100 * scale).toFixed(1)); // resizing the canvas reset the context
    g.fillStyle = NOEL.desk3d.PLACEHOLDER.chalk; // white, tinted by the material
    g.fillText(text, pad + m.actualBoundingBoxLeft * scale, pad + m.actualBoundingBoxAscent * scale);

    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = LABEL.anisotropy;
    var mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width * canvas.height / canvas.width),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: LABEL.opacity, color: NOEL.desk3d.PLACEHOLDER.pencil })
    );
    mesh.rotation.x = -Math.PI / 2; // flat on the desk, the top of the text away from the Seat
    mesh.position.y = LABEL.y;
    mesh.userData.label = text;
    return mesh;
  }

  Object.defineProperty(NOEL.desk3d, 'fontReady', {
    enumerable: true,
    get: function () { return fontReady || (fontReady = loadFont()); }
  });
  NOEL.desk3d.makeLabel = makeLabel;
})();
