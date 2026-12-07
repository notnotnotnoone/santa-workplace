"""
tools/models/arm.py: Santa's right arm (phase 7). A red sleeve, a white fur cuff and a brown leather mitten with a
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

PALM_X = 0.028            # the mitten's middle sits this far behind the palm (+X)
WRIST_Y = -0.062          # the wrist pivot, along the arm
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


def build():
    reset()
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    red, fur, leather = mat('red'), mat('fur'), mat('leather')

    arm = empty('Arm', (0, 0, 0))
    hand = empty('Hand', (PALM_X, WRIST_Y, 0), arm)

    # The mitten: a flattened capsule, wider at the fingers than the wrist, its tip curled toward the palm (cupping).
    outline = fillet([(0, -0.058), (0.040, -0.058), (0.051, 0.022), (0.043, 0.080), (0, 0.090)],
                     [0, 0.03, 0.045, 0.04, 0], steps=7)
    verts, faces = lathe_geometry(outline, 28)
    shaped = []
    for v in verts:
        p = turn(v)
        p.x *= 0.56                       # 56 mm thick, 100 mm tall
        p.z *= 1.0
        p.x -= 7.0 * max(0.0, p.y - 0.005) ** 2  # the curl
        p.y += 0.008
        shaped.append(p + Vector((0, -WRIST_Y, 0)))  # relative to the wrist
    mesh_object('Mitt', shaped, faces, leather, hand)

    # Its seam: a raised, stitched welt round its outline (where the leather's two halves are sewn), from the cuff on one
    # side, over the tip, back to the cuff on the other. Its ends hide in the cuff.
    def mitt_point(r, z, side):
        p = Vector((0.0, z, side * (r + 0.0012)))
        p.x -= 7.0 * max(0.0, p.y - 0.005) ** 2
        p.y += 0.008
        return p + Vector((0, -WRIST_Y, 0))
    rim = [(r, z) for r, z in outline if r > 1e-6]
    path = [mitt_point(r, z, 1) for r, z in rim]
    path.append(mitt_point(0.0, outline[-1][1] + 0.0012, 1))
    path += [mitt_point(r, z, -1) for r, z in reversed(rim)]
    mesh_object('Seam', *tube_geometry(path, 0.0034, 8, bumps=0.22), material=leather, parent=hand)

    # The thumb: a short fat capsule on its own pivot at the top front of the mitten.
    thumb_root = empty('ThumbRoot', (-0.004, -WRIST_Y - 0.030, 0.034), hand)
    outline = fillet([(0, 0.0), (0.017, 0.0), (0.017, 0.064), (0, 0.064)], [0, 0.012, 0.016, 0], steps=6)
    verts, faces = lathe_geometry(outline, 18)
    tv = []
    for v in verts:
        p = turn(v)
        p.x *= 0.85
        tv.append(p)
    mesh_object('Thumb', tv, faces, leather, thumb_root)
    thumb_root.rotation_euler = Euler([math.radians(a) for a in THUMB_OPEN])

    # The fur cuff: a fat, lumpy ring round the wrist.
    rnd = random.Random(11)
    bumps = [(rnd.uniform(0, 2 * math.pi), rnd.uniform(0, 2 * math.pi), k) for k in (3, 5, 7, 11)]
    ring, tube, seg, sides = 0.046, 0.022, 56, 18
    verts, faces = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for j in range(sides):
            b = 2 * math.pi * j / sides
            lump = 1 + sum(0.05 * math.sin(k * a + pa) * math.cos((k % 4 + 1) * b + pb) for pa, pb, k in bumps)
            lump += 0.07 * math.sin(17 * a + 3 * b) * math.sin(5 * b)  # tufts
            lump += 0.09 * (rnd.random() - 0.5)                          # and fluff
            r = ring + tube * lump * math.cos(b)
            p = turn((r * math.cos(a), r * math.sin(a), tube * lump * math.sin(b) * 1.25))
            p.x *= 0.92
            verts.append(p + Vector((PALM_X, WRIST_Y - 0.004, 0)))
    for i in range(seg):
        i2 = (i + 1) % seg
        for j in range(sides):
            j2 = (j + 1) % sides
            faces.append((i * sides + j, i2 * sides + j, i2 * sides + j2, i * sides + j2))
    mesh_object('Cuff', verts, faces, fur, arm)

    # The sleeve: a red tube widening toward the shoulder, with a few soft folds. Its near end hides in the cuff; its
    # far end is always off screen, so it stays open.
    profile = []
    for k in range(13):
        t = k / 12
        z = -0.02 - 0.52 * t
        fold = 0.0035 * math.sin(t * 9.5) * (0.4 + t)
        profile.append((0.041 + 0.020 * t + fold, z))
    profile.reverse()  # bottom (shoulder) up to the wrist: the outside on the right
    verts, faces = lathe_geometry(profile, 24)
    sv = [turn(v) + Vector((PALM_X, WRIST_Y, 0)) for v in verts]
    mesh_object('Sleeve', sv, faces, red, arm)

    return arm, hand, thumb_root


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
    key(hand, 35, wrist, (-3, 0, 2))
    key(hand, 40, wrist, (0, 0, 0))

    # withdraw: let go, then pull back out the way it came, speeding up.
    key(arm, 40, (0, 0, 0), AIM)
    key(thumb_root, 46, None, THUMB_OPEN)
    key(hand, 52, wrist, (0, 0, -16))
    key(arm, 64, START, aim_start)
    key(thumb_root, 64, None, THUMB_OPEN)
    key(hand, 64, wrist, (0, 0, -16))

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
        export_apply=True, export_normals=True, export_materials='EXPORT', export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_texcoords=False, export_cameras=False, export_lights=False,
        export_animations=True, export_animation_mode='SCENE', export_frame_range=True, export_force_sampling=True,
        export_optimize_animation_size=True, export_anim_single_armature=False, export_skins=False,
        export_morph=False)


arm, hand, thumb_root = build()
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bake_ao(meshes)
animate(arm, hand, thumb_root)
if '--' in sys.argv[:-1]:
    export(output_path())
