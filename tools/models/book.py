"""
tools/models/book.py: Wishlist Globe's Object, Santa's thick wishlist book, stuffed with letters. Daniel-owned.
A fat green-bound book lying closed, cream page edges, a gold plate on the cover, a red ribbon tied round it in a bow,
and kids' envelopes poking out of its pages (one with a red wax seal). objects.js fits it to its Spot.
Made by tools/models.mjs (npm run models -- book) into core/desk3d/models/book.js.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

W, D, H = 0.22, 0.15, 0.055  # the closed book
BOARD = 0.008                # each cover board's thickness
RIBBON_X = 0.045             # where the ribbon crosses the cover
# Envelopes: (x, y, turn, out) on the right edge (side 'r') or the back edge (side 'b'); `out` is how far each pokes out.
LETTERS = [('r', 0.03, -0.25, 0.035), ('r', -0.025, 0.18, 0.028), ('b', -0.06, 0.2, 0.03), ('b', 0.0, -0.12, 0.038),
           ('b', 0.06, 0.3, 0.026)]
ENVELOPE = (0.07, 0.048, 0.0016)


def disc(name, r, material, at, segments=16):
    obj = lathe(name, [(r, 0), (r * 0.8, 0.0008), (0, 0.0008)], segments, material)
    obj.location = at
    return obj


reset()
cover, paper, gold, red, letter = mat('pine'), mat('cream'), mat('gold'), mat('red'), mat('letter')
pieces = []
pieces.append(rounded_box('back', (W, D, BOARD), 0.003, cover))
front = rounded_box('front', (W, D, BOARD), 0.003, cover)
front.location.z = H - BOARD
pieces.append(front)
pages = rounded_box('pages', (W - 0.014, D - 0.01, H - 2 * BOARD + 0.002), 0.003, paper)
pages.location = (0.004, 0, BOARD - 0.001)
pieces.append(pages)
spine = rounded_box('spine', (0.016, D, H), 0.007, cover)
spine.location.x = -W / 2 + 0.006
pieces.append(spine)
plate = rounded_box('plate', (0.07, 0.03, 0.0016), 0.0006, gold, segments=1)
plate.location = (-0.025, 0.02, H)
pieces.append(plate)

# The ribbon: one band round the book across X at RIBBON_X, and one across Y, both just proud of it.
band = rounded_box('bandX', (0.018, D + 0.004, H + 0.004), 0.002, red, segments=1)
band.location = (RIBBON_X, 0, -0.002)
pieces.append(band)
band = rounded_box('bandY', (W + 0.004, 0.018, H + 0.004), 0.002, red, segments=1)
band.location = (0.002, -0.01, -0.002)
pieces.append(band)

# The bow where the bands cross: two loops and two tails.
for side in (-1, 1):
    loop = torus('loop', 0.017, 0.0045, red, segments=18, sides=8)
    loop.scale = (1.0, 0.55, 1.0)
    loop.rotation_euler = (math.pi / 2 - 0.35, 0, side * 0.45)
    loop.location = (RIBBON_X + side * 0.017, -0.01, H + 0.01)
    pieces.append(loop)
    tail = rounded_box('tail', (0.009, 0.04, 0.0018), 0.0007, red, segments=1)
    tail.rotation_euler = (0.25, 0, side * 0.5)
    tail.location = (RIBBON_X + side * 0.01, -0.03, H + 0.001)
    pieces.append(tail)
knot = lathe('knot', [(0, 0), (0.008, 0.001), (0.0085, 0.007), (0.005, 0.011), (0, 0.012)], 14, red)
knot.location = (RIBBON_X, -0.01, H + 0.001)
pieces.append(knot)

# Envelopes tucked between the pages, each poking out of an edge.
for i, (side, along, turn, out) in enumerate(LETTERS):
    env = rounded_box('envelope%d' % i, ENVELOPE, 0.0006, letter, segments=1)
    z = BOARD + 0.006 + (i * 0.0071) % (H - 2 * BOARD - 0.012)
    if side == 'r':
        env.rotation_euler.z = math.pi / 2 + turn
        env.location = (W / 2 - ENVELOPE[1] / 2 + out, along, z)
    else:
        env.rotation_euler.z = turn
        env.location = (along, D / 2 - ENVELOPE[1] / 2 + out, z)
    pieces.append(env)
seal_env = LETTERS[3]
pieces.append(disc('seal', 0.007, red, (seal_env[1] + 0.004, D / 2 + seal_env[3] - 0.012,
                                        BOARD + 0.006 + (3 * 0.0071) % (H - 2 * BOARD - 0.012) + ENVELOPE[2])))

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
