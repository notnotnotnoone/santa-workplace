"""
tools/models/atlas.py: Santa Tracker's Object, a big leather atlas lying open. Daniel-owned.
Crisp edges and lots of small parts: two leather boards with gold corner guards and a gold tooled border, a spine with
gold headbands, page blocks whose edges show as stacked layers, and on the pages a map: a grid of thin latitude and
longitude lines, jagged green coastlines with dark city dots, a gold compass rose, the red string route pinned across
both pages, page headings, a brass magnifying glass lying on the right page, and a forked red ribbon bookmark trailing
out the front. objects.js fits it to its Spot. Made by tools/models.mjs (npm run models -- atlas) into
core/desk3d/models/atlas.js.
"""
import math
import os
import random
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import *  # noqa: E402,F403

BOARD = (0.13, 0.172, 0.006)  # each leather board
PAGE = (0.122, 0.158)         # each page block's footprint
LAYERS = 4                    # stacked page layers per side, each LAYER thick
LAYER = 0.004
TOP = BOARD[2] + LAYERS * LAYER  # the page surface
MID = 0.0655                     # each page's centre, out from the spine
# Land: (x, y, radius) of each jagged landmass, x and y on the open book.
LAND = [(-0.088, 0.03, 0.027), (-0.045, -0.035, 0.024), (-0.098, -0.05, 0.012), (0.04, 0.035, 0.026),
        (0.09, -0.012, 0.028), (0.05, -0.058, 0.011)]
ROUTE = [(-0.1, -0.05), (-0.088, 0.03), (-0.05, 0.05), (-0.04, -0.03), (-0.01, 0.0), (0.012, 0.012), (0.04, 0.035),
         (0.07, 0.01), (0.09, -0.012)]
PINS = [(0, 'gold'), (3, 'gold'), (6, 'gold'), (8, 'red')]  # (route point, head colour)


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


def prism(name, outline, z0, height, material):
    """A flat plate: the star-shaped outline [(x, y), ...] (counter-clockwise) extruded from z0 up by `height`, with
    sharp edges (its top and sides have their own vertices)."""
    cx = sum(p[0] for p in outline) / len(outline)
    cy = sum(p[1] for p in outline) / len(outline)
    n = len(outline)
    top = z0 + height
    verts, normals, faces = [Vector((cx, cy, top))], [Vector((0, 0, 1))], []
    for x, y in outline:
        verts.append(Vector((x, y, top)))
        normals.append(Vector((0, 0, 1)))
    for i in range(n):
        faces.append((0, 1 + i, 1 + (i + 1) % n))
    for i in range(n):  # the side walls, each its own quad
        (x0, y0), (x1, y1) = outline[i], outline[(i + 1) % n]
        out = Vector((y1 - y0, -(x1 - x0), 0)).normalized()
        base = len(verts)
        verts += [Vector((x0, y0, z0)), Vector((x1, y1, z0)), Vector((x1, y1, top)), Vector((x0, y0, top))]
        normals += [out] * 4
        faces.append((base, base + 1, base + 2, base + 3))
    return common._piece(name, verts, faces, material, normals)


def coast(x, y, r, seed, points=22):
    """A jagged, star-shaped coastline round (x, y)."""
    rnd = random.Random(seed)
    bumps = [rnd.uniform(0, 2 * math.pi) for _ in range(3)]
    out = []
    for k in range(points):
        a = 2 * math.pi * k / points
        rr = r * (0.78 + 0.16 * math.sin(2 * a + bumps[0]) + 0.1 * math.sin(3 * a + bumps[1])
                  + 0.12 * rnd.uniform(-1, 1))
        out.append((x + rr * math.cos(a) * 1.15, y + rr * math.sin(a)))
    return out


def rod(name, a, b, r, material, segments=6):
    a, b = Vector(a), Vector(b)
    obj = lathe(name, [(0, 0), (r, 0), (r, (b - a).length), (0, (b - a).length)], segments, material)
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    obj.location = a
    return obj


def ball(name, centre, r, material, rings=6, segments=10):
    profile = [(0, -r)] + [(r * math.sin(math.pi * k / rings), -r * math.cos(math.pi * k / rings))
                           for k in range(1, rings)] + [(0, r)]
    obj = lathe(name, profile, segments, material)
    obj.location = centre
    return obj


reset()
leather, paper, cream, land, red, gold = mat('leather'), mat('letter'), mat('cream'), mat('land'), mat('red'), mat('gold')
ink, rule, brass, glass, timber = mat('ink'), mat('rule'), mat('brass'), mat('glass'), mat('timber')
pieces = []

# ---- the boards, gold corner guards and tooled border, the spine and its headbands
bx, by = BOARD[0] / 2, BOARD[1] / 2
for side in (-1, 1):
    cx = side * (bx + 0.0015)
    pieces.append(block('board', BOARD, leather, (cx, 0, BOARD[2] / 2)))
    ox = cx + side * (bx - 0.009)  # the outer corners
    for sy in (-1, 1):
        oy = sy * (by - 0.009)
        pieces.append(block('guardA', (0.02, 0.006, BOARD[2] + 0.0012), gold, (ox, oy + sy * 0.007, BOARD[2] / 2)))
        pieces.append(block('guardB', (0.006, 0.02, BOARD[2] + 0.0012), gold, (ox + side * 0.007, oy, BOARD[2] / 2)))
    # the tooled border on the board's margin, outside the pages
    pieces.append(block('toolO', (0.0012, BOARD[1] - 0.03, 0.0004), gold, (cx + side * (bx - 0.0025), 0, BOARD[2])))
    for sy in (-1, 1):
        pieces.append(block('toolE', (BOARD[0] - 0.03, 0.0012, 0.0004), gold, (cx, sy * (by - 0.0025), BOARD[2])))
