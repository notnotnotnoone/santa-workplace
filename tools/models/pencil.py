"""
tools/models/pencil.py: a pencil, part of the busy desk's clutter (a Decoration).
A chunky hexagonal pencil (softly rounded edges) lying on one of its flat faces: a painted barrel, a sharpened wooden
tip with a dark lead point at +X, a crimped brass ferrule and a rounded red eraser at -X. The approved preview's pencil
at its real size: a 0.15 m barrel 0.0124 across its corners; 0.197 m from eraser to point. Centred on the barrel's
middle, lying along X, standing on z = 0 (the barrel's bottom face; the ferrule and eraser dip a hair under it, as in
the preview).
Materials: 'bulbGold' is the barrel and is recolourable (the wiring swaps it for opts.colour: 'bulbGold', 'giftGreen');
'letter' (the wood, and the lead: the same colour baked dark into its vertex shading), 'brass' (the ferrule), 'giftRed'
(the eraser).
Options: colour: swap the 'bulbGold' material.
Made by tools/models.mjs (npm run models -- pencil) into core/desk3d/models/pencil.js.
"""
import math
import os
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from common import _piece  # noqa: E402  (a smooth-shaded object from raw geometry, with exact normals)

P = {'length': 0.15, 'r': 0.0062, 'tip': 0.02, 'ferrule': 0.01, 'eraser': 0.009}  # the preview's
EDGE = 0.0013            # the barrel's corners are rounded to this radius
LEAD = {'r': 0.34, 'length': 0.34, 'tone': 0.07}  # its point's radius and length (shares of the barrel's and tip's)
FLAT = P['r'] * math.cos(math.pi / 6)  # the barrel's half-height lying on a face (its centre's height)
FERRULE_R = P['r'] * 1.02
ERASER_R = P['r'] * 0.95
ROUND_SEGMENTS = 16


def move(obj, matrix):
    obj.data.transform(matrix)
    obj.data.update()


def shade(obj, tone):
    """Gives every vertex of a piece a tone, multiplied into its baked shading (1: as baked, lower: darker)."""
    attr = obj.data.attributes.new('tone', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', [tone] * len(obj.data.vertices))


def apply_tones(parts):
    """Multiplies each part's baked shading by its vertices' tones, then drops the tones."""
    for part in parts:
        mesh = part.data
        tone = mesh.attributes.get('tone')
        if tone is None:
            continue
        tones = [0.0] * len(mesh.vertices)
        tone.data.foreach_get('value', tones)
        colour = mesh.color_attributes['Color']
        rgba = [0.0] * (4 * len(mesh.vertices))
        colour.data.foreach_get('color', rgba)
        for i, t in enumerate(tones):
            for c in range(3):
                rgba[4 * i + c] *= t
        colour.data.foreach_set('color', rgba)
        mesh.attributes.remove(mesh.attributes['tone'])
        mesh.color_attributes.active_color = mesh.color_attributes['Color']


def barrel(material):
    """The hexagonal barrel along X (from -length/2 to +length/2), a flat face down, its corners rounded; capped."""
    inset = (P['r'] - EDGE / math.cos(math.pi / 6))  # each corner's rounding centre, from the axis
    ring = []  # (y, z) round the cross-section, with its normal
    for k in range(6):
        corner = math.pi / 3 * k
        for a in (corner - math.pi / 6, corner, corner + math.pi / 6):
            n = Vector((0, math.cos(a), math.sin(a)))
            ring.append((Vector((0, inset * math.cos(corner), inset * math.sin(corner))) + n * EDGE, n))
    verts, normals, faces = [], [], []
    count = len(ring)
    for x in (-P['length'] / 2, P['length'] / 2):
        for p, n in ring:
            verts.append(p + Vector((x, 0, 0)))
            normals.append(n)
    for k in range(count):
        k2 = (k + 1) % count
        faces.append((k, k2, count + k2, count + k))
    for end, x in ((0, -1), (1, 1)):  # the flat ends (hidden in the ferrule and the wood)
        centre = len(verts)
        verts.append(Vector((x * P['length'] / 2, 0, 0)))
        normals.append(Vector((x, 0, 0)))
        for k in range(count):
            tri = (end * count + k, end * count + (k + 1) % count, centre)
            faces.append(tri if x > 0 else tri[::-1])
    return _piece('barrel', verts, faces, material, normals)


reset()
paint, wood, brass, rubber = mat('bulbGold'), mat('letter'), mat('brass'), mat('giftRed')
along_x = Matrix.Rotation(math.pi / 2, 4, 'Y')  # a lathe round Z laid along +X
half = P['length'] / 2

# The sharpened wood: from just inside the barrel's end out to the lead, and the lead to its point.
lead_r, lead_len = P['r'] * LEAD['r'], P['tip'] * LEAD['length']
cone = lathe('wood', [(0, -0.001), (FLAT * 0.99, -0.001), (FLAT * 0.97, 0.0015), (lead_r * 1.02, P['tip'] - lead_len)],
             ROUND_SEGMENTS, wood)
point = lathe('lead', [(lead_r, P['tip'] - lead_len - 0.0005), (lead_r * 0.5, P['tip'] - lead_len * 0.4),
                       (0.0004, P['tip'] - 0.0002), (0, P['tip'])], ROUND_SEGMENTS, wood)
for piece in (cone, point):
    move(piece, Matrix.Translation((half, 0, 0)) @ along_x)

# The ferrule (two crimped grooves) and the eraser, along -X.
f, g = FERRULE_R, FERRULE_R * 0.93
ferrule = lathe('ferrule', fillet(
    [(0, -0.002), (f, -0.002), (f, 0.0025), (g, 0.003), (f, 0.0035), (f, 0.0065), (g, 0.007), (f, 0.0075), (f, P['ferrule']),
     (ERASER_R * 0.9, P['ferrule'])], [0, 0.0005, 0, 0, 0, 0, 0, 0, 0.0006, 0], 1), ROUND_SEGMENTS, brass)
e = ERASER_R
eraser = lathe('eraser', fillet([(e * 0.9, P['ferrule'] - 0.001), (e, P['ferrule'] - 0.001), (e, P['ferrule'] + P['eraser']),
                                 (0, P['ferrule'] + P['eraser'] + 0.002)], [0, 0, 0.0045, 0], 4), ROUND_SEGMENTS, rubber)
for piece in (ferrule, eraser):
    move(piece, Matrix.Translation((-half, 0, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Y'))

pieces = [barrel(paint), cone, point, ferrule, eraser]
for piece in pieces:
    move(piece, Matrix.Translation((0, 0, FLAT)))  # lying on a flat face
    shade(piece, LEAD['tone'] if piece is point else 1.0)

parts = merge_by_material(pieces)
bake_ao(parts, distance=0.02)
apply_tones(parts)
export_glb(output_path())
