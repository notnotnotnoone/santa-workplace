"""
tools/models/quote-terminal.py: Claus Street's Object, a little green-screen stock monitor. Daniel-owned.
A chunky cream monitor on a brass foot, its dark green screen showing a glowing price line climbing to a cookie, and a
small keyboard in front of it. objects.js fits it to its Spot. Made by tools/models.mjs
(npm run models -- quote-terminal) into core/desk3d/models/quote-terminal.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

CASE = (0.13, 0.072, 0.1)
FOOT = 0.012               # the brass foot's height
SCREEN = (0.1, 0.004, 0.068)
FACE = -CASE[1] / 2 + 0.004  # the case's front, at the y the screen sits on
CHART = [(-0.04, 0.012), (-0.026, 0.022), (-0.014, 0.017), (0.0, 0.034), (0.012, 0.028), (0.026, 0.05)]  # (x, z)


def rod(name, a, b, r, material, segments=6):
    a, b = Vector(a), Vector(b)
    obj = lathe(name, [(0, 0), (r, 0), (r, (b - a).length), (0, (b - a).length)], segments, material)
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
    obj.location = a
    return obj


reset()
cream, brass, screen, glow, crumb, speaker = (mat('cream'), mat('brass'), mat('screen'), mat('phosphor'),
                                              mat('crumb'), mat('speaker'))
pieces = []
foot = lathe('foot', [(0, 0), (0.04, 0), (0.042, 0.004), (0.022, FOOT), (0, FOOT)], 24, brass)
foot.location.y = 0.004
pieces.append(foot)
case = rounded_box('case', CASE, 0.014, cream)
case.location = (0, 0.004, FOOT)
pieces.append(case)
display = rounded_box('screen', SCREEN, 0.0018, screen, segments=2)
z0 = FOOT + 0.02
display.location = (0, FACE + 0.004 - SCREEN[1] / 2 - 0.0028, z0)
pieces.append(display)

front = FACE + 0.004 - SCREEN[1] - 0.0028 - 0.0008  # just in front of the screen
points = [Vector((x, front, z0 + 0.006 + z)) for x, z in CHART]
for i, (a, b) in enumerate(zip(points, points[1:])):
    pieces.append(rod('line%d' % i, a, b, 0.0016, glow))
cookie = lathe('cookie', [(0.0085, 0), (0.007, 0.0016), (0, 0.0016)], 16, crumb)
cookie.rotation_euler = (math.pi / 2, 0, 0)
cookie.location = points[-1] + Vector((0.009, 0, 0.004))
pieces.append(cookie)

keys = rounded_box('keyboard', (0.12, 0.036, 0.01), 0.004, speaker)
keys.location = (0, -0.062, 0)
pieces.append(keys)
for r in range(2):
    for c in range(8):
        key = rounded_box('key', (0.011, 0.011, 0.004), 0.0014, cream, segments=1)
        key.location = ((c - 3.5) * 0.0138, -0.0545 - r * 0.0145, 0.0088)
        pieces.append(key)

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
