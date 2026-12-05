/*
 * core/desk3d/outside-sky.js: the Outside's own 2D sky, drawn under the world (the world's aurora and landscape go
 * on top). Daniel-owned.
 * For now it is only the night: a vertical gradient from the observatory's `sky` colour down to `sky-horizon`.
 * outside.js hands it the palette once (setPalette), then calls draw() every frame.
 */
(function () {
  'use strict';

  var DEG = Math.PI / 180;
  var colours = null; // { top, horizon }: css colour strings

  function rgb(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }

  /* The observatory palette, name -> [r, g, b] (outside.js reads it from the observatory's stylesheet). */
  function setPalette(C) {
    colours = { top: rgb(C.sky), horizon: rgb(C['sky-horizon']) };
  }

  /*
   * Fills the whole buffer. view = { w, h, cropX, cropY, fullW, fullH, S }: the buffer is w x h pixels, cut from a
   * notional full image (fullW x fullH, focal length S) at cropX, cropY. aim = { az, alt } is where the full image's
   * centre looks. The gradient ends at the horizon, which sits S * tan(alt) above the full image's centre.
   */
  function draw(g, view, aim, t) {
    if (!colours) return;
    var horizonY = view.fullH / 2 + view.S * Math.tan(aim.alt * DEG) - view.cropY;
    var end = Math.min(view.h, Math.max(1, horizonY));
    var gr = g.createLinearGradient(0, 0, 0, end);
    gr.addColorStop(0, colours.top);
    gr.addColorStop(1, colours.horizon);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = gr;
    g.fillRect(0, 0, view.w, view.h);
  }

  NOEL.desk3d.outsideSky = { setPalette: setPalette, draw: draw };
})();
