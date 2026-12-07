"""
tools/models/common.py: the helpers every desk model script builds with. Daniel-owned.

tools/models.mjs runs Blender headless on tools/models/<name>.py (blender -b --factory-startup --python <script> --
<out.glb>). A model script starts with

    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from common import *

then builds its pieces with these helpers, merges them per colour, bakes their shading and exports:

    reset()
    parts = merge_by_material([lathe(...), rounded_box(...), torus(...)])
    bake_ao(parts)
    export_glb(output_path())

Conventions: metres; a model stands on z = 0, centred on x = y = 0, its front facing -Y (glTF's +z: toward the Seat).
Chunky, rounded, slightly exaggerated shapes with soft bevels; never low-poly, never photoreal. Every material is named
after a colour of the desk's palette (core/desk3d/style.js): the desk swaps in its one shared material of that name,
so the hue lives there, and a model carries only soft occlusion shading, as greyscale vertex colours. Budget: 8000
triangles a model, one mesh per colour. The same script always makes the same model.
"""
import math
import random
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

__all__ = ['reset', 'mat', 'fillet', 'split', 'lathe', 'rounded_box', 'torus', 'merge_by_material', 'bake_ao',
           'export_glb', 'output_path']

LIFT = 1e-4  # an occlusion ray starts this far off its surface (m), so it can't hit the face it leaves from


