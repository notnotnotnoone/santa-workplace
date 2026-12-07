"""
tools/models/ink-quill.py: the letter's ink pot and feather quill, a Decoration. Daniel-owned.
The approved preview's pair at its real size (the preview drew the letter SCALE times its own units, which the tables
below keep): a squat ink pot with a brass collar round its neck, and a white feather quill lying across the letter, its
inked nib by the pot, its feather lifting off the paper toward the tip. In the letter's frame: the origin is the middle
of the letter's sheet (the desk draws the sheet, core/desk3d/paper.js), and the pot stands on the desk just off its
right edge.
Made by tools/models.mjs (npm run models -- ink-quill) into core/desk3d/models/ink-quill.js.
"""
import bisect
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from mathutils import Matrix, Vector  # noqa: E402

SCALE = 1.8  # the preview's numbers below are drawn this much bigger

# The preview's numbers (stand-ins.js LETTER), in three.js's axes (y up, z toward the Seat; here (x, -z, y)).
POT_AT = (0.106, -0.036)  # (x, z)
POT = [(0, 0), (0.024, 0), (0.0272, 0.014), (0.019, 0.03), (0.0115, 0.0335), (0.0115, 0.04), (0.0138, 0.0412),
       (0.0138, 0.0442), (0.0092, 0.0442), (0.0092, 0.037), (0, 0.037)]
POT_ROUND = [0, 0.004, 0.012, 0.006, 0.002, 0.0015, 0.0011, 0.0011, 0.0009, 0.0015, 0]
COLLAR = {'y': 0.0335, 'radius': 0.0122, 'tube': 0.0024}
QUILL = {
    # nib (by the pot) .. feather tip, lifting off the paper toward the tip
    'path': [(0.069, 0.0036, -0.025), (0.034, 0.0049, -0.002), (-0.012, 0.0095, 0.029), (-0.06, 0.029, 0.063)],
    'shaft': 0.0018,
    'vane_from': 0.16,   # the vane starts this far along the quill (the bare end is the nib's)
    'vane_width': 0.02,  # its widest, on the broad side
    'narrow_side': 0.55, # the other side, as a fraction of the broad one
    'thick': 0.0017,
    'cup': 0.005,        # how far the vane's edges droop
    'tilt': 0.35,        # the vane turned about the shaft, its far edge up, so it shows more of itself to the Seat
}
NIB = {'length': 0.012, 'width': 1.05, 'into': 0.005}  # a cone, as wide as the shaft times `width`, pushed `into` the pot's way

POT_SEGMENTS = 28
COLLAR_SIZE = (28, 6)  # segments round the ring, sides round its tube
SHAFT = (6, 24)        # sides round the shaft, rings along it
VANE = (12, 28)        # sides round the vane, rings along it (evenly, so its notches show)
UP = Vector((0, 1, 0))


def blender(v):
    """A point or direction in three.js's axes, in Blender's."""
    return Vector((v[0], -v[2], v[1]))


