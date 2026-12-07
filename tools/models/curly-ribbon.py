"""
tools/models/curly-ribbon.py: a length of curly ribbon, part of the busy desk's clutter (a Decoration).
A ribbon trailing off a spool: it lies flat for a few centimetres, meandering, then twists up into a loose corkscrew
that tightens toward its end, like ribbon curled with scissors. The approved preview's ribbon at its real size: 0.26 m
long along +X, 0.011 m wide, curls 0.012 m round; given a real thickness here (1.2 mm, softly rounded edges) so it reads
from both sides with the desk's one-sided materials.
Origin: as in the preview, at the ribbon's START (where it leaves the spool), not its middle: it runs along +X from
there, standing on z = 0. Front faces -Y (the Seat).
Material: 'giftGreen', recolourable (the wiring swaps it for opts.colour; the desk's one curly ribbon is 'giftGreen').
Options: colour: swap the 'giftGreen' material.
Made by tools/models.mjs (npm run models -- curly-ribbon) into core/desk3d/models/curly-ribbon.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from common import _piece  # noqa: E402  (a smooth-shaded object from raw geometry)

# The preview's curl (three.js numbers): length, width, curl radius, turns, the flat lead, the sideways meander.
CURL = {'length': 0.26, 'width': 0.011, 'radius': 0.012, 'turns': 6.5, 'lead': 0.045, 'meander': 0.03}
THICK = 0.0012   # the ribbon's thickness (m)
SAMPLES = 124    # along the ribbon (about 16 a turn)
ACROSS = 6       # points round its flattened cross-section


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def centre(t):
    """The ribbon's middle line at t (0..1) and its across direction, in Blender space (z up, -y toward the Seat)."""
    c = CURL
    lead = c['lead'] / c['length']
    opened = smooth(0, lead * 1.6, t)
    r = c['radius'] * opened * (1 - 0.3 * t)
    phi = 2 * math.pi * c['turns'] * max(0.0, (t - lead) / (1 - lead))
    x = t * c['length']
    up = THICK / 2 + r - r * math.cos(phi)                      # resting on the desk between curls
    toward = c['meander'] * math.sin(t * math.pi * 1.3) + r * math.sin(phi)  # three.js z: toward the Seat
    across = Vector((opened, -(1 - opened), 0)).normalized()  # flat across at first, then along the curl's axis
    return Vector((x, -toward, up)), across


reset()
points = [centre(i / SAMPLES) for i in range(SAMPLES + 1)]
verts, normals, faces = [], [], []
for i, (p, across) in enumerate(points):
    ahead = points[min(i + 1, SAMPLES)][0] - points[max(i - 1, 0)][0]
    tangent = ahead.normalized()
    side = (across - tangent * across.dot(tangent)).normalized()
    face = tangent.cross(side).normalized()  # the ribbon's face normal
    for k in range(ACROSS):
        a = 2 * math.pi * k / ACROSS
        verts.append(p + side * (CURL['width'] / 2 * math.cos(a)) + face * (THICK / 2 * math.sin(a)))
        # The normal of the flattened ellipse there (mostly the face's, rounding over at the edges).
        normals.append((side * (math.cos(a) / CURL['width']) + face * (math.sin(a) / THICK)).normalized())
    if i:
        base, prev = i * ACROSS, (i - 1) * ACROSS
        for k in range(ACROSS):
            k2 = (k + 1) % ACROSS
            faces.append((prev + k, prev + k2, base + k2, base + k))
# Close both ends (flat caps; they are a ribbon's cut ends).
for start, flip in ((0, True), (SAMPLES * ACROSS, False)):
    centre_index = len(verts)
    verts.append(sum((verts[start + k] for k in range(ACROSS)), Vector()) / ACROSS)
    end_normal = (points[0][0] - points[1][0]) if flip else (points[-1][0] - points[-2][0])
    normals.append(end_normal.normalized())
    for k in range(ACROSS):
        tri = (start + k, start + (k + 1) % ACROSS, centre_index)
        faces.append(tri[::-1] if flip else tri)  # the start's cap faces back, the end's ahead

# (side, face, tangent) is right-handed, so the sides' quads wind to face outward.
ribbon = _piece('ribbon', verts, faces, mat('giftGreen'), normals)

parts = merge_by_material([ribbon])
bake_ao(parts)
export_glb(output_path())
