"""
tools/models/tree.py: the miniature Christmas tree, a Decoration. Daniel-owned.
The approved preview's tree, unchanged (a miniature, so at the preview's own size): 0.33 m tall, three chunky pine tiers
with rolled, scalloped hems, ten red and gold baubles nestled into the lobe tips, a puffy gold star on top, standing in a
timber pot. Made by tools/models.mjs (npm run models -- tree) into core/desk3d/models/tree.js.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from mathutils import Matrix, Vector  # noqa: E402

# The preview's numbers (stand-ins.js TREE): profiles are (r, height); round[i] rounds point i.
POT = [(0, 0.003), (0.037, 0), (0.045, 0.05), (0.055, 0.051), (0.056, 0.069), (0.047, 0.071), (0.045, 0.062),
       (0, 0.062)]
POT_ROUND = [0, 0.006, 0.003, 0.004, 0.005, 0.004, 0.002, 0]
TRUNK = {'r': 0.013, 'y': (0.055, 0.1)}  # tapering to 0.85 r at the top, hidden under the tiers
TIERS = [  # bottom up: hem radius, height, hem height, lobes, and which lobes carry a bauble
    {'r': 0.125, 'h': 0.12, 'y': 0.085, 'lobes': 7, 'phase': math.pi, 'baubles': [-2, -1, 0, 1]},
    {'r': 0.097, 'h': 0.105, 'y': 0.152, 'lobes': 6, 'phase': 0, 'baubles': [-1, 0, 1]},
    {'r': 0.07, 'h': 0.09, 'y': 0.21, 'lobes': 5, 'phase': 0, 'baubles': [-1, 0, 1]},
]
STAR = {'y': 0.297, 'outer': 0.028, 'inner': 0.0135, 'depth': 0.006, 'bevel': 0.0045, 'size': 0.85 * 0.0045}
BAUBLE = 0.0105

# How finely: round the pot, segments per lobe (even, so a vertex sits on each lobe's tip and in each notch), points up
# each tier's cone, and rings in a bauble.
POT_SEGMENTS = 24
PER_LOBE = 6
CONE = 8
BAUBLE_SEGMENTS = (10, 6)


def tier(name, spec, material):
    """
    One chunky tier (stand-ins.js tier()): a fat cone with a rolled hem, the hem scalloped into spec['lobes'] lobes that
    dip a little at their tips. The preview measured the lobes' angle phi as three.js does, atan2(x, z) with z toward
    the Seat: here that is atan2(x, -y).
    """
    R, H, y0, n, phase = spec['r'], spec['h'], spec['y'], spec['lobes'], spec['phase']
    roll = spec.get('roll', 0.012)
    amp, droop, fat = spec.get('amp', 0.13), spec.get('droop', 0.007), spec.get('fat', 0.72)
    points = [(0, y0 + roll * 1.8), (R - roll, y0), (R, y0 + roll)]
    for k in range(1, CONE + 1):
        u = 0.1 + 0.9 * k / CONE
        points.append((R * (1 - u) ** fat, y0 + roll + (H - roll) * u))
    obj = lathe(name, fillet(points, [0, roll * 0.8, roll * 0.8], 3), n * PER_LOBE, material)
    # Turn the rings so a vertex sits in each notch, where the scallop creases (lathe() starts at phi = pi / 2).
    obj.data.transform(Matrix.Rotation((math.pi - phase) / n - math.pi / 2, 4, 'Z'))
    for v in obj.data.vertices:
        x, y, z = v.co
        if math.hypot(x, y) < 1e-7:
            continue
        phi = math.atan2(x, -y)
        w = max(0.0, min(1.0, 1 - (z - y0) / (0.5 * H))) ** 1.4
        lobe = abs(math.cos((n * phi + phase) / 2))  # 1 at a lobe's tip, 0 in the notch between two
        grow = 1 + amp * (lobe - 0.45) * w
        v.co = (x * grow, y * grow, z - droop * lobe * w)
    obj.data.update()
    return obj


def bauble(name, at, material):
    """A small ball at `at`: a lathed circle."""
    segments, rings = BAUBLE_SEGMENTS
    profile = [(BAUBLE * math.cos(a), BAUBLE * math.sin(a))
               for a in (-math.pi / 2 + math.pi * k / rings for k in range(rings + 1))]
    profile[0], profile[-1] = (0, -BAUBLE), (0, BAUBLE)
    obj = lathe(name, profile, segments, material)
    obj.location = at
    return obj


def star(name, s, material):
    """
    The puffy star (stand-ins.js starGeometry: a five-pointed star extruded s['depth'] deep, its edges rounded by a
    bevel s['bevel'] thick and s['size'] wide, as three.js's ExtrudeGeometry does it), standing upright facing the Seat,
    centred on its middle. Made from a lathe with one segment per point of the star, then each ring moved onto the
    star's outline grown by that ring's share of the bevel.
    """
    outline = []
    for i in range(10):
        r = s['inner'] if i % 2 else s['outer']
        a = math.pi / 2 + i * math.pi / 5
        outline.append(Vector((math.cos(a) * r, math.sin(a) * r)))
    # Where each corner moves as the outline grows by 1: where the two grown edges meet, at most sqrt(2) away (three.js
    # caps it there, so the points stay blunt).
    def outward(d):  # the outline runs anticlockwise, so its outside is on the right of each edge
        return Vector((d.y, -d.x)).normalized()

    grow = []
    for i, p in enumerate(outline):
        n1, n2 = outward(p - outline[i - 1]), outward(outline[(i + 1) % 10] - p)
        m = (n1 + n2) / (1 + n1.dot(n2))
        grow.append(m if m.length_squared <= 2 else m * math.sqrt(2 / m.length_squared))
    steps = 4
    rings = [(s['size'] * math.sin(t * math.pi / 2), -s['bevel'] * math.cos(t * math.pi / 2))
             for t in (b / steps for b in range(steps + 1))]
    rings += [(size, s['depth'] - z) for size, z in reversed(rings)]  # the back: the front's rings mirrored
    profile = [(0, -s['bevel'])] + [(1 + size, z) for size, z in rings] + [(0, s['depth'] + s['bevel'])]
    obj = lathe(name, profile, 10, material)
    verts = obj.data.vertices
    k = 1  # the first ring's first vertex (the front's middle comes first)
    for size, z in rings:
        for i in range(10):
            p = outline[i] + grow[i] * size
            verts[k + i].co = (p.x, p.y, z)
        k += 10
    obj.data.update()
    # Centred on its middle (three.js's geometry.center()), then stood up: its depth faces the Seat.
    lo = Vector([min(v.co[a] for v in verts) for a in range(3)])
    hi = Vector([max(v.co[a] for v in verts) for a in range(3)])
    obj.data.transform(Matrix.Translation(-(lo + hi) / 2))
    obj.data.set_sharp_from_angle(angle=0.9)  # puffy faces, crisp points
    obj.matrix_world = Matrix.Translation((0, 0, s['y'])) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    return obj


reset()
timber, pine, red, gold = mat('timber'), mat('pine'), mat('red'), mat('gold')

pot_outline = fillet(POT, POT_ROUND, 2)
pieces = [lathe('pot', pot_outline, POT_SEGMENTS, timber),
          lathe('trunk', [(TRUNK['r'], TRUNK['y'][0]), (0.85 * TRUNK['r'], TRUNK['y'][1])], 12, timber)]
count = 0
for index, spec in enumerate(TIERS):
    pieces.append(tier('tier%d' % index, spec, pine))
    for m in spec['baubles']:  # nestled into a lobe's rolled tip, half sunk in; red and gold by turns
        phi = (2 * math.pi * m - spec['phase']) / spec['lobes']
        r = spec['r'] * (1 + spec.get('amp', 0.13) * 0.55) - BAUBLE * 0.3
        y = spec['y'] - spec.get('droop', 0.007) + 0.009
        pieces.append(bauble('bauble%d' % count, (math.sin(phi) * r, -math.cos(phi) * r, y), gold if count % 2 else red))
        count += 1
pieces.append(star('star', STAR, gold))

# Rounding the pot's foot lifts it a hair off the corner it rounds: lower everything so the tree stands on z = 0.
for piece in pieces:
    piece.location.z -= min(z for r, z in pot_outline)

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
