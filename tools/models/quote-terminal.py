"""
tools/models/quote-terminal.py: Claus Street's Object, a boxy green-screen stock monitor. Daniel-owned.
Crisp edges and lots of small parts: a cream CRT case on a tilt-swivel stand (a visible hinge), a deep dark bezel round
a dark green screen showing a chart grid, a glowing price line, rows of ticker text and a cookie price tag; knobs, a
red power switch and a brass name plate under the screen; vent slots on top and down the sides; a chunky keyboard with
separate keys and a coiled cable back to the case. objects.js fits it to its Spot. Made by tools/models.mjs
(npm run models -- quote-terminal) into core/desk3d/models/quote-terminal.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import *  # noqa: E402,F403

CASE = (0.13, 0.07, 0.092)   # the CRT case
LIFT = 0.022                 # the case sits this high on its stand
FRONT = -CASE[1] / 2         # the case's front face (y)
SCREEN = {'x': -0.004, 'z': LIFT + 0.054, 'w': 0.094, 'h': 0.06}
KEYBOARD_Y = -0.066
CHART = [(-0.04, -0.016), (-0.03, -0.006), (-0.022, -0.011), (-0.012, 0.002), (-0.004, -0.003), (0.006, 0.01),
         (0.014, 0.006), (0.024, 0.018)]  # (x, z) on the screen, from its middle


def block(name, size, material, at, turn=0.0):
    """A sharp-edged box `size` centred on `at` (flat faces, 12 triangles), turned `turn` about Z."""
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
    obj.rotation_euler.z = turn
    obj.location = at
    return obj


def rod(name, a, b, r, material, segments=6):
    a, b = Vector(a), Vector(b)
    obj = lathe(name, [(0, 0), (r, 0), (r, (b - a).length), (0, (b - a).length)], segments, material)
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    obj.location = a
    return obj


def knob(name, r, depth, material, at, segments=12):
    """A short cylinder facing the Seat (-Y), its back at `at`."""
    obj = lathe(name, [(0, 0), (r, 0), (r, depth), (0, depth)], segments, material)
    obj.rotation_euler = (math.pi / 2, 0, 0)
    obj.location = at
    return obj


reset()
cream, ink, screen, glow, land = mat('cream'), mat('ink'), mat('screen'), mat('phosphor'), mat('land')
grey, chrome, brass, red, crumb, coffee, letter = (mat('speaker'), mat('chrome'), mat('brass'), mat('red'),
                                                   mat('crumb'), mat('coffee'), mat('letter'))
pieces = []

# ---- the stand: a base plate, a swivel disc, a neck and a hinge
pieces.append(block('base', (0.085, 0.06, 0.006), grey, (0, 0.002, 0.003)))
pieces.append(lathe('swivel', [(0, 0.006), (0.024, 0.006), (0.024, 0.01), (0, 0.01)], 20, chrome))
pieces.append(block('neck', (0.03, 0.02, 0.012), grey, (0, 0.004, 0.016)))
pieces.append(rod('hinge', (-0.022, 0.004, 0.02), (0.022, 0.004, 0.02), 0.004, chrome, 10))
for side in (-1, 1):
    pieces.append(block('cheek', (0.004, 0.016, 0.012), grey, (side * 0.019, 0.004, 0.018)))

# ---- the case: boxy, a smaller box for the tube behind, vents on top and down the sides
case = rounded_box('case', CASE, 0.003, cream, segments=1)
case.location.z = LIFT
pieces.append(case)
pieces.append(block('tube', (0.1, 0.03, 0.07), cream, (0, CASE[1] / 2 + 0.013, LIFT + 0.046)))
pieces.append(block('seam', (CASE[0] + 0.0012, 0.0015, CASE[2] + 0.0012), grey, (0, FRONT + 0.018, LIFT + CASE[2] / 2)))
top = LIFT + CASE[2]
for i in range(9):
    pieces.append(block('topvent', (0.0026, 0.03, 0.0012), ink, (-0.04 + i * 0.01, 0.006, top)))
for side in (-1, 1):
    for row in range(4):
        for col in range(3):
            pieces.append(block('sidevent', (0.0012, 0.012, 0.0022), ink,
                                (side * CASE[0] / 2, 0.0 + col * 0.015, LIFT + 0.06 - row * 0.0065)))

# ---- the screen: a deep dark bezel, a chart grid, the price line, ticker text and a cookie price tag
sx, sz, sw, sh = SCREEN['x'], SCREEN['z'], SCREEN['w'], SCREEN['h']
pieces.append(block('bezel', (sw + 0.014, 0.006, sh + 0.014), ink, (sx, FRONT + 0.001, sz)))
pieces.append(block('glass', (sw, 0.003, sh), screen, (sx, FRONT - 0.0012, sz)))
face = FRONT - 0.0029
for i in range(1, 6):  # the chart grid
    pieces.append(block('gridv', (0.0006, 0.001, sh - 0.016), land, (sx - sw / 2 + i * sw / 6, face, sz - 0.002)))
for i in range(1, 4):
    pieces.append(block('gridh', (sw - 0.008, 0.001, 0.0006), land, (sx, face, sz - sh / 2 + 0.006 + i * 0.011)))
pts = [Vector((sx + x, face - 0.0012, sz - 0.002 + z)) for x, z in CHART]
for i, (a, b) in enumerate(zip(pts, pts[1:])):
    pieces.append(rod('price%d' % i, a, b, 0.0011, glow, 5))
pieces.append(block('arrow', (0.0045, 0.0015, 0.0045), glow, pts[-1] + Vector((0.003, 0, 0.002)), turn=0))
for row, z in enumerate((sz + sh / 2 - 0.0045, sz - sh / 2 + 0.004)):  # ticker text along the top and bottom
    x = sx - sw / 2 + 0.005
    for k in range(9 if row == 0 else 7):
        w = 0.004 + 0.003 * ((k * 7 + row * 3) % 3)
        pieces.append(block('tick', (w, 0.0012, 0.0024), glow, (x + w / 2, face - 0.0004, z)))
        x += w + 0.0028
tag = Vector((sx + sw / 2 - 0.013, face - 0.0006, sz + 0.012))
pieces.append(block('tag', (0.018, 0.0012, 0.012), letter, tag))
pieces.append(knob('cookie', 0.0042, 0.0012, crumb, tag + Vector((-0.004, -0.0006, 0)), 12))
for dx, dz in ((-0.005, 0.0015), (-0.0028, -0.0016)):
    pieces.append(block('chip', (0.0012, 0.001, 0.0012), coffee, tag + Vector((dx, -0.0019, dz))))
pieces.append(block('price', (0.0055, 0.0012, 0.0018), red, tag + Vector((0.004, -0.0008, 0.0012))))
pieces.append(block('price2', (0.0055, 0.0012, 0.0018), red, tag + Vector((0.004, -0.0008, -0.0018))))

# ---- under the screen: knobs, a power switch and a name plate
chin = sz - sh / 2 - 0.013
for i, x in enumerate((0.034, 0.044)):
    pieces.append(knob('knob%d' % i, 0.0035, 0.004, grey, (x, FRONT, chin)))
    pieces.append(block('mark%d' % i, (0.0008, 0.0012, 0.0025), cream, (x, FRONT - 0.0042, chin + 0.0012)))
pieces.append(block('switchwell', (0.01, 0.0012, 0.0065), ink, (0.052 - 0.002, FRONT - 0.0004, chin)))
pieces.append(block('switch', (0.006, 0.003, 0.0045), red, (0.05, FRONT - 0.0014, chin)))
pieces.append(block('plate', (0.03, 0.0012, 0.0065), brass, (-0.034, FRONT - 0.0004, chin)))
for k in range(4):
    pieces.append(block('letters', (0.004, 0.0012, 0.0016), ink, (-0.0445 + k * 0.007, FRONT - 0.001, chin)))
pieces.append(block('led', (0.0022, 0.0012, 0.0022), glow, (0.024, FRONT - 0.0004, chin)))

# ---- the keyboard: chunky, tilted up a little at the back, separate keys
board = block('keyboard', (0.172, 0.036, 0.01), cream, (0, KEYBOARD_Y, 0.005))
pieces.append(board)
pieces.append(block('kbfoot', (0.166, 0.006, 0.004), grey, (0, KEYBOARD_Y + 0.016, 0.0115)))
for r in range(3):
    y = KEYBOARD_Y + 0.009 - r * 0.0092
    for c in range(11):
        colour = brass if (r == 0 and c in (0, 10)) else grey
        pieces.append(block('key', (0.0122, 0.0074, 0.004), colour, ((c - 5) * 0.0147, y, 0.012)))
pieces.append(block('space', (0.07, 0.0068, 0.004), grey, (0, KEYBOARD_Y - 0.0185, 0.012)))
pieces.append(block('enter', (0.02, 0.0068, 0.004), red, (0.0625, KEYBOARD_Y - 0.0185, 0.012)))

# ---- the coiled cable from the keyboard's back to the case
start = Vector((-0.087, KEYBOARD_Y + 0.008, 0.005))  # out of the keyboard's left end
end = Vector((-0.0665, 0.004, LIFT + 0.008))      # into the case's left side
coil, prev = 0.0028, None
for k in range(61):
    f = k / 60
    c = start.lerp(end, f)
    a = f * 2 * math.pi * 10
    p = c + Vector((math.cos(a) * coil, 0, math.sin(a) * coil))
    if prev is not None:
        pieces.append(rod('coil%d' % k, prev, p, 0.0008, grey, 4))
    prev = p

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
