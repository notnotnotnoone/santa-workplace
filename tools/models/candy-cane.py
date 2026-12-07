"""
tools/models/candy-cane.py: a candy cane, part of the busy desk's clutter (a Decoration).
A white cane lying on its side with red stripes spiralling round it (a broad stripe and a thin one, over and over), its
hook curling toward the Seat, both ends rounded. The stripes are geometry (no textures): the tube is built along the
stripes' spirals, so each stripe is its own run of faces. The approved preview's cane at its real size: a 0.13 m
straight, a hook of radius 0.019, 0.0072 thick; about 0.159 m long, 0.052 m deep, 0.0144 m tall.
Origin: as in the preview, the middle of the straight part (the hook makes the model longer on +X), standing on z = 0;
the hook curls toward -Y (the Seat).
Materials: 'snow' (the cane) and 'red' (its stripes). Nothing to recolour.
Options: none.
Made by tools/models.mjs (npm run models -- candy-cane) into core/desk3d/models/candy-cane.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from common import _piece  # noqa: E402  (a smooth-shaded object from raw geometry, with exact normals)

CANE = {'straight': 0.13, 'hook': 0.019, 'arc': 1.1 * math.pi, 'r': 0.0072}
PITCH = 0.03      # how far along the cane a stripe moves in one turn round it (m): the preview's
STRIPES = 3       # broad stripes round the cane (the preview's texture had 4; a little bolder here)
# Across one stripe's repeat: where each band starts (as a share of the repeat) and its colour.
BANDS = [(0.0, 'red'), (26 / 64, 'snow'), (40 / 64, 'red'), (48 / 64, 'snow')]
SIDES = 10        # round the tube

R, HOOK = CANE['r'], CANE['hook']
LENGTH = CANE['straight'] + HOOK * CANE['arc']  # along the middle line
CAP = math.pi / 2 * R                            # each rounded end, measured over its surface


def middle(s):
    """The middle line at s (0..LENGTH, m) and its direction, in Blender space: the straight along +X, then the hook."""
    if s <= CANE['straight']:
        return Vector((s - CANE['straight'] / 2, 0, R)), Vector((1, 0, 0))
    th = -math.pi / 2 + (s - CANE['straight']) / HOOK
    return (Vector((CANE['straight'] / 2 + HOOK * math.cos(th), -(HOOK + HOOK * math.sin(th)), R)),
            Vector((-math.sin(th), -math.cos(th), 0)))


def surface(s, theta):
    """The point at s (-CAP..LENGTH + CAP) and angle theta round the cane, and its normal. Past either end, s runs over
    the rounded cap, from its rim to its tip."""
    over = max(-s, s - LENGTH, 0.0)
    at, ahead = middle(min(max(s, 0.0), LENGTH))
    side = ahead.cross(Vector((0, 0, 1))).normalized()
    radial = side * math.cos(theta) + Vector((0, 0, 1)) * math.sin(theta)
    a = min(over / R, math.pi / 2)
    normal = radial * math.cos(a) + (ahead if s > 0 else -ahead) * math.sin(a)
    return at + normal * R, normal


def row_s(phi, theta):
    """Where along the cane (s) the spiral line phi (in stripe repeats) passes angle theta."""
    return PITCH * (phi / STRIPES - theta / (2 * math.pi))


# The spiral lines that bound (and split) the bands, enough to cover the cane from tip to tip at every angle.
first = math.floor(STRIPES * -CAP / PITCH) - 1
last = math.ceil(STRIPES * ((LENGTH + CAP) / PITCH + 1)) + 1
rows = [(k + start, colour) for k in range(first, last) for start, colour in BANDS]

reset()
built = {}
for name in ('snow', 'red'):
    built[name] = {'verts': [], 'normals': [], 'faces': [], 'index': {}}


def vertex(store, phi, j):
    theta = 2 * math.pi * j / SIDES
    s = min(max(row_s(phi, theta), -CAP), LENGTH + CAP)
    point, normal = surface(s, theta)
    key = (round(point.x, 7), round(point.y, 7), round(point.z, 7))  # (the seam, and every row pinched at a tip)
    if key not in store['index']:
        store['index'][key] = len(store['verts'])
        store['verts'].append(point)
        store['normals'].append(normal)
    return store['index'][key]


for (phi, colour), (phi2, _) in zip(rows, rows[1:]):
    store = built[colour]
    for j in range(SIDES):
        quad = [vertex(store, phi, j), vertex(store, phi, j + 1), vertex(store, phi2, j + 1), vertex(store, phi2, j)]
        corners = list(dict.fromkeys(quad))
        if len(corners) >= 3:
            store['faces'].append(tuple(corners))

pieces = []
for name, store in built.items():
    # Winding: round the cane by theta, then along it: outward when (round, along) turns like (x, y) seen from outside.
    faces = [f[::-1] for f in store['faces']]
    pieces.append(_piece(name, store['verts'], faces, mat(name), store['normals']))

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