pieces.append(block('spine', (0.016, BOARD[1] + 0.002, 0.009), leather, (0, 0, 0.0045)))
for sy in (-1, 1):
    pieces.append(block('headband', (0.012, 0.003, 0.006), gold, (0, sy * (by - 0.0005), TOP - 0.004)))
    pieces.append(block('headband2', (0.008, 0.0032, 0.004), red, (0, sy * (by - 0.0005), TOP - 0.0085)))

# ---- the page blocks: stacked layers whose edges step in a little, so the edges read as pages
for side in (-1, 1):
    for k in range(LAYERS):
        inset = (LAYERS - 1 - k) * 0.0007
        w, d = PAGE[0] - inset, PAGE[1] - 2 * inset
        x = side * (MID - inset / 2)
        pieces.append(block('pages%d' % k, (w, d, LAYER), paper if k % 2 else cream,
                            (x, 0, BOARD[2] + LAYER * (k + 0.5))))
pieces.append(block('gutter', (0.004, PAGE[1] - 0.004, 0.0006), timber, (0, 0, TOP - 0.0001)))

# ---- the map: the grid, the land and its cities, the compass rose, headings
lay = TOP + 0.0002  # things printed on the page stand on this
for side in (-1, 1):
    for i in range(6):  # latitude lines
        y = -0.0625 + i * 0.025
        pieces.append(block('lat', (PAGE[0] - 0.012, 0.0007, 0.0003), rule, (side * MID, y, lay)))
    for i in range(5):  # longitude lines
        x = side * MID + (i - 2) * 0.024
        pieces.append(block('lon', (0.0007, PAGE[1] - 0.026, 0.0003), rule, (x, -0.004, lay)))
    pieces.append(block('heading', (0.04, 0.0022, 0.0004), ink, (side * MID, PAGE[1] / 2 - 0.007, lay)))
    pieces.append(block('folio', (0.006, 0.0018, 0.0004), ink, (side * (MID + 0.045), -PAGE[1] / 2 + 0.006, lay)))
rnd = random.Random(11)
for i, (x, y, r) in enumerate(LAND):
    pieces.append(prism('land%d' % i, coast(x, y, r, i), lay - 0.0001, 0.0009, land))
    for k in range(2 if r > 0.02 else 1):  # city dots
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(0.2, 0.5) * r
        pieces.append(block('city', (0.0022, 0.0022, 0.0008), ink, (x + d * math.cos(a), y + d * math.sin(a),
                                                                      lay + 0.0011)))

# A compass rose in the right page's lower right: an eight-point gold star on a thin ring.
rose = Vector((0.098, -0.055, lay))
star = []
for k in range(16):
    a = math.pi / 2 + 2 * math.pi * k / 16
    r = (0.013 if k % 4 == 0 else 0.0075) if k % 2 == 0 else 0.0028
    star.append((rose.x + r * math.cos(a), rose.y + r * math.sin(a)))
pieces.append(prism('rose', star, lay, 0.0009, gold))
ring = lathe('ring', [(0.0095, lay), (0.0085, lay), (0.0085, lay + 0.0005), (0.0095, lay + 0.0005)], 28, ink)
ring.location.xy = rose.xy
ring.location.z = 0
pieces.append(ring)
pieces.append(block('north', (0.0016, 0.0016, 0.001), red, (rose.x, rose.y + 0.0145, lay + 0.0005)))

# ---- the route: red string pinned across both pages
string = lay + 0.0028
points = [Vector((x, y, string)) for x, y in ROUTE]
for i, (a, b) in enumerate(zip(points, points[1:])):
    pieces.append(rod('string%d' % i, a, b, 0.0012, red))
    pieces.append(ball('knot%d' % i, b, 0.0014, red, 4, 6))
for i, colour in PINS:
    p = points[i]
    pieces.append(rod('needle%d' % i, p - Vector((0, 0, 0.003)), p + Vector((0, 0, 0.012)), 0.0007, ink))
    pieces.append(ball('pin%d' % i, p + Vector((0, 0, 0.015)), 0.0045, gold if colour == 'gold' else red))

# ---- a brass magnifying glass lying on the right page, clear of the string, its handle toward the front right
lens_at = Vector((0.025, -0.038, lay + 0.0024))
rim = torus('rim', 0.0155, 0.0022, brass, segments=32, sides=8)
rim.location = lens_at
lens = lathe('lens', [(0.0152, -0.0008), (0.0152, 0.0008), (0, 0.0012)], 28, glass)
lens.location = lens_at
handle_dir = Vector((0.85, -0.53, 0)).normalized()
neck_a = lens_at + handle_dir * 0.0175
neck_b = lens_at + handle_dir * 0.025
grip_b = lens_at + handle_dir * 0.058
pieces += [rim, lens, rod('neck', neck_a, neck_b, 0.0022, brass, 10), rod('grip', neck_b, grip_b, 0.0032, timber, 10),
           ball('cap', grip_b, 0.0032, brass, 5, 10)]

# ---- the ribbon bookmark: out of the gutter, over the front edge, a forked tail on the desk
front = -PAGE[1] / 2
pieces.append(block('ribbon', (0.0065, 0.03, 0.0006), red, (0.004, front + 0.012, TOP + 0.0004), turn=0.05))
pieces.append(block('ribbonDrop', (0.0065, 0.0006, TOP), red, (0.0048, front - 0.0032, TOP / 2)))
pieces.append(block('ribbonTail', (0.0065, 0.028, 0.0006), red, (0.0055, front - 0.017, 0.0004), turn=-0.08))
for s in (-1, 1):
    pieces.append(block('fork', (0.0032, 0.007, 0.0006), red, (0.0075 + s * 0.0017, front - 0.034, 0.0004),
                        turn=s * 0.35))

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
