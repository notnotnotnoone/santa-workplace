"""
tools/models/mug.py: Santa's mug, a Decoration. Daniel-owned.
A chunky cream mug with a thick rounded rim, a red band round its middle, a fat rounded handle on its right (+X) and
coffee a little below the rim (the desk draws its steam). The approved preview's mug at its real size (the preview drew
it 1.8 times its own units): 0.171 m tall, radius 0.074, the handle reaching 0.126 m from the middle.
Made by tools/models.mjs (npm run models -- mug) into core/desk3d/models/mug.js.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

SEGMENTS = 48  # round the mug

# Lathe profiles (r, z) in metres, and the radius each corner is rounded to. The body: the foot's centre, up the
# outside, over the thick rim and down the inside to just under the coffee (below it nothing shows).
BODY = [(0, 0.0036), (0.0612, 0), (0.0729, 0.0252), (0.0738, 0.171), (0.0567, 0.171), (0.0564, 0.146)]
BODY_ROUND = [0, 0.0126, 0.054, 0.0083, 0.0083, 0]
SHADING = [0.05, 0.058, 0.114, 0.124, 0.135, 0.145, 0.155]  # rings where the band and the handle sit close (z)
BAND = [(0.072, 0.0612), (0.0772, 0.0657), (0.0776, 0.1035), (0.0724, 0.108)]  # just proud of the body; ends inside it
BAND_ROUND = [0, 0.0036, 0.0036, 0]
COFFEE = {'z': 0.1476, 'r': 0.0572}  # its edge tucks into the inside wall
HANDLE = {'x': 0.0729, 'z': 0.0936, 'radius': 0.0369, 'tube': 0.0158, 'arc': 1.2 * math.pi, 'tall': 1.12}

reset()
cream, red, coffee = mat('cream'), mat('red'), mat('coffee')

outline = split(fillet(BODY, BODY_ROUND, 6), SHADING)
body = lathe('body', outline, SEGMENTS, cream)
band = lathe('band', fillet(BAND, BAND_ROUND, 4), SEGMENTS, red)
surface = lathe('coffee', [(COFFEE['r'], COFFEE['z']), (0.75 * COFFEE['r'], COFFEE['z']), (0, COFFEE['z'])],
                SEGMENTS, coffee)

# The handle: a bend of 216 degrees standing upright on the right, its open ends buried in the body.
h = HANDLE
handle = torus('handle', h['radius'], h['tube'], cream, arc=h['arc'], segments=28, sides=16)
handle.rotation_euler = (math.pi / 2, 0, 0)  # from lying flat to standing in the XZ plane
handle.scale = (1, h['tall'], 1)             # a little taller than wide
handle.location = (h['x'], 0, h['z'])

# Rounding the foot lifts it a hair off the corner it rounds: lower everything so the mug stands on z = 0.
pieces = [body, band, surface, handle]
for piece in pieces:
    piece.location.z -= min(z for r, z in outline)

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
