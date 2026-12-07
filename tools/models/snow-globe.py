"""
tools/models/snow-globe.py: the snow globe, a Decoration. Daniel-owned.
The approved preview's globe at its real size (the preview drew it SCALE times its own units, which the tables below
keep): a turned timber base, a brass rim, a glass dome (radius 0.10 m) over a snow mound with a tiny pine on it,
0.217 m tall. The desk draws the drifting snow inside it (core/desk3d/decorations.js).
Made by tools/models.mjs (npm run models -- snow-globe) into core/desk3d/models/snow-globe.js.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from mathutils import Matrix  # noqa: E402

SCALE = 1.82  # the preview's numbers below are drawn this much bigger

# The preview's numbers (stand-ins.js GLOBE): profiles are (r, height); round[i] rounds point i.
BASE = [(0, 0), (0.061, 0), (0.062, 0.011), (0.052, 0.031), (0.049, 0.036), (0, 0.036)]
BASE_ROUND = [0, 0.004, 0.006, 0.008, 0.003, 0]
RIM = {'y': 0.0365, 'radius': 0.0475, 'tube': 0.0055}
GLASS = 0.055  # the radius; its centre sits where the sphere meets the rim
MOUND = [(0.0495, 0.036), (0.047, 0.044), (0.025, 0.056), (0, 0.0585)]
MOUND_ROUND = [0, 0.006, 0.02, 0]
PINE = [  # the tiny pine on the mound, bottom up (the big tree's tier shape)
    {'r': 0.019, 'h': 0.024, 'y': 0.062, 'lobes': 5, 'phase': math.pi, 'roll': 0.004, 'amp': 0.16, 'droop': 0.002},
    {'r': 0.015, 'h': 0.02, 'y': 0.075, 'lobes': 5, 'phase': 0, 'roll': 0.0035, 'amp': 0.16, 'droop': 0.002},
    {'r': 0.0105, 'h': 0.018, 'y': 0.086, 'lobes': 4, 'phase': math.pi, 'roll': 0.003, 'amp': 0.16, 'droop': 0.0015},
]
TRUNK = {'r': 0.0035, 'y': (0.054, 0.066)}

SEGMENTS = 40      # round the base, rim and glass
DOME_STEPS = 14    # up the glass, from the rim to the top
PER_LOBE = 4       # the tiny pine's tiers: segments per lobe (even: a vertex on each tip and in each notch)
CONE = 5           # and points up each tier's cone


def tier(name, spec, material):
    """
    One tier of the tiny pine, made as tools/models/tree.py makes the big tree's (stand-ins.js tier()): a fat cone with
    a rolled hem, the hem scalloped into spec['lobes'] lobes that dip a little at their tips. The lobes' angle phi is
    three.js's, atan2(x, z) with z toward the Seat: here that is atan2(x, -y).
    """
    R, H, y0, n, phase = spec['r'], spec['h'], spec['y'], spec['lobes'], spec['phase']
    roll = spec.get('roll', 0.012)
    amp, droop, fat = spec.get('amp', 0.13), spec.get('droop', 0.007), spec.get('fat', 0.72)
    points = [(0, y0 + roll * 1.8), (R - roll, y0), (R, y0 + roll)]
    for k in range(1, CONE + 1):
        u = 0.1 + 0.9 * k / CONE
        points.append((R * (1 - u) ** fat, y0 + roll + (H - roll) * u))
    obj = lathe(name, fillet(points, [0, roll * 0.8, roll * 0.8], 2), n * PER_LOBE, material)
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


reset()
timber, brass, glass, snow, pine = mat('timber'), mat('brass'), mat('glass'), mat('snow'), mat('pine')

rim = torus('rim', RIM['radius'], RIM['tube'], brass, segments=SEGMENTS, sides=8)
rim.location.z = RIM['y']
# The glass: the part of the sphere above the rim (below it, it would be inside the base).
centre = RIM['y'] + math.sqrt(GLASS ** 2 - RIM['radius'] ** 2)
start = math.asin((RIM['y'] - centre) / GLASS)
dome = [(GLASS * math.cos(a), centre + GLASS * math.sin(a))
        for a in (start + (math.pi / 2 - start) * k / DOME_STEPS for k in range(DOME_STEPS + 1))]
dome[-1] = (0, centre + GLASS)
pieces = [
    lathe('base', fillet(BASE, BASE_ROUND, 3), SEGMENTS, timber),
    rim,
    lathe('glass', dome, SEGMENTS, glass),
    lathe('mound', fillet(MOUND, MOUND_ROUND, 3), 32, snow),
    lathe('trunk', [(TRUNK['r'], TRUNK['y'][0]), (TRUNK['r'], TRUNK['y'][1])], 8, timber),
] + [tier('pine%d' % i, spec, pine) for i, spec in enumerate(PINE)]
for piece in pieces:  # none is turned, so scaling each about the origin is this
    piece.location *= SCALE
    piece.scale = (SCALE, SCALE, SCALE)

parts = merge_by_material(pieces)
# The glass would shade everything inside it: bake it on its own (it shades nothing, and nothing shades it).
bake_ao([part for part in parts if part.name != 'glass'])
bake_ao([part for part in parts if part.name == 'glass'])
export_glb(output_path())
