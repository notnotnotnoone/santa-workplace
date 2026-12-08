"""
tools/models/computer.py: ClausBook's Object, a late-90s all-in-one computer in teal and frosted white. Daniel-owned.
Crisp edges, lots of small parts: a cream front with a recessed screen showing a green desktop (menu bar, two windows
with title bars and text lines, icons, a dock of coloured icons), speaker grilles drilled with holes, a drive slot and a
power button; a teal shell swelling out the back with a frosted belly, rows of vent holes down both sides, a carry
handle slot on top and ports on the side; a frosted keyboard with a teal rim and separate dark keys; a teal puck mouse;
cables to both. No maker's logo. objects.js fits it to its Spot. Made by tools/models.mjs (npm run models -- computer)
into core/desk3d/models/computer.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import *  # noqa: E402,F403

W = 0.16             # the front's width
FRONT_Y = -0.05      # the front face
FRONT_H = 0.172
SHELL = {'from': -0.036, 'to': 0.1, 'rings': 16, 'around': 32, 'square': 0.42}  # square: lower is boxier
SCREEN = {'z': 0.104, 'w': 0.124, 'h': 0.09}
KEYBOARD_Y = FRONT_Y - 0.046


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


def cable(name, points, r, material):
    pts = [Vector(p) for p in points]
    return [rod('%s%d' % (name, i), a, b, r, material) for i, (a, b) in enumerate(zip(pts, pts[1:]))]


def disc(name, r, material, at, depth=0.0015, segments=20):
    """A flat round button facing the Seat (-Y)."""
    obj = lathe(name, [(r, 0), (r * 0.9, depth), (0, depth)], segments, material)
    obj.rotation_euler = (math.pi / 2, 0, 0)
    obj.location = at
    return obj


def shell_ring(t):
    """The shell's cross-section `t` of the way back (0 front .. 1 back): half-width, middle height, half-height."""
    fade = math.sqrt(max(0.0, 1 - t ** 3))  # rounds the back off
    half = (W / 2 - 0.003) * (1 - 0.25 * t * t) * (0.3 + 0.7 * fade)
    bottom = 0.004 + 0.028 * t * t
    top = FRONT_H - 0.004 - 0.065 * t ** 1.5
    return half, (top + bottom) / 2, (top - bottom) / 2 * (0.35 + 0.65 * fade)


def shell_point(t, a, push=0.0):
    half, mid, h = shell_ring(t)
    c, s, e = math.cos(a), math.sin(a), SHELL['square']
    y = SHELL['from'] + (SHELL['to'] - SHELL['from']) * t
    return Vector((math.copysign(abs(c) ** e, c) * (half + push), y, mid + math.copysign(abs(s) ** e, s) * (h + push)))


def loft(name, material, a0=0.0, a1=2 * math.pi, push=0.0):
    """The shell (or, with an angle range, a strip of it pushed `push` out): superellipse rings lofted back."""
    full = a1 - a0 >= 2 * math.pi - 1e-9
    n = SHELL['around'] if full else SHELL['around'] // 2
    count = n if full else n + 1
    verts, faces = [], []
    for i in range(SHELL['rings']):
        t = i / (SHELL['rings'] - 1)
        for j in range(count):
            verts.append(shell_point(t, a0 + (a1 - a0) * j / n, push))
    for i in range(SHELL['rings'] - 1):
        for j in range(n):
            j2 = (j + 1) % count
            a, b = i * count + j, i * count + j2
            faces.append((a, b, b + count, a + count))
    if full:
        tip = len(verts)
        last = (SHELL['rings'] - 1) * count
        centre = sum((verts[last + j] for j in range(n)), Vector()) / n
        verts.append(centre + Vector((0, 0.003, 0)))
        for j in range(n):
            faces.append((last + j, last + (j + 1) % count, tip))
    return common._piece(name, verts, faces, material)


reset()
cream, bondi, frost, desktop, ink = mat('cream'), mat('bondi'), mat('frost'), mat('desktop'), mat('ink')
red, gold, land = mat('red'), mat('gold'), mat('land')
pieces = []

# ---- the front: crisp-edged, with a recessed screen
front = rounded_box('front', (W, 0.032, FRONT_H), 0.005, cream, segments=2)
front.location.y = FRONT_Y + 0.016
pieces.append(front)
z, sw, sh = SCREEN['z'], SCREEN['w'], SCREEN['h']
pieces.append(block('bezel', (sw + 0.012, 0.002, sh + 0.012), ink, (0, FRONT_Y - 0.0006, z)))
pieces.append(block('desktop', (sw, 0.002, sh), desktop, (0, FRONT_Y - 0.0014, z)))
face = FRONT_Y - 0.0026  # just in front of the desktop
pieces.append(block('menubar', (sw, 0.001, 0.0045), frost, (0, face, z + sh / 2 - 0.0023)))
for i, (x, wz, w, h, body) in enumerate(((-0.022, z + 0.014, 0.058, 0.04, cream), (0.014, z - 0.004, 0.056, 0.036, frost))):
    y = face - 0.0012 * (i + 1)
    pieces.append(block('window%d' % i, (w, 0.001, h), body, (x, y, wz)))
    pieces.append(block('title%d' % i, (w, 0.0012, 0.005), bondi, (x, y - 0.0004, wz + h / 2 - 0.0025)))
    for k in range(4):  # lines of text
        pieces.append(block('text%d_%d' % (i, k), (w * (0.75 - 0.12 * (k % 2)), 0.0012, 0.0013), ink,
                            (x - w * 0.06, y - 0.0004, wz + h / 2 - 0.011 - k * 0.0055)))
for i in range(4):  # desktop icons down the right
    pieces.append(block('icon%d' % i, (0.0065, 0.001, 0.0065), frost, (0.051, face, z + 0.03 - i * 0.0125)))
