"""
tools/models/ticker.py: Workshop Telemetry's Object, a stock-ticker machine under a glass dome. Daniel-owned.
A timber plinth, a brass drum and paper spool under a bell jar, and a ribbon of paper tape spilling out the front, over
the plinth's edge and curling on the desk. objects.js fits it to its Spot. Made by tools/models.mjs
(npm run models -- ticker) into core/desk3d/models/ticker.js.
"""
import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import *  # noqa: E402,F403

BASE = (0.19, 0.13, 0.026)  # the plinth
DOME = 0.056                # the bell jar's radius
TAPE = {'width': 0.02, 'thick': 0.0012}


def ball(name, centre, r, material, rings=8, segments=14):
    profile = [(0, -r)] + [(r * math.sin(math.pi * k / rings), -r * math.cos(math.pi * k / rings))
                           for k in range(1, rings)] + [(0, r)]
    obj = lathe(name, profile, segments, material)
    obj.location = centre
    return obj


def strip(name, path, width, thick, material):
    """A flat ribbon along `path` [(y, z), ...] in the YZ plane, `width` across X: a thin box swept along it."""
    verts, faces = [], []
    for i, (y, z) in enumerate(path):
        a = path[max(i - 1, 0)]
        b = path[min(i + 1, len(path) - 1)]
        t = Vector((0, b[0] - a[0], b[1] - a[1])).normalized()
        n = Vector((0, -t.z, t.y))  # the ribbon's up side
        for sx, sn in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
            verts.append(Vector((sx * width / 2, y, z)) + n * (sn * thick / 2))
    for i in range(len(path) - 1):
        for k in range(4):
            k2 = (k + 1) % 4
            faces.append((i * 4 + k, i * 4 + k2, (i + 1) * 4 + k2, (i + 1) * 4 + k))
    last = (len(path) - 1) * 4
    faces.append((3, 2, 1, 0))
    faces.append((last, last + 1, last + 2, last + 3))
    return common._piece(name, verts, faces, material)


reset()
timber, brass, glass, paper = mat('timber'), mat('brass'), mat('glass'), mat('letter')
top = BASE[2]
pieces = [rounded_box('plinth', BASE, 0.007, timber)]
pieces[-1].location.y = 0.012

ring = lathe('ring', [(0, top), (DOME + 0.008, top), (DOME + 0.008, top + 0.012), (0, top + 0.012)], 36, brass)
ring.location.y = 0.012
drum = lathe('drum', [(0, top), (0.03, top), (0.03, top + 0.045), (0.026, top + 0.05), (0, top + 0.05)], 28, brass)
drum.location.y = 0.03
spool = lathe('spool', [(0, 0), (0.016, 0), (0.016, 0.04), (0, 0.04)], 20, paper)
spool.rotation_euler = (math.pi / 2, 0, 0)  # its round face toward the Seat
spool.location = (0, 0.03, top + 0.07)
dome = lathe('dome', [(DOME, top + 0.012)] + [(DOME * math.cos(a), top + 0.07 + DOME * 0.85 * math.sin(a))
                                              for a in [k * math.pi / 2 / 10 for k in range(11)]][:-1]
             + [(0, top + 0.07 + DOME * 0.85)], 36, glass)
dome.location.y = 0.012
knob = ball('knob', (0, 0.012, top + 0.07 + DOME * 0.85 + 0.006), 0.009, brass)
pieces += [ring, drum, spool, dome, knob]

# The tape: out of the drum's front, over the plinth's front edge, down to the desk and a loose curl.
front = 0.012 - BASE[1] / 2
path = [(0.0, top + 0.03), (-0.03, top + 0.028), (front + 0.006, top + 0.002), (front - 0.002, top - 0.006),
        (front - 0.008, 0.012), (front - 0.014, 0.003), (front - 0.026, 0.0012)]
cy, cz, r = front - 0.03, 0.0112, 0.010
for k in range(1, 22):  # a loose curl, tightening
    a = -math.pi / 2 - 1.7 * math.pi * k / 21
    rr = r * (1 - 0.35 * k / 21)
    path.append((cy + rr * math.cos(a), cz + rr * math.sin(a)))
pieces.append(strip('tape', path, TAPE['width'], TAPE['thick'], paper))

parts = merge_by_material(pieces)
bake_ao(parts)
export_glb(output_path())