def reset():
    """Empties the scene (the factory startup has a cube, a light and a camera)."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for blocks in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for block in list(blocks):
            blocks.remove(block)


def mat(name):
    """The material named after the palette colour `name` (one per name): the desk swaps in its shared one by name."""
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def fillet(points, radii, steps=6):
    """
    A profile [(r, z), ...] with its corners rounded: radii[i] is the fillet radius at point i (0: a sharp corner),
    shrunk if it doesn't fit. The end points stay as they are. A rounded corner becomes steps + 1 points on its arc.
    """
    out = []
    for i, (px, py) in enumerate(points):
        rr = radii[i] if i < len(radii) else 0
        if i == 0 or i == len(points) - 1 or not rr:
            out.append((px, py))
            continue
        (ax, ay), (bx, by) = points[i - 1], points[i + 1]
        l1 = math.hypot(ax - px, ay - py)
        l2 = math.hypot(bx - px, by - py)
        u1 = ((ax - px) / l1, (ay - py) / l1)
        u2 = ((bx - px) / l2, (by - py) / l2)
        theta = math.acos(max(-1.0, min(1.0, u1[0] * u2[0] + u1[1] * u2[1])))
        if theta < 1e-3 or math.pi - theta < 1e-3:  # no corner to round
            out.append((px, py))
            continue
        t = rr / math.tan(theta / 2)
        if t > 0.5 * min(l1, l2):
            t = 0.5 * min(l1, l2)
            rr = t * math.tan(theta / 2)
        bis = (u1[0] + u2[0], u1[1] + u2[1])
        bl = math.hypot(*bis)
        d = rr / math.sin(theta / 2)
        cx, cy = px + bis[0] / bl * d, py + bis[1] / bl * d
        a1 = math.atan2(py + u1[1] * t - cy, px + u1[0] * t - cx)
        a2 = math.atan2(py + u2[1] * t - cy, px + u2[0] * t - cx)
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        for k in range(steps + 1):
            ang = a1 + da * k / steps
            out.append((cx + math.cos(ang) * rr, cy + math.sin(ang) * rr))
    clean = [out[0]]
    for p in out[1:]:
        if math.hypot(p[0] - clean[-1][0], p[1] - clean[-1][1]) > 1e-7:
            clean.append(p)
    return clean


def split(profile, heights):
    """
    The profile with a point added wherever it crosses one of `heights` (z). A lathe has vertices only at its profile's
    points, so this gives the baked shading a ring to vary on where something sits close (a band's lip, a handle).
    """
    out = [profile[0]]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        cuts = sorted((h for h in heights if min(z0, z1) < h < max(z0, z1)), reverse=z1 < z0)
        out.extend((r0 + (r1 - r0) * (h - z0) / (z1 - z0), h) for h in cuts)
        out.append((r1, z1))
    return out


def _piece(name, verts, faces, material, normals=None):
    """A new smooth-shaded object from raw geometry, with one material (and exact normals, if given)."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    mesh.update()
    mesh.shade_smooth()
    if normals is not None:
        mesh.normals_split_custom_set_from_vertices([tuple(n) for n in normals])
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def lathe(name, profile, segments, material):
    """
    A surface of revolution round the Z axis: the profile [(r, z), ...] swept round in `segments` steps. Walk the
    profile with the surface's outside on your right (r to the right, z up): for a solid, from its bottom centre
    outward and up. A point on the axis (r = 0) closes the surface there; only the first and last may be on it.
    """
    verts, rings = [], []
    for i, (r, z) in enumerate(profile):
        if r <= 1e-9:
            if 0 < i < len(profile) - 1:
                raise ValueError(name + ': only the first and last profile points may lie on the axis')
            rings.append([len(verts)])
            verts.append((0.0, 0.0, z))
            continue
        rings.append(list(range(len(verts), len(verts) + segments)))
        for j in range(segments):
            a = 2 * math.pi * j / segments
            verts.append((r * math.cos(a), r * math.sin(a), z))
    faces = []
    for low, high in zip(rings, rings[1:]):
        for j in range(segments):
            k = (j + 1) % segments
            quad = (low[j % len(low)], low[k % len(low)], high[k % len(high)], high[j % len(high)])
            faces.append(tuple(dict.fromkeys(quad)))  # a fan at the axis drops the repeated point
    return _piece(name, verts, faces, material)


def rounded_box(name, size, bevel, material, segments=3):
    """
    A box `size` (x, y, z) with every edge and corner rounded to radius `bevel`, standing on z = 0, centred on
    x = y = 0. Its normals are exact (flat faces stay flat, the rounding is smooth): give it its real size here rather
    than scaling it unevenly later. The rounding takes `segments` steps per 45 degrees.
    """
    half = Vector(size) / 2
    if not 0 < bevel < min(half):
        raise ValueError('%s: the bevel must be above 0 and below half the smallest side' % name)
    inner = half - Vector((bevel, bevel, bevel))
    # Along each axis: which side (-1 or +1), and how far round the corner (index into `turn`, 0 = still flat).
    turn = [math.tan(math.pi / 4 * k / segments) for k in range(segments + 1)]
    steps = [(-1, k) for k in range(segments, -1, -1)] + [(1, k) for k in range(segments + 1)]
    verts, normals, index, faces = [], [], {}, []

    def vertex(key):  # key: (side, k) per axis
        if key not in index:
            d = Vector([side * turn[k] for side, k in key]).normalized()
            index[key] = len(verts)
            verts.append(Vector([side * inner[a] for a, (side, k) in enumerate(key)]) + d * bevel)
            normals.append(d)
        return index[key]

    def at(axis, side, i, j):  # grid point (i, j) on the face whose normal is `side` along `axis`
        key = [None] * 3
        key[axis] = (side, segments)
        key[(axis + 1) % 3] = steps[i]
        key[(axis + 2) % 3] = steps[j]
        return vertex(tuple(key))

    for axis in range(3):
        for side in (-1, 1):
            for i in range(len(steps) - 1):
                for j in range(len(steps) - 1):
                    quad = (at(axis, side, i, j), at(axis, side, i + 1, j), at(axis, side, i + 1, j + 1),
                            at(axis, side, i, j + 1))
                    faces.append(quad if side > 0 else quad[::-1])  # counter-clockwise seen from outside
    return _piece(name, [p + Vector((0, 0, half.z)) for p in verts], faces, material, normals)


def torus(name, radius, tube, material, arc=2 * math.pi, segments=32, sides=16):
    """
    A ring lying in the XY plane round the Z axis: `radius` to the middle of its tube, `tube` the tube's radius, in
    `segments` steps round the ring and `sides` round the tube. With `arc` under a full turn it is an open bend centred
    on +X (a mug handle), its ends left open: bury them in another piece.
    """
    full = arc >= 2 * math.pi - 1e-9
    rings = segments if full else segments + 1
    verts = []
    for i in range(rings):
        a = (2 * math.pi * i / segments) if full else (-arc / 2 + arc * i / segments)
        for j in range(sides):
            b = 2 * math.pi * j / sides
            r = radius + tube * math.cos(b)
            verts.append((r * math.cos(a), r * math.sin(a), tube * math.sin(b)))
    faces = []
    for i in range(segments):
        i2 = (i + 1) % rings
        for j in range(sides):
            j2 = (j + 1) % sides
            faces.append((i * sides + j, i2 * sides + j, i2 * sides + j2, i * sides + j2))
    return _piece(name, verts, faces, material)


def merge_by_material(objects):
    """
    Joins the pieces into one object per material (named after it), their transforms applied, so a model costs one draw
    call per colour. Every piece has exactly one material. Returns the merged objects, in order of first use.
    """
    groups = {}
    for obj in objects:
        used = [slot.material for slot in obj.material_slots]
        if len(used) != 1 or used[0] is None:
            raise ValueError(obj.name + ': a piece needs exactly one material')
        groups.setdefault(used[0].name, []).append(obj)
    bpy.context.view_layer.update()
    merged = []
    for name, group in groups.items():
        first = group[0]
        with bpy.context.temp_override(active_object=first, object=first, selected_objects=group,
                                       selected_editable_objects=group):
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True, isolate_users=True)
            if len(group) > 1:
                bpy.ops.object.join()
        first.name = first.data.name = name
        merged.append(first)
    return merged


