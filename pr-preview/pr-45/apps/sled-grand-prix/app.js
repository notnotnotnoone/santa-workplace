/*
 * apps/sled-grand-prix/app.js
 * Strategic Grade Sled Grand Prix: Mario Kart-style 3D downhill sleigh race
 * for Grades 9, 10, 11, and 12. Features crafted patterned sleighs with Santa
 * riders, multi-tiered snow-dusted pines, falling snow, runner spray, and
 * animated Boost / Sabotage / Shield mechanics.
 */
(function () {
  'use strict';

  var TRACK_LEN = 760;
  var TRACK_HALF_W = 11.5;
  var RACE_DURATION = 28;
  var GRADES = ['9', '10', '11', '12'];
  var GRADE_META = {
    '9':  { label: 'Grade 9',  short: 'G9',  token: '--sgp-g9',  hex: 0x4cc9f0, css: '#4cc9f0' },
    '10': { label: 'Grade 10', short: 'G10', token: '--sgp-g10', hex: 0x38e59b, css: '#38e59b' },
    '11': { label: 'Grade 11', short: 'G11', token: '--sgp-g11', hex: 0xffd166, css: '#ffd166' },
    '12': { label: 'Grade 12', short: 'G12', token: '--sgp-g12', hex: 0xff5c77, css: '#ff5c77' }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  /* Winding downhill mountain curve */
  function trackCenterX(z) {
    return Math.sin(z * 0.014) * 18 + Math.sin(z * 0.0065) * 11;
  }

  function trackSlopeY(z) {
    var base = -z * 0.24;
    var bump1 = (z > 210 && z < 236) ? Math.sin(((z - 210) / 26) * Math.PI) * 2.4 : 0;
    var bump2 = (z > 495 && z < 523) ? Math.sin(((z - 495) / 28) * Math.PI) * 2.8 : 0;
    return base + bump1 + bump2;
  }

  function isOnRamp(z) {
    return (z > 230 && z < 238) || (z > 517 && z < 525);
  }

  function trackTangentX(z) {
    return (trackCenterX(z + 0.5) - trackCenterX(z - 0.5));
  }

  /* Procedural painted sleigh wood + filigree + snowflake pattern texture */
  function createSleighTexture(THREE, accentCss, gradeLabel) {
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    var g = c.getContext('2d');

    /* Rich mahogany base */
    g.fillStyle = '#5c2318';
    g.fillRect(0, 0, 256, 128);

    /* Subtle wood grain */
    g.strokeStyle = 'rgba(30, 8, 4, 0.35)';
    g.lineWidth = 2;
    for (var y = 6; y < 128; y += 10) {
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(85, y + 3, 170, y - 3, 256, y);
      g.stroke();
    }

    /* Gold & grade-colored trim bands */
    g.fillStyle = '#d4a64a';
    g.fillRect(0, 10, 256, 8);
    g.fillRect(0, 106, 256, 8);
    g.fillStyle = accentCss;
    g.fillRect(0, 22, 256, 10);

    /* Festive diamond & snowflake motifs */
    g.strokeStyle = '#ffd98a';
    g.lineWidth = 2;
    for (var x = 28; x < 240; x += 48) {
      g.beginPath();
      g.moveTo(x, 54);
      g.lineTo(x + 12, 68);
      g.lineTo(x, 82);
      g.lineTo(x - 12, 68);
      g.closePath();
      g.stroke();

      g.fillStyle = accentCss;
      g.beginPath();
      g.arc(x, 68, 3.5, 0, Math.PI * 2);
      g.fill();
    }

    /* Grade crest badge */
    g.fillStyle = 'rgba(8, 17, 34, 0.85)';
    g.fillRect(102, 46, 52, 42);
    g.strokeStyle = accentCss;
    g.lineWidth = 3;
    g.strokeRect(102, 46, 52, 42);
    g.fillStyle = '#ffffff';
    g.font = 'bold 20px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(gradeLabel, 128, 67);

    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  /* Procedural snow surface texture with subtle ski grooves & sparkle */
  function createSnowTexture(THREE) {
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    var g = c.getContext('2d');

    g.fillStyle = '#dceeff';
    g.fillRect(0, 0, 256, 256);

    /* Soft wind-swept snow drifts & runner grooves */
    g.strokeStyle = 'rgba(155, 192, 232, 0.36)';
    g.lineWidth = 3;
    for (var x = 24; x < 256; x += 48) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 4, 256);
      g.stroke();
    }

    /* Crisp crystalline sparkles */
    for (var i = 0; i < 220; i++) {
      g.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(170,205,245,0.45)';
      var sx = (i * 73) % 256;
      var sy = (i * 137) % 256;
      g.fillRect(sx, sy, 2, 2);
    }

    var tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 44);
    return tex;
  }

  /* Build a realistic curved sleigh with Santa inside */
  function buildCraftedSleigh(THREE, meta) {
    var group = new THREE.Group();
    var patternTex = createSleighTexture(THREE, meta.css, meta.short);
    var hullMat = new THREE.MeshLambertMaterial({ map: patternTex });
    var trimMat = new THREE.MeshLambertMaterial({ color: meta.hex });
    var brassMat = new THREE.MeshLambertMaterial({ color: 0xd9ab4e });
    var darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x3b1710 });

    /* Curved brass runners with curled front tips */
    var runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.16, -1.75),
      new THREE.Vector3(0, 0.14, 0.0),
      new THREE.Vector3(0, 0.22, 1.35),
      new THREE.Vector3(0, 0.65, 1.85),
      new THREE.Vector3(0, 0.92, 1.62)
    ]);
    var runnerGeo = new THREE.TubeGeometry(runnerCurve, 22, 0.075, 8, false);
    var rL = new THREE.Mesh(runnerGeo, brassMat);
    rL.position.x = -0.82;
    var rR = new THREE.Mesh(runnerGeo, brassMat);
    rR.position.x = 0.82;
    group.add(rL, rR);

    /* Runner support struts */
    var strutGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.48, 6);
    var strutZ = [-0.95, 0.1, 1.05];
    for (var sIdx = 0; sIdx < strutZ.length; sIdx++) {
      for (var sx = -0.82; sx <= 0.83; sx += 1.64) {
        var st = new THREE.Mesh(strutGeo, brassMat);
        st.position.set(sx, 0.36, strutZ[sIdx]);
        group.add(st);
      }
    }

    /* Sculpted sleigh floor & patterned side panels */
    var floor = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.18, 2.75), darkWoodMat);
    floor.position.set(0, 0.56, -0.05);
    group.add(floor);

    var sideGeo = new THREE.BoxGeometry(0.14, 0.72, 2.7);
    var sideL = new THREE.Mesh(sideGeo, hullMat);
    sideL.position.set(-0.82, 0.92, -0.05);
    var sideR = new THREE.Mesh(sideGeo, hullMat);
    sideR.position.set(0.82, 0.92, -0.05);
    group.add(sideL, sideR);

    /* Curved front prow / dashboard */
    var prow = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.78, 0.22), hullMat);
    prow.position.set(0, 0.96, 1.28);
    prow.rotation.x = 0.28;
    group.add(prow);

    var prowTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.84, 8), brassMat);
    prowTrim.rotation.z = Math.PI / 2;
    prowTrim.position.set(0, 1.36, 1.38);
    group.add(prowTrim);

    /* High sculpted backrest + rear crest */
    var backrest = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.96, 0.22), hullMat);
    backrest.position.set(0, 1.06, -1.36);
    backrest.rotation.x = -0.18;
    group.add(backrest);

    var cushion = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.28, 0.88), trimMat);
    cushion.position.set(0, 0.78, -0.68);
    group.add(cushion);

    /* Warm glowing rear lantern */
    var lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 10, 10),
      new THREE.MeshBasicMaterial({ color: meta.hex })
    );
    lantern.position.set(0, 1.62, -1.52);
    group.add(lantern);

    /* Santa Rider sitting inside the sleigh */
    var santa = new THREE.Group();
    santa.position.set(0, 0.88, -0.45);

    var redSuitMat = new THREE.MeshLambertMaterial({ color: 0xc82333 });
    var whiteFurMat = new THREE.MeshLambertMaterial({ color: 0xf7fbff });
    var skinMat = new THREE.MeshLambertMaterial({ color: 0xf4c7a1 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x1e222b });

    /* Torso + white fur collar + black belt */
    var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.76, 10), redSuitMat);
    torso.position.y = 0.38;
    var belt = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.42, 0.12, 10), darkMat);
    belt.position.y = 0.26;
    var buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.08), brassMat);
    buckle.position.set(0, 0.26, 0.41);
    var furCollar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 14), whiteFurMat);
    furCollar.rotation.x = Math.PI / 2;
    furCollar.position.y = 0.74;
    santa.add(torso, belt, buckle, furCollar);

    /* Head + beard + rosy nose */
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), skinMat);
    head.position.y = 0.96;
    var beard = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.36, 10), whiteFurMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, 0.8, 0.12);
    santa.add(head, beard);

    /* Santa Hat + Pom-pom */
    var hatGroup = new THREE.Group();
    hatGroup.position.set(0, 1.12, 0);
    var hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.07, 8, 14), whiteFurMat);
    hatBand.rotation.x = Math.PI / 2;
    var hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 10), redSuitMat);
    hatCone.position.set(0, 0.24, -0.08);
    hatCone.rotation.x = -0.35;
    var pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), whiteFurMat);
    pom.position.set(0, 0.48, -0.22);
    hatGroup.add(hatBand, hatCone, pom);
    santa.add(hatGroup);

    /* Gloved arms reaching forward */
    var armGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.52, 8);
    var armL = new THREE.Mesh(armGeo, redSuitMat);
    armL.position.set(-0.38, 0.62, 0.25);
    armL.rotation.x = Math.PI / 2.6;
    var armR = new THREE.Mesh(armGeo, redSuitMat);
    armR.position.set(0.38, 0.62, 0.25);
    armR.rotation.x = Math.PI / 2.6;
    santa.add(armL, armR);

    group.add(santa);

    /* Boost turbo flame + ring */
    var flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 2.0, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.88 })
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, 0.68, -2.35);
    flame.visible = false;
    group.add(flame);

    /* Shimmering Aurora Shield Dome */
    var shieldGroup = new THREE.Group();
    shieldGroup.position.set(0, 1.1, 0);
    var shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 22, 16),
      new THREE.MeshBasicMaterial({ color: 0x5cf2c2, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    var shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.06, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x9effe2, transparent: true, opacity: 0.65 })
    );
    shieldRing.rotation.x = Math.PI / 2;
    shieldGroup.add(shieldDome, shieldRing);
    shieldGroup.visible = false;
    group.add(shieldGroup);

    return { group: group, santa: santa, hat: hatGroup, flame: flame, shield: shieldGroup };
  }

  /* Multi-tiered organic snow-dusted pine tree */
  function buildRealisticPine(THREE, scale, rotY) {
    var tree = new THREE.Group();
    var trunkMat = new THREE.MeshLambertMaterial({ color: 0x4b3021 });
    var pineMat = new THREE.MeshLambertMaterial({ color: 0x174a38 });
    var pineDarkMat = new THREE.MeshLambertMaterial({ color: 0x113a2c });
    var snowMat = new THREE.MeshLambertMaterial({ color: 0xeaf4ff });

    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, 2.4, 7), trunkMat);
    trunk.position.y = 1.2;
    tree.add(trunk);

    var tiers = [
      { y: 2.8, r: 2.5, h: 2.6, snowR: 1.85 },
      { y: 4.3, r: 2.0, h: 2.4, snowR: 1.48 },
      { y: 5.7, r: 1.5, h: 2.1, snowR: 1.12 },
      { y: 7.0, r: 0.95, h: 1.8, snowR: 0.72 }
    ];

    for (var i = 0; i < tiers.length; i++) {
      var td = tiers[i];
      var bough = new THREE.Mesh(
        new THREE.ConeGeometry(td.r, td.h, 8),
        i % 2 === 0 ? pineMat : pineDarkMat
      );
      bough.position.y = td.y;
      bough.rotation.y = i * 0.45;

      var cap = new THREE.Mesh(new THREE.ConeGeometry(td.snowR, td.h * 0.56, 8), snowMat);
      cap.position.y = td.y + td.h * 0.25;
      cap.rotation.y = i * 0.45;
      tree.add(bough, cap);
    }

    tree.scale.setScalar(scale);
    tree.rotation.y = rotY;
    return tree;
  }

  /* Procedural SFX using ctx.audio */
  function createSound(ctx) {
    var muted = false;
    var activeNodes = [];

    function tone(freq, endFreq, dur, type, gainVal) {
      if (muted || !ctx.audio || !ctx.audio.context) return;
      var ac = ctx.audio.context;
      if (ac.state === 'suspended') return;
      try {
        var now = ac.currentTime;
        var osc = ac.createOscillator();
        var gain = ac.createGain();
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
        gain.gain.setValueAtTime(gainVal || 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.audio.output);
        osc.start(now);
        osc.stop(now + dur + 0.02);
        activeNodes.push(osc);
        osc.onended = function () {
          var idx = activeNodes.indexOf(osc);
          if (idx >= 0) activeNodes.splice(idx, 1);
        };
      } catch (e) {}
    }

    return {
      toggleMute: function () { muted = !muted; return muted; },
      boost: function () { tone(260, 660, 0.28, 'sawtooth', 0.06); },
      shield: function () { tone(520, 920, 0.3, 'sine', 0.07); },
      hit: function () { tone(180, 68, 0.24, 'square', 0.07); },
      deflect: function () { tone(760, 1180, 0.2, 'triangle', 0.08); },
      finish: function () {
        tone(523.25, 659.25, 0.25, 'triangle', 0.09);
        ctx.timeout(function () { tone(659.25, 783.99, 0.3, 'triangle', 0.09); }, 140);
        ctx.timeout(function () { tone(783.99, 1046.5, 0.45, 'triangle', 0.1); }, 280);
      },
      stopAll: function () {
        for (var i = 0; i < activeNodes.length; i++) {
          try { activeNodes[i].stop(); } catch (e) {}
        }
        activeNodes.length = 0;
      }
    };
  }

  NOEL.registerApp({
    id: 'sled-grand-prix',
    mount: function (root, ctx) {
      var devCrowdEnabled = /[?&]devcrowd=1\b/.test(window.location.search);
      var sfx = createSound(ctx);

      root.innerHTML =
        '<div class="sgp-stage"></div>' +
        '<div class="sgp-hud-top">' +
          '<div class="sgp-ranks" aria-live="polite"></div>' +
          '<div class="sgp-hud-right">' +
            '<div class="sgp-timer">0:28</div>' +
            '<button type="button" class="sgp-icon-btn sgp-cam-btn">Solo Cam</button>' +
            '<button type="button" class="sgp-icon-btn sgp-mute-btn">Sound On</button>' +
          '</div>' +
        '</div>' +
        '<div class="sgp-hud-bottom">' +
          '<div class="sgp-ticker">Pick a grade to race solo, or launch Crowd Mode!</div>' +
          '<div class="sgp-controls" hidden>' +
            '<div class="sgp-steer-group">' +
              '<button type="button" class="sgp-steer-btn sgp-left-btn" aria-label="Steer left">&#9664;</button>' +
              '<button type="button" class="sgp-steer-btn sgp-right-btn" aria-label="Steer right">&#9654;</button>' +
            '</div>' +
            '<button type="button" class="sgp-action-btn is-boost" data-act="boost">Boost <span class="sgp-keycap">Space</span><span class="sgp-cd-bar"></span></button>' +
            '<button type="button" class="sgp-action-btn is-sabotage" data-act="sabotage">Sabotage <span class="sgp-keycap">2</span><span class="sgp-cd-bar"></span></button>' +
            '<button type="button" class="sgp-action-btn is-shield" data-act="shield">Shield <span class="sgp-keycap">3</span><span class="sgp-cd-bar"></span></button>' +
          '</div>' +
        '</div>' +
        '<div class="sgp-overlay sgp-start-overlay">' +
          '<div class="sgp-card">' +
            '<h2 class="sgp-title">Grade Sled Grand Prix</h2>' +
            '<p class="sgp-subtitle">Race Santa\'s sleighs down the North Pole mountain! Pick your grade to drive, or watch all 4 grades battle in Crowd Mode.</p>' +
            '<div class="sgp-grade-grid">' +
              '<button type="button" class="sgp-grade-btn" data-grade="9"><span class="sgp-dot" data-grade="9"></span>Grade 9</button>' +
              '<button type="button" class="sgp-grade-btn" data-grade="10"><span class="sgp-dot" data-grade="10"></span>Grade 10</button>' +
              '<button type="button" class="sgp-grade-btn" data-grade="11"><span class="sgp-dot" data-grade="11"></span>Grade 11</button>' +
              '<button type="button" class="sgp-grade-btn" data-grade="12"><span class="sgp-dot" data-grade="12"></span>Grade 12</button>' +
            '</div>' +
            '<button type="button" class="sgp-secondary-btn sgp-crowd-start-btn">Watch All 4 Grades (Crowd Mode)</button>' +
          '</div>' +
        '</div>' +
        '<div class="sgp-overlay sgp-podium-overlay" hidden>' +
          '<div class="sgp-card">' +
            '<h2 class="sgp-title sgp-winner-title">Grade 11 Wins!</h2>' +
            '<p class="sgp-subtitle sgp-winner-sub">Photo finish at the North Pole arch.</p>' +
            '<ul class="sgp-podium-list"></ul>' +
            '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">' +
              '<button type="button" class="sgp-primary-btn sgp-rematch-btn">Race Again</button>' +
              '<button type="button" class="sgp-secondary-btn sgp-pick-grade-btn">Switch Grade</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="sgp-devcrowd" hidden>' +
          '<h4>Dev Crowd Simulator</h4>' +
          '<button type="button" data-sim="burst-50">Fire 50 Random Actions</button>' +
          '<button type="button" data-sim="burst-150">Fire 150 Phone Storm</button>' +
          '<button type="button" data-sim="sabotage-leader">10x Sabotage Leader</button>' +
          '<button type="button" data-sim="shield-all">All Grades Shield</button>' +
          '<button type="button" data-sim="reset-crowd">Restart Crowd Race</button>' +
        '</div>';

      var stageEl = root.querySelector('.sgp-stage');
      var ranksEl = root.querySelector('.sgp-ranks');
      var timerEl = root.querySelector('.sgp-timer');
      var tickerEl = root.querySelector('.sgp-ticker');
      var controlsEl = root.querySelector('.sgp-controls');
      var startOverlay = root.querySelector('.sgp-start-overlay');
      var podiumOverlay = root.querySelector('.sgp-podium-overlay');
      var winnerTitleEl = root.querySelector('.sgp-winner-title');
      var winnerSubEl = root.querySelector('.sgp-winner-sub');
      var podiumListEl = root.querySelector('.sgp-podium-list');
      var camBtn = root.querySelector('.sgp-cam-btn');
      var muteBtn = root.querySelector('.sgp-mute-btn');
      var devCrowdEl = root.querySelector('.sgp-devcrowd');

      if (devCrowdEnabled) devCrowdEl.hidden = false;

      var mode = 'idle';
      var playerGrade = '9';
      var cameraStyle = 'follow';
      var timeLeft = RACE_DURATION;
      var finishOrder = [];
      var keys = { left: false, right: false };
      var cooldowns = { boost: 0, sabotage: 0, shield: 0 };
      var CD_MAX = { boost: 3.0, sabotage: 4.2, shield: 4.2 };
      var shakeIntensity = 0;

      var sleds = {};
      var boostPads = [110, 260, 395, 560, 665];
      var padOffsets = [-4.2, 3.6, -2.5, 4.4, 0];

      function resetRace(newMode, chosenGrade) {
        mode = newMode;
        if (chosenGrade) playerGrade = chosenGrade;
        cameraStyle = newMode === 'solo' ? 'follow' : 'pack';
        camBtn.textContent = cameraStyle === 'follow' ? 'Solo Cam' : 'Pack Cam';
        timeLeft = RACE_DURATION;
        finishOrder = [];
        cooldowns.boost = 0;
        cooldowns.sabotage = 0;
        cooldowns.shield = 0;
        shakeIntensity = 0;

        for (var i = 0; i < GRADES.length; i++) {
          var g = GRADES[i];
          var laneOffset = (i - 1.5) * 4.2;
          sleds[g] = {
            grade: g,
            z: 8 + i * 0.6,
            xOffset: laneOffset,
            targetXOffset: laneOffset,
            vx: 0,
            speed: 24,
            yOffset: 0,
            vy: 0,
            boostTimer: 0,
            slowTimer: 0,
            shieldTimer: 0,
            wobbleTimer: 0,
            tilt: 0,
            finished: false,
            finishTime: 0,
            aiTimer: 0.7 + i * 0.4,
            users: {}
          };
        }

        startOverlay.hidden = true;
        podiumOverlay.hidden = true;
        controlsEl.hidden = newMode !== 'solo';
        tickerEl.textContent = newMode === 'solo'
          ? 'Steer with A/D or Arrows. Space = Boost, 2 = Sabotage, 3 = Shield!'
          : 'Crowd Mode live! Phones: hit Boost, Sabotage, or Shield!';
      }

      function getStandings() {
        var list = GRADES.map(function (g) { return sleds[g]; });
        list.sort(function (a, b) {
          if (a.finished && b.finished) return a.finishTime - b.finishTime;
          if (a.finished) return -1;
          if (b.finished) return 1;
          return b.z - a.z;
        });
        return list;
      }

      function crowdWeight(sled) {
        var count = Object.keys(sled.users).length;
        return 1 / Math.sqrt(Math.max(1, count));
      }

      var spawnSnowballVisual = function () {};
      var spawnSparkBurst = function () {};

      function triggerAction(grade, action, userId, targetGrade) {
        var sled = sleds[grade];
        if (!sled || sled.finished) return;
        if (userId) sled.users[userId] = true;

        var weight = mode === 'crowd' ? clamp(crowdWeight(sled) * 1.4, 0.35, 1.15) : 1.0;

        if (action === 'boost') {
          sled.boostTimer = Math.max(sled.boostTimer, 1.5 * weight + 0.55);
          sled.speed = Math.max(sled.speed, 33 + 5 * weight);
          spawnSparkBurst(sled, GRADE_META[grade].hex, 10);
          if (mode === 'solo' && grade === playerGrade) sfx.boost();
          tickerEl.textContent = GRADE_META[grade].label + ' hit Turbo Boost!';
        } else if (action === 'shield') {
          sled.shieldTimer = Math.max(sled.shieldTimer, 2.8);
          if (mode === 'solo' && grade === playerGrade) sfx.shield();
          tickerEl.textContent = GRADE_META[grade].label + ' raised an Aurora Shield!';
        } else if (action === 'sabotage') {
          var standings = getStandings();
          var target = targetGrade && sleds[targetGrade] ? sleds[targetGrade] : null;
          if (!target || target.grade === grade) {
            target = standings[0].grade === grade ? standings[1] : standings[0];
          }
          if (!target || target.finished) return;
          spawnSnowballVisual(sled, target);
          if (target.shieldTimer > 0) {
            target.shieldTimer = Math.max(0, target.shieldTimer - 0.5);
            spawnSparkBurst(target, 0x5cf2c2, 10);
            sfx.deflect();
            tickerEl.textContent = GRADE_META[target.grade].label + ' deflected ' + GRADE_META[grade].short + "'s snowball!";
          } else {
            target.slowTimer = Math.max(target.slowTimer, 1.5 * weight + 0.4);
            target.wobbleTimer = 0.75;
            target.speed = Math.min(target.speed, 16.5);
            spawnSparkBurst(target, 0xeaf4ff, 12);
            if (mode === 'solo' && target.grade === playerGrade) {
              shakeIntensity = 0.6;
              sfx.hit();
            }
            tickerEl.textContent = GRADE_META[grade].label + ' snowballed ' + GRADE_META[target.grade].label + '!';
          }
        }
      }

      /* 3D Scene Setup */
      var THREE = window.THREE;
      var renderer = null;
      var scene = null;
      var camera = null;
      var sledMeshes = {};
      var snowballPool = [];
      var sparkPool = [];
      var snowFlakes = null;
      var padMeshes = [];
      var fallbackCanvas = null;
      var fallbackCtx = null;
      var viewW = 960;
      var viewH = 600;

      function init3D() {
        if (!THREE) return false;
        try {
          renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        } catch (e) {
          return false;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        stageEl.appendChild(renderer.domElement);

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x071224);
        scene.fog = new THREE.FogExp2(0x0a1932, 0.0082);

        camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.5, 360);

        /* Moonlight + warm sleigh-glow hemisphere lighting */
        var hemi = new THREE.HemisphereLight(0xa3d4ff, 0x1a2d4c, 0.95);
        scene.add(hemi);
        var dirLight = new THREE.DirectionalLight(0xe6f2ff, 1.15);
        dirLight.position.set(30, 65, -25);
        scene.add(dirLight);

        /* Starfield + Layered Aurora Sky Ribbons */
        var starGeo = new THREE.BufferGeometry();
        var starCount = 520;
        var starPos = new Float32Array(starCount * 3);
        for (var s = 0; s < starCount; s++) {
          starPos[s * 3] = (Math.random() - 0.5) * 440;
          starPos[s * 3 + 1] = 35 + Math.random() * 145;
          starPos[s * 3 + 2] = Math.random() * (TRACK_LEN + 240) - 80;
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
        scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xedf6ff, size: 1.25 })));

        for (var a = 0; a < 3; a++) {
          var ribbon = new THREE.Mesh(
            new THREE.PlaneGeometry(280, 28, 20, 1),
            new THREE.MeshBasicMaterial({
              color: a === 1 ? 0x62f5d0 : 0x3ad6b8,
              transparent: true,
              opacity: 0.2,
              side: THREE.DoubleSide
            })
          );
          ribbon.position.set((a - 1) * 65, 86 + a * 12, 230 + a * 185);
          ribbon.rotation.x = 0.35;
          ribbon.rotation.z = (a - 1) * 0.14;
          scene.add(ribbon);
        }

        /* Winding Downhill Snow Track with Procedural Snow Texture */
        var segs = 200;
        var trackGeo = new THREE.BufferGeometry();
        var verts = [];
        var uvs = [];
        var colors = [];
        var indices = [];
        var cSnow = new THREE.Color(0xffffff);
        var cBank = new THREE.Color(0x95bbe3);

        for (var i = 0; i <= segs; i++) {
          var vRatio = i / segs;
          var z = vRatio * (TRACK_LEN + 60) - 20;
          var cx = trackCenterX(z);
          var cy = trackSlopeY(z);
          var w = TRACK_HALF_W;
          var bankW = w + 7.5;

          verts.push(cx - bankW, cy + 2.4, z);
          verts.push(cx - w, cy, z);
          verts.push(cx + w, cy, z);
          verts.push(cx + bankW, cy + 2.4, z);

          uvs.push(0, vRatio, 0.2, vRatio, 0.8, vRatio, 1, vRatio);

          colors.push(cBank.r, cBank.g, cBank.b);
          colors.push(cSnow.r, cSnow.g, cSnow.b);
          colors.push(cSnow.r, cSnow.g, cSnow.b);
          colors.push(cBank.r, cBank.g, cBank.b);

          if (i < segs) {
            var row = i * 4;
            var next = (i + 1) * 4;
            for (var k = 0; k < 3; k++) {
              indices.push(row + k, next + k, row + k + 1);
              indices.push(row + k + 1, next + k, next + k + 1);
            }
          }
        }
        trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        trackGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        trackGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        trackGeo.setIndex(indices);
        trackGeo.computeVertexNormals();
        var snowTex = createSnowTexture(THREE);
        scene.add(new THREE.Mesh(
          trackGeo,
          new THREE.MeshLambertMaterial({ map: snowTex, vertexColors: true })
        ));

        /* Realistic Multi-Tiered Pine Trees & Glowing Lantern Posts */
        var postGeo = new THREE.CylinderGeometry(0.14, 0.17, 3.8, 6);
        var postMat = new THREE.MeshLambertMaterial({ color: 0x5c3d28 });
        var lampGeo = new THREE.SphereGeometry(0.42, 10, 10);
        var lampMat = new THREE.MeshBasicMaterial({ color: 0xffd584 });
        var haloGeo = new THREE.SphereGeometry(1.15, 10, 10);
        var haloMat = new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.16 });

        for (var pz = 14; pz < TRACK_LEN + 20; pz += 16) {
          var pcx = trackCenterX(pz);
          var pcy = trackSlopeY(pz);
          for (var side = -1; side <= 1; side += 2) {
            var treeX = pcx + side * (TRACK_HALF_W + 4.4 + ((pz * 7) % 6));
            var tree = buildRealisticPine(THREE, 0.85 + ((pz % 5) * 0.12), (pz * 1.3) % Math.PI);
            tree.position.set(treeX, pcy + 0.6, pz);
            scene.add(tree);

            if (pz % 32 === 14) {
              var lampX = pcx + side * (TRACK_HALF_W + 0.55);
              var post = new THREE.Mesh(postGeo, postMat);
              post.position.set(lampX, pcy + 1.9, pz);
              var lamp = new THREE.Mesh(lampGeo, lampMat);
              lamp.position.set(lampX, pcy + 3.85, pz);
              var halo = new THREE.Mesh(haloGeo, haloMat);
              halo.position.set(lampX, pcy + 3.85, pz);
              scene.add(post, lamp, halo);
            }
          }
        }

        /* Animated Boost Pads */
        var padGeo = new THREE.PlaneGeometry(3.4, 5.2);
        for (var b = 0; b < boostPads.length; b++) {
          var bz = boostPads[b];
          var padMat = new THREE.MeshBasicMaterial({ color: 0x5cf2c2, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
          var pad = new THREE.Mesh(padGeo, padMat);
          pad.position.set(trackCenterX(bz) + padOffsets[b], trackSlopeY(bz) + 0.16, bz);
          pad.rotation.x = -Math.PI / 2 + 0.23;
          scene.add(pad);
          padMeshes.push(pad);
        }

        /* Finish Line Arch */
        var fcx = trackCenterX(TRACK_LEN);
        var fcy = trackSlopeY(TRACK_LEN);
        var pillarGeo = new THREE.CylinderGeometry(0.55, 0.72, 11.5, 10);
        var pillarMat = new THREE.MeshLambertMaterial({ color: 0xc93b4b });
        var pLeft = new THREE.Mesh(pillarGeo, pillarMat);
        pLeft.position.set(fcx - TRACK_HALF_W, fcy + 5.5, TRACK_LEN);
        var pRight = new THREE.Mesh(pillarGeo, pillarMat);
        pRight.position.set(fcx + TRACK_HALF_W, fcy + 5.5, TRACK_LEN);
        var banner = new THREE.Mesh(
          new THREE.BoxGeometry(TRACK_HALF_W * 2 + 1.5, 2.5, 0.9),
          new THREE.MeshBasicMaterial({ color: 0xffd166 })
        );
        banner.position.set(fcx, fcy + 10.6, TRACK_LEN);
        scene.add(pLeft, pRight, banner);

        /* 4 Crafted Grade Sleighs with Santa */
        for (var gIdx = 0; gIdx < GRADES.length; gIdx++) {
          var g = GRADES[gIdx];
          var built = buildCraftedSleigh(THREE, GRADE_META[g]);
          scene.add(built.group);
          sledMeshes[g] = built;
        }

        /* Falling 3D Snowflakes */
        var flakeCount = 260;
        var flakeGeo = new THREE.BufferGeometry();
        var flakePos = new Float32Array(flakeCount * 3);
        for (var f = 0; f < flakeCount; f++) {
          flakePos[f * 3] = (Math.random() - 0.5) * 70;
          flakePos[f * 3 + 1] = Math.random() * 35;
          flakePos[f * 3 + 2] = (Math.random() - 0.5) * 90;
        }
        flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
        snowFlakes = new THREE.Points(
          flakeGeo,
          new THREE.PointsMaterial({ color: 0xf4f9ff, size: 0.35, transparent: true, opacity: 0.78 })
        );
        scene.add(snowFlakes);

        /* Pooled Snowballs & Runner Spray / Spark Particles */
        var sbGeo = new THREE.SphereGeometry(0.48, 10, 10);
        var sbMat = new THREE.MeshBasicMaterial({ color: 0xf6fbff });
        for (var p = 0; p < 18; p++) {
          var sb = new THREE.Mesh(sbGeo, sbMat);
          sb.visible = false;
          scene.add(sb);
          snowballPool.push({ mesh: sb, active: false, t: 0, fromX: 0, fromY: 0, fromZ: 0, targetGrade: '9' });
        }

        var spGeo = new THREE.SphereGeometry(0.18, 6, 6);
        for (var sp = 0; sp < 72; sp++) {
          var spMesh = new THREE.Mesh(spGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
          spMesh.visible = false;
          scene.add(spMesh);
          sparkPool.push({ mesh: spMesh, active: false, life: 0, vx: 0, vy: 0, vz: 0 });
        }

        spawnSnowballVisual = function (fromSled, targetSled) {
          for (var i = 0; i < snowballPool.length; i++) {
            var item = snowballPool[i];
            if (!item.active) {
              item.active = true;
              item.t = 0;
              item.fromX = trackCenterX(fromSled.z) + fromSled.xOffset;
              item.fromY = trackSlopeY(fromSled.z) + 1.4;
              item.fromZ = fromSled.z;
              item.targetGrade = targetSled.grade;
              item.mesh.visible = true;
              break;
            }
          }
        };

        spawnSparkBurst = function (sled, hexColor, count) {
          var n = count || 6;
          var spawned = 0;
          var sx = trackCenterX(sled.z) + sled.xOffset;
          var sy = trackSlopeY(sled.z) + 0.55;
          for (var i = 0; i < sparkPool.length && spawned < n; i++) {
            var pItem = sparkPool[i];
            if (!pItem.active) {
              pItem.active = true;
              pItem.life = 0.42;
              pItem.vx = (Math.random() - 0.5) * 7;
              pItem.vy = 1.6 + Math.random() * 4.2;
              pItem.vz = -3 - Math.random() * 4;
              pItem.mesh.material.color.setHex(hexColor);
              pItem.mesh.position.set(sx + (Math.random() - 0.5) * 1.4, sy, sled.z - 1.3);
              pItem.mesh.visible = true;
              spawned++;
            }
          }
        };

        return true;
      }

      var has3D = init3D();
      if (!has3D) {
        fallbackCanvas = document.createElement('canvas');
        fallbackCanvas.style.width = '100%';
        fallbackCanvas.style.height = '100%';
        stageEl.appendChild(fallbackCanvas);
        fallbackCtx = fallbackCanvas.getContext('2d');
      }

      ctx.onResize(function (rect) {
        viewW = Math.max(320, rect.width || 960);
        viewH = Math.max(240, rect.height || 600);
        if (renderer && camera) {
          renderer.setSize(viewW, viewH);
          camera.aspect = viewW / viewH;
          camera.updateProjectionMatrix();
        }
        if (fallbackCanvas) {
          fallbackCanvas.width = viewW;
          fallbackCanvas.height = viewH;
        }
      });

      ctx.events.on('stage:sled-action', function (payload) {
        if (!payload || !sleds[payload.grade]) return;
        if (mode === 'idle') resetRace('crowd');
        if (mode !== 'finished') {
          triggerAction(payload.grade, payload.action, payload.userId, payload.targetGrade);
        }
      });

      ctx.on(window, 'keydown', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
        if (mode === 'solo') {
          if (e.key === '1' || e.key === ' ') { e.preventDefault(); useSoloAction('boost'); }
          if (e.key === '2') useSoloAction('sabotage');
          if (e.key === '3') useSoloAction('shield');
        }
      });

      ctx.on(window, 'keyup', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
      });

      function useSoloAction(action) {
        if (mode !== 'solo' || cooldowns[action] > 0) return;
        cooldowns[action] = CD_MAX[action];
        triggerAction(playerGrade, action, 'solo-player');
      }

      var gradeBtns = root.querySelectorAll('.sgp-grade-btn');
      for (var gb = 0; gb < gradeBtns.length; gb++) {
        (function (btn) {
          ctx.on(btn, 'click', function () {
            resetRace('solo', btn.getAttribute('data-grade'));
          });
        })(gradeBtns[gb]);
      }

      ctx.on(root.querySelector('.sgp-crowd-start-btn'), 'click', function () {
        resetRace('crowd');
      });
      ctx.on(root.querySelector('.sgp-rematch-btn'), 'click', function () {
        resetRace(mode === 'finished' ? (controlsEl.hidden ? 'crowd' : 'solo') : mode, playerGrade);
      });
      ctx.on(root.querySelector('.sgp-pick-grade-btn'), 'click', function () {
        podiumOverlay.hidden = true;
        startOverlay.hidden = false;
        mode = 'idle';
      });
      ctx.on(camBtn, 'click', function () {
        cameraStyle = cameraStyle === 'follow' ? 'pack' : 'follow';
        camBtn.textContent = cameraStyle === 'follow' ? 'Solo Cam' : 'Pack Cam';
      });
      ctx.on(muteBtn, 'click', function () {
        var m = sfx.toggleMute();
        muteBtn.textContent = m ? 'Muted' : 'Sound On';
      });

      var actionBtns = root.querySelectorAll('.sgp-action-btn');
      for (var ab = 0; ab < actionBtns.length; ab++) {
        (function (btn) {
          ctx.on(btn, 'click', function () {
            useSoloAction(btn.getAttribute('data-act'));
          });
        })(actionBtns[ab]);
      }

      var leftBtn = root.querySelector('.sgp-left-btn');
      var rightBtn = root.querySelector('.sgp-right-btn');
      ctx.on(leftBtn, 'pointerdown', function () { keys.left = true; });
      ctx.on(leftBtn, 'pointerup', function () { keys.left = false; });
      ctx.on(leftBtn, 'pointerleave', function () { keys.left = false; });
      ctx.on(rightBtn, 'pointerdown', function () { keys.right = true; });
      ctx.on(rightBtn, 'pointerup', function () { keys.right = false; });
      ctx.on(rightBtn, 'pointerleave', function () { keys.right = false; });

      if (devCrowdEnabled) {
        var simBtns = devCrowdEl.querySelectorAll('button');
        for (var sbIdx = 0; sbIdx < simBtns.length; sbIdx++) {
          (function (btn) {
            ctx.on(btn, 'click', function () {
              var sim = btn.getAttribute('data-sim');
              if (sim === 'reset-crowd') { resetRace('crowd'); return; }
              if (mode === 'idle' || mode === 'finished') resetRace('crowd');
              if (sim === 'burst-50' || sim === 'burst-150') {
                var n = sim === 'burst-150' ? 150 : 50;
                var acts = ['boost', 'sabotage', 'shield'];
                for (var k = 0; k < n; k++) {
                  var rg = GRADES[Math.floor(Math.random() * 4)];
                  var ra = acts[Math.floor(Math.random() * 3)];
                  ctx.events.emit('stage:sled-action', { grade: rg, action: ra, userId: 'sim-' + (k % 90) });
                }
              } else if (sim === 'sabotage-leader') {
                for (var m = 0; m < 10; m++) {
                  ctx.events.emit('stage:sled-action', { grade: GRADES[m % 4], action: 'sabotage', userId: 'sim-sab-' + m });
                }
              } else if (sim === 'shield-all') {
                for (var sg = 0; sg < 4; sg++) {
                  ctx.events.emit('stage:sled-action', { grade: GRADES[sg], action: 'shield', userId: 'sim-sh-' + sg });
                }
              }
            });
          })(simBtns[sbIdx]);
        }
      }

      resetRace('idle', '9');
      startOverlay.hidden = false;

      var sprayTick = 0;

      ctx.frame(function (dt, t) {
        var step = Math.min(dt, 0.05);
        sprayTick += step;

        for (var actKey in cooldowns) {
          if (cooldowns[actKey] > 0) cooldowns[actKey] = Math.max(0, cooldowns[actKey] - step);
        }
        for (var abIdx = 0; abIdx < actionBtns.length; abIdx++) {
          var bEl = actionBtns[abIdx];
          var aName = bEl.getAttribute('data-act');
          var rem = cooldowns[aName];
          bEl.disabled = rem > 0;
          bEl.querySelector('.sgp-cd-bar').style.width = ((rem / CD_MAX[aName]) * 100) + '%';
        }

        if (mode === 'solo' || mode === 'crowd') {
          timeLeft = Math.max(0, timeLeft - step);
          var standings = getStandings();
          var leadZ = standings[0].z;

          for (var i = 0; i < GRADES.length; i++) {
            var s = sleds[GRADES[i]];
            if (s.finished) continue;

            if (s.boostTimer > 0) s.boostTimer -= step;
            if (s.slowTimer > 0) s.slowTimer -= step;
            if (s.shieldTimer > 0) s.shieldTimer -= step;
            if (s.wobbleTimer > 0) s.wobbleTimer -= step;

            if (mode === 'solo' && s.grade === playerGrade) {
              var steerInput = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
              s.vx = lerp(s.vx, steerInput * 14.5, step * 8);
              s.xOffset = clamp(s.xOffset + s.vx * step, -TRACK_HALF_W + 1.2, TRACK_HALF_W - 1.2);
              s.tilt = lerp(s.tilt, steerInput * 0.28, step * 9);
            } else {
              s.aiTimer -= step;
              if (s.aiTimer <= 0) {
                s.aiTimer = 0.75 + Math.random() * 1.1;
                s.targetXOffset = (Math.random() - 0.5) * (TRACK_HALF_W * 1.45);
                if (mode === 'solo') {
                  var rAct = Math.random();
                  if (rAct < 0.30) triggerAction(s.grade, 'boost');
                  else if (rAct < 0.45) triggerAction(s.grade, 'sabotage');
                  else if (rAct < 0.58) triggerAction(s.grade, 'shield');
                }
              }
              var dx = s.targetXOffset - s.xOffset;
              s.xOffset += clamp(dx, -6.5 * step, 6.5 * step);
              s.tilt = lerp(s.tilt, clamp(dx * 0.055, -0.24, 0.24), step * 6);
            }

            /* Boost pads check */
            for (var bp = 0; bp < boostPads.length; bp++) {
              if (Math.abs(s.z - boostPads[bp]) < 2.8 && Math.abs(s.xOffset - padOffsets[bp]) < 2.4) {
                if (s.boostTimer < 0.4) {
                  s.boostTimer = 1.0;
                  spawnSparkBurst(s, 0x5cf2c2, 6);
                  if (mode === 'solo' && s.grade === playerGrade) sfx.boost();
                }
              }
            }

            var behind = Math.max(0, leadZ - s.z);
            var rubberBand = Math.min(3.8, behind * 0.12);
            var targetSpeed = 24 + rubberBand;
            if (s.boostTimer > 0) targetSpeed += 11.5;
            if (s.slowTimer > 0) targetSpeed -= 8.5;

            s.speed = lerp(s.speed, targetSpeed, step * 3.8);
            s.z += s.speed * step;

            /* Jump ramp air-time + snow spray */
            if (isOnRamp(s.z) && s.yOffset === 0) s.vy = 6.5;
            if (s.yOffset > 0 || s.vy > 0) {
              s.yOffset += s.vy * step;
              s.vy -= 16 * step;
              if (s.yOffset <= 0) {
                s.yOffset = 0;
                s.vy = 0;
                spawnSparkBurst(s, 0xeaf4ff, 6);
              }
            } else if (sprayTick > 0.09) {
              spawnSparkBurst(s, s.boostTimer > 0 ? 0xffd166 : 0xeaf4ff, 1);
            }

            if (s.z >= TRACK_LEN) {
              s.finished = true;
              s.finishTime = RACE_DURATION - timeLeft;
              finishOrder.push(s);
            }
          }
          if (sprayTick > 0.09) sprayTick = 0;

          if (finishOrder.length === 4 || timeLeft <= 0) {
            var finalRanks = getStandings();
            mode = 'finished';
            controlsEl.hidden = true;
            podiumOverlay.hidden = false;
            var champ = finalRanks[0];
            winnerTitleEl.textContent = GRADE_META[champ.grade].label + ' Wins!';
            winnerSubEl.textContent = champ.finished
              ? 'Finished in ' + champ.finishTime.toFixed(1) + 's!'
              : 'Leading when time expired!';
            podiumListEl.innerHTML = finalRanks.map(function (r, idx) {
              return '<li class="sgp-podium-row"><span>#' + (idx + 1) + ' ' + GRADE_META[r.grade].label + '</span><span>' +
                (r.finished ? r.finishTime.toFixed(1) + 's' : Math.round((r.z / TRACK_LEN) * 100) + '%') + '</span></li>';
            }).join('');
            sfx.finish();
          }
        }

        /* Update HUD */
        var secs = Math.ceil(timeLeft);
        timerEl.textContent = '0:' + (secs < 10 ? '0' : '') + secs;
        var currentRanks = getStandings();
        ranksEl.innerHTML = currentRanks.map(function (r, idx) {
          return '<span class="sgp-rank-pill" data-grade="' + r.grade + '">' +
            '<span class="sgp-dot" data-grade="' + r.grade + '"></span>' +
            (idx + 1) + '. ' + GRADE_META[r.grade].short + '</span>';
        }).join('');

        /* Update 3D Scene */
        if (has3D && renderer) {
          for (var pIdx = 0; pIdx < padMeshes.length; pIdx++) {
            padMeshes[pIdx].material.opacity = 0.5 + Math.sin(t * 5 + pIdx) * 0.25;
          }

          for (var mIdx = 0; mIdx < GRADES.length; mIdx++) {
            var mg = GRADES[mIdx];
            var ms = sleds[mg];
            var meshObj = sledMeshes[mg];
            var wx = trackCenterX(ms.z) + ms.xOffset;
            var wy = trackSlopeY(ms.z) + ms.yOffset;
            var wobbleAngle = ms.wobbleTimer > 0 ? Math.sin(t * 28) * 0.35 : 0;

            meshObj.group.position.set(wx, wy, ms.z);
            meshObj.group.rotation.y = Math.atan2(trackTangentX(ms.z), 1) + wobbleAngle;
            meshObj.group.rotation.z = ms.tilt;
            meshObj.group.rotation.x = 0.22 - (ms.boostTimer > 0 ? 0.07 : 0);

            /* Santa leans into turns & hat bobs */
            meshObj.santa.rotation.z = ms.tilt * 0.7;
            meshObj.hat.rotation.x = -0.1 - Math.sin(t * 8 + mIdx) * 0.08;

            meshObj.flame.visible = ms.boostTimer > 0;
            if (ms.boostTimer > 0) {
              meshObj.flame.scale.setScalar(0.85 + Math.sin(t * 32) * 0.2);
            }
            meshObj.shield.visible = ms.shieldTimer > 0;
            if (ms.shieldTimer > 0) {
              meshObj.shield.rotation.y += step * 2.5;
              meshObj.shield.scale.setScalar(0.96 + Math.sin(t * 6) * 0.05);
            }
          }

          /* Snowball Arcs */
          for (var sbI = 0; sbI < snowballPool.length; sbI++) {
            var sbItem = snowballPool[sbI];
            if (!sbItem.active) continue;
            sbItem.t += step * 2.5;
            var tgt = sleds[sbItem.targetGrade];
            var tx = trackCenterX(tgt.z) + tgt.xOffset;
            var ty = trackSlopeY(tgt.z) + 1.2;
            var arc = Math.sin(clamp(sbItem.t, 0, 1) * Math.PI) * 5.8;
            sbItem.mesh.position.set(
              lerp(sbItem.fromX, tx, sbItem.t),
              lerp(sbItem.fromY, ty, sbItem.t) + arc,
              lerp(sbItem.fromZ, tgt.z, sbItem.t)
            );
            if (sbItem.t >= 1) {
              sbItem.active = false;
              sbItem.mesh.visible = false;
            }
          }

          /* Snow Spray & Sparks */
          for (var spI = 0; spI < sparkPool.length; spI++) {
            var spItem = sparkPool[spI];
            if (!spItem.active) continue;
            spItem.life -= step;
            spItem.mesh.position.x += spItem.vx * step;
            spItem.mesh.position.y += spItem.vy * step;
            spItem.mesh.position.z += spItem.vz * step;
            spItem.vy -= 9 * step;
            if (spItem.life <= 0) {
              spItem.active = false;
              spItem.mesh.visible = false;
            }
          }

          /* Mario Kart Behind-the-Sled Chase Camera */
          var focusSled = (cameraStyle === 'follow') ? sleds[playerGrade] : getStandings()[0];
          var fz = focusSled.z;
          var camDist = cameraStyle === 'follow' ? 8.0 : 13.5;
          var camHeight = cameraStyle === 'follow' ? 4.3 : 6.6;
          var targetCamX = trackCenterX(fz - camDist) + (cameraStyle === 'follow' ? focusSled.xOffset * 0.85 : 0);
          var targetCamY = trackSlopeY(fz - camDist) + camHeight;
          var targetCamZ = fz - camDist;

          if (mode === 'idle') {
            targetCamX = trackCenterX(10) + Math.sin(t * 0.4) * 3.5;
            targetCamY = trackSlopeY(10) + 4.8;
            targetCamZ = -1.5;
          }

          if (shakeIntensity > 0) {
            targetCamX += (Math.random() - 0.5) * shakeIntensity;
            targetCamY += (Math.random() - 0.5) * shakeIntensity;
            shakeIntensity = Math.max(0, shakeIntensity - step * 1.8);
          }

          camera.position.x = lerp(camera.position.x, targetCamX, step * 7);
          camera.position.y = lerp(camera.position.y, targetCamY, step * 7);
          camera.position.z = lerp(camera.position.z, targetCamZ, step * 9);

          var lookZ = fz + 18;
          camera.lookAt(
            trackCenterX(lookZ) + (cameraStyle === 'follow' ? focusSled.xOffset * 0.45 : 0),
            trackSlopeY(lookZ) + 0.9,
            lookZ
          );

          /* Keep falling snow centered around the camera */
          if (snowFlakes) {
            snowFlakes.position.set(camera.position.x, camera.position.y - 10, camera.position.z + 25);
            snowFlakes.rotation.y += step * 0.08;
          }

          var targetFov = focusSled.boostTimer > 0 ? 72 : 62;
          if (Math.abs(camera.fov - targetFov) > 0.1) {
            camera.fov = lerp(camera.fov, targetFov, step * 6);
            camera.updateProjectionMatrix();
          }

          renderer.render(scene, camera);
        } else if (fallbackCtx) {
          fallbackCtx.fillStyle = ctx.token('--sgp-bg');
          fallbackCtx.fillRect(0, 0, viewW, viewH);
          for (var fi = 0; fi < GRADES.length; fi++) {
            var fs = sleds[GRADES[fi]];
            var fy = 120 + fi * 95;
            var fx = 60 + (fs.z / TRACK_LEN) * (viewW - 140);
            fallbackCtx.fillStyle = ctx.token(GRADE_META[fs.grade].token);
            fallbackCtx.fillRect(fx, fy, 42, 22);
          }
        }
      });

      ctx.cleanup(function () {
        sfx.stopAll();
        if (renderer) {
          renderer.dispose();
          if (renderer.domElement && renderer.domElement.parentNode) {
            renderer.domElement.parentNode.removeChild(renderer.domElement);
          }
        }
      });
    }
  });
})();
