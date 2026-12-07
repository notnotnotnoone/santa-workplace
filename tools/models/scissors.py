"""
tools/models/scissors.py: a pair of open scissors, part of the busy desk's clutter (a Decoration).
Two grey blades (soft bevelled edges) open about 20 degrees each way on a domed brass pivot, chunky red handle rings, the
lower half lying on the desk and the upper half resting on it. The approved preview's scissors at their real size:
0.18 m from the rings' ends to the tips, about 0.07 m across, 0.012 m tall. The pivot is the origin; the blades point
along +X, the rings toward -X. Standing on z = 0 (the lower ring and blade).
Materials: 'pencil' (the blades' grey), 'red' (the handles), 'brass' (the pivot). Nothing to recolour.
Options: none.
Made by tools/models.mjs (npm run models -- scissors) into core/desk3d/models/scissors.js.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

OPEN = 0.36             # the angle between the halves (radians)
LIFT = 0.0042           # the upper half rests this much higher than the lower
BLADE = {'thick': 0.0044, 'bevel': 0.0008}  # its whole thickness, and its edges' rounding (m)
SHANK = {'r': 0.0052, 'length': 0.022, 'at': (-0.024, 0.004, 0.003)}  # x, y (toward its own ring's side), z
RING = {'radius': 0.019, 'tube': 0.0058, 'scale': (1.15, 0.9, 0.75), 'at': (-0.052, 0.011, 0.003)}
SCREW = [(0, 0.00025), (0.0042, 0.00025), (0.0042, 0.0112), (0.0026, 0.01245), (0, 0.0128)]
SCREW_ROUND = [0, 0.0008, 0.0012, 0.0012, 0]


def quadratic(p0, c, p1, n):
    """n points along a quadratic Bezier from p0 (left out) to p1."""
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]) for t in (k / n for k in range(1, n + 1))]


def extruded(name, outline, half_depth, bevel, material, resolution=1, crease=50):
    """
    A flat shape: `outline` [(x, y), ...] in the XY plane, half_depth above and below it, every edge rounded by `bevel`
    (which also grows the outline by `bevel`). Flat faces shade flat; the rounding shades smooth.
    """
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions, curve.fill_mode = '2D', 'BOTH'
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = half_depth - bevel, bevel, resolution
    spline = curve.splines.new('POLY')
    spline.points.add(len(outline) - 1)
    for point, (x, y) in zip(spline.points, outline):
        point.co = (x, y, 0, 1)
    spline.use_cyclic_u = True
    holder = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(holder)
    mesh = bpy.data.meshes.new_from_object(holder.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(holder)
    bpy.data.curves.remove(curve)
    mesh.materials.clear()
    mesh.materials.append(material)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(crease))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def capsule(name, r, length, segments, material, steps=2):
    """A capsule round the Z axis, centred on the origin: a cylinder `length` long with round ends."""
    h = length / 2
    arc = [math.pi / 2 * k / steps for k in range(steps + 1)]
    profile = [(0, -h - r)] + [(r * math.sin(a), -h - r * math.cos(a)) for a in arc[1:]]
    profile += [(r * math.cos(a), h + r * math.sin(a)) for a in arc[:-1]] + [(0, h + r)]
    return lathe(name, profile, segments, material)


def move(obj, matrix):
    obj.data.transform(matrix)
    if matrix.determinant() < 0:
        obj.data.flip_normals()
    obj.data.update()


# The blade's outline (the preview's): a straight back, a curved cutting edge sweeping to the tip at +X.
OUTLINE = [(-0.012, -0.007), (0.03, -0.0082)]
OUTLINE += quadratic((0.03, -0.0082), (0.088, -0.0062), (0.118, -0.0002), 8)
OUTLINE += quadratic((0.118, -0.0002), (0.074, 0.0028), (0.03, 0.0052), 8)
OUTLINE += [(-0.012, 0.0062)]

reset()
steel, red, brass = mat('pencil'), mat('red'), mat('brass')
pieces = []
for i, k in enumerate((1, -1)):  # k: which side of the pivot this half's ring sits on (-Y or +Y), mirrored
    half = Matrix.Translation((0, 0, i * LIFT + 0.0009)) @ Matrix.Rotation(k * OPEN / 2, 4, 'Z')
    blade = extruded('blade', OUTLINE, BLADE['thick'] / 2, BLADE['bevel'], steel)
    move(blade, half @ Matrix.Translation((0, 0, BLADE['thick'] / 2 - BLADE['bevel'])) @ Matrix.Diagonal((1, k, 1, 1)))
    shank = capsule('shank', SHANK['r'], SHANK['length'], 8, red)
    at = SHANK['at']
    move(shank, half @ Matrix.Translation((at[0], -k * at[1], at[2])) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    ring = torus('ring', RING['radius'], RING['tube'], red, segments=24, sides=8)
    at = RING['at']
    move(ring, half @ Matrix.Translation((at[0], -k * at[1], at[2])) @ Matrix.Diagonal((*RING['scale'], 1)))
    pieces += [blade, shank, ring]
pieces.append(lathe('screw', fillet(SCREW, SCREW_ROUND, 2), 14, brass))

# Lower everything so the lowest ring rests on z = 0.
bpy.context.view_layer.update()
floor = min(v.co.z for piece in pieces for v in piece.data.vertices)
for piece in pieces:
    move(piece, Matrix.Translation((0, 0, -floor)))

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
