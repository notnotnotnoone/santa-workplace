"""
tools/models/book.py: Wishlist Globe's Object, Santa's fat wishlist book, stuffed with letters. Daniel-owned.
Crisp edges, lots of small parts: green boards with a gold panel border and gold corner protectors, a spine with raised
bands, page edges in thin layers, a brass clasp on the open edge, a gold title plate with raised lettering, a red
ribbon tied round it in a bow, a folded letter tucked under the ribbon, and kids' envelopes poking out of the pages at
angles, each with a stamp and an address (one with a red wax seal). objects.js fits it to its Spot.
Made by tools/models.mjs (npm run models -- book) into core/desk3d/models/book.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import *  # noqa: E402,F403

W, D, H = 0.22, 0.15, 0.055  # the closed book
BOARD = 0.007                # each cover board's thickness
PAGES = (W - 0.018, D - 0.008, H - 2 * BOARD)  # the page block, set back from the boards' edges
PAGES_X = 0.004                                # its centre: pushed off the spine
RIBBON_X = 0.045             # where the ribbon crosses the cover (across Y)
RIBBON_Y = -0.012            # and where it crosses it the other way (across X)
BAND = 0.018                 # ribbon width
# Envelopes: (edge, along, turn, out, level 0..1 up the pages, stamp colour). 'r' pokes out the right, 'b' the back.
LETTERS = [('r', 0.038, -0.22, 0.034, 0.25, 'red'), ('r', -0.03, 0.16, 0.028, 0.7, 'bondi'),
           ('r', 0.0, 0.05, 0.02, 0.45, 'gold'), ('b', -0.07, 0.18, 0.03, 0.55, 'land'),
           ('b', -0.005, -0.12, 0.04, 0.3, 'red'), ('b', 0.065, 0.28, 0.026, 0.75, 'bondi'),
           ('b', 0.03, -0.32, 0.018, 0.12, 'gold')]
SEALED = 4                   # which envelope has the wax seal
ENVELOPE = (0.07, 0.048, 0.0012)


def block(name, size, material, at, turn=0.0):
    """A sharp-edged box `size` centred on `at` (flat faces, 12 triangles), turned `turn` about Z."""
    hx, hy, hz = (s / 2 for s in size)
    verts, normals, faces = [], [], []
    for axis in range(3):
        for side in (-1, 1):
            n = [0, 0, 0]
            n[axis] = side
            u, v = (axis + 1) % 3, (axis + 2) % 3
            base = len(verts)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = [0, 0, 0]
                p[axis] = side
                p[u], p[v] = a, b
                verts.append(Vector((p[0] * hx, p[1] * hy, p[2] * hz)))
                normals.append(Vector(n))
            quad = (base, base + 1, base + 2, base + 3)
            faces.append(quad if side > 0 else quad[::-1])
    obj = common._piece(name, verts, faces, material, normals)
    obj.rotation_euler.z = turn
    obj.location = at
    return obj


def on(centre, turn, local):
    """`local` (x, y, z) in a frame turned `turn` about Z and centred on `centre`, in model space."""
    c, s = math.cos(turn), math.sin(turn)
    x, y, z = local
    return Vector((centre.x + x * c - y * s, centre.y + x * s + y * c, centre.z + z))


reset()
cover, paper, gold, red, letter, ink, brass = (mat('pine'), mat('cream'), mat('gold'), mat('red'), mat('letter'),
                                               mat('ink'), mat('brass'))
stamps = {name: mat(name) for name in ('red', 'bondi', 'gold', 'land')}
pieces = []
top = H  # the cover's top face

# ---- the boards, the spine and its raised bands
pieces.append(block('back', (W, D, BOARD), cover, (0, 0, BOARD / 2)))
pieces.append(block('front', (W, D, BOARD), cover, (0, 0, H - BOARD / 2)))
pieces.append(block('spine', (0.014, D + 0.002, H), cover, (-W / 2 + 0.006, 0, H / 2)))
for i in range(4):
    y = -D / 2 + 0.022 + i * (D - 0.044) / 3
    pieces.append(block('rib%d' % i, (0.017, 0.006, H + 0.002), cover, (-W / 2 + 0.006, y, H / 2)))
    pieces.append(block('ribline%d' % i, (0.0172, 0.0012, H + 0.0022), gold, (-W / 2 + 0.006, y + 0.004, H / 2)))

# ---- the pages, their edges in thin layers on the three open sides
px, py, pz = PAGES
pieces.append(block('pages', PAGES, paper, (PAGES_X, 0, H / 2)))
layers = 7
for k in range(layers):
    z = BOARD + 0.003 + k * (pz - 0.006) / (layers - 1)
    pieces.append(block('edgeF%d' % k, (px - 0.004, 0.0008, 0.0009), letter, (PAGES_X, -py / 2 - 0.0002, z)))
    pieces.append(block('edgeB%d' % k, (px - 0.004, 0.0008, 0.0009), letter, (PAGES_X, py / 2 + 0.0002, z)))
    pieces.append(block('edgeR%d' % k, (0.0008, py - 0.004, 0.0009), letter, (PAGES_X + px / 2 + 0.0002, 0, z)))

# ---- the cover: a gold panel border, gold corners, the title plate and its lettering
inset, line = 0.012, 0.0016
for name, size, at in (('frameF', (W - 2 * inset - 0.012, line, 0.0007), (0.006, -D / 2 + inset, top)),
                       ('frameB', (W - 2 * inset - 0.012, line, 0.0007), (0.006, D / 2 - inset, top)),
                       ('frameL', (line, D - 2 * inset, 0.0007), (-W / 2 + inset + 0.012, 0, top)),
                       ('frameR', (line, D - 2 * inset, 0.0007), (W / 2 - inset, 0, top))):
    pieces.append(block(name, size, gold, Vector(at) + Vector((0, 0, 0.00035))))
for sy in (-1, 1):  # corner protectors on the open corners, wrapping the top board's edge
    cx, cy = W / 2 - 0.009, sy * (D / 2 - 0.009)
    pieces.append(block('cornerA', (0.02, 0.006, 0.0012), gold, (cx - 0.001, cy + sy * 0.008, top + 0.0006)))
    pieces.append(block('cornerB', (0.006, 0.02, 0.0012), gold, (cx + 0.008, cy - sy * 0.001, top + 0.0006)))
    pieces.append(block('cornerC', (0.0012, 0.02, BOARD + 0.002), gold, (W / 2 + 0.0006, cy - sy * 0.001, H - BOARD / 2)))
    pieces.append(block('cornerD', (0.02, 0.0012, BOARD + 0.002), gold, (cx - 0.001, sy * (D / 2 + 0.0006), H - BOARD / 2)))
plate = Vector((-0.03, 0.028, top))
pieces.append(block('plate', (0.072, 0.032, 0.0014), gold, plate + Vector((0, 0, 0.0007))))
pieces.append(block('plateEdge', (0.076, 0.036, 0.0008), brass, plate + Vector((0, 0, 0.0004))))
for k, w in enumerate((0.05, 0.036)):  # two lines of raised lettering
    for j in range(int(w / 0.006)):
        pieces.append(block('glyph', (0.0034, 0.0042 - 0.0012 * (j % 2), 0.0007), ink,
                            plate + Vector((-w / 2 + 0.003 + j * 0.006, 0.006 - k * 0.011, 0.0017))))

# ---- the clasp: a brass strap over the open edge, with a latch
clasp_y = 0.04
pieces.append(block('strapTop', (0.024, 0.016, 0.0016), brass, (W / 2 - 0.008, clasp_y, top + 0.0008)))
pieces.append(block('strapSide', (0.0016, 0.016, H * 0.62), brass, (W / 2 + 0.0012, clasp_y, H - H * 0.31)))
pieces.append(block('latch', (0.003, 0.009, 0.008), gold, (W / 2 + 0.003, clasp_y, H * 0.5)))
pieces.append(block('pin', (0.004, 0.004, 0.004), gold, (W / 2 - 0.018, clasp_y, top + 0.0024)))

# ---- a folded letter tucked under the ribbon, ink lines on it
note, note_turn = Vector((-0.062, -0.03, top)), 0.22
pieces.append(block('note', (0.05, 0.064, 0.0008), letter, note + Vector((0, 0, 0.0004)), note_turn))
pieces.append(block('fold', (0.05, 0.0012, 0.0012), paper, on(note, note_turn, (0, 0.004, 0.0009)), note_turn))
for k in range(6):
    pieces.append(block('scrawl', (0.034 - 0.006 * (k % 3), 0.0011, 0.0004), ink,
                        on(note, note_turn, (-0.002, 0.024 - k * 0.008 - (0.004 if k > 2 else 0), 0.001)), note_turn))

# ---- the ribbon: both bands round the book, crisp and just proud of it
t = 0.0012
pieces.append(block('bandXtop', (BAND, D + 2 * t, t), red, (RIBBON_X, 0, top + t / 2 + 0.0002)))
pieces.append(block('bandXbot', (BAND, D + 2 * t, t), red, (RIBBON_X, 0, -t / 2 + 0.0004)))
for sy in (-1, 1):
    pieces.append(block('bandXside', (BAND, t, H + 2 * t), red, (RIBBON_X, sy * (D / 2 + t / 2 + 0.0002), H / 2)))
pieces.append(block('bandYtop', (W + 2 * t, BAND, t), red, (0, RIBBON_Y, top + t / 2 + 0.0004)))
pieces.append(block('bandYbot', (W + 2 * t, BAND, t), red, (0, RIBBON_Y, -t / 2 + 0.0002)))
for sx in (-1, 1):
    pieces.append(block('bandYside', (t, BAND, H + 2 * t), red,
                        (sx * (W / 2 + t / 2 + (0.0035 if sx < 0 else 0.0002)), RIBBON_Y, H / 2)))

# ---- the bow: two flat ribbon loops, a knot and notched tails
knot = Vector((RIBBON_X, RIBBON_Y, top + 0.0016))
for side in (-1, 1):
    loop = torus('loop', 0.014, 0.0022, red, segments=16, sides=6)
    loop.scale = (1.0, 0.55, 2.2)  # a long, low loop of flat ribbon: wide across its band, thin through it
    loop.rotation_euler = (math.pi / 2, side * 0.3, 0)
    loop.location = knot + Vector((side * 0.015, 0, 0.0075))
    pieces.append(loop)
    turn = side * 0.55  # one tail each way, toward the front, its end notched
    pieces.append(block('tail', (0.009, 0.034, t), red, on(knot, turn, (0, -0.017, 0.0003)), turn))
    for nx in (-0.0028, 0.0028):
        pieces.append(block('notch', (0.0035, 0.004, t), red, on(knot, turn, (nx, -0.0358, 0.0003)), turn))
pieces.append(block('knot', (0.012, 0.01, 0.007), red, knot + Vector((0, 0, 0.0035))))

# ---- envelopes poking out of the pages, each with a stamp and an address
for i, (edge, along, turn, out, level, stamp) in enumerate(LETTERS):
    z = BOARD + 0.003 + level * (pz - 0.006)
    if edge == 'r':
        angle = math.pi / 2 + turn
        centre = Vector((PAGES_X + px / 2 - ENVELOPE[1] / 2 + out, along, z))
    else:
        angle = turn
        centre = Vector((along, py / 2 - ENVELOPE[1] / 2 + out, z))
    pieces.append(block('envelope%d' % i, ENVELOPE, letter, centre, angle))
    # The envelope's own frame: x along its long side, +y out of the book. Details sit on its exposed half.
    pieces.append(block('stamp%d' % i, (0.009, 0.011, 0.0006), stamps[stamp],
                        on(centre, angle, (0.024, 0.014, ENVELOPE[2] / 2 + 0.0003)), angle))
    pieces.append(block('frame%d' % i, (0.0105, 0.0125, 0.0003), paper,
                        on(centre, angle, (0.024, 0.014, ENVELOPE[2] / 2 + 0.00005)), angle))
    for k in range(3):
        pieces.append(block('address%d' % i, (0.03 - 0.008 * k, 0.0012, 0.0004), ink,
                            on(centre, angle, (-0.006 + 0.004 * k, 0.017 - k * 0.0045, ENVELOPE[2] / 2 + 0.0002)),
                            angle))
    if i == SEALED:
        seal = lathe('seal', [(0.0068, 0), (0.006, 0.0014), (0.0045, 0.0018), (0, 0.0018)], 12, red)
        seal.location = on(centre, angle, (-0.02, 0.012, ENVELOPE[2] / 2))
        pieces.append(seal)

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
