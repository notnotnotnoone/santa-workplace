# Polar Observatory: the snow of the North Pole's sea ice, made in Blender (5.1), headless.
#
#   Blender -b --factory-startup --python arctic.blender.py -- <app.css> <out_dir> [--preview]
#
# A procedural snow material built from shader nodes (fBm drifts, soft wind-carved sastrugi, fine grain and
# crystals that catch the light), baked with Cycles to seamless 512 x 512 maps: snow-albedo (sRGB),
# snow-normal (tangent space) and snow-roughness (linear), saved as WebP. Every noise lookup wraps around a 4D
# torus and the sastrugi use a whole-number wave vector, so the maps tile with no seams. Colours come from the
# --obs-pbr-* palette in app.css. --preview renders the maps on an open plain, for a look in Blender itself.
# Afterwards, embed the maps in ../arctic-assets.js (base64 WebP data URIs) so the app needs no fetch.
import bpy, sys, os, re, math

args = sys.argv[sys.argv.index('--') + 1:]
CSS, OUT = args[0], args[1]
PREVIEW = '--preview' in args
SIZE = 512
TAU = math.tau
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

css = open(CSS).read()
def token(name):
    # sRGB hex from the palette -> linear RGBA for shader nodes
    m = re.search(r'--obs-' + re.escape(name) + r':\s*#([0-9a-fA-F]{6})', css)
    if not m: raise SystemExit('missing token --obs-' + name)
    h = m.group(1)
    lin = lambda c: (c / 255) / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4
    return (lin(int(h[0:2], 16)), lin(int(h[2:4], 16)), lin(int(h[4:6], 16)), 1.0)

class Graph:
    """A small helper for wiring shader nodes."""
    def __init__(self, mat):
        mat.use_nodes = True
        self.nt = mat.node_tree; self.nt.nodes.clear()
        self.N, self.L = self.nt.nodes, self.nt.links
        tc = self.N.new('ShaderNodeTexCoord'); sep = self.N.new('ShaderNodeSeparateXYZ')
        self.L.new(tc.outputs['UV'], sep.inputs[0])
        self.u, self.v = sep.outputs[0], sep.outputs[1]
        self.torus = None
    def put(self, sock, val):
        if isinstance(val, (int, float)): sock.default_value = val
        else: self.L.new(val, sock)
    def math(self, op, a, b=None):
        n = self.N.new('ShaderNodeMath'); n.operation = op
        self.put(n.inputs[0], a)
        if b is not None: self.put(n.inputs[1], b)
        return n.outputs[0]
    def add(self, *xs):
        out = xs[0]
        for x in xs[1:]: out = self.math('ADD', out, x)
        return out
    def mul(self, a, b): return self.math('MULTIPLY', a, b)
    def sub(self, a, b): return self.math('SUBTRACT', a, b)
    def remap(self, x, a, b):                                # smoothstep a..b -> 0..1
        n = self.N.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'; n.clamp = True
        ins = [s for s in n.inputs if s.type == 'VALUE']
        self.put(ins[0], x); ins[1].default_value = a; ins[2].default_value = b; ins[3].default_value = 0; ins[4].default_value = 1
        return [o for o in n.outputs if o.type == 'VALUE'][0]
    def colour(self, rgba):
        n = self.N.new('ShaderNodeRGB'); n.outputs[0].default_value = rgba; return n.outputs[0]
    def mix(self, fac, a, b):
        n = self.N.new('ShaderNodeMix'); n.data_type = 'RGBA'
        pick = lambda name, t: [s for s in n.inputs if s.name == name and s.type == t][0]
        self.put(pick('Factor', 'VALUE'), fac); self.put(pick('A', 'RGBA'), a); self.put(pick('B', 'RGBA'), b)
        return [o for o in n.outputs if o.type == 'RGBA'][0]
    def wave(self, ku, kv, extra):                           # sin(2pi(ku u + kv v) + extra): tiles for whole ku, kv
        return self.math('SINE', self.add(self.mul(self.u, TAU * ku), self.mul(self.v, TAU * kv), extra))
    def coords(self):
        # (u, v) on a torus in 4D: (cos 2pi u, sin 2pi u, cos 2pi v) and w = sin 2pi v. Periodic in u and v.
        if self.torus: return self.torus
        a, b = self.mul(self.u, TAU), self.mul(self.v, TAU)
        c = self.N.new('ShaderNodeCombineXYZ')
        self.L.new(self.math('COSINE', a), c.inputs[0]); self.L.new(self.math('SINE', a), c.inputs[1]); self.L.new(self.math('COSINE', b), c.inputs[2])
        self.torus = (c.outputs[0], self.math('SINE', b))
        return self.torus
    def noise(self, scale, detail, rough, seed):
        vec, w = self.coords()
        n = self.N.new('ShaderNodeTexNoise'); n.noise_dimensions = '4D'
        self.L.new(vec, n.inputs['Vector']); self.L.new(self.add(w, seed * 7.31), n.inputs['W'])
        n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
        return n.outputs['Fac']
    def voronoi(self, scale, seed):
        vec, w = self.coords()
        n = self.N.new('ShaderNodeTexVoronoi'); n.voronoi_dimensions = '4D'
        self.L.new(vec, n.inputs['Vector']); self.L.new(self.add(w, seed * 3.17), n.inputs['W'])
        n.inputs['Scale'].default_value = scale
        return n.outputs['Distance']

