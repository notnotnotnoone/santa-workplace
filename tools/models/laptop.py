"""
tools/models/laptop.py: ClausBook's Object, Santa's chunky wooden laptop, open. Daniel-owned.
A timber base with cream keys and a brass trackpad, a timber lid tipped back on its hinge with a glowing screen (a few
cream windows on it), and a candy-cane trim of red blocks along the lid's top edge. objects.js fits it to its Spot.
Made by tools/models.mjs (npm run models -- laptop) into core/desk3d/models/laptop.js.
"""
import math
import os
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

BASE = (0.2, 0.14, 0.016)
LID = (0.2, 0.011, 0.13)  # standing up: width, thickness, height
OPEN = -0.3               # the lid tips back this far past upright (radians, about X)
HINGE = Vector((0, BASE[1] / 2 - 0.006, BASE[2] - 0.002))
KEY = (0.0155, 0.0145, 0.004)
ROWS, COLS = 4, 10


def on_lid(obj, local):
    """Places `obj` (built standing upright) at `local` in the lid's frame, tipped back with the lid."""
    turn = Matrix.Rotation(OPEN, 4, 'X')
    obj.rotation_euler = (OPEN, 0, 0)
    obj.location = HINGE + (turn @ Vector(local).to_4d()).to_3d()
    return obj


reset()
timber, cream, brass, screen, red = mat('timber'), mat('cream'), mat('brass'), mat('screen'), mat('red')
pieces = [rounded_box('base', BASE, 0.005, timber)]

pitch = (KEY[0] + 0.0028, KEY[1] + 0.003)
for r in range(ROWS):
    cols = COLS if r < ROWS - 1 else 1
    for c in range(cols):
        size = KEY if r < ROWS - 1 else (KEY[0] * 6, KEY[1], KEY[2])
        key = rounded_box('key', size, 0.0016, cream, segments=1)
        x = (c - (COLS - 1) / 2) * pitch[0] if r < ROWS - 1 else 0
        key.location = (x, 0.048 - r * pitch[1], BASE[2] - 0.001)
        pieces.append(key)
pad = rounded_box('pad', (0.05, 0.03, 0.001), 0.0004, brass, segments=1)
pad.location = (0, -0.045, BASE[2])
pieces.append(pad)

pieces.append(on_lid(rounded_box('lid', LID, 0.005, timber), (0, 0, 0)))
pieces.append(on_lid(rounded_box('screen', (0.172, 0.003, 0.104), 0.0012, screen), (0, -LID[1] / 2 - 0.001, 0.014)))
for i, (x, z, w, h) in enumerate(((-0.04, 0.07, 0.06, 0.04), (0.03, 0.05, 0.07, 0.05), (-0.05, 0.03, 0.04, 0.02))):
    win = rounded_box('window%d' % i, (w, 0.001, h), 0.0004, cream, segments=1)
    pieces.append(on_lid(win, (x, -LID[1] / 2 - 0.0028, z)))
for i in range(7):  # the candy-cane trim: red blocks along the lid's top edge, cream (timber) between
    block = rounded_box('stripe%d' % i, (0.014, LID[1] + 0.002, 0.008), 0.002, red, segments=1)
    pieces.append(on_lid(block, ((i - 3) * 0.028, 0, LID[2] - 0.006)))

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
