"""
tools/models/treat-plate.py: a plate of cookies for Santa, part of the busy desk's clutter (a Decoration).
A white Christmas plate with a red band painted round its rim, three chunky chocolate-chip cookies on it (one a shade
darker) and a fourth lying across them, tilted, with a bite taken out of it toward the Seat. The approved preview's
plate at its real size: 0.193 m across, 0.034 m tall to the top cookie. Round the plate's middle, standing on z = 0
(its foot); front faces -Y (the Seat).
Materials (3): 'snow' (the plate), 'red' (its band), 'frame' (the cookies; the darker cookie and the chocolate chips are
the same colour baked darker into their vertex shading, to keep to three materials). Nothing to recolour.
Options: none.
Made by tools/models.mjs (npm run models -- treat-plate) into core/desk3d/models/treat-plate.js.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

# The plate's lathe profile (r, z): its foot, up the underside to the rim, back down the top to the middle. The red band
# is painted on the top's slope between BAND radii.
PLATE = [(0, 0.001), (0.056, 0), (0.088, 0.0135), (0.0965, 0.0195), (0.0925, 0.022), (0.062, 0.0108), (0, 0.0098)]
PLATE_ROUND = [0, 0, 0.004, 0.003, 0.002, 0.008, 0]
BAND = (0.0848, 0.0812)
COOKIE = {'r': 0.03, 'thick': 0.0118, 'bevel': 0.0028, 'sides': 18, 'bitten': 20}  # sides round its rim
BITE = {'angle': 0.5, 'r': 0.012}
CHIP = {'profile': [(0.0044, -0.0008), (0.0033, 0.0011), (0, 0.0017)], 'per': 7, 'spread': 0.7}
TONE = {'chip': 0.22, 'dark': 0.62}  # baked darker: chocolate, and the one darker cookie
ON = 0.0099  # the plate's top, where the cookies sit
# Each cookie: darker?, bitten?, where (three.js x, y, z: y up, +z toward the Seat), turn, tilt (x, z), chip seed.
LAYOUT = [
    (False, False, (-0.024, ON, 0.012), 0.3, (0, 0), 40),
    (True, False, (0.026, ON, 0.006), 1.2, (0, 0), 41),
    (False, False, (0.0, ON, -0.03), 2.0, (0, 0), 42),
    (False, True, (0.004, ON + 0.0105, -0.004), -2.37, (0.1, -0.12), 43),  # on top, its bite toward the Seat
]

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
    obj.data.transform(TO_BLENDER @ m @ TO_BLENDER.inverted())
    obj.data.update()
    return obj


def random(seed):
    """The preview's seeded random (Park-Miller), so the chips land where they did."""
    state = [seed]

    def next_value():
        state[0] = state[0] * 16807 % 2147483647
        return (state[0] - 1) / 2147483646
    return next_value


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


def outline(bite):
    """The cookie's outline (the preview's): a circle, or with `bite` a bite out of its rim with tooth marks."""
    r, n = COOKIE['r'], COOKIE['bitten' if bite else 'sides']
    if not bite:
        return [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    a0, rb = BITE['angle'], BITE['r']
    delta = math.acos(1 - rb * rb / (2 * r * r))  # where the bite meets the rim
    cx, cy = math.cos(a0) * r, math.sin(a0) * r
    points = [(math.cos(a) * r, math.sin(a) * r)
              for a in (a0 + delta + (2 * math.pi - 2 * delta) * k / n for k in range(n + 1))]
    b1 = math.atan2(math.sin(a0 - delta) * r - cy, math.cos(a0 - delta) * r - cx)
    b2 = math.atan2(math.sin(a0 + delta) * r - cy, math.cos(a0 + delta) * r - cx)
    sweep = (b2 - b1) % (2 * math.pi)  # round the bite's inner side (through a0 + pi)
    if (a0 + math.pi - b1) % (2 * math.pi) > sweep:
        sweep -= 2 * math.pi
    steps = 10
    for j in range(1, steps):
        b = b1 + sweep * j / steps
        rr = rb * (1 + 0.07 * math.cos(j / steps * math.pi * 6))  # tooth marks
        points.append((cx + math.cos(b) * rr, cy + math.sin(b) * rr))
    return points


def plate_profiles():
    """The plate's filleted profile cut into three runs at the band's edges: plate, band, plate."""
    profile = fillet(PLATE, PLATE_ROUND, 2)
    out, cuts = [profile[0]], []
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        for edge in BAND:
            if r1 < edge < r0:  # on the top, heading inward
                t = (r0 - edge) / (r0 - r1)
                cuts.append(len(out))
                out.append((edge, z0 + (z1 - z0) * t))
        out.append((r1, z1))
    a, b = cuts
    return out[:a + 1], out[a:b + 1], out[b:]


reset()
snow, red, frame = mat('snow'), mat('red'), mat('frame')
outer, band, inner = plate_profiles()
pieces = [lathe('plate', outer, 26, snow), lathe('band', band, 26, red), lathe('plate', inner, 26, snow)]

top_cookie = LAYOUT[-1]
for dark, bitten, at, turn, tilt, seed in LAYOUT:
    where = three(at, (tilt[0], turn, tilt[1]), 'YXZ')
    cookie = extruded('cookie', outline(bitten), COOKIE['thick'] / 2, COOKIE['bevel'], frame)
    place(cookie, where, three((0, COOKIE['thick'] / 2, 0)))
    shade(cookie, TONE['dark'] if dark else 1.0)
    pieces.append(cookie)
    rnd = random(seed)
    for _ in range(CHIP['per']):
        a, d = rnd() * 2 * math.pi, math.sqrt(rnd()) * COOKIE['r'] * CHIP['spread']
        x, y = math.cos(a) * d, math.sin(a) * d  # on the cookie's top (y: away from the Seat once it lies flat)
        if bitten and math.hypot(x - math.cos(BITE['angle']) * COOKIE['r'],
                                 y - math.sin(BITE['angle']) * COOKIE['r']) < BITE['r'] + 0.005:
            continue
        # A chip hidden under the top cookie is left out (three.js x and z of it, on the plate).
        if not bitten:
            spot = where @ Vector((x, 0, -y))
            if math.hypot(spot.x - top_cookie[2][0], spot.z - top_cookie[2][2]) < COOKIE['r'] + COOKIE['bevel'] + 0.004:
                continue
        chip = lathe('chip', CHIP['profile'], 5, frame)
        place(chip, where, three((x, COOKIE['thick'], -y)))
        shade(chip, TONE['chip'])
        pieces.append(chip)
for piece in pieces:
    if 'tone' not in piece.data.attributes:
        shade(piece, 1.0)

parts = merge_by_material(pieces)
bake_ao(parts)
apply_tones(parts)
export_glb(output_path())
