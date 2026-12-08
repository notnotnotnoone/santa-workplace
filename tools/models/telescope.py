"""
tools/models/telescope.py: the Polar Observatory's Object, a brass telescope on a wooden tripod. Daniel-owned.
A fat brass tube with banded rings and a flared dew cap, tilted up and to the right, on three timber legs. objects.js
fits it to its Spot. Made by tools/models.mjs (npm run models -- telescope) into core/desk3d/models/telescope.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

APEX = Vector((0, 0.01, 0.17))         # where the legs meet and the tube sits
FEET = 0.105                           # how far out the feet stand
LEG = 0.0065                           # leg radius
AIM = Vector((0.8, 0.3, 0.55)).normalized()  # up, to the right, a little toward the window
TUBE = [(0, 0), (0.010, 0), (0.010, 0.04), (0.019, 0.046), (0.019, 0.07), (0.022, 0.072), (0.022, 0.08),
        (0.019, 0.082), (0.019, 0.2), (0.022, 0.202), (0.022, 0.21), (0.024, 0.214), (0.029, 0.27), (0.029, 0.31),
        (0, 0.31)]  # eyepiece, banded tube, flared dew cap (r, along the tube)


def aimed(obj, start, direction):
    """Turns a lathe (built along Z) to point along `direction`, its base at `start`."""
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(direction)
    obj.location = start
    return obj


def rod(name, a, b, r, material, segments=10):
    a, b = Vector(a), Vector(b)
    return aimed(lathe(name, [(0, 0), (r, 0), (r, (b - a).length), (0, (b - a).length)], segments, material),
                 a, (b - a).normalized())


def ball(name, centre, r, material, rings=8, segments=14):
    profile = [(0, -r)] + [(r * math.sin(math.pi * k / rings), -r * math.cos(math.pi * k / rings))
                           for k in range(1, rings)] + [(0, r)]
    obj = lathe(name, profile, segments, material)
    obj.location = centre
    return obj


reset()
brass, timber, ink = mat('brass'), mat('timber'), mat('ink')
pieces = []

for i, a in enumerate((-math.pi / 2, math.pi / 6, 5 * math.pi / 6)):  # one leg toward the Seat, two behind
    foot = Vector((FEET * math.cos(a), FEET * math.sin(a), 0.004))
    pieces.append(rod('leg%d' % i, foot, APEX, LEG, timber))
    pieces.append(ball('foot%d' % i, foot, LEG * 1.5, brass))

pieces.append(lathe('collar', [(0, -0.012), (0.017, -0.012), (0.017, 0.012), (0, 0.012)], 20, brass))
pieces[-1].location = APEX
pieces.append(ball('knob', APEX + Vector((0, -0.022, 0.0)), 0.007, brass))

start = APEX - AIM * 0.13
pieces.append(aimed(lathe('tube', TUBE, 28, brass), start, AIM))
pieces.append(aimed(lathe('lens', [(0.025, 0), (0, 0)], 28, ink), start + AIM * 0.3105, AIM))
pieces.append(rod('finder', start + AIM * 0.09 + Vector((0, 0, 0.03)), start + AIM * 0.17 + Vector((0, 0, 0.03)),
                  0.006, brass))

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
