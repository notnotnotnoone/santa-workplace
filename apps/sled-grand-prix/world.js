/*
 * apps/sled-grand-prix/world.js
 * The 3D night mountain for Grade Sled Grand Prix: track, pines, lanterns, aurora, finish arch,
 * four rebuilt wood-and-brass sleds with grade banners, effects, and a wide "broadcast" camera
 * that keeps all four sleds in frame. Draws what race.js decides; owns no rules.
 * Classic script; exposes window.__NOEL_SGP_WORLD. Track shape from Gretsky's first pass.
 * Every colour comes from opts.palette (read from app.css tokens by app.js).
 */
(function () {
  'use strict';

  var TRACK_LEN = 760;
  var HALF_W = 11.5;
  var LANE = 4.2;
  var START_Z = 8;
  var RUN = TRACK_LEN - 20;
  var GRADES = ['9', '10', '11', '12'];
  var SPARKS = 56;      // spark-trail particles per sled
  var PUFFS = 90;       // shared snow-puff particles
  var BALLS = 16;       // pooled snowballs
  var FLIGHT = 0.6;     // must match race.js

  function trackCenterX(z) {
    return Math.sin(z * 0.014) * 18 + Math.sin(z * 0.0065) * 11;
  }
  function trackSlopeY(z) {
    var base = -z * 0.24;
    var bump1 = (z > 210 && z < 236) ? Math.sin(((z - 210) / 26) * Math.PI) * 2.4 : 0;
    var bump2 = (z > 495 && z < 523) ? Math.sin(((z - 495) / 28) * Math.PI) * 2.8 : 0;
    return base + bump1 + bump2;
  }
  function zOf(p) { return START_Z + Math.max(0, Math.min(1, p)) * RUN; }

  var SQUEEZE_FROM = 36, SQUEEZE_MAX = 60;
  function squeeze(d) {
    if (d <= SQUEEZE_FROM) return d;
    var room = SQUEEZE_MAX - SQUEEZE_FROM;
    return SQUEEZE_FROM + room * (1 - Math.exp(-(d - SQUEEZE_FROM) / room));
  }
  function laneX(i, z) { return trackCenterX(z) + (i - 1.5) * LANE; }
  function headingAt(z) { return Math.atan2(trackCenterX(z + 1) - trackCenterX(z - 1), 2); }
  function damp(a, b, rate, dt) { return a + (b - a) * (1 - Math.exp(-rate * dt)); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function createWorld(host, opts) {
    var THREE = window.THREE;
    if (!THREE) return null;
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }
    if (!renderer.getContext()) return null;

    var pal = opts.palette;
    var reduced = !!opts.reducedMotion;
    var col = function (k) { return new THREE.Color(pal[k]); };
    var textures = [];
    function canvasTexture(w, h, draw) {
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      var t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      textures.push(t);
      return t;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.className = 'sgp-canvas';
    host.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = col('sky');
    scene.fog = new THREE.FogExp2(col('sky'), 0.0058);
    var camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 420);
    var viewW = 1, viewH = 1;

    scene.add(new THREE.HemisphereLight(col('snow'), col('sky'), 1.1));
    var moon = new THREE.DirectionalLight(col('snow'), 1.3);
    moon.position.set(30, 65, -25);
    scene.add(moon);

    /* Soft round dot for every particle system (an alpha mask; colour comes from the material). */
    var dot = canvasTexture(64, 64, function (g, w) {
      var grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      grad.addColorStop(0, pal.snow);
      grad.addColorStop(0.35, pal.snow);
      grad.addColorStop(1, 'transparent');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, w);
    });

    /* ---------- Sky: stars and aurora follow the camera (they are "at infinity") ---------- */
    var sky = new THREE.Group();
    scene.add(sky);
    (function stars() {
      var n = 520, pos = new Float32Array(n * 3);
      for (var i = 0; i < n; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 520;
        pos[i * 3 + 1] = 40 + Math.random() * 150;
        pos[i * 3 + 2] = 60 + Math.random() * 260;
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      sky.add(new THREE.Points(geo, new THREE.PointsMaterial({
        color: col('snow'), size: 1.4, map: dot, transparent: true, depthWrite: false, fog: false
      })));
    })();

    var auroraMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uA: { value: col('aurora') }, uB: { value: col('aurora2') } },
      vertexShader: [
        'uniform float uTime; varying vec2 vUv;',
        'void main() {',
        '  vUv = uv; vec3 p = position;',
        '  p.y += sin(p.x * 0.035 + uTime * 0.35) * 6.0 + sin(p.x * 0.09 - uTime * 0.6) * 2.0;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime; uniform vec3 uA; uniform vec3 uB; varying vec2 vUv;',
        'void main() {',
        '  float band = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));',
        '  float curtain = 0.55 + 0.45 * sin(vUv.x * 40.0 + uTime * 0.8 + sin(vUv.x * 9.0 - uTime * 0.3) * 2.0);',
        '  gl_FragColor = vec4(mix(uA, uB, vUv.y), band * curtain * 0.42);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false
    });
    for (var a = 0; a < 3; a++) {
      var ribbon = new THREE.Mesh(new THREE.PlaneGeometry(420, 46, 80, 1), auroraMat);
      ribbon.position.set((a - 1) * 70, 95 + a * 16, 210 + a * 60);
      ribbon.rotation.x = 0.3;
      ribbon.rotation.z = (a - 1) * 0.12;
      sky.add(ribbon);
    }

    /* ---------- Track with banks, lane grooves and a sparkly snow texture ---------- */
    var snowTex = canvasTexture(128, 128, function (g, w) {
      g.fillStyle = pal.snow;
      g.fillRect(0, 0, w, w);
      g.globalAlpha = 0.25;
      g.fillStyle = pal.bank;
      for (var i = 0; i < 380; i++) g.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 2, 1);
      g.globalAlpha = 1;
    });
    snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping;
    snowTex.repeat.set(3, 60);
    (function track() {
      var segs = 220, verts = [], uvs = [], colors = [], idx = [];
      var cSnow = col('snow'), cBank = col('bank');
      for (var i = 0; i <= segs; i++) {
        var v = i / segs, z = v * (TRACK_LEN + 80) - 30, cx = trackCenterX(z), cy = trackSlopeY(z);
        var bank = HALF_W + 9;
        verts.push(cx - bank - 30, cy + 9, z, cx - bank, cy + 2.6, z, cx - HALF_W, cy, z,
          cx + HALF_W, cy, z, cx + bank, cy + 2.6, z, cx + bank + 30, cy + 9, z);
        uvs.push(0, v, 0.1, v, 0.25, v, 0.75, v, 0.9, v, 1, v);
        [cBank, cBank, cSnow, cSnow, cBank, cBank].forEach(function (c) { colors.push(c.r, c.g, c.b); });
        if (i < segs) {
          var r = i * 6, n = (i + 1) * 6;
          for (var k = 0; k < 5; k++) idx.push(r + k, n + k, r + k + 1, r + k + 1, n + k, n + k + 1);
        }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: snowTex, vertexColors: true })));

      // Three shallow grooves between the four lanes, so each sled visibly has its own lane.
      var gv = [], gi = [], gsegs = 200;
      [-1, 0, 1].forEach(function (b, bi) {
        var off = b * LANE;
        for (var j = 0; j <= gsegs; j++) {
          var z2 = START_Z - 4 + (j / gsegs) * (RUN + 8), x = trackCenterX(z2) + off, y = trackSlopeY(z2) + 0.03;
          gv.push(x - 0.09, y, z2, x + 0.09, y, z2);
          if (j < gsegs) {
            var base = bi * (gsegs + 1) * 2 + j * 2;
            gi.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
          }
        }
      });
      var ggeo = new THREE.BufferGeometry();
      ggeo.setAttribute('position', new THREE.Float32BufferAttribute(gv, 3));
      ggeo.setIndex(gi);
      scene.add(new THREE.Mesh(ggeo, new THREE.MeshBasicMaterial({ color: col('bank'), transparent: true, opacity: 0.55, side: THREE.DoubleSide })));
    })();

    /* ---------- Pines and lanterns, instanced (a handful of draw calls for hundreds of objects) ---------- */
    (function forest() {
      var spots = [];
      for (var pz = 0; pz < TRACK_LEN + 40; pz += 14) {
        for (var side = -1; side <= 1; side += 2) {
          for (var row = 0; row < 2; row++) {
            var jitter = ((pz * 7 + row * 13) % 6);
            spots.push({
              x: trackCenterX(pz) + side * (HALF_W + 5 + row * 9 + jitter),
              y: trackSlopeY(pz) + 2 + row * 3.4,
              z: pz + row * 6,
              s: 0.85 + ((pz + row * 3) % 5) * 0.12,
              r: (pz * 1.3 + row) % Math.PI
            });
          }
        }
      }
      var parts = [
        { geo: new THREE.CylinderGeometry(0.28, 0.46, 2.4, 7), mat: 'trunk', y: 1.2, h: 0, ry: 0 }
      ];
      var tiers = [{ y: 2.8, r: 2.5, h: 2.6 }, { y: 4.3, r: 2.0, h: 2.4 }, { y: 5.7, r: 1.5, h: 2.1 }, { y: 7.0, r: 0.95, h: 1.8 }];
      tiers.forEach(function (t, i) {
        parts.push({ geo: new THREE.ConeGeometry(t.r, t.h, 8), mat: i % 2 ? 'pineDark' : 'pine', y: t.y, ry: i * 0.45 });
        parts.push({ geo: new THREE.ConeGeometry(t.r * 0.74, t.h * 0.56, 8), mat: 'snow', y: t.y + t.h * 0.25, ry: i * 0.45 });
      });
      var m = new THREE.Matrix4(), local = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3();
      parts.forEach(function (part) {
        var inst = new THREE.InstancedMesh(part.geo, new THREE.MeshLambertMaterial({ color: col(part.mat) }), spots.length);
        spots.forEach(function (sp, i) {
          e.set(0, sp.r, 0); q.setFromEuler(e); one.set(sp.s, sp.s, sp.s);
          m.compose(new THREE.Vector3(sp.x, sp.y, sp.z), q, one);
          local.makeRotationY(part.ry).setPosition(0, part.y, 0);
          inst.setMatrixAt(i, m.clone().multiply(local));
        });
        inst.instanceMatrix.needsUpdate = true;
        scene.add(inst);
      });

      var lamps = [];
      for (var lz = 14; lz < TRACK_LEN; lz += 28) {
        for (var s2 = -1; s2 <= 1; s2 += 2) lamps.push({ x: trackCenterX(lz) + s2 * (HALF_W + 0.6), y: trackSlopeY(lz), z: lz });
      }
      var postI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.17, 3.8, 6), new THREE.MeshLambertMaterial({ color: col('woodDark') }), lamps.length);
      var lampI = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: col('gold') }), lamps.length);
      var haloI = new THREE.InstancedMesh(new THREE.SphereGeometry(1.3, 10, 8), new THREE.MeshBasicMaterial({ color: col('gold'), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }), lamps.length);
      lamps.forEach(function (l, i) {
        postI.setMatrixAt(i, m.makeTranslation(l.x, l.y + 1.9, l.z));
        lampI.setMatrixAt(i, m.makeTranslation(l.x, l.y + 3.85, l.z));
        haloI.setMatrixAt(i, m.makeTranslation(l.x, l.y + 3.85, l.z));
      });
      [postI, lampI, haloI].forEach(function (x) { x.instanceMatrix.needsUpdate = true; scene.add(x); });
    })();

    /* ---------- Start gate and finish arch ---------- */
    function arch(z, label, bannerCol, textCol) {
      var g = new THREE.Group(), cx = trackCenterX(z), cy = trackSlopeY(z);
      var pillarGeo = new THREE.CylinderGeometry(0.55, 0.72, 11.5, 12);
      var pillarMat = new THREE.MeshLambertMaterial({ color: col('woodDark') });
      var capMat = new THREE.MeshPhongMaterial({ color: col('brass'), shininess: 80 });
      [-1, 1].forEach(function (s) {
        var p = new THREE.Mesh(pillarGeo, pillarMat);
        p.position.set(cx + s * (HALF_W + 0.4), cy + 5.75, z);
        var cap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), capMat);
        cap.position.set(cx + s * (HALF_W + 0.4), cy + 11.8, z);
        g.add(p, cap);
      });
      var tex = canvasTexture(1024, 128, function (c, w, h) {
        c.fillStyle = pal[bannerCol]; c.fillRect(0, 0, w, h);
        c.fillStyle = pal[textCol]; c.font = '900 84px system-ui, sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, w / 2, h / 2 + 4);
      });
      var banner = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 2, 2.6, 0.5), [
        new THREE.MeshLambertMaterial({ color: col(bannerCol) }), new THREE.MeshLambertMaterial({ color: col(bannerCol) }),
        new THREE.MeshLambertMaterial({ color: col(bannerCol) }), new THREE.MeshLambertMaterial({ color: col(bannerCol) }),
        new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex })
      ]);
      banner.position.set(cx, cy + 10.6, z);
      banner.rotation.y = Math.PI;
      g.add(banner);
      scene.add(g);
    }
    arch(START_Z - 3, 'NORTH POLE GRAND PRIX', 'santa', 'snow');
    arch(zOf(1), 'FINISH', 'gold', 'ink');

    /* ---------- Sleds ---------- */
    var woodMat = new THREE.MeshPhongMaterial({ color: col('wood'), shininess: 30 });
    var brassMat = new THREE.MeshPhongMaterial({ color: col('brass'), shininess: 90, specular: col('gold') });
    var santaMat = new THREE.MeshLambertMaterial({ color: col('santa') });
    var skinMat = new THREE.MeshLambertMaterial({ color: col('skin') });
    var snowMat = new THREE.MeshLambertMaterial({ color: col('snow') });

    function bodyShape(scale) {
      // Side profile of the sleigh (x = forward, y = up): low back seat, dip, curling swan front.
      var s = new THREE.Shape();
      s.moveTo(-1.5 * scale, 0.35);
      s.lineTo(-1.5 * scale, 1.3);
      s.quadraticCurveTo(-1.35 * scale, 1.55, -1.05 * scale, 1.35);
      s.quadraticCurveTo(-0.3 * scale, 0.85, 0.5 * scale, 0.95);
      s.quadraticCurveTo(1.25 * scale, 1.05, 1.35 * scale, 1.65);
      s.quadraticCurveTo(1.45 * scale, 1.95, 1.7 * scale, 1.75);
      s.quadraticCurveTo(1.75 * scale, 1.3, 1.45 * scale, 0.55);
      s.lineTo(-1.5 * scale, 0.35);
      return s;
    }

    function buildSled(i) {
      var g = GRADES[i];
      var group = new THREE.Group();
      var gradeCol = col('g' + g);
      var gradeMat = new THREE.MeshPhongMaterial({ color: gradeCol, shininess: 50 });

      var body = new THREE.ExtrudeGeometry(bodyShape(1), { depth: 1.5, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2, curveSegments: 14 });
      body.translate(0, 0, -0.75);
      body.rotateY(-Math.PI / 2);
      group.add(new THREE.Mesh(body, woodMat));

      // Grade-coloured side panels.
      var panel = new THREE.ShapeGeometry(bodyShape(0.78), 10);
      [-1, 1].forEach(function (s) {
        var p = new THREE.Mesh(panel, gradeMat);
        p.rotation.y = s * Math.PI / 2;
        p.position.set(s * 0.86, 0.12, 0);
        p.scale.set(1, 0.82, 1);
        group.add(p);
      });

      // Brass runners that curl up at the front, joined by struts.
      var runnerPath = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, -1.7), new THREE.Vector3(0, 0, 1.2),
        new THREE.Vector3(0, 0.35, 1.85), new THREE.Vector3(0, 0.95, 1.75), new THREE.Vector3(0, 0.8, 1.4)
      ]);
      var runnerGeo = new THREE.TubeGeometry(runnerPath, 40, 0.07, 6, false);
      var strutGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.4, 6);
      [-0.72, 0.72].forEach(function (x) {
        var r = new THREE.Mesh(runnerGeo, brassMat);
        r.position.x = x;
        group.add(r);
        [-1.1, 0, 0.9].forEach(function (z) {
          var st = new THREE.Mesh(strutGeo, brassMat);
          st.position.set(x, 0.2, z);
          group.add(st);
        });
      });

      // Brass rail along the top edge.
      var railPath = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.32, -1.5), new THREE.Vector3(0, 1.0, -0.4), new THREE.Vector3(0, 0.98, 0.5), new THREE.Vector3(0, 1.62, 1.35)
      ]);
      var railGeo = new THREE.TubeGeometry(railPath, 24, 0.05, 6, false);
      [-0.8, 0.8].forEach(function (x) {
        var rail = new THREE.Mesh(railGeo, brassMat);
        rail.position.x = x;
        group.add(rail);
      });

      // Santa at the reins.
      var rider = new THREE.Group();
      var torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 12), santaMat);
      torso.scale.set(1, 1.15, 0.9);
      torso.position.y = 1.45;
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), skinMat);
      head.position.y = 2.2;
      var beard = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), snowMat);
      beard.scale.set(1, 1.1, 0.7);
      beard.position.set(0, 2.02, 0.18);
      var hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 12), santaMat);
      hat.position.set(0, 2.62, -0.05);
      hat.rotation.x = -0.35;
      var brim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.07, 8, 16), snowMat);
      brim.rotation.x = Math.PI / 2;
      brim.position.y = 2.38;
      var pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), snowMat);
      pom.position.set(0, 2.88, -0.2);
      rider.add(torso, head, beard, hat, brim, pom);
      rider.position.z = -0.45;
      group.add(rider);

      // A grade-coloured glow under the sled.
      var glow = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24), new THREE.MeshBasicMaterial({ color: gradeCol, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.05;
      group.add(glow);

      // Aurora shield dome.
      var dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: col('aurora'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      dome.visible = false;
      group.add(dome);

      // Big grade banner that always faces the camera and keeps its size, so the back row can read it.
      var bannerTex = canvasTexture(256, 160, function (c, w, h) {
        c.fillStyle = pal['g' + g];
        c.beginPath();
        if (c.roundRect) c.roundRect(6, 6, w - 12, h - 12, 26); else c.rect(6, 6, w - 12, h - 12);
        c.fill();
        c.fillStyle = pal.ink;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = '800 30px system-ui, sans-serif';
        c.fillText('GRADE', w / 2, 38);
        c.font = '900 96px system-ui, sans-serif';
        c.fillText(g, w / 2, 102);
      });
      var banner = new THREE.Sprite(new THREE.SpriteMaterial({ map: bannerTex, sizeAttenuation: false, depthTest: false, transparent: true }));
      banner.scale.set(0.118, 0.074, 1);
      banner.renderOrder = 10;
      banner.position.y = 4.1;
      group.add(banner);

      // Spark trail (vertex colours fade to black under additive blending).
      var sp = new Float32Array(SPARKS * 3), sc = new Float32Array(SPARKS * 3);
      var sgeo = new THREE.BufferGeometry();
      sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      sgeo.setAttribute('color', new THREE.BufferAttribute(sc, 3));
      var sparks = new THREE.Points(sgeo, new THREE.PointsMaterial({ size: 0.55, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sparks.frustumCulled = false;
      scene.add(sparks);

      scene.add(group);
      return {
        grade: g, index: i, group: group, rider: rider, dome: dome, sparks: sparks, color: gradeCol,
        parts: [], life: new Float32Array(SPARKS), vel: new Float32Array(SPARKS * 3), emit: 0, next: 0,
        wobble: 0, x: laneX(i, START_Z), z: START_Z, y: trackSlopeY(START_Z)
      };
    }
    var sleds = {};
    GRADES.forEach(function (g, i) { sleds[g] = buildSled(i); });

    /* ---------- Shared effects: snowballs, puffs, glance rings ---------- */
    var ballGeo = new THREE.SphereGeometry(0.5, 12, 10);
    var balls = [];
    for (var b = 0; b < BALLS; b++) {
      var ball = new THREE.Mesh(ballGeo, snowMat);
      ball.visible = false;
      scene.add(ball);
      balls.push({ mesh: ball, t: -1, from: null, to: null, sx: 0, sy: 0, sz: 0 });
    }

    var puffPos = new Float32Array(PUFFS * 3), puffCol = new Float32Array(PUFFS * 3);
    var puffLife = new Float32Array(PUFFS), puffVel = new Float32Array(PUFFS * 3), puffNext = 0;
    var puffGeo = new THREE.BufferGeometry();
    puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
    puffGeo.setAttribute('color', new THREE.BufferAttribute(puffCol, 3));
    var puffs = new THREE.Points(puffGeo, new THREE.PointsMaterial({ size: 0.8, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    puffs.frustumCulled = false;
    scene.add(puffs);
    var puffTint = new THREE.Color();
    function puff(x, y, z, colour, n, speed) {
      for (var i = 0; i < n; i++) {
        var k = puffNext; puffNext = (puffNext + 1) % PUFFS;
        puffLife[k] = 0.7;
        puffPos[k * 3] = x; puffPos[k * 3 + 1] = y; puffPos[k * 3 + 2] = z;
        puffVel[k * 3] = (Math.random() - 0.5) * speed;
        puffVel[k * 3 + 1] = Math.random() * speed * 0.8;
        puffVel[k * 3 + 2] = (Math.random() - 0.5) * speed;
        puffCol[k * 3] = colour.r; puffCol[k * 3 + 1] = colour.g; puffCol[k * 3 + 2] = colour.b;
      }
    }

    var ringGeo = new THREE.RingGeometry(1.6, 2.1, 32);
    var rings = [];
    for (var rg = 0; rg < 6; rg++) {
      var ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col('aurora'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      ring.visible = false;
      scene.add(ring);
      rings.push({ mesh: ring, t: -1, grade: null });
    }

    /* ---------- Falling snow around the camera ---------- */
    var flakeN = 600, flakePos = new Float32Array(flakeN * 3);
    for (var f = 0; f < flakeN; f++) {
      flakePos[f * 3] = (Math.random() - 0.5) * 90;
      flakePos[f * 3 + 1] = Math.random() * 45;
      flakePos[f * 3 + 2] = (Math.random() - 0.5) * 110;
    }
    var flakeGeo = new THREE.BufferGeometry();
    flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
    var flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: col('snow'), size: 0.38, map: dot, transparent: true, opacity: 0.85, depthWrite: false }));
    flakes.frustumCulled = false;
    scene.add(flakes);

    /* ---------- Camera state ---------- */
    var camPos = new THREE.Vector3(laneX(1.5, START_Z), trackSlopeY(START_Z) + 12, START_Z - 20);
    var camLook = new THREE.Vector3(laneX(1.5, START_Z), trackSlopeY(START_Z), START_Z + 6);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    var clock = 0;
    var tmp = new THREE.Vector3();

    function sledWorld(s) { return tmp.set(s.x, s.y + 1.2, s.z); }

    function aimCamera(dt, phase) {
      var minZ = Infinity, maxZ = -Infinity, sumX = 0;
      GRADES.forEach(function (g) { var s = sleds[g]; minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); sumX += s.x; });
      var midZ = (minZ + maxZ) / 2, gap = maxZ - minZ;
      var aspect = viewW / Math.max(1, viewH);
      var halfV = THREE.MathUtils.degToRad(camera.fov / 2);
      var halfH = Math.atan(Math.tan(halfV) * aspect);
      var byDepth = clamp(14 + gap * 0.9, 14, 70);
      var byWidth = (LANE * 2.4 + 6) / Math.tan(halfH);   // four lanes plus margin across the view
      var dist = Math.max(byDepth, byWidth) * (phase === 'lobby' ? 1.15 : 1);
      var drift = (phase === 'lobby' && !reduced) ? Math.sin(clock * 0.25) * 4 : 0;
      var tx = sumX / 4, tz = midZ + 3;
      var lookTarget = tmp.set(tx, trackSlopeY(tz) + 0.5, tz);
      var rate = reduced ? 2 : 3;
      camLook.x = damp(camLook.x, lookTarget.x, rate, dt);
      camLook.y = damp(camLook.y, lookTarget.y, rate, dt);
      camLook.z = damp(camLook.z, lookTarget.z, rate, dt);
      var px = tx + drift, pz = tz - dist * 0.8, py = trackSlopeY(pz) + dist * 0.62;
      camPos.x = damp(camPos.x, px, rate, dt);
      camPos.y = damp(camPos.y, py, rate, dt);
      camPos.z = damp(camPos.z, pz, rate, dt);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
    }

    function updateSparks(s, dt, sled) {
      var pos = s.sparks.geometry.attributes.position.array, c = s.sparks.geometry.attributes.color.array;
      var boosting = sled.boostT > 0;
      var rate = reduced ? 6 + sled.rhythm * 14 : 8 + sled.rhythm * 46 + (boosting ? 60 : 0);
      s.emit += rate * dt;
      while (s.emit >= 1) {
        s.emit -= 1;
        var k = s.next; s.next = (s.next + 1) % SPARKS;
        s.life[k] = boosting ? 0.8 : 0.55;
        pos[k * 3] = s.x + (Math.random() - 0.5) * 1.4;
        pos[k * 3 + 1] = s.y + 0.25;
        pos[k * 3 + 2] = s.z - 1.6;
        s.vel[k * 3] = (Math.random() - 0.5) * 2.5;
        s.vel[k * 3 + 1] = 1 + Math.random() * (boosting ? 4 : 2.2);
        s.vel[k * 3 + 2] = -2 - Math.random() * 3;
      }
      for (var i = 0; i < SPARKS; i++) {
        if (s.life[i] <= 0) { c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = 0; continue; }
        s.life[i] -= dt;
        pos[i * 3] += s.vel[i * 3] * dt;
        pos[i * 3 + 1] += s.vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
        s.vel[i * 3 + 1] -= 4 * dt;
        var k2 = Math.max(0, s.life[i]) * (boosting ? 2.2 : 1.5);
        c[i * 3] = s.color.r * k2; c[i * 3 + 1] = s.color.g * k2; c[i * 3 + 2] = s.color.b * k2;
      }
      s.sparks.geometry.attributes.position.needsUpdate = true;
      s.sparks.geometry.attributes.color.needsUpdate = true;
    }

    var api = {
      resize: function (w, h) {
        viewW = Math.max(1, w); viewH = Math.max(1, h);
        renderer.setSize(viewW, viewH, false);
        camera.aspect = viewW / viewH;
        camera.updateProjectionMatrix();
      },

      render: function (view, dt) {
        dt = Math.min(0.1, Math.max(0, dt || 0));
        clock += dt;
        auroraMat.uniforms.uTime.value = reduced ? 0 : clock;

        // Broadcast squeeze: the gap behind the leader is drawn true up to SQUEEZE_FROM, then eased so it never
        // passes SQUEEZE_MAX, so a grade far behind (or with no phones) stays in the shot. Order is kept.
        var leadZ = -Infinity;
        GRADES.forEach(function (g) { leadZ = Math.max(leadZ, zOf(view.sleds[g].progress)); });
        GRADES.forEach(function (g) {
          var s = sleds[g], sled = view.sleds[g];
          s.z = leadZ - squeeze(leadZ - zOf(sled.progress));
          s.x = laneX(s.index, s.z);
          s.y = trackSlopeY(s.z) + 0.15;
          s.group.position.set(s.x, s.y, s.z);
          var sway = reduced ? 0 : Math.sin(clock * 2.2 + s.index * 1.7) * 0.05;
          s.wobble = Math.max(0, s.wobble - dt);
          var hitShake = (s.wobble > 0 && !reduced) ? Math.sin(s.wobble * 40) * 0.22 * s.wobble : 0;
          s.group.rotation.set(Math.atan(0.24) * 0.9, headingAt(s.z), sway + hitShake, 'YXZ');
          s.rider.rotation.z = -sway * 1.6;
          s.dome.visible = sled.shieldT > 0;
          if (s.dome.visible) s.dome.material.opacity = 0.22 + (reduced ? 0 : Math.sin(clock * 8) * 0.06) + Math.min(1, sled.shieldT) * 0.1;
          updateSparks(s, dt, sled);
        });

        balls.forEach(function (bl) {
          if (bl.t < 0) return;
          bl.t += dt;
          var k = Math.min(1, bl.t / FLIGHT), to = sleds[bl.to];
          bl.mesh.position.set(
            bl.sx + (to.x - bl.sx) * k,
            bl.sy + (to.y + 1.4 - bl.sy) * k + Math.sin(k * Math.PI) * 5,
            bl.sz + (to.z - bl.sz) * k
          );
          if (k >= 1) { bl.t = -1; bl.mesh.visible = false; }
        });

        rings.forEach(function (r) {
          if (r.t < 0) return;
          r.t += dt;
          var s = sleds[r.grade], k = r.t / 0.5;
          r.mesh.position.set(s.x, s.y + 1.4, s.z - 0.5);
          r.mesh.lookAt(camera.position);
          r.mesh.scale.setScalar(1 + k * 1.4);
          r.mesh.material.opacity = Math.max(0, 0.9 * (1 - k));
          if (k >= 1) { r.t = -1; r.mesh.visible = false; }
        });

        for (var i = 0; i < PUFFS; i++) {
          if (puffLife[i] <= 0) { puffCol[i * 3] = puffCol[i * 3 + 1] = puffCol[i * 3 + 2] = 0; continue; }
          puffLife[i] -= dt;
          puffPos[i * 3] += puffVel[i * 3] * dt;
          puffPos[i * 3 + 1] += puffVel[i * 3 + 1] * dt;
          puffPos[i * 3 + 2] += puffVel[i * 3 + 2] * dt;
          puffVel[i * 3 + 1] -= 6 * dt;
          var fade = Math.max(0, puffLife[i] / 0.7);
          puffCol[i * 3] *= 0.94 + fade * 0.06; puffCol[i * 3 + 1] *= 0.94 + fade * 0.06; puffCol[i * 3 + 2] *= 0.94 + fade * 0.06;
        }
        puffGeo.attributes.position.needsUpdate = true;
        puffGeo.attributes.color.needsUpdate = true;

        aimCamera(dt, view.phase);
        sky.position.set(camera.position.x, camera.position.y, camera.position.z);

        var fall = reduced ? 1.2 : 3.2;
        for (var fl = 0; fl < flakeN; fl++) {
          flakePos[fl * 3 + 1] -= fall * dt;
          if (!reduced) flakePos[fl * 3] += Math.sin(clock + fl) * 0.3 * dt;
          if (flakePos[fl * 3 + 1] < -8) flakePos[fl * 3 + 1] += 45;
        }
        flakeGeo.attributes.position.needsUpdate = true;
        flakes.position.set(camera.position.x, camera.position.y - 22, camera.position.z + 40);

        renderer.render(scene, camera);
      },

      effect: function (ev) {
        if (!ev) return;
        var s;
        if (ev.type === 'boost') {
          s = sleds[ev.grade];
          puff(s.x, s.y + 0.6, s.z - 1.2, s.color, 18, 6);
        } else if (ev.type === 'snowball') {
          var from = sleds[ev.from];
          for (var i = 0; i < balls.length; i++) {
            if (balls[i].t >= 0) continue;
            var bl = balls[i];
            bl.t = 0; bl.to = ev.to; bl.sx = from.x; bl.sy = from.y + 1.6; bl.sz = from.z;
            bl.mesh.visible = true;
            break;
          }
        } else if (ev.type === 'hit') {
          s = sleds[ev.grade];
          s.wobble = 0.75;
          puff(s.x, s.y + 1.3, s.z, col('snow'), 26, 7);
        } else if (ev.type === 'blocked') {
          for (var r = 0; r < rings.length; r++) {
            if (rings[r].t >= 0) continue;
            rings[r].t = 0; rings[r].grade = ev.grade; rings[r].mesh.visible = true;
            break;
          }
          s = sleds[ev.grade];
          puff(s.x, s.y + 2.4, s.z, col('aurora'), 16, 5);
        } else if (ev.type === 'finish') {
          s = sleds[ev.grade];
          if (ev.place === 1) puff(s.x, s.y + 3, s.z + 2, col('gold'), 60, 9);
        }
      },

      project: function (grade) {
        var s = sleds[grade];
        if (!s) return { x: 0, y: 0, visible: false };
        var v = sledWorld(s).project(camera);
        var x = (v.x + 1) / 2 * viewW, y = (1 - v.y) / 2 * viewH;
        return { x: x, y: y, visible: v.z < 1 && x >= 0 && x <= viewW && y >= 0 && y <= viewH };
      },

      dispose: function () {
        scene.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.dispose(); });
        });
        textures.forEach(function (t) { t.dispose(); });
        renderer.dispose();
        renderer.forceContextLoss();
        if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
    return api;
  }

  window.__NOEL_SGP_WORLD = { createWorld: createWorld, zOf: zOf };
})();
