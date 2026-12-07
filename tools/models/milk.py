"""
tools/models/milk.py: a glass of milk for Santa, part of the busy desk's clutter (a Decoration).
A tall tumbler, flaring a little toward its rounded lip, with a thick rounded base, filled with milk to about four
fifths. The approved preview's glass at its real size: 0.138 m tall, radius 0.0405 at the lip. Round the Z axis,
standing on z = 0.
Materials: 'glass' (the desk's transparent glass) and 'snow' (the milk). Nothing to recolour. Each is baked on its own:
light comes through the glass, so the glass mustn't shade the milk (or the milk the glass).
Options: none.
Made by tools/models.mjs (npm run models -- milk) into core/desk3d/models/milk.js.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

# Lathe profiles (r, z) in metres (the preview's), and the radius each corner is rounded to. The glass: from its foot's
# centre out, up the outside, over the lip and down the inside to the bottom of its well.
GLASS = [(0, 0), (0.033, 0), (0.0365, 0.005), (0.0405, 0.138), (0.0368, 0.138), (0.0335, 0.012), (0, 0.0105)]
GLASS_ROUND = [0, 0.004, 0.03, 0.0018, 0.0018, 0.005, 0]
MILK = [(0, 0.0108), (0.0332, 0.0108), (0.0362, 0.108), (0, 0.1085)]  # its edge tucks into the glass's inside wall
MILK_ROUND = [0, 0.004, 0.002, 0]

reset()
glass = lathe('glass', fillet(GLASS, GLASS_ROUND, 3), 36, mat('glass'))
milk = lathe('milk', fillet(MILK, MILK_ROUND, 3), 32, mat('snow'))

parts = merge_by_material([glass, milk])
for part in parts:
    bake_ao([part])
export_glb(output_path())