pieces.append(block('dock', (0.078, 0.001, 0.009), frost, (0, face, z - sh / 2 + 0.0065)))
for i, colour in enumerate((red, gold, bondi, land, cream, red, ink)):
    pieces.append(block('app%d' % i, (0.0068, 0.0012, 0.0068), colour, ((i - 3) * 0.0102, face - 0.0012,
                                                                       z - sh / 2 + 0.0065)))

# ---- the chin: speaker grilles drilled with holes, the drive slot, the power button
for side in (-1, 1):
    cx, cz = side * 0.055, 0.03
    pieces.append(disc('speaker', 0.0115, bondi, (cx, FRONT_Y - 0.0002, cz), depth=0.0012))
    for gx in range(-2, 3):
        for gz in range(-2, 3):
            if gx * gx + gz * gz <= 5:
                pieces.append(block('hole', (0.0019, 0.0012, 0.0019), ink,
                                    (cx + gx * 0.0037, FRONT_Y - 0.0012, cz + gz * 0.0037)))
pieces.append(block('slotlip', (0.056, 0.0012, 0.009), bondi, (0, FRONT_Y - 0.0003, 0.03)))
pieces.append(block('slot', (0.046, 0.0012, 0.0022), ink, (0, FRONT_Y - 0.0012, 0.03)))
pieces.append(block('power', (0.006, 0.0018, 0.006), frost, (0.03, FRONT_Y - 0.0006, 0.017)))
pieces.append(block('light', (0.0022, 0.0012, 0.0022), land, (0.022, FRONT_Y - 0.0006, 0.017)))
pieces.append(block('seam', (W - 0.012, 0.0008, 0.0012), frost, (0, FRONT_Y - 0.0002, z - sh / 2 - 0.0125)))

# ---- the shell: teal, a frosted belly, vents down both sides, a handle on top, ports on the right
pieces.append(loft('shell', bondi))
pieces.append(loft('belly', frost, math.pi, math.pi * 2, push=0.0012))
for side in (1, -1):  # neat rows of vent holes on the teal above the belly, each sunk along the surface
    for f in (0.18, 0.32, 0.46, 0.6):
        lift = f ** (1 / SHELL['square'])  # the angle's sine that puts the hole at this share of the way up
        a = math.asin(lift) if side > 0 else math.pi - math.asin(lift)
        for col in range(8):
            t = 0.26 + col * 0.055
            p = shell_point(t, a)
            n = (shell_point(t, a + 0.01) - p).cross(shell_point(t + 0.01, a) - p).normalized()
            if n.x * side < 0:
                n = -n
            vent = block('vent', (0.004, 0.0034, 0.0034), ink, p - n * 0.0013)
            vent.rotation_mode = 'QUATERNION'
            vent.rotation_quaternion = Vector((1, 0, 0)).rotation_difference(n)
            pieces.append(vent)
top = shell_point(0.42, math.pi / 2)
pieces.append(block('handle', (0.052, 0.014, 0.004), ink, top - Vector((0, 0, 0.0012))))
pieces.append(block('grip', (0.046, 0.003, 0.0045), bondi, top + Vector((0, 0.004, -0.0006))))
for i in range(3):
    p = shell_point(0.2 + i * 0.05, 0.0) - Vector((0.0009, 0, 0))
    pieces.append(block('port%d' % i, (0.003, 0.008 - i * 0.0015, 0.005), ink, p - Vector((0, 0, 0.03))))

# ---- the keyboard: frosted, a teal rim, separate dark keys
pieces.append(block('board', (0.13, 0.044, 0.007), frost, (-0.008, KEYBOARD_Y, 0.0055)))
pieces.append(block('rim', (0.134, 0.048, 0.004), bondi, (-0.008, KEYBOARD_Y, 0.002)))
pieces.append(block('feet', (0.12, 0.006, 0.004), bondi, (-0.008, KEYBOARD_Y + 0.019, 0.002)))
for r in range(4):
    y = KEYBOARD_Y + 0.0145 - r * 0.0098
    if r < 3:
        for c in range(12):
            pieces.append(block('key', (0.0082, 0.0078, 0.0032), ink, (-0.008 + (c - 5.5) * 0.0099, y, 0.0099)))
    else:
        pieces.append(block('space', (0.05, 0.0078, 0.0032), ink, (-0.008, y, 0.0099)))
        for c in (-4.5, -3.5, 3.5, 4.5):
            pieces.append(block('key', (0.0082, 0.0078, 0.0032), ink, (-0.008 + c * 0.0099, y, 0.0099)))

# ---- the puck mouse, and the cables
mouse_at = Vector((0.082, KEYBOARD_Y - 0.004, 0))
mouse = lathe('mouse', [(0, 0), (0.0155, 0), (0.016, 0.0035), (0.0125, 0.0095), (0, 0.0115)], 24, bondi)
mouse.location = mouse_at
pieces.append(mouse)
pieces.append(block('button', (0.014, 0.008, 0.002), frost, mouse_at + Vector((0, -0.007, 0.0098))))
pieces.append(block('split', (0.016, 0.0006, 0.0012), ink, mouse_at + Vector((0, -0.0028, 0.0108))))
pieces += cable('kcable', [(0.045, KEYBOARD_Y + 0.023, 0.003), (0.06, FRONT_Y - 0.008, 0.0015),
                           (0.086, FRONT_Y + 0.004, 0.0015), (0.084, FRONT_Y + 0.03, 0.008)], 0.0011, frost)
pieces += cable('mcable', [mouse_at + Vector((0, 0.0155, 0.003)), (0.08, FRONT_Y - 0.014, 0.0015),
                           (0.063, FRONT_Y - 0.009, 0.0015)], 0.0009, frost)

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
