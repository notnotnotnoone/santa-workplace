"""
tools/models/presents.py: the two piles of presents on the side Spots, a Decoration. Daniel-owned.
The approved preview's two towers at their real size (the preview drew them SCALE times its own units, which the tables
below keep): rounded boxes in red, cream and green, each wrapped in a gold ribbon cross, the uncovered ones topped with
a fat gold bow. Each pile is one root object, presents-0 and presents-1 (the desk picks one by its `variant`), with one
part per colour, and its shading baked on its own.
Made by tools/models.mjs (npm run models -- presents) into core/desk3d/models/presents.js.
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from mathutils import Matrix, Vector  # noqa: E402

SCALE = 1.6  # the preview's numbers below are drawn this much bigger

GIFT = {
    'proud': 0.0025,   # how far a ribbon band stands off its box
    'cross': 0.0004,   # the band along z stands this much further off, so the two bands never fight where they cross
    'band': 0.15,      # band width, as a fraction of the box's smaller side (at least band_min)
    'band_min': 0.016,
}

# The preview's piles (stand-ins.js PILES), bottom up, in their Spot's frame and three.js's axes (y up, z toward the
# Seat): size (w, h, d), at (x, z), turn, colour, bow size, and `on`: the box it sits on (else the desk).
PILES = [
    [
        {'size': (0.2, 0.135, 0.17), 'at': (-0.015, 0.012), 'turn': -0.2, 'colour': 'giftRed', 'bow': 0.021},
        {'size': (0.13, 0.1, 0.115), 'at': (-0.02, 0.005), 'turn': -0.5, 'colour': 'giftCream', 'bow': 0.018, 'on': 0},
        {'size': (0.09, 0.07, 0.085), 'at': (-0.016, 0.008), 'turn': 0.25, 'colour': 'giftGreen', 'bow': 0.014, 'on': 1},
        {'size': (0.1, 0.16, 0.1), 'at': (0.088, 0.088), 'turn': 0.25, 'colour': 'giftGreen', 'bow': 0.016},
    ],
    [
        {'size': (0.2, 0.135, 0.17), 'at': (0.015, 0.012), 'turn': 0.2, 'colour': 'giftGreen', 'bow': 0.021},
        {'size': (0.13, 0.1, 0.115), 'at': (0.02, 0.005), 'turn': 0.5, 'colour': 'giftRed', 'bow': 0.018, 'on': 0},
        {'size': (0.09, 0.07, 0.085), 'at': (0.016, 0.008), 'turn': -0.25, 'colour': 'giftCream', 'bow': 0.014, 'on': 1},
        {'size': (0.1, 0.16, 0.1), 'at': (0.045, -0.125), 'turn': 0.2, 'colour': 'giftGreen', 'bow': 0.016},
    ],
]

LOOP = (12, 7)    # a bow's loop: segments round the ring, sides round its tube
TAIL = (8, 3)     # a tail: segments round it, steps round each rounded end
KNOT = (8, 5)     # the knot: segments and rings

# The preview built every piece in three.js's axes. Each piece here is built the same way in Blender's (a lathe stands
# on its Z, as three.js's stands on its y), so a transform M written in three.js's axes places it as AXES M AXES^-1.
AXES = Matrix.Rotation(math.pi / 2, 4, 'X')  # three.js's (x, y, z) is Blender's (x, -z, y)


def place(obj, m):
    """Puts `obj` (built in Blender's axes) where the three.js transform `m` puts its three.js twin, drawn SCALE bigger."""
    obj.matrix_world = Matrix.Scale(SCALE, 4) @ AXES @ m @ AXES.inverted()
    return obj


def move(x, y, z):
    return Matrix.Translation((x, y, z))


def turn(axis, angle):
    return Matrix.Rotation(angle, 4, axis)


def stretch(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


def band(name, size, r, width, along, material):
    """
    A ribbon band round a box of size (w, h, d) with corners rounded r, along x or z (stand-ins.js ribbonBand), as the
    preview made it: the outside of a box just bigger than the box, much thicker than the band (3.2 times its rounding),
    squeezed to the band's width, so it is flat across the middle and its edges roll softly down into the box. Built
    from a lathe (rings round its Z, one per point across the band), each ring moved onto the box's outline grown by
    that point's height; then stood round the box. Its underside never shows, so it rounds the bottom corners coarsely.
    """
    w, h, d = size
    p = GIFT['proud'] + (GIFT['cross'] if along == 'z' else 0)
    rr = r + p
    across = w if along == 'x' else d  # the side the band runs over (and down the ends of)
    ix, iy = across / 2 - r, h / 2 - r  # the box's outline: this rectangle, grown by its rounding
    outline = []  # anticlockwise: (corner, outward normal)
    for (cx, cy), start, steps in (((ix, iy), 0, 4), ((-ix, iy), 90, 4), ((-ix, -iy), 180, 1), ((ix, -iy), 270, 1)):
        for k in range(steps + 1):
            a = math.radians(start + 90 * k / steps)
            outline.append((cx, cy, math.cos(a), math.sin(a)))
    flat, roll = 0.1875 * width, 0.3125 * width  # the squeezed rounding: flat across the middle, then an ellipse
    angles = [math.radians(a) for a in (-45, -20, 0, 0, 20, 45)]  # round the ellipse, from one edge to the other
    obj = lathe(name, [(1, k) for k in range(len(angles))], len(outline), material)
    verts, normals = obj.data.vertices, []
    for k, a in enumerate(angles):
        side = -1 if k < len(angles) / 2 else 1
        t, depth = side * (flat + roll * abs(math.sin(a))), rr * (1 - math.cos(a))  # across, and below the top
        for j, (cx, cy, nx, ny) in enumerate(outline):
            verts[k * len(outline) + j].co = (cx + nx * (rr - depth), cy + ny * (rr - depth), t)
            normals.append(Vector((nx * roll * math.cos(a), ny * roll * math.cos(a), rr * math.sin(a))).normalized())
    # Stand it round the box (its x and y across the box and up it, its z along the box's other side), middle at h / 2,
    # then into Blender's axes for place().
    if along == 'x':
        stand = Matrix(((1, 0, 0, 0), (0, 1, 0, h / 2), (0, 0, 1, 0), (0, 0, 0, 1)))
    else:
        stand = Matrix(((0, 0, -1, 0), (0, 1, 0, h / 2), (1, 0, 0, 0), (0, 0, 0, 1)))
    obj.data.normals_split_custom_set_from_vertices(normals)  # exact, so the middle stays flat
    obj.data.transform(AXES @ stand)
    obj.data.update()
    return obj


def capsule(name, radius, length, material):
    """A capsule along its Z, centred: three.js's CapsuleGeometry(radius, length) stands along its y the same way."""
    segments, steps = TAIL
    profile = [(radius * math.cos(a), -length / 2 + radius * math.sin(a))
               for a in (-math.pi / 2 + math.pi / 2 * k / steps for k in range(steps + 1))]
    profile += [(r, -z) for r, z in reversed(profile)]
    profile[0], profile[-1] = (0, profile[0][1]), (0, profile[-1][1])
    return lathe(name, profile, segments, material)


def sphere(name, radius, material):
    segments, rings = KNOT
    profile = [(radius * math.cos(a), radius * math.sin(a))
               for a in (-math.pi / 2 + math.pi * k / rings for k in range(rings + 1))]
    profile[0], profile[-1] = (0, -radius), (0, radius)
    return lathe(name, profile, segments, material)


def bow(s, at, material):
    """
    A fat bow (stand-ins.js bow): two flattened loops, holes facing the Seat; a knot; and two short flat tails lying
    forward over the lid, splayed. s: the loop's size; `at`: the three.js transform of its middle, on the lid.
    """
    pieces = []
    for side in (-1, 1):
        loop = torus('loop', s, s * 0.42, material, segments=LOOP[0], sides=LOOP[1])
        loop.data.transform(AXES.inverted())  # the preview's loop stands in three.js's xy plane (made in Blender's)
        pieces.append(place(loop, at @ move(side * s * 1.05, s * 0.78, 0) @ turn('Z', side * 0.42) @
                            stretch(1.25, 0.82, 0.5)))
        tail = capsule('tail', s * 0.3, s * 1.3, material)
        pieces.append(place(tail, at @ move(side * s * 0.55, s * 0.2, s * 0.95) @ turn('Y', side * 0.6) @
                            turn('X', math.pi / 2 - 0.12) @ stretch(1, 1, 0.42)))
    knot = sphere('knot', s * 0.48, material)
    pieces.append(place(knot, at @ move(0, s * 0.42, 0) @ stretch(1, 0.85, 0.9)))
    return pieces


def gift(spec, base, with_bow, gold):
    """One present (stand-ins.js gift): a rounded box in its colour with a gold ribbon cross, and maybe a bow."""
    w, h, d = spec['size']
    r = min(0.016, min(w, h, d) * 0.13)
    width = max(GIFT['band_min'], min(w, d) * GIFT['band'])
    frame = move(spec['at'][0], base, spec['at'][1]) @ turn('Y', spec['turn'])
    pieces = [
        place(rounded_box('box', (w, d, h), r, mat(spec['colour']), segments=2), frame),
        place(band('band', (w, h, d), r, width, 'x', gold), frame),
        place(band('band', (w, h, d), r, width, 'z', gold), frame),
    ]
    if with_bow:
        pieces += bow(spec['bow'], frame @ move(0, h + GIFT['proud'], 0), gold)
    return pieces


def pile(index, specs, gold):
    """A pile, bottom up, joined into one object named presents-<index> (one part per colour)."""
    covered = {spec['on'] for spec in specs if 'on' in spec}
    tops, pieces = [], []
    for i, spec in enumerate(specs):
        base = tops[spec['on']] if 'on' in spec else 0
        pieces += gift(spec, base, i not in covered, gold)
        tops.append(base + spec['size'][1] + GIFT['proud'])
    parts = merge_by_material(pieces)
    first = parts[0]
    with bpy.context.temp_override(active_object=first, object=first, selected_objects=parts,
                                   selected_editable_objects=parts):
        bpy.ops.object.join()
    first.name = first.data.name = 'presents-%d' % index
    return first


reset()
gold = mat('gold')
for index, specs in enumerate(PILES):
    bake_ao([pile(index, specs, gold)])  # each pile on its own: built in the same place, they would shade each other
export_glb(output_path())