def bake_ao(objects, rays=32, distance=0.06, floor=0.6):
    """
    Bakes soft occlusion shading into each object's vertex colours. For every vertex, `rays` cosine-weighted rays over
    the hemisphere round its normal are cast against all the objects (one BVH tree, world space); occlusion is the share
    that hit something within `distance` (m). Stores floor + (1 - floor) * (1 - occlusion) as grey in a FLOAT_COLOR
    point attribute named "Color", made active (export_glb exports it). Seeded, so always the same.
    """
    bpy.context.view_layer.update()
    points, polygons = [], []
    for obj in objects:
        base = len(points)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        polygons.extend([base + i for i in p.vertices] for p in obj.data.polygons)
    tree = BVHTree.FromPolygons(points, polygons)
    rnd = random.Random(7)
    golden = (math.sqrt(5) - 1) / 2
    for obj in objects:
        mesh = obj.data
        to_world = obj.matrix_world
        normal_to_world = to_world.to_3x3().inverted_safe().transposed()
        shades = []
        for vert in mesh.vertices:
            n = normal_to_world @ vert.normal
            n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
            tx = n.cross(Vector((1, 0, 0)) if abs(n.x) < 0.9 else Vector((0, 1, 0))).normalized()
            ty = n.cross(tx)
            origin = to_world @ vert.co + n * LIFT
            spin = rnd.random()
            hits = 0
            for k in range(rays):
                # A sunflower spiral over the disc under the hemisphere (turned at random for each vertex), lifted
                # onto it: evenly spread, cosine-weighted directions.
                s = (k + rnd.random()) / rays
                phi = 2 * math.pi * ((k * golden + spin) % 1)
                r = math.sqrt(s)
                direction = tx * (r * math.cos(phi)) + ty * (r * math.sin(phi)) + n * math.sqrt(1 - s)
                if tree.ray_cast(origin, direction, distance)[0] is not None:
                    hits += 1
            shades.append(floor + (1 - floor) * (1 - hits / rays))
        old = mesh.color_attributes.get('Color')
        if old is not None:
            mesh.color_attributes.remove(old)
        colour = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        colour.data.foreach_set('color', [c for s in shades for c in (s, s, s, 1.0)])
        mesh.color_attributes.active_color = colour
        mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index


def export_glb(path):
    """
    Exports every mesh in the scene (selected; nothing else) as a .glb at `path`: Y up, modifiers applied, normals,
    materials (by name) and the active vertex colours. No cameras, lights, UVs (the desk's materials use none) or
    animation.
    """
    for obj in bpy.context.scene.objects:
        obj.select_set(obj.type == 'MESH')
    bpy.ops.export_scene.gltf(
        filepath=path, check_existing=False, use_selection=True, export_format='GLB', export_yup=True,
        export_apply=True, export_normals=True, export_materials='EXPORT', export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_texcoords=False, export_cameras=False, export_lights=False,
        export_animations=False)


def output_path():
    """The .glb path tools/models.mjs passes after "--"."""
    if '--' not in sys.argv[:-1]:
        raise RuntimeError('no output path after "--": make models with npm run models -- <name>')
    return sys.argv[sys.argv.index('--') + 1]