def snow_material():
    m = bpy.data.materials.new('Snow'); g = Graph(m)
    drift = g.noise(2.2, 8, 0.55, 0)                                          # broad drifts
    warp = g.noise(1.5, 3, 0.5, 1)
    crest = g.math('POWER', g.sub(1.0, g.math('ABSOLUTE', g.wave(14, 5, g.mul(warp, 2.2)))), 2.5)   # sastrugi
    mask = g.remap(g.noise(0.8, 3, 0.55, 2), 0.48, 0.72)                     # ... only in patches
    micro = g.noise(40, 2, 0.5, 3)                                            # fine grain
    sparkle = g.math('LESS_THAN', g.voronoi(55, 4), 0.055)                   # crystals that catch the light
    height = g.add(g.mul(drift, 0.62), g.mul(g.mul(crest, mask), 0.2), g.mul(micro, 0.12), g.mul(sparkle, 0.06))
    base = g.mix(g.remap(height, 0.3, 0.8), g.colour(token('pbr-snow-shade')), g.colour(token('pbr-snow')))
    base = g.mix(g.mul(sparkle, 0.6), base, g.colour((1, 1, 1, 1)))
    rough = g.add(0.86, g.mul(g.mul(crest, mask), -0.12), g.mul(g.sub(micro, 0.5), 0.06))
    rough = g.add(g.mul(rough, g.sub(1.0, sparkle)), g.mul(sparkle, 0.05))   # glints are glossy
    p = g.N.new('ShaderNodeBsdfPrincipled')
    g.L.new(base, p.inputs['Base Color']); g.L.new(rough, p.inputs['Roughness'])
    bump = g.N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.55; bump.inputs['Distance'].default_value = 0.02
    g.L.new(height, bump.inputs['Height']); g.L.new(bump.outputs['Normal'], p.inputs['Normal'])
    out = g.N.new('ShaderNodeOutputMaterial'); g.L.new(p.outputs[0], out.inputs['Surface'])
    return m

# ---------------------------------------------------------------- bake
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = 8
scene.render.bake.margin = 0
bpy.ops.mesh.primitive_plane_add(size=2); plane = bpy.context.active_object
mat = snow_material(); plane.data.materials.append(mat)
img_node = mat.node_tree.nodes.new('ShaderNodeTexImage'); mat.node_tree.nodes.active = img_node
for kind in ('albedo', 'normal', 'roughness'):
    img = bpy.data.images.new('snow-' + kind, SIZE, SIZE, alpha=False)
    img.colorspace_settings.name = 'sRGB' if kind == 'albedo' else 'Non-Color'
    img_node.image = img
    if kind == 'albedo': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=0, use_clear=True)
    elif kind == 'roughness': bpy.ops.object.bake(type='ROUGHNESS', margin=0, use_clear=True)
    else: bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', margin=0, use_clear=True)
    path = os.path.join(OUT, 'snow-' + kind + '.webp')
    img.file_format = 'WEBP'
    img.save(filepath=path, quality=86 if kind == 'normal' else 80)
    print('MAP', os.path.basename(path), os.path.getsize(path))

# ---------------------------------------------------------------- a look in Blender: the open plain
if PREVIEW:
    bpy.data.objects.remove(plane)
    pm = bpy.data.materials.new('SnowPlain'); pm.use_nodes = True
    nt = pm.node_tree; p = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (100, 100, 1)
    nt.links.new(tc.outputs['UV'], mp.inputs['Vector'])
    for kind in ('albedo', 'normal', 'roughness'):
        im = bpy.data.images.load(os.path.join(OUT, 'snow-' + kind + '.webp'))
        im.colorspace_settings.name = 'sRGB' if kind == 'albedo' else 'Non-Color'
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.links.new(mp.outputs[0], t.inputs[0])
        if kind == 'albedo': nt.links.new(t.outputs[0], p.inputs['Base Color'])
        elif kind == 'roughness': nt.links.new(t.outputs[0], p.inputs['Roughness'])
        else:
            nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], p.inputs['Normal'])
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 150, 0)); bpy.context.active_object.data.materials.append(pm)
    sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 2.2; sun.angle = math.radians(8)
    so = bpy.data.objects.new('Sun', sun); so.rotation_euler = (math.radians(74), 0, math.radians(150)); scene.collection.objects.link(so)
    w = bpy.data.worlds.new('Overcast'); scene.world = w; w.use_nodes = True
    sky = w.node_tree.nodes.new('ShaderNodeTexSky'); bg = w.node_tree.nodes['Background']
    w.node_tree.links.new(sky.outputs[0], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.35
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 200, 40)); fog = bpy.context.active_object; fog.scale = (900, 900, 80)
    fm = bpy.data.materials.new('Haze'); fm.use_nodes = True; fm.node_tree.nodes.clear()
    pv = fm.node_tree.nodes.new('ShaderNodeVolumePrincipled'); pv.inputs['Density'].default_value = 0.004
    fo = fm.node_tree.nodes.new('ShaderNodeOutputMaterial'); fm.node_tree.links.new(pv.outputs[0], fo.inputs['Volume'])
    fog.data.materials.append(fm)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (0, -2, 1.7); cam.rotation_euler = (math.radians(84), 0, 0); cam.data.lens = 30
    scene.cycles.samples = 48; scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.view_settings.view_transform = 'AgX'
    scene.render.filepath = os.path.join(OUT, 'blender-preview.png')
    bpy.ops.render.render(write_still=True)
    print('PREVIEW', scene.render.filepath)
print('DONE')
