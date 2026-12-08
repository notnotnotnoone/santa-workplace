"""
tools/models/telescope.py: the Polar Observatory's Object, a brass telescope on a wooden tripod. Daniel-owned.
Crisp edges and lots of small parts. The tube is stepped brass with gold bands, each held by rivets, and engraved lines
between them. It has a dew cap with a rolled rim over a dark lens, a focuser with two knurled knobs, an eyepiece with
rubber grip rings, and a finder scope on two brackets. It sits in a cradle on a mount head with an altitude bolt and a
T-handled lock screw. The tripod's legs are squared timber with grain strips, brass hinge plates, brass foot caps with
spikes, and a brass spreader with a hub. It is tilted up and to the right. objects.js fits it to its Spot. Made by
tools/models.mjs (npm run models -- telescope) into core/desk3d/models/telescope.js.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import *  # noqa: E402,F403

APEX = Vector((0, 0.01, 0.15))                 # where the legs meet, under the mount head
FEET = 0.105                                   # how far out the feet stand
LEG = 0.0095                                   # the legs' square section
AIM = Vector((0.8, 0.3, 0.55)).normalized()    # up, to the right, a little toward the window
UP = (Vector((0, 0, 1)) - AIM * AIM.z).normalized()  # across the tube, toward the sky
SIDE = AIM.cross(UP).normalized()              # across the tube, sideways
SEG = 28                                       # round the tube
CENTRE_S = 0.135                               # where along the tube the cradle holds it
TUBE_START = APEX + UP * 0.03 + Vector((0, 0, 0.012)) - AIM * CENTRE_S  # the eyepiece end of the tube axis


def block(name, size, material, at, facing=None):
    """A sharp-edged box `size` centred on `at` (flat faces, 12 triangles); `facing` turns its local +Z onto it."""
    hx, hy, hz = (s / 2 for s in size)
    verts, normals, faces = [], [], []
    for axis in range(3):
        for side in (-1, 1):
            n = [0, 0, 0]
            n[axis] = side
            u, v = (axis + 1) % 3, (axis + 2) % 3
            base = len(verts)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = [0, 0, 0]
                p[axis] = side
                p[u], p[v] = a, b
                verts.append(Vector((p[0] * hx, p[1] * hy, p[2] * hz)))
                normals.append(Vector(n))
            quad = (base, base + 1, base + 2, base + 3)
            faces.append(quad if side > 0 else quad[::-1])
    obj = common._piece(name, verts, faces, material, normals)
    if facing is not None:
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = facing if not isinstance(facing, Vector) else \
            Vector((0, 0, 1)).rotation_difference(facing.normalized())
    obj.location = at
    return obj


def crisp(name, profile, segments, material, location, quaternion=None):
    """A lathe with sharp edges: one piece per profile segment, so no shading is smoothed round a corner."""
    out = []
    for i, (p, q) in enumerate(zip(profile, profile[1:])):
        obj = lathe('%s_%d' % (name, i), [p, q], segments, material)
        if quaternion is not None:
            obj.rotation_mode = 'QUATERNION'
            obj.rotation_quaternion = quaternion
        obj.location = location
        out.append(obj)
    return out


def rod(name, a, b, r, material, segments=8):
    """A sharp-edged cylinder from a to b (a list of pieces)."""
    a, b = Vector(a), Vector(b)
    length = (b - a).length
    return crisp(name, [(0, 0), (r, 0), (r, length), (0, length)], segments, material, a,
                 Vector((0, 0, 1)).rotation_difference((b - a).normalized()))


def along_tube(name, profile, material, segments=SEG):
    """A lathe built along Z, laid along the tube axis from its eyepiece end (profile: (r, s along the tube))."""
    return crisp(name, profile, segments, material, TUBE_START, Vector((0, 0, 1)).rotation_difference(AIM))


def ring(name, r0, r1, s0, s1, material, segments=SEG):
    """A sharp-edged band round the tube: inner radius r0 (buried), outer r1, from s0 to s1 along it."""
    return along_tube(name, [(r0, s0), (r1, s0), (r1, s1), (r0, s1)], material, segments)


def on_tube(s, angle, r):
    """A point `r` from the tube axis, `s` along it, `angle` round it (0: toward the sky)."""
    return TUBE_START + AIM * s + (UP * math.cos(angle) + SIDE * math.sin(angle)) * r


def tube_frame(angle=0.0):
    """The rotation whose +Z points out of the tube at `angle`, +Y along the tube."""
    out = UP * math.cos(angle) + SIDE * math.sin(angle)
    return Matrix((AIM.cross(out), AIM, out)).transposed().to_quaternion()


def leg_frame(direction):
    """The rotation whose +Z runs up the leg and whose +X faces outward (away from the middle)."""
    z = direction.normalized()
    out = Vector((-z.x, -z.y, 0)).normalized()
    x = (out - z * out.dot(z)).normalized()
    return Matrix((x, z.cross(x), z)).transposed().to_quaternion()


reset()
brass, gold, timber, trunk, ink, glass = mat('brass'), mat('gold'), mat('timber'), mat('trunk'), mat('ink'), mat('glass')
pieces = []

# ---------------- the tripod: squared timber legs with grain strips, hinge plates, foot caps and a spreader
leg_points = []
for i, a in enumerate((-math.pi / 2, math.pi / 6, 5 * math.pi / 6)):  # one leg toward the Seat, two behind
    foot = Vector((FEET * math.cos(a), FEET * math.sin(a), 0.012))
    top = APEX + Vector((0.012 * math.cos(a), 0.012 * math.sin(a), -0.004))
    d = top - foot
    q = leg_frame(d)
    mid = (top + foot) / 2
    pieces.append(block('leg%d' % i, (LEG, LEG, d.length), timber, mid, q))
    x_out = q @ Vector((1, 0, 0))
    y_side = q @ Vector((0, 1, 0))
    for k, off in enumerate((-0.0025, 0.0018)):  # grain: dark strips down the outer face
        pieces.append(block('grain%d_%d' % (i, k), (0.0006, 0.0011, d.length * (0.8 - 0.15 * k)), trunk,
                            mid + x_out * (LEG / 2 + 0.0002) + y_side * off + d.normalized() * 0.004 * k, q))
    pieces.append(block('hinge%d' % i, (0.002, LEG + 0.003, 0.022), brass,
                        top - d.normalized() * 0.014 + x_out * (LEG / 2 + 0.0008), q))
    for k in (-1, 1):  # the hinge plate's screws
        pieces.append(block('screw%d_%d' % (i, k), (0.0016, 0.0022, 0.0022), ink,
                            top - d.normalized() * (0.014 + k * 0.006) + x_out * (LEG / 2 + 0.0018), q))
    pieces.append(block('cap%d' % i, (LEG + 0.002, LEG + 0.002, 0.012), brass, foot + d.normalized() * 0.004, q))
    pieces.extend(rod('spike%d' % i, foot + Vector((0, 0, 0.001)), foot - Vector((0, 0, 0.011)), 0.0018, ink, 6))
    leg_points.append((foot, d))

hub = Vector((0, 0.006, 0.062))
pieces.extend(crisp('hub', [(0, -0.003), (0.011, -0.003), (0.011, 0.003), (0, 0.003)], 16, brass, hub))
pieces.extend(crisp('hubcap', [(0.004, 0.003), (0.004, 0.006), (0, 0.006)], 12, ink, hub))
for i, (foot, d) in enumerate(leg_points):
    t = (hub.z - foot.z) / d.z
    at = foot + d * t
    pieces.extend(rod('spreader%d' % i, hub, at, 0.0016, brass, 6))
    pieces.append(block('clip%d' % i, (LEG + 0.003, LEG + 0.003, 0.005), brass, at, leg_frame(d)))

# ---------------- the mount head: a block on the legs, a cradle, the altitude bolt and a T-handled lock screw
head = APEX + Vector((0, 0, 0.008))
pieces.append(block('head', (0.03, 0.03, 0.016), brass, head))
pieces.append(block('headtop', (0.034, 0.034, 0.003), gold, head + Vector((0, 0, 0.0095))))
for k in range(4):  # bolts on the head's top corners
    cx, cy = (k % 2 - 0.5) * 0.024, (k // 2 - 0.5) * 0.024
    pieces.append(block('bolt%d' % k, (0.003, 0.003, 0.002), ink, head + Vector((cx, cy, 0.0115))))
pieces.append(block('screwbody', (0.006, 0.012, 0.006), brass, head + Vector((0, -0.021, 0))))
pieces.extend(rod('tbar', head + Vector((-0.009, -0.028, 0)), head + Vector((0.009, -0.028, 0)), 0.0022, ink, 8))

for side in (-1, 1):  # the cradle's two cheeks, either side of the tube
    cheek = on_tube(CENTRE_S, side * math.pi / 2, 0.026) - UP * 0.006
    pieces.append(block('cheek%d' % side, (0.004, 0.03, 0.03), brass, cheek, tube_frame(side * math.pi / 2)))
pieces.extend(rod('axle', on_tube(CENTRE_S, -math.pi / 2, 0.034) - UP * 0.006,
                  on_tube(CENTRE_S, math.pi / 2, 0.034) - UP * 0.006, 0.0026, ink, 10))
pieces.extend(rod('post', head + Vector((0, 0, 0.011)), on_tube(CENTRE_S, math.pi, 0.024), 0.005, brass, 10))

# ---------------- the tube: stepped brass, sharp edges
pieces.extend(ring('drawtube', 0, 0.0115, 0.028, 0.06, brass))
pieces.extend(ring('focuser', 0, 0.0215, 0.05, 0.078, brass))
pieces.extend(ring('main', 0, 0.0185, 0.078, 0.205, brass))
pieces.extend(ring('step', 0, 0.0225, 0.205, 0.275, brass))
pieces.extend(along_tube('dewcap', [(0, 0.27), (0.027, 0.27), (0.027, 0.304), (0.0295, 0.304), (0.0295, 0.31),
                                    (0.0245, 0.31), (0.0245, 0.296), (0, 0.296)], brass))
pieces.extend(ring('lens', 0, 0.0246, 0.2955, 0.2965, ink))
pieces.extend(ring('glint', 0, 0.012, 0.2966, 0.2970, glass, 16))

# the eyepiece: dark, with three grip rings and an eye cup
pieces.extend(along_tube('eyepiece', [(0, 0.0), (0.0085, 0.0), (0.0095, 0.002), (0.0095, 0.006), (0.0085, 0.006),
                                      (0.0085, 0.008), (0.0095, 0.008), (0.0095, 0.012), (0.0085, 0.012),
                                      (0.0085, 0.014), (0.0095, 0.014), (0.0095, 0.018), (0.008, 0.019),
                                      (0.008, 0.03), (0, 0.03)], ink))

# gold bands, each held by rivets; engraved lines between them
for b, (s0, s1, r) in enumerate(((0.05, 0.056, 0.0225), (0.11, 0.118, 0.0198), (0.2, 0.21, 0.0238),
                                 (0.262, 0.27, 0.0238))):
    pieces.extend(ring('band%d' % b, r - 0.004, r, s0, s1, gold))
    for k in range(8):
        a = (k + 0.5 * (b % 2)) * math.pi / 4
        pieces.append(block('rivet%d_%d' % (b, k), (0.0018, 0.0018, 0.0012), ink, on_tube((s0 + s1) / 2, a, r + 0.0003),
                            tube_frame(a)))
for k, s in enumerate((0.13, 0.142, 0.19, 0.228, 0.24)):
    r = 0.0185 if s < 0.205 else 0.0225
    pieces.extend(ring('engrave%d' % k, r - 0.002, r + 0.0004, s, s + 0.0009, ink))

# the focuser's two knurled knobs, sideways
for side in (-1, 1):
    a = side * math.pi / 2
    root, end = on_tube(0.064, a, 0.02), on_tube(0.064, a, 0.034)
    pieces.extend(rod('shaft%d' % side, root, end, 0.0022, brass, 8))
    knob_c = on_tube(0.064, a, 0.031)
    out = (end - root).normalized()
    pieces.extend(rod('knob%d' % side, knob_c - out * 0.003, knob_c + out * 0.004, 0.0065, brass, 16))
    for k in range(14):  # knurling: ridges round the knob
        phi = k * 2 * math.pi / 14
        radial = AIM * math.cos(phi) + out.cross(AIM) * math.sin(phi)
        pieces.append(block('knurl%d_%d' % (side, k), (0.0012, 0.0012, 0.0068), ink,
                            knob_c + out * 0.0005 + radial * 0.0066, out))

# the finder scope on two brackets
finder_a = -0.55  # a little round toward the left, on top
for k, s in enumerate((0.1, 0.165)):
    base = on_tube(s, finder_a, 0.0185)
    top = on_tube(s, finder_a, 0.031)
    pieces.append(block('bracket%d' % k, (0.004, 0.003, (top - base).length + 0.003), brass, (base + top) / 2,
                        tube_frame(finder_a)))
    pieces.append(block('bscrew%d' % k, (0.002, 0.002, 0.002), ink, top + (top - base).normalized() * 0.0052,
                        tube_frame(finder_a)))
f0, f1 = on_tube(0.085, finder_a, 0.0335), on_tube(0.185, finder_a, 0.0335)
pieces.extend(rod('finder', f0, f1, 0.0052, brass, 14))
pieces.extend(rod('fcap', f1 - AIM * 0.006, f1 + AIM * 0.003, 0.0062, gold, 14))
pieces.extend(rod('flens', f1 + AIM * 0.0025, f1 + AIM * 0.0032, 0.0048, ink, 14))
pieces.extend(rod('feye', f0 - AIM * 0.012, f0 + AIM * 0.001, 0.0038, ink, 12))

# Everything stands on the desk: the spikes reach below z = 0, so lift the lot to stand on their tips.
bpy.context.view_layer.update()
lowest = min((o.matrix_world @ Vector(c)).z for o in pieces for c in o.bound_box)
for o in pieces:
    o.location.z -= lowest

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
