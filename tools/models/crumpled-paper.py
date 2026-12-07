"""
tools/models/crumpled-paper.py: a crumpled ball of paper (a failed draft), part of the busy desk's clutter (a Decoration).
A lumpy, slightly squashed ball of creased facets (flat-shaded, like folded paper), at the preview's default radius
0.032 m: about 0.065 m across and 0.05 m tall, standing on z = 0 on its lowest point, centred on x = y = 0.
Material: 'snow', recolourable: it is the paper's colour (the wiring swaps it for opts.colour, e.g. 'letter'; for
opts.print 'dots' it uses that print's ground colour, 'giftRed': no UVs, so no printed dots).
Options (one model for every ball): radius: scale the model uniformly by radius / 0.032. seed: turn it about the vertical
by seed * 2.4 radians, and mirror it (scale.x = -1) when the seed is odd, so no two balls on the desk look alike.
colour / print: swap the 'snow' material as above.
Made by tools/models.mjs (npm run models -- crumpled-paper) into core/desk3d/models/crumpled-paper.js.
"""
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *  # noqa: E402,F403

RADIUS = 0.032   # nominal: the preview's default ball
SQUASH = 0.86    # flatter than it is wide, as in the preview
CRUMPLE = {'seed': 3, 'inward': 0.25, 'out': 0.36, 'shift': 0.14, 'lumps': 0.12}  # the big folds
CREASE = {'cuts': 2, 'in': 0.05, 'out': 0.06}  # each fold's facet creased again, a little

reset()
mesh = bpy.data.meshes.new('paper')
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)  # 42 points: the big folds
rnd = random.Random(CRUMPLE['seed'])
# A few broad dents and bulges (so it reads as a ball scrunched by hand, not a rock), and every point pushed in or out
# and nudged sideways at random: big flat facets with sharp ridges between them, like the preview's.
lumps = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized(), rnd.uniform(-1, 1))
         for _ in range(6)]
c = CRUMPLE
for v in bm.verts:
    p = v.co.normalized()
    lump = sum(w * max(0.0, p.dot(towards)) ** 3 for towards, w in lumps)
    scale = 1 - c['inward'] + c['out'] * rnd.random() + c['lumps'] * lump
    v.co = p * scale + Vector([(rnd.random() - 0.5) * c['shift'] for _ in range(3)])
# Then each facet split into nine, its new points pushed in or out a little: smaller creases across the big ones.
old = set(bm.verts)
bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=CREASE['cuts'], use_grid_fill=True)
bm.normal_update()
for v in bm.verts:
    if v not in old:
        v.co += v.normal * (rnd.uniform(-CREASE['in'], CREASE['out']))
for v in bm.verts:
    v.co = (v.co.x * RADIUS, v.co.y * RADIUS, v.co.z * RADIUS * SQUASH)
bm.to_mesh(mesh)
bm.free()
mesh.shade_flat()
mesh.materials.append(mat('snow'))
ball = bpy.data.objects.new('paper', mesh)
bpy.context.scene.collection.objects.link(ball)

# Stand it on its lowest point, centred.
xs, ys, zs = zip(*(v.co for v in mesh.vertices))
mesh.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, -min(zs))))
mesh.update()

parts = merge_by_material([ball])
bake_ao(parts, distance=0.03)
export_glb(output_path())
