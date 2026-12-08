/*
 * core/desk3d/style.js: the desk's colours, and one shared material per colour name. Daniel-owned.
 * Loads right after desk3d.js and attaches to NOEL.desk3d. Every 3D material and light colour on the desk comes from
 * `palette`; `material(name)` hands out the one MeshStandardMaterial for that name, which the room, the Objects, the
 * clock and the Toys all share. A material made elsewhere (such as a points material) joins them with register().
 * NOEL.desk3d.PLACEHOLDER and NOEL.desk3d.material are phase 2's names for `palette` and `material`; they stay.
 * Shared materials are never disposed: they live as long as the page.
 */
(function () {
  'use strict';

  /* Phase 2's flat placeholder look, until the real look arrives. Matte (Three's default), so the desk looks as it did. */
  var PLACEHOLDER = {
    desk: '#c8743a',
    wall: '#3a3f4a',
    sill: '#8a6a4a',
    frame: '#a88a68',
    floor: '#4a4d56',
    app: '#f08a3c',
    toy: '#3cb4a8',
    gadget: '#e8c547',
    label: '#2a2a33',       // also a label's ink (feel.js)
    chalk: '#ffffff',       // the label text's own colour: white, tinted pencil or ink by its material (labels.js)
    paper: '#e8dfcb',       // the Blotter's sheet
    rule: '#8fa3b8',        // its ruled margin
    pencil: '#5c5a60',      // the corner sketched on it
    skyLight: '#9fb4d0',    // hemisphere: cool light from above
    groundLight: '#14161b', // hemisphere: dark bounce from below
    lamp: '#ffe0bd',        // the warm (not hot) point light at the future lamp
    fillLight: '#b4c4e0',   // the soft cool fill on the right, like moonlight from the window
    tree: '#5f7d70',        // the placeholder Decorations (objects.js): muted on purpose, so they read as scenery
    trunk: '#6b4f3a',
    present1: '#b58a8f',
    present2: '#7f97a8',
    ribbon: '#e6d8bb',
    focus: '#f5c76b',        // the keyboard-focus outline on a Spot (keyboard.js)
    glow: '#ffd23f',         // the soft yellow glow round everything you can pick up (glow.js)
    speaker: '#4a4d57',      // the boombox's speaker cones and cassette window (boombox.js)
    chrome: '#c9ced6'        // its speaker rings, handle, knob and key marks
  };

  /* The Decorations' colours (a Blender model names its materials after these). A little glossier than the placeholders. */
  var DECORATION = {
    bulbRed: '#c8323a',
    bulbGold: '#e8b84a',
    bulbGreen: '#3f8f4e',
    bulbBlue: '#3a6fc4',
    wire: '#2b2b2b',
    snow: '#f7f9fc',
    brass: '#d9b25a',
    cream: '#f6ecda',
    red: '#b3262e',
    timber: '#6e4529',
    pine: '#2f6b3f',
    gold: '#e8b84a',
    coffee: '#4a2a1a',
    steam: '#f4efe6',
    glass: '#dfeef5',
    giftRed: '#b8323a',
    giftCream: '#efe4cc',
    giftGreen: '#3e6e4a',
    letter: '#f1e6cc',
    ink: '#232a3a',
    quill: '#f4f1ea',
    crumb: '#b07a45', // cookie crumbs (treats.js): each one shaded, some dark as chocolate
    coat: '#b4000f',  // Santa's sleeve (arm.js): crimson velvet, its folds baked deeper; a soft sheen (PRESET) lights them
    fur: '#f2f3f5',   // his shaggy fur cuff: a clean, cool white (grey between the tufts comes from the baked shading)
    glove: '#e9eaec', // his mittens: matte white knit (mittens always: never fingers)
    leather: '#7a3d24',  // the Apps' Objects (objects.js): the atlas's boards
    land: '#9cb48a',     // the atlas's soft green land
    screen: '#173a33',   // the laptop's and the stock monitor's screens: they glow a little (PRESET)
    phosphor: '#8ff0a8', // the stock monitor's price line: glows
    bondi: '#2a9ca6',    // ClausBook's bubbly computer: its teal shell, speakers, keyboard rim and mouse
    frost: '#dde7ea',    // its frosted-white belly and keyboard
    fog: '#e6edf3',      // the mist on the window (fog.js)
    towel: '#f4eee2',    // the tea towel that wipes it
    desktop: '#3f9a6c'   // its screen: a bright green desktop that glows a little
  };

  var ROUGHNESS = { placeholder: 1, decoration: 0.6 };

  /* Per-name extras over the defaults. Brass and gold are only a little metallic: with nothing to reflect, more reads as bronze. */
  var PRESET = {
    glass: { transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false },
    coffee: { roughness: 0.25 },
    coat: { roughness: 0.85, sheen: 1, sheenColor: '#ff3a46', sheenRoughness: 0.45 },  // velvet
    fur: { roughness: 1, sheen: 0.9, sheenColor: '#ffffff', sheenRoughness: 0.75 },     // fluff catches the light at its edges
    glove: { roughness: 1, sheen: 0.25, sheenColor: '#ffffff', sheenRoughness: 0.8 },  // matte knit
    screen: { roughness: 0.25, emissive: '#0f3a30', emissiveIntensity: 0.7 },
    bondi: { roughness: 0.3, sheen: 0.6, sheenColor: '#9ff3ff', sheenRoughness: 0.4 }, // glossy see-through-looking plastic
    frost: { roughness: 0.35 },
    desktop: { roughness: 0.25, emissive: '#2f8a5c', emissiveIntensity: 0.55 },
    phosphor: { roughness: 0.5, emissive: '#5fd982', emissiveIntensity: 0.9 },
    brass: { roughness: 0.45, metalness: 0.12 },
    gold: { roughness: 0.45, metalness: 0.12 }
  };

  var palette = Object.assign({}, PLACEHOLDER, DECORATION);
  var cache = Object.create(null);  // name (plus '|vertexColors') -> its shared material
  var warned = Object.create(null); // unknown names already warned about
  var shared = new Set();           // every material handed out or registered here

  /* Whether `table` itself has `name` (not something inherited, like "constructor"). */
  function own(table, name) {
    return Object.prototype.hasOwnProperty.call(table, name);
  }

  /*
   * The one material for `name` (with `opts.vertexColors`, a second one that multiplies in the mesh's vertex colours).
   * An unknown name warns once and gets the `app` colour.
   */
  function material(name, opts) {
    var vertexColors = !!(opts && opts.vertexColors);
    var key = vertexColors ? name + '|vertexColors' : name;
    if (cache[key]) return cache[key];
    var colour = palette.app;
    if (own(palette, name)) colour = palette[name];
    else if (!warned[name]) {
      warned[name] = true;
      console.warn('[NOEL] style: no colour "' + name + '"');
    }
    var extra = own(PRESET, name) ? PRESET[name] : null;
    var Kind = extra && extra.sheen !== undefined ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial; // sheen: cloth and fur
    var made = new Kind(Object.assign({
      color: colour,
      roughness: own(DECORATION, name) ? ROUGHNESS.decoration : ROUGHNESS.placeholder,
      metalness: 0
    }, extra, { vertexColors: vertexColors }));
    made.name = name;
    return register(key, made);
  }

  /* Shares a material made elsewhere under `name` (material(name) returns it from now on), and returns it. */
  function register(name, made) {
    cache[name] = made;
    shared.add(made);
    return made;
  }

  function isShared(m) {
    return shared.has(m);
  }

  NOEL.desk3d.style = { palette: palette, material: material, register: register, isShared: isShared };
  NOEL.desk3d.PLACEHOLDER = palette;
  NOEL.desk3d.material = material;
})();
