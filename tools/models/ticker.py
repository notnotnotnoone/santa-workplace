"""
tools/models/ticker.py: Workshop Telemetry's Object, a stock-ticker machine under a glass dome. Daniel-owned.
Crisp edges, lots of small parts: a squared timber plinth with a stepped moulding, brass feet and a brass nameplate; a
brass base ring studded with rivets under a glass bell jar with a brass finial; inside, the works on a brass deck: two
side frames, an axle carrying a dark type wheel (cream type round its rim) and a toothed brass gear meshing with a
smaller gold one, a pair of copper electromagnet coils with an armature bar, a paper spool on a bracket, and screws.
Paper tape printed with ink marks runs out over the ring and the plinth's edge and curls on the desk. objects.js fits
it to its Spot. Made by tools/models.mjs (npm run models -- ticker) into core/desk3d/models/ticker.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import *  # noqa: E402,F403

FOOT = 0.004                  # the brass feet's height
PLINTH = (0.19, 0.13, 0.018)  # the timber plinth, on its feet
MOULD = (0.176, 0.116, 0.008)  # the stepped moulding on it
TOP = FOOT + PLINTH[2] + MOULD[2]  # the moulding's top: everything else stands here
CY = 0.012                    # the dome's middle (y)
RING = {'inner': 0.05, 'outer': 0.064, 'h': 0.008}
DOME = {'r': 0.056, 'rise': 0.062}  # the bell jar: straight sides, then a domed top
TAPE = {'width': 0.016, 'thick': 0.0012}


def block(name, size, material, at, turn=0.0, tilt=0.0):
    """A sharp-edged box `size` centred on `at` (flat faces, 12 triangles): tilted `tilt` about X, then turned `turn`
    about Z."""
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
    obj.rotation_euler = (tilt, 0, turn)
    obj.location = at
    return obj


def turned(obj, axis, at):
    obj.rotation_euler = {'X': (0, math.pi / 2, 0), 'Y': (math.pi / 2, 0, 0), 'Z': (0, 0, 0)}[axis]
    obj.location = at
    return obj


def cylinder(name, r, length, material, at, axis='Z', segments=16):
    """A crisp cylinder of radius r, `length` long, centred on `at`, along X, Y or Z: its wall and both end caps are
    separate pieces, so the rims stay sharp (one smooth-shaded lathe would round them off)."""
    h = length / 2
    return [turned(lathe(name + '_wall', [(r, -h), (r, h)], segments, material), axis, at),
            turned(lathe(name + '_top', [(r, h), (0, h)], segments, material), axis, at),
            turned(lathe(name + '_bottom', [(0, -h), (r, -h)], segments, material), axis, at)]


def ring(name, inner, outer, z0, z1, material, segments):
    """A flat-topped ring round Z, crisp-edged: outer wall, inner wall and top as separate pieces."""
    return [lathe(name + '_out', [(outer, z0), (outer, z1)], segments, material),
            lathe(name + '_in', [(inner, z1), (inner, z0)], segments, material),
            lathe(name + '_top', [(outer, z1), (inner, z1)], segments, material)]


def gear(name, r, width, teeth, material, at):
    """A gear turning about X: a disc with square teeth round its rim."""
    parts = cylinder(name, r, width, material, at, 'X', segments=teeth * 2)
    for k in range(teeth):
        a = 2 * math.pi * k / teeth
        tooth = block('%s_tooth%d' % (name, k), (width, r * 0.32, r * 0.3), material,
                      Vector(at) + Vector((0, math.cos(a) * (r + r * 0.1), math.sin(a) * (r + r * 0.1))), tilt=a)
        parts.append(tooth)
    return parts


def strip(name, path, width, thick, material):
    """A flat ribbon along `path` [(y, z), ...] in the YZ plane, `width` across X: a thin box swept along it."""
    verts, faces = [], []
    for i, (y, z) in enumerate(path):
        a = path[max(i - 1, 0)]
        b = path[min(i + 1, len(path) - 1)]
        t = Vector((0, b[0] - a[0], b[1] - a[1])).normalized()
        n = Vector((0, -t.z, t.y))
        for sx, sn in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
            verts.append(Vector((sx * width / 2, y, z)) + n * (sn * thick / 2))
    for i in range(len(path) - 1):
        for k in range(4):
            k2 = (k + 1) % 4
            faces.append((i * 4 + k, i * 4 + k2, (i + 1) * 4 + k2, (i + 1) * 4 + k))
    last = (len(path) - 1) * 4
    faces.append((3, 2, 1, 0))
    faces.append((last, last + 1, last + 2, last + 3))
    return common._piece(name, verts, faces, material)


reset()
timber, brass, gold, glass = mat('timber'), mat('brass'), mat('gold'), mat('glass')
paper, ink, cream, copper = mat('letter'), mat('ink'), mat('cream'), mat('crumb')
pieces = []

# ---- the plinth: feet, a squared block, a stepped moulding, a nameplate
for sx in (-1, 1):
    for sy in (-1, 1):
        pieces.append(block('foot', (0.014, 0.014, FOOT), brass,
                            (sx * (PLINTH[0] / 2 - 0.012), CY + sy * (PLINTH[1] / 2 - 0.012), FOOT / 2)))
plinth = rounded_box('plinth', PLINTH, 0.0015, timber, segments=1)
plinth.location = (0, CY, FOOT)
pieces.append(plinth)
mould = rounded_box('mould', MOULD, 0.0015, timber, segments=1)
mould.location = (0, CY, FOOT + PLINTH[2])
pieces.append(mould)
pieces.append(block('lip', (PLINTH[0] + 0.003, PLINTH[1] + 0.003, 0.003), timber, (0, CY, FOOT + PLINTH[2] - 0.0015)))
front = CY - PLINTH[1] / 2 - 0.0015
pieces.append(block('plate', (0.054, 0.0016, 0.011), brass, (0, front - 0.0008, FOOT + PLINTH[2] / 2 - 0.001)))
for k, w in enumerate((0.036, 0.024)):  # the engraved lettering on the plate
    pieces.append(block('engrave%d' % k, (w, 0.0012, 0.0013), ink,
                        (0, front - 0.0016, FOOT + PLINTH[2] / 2 + 0.0015 - k * 0.0036)))
for sx in (-1, 1):
    pieces.append(block('platescrew', (0.0022, 0.0014, 0.0022), gold, (sx * 0.0235, front - 0.0016, FOOT + 0.008)))

# ---- the dome: a brass ring with rivets, the bell jar, a finial
for piece in ring('ring', RING['inner'], RING['outer'], TOP, TOP + RING['h'], brass, 40):
    piece.location.y = CY
    pieces.append(piece)
for k in range(16):
    a = 2 * math.pi * (k + 0.5) / 16
    pieces.append(block('rivet', (0.0024, 0.0024, 0.0018), gold,
                        (math.cos(a) * (RING['outer'] + 0.0004), CY + math.sin(a) * (RING['outer'] + 0.0004),
                         TOP + RING['h'] / 2), turn=a))
base = TOP + RING['h']
profile = [(DOME['r'], base), (DOME['r'], base + DOME['rise'])]
profile += [(DOME['r'] * math.cos(a), base + DOME['rise'] + DOME['r'] * 0.8 * math.sin(a))
            for a in [k * math.pi / 2 / 10 for k in range(1, 10)]]
profile += [(0, base + DOME['rise'] + DOME['r'] * 0.8)]
dome = lathe('dome', profile, 40, glass)
dome.location.y = CY
pieces.append(dome)
crown = base + DOME['rise'] + DOME['r'] * 0.8
finial = lathe('finial', [(0, crown - 0.002), (0.011, crown - 0.002), (0.011, crown + 0.001), (0.004, crown + 0.003),
                          (0.004, crown + 0.008), (0.007, crown + 0.011), (0.006, crown + 0.015), (0, crown + 0.017)],
               16, brass)
finial.location.y = CY
pieces.append(finial)

# ---- the works on a brass deck
deck_z = TOP + 0.004
pieces.append(block('deck', (0.08, 0.06, 0.004), brass, (0, CY, TOP + 0.002)))
for sx in (-1, 1):
    for sy in (-1, 1):
        pieces.append(block('screw', (0.0028, 0.0028, 0.0012), gold, (sx * 0.035, CY + sy * 0.025, deck_z + 0.0006)))
axle_z = deck_z + 0.03
for sx in (-1, 1):
    pieces.append(block('frame', (0.004, 0.026, 0.036), brass, (sx * 0.033, CY - 0.006, deck_z + 0.018)))
    pieces.append(block('framehole', (0.0046, 0.006, 0.006), ink, (sx * 0.033, CY - 0.006, deck_z + 0.008)))
pieces += cylinder('axle', 0.0016, 0.07, ink, (0, CY - 0.006, axle_z), 'X', segments=8)
wheel_at = (-0.006, CY - 0.006, axle_z)
pieces += cylinder('typewheel', 0.012, 0.014, ink, wheel_at, 'X', segments=24)
for sx in (-1, 1):
    pieces += cylinder('typerim', 0.0125, 0.0014, gold, (wheel_at[0] + sx * 0.0075, wheel_at[1], axle_z), 'X', 24)
for k in range(12):  # raised type round the wheel
    a = 2 * math.pi * k / 12
    pieces.append(block('type%d' % k, (0.009, 0.0026, 0.0014), cream,
                        (wheel_at[0], wheel_at[1] + math.cos(a) * 0.0122, axle_z + math.sin(a) * 0.0122),
                        tilt=a + math.pi / 2))
pieces += gear('gear', 0.013, 0.003, 16, brass, (0.018, CY - 0.006, axle_z))
pieces += gear('pinion', 0.0075, 0.003, 10, gold, (0.018, CY - 0.006 + 0.0175, axle_z - 0.009))
for k, x in enumerate((-0.022, -0.008)):  # the electromagnet coils behind, with an armature bar across their caps
    pieces += cylinder('coil%d' % k, 0.0062, 0.022, copper, (x, CY + 0.018, deck_z + 0.011), 'Z', 16)
    for z in (deck_z + 0.0006, deck_z + 0.0225):
        pieces += cylinder('cap%d' % k, 0.0072, 0.0016, brass, (x, CY + 0.018, z), 'Z', 16)
pieces.append(block('armature', (0.026, 0.006, 0.003), ink, (-0.015, CY + 0.018, deck_z + 0.026)))
spool_at = (0.0, CY + 0.034, deck_z + 0.05)
pieces.append(block('bracket', (0.005, 0.004, 0.05), brass, (0.0, CY + 0.042, deck_z + 0.025)))
pieces += cylinder('spool', 0.014, 0.012, paper, spool_at, 'Y', 24)
for dy in (-0.0068, 0.0068):
    pieces += cylinder('flange', 0.0155, 0.0014, brass, (spool_at[0], spool_at[1] + dy, spool_at[2]), 'Y', 24)
pieces += cylinder('hub', 0.004, 0.018, gold, spool_at, 'Y', 10)

# ---- the tape: under the type wheel, out over the ring and the plinth's edge, down to the desk, a loose curl
edge = CY - PLINTH[1] / 2
path = [(CY - 0.018, axle_z - 0.012), (CY - 0.03, TOP + 0.014), (CY - RING['outer'] + 0.004, base + 0.0008),
        (CY - RING['outer'] - 0.002, base - 0.0005), (edge + 0.002, TOP + 0.0007), (edge - 0.0015, TOP - 0.004),
        (edge - 0.004, FOOT + PLINTH[2] - 0.006), (edge - 0.007, 0.008), (edge - 0.011, 0.0022),
        (edge - 0.02, 0.0007), (edge - 0.034, 0.0007)]
flat = len(path)
cy, cz, r = edge - 0.034, 0.0107, 0.010
for k in range(1, 22):  # a loose curl, tightening
    a = -math.pi / 2 - 1.7 * math.pi * k / 21
    rr = r * (1 - 0.35 * k / 21)
    path.append((cy + rr * math.cos(a), cz + rr * math.sin(a)))
pieces.append(strip('tape', path, TAPE['width'], TAPE['thick'], paper))

# Ink marks printed along the tape, every few millimetres, up to the curl (on its upper face).
step, carry = 0.0055, 0.003
for i in range(flat - 1):
    a, b = Vector((0, *path[i])), Vector((0, *path[i + 1]))
    seg = (b - a).length
    t = (b - a) / seg
    up = Vector((0, t.z, -t.y))  # the tape's upper side, while it runs toward the Seat
    d = carry
    while d < seg:
        p = a + t * d + up * (TAPE['thick'] / 2 + 0.0003)
        k = int((d + i * 0.37) * 1000)
        for j, x in enumerate((-0.0045, 0.0005, 0.0045)):
            if (k + j) % 3 != 2:
                pieces.append(block('mark', (0.0032 - 0.001 * ((k + j) % 2), 0.0022, 0.0006), ink,
                                    (x, p.y, p.z), tilt=math.atan2(t.z, t.y)))
        d += step
    carry = d - seg

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
