"""
tools/models/bow.py: a loose gift bow, part of the busy desk's clutter (a Decoration).
Two fat flattened loops standing up with their holes toward the Seat (outer ends raised), a squashed round knot between
them, and two short flat tails splayed forward over the desk. The approved preview's loose bow (loop size 0.024) at its
real size: about 0.11 m wide, 0.05 m tall, the tails reaching 0.045 m toward the Seat. As in the preview, the loops sink
into the desk: what would be under it is cut off, so the model stands on z = 0 with its cut faces down. Centred on the
knot, front facing -Y (the Seat).
Material: 'gold', recolourable (the wiring swaps it for opts.colour: 'gold', 'giftGreen', 'red').
Options: colour: swap the 'gold' material. size (the preview's loop size, default 0.024; the desk never sets it): scale
the model by size / 0.024.
Made by tools/models.mjs (npm run models -- bow) into core/desk3d/models/bow.js.
"""
import math
import os
import sys

import bmesh
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

S = 0.024  # the preview's loop size (m): everything below is in multiples of it, as the preview built it
LOOP = {'tube': 0.42, 'scale': (1.25, 0.82, 0.5), 'tilt': 0.42, 'at': (1.05, 0.78)}
TAIL = {'r': 0.3, 'length': 1.3, 'flat': 0.42, 'lie': math.pi / 2 - 0.12, 'splay': 0.6, 'at': (0.55, 0.2, 0.95)}
KNOT = {'r': 0.48, 'scale': (1, 0.85, 0.9), 'y': 0.42}

# The preview was built in three.js space (y up, +z toward the Seat); Blender's is z up, -y toward the Seat.
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def three(at=(0, 0, 0), turn=(0, 0, 0), order='XYZ', scale=(1, 1, 1)):
    """A three.js object transform (position, Euler angles applied in three's `order`, scale), in three.js space."""
    m = Matrix.Translation(at)
    for axis in order:
        m = m @ Matrix.Rotation(turn['XYZ'.index(axis)], 4, axis)
    return m @ Matrix.Diagonal((*scale, 1))


def place(obj, *transforms):
    """Moves a piece built in Blender space by three.js transforms (outermost first), baked into its mesh."""
    m = Matrix.Identity(4)
    for t in transforms:
        m = m @ t
    m = TO_BLENDER @ m @ TO_BLENDER.inverted()
    obj.data.transform(m)
    if m.determinant() < 0:
        obj.data.flip_normals()
    obj.data.update()
    return obj


def capsule(name, r, length, segments, material, steps=3):
    """A capsule round the Z axis (three's y), centred on the origin: a cylinder `length` long with round ends."""
    h = length / 2
    profile = [(0, -h - r)]
    profile += [(r * math.sin(math.pi / 2 * k / steps), -h - r * math.cos(math.pi / 2 * k / steps)) for k in range(1, steps + 1)]
    profile += [(r * math.cos(math.pi / 2 * k / steps), h + r * math.sin(math.pi / 2 * k / steps))
                for k in range(0 if h else 1, steps)]  # (no length: the two halves share their equator)
    profile += [(0, h + r)]
    return lathe(name, profile, segments, material)


def cut_below_floor(obj):
    """Cuts away everything under z = 0 (inside the desk), leaving the cut open: it faces down onto the desk."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6, plane_co=(0, 0, 0),
                           plane_no=(0, 0, 1), clear_inner=True)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


reset()
ribbon = mat('gold')
pieces = []
for side in (-1, 1):
    loop = torus('loop', S, S * LOOP['tube'], ribbon, segments=24, sides=10)
    place(loop, three((side * S * LOOP['at'][0], S * LOOP['at'][1], 0), (0, 0, side * LOOP['tilt']), scale=LOOP['scale']),
          three(turn=(math.pi / 2, 0, 0)))  # the ring stands up, its hole toward the Seat
    tail = capsule('tail', S * TAIL['r'], S * TAIL['length'], 10, ribbon)
    place(tail, three((side * S * TAIL['at'][0], S * TAIL['at'][1], S * TAIL['at'][2]),
                      (TAIL['lie'], side * TAIL['splay'], 0), 'YXZ', (1, 1, TAIL['flat'])))
    pieces += [loop, tail]
knot = capsule('knot', S * KNOT['r'], 0, 14, ribbon, steps=4)
place(knot, three((0, S * KNOT['y'], 0), scale=KNOT['scale']))
pieces.append(knot)

parts = merge_by_material(pieces)
for part in parts:
    cut_below_floor(part)
bake_ao(parts)
export_glb(output_path())
