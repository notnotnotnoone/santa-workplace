"""
tools/models/tape.py: a tape dispenser, part of the busy desk's clutter (a Decoration).
A chunky red dispenser (a fat side profile with soft rounded edges, low at its front, humped at its back), a roll of
white tape on a slightly greyer core seated in its hump, and the tape running off the roll's top down to a dark cutter
at the front. The approved preview's dispenser at its real size: 0.146 m long, 0.048 m wide, 0.093 m tall. Its profile
runs along X (the cutter at +X), its width along Y; standing on z = 0 (the body's foot), centred on the body.
Materials: 'red' (the body), 'snow' (the tape, its strip and its core, the core baked a little darker), 'wire' (the
cutter). Nothing to recolour.
Options: none.
Made by tools/models.mjs (npm run models -- tape) into core/desk3d/models/tape.js.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403
from common import _piece  # noqa: E402  (a smooth-shaded object from raw geometry)

BODY_HALF_WIDTH = 0.024   # the body's half-thickness across Y, rounding included (m)
BODY_BEVEL = 0.005        # its edges' rounding (it also grows the profile by this much)
ROLL = {'at': (-0.024, 0.06), 'half': 0.011}   # the tape roll's centre (x, z) and half-width
TAPE = [(0.019, -0.011), (0.031, -0.011), (0.031, 0.011), (0.019, 0.011), (0.019, -0.011)]
TAPE_ROUND = [0, 0.0035, 0.0035, 0, 0]
CORE = [(0.0148, -0.0115), (0.0196, -0.0115), (0.0196, 0.0115), (0.0148, 0.0115), (0.0148, -0.0115)]
CORE_ROUND = [0, 0.0009, 0.0009, 0.0009, 0]
CORE_TONE = 0.86          # the card core, a shade greyer than the tape
STRIP = {'to': (0.066, 0.042), 'width': 0.019, 'thick': 0.0009}  # the tape's run to the cutter
CUTTER = {'at': (0.068, 0.04), 'size': (0.006, 0.011), 'half_width': 0.015, 'turn': -0.35, 'bevel': 0.001}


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


def move(obj, matrix):
    obj.data.transform(matrix)
    obj.data.update()


def shade(obj, tone):
    """Gives every vertex of a piece a tone, multiplied into its baked shading (1: as baked, lower: darker)."""
    attr = obj.data.attributes.new('tone', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', [tone] * len(obj.data.vertices))


def apply_tones(parts):
    """Multiplies each part's baked shading by its vertices' tones, then drops the tones."""
    for part in parts:
        mesh = part.data
        tone = mesh.attributes.get('tone')
        if tone is None:
            continue
        tones = [0.0] * len(mesh.vertices)
        tone.data.foreach_get('value', tones)
        colour = mesh.color_attributes['Color']
        rgba = [0.0] * (4 * len(mesh.vertices))
        colour.data.foreach_get('color', rgba)
        for i, t in enumerate(tones):
            for c in range(3):
                rgba[4 * i + c] *= t
        colour.data.foreach_set('color', rgba)
        mesh.attributes.remove(mesh.attributes['tone'])
        mesh.color_attributes.active_color = mesh.color_attributes['Color']


# The side profile (the preview's, x along the dispenser and y up), its two sharpest corners softened. It is lifted by
# the bevel so its rounded foot rests on z = 0.
PROFILE = [(0.0, 0.0), (0.058, 0.0)]
PROFILE += quadratic((0.058, 0.0), (0.068, 0.0), (0.066, 0.016), 4)
PROFILE += [(0.062, 0.03)]
PROFILE += quadratic((0.062, 0.03), (0.035, 0.036), (0.016, 0.052), 6)
PROFILE += quadratic((0.016, 0.052), (-0.015, 0.078), (-0.046, 0.068), 8)
PROFILE += quadratic((-0.046, 0.068), (-0.068, 0.058), (-0.066, 0.03), 6)
PROFILE += [(-0.062, 0.0), (0.0, 0.0)]
ROUND = [0] * len(PROFILE)
ROUND[PROFILE.index((0.062, 0.03))] = 0.006
ROUND[PROFILE.index((-0.062, 0.0))] = 0.008
PROFILE = fillet(PROFILE, ROUND, 3)[:-1]  # (a closed outline: drop the repeated start)
UPRIGHT = Matrix.Rotation(math.pi / 2, 4, 'X')  # the XY plane stood up into XZ (its depth along Y)

reset()
red, snow, wire = mat('red'), mat('snow'), mat('wire')
body = extruded('body', [(x, y + BODY_BEVEL) for x, y in PROFILE], BODY_HALF_WIDTH, BODY_BEVEL, red, resolution=2)
move(body, UPRIGHT)

roll_at = Matrix.Translation((ROLL['at'][0], 0, ROLL['at'][1])) @ UPRIGHT
tape = lathe('tape', fillet(TAPE, TAPE_ROUND, 3), 40, snow)
core = lathe('core', fillet(CORE, CORE_ROUND, 1), 28, snow)
for piece in (tape, core):
    move(piece, roll_at)

# The strip leaves the roll's top on its tangent toward the cutter, just over the tape's surface.
centre, to = Vector(ROLL['at']), Vector(STRIP['to'])
radius = TAPE[1][0] + STRIP['thick'] / 2
d = to - centre
angle = math.atan2(d.y, d.x) + math.acos(radius / d.length)
start = centre + radius * Vector((math.cos(angle), math.sin(angle)))
run = to - start
half = Vector((run.length / 2, STRIP['width'] / 2, STRIP['thick'] / 2))
corners = [Vector((sx * half.x, sy * half.y, sz * half.z)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
box = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
strip = _piece('strip', corners, box, snow)
strip.data.shade_flat()
mid = (start + to) / 2
move(strip, Matrix.Translation((mid.x, 0, mid.y)) @ Matrix.Rotation(math.atan2(-run.y, run.x), 4, 'Y'))

c = CUTTER
w, h, b = c['size'][0] / 2 - c['bevel'], c['size'][1] / 2 - c['bevel'], c['bevel']
blade = [(math.cos(c['turn']) * x - math.sin(c['turn']) * y + c['at'][0],
          math.sin(c['turn']) * x + math.cos(c['turn']) * y + c['at'][1]) for x, y in ((-w, -h), (w, -h), (w, h), (-w, h))]
cutter = extruded('cutter', blade, c['half_width'], b, wire)
move(cutter, UPRIGHT)

pieces = [body, tape, core, strip, cutter]
for piece in pieces:
    shade(piece, CORE_TONE if piece is core else 1.0)
parts = merge_by_material(pieces)
bake_ao(parts)
apply_tones(parts)
export_glb(output_path())
