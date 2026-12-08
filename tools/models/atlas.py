"""
tools/models/atlas.py: Santa Tracker's Object, a big leather atlas lying open. Daniel-owned.
Two leather boards, a thick block of pages on each, soft green land on the paper, a red string route pinned across both
pages with gold and red map pins, and a red ribbon bookmark trailing out the front. objects.js fits it to its Spot.
Made by tools/models.mjs (npm run models -- atlas) into core/desk3d/models/atlas.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

BOARD = (0.128, 0.165, 0.007)
PAGES = (0.118, 0.152, 0.016)
TILT = 0.07  # each half rises toward the spine
CENTRE = PAGES[0] / 2 + 0.004  # each page block's middle, out from the spine
LIFT = BOARD[2] + PAGES[0] / 2 * math.sin(TILT)  # raises a tilted block so its outer edge rests on its board
LAND = [  # (x, y, rx, ry, turn): soft blobs of land on the pages
    (-0.085, 0.035, 0.03, 0.022, 0.4), (-0.05, -0.03, 0.022, 0.03, -0.3), (-0.1, -0.045, 0.012, 0.016, 0.2),
    (0.04, 0.03, 0.028, 0.02, -0.5), (0.085, -0.02, 0.025, 0.035, 0.3), (0.05, -0.055, 0.012, 0.01, 0.0)]
ROUTE = [(-0.1, -0.05), (-0.085, 0.03), (-0.045, 0.045), (-0.012, 0.01), (0.0, 0.02), (0.03, 0.04), (0.06, -0.005), (0.088, -0.03)]


def page_z(x):
    """Height of the page top at x (the halves tilt up toward the spine at x = 0)."""
    return LIFT + PAGES[2] * math.cos(TILT) - (abs(x) - CENTRE) * math.sin(TILT) + 0.0008


def rod(name, a, b, r, material, segments=8):
    a, b = Vector(a), Vector(b)
    obj = lathe(name, [(0, 0), (r, 0), (r, (b - a).length), (0, (b - a).length)], segments, material)
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    obj.location = a
    return obj


def ball(name, centre, r, material, rings=8, segments=14):
    profile = [(0, -r)] + [(r * math.sin(math.pi * k / rings), -r * math.cos(math.pi * k / rings))
                           for k in range(1, rings)] + [(0, r)]
    obj = lathe(name, profile, segments, material)
    obj.location = centre
    return obj


reset()
leather, paper, land, red, gold, ink = mat('leather'), mat('letter'), mat('land'), mat('red'), mat('gold'), mat('ink')
pieces = []
for side in (-1, 1):
    board = rounded_box('board', BOARD, 0.003, leather)
    board.location.x = side * (BOARD[0] / 2 + 0.002)
    block = rounded_box('pages', PAGES, 0.004, paper)
    block.rotation_euler.y = side * TILT
    block.location = (side * CENTRE, 0, LIFT)
    pieces += [board, block]
pieces.append(rounded_box('spine', (0.014, BOARD[1], 0.012), 0.005, leather))

for i, (x, y, rx, ry, turn) in enumerate(LAND):
    blob = lathe('land%d' % i, [(1, 0), (0.7, 0.0003), (0, 0.0003)], 20, land)
    blob.scale = (rx, ry, 1)
    blob.rotation_euler = (0, math.copysign(TILT, x), turn)
    blob.location = (x, y, page_z(x))
    pieces.append(blob)

points = [Vector((x, y, page_z(x) + 0.0018)) for x, y in ROUTE]
for i, (a, b) in enumerate(zip(points, points[1:])):
    pieces.append(rod('string%d' % i, a, b, 0.0014, red, 6))
    pieces.append(ball('knot%d' % i, b, 0.0016, red, 4, 6))
for i, (p, head) in enumerate(((points[0], gold), (points[-1], red), (points[3], gold))):
    pieces.append(rod('needle%d' % i, p - Vector((0, 0, 0.004)), p + Vector((0, 0, 0.018)), 0.0012, ink, 6))
    pieces.append(ball('pin%d' % i, p + Vector((0, 0, 0.022)), 0.0065, head))

ribbon = rounded_box('ribbon', (0.009, 0.05, 0.0012), 0.0005, red, segments=1)
ribbon.location = (0.004, -BOARD[1] / 2 - 0.012, 0)
pieces.append(ribbon)

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
