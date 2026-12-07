"""
tools/models/arm.py: Santa's right arm (phase 7). A red velvet winter-coat sleeve, a thick, long white fur cuff and a big
white cloth mitten (stitched) with a
thumb and no fingers, ever. Built and animated here in Blender; the desk only plays the clips.

The arm is a small rig of rigid pieces (no skinning), so the clips are plain node animation:

    Arm    the whole arm. Its origin is the grip point: the middle of the mitten's palm, where an Object touches it.
           Local frame: the mitten points +Y, its palm faces -X (the Object's side), its thumb is on top (+Z).
      Sleeve, Cuff
      Hand  the wrist (bends a little as it reaches)
        Mitt
        ThumbRoot -> Thumb   (the thumb opens to reach and closes over the Object to grip)

The scene timeline holds every clip, one after another, at 60 fps (core/desk3d/arm.js cuts it by these frames):

    reach     0-30   in from the lower right, toward the Seat, to the grip point (0.5 s)
    grip     30-40   the thumb closes, the mitten squeezes (0.17 s)
    withdraw 40-64   back out the way it came (0.4 s)

Exported with its animation (common.export_glb leaves animation out, so this script exports itself).
Run in a live Blender (no "--" in argv) it builds the rig and stops, for a look.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

import bpy  # noqa: E402
from mathutils import Euler, Vector  # noqa: E402

FPS = 60
CLIPS = {'reach': (0, 30), 'grip': (30, 40), 'withdraw': (40, 64)}

HAND = 1.3               # the mitten's size: Santa's hands are big
PALM_X = 0.036 * HAND     # the mitten's middle sits this far behind the palm (+X): about half its puffy thickness
WRIST_Y = -0.062 * HAND   # the wrist pivot, along the arm
CUFF = {'ring': 0.057, 'tube': 0.028, 'long': 1.7}  # the fur cuff round the wrist (m)
SLEEVE = (0.062, 0.096)   # the coat sleeve's radius at the wrist and toward the shoulder (m): baggy
AIM = (-20, -15, 18)      # the arm's turn at the grip point (degrees, XYZ): reaching away, a little left and down to
                          # the desk from shoulder height, the palm turned slightly down
START = Vector((0.32, -0.60, 0.12))   # where the reach starts, from the grip point: right, toward the Seat, above the
                                     # desk (so low on the screen, never through the desk top)
START_TURN = (8, 0, -14)             # and its extra turn there (degrees)
THUMB_OPEN = (48, 0, -22)            # the thumb up and away
THUMB_GRIP = (22, 0, 34)             # the thumb over the Object, pressing


def turn(v):
    """Lathe space (round Z) to arm space: the lathe's +Z runs along the arm (+Y). A proper rotation, so faces keep."""
    return Vector((v[0], v[2], -v[1]))