class Curve:
    """
    three.js's CatmullRomCurve3 (centripetal) through `points`: point(t), and point_at(u) / tangent_at(u), where u
    runs evenly along its length (three.js's getPointAt / getTangentAt, from 200 measured steps).
    """

    def __init__(self, points):
        self.points = [Vector(p) for p in points]
        self.lengths = [0.0]
        last = self.point(0)
        for k in range(1, 201):
            now = self.point(k / 200)
            self.lengths.append(self.lengths[-1] + (now - last).length)
            last = now

    def point(self, t):
        p, n = self.points, len(self.points)
        x = (n - 1) * t
        i = min(int(math.floor(x)), n - 2)
        w = x - i
        p0 = p[i - 1] if i > 0 else 2 * p[0] - p[1]
        p3 = p[i + 2] if i + 2 < n else 2 * p[n - 1] - p[n - 2]
        p1, p2 = p[i], p[i + 1]
        dt1 = (p1 - p2).length_squared ** 0.25
        dt1 = dt1 if dt1 >= 1e-4 else 1.0
        dt0 = (p0 - p1).length_squared ** 0.25
        dt0 = dt0 if dt0 >= 1e-4 else dt1
        dt2 = (p2 - p3).length_squared ** 0.25
        dt2 = dt2 if dt2 >= 1e-4 else dt1
        out = Vector()
        for a in range(3):
            x0, x1, x2, x3 = p0[a], p1[a], p2[a], p3[a]
            t1 = ((x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1) * dt1
            t2 = ((x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2) * dt1
            c2 = -3 * x1 + 3 * x2 - 2 * t1 - t2
            c3 = 2 * x1 - 2 * x2 + t1 + t2
            out[a] = x1 + t1 * w + c2 * w * w + c3 * w * w * w
        return out

    def t_at(self, u):
        target = u * self.lengths[-1]
        i = max(0, min(len(self.lengths) - 2, bisect.bisect_right(self.lengths, target) - 1))
        before, after = self.lengths[i], self.lengths[i + 1]
        return (i + (target - before) / (after - before)) / (len(self.lengths) - 1)

    def point_at(self, u):
        return self.point(self.t_at(u))

    def tangent_at(self, u):
        t = self.t_at(u)
        return (self.point(min(1, t + 1e-4)) - self.point(max(0, t - 1e-4))).normalized()


def shaft(name, curve, radius, material):
    """A thin tube along the curve (three.js's TubeGeometry): a lathe's rings, each moved round a point of the curve."""
    sides, rings = SHAFT
    obj = lathe(name, [(1, k) for k in range(rings)], sides, material)
    verts = obj.data.vertices
    for k in range(rings):
        u = k / (rings - 1)
        centre, tangent = curve.point_at(u), curve.tangent_at(u)
        across = UP.cross(tangent).normalized()
        over = tangent.cross(across)  # (across, over, tangent) turn as the lathe's (x, y, z) do
        for j in range(sides):
            a = 2 * math.pi * j / sides
            verts[k * sides + j].co = blender(centre + radius * (math.cos(a) * across + math.sin(a) * over))
    obj.data.update()
    return obj


def nib(name, curve, q, material):
    """The inked nib: a cone at the quill's end, pointing on toward the pot."""
    length, radius = NIB['length'] * SCALE, q['shaft'] * NIB['width']
    obj = lathe(name, [(0, -length / 2), (radius, -length / 2), (0, length / 2)], 8, material)
    into = -curve.tangent_at(0)
    obj.data.transform(Vector((0, 0, 1)).rotation_difference(blender(into)).to_matrix().to_4x4())
    obj.location = blender(curve.point_at(0) + into * NIB['into'] * SCALE)
    return obj


def vane(name, curve, q, material):
    """
    The feather (stand-ins.js quill()): a ball stretched along the shaft from q['vane_from'] to the tip, broad on the
    far side and narrower on the near one, with notches, cupped (its edges droop) and turned up toward the Seat.
    Made from a lathed ball, each point moved: its height along the ball is how far along the vane, its x across it,
    its -y through it (so the ball's outside stays the vane's outside).
    """
    sides, rings = VANE
    profile = [(math.sqrt(max(0.0, 1 - z * z)), z) for z in (-1 + 2 * k / (rings - 1) for k in range(rings))]
    obj = lathe(name, profile, sides, material)

    def notch(s, centre):
        return max(0.0, 1 - abs(s - centre) / 0.035)

    for v in obj.data.vertices:
        sx, sz, sy = v.co.x, -v.co.y, v.co.z
        s = (sy + 1) / 2  # 0 at the vane's start .. 1 at its tip
        shape = math.sin(math.pi * s ** 0.68) ** 0.62
        broad = sx > 0
        width = q['vane_width'] * shape * (1 if broad else q['narrow_side'])
        width *= 1 - 0.32 * (notch(s, 0.42) + notch(s, 0.66) if broad else notch(s, 0.55))
        across = sx * width
        u = min(1.0, q['vane_from'] + (1 - q['vane_from']) * s)
        tangent, at = curve.tangent_at(u), curve.point_at(u)
        side = tangent.cross(UP).normalized()  # across the shaft, level; +side is the far (broad) edge
        side = Matrix.Rotation(q['tilt'], 3, tangent) @ side
        if side.y < 0:  # whichever way lifts the far edge
            side = Matrix.Rotation(-2 * q['tilt'], 3, tangent) @ side
        lift = side.cross(tangent).normalized()
        if lift.y < 0:
            lift = -lift
        drop = q['cup'] * (abs(across) / q['vane_width']) ** 2
        v.co = blender(at + side * across + lift * (sz * q['thick'] * shape - drop))
    obj.data.update()
    obj.data.set_sharp_from_angle(angle=1.2)  # a crisp edge all round
    return obj


reset()
ink, brass, white = mat('ink'), mat('brass'), mat('quill')

pot = lathe('pot', fillet(POT, POT_ROUND, 2), POT_SEGMENTS, ink)
collar = torus('collar', COLLAR['radius'], COLLAR['tube'], brass, segments=COLLAR_SIZE[0], sides=COLLAR_SIZE[1])
collar.location.z = COLLAR['y']
for piece in (pot, collar):  # to the pot's place, drawn SCALE bigger
    piece.location = (piece.location + Vector((POT_AT[0], -POT_AT[1], 0))) * SCALE
    piece.scale = (SCALE, SCALE, SCALE)

q = dict(QUILL, **{k: QUILL[k] * SCALE for k in ('shaft', 'vane_width', 'thick', 'cup')})
curve = Curve([Vector(p) * SCALE for p in QUILL['path']])
pieces = [pot, collar, shaft('shaft', curve, q['shaft'], white), nib('nib', curve, q, ink), vane('vane', curve, q, white)]

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