def mesh_object(name, verts, faces, material, parent=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.update()
    mesh.shade_smooth()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def empty(name, location, parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = 'PLAIN_AXES'
    obj.empty_display_size = 0.03
    obj.location = location
    obj.parent = parent
    bpy.context.scene.collection.objects.link(obj)
    return obj


def lathe_geometry(profile, segments):
    """lathe()'s rings and faces, as raw data (so they can be shaped before becoming a mesh)."""
    verts, rings = [], []
    for r, z in profile:
        if r <= 1e-9:
            rings.append([len(verts)])
            verts.append(Vector((0, 0, z)))
            continue
        rings.append(list(range(len(verts), len(verts) + segments)))
        for j in range(segments):
            a = 2 * math.pi * j / segments
            verts.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    faces = []
    for low, high in zip(rings, rings[1:]):
        for j in range(segments):
            k = (j + 1) % segments
            quad = (low[j % len(low)], low[k % len(low)], high[k % len(high)], high[j % len(high)])
            faces.append(tuple(dict.fromkeys(quad)))
    return verts, faces


def tube_geometry(path, radius, sides, bumps=0.0):
    """A round tube along `path` (open ends), lying across the X axis: for a welt drawn in a plane facing X."""
    verts, faces = [], []
    across = Vector((1, 0, 0))
    for i, p in enumerate(path):
        a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
        t = (b - a).normalized()
        n = t.cross(across).normalized()
        x = n.cross(t).normalized()
        rr = radius * (1 + bumps * math.cos(i * math.pi))  # alternate fat and thin: stitches
        for j in range(sides):
            c = 2 * math.pi * j / sides
            verts.append(p + (x * math.cos(c) + n * math.sin(c)) * rr)
    for i in range(len(path) - 1):
        for j in range(sides):
            j2 = (j + 1) % sides
            faces.append((i * sides + j, i * sides + j2, (i + 1) * sides + j2, (i + 1) * sides + j))
    return verts, faces


def wave(x, y, seed, octaves=((1.0, 1.0), (2.3, 0.5), (4.7, 0.25))):
    """Smooth, seeded noise in about -1..1 from two coordinates (sums of turned sines): folds, creases, grain."""
    rnd = random.Random(seed)
    total = norm = 0.0
    for freq, amp in octaves:
        ang = rnd.uniform(0, math.pi)
        ph = rnd.uniform(0, 2 * math.pi)
        u = x * math.cos(ang) + y * math.sin(ang)
        total += amp * math.sin(freq * u + ph)
        norm += amp
    return total / norm


def tufts(name, spots, material, parent, seed, length=(0.003, 0.006), width=0.0042, comb=None):
    """
    Fur: a little three-sided spike for each (point, normal) in `spots`, its base sunk just under the surface, leaning
    a lot: short, fat and combed one way (`comb`, else at random), so they read as soft clumps of fur, not spikes.
    """
    rnd = random.Random(seed)
    verts, faces = [], []
    for p, n in spots:
        n = n.normalized()
        t1 = n.cross(Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((1, 0, 0))).normalized()
        t2 = n.cross(t1)
        spin = rnd.uniform(0, 2 * math.pi)
        lean = t1 * rnd.uniform(-0.4, 0.4) + t2 * rnd.uniform(-0.4, 0.4)
        if comb is not None:
            lean += (comb - n * comb.dot(n)) * 1.4
        w = width * rnd.uniform(0.75, 1.25)
        base = p - n * 0.0015
        k = len(verts)
        for j in range(3):
            c = spin + 2 * math.pi * j / 3
            verts.append(base + (t1 * math.cos(c) + t2 * math.sin(c)) * w)
        verts.append(base + (n + lean).normalized() * rnd.uniform(*length))
        faces += [(k, k + 1, k + 3), (k + 1, k + 2, k + 3), (k + 2, k, k + 3)]
    return mesh_object(name, verts, faces, material, parent)


def build():
    reset()
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    coat, fur, glove = mat('coat'), mat('fur'), mat('glove')

    arm = empty('Arm', (0, 0, 0))
    hand = empty('Hand', (PALM_X, WRIST_Y, 0), arm)
    H = HAND

    # The mitten: a big, flattened capsule, wider at the fingers than the wrist, its tip curled toward the palm. The
    # cloth is creased across the back (where the knuckles bend) and has a soft, uneven grain all over.
    # Its outline is one smooth egg (no corners to read as a box): fuller toward the fingers, round at both ends (the
    # wrist end is inside the cuff).
    outline = []
    for k in range(27):
        t = math.pi * k / 26
        z = 0.015 * H - 0.079 * H * math.cos(t)
        r = 0.050 * H * math.sin(t) ** 0.7 * (1 + 0.12 * (z - 0.015 * H) / (0.079 * H))
        outline.append((r if 0 < k < 26 else 0.0, z))
    verts, faces = lathe_geometry(outline, 30)
    shaped = []
    for v in verts:
        r = math.hypot(v.x, v.y)
        if r > 1e-6:
            a = math.atan2(v.y, v.x)
            back = max(0.0, math.cos(a))  # the back of the hand (away from the palm)
            crease = math.sin(v.z * 230) * max(0.0, 1 - abs(v.z - 0.012 * H) / (0.03 * H)) * back
            palm = max(0.0, -math.cos(a))  # the palm side: one soft crease across it
            crease -= 1.3 * palm * math.exp(-((v.z + 0.004 * H) / (0.006 * H)) ** 2)
            wrist = max(0.0, 1 - (v.z + 0.058 * H) / (0.022 * H))  # a few loose wrinkles where it goes into the cuff
            crease += 0.8 * wrist * math.sin(a * 7 + v.z * 300)
            grain = wave(a * 3.0, v.z * 120, 5)
            r2 = r + 0.0022 * crease + 0.0009 * grain
            v = Vector((v.x * r2 / r, v.y * r2 / r, v.z))
        p = turn(v)
        p.x *= 0.74  # puffy, like a padded winter mitten
        p.x -= 7.0 / H * max(0.0, p.y - 0.005) ** 2  # the curl
        p.y += 0.008 * H
        shaped.append(p + Vector((0, -WRIST_Y, 0)))  # relative to the wrist
    mesh_object('Mitt', shaped, faces, glove, hand)

    # Its seam: a raised, stitched welt round its outline, from the cuff on one side, over the tip, back to the cuff.
    def mitt_point(r, z, side):
        p = Vector((0.0, z, side * (r - 0.0016)))
        p.x -= 7.0 / H * max(0.0, p.y - 0.005) ** 2
        p.y += 0.008 * H
        return p + Vector((0, -WRIST_Y, 0))
    rim = [(r, z) for r, z in outline if r > 1e-6]
    path = [mitt_point(r, z, 1) for r, z in rim]
    path.append(mitt_point(0.0, outline[-1][1] - 0.0016, 1))
    path += [mitt_point(r, z, -1) for r, z in reversed(rim)]
    mesh_object('Seam', *tube_geometry(path, 0.0026, 5, bumps=0.3), material=glove, parent=hand)

    # The thumb: a short fat capsule on its own pivot at the top front of the mitten, the same creased cloth.
    thumb_root = empty('ThumbRoot', (-0.004 * H, -WRIST_Y - 0.030 * H, 0.034 * H), hand)
    outline_t = fillet([(0, 0.0), (0.017 * H, 0.0), (0.017 * H, 0.064 * H), (0, 0.064 * H)],
                       [0, 0.012 * H, 0.016 * H, 0], steps=6)
    verts, faces = lathe_geometry(outline_t, 16)
    tv = []
    for v in verts:
        r = math.hypot(v.x, v.y)
        if r > 1e-6:
            a = math.atan2(v.y, v.x)
            r2 = r + 0.0012 * math.sin(v.z * 260) * max(0.0, math.cos(a)) + 0.0006 * wave(a * 3, v.z * 120, 9)
            v = Vector((v.x * r2 / r, v.y * r2 / r, v.z))
        p = turn(v)
        p.x *= 0.85
        tv.append(p)
    mesh_object('Thumb', tv, faces, glove, thumb_root)
    thumb_root.rotation_euler = Euler([math.radians(a) for a in THUMB_OPEN])

    # The fur cuff: a fat, lumpy roll round the wrist, matted into clumps, then shaggy with tufts all over.
    ring, tube, seg, sides = CUFF['ring'], CUFF['tube'], 60, 22
    centre = Vector((PALM_X, WRIST_Y - 0.010, 0))  # it swallows the mitten's opening
    verts, faces, spots = [], [], []
    rnd = random.Random(11)

    def cuff_point(a, b, out=0.0):
        # Long fur combed from the sleeve over the roll toward the hand: streaks that wave as they go, in thick locks.
        streak = abs(math.sin(a * 21 + 1.6 * math.sin(b * 1.5 + a * 3) + 0.9 * wave(a * 5, b, 15)))
        lock = 0.10 * wave(a * 6, b * 1.2, 11) + 0.05 * wave(a * 13, b * 3, 12)
        lump = 1 + lock + 0.09 * (streak * 2 - 1)
        tb = tube * lump + out
        r = ring + tb * math.cos(b)
        p = turn((r * math.cos(a), r * math.sin(a), tb * math.sin(b) * CUFF['long']))
        p.x *= 0.92
        q = turn((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b) / CUFF['long']))
        q.x /= 0.92
        return p + centre, q
    for i in range(seg):
        for j in range(sides):
            verts.append(cuff_point(2 * math.pi * i / seg, 2 * math.pi * j / sides)[0])
    for i in range(seg):
        i2 = (i + 1) % seg
        for j in range(sides):
            j2 = (j + 1) % sides
            faces.append((i * sides + j, i2 * sides + j, i2 * sides + j2, i * sides + j2))
    mesh_object('Cuff', verts, faces, fur, arm)
    for k in range(240):
        spots.append(cuff_point(rnd.uniform(0, 2 * math.pi), rnd.uniform(0, 2 * math.pi), -0.001))
    tufts('CuffFur', spots[:120], fur, arm, 13, length=(0.005, 0.010), width=0.005, comb=Vector((0, 1, 0)))  # combed toward the hand
    # Wispy hairs straying off both edges of the cuff, over the sleeve on one side and the mitten on the other.
    # They lie down along the arm (combed hard toward their side), so they drape rather than bristle.
    for edge, name in ((1, 'CuffWisps'), (-1, 'CuffWispsBack')):
        wisps = [cuff_point(rnd.uniform(0, 2 * math.pi), edge * (math.pi / 2 + rnd.uniform(-0.5, 0.7)), -0.001)
                 for k in range(60)]
        tufts(name, wisps, fur, arm, 17 + edge, length=(0.008, 0.015), width=0.0028, comb=Vector((0, 2.2 * edge, 0)))

    # The sleeve: a big, baggy winter-coat sleeve. It hangs loose round the arm: sagging, its belly fuller underneath,
    # gathered into deep folds where it meets the cuff, with long drapes twisting round it and creases where it hangs.
    # Its near end hides in the cuff; its far end is always off screen. Two shapes let it move like cloth (animate):
    # Swing (it trails back and down, as when the arm moves forward) and Billow (it puffs out).
    rings, segs = 30, 32
    base, swing, billow, rows = [], [], [], []
    for k in range(rings):
        t = k / (rings - 1)
        z = -0.02 - 0.52 * t
        belly = math.sin(math.pi * min(1.0, t * 1.4))  # 0 at the cuff, full along the forearm
        row = []
        for j in range(segs):
            a = 2 * math.pi * j / segs
            under = max(0.0, math.sin(a))  # the hanging side (turn() sends +y to arm-down)
            r = SLEEVE[0] + (SLEEVE[1] - SLEEVE[0]) * t
            r *= 1 - 0.25 * math.exp(-t / 0.05)  # gathered in where it meets the cuff
            r *= 1 + 0.22 * under * belly        # a fuller belly underneath
            r += 0.012 * math.sin(t * 24 + 2.2 * math.sin(a * 2 + 0.7) + 1.2 * wave(a, t * 4, 33)) * (1 - t) ** 1.2
            r += 0.006 * math.sin(a * 3 + t * 9)             # long drapes twisting round it
            r += 0.007 * under * math.sin(a * 7 + t * 5)     # creases where it hangs
            r += 0.0025 * wave(a * 5, t * 3, 31) + 0.0009 * wave(a * 9, t * 40, 37)  # and woollen lumps
            p = turn((r * math.cos(a), r * math.sin(a), z)) + Vector((PALM_X, WRIST_Y, 0))
            p.z -= 0.024 * belly                             # the whole sleeve sags
            out = (p - Vector((PALM_X, p.y, -0.024 * belly))).normalized()
            row.append(len(base))
            base.append(p)
            trail = math.sin(math.pi * t) * (0.7 + 0.6 * under)
            swing.append(p + Vector((0.004, -0.012, -0.022)) * trail)
            billow.append(p + out * 0.011 * math.sin(math.pi * t) * (1 + under))
        rows.append(row)
    faces = []
    for low, high in zip(rows, rows[1:]):  # outward faces: the rings go from the wrist toward the shoulder
        for j in range(segs):
            j2 = (j + 1) % segs
            faces.append((low[j], high[j], high[j2], low[j2]))
    sleeve = mesh_object('Sleeve', base, faces, coat, arm)
    sleeve.shape_key_add(name='Basis', from_mix=False)
    for name, shape in (('Swing', swing), ('Billow', billow)):
        block = sleeve.shape_key_add(name=name, from_mix=False)
        block.slider_min = -1.0
        for i, v in enumerate(shape):
            block.data[i].co = v

    return arm, hand, thumb_root


def grain(objects):
    """
    Texture in the baked shading: each vertex's grey is multiplied by a little noise of its material's kind, so the
    coat looks woollen, the fur speckled and the mitten's cloth brushed (the desk multiplies these greys into the palette colour).
    """
    rnd = random.Random(41)
    for obj in objects:
        kind = obj.data.materials[0].name
        colour = obj.data.color_attributes.get('Color')
        values = [0.0] * (len(obj.data.vertices) * 4)
        colour.data.foreach_get('color', values)
        for i, v in enumerate(obj.data.vertices):
            p = v.co
            if obj.name in ('CuffFur', 'CuffWisps', 'CuffWispsBack'):  # the tufts: light, a little lighter toward their tips (every fourth vertex)
                values[i * 4:i * 4 + 3] = [max(0.86, values[i * 4])] * 3
                f = (1.0 if i % 4 == 3 else 0.94) - 0.06 * rnd.random()
            elif kind == 'fur':
                f = 0.84 + 0.16 * rnd.random()
            elif kind == 'coat':
                f = 0.88 + 0.06 * wave(p.x * 400 + p.y * 300, p.z * 400, 51) + 0.04 * rnd.random()
            else:
                f = 0.84 + 0.08 * wave(p.x * 300, p.y * 300 + p.z * 200, 53) + 0.06 * rnd.random()
            for c in range(3):
                values[i * 4 + c] *= f
        colour.data.foreach_set('color', values)


def key(obj, frame, location=None, rotation=None):
    if location is not None:
        obj.location = location
        obj.keyframe_insert('location', frame=frame)
    if rotation is not None:
        obj.rotation_euler = Euler([math.radians(a) for a in rotation])
        obj.keyframe_insert('rotation_euler', frame=frame)


def animate(arm, hand, thumb_root):
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 0, CLIPS['withdraw'][1]
    aim_start = tuple(a + b for a, b in zip(AIM, START_TURN))
    wrist = hand.location.copy()

    # reach: in from the lower right, slowing into the grip point with the faintest overshoot; the wrist leads.
    key(arm, 0, START, aim_start)
    key(arm, 22, START * -0.025, tuple(a + 0.6 * b for a, b in zip(AIM, (1, 0, 1))))
    key(arm, 30, (0, 0, 0), AIM)
    key(hand, 0, wrist, (0, 0, -16))
    key(hand, 18, wrist, (0, 0, 4))
    key(hand, 30, wrist, (0, 0, 0))
    key(thumb_root, 0, None, THUMB_OPEN)
    key(thumb_root, 30, None, THUMB_OPEN)

    # grip: the thumb closes over, the wrist gives a little squeeze.
    key(arm, 40, (0, 0, 0), AIM)
    key(thumb_root, 37, None, THUMB_GRIP)
    key(thumb_root, 40, None, THUMB_GRIP)
    key(hand, 32, wrist, (2, 0, -4))   # follow-through: the wrist carries on a little past the stop
    key(hand, 36, wrist, (-3, 0, 2))   # and squeezes back
    key(hand, 40, wrist, (0, 0, 0))

    # withdraw: let go, then pull back out the way it came, speeding up.
    key(arm, 40, (0, 0, 0), AIM)
    key(thumb_root, 46, None, THUMB_OPEN)
    key(hand, 52, wrist, (0, 0, -16))
    key(arm, 64, START, aim_start)
    key(thumb_root, 64, None, THUMB_OPEN)
    key(hand, 64, wrist, (0, 0, -16))

    # The sleeve moves like cloth: it trails behind as the arm reaches, swings on past when the hand stops, wobbles and
    # settles by the time the grip is done (the held pose is still); pulling back, it trails the other way.
    sleeve = bpy.data.objects['Sleeve']
    blocks = sleeve.data.shape_keys.key_blocks
    for name, keys in (
            ('Swing', [(0, 0), (10, 0.9), (24, 0.7), (30, -0.5), (34, 0.32), (37, -0.12), (40, 0),
                       (46, -0.35), (56, -0.9), (64, -0.7)]),
            ('Billow', [(0, 0), (12, 0.7), (28, 0.3), (32, 0.6), (36, 0.15), (40, 0), (54, 0.8), (64, 0.5)])):
        for frame, value in keys:
            blocks[name].value = value
            blocks[name].keyframe_insert('value', frame=frame)

    # Ease into the grip point (out of reach) and out of it (into withdraw): Blender's auto-clamped beziers do that;
    # the clip edges are held flat so each clip starts and ends at rest.
    for obj in (arm, hand, thumb_root):
        for curve in obj.animation_data.action.fcurves if hasattr(obj.animation_data.action, 'fcurves') else []:
            for point in curve.keyframe_points:
                point.interpolation = 'BEZIER'
                point.handle_left_type = point.handle_right_type = 'AUTO_CLAMPED'
    for name, (a, b) in CLIPS.items():
        scene.timeline_markers.new(name, frame=a)
    scene.frame_set(CLIPS['grip'][1])


def export(path):
    for obj in bpy.context.scene.objects:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, check_existing=False, use_selection=True, export_format='GLB', export_yup=True,
        export_apply=False, export_normals=True, export_materials='EXPORT', export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_texcoords=False, export_cameras=False, export_lights=False,
        export_animations=True, export_animation_mode='SCENE', export_frame_range=True, export_force_sampling=True,
        export_optimize_animation_size=True, export_anim_single_armature=False, export_skins=False,
        export_morph=True, export_morph_normal=True, export_morph_animation=True)


arm, hand, thumb_root = build()
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bake_ao(meshes, floor=0.82)  # light, soft shading: no heavy dark patches
grain(meshes)
animate(arm, hand, thumb_root)
if '--' in sys.argv[:-1]:
    export(output_path())
