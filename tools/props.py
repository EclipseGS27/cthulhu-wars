"""Packs the untextured table props into one GLB: metres -> board units, soft shading and wear baked into vertex colours.
   python tools/props.py FOLDER_OF_PLAIN_GLBS        (needs: pip install bpy)
Every prop is centred on the origin, stands on y = 0 and is 1 unit across its longest horizontal side."""
import bpy, sys, os, glob
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src = sys.argv[1]; rng = np.random.default_rng(2)
bpy.ops.wm.read_factory_settings(use_empty=True)
k = np.arange(48) + .5; ph = np.pi * (1 + 5 ** .5) * k; cz = 1 - k / 48; r = np.sqrt(1 - cz * cz)
dirs = np.stack([r * np.cos(ph), r * np.sin(ph), cz], 1)                # hemisphere, z up
keep = []
for f in sorted(glob.glob(src + '/*.plain.glb')):
    name = os.path.basename(f).split('.')[0]; old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in old]; ms = [o for o in new if o.type == 'MESH']; bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    for m in ms: m.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = ms[0]; me = o.data; me.transform(o.matrix_world); o.parent = None; o.matrix_world.identity()
    for x in new:
        if x != o and x.name in bpy.data.objects: bpy.data.objects.remove(x)
    P = np.array([v.co for v in me.vertices]); lo, hi = P.min(0), P.max(0); s = 1 / max(hi[:2] - lo[:2])
    P = (P - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * s; me.vertices.foreach_set('co', P.ravel()); me.update()
    for a in list(me.color_attributes): me.color_attributes.remove(a)
    # more points on big flat faces, so the baked shading has somewhere to live
    import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    long = [e for e in bm.edges if e.calc_length() > .06]; bmesh.ops.subdivide_edges(bm, edges=long, cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()
    tree = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); reach = .16
    col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); out = np.ones((len(me.vertices), 4))
    for i, v in enumerate(me.vertices):
        n = v.normal; t = n.orthogonal().normalized(); b = n.cross(t); hit = 0
        for d in dirs:
            w = t * d[0] + b * d[1] + n * d[2]; h = tree.ray_cast(v.co + n * .002, w, reach)
            if h[0] is not None: hit += (1 - h[3] / reach) * d[2]
            elif w.z < 0 and v.co.z + w.z * reach < 0: hit += .6 * d[2]     # the table below
        ao = max(0, 1 - 1.5 * hit / dirs[:, 2].sum()); out[i, :3] = .18 + .82 * ao ** 1.3
    # raised edges are worn paler
    cv = np.zeros(len(me.vertices)); cnt = np.zeros(len(me.vertices)); N = np.array([v.normal for v in me.vertices]); Q = np.array([v.co for v in me.vertices]); E = np.array([e.vertices[:] for e in me.edges])
    d = Q[E[:, 1]] - Q[E[:, 0]]; L = np.linalg.norm(d, axis=1) + 1e-9
    np.add.at(cv, E[:, 0], -(d * N[E[:, 0]]).sum(1) / L); np.add.at(cv, E[:, 1], (d * N[E[:, 1]]).sum(1) / L); np.add.at(cnt, E.ravel(), 1)
    out[:, :3] *= (1 + .55 * np.clip(cv / np.maximum(1, cnt) - .12, 0, .6))[:, None] * rng.uniform(.93, 1.07, (len(out), 1))
    col.data.foreach_set('color', out.ravel().astype(np.float32)); me.color_attributes.active_color = col
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=.6)
    m = bpy.data.materials.new(name); m.use_nodes = True; a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; m.node_tree.links.new(a.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    me.materials.clear(); me.materials.append(m); o.name = me.name = name; keep.append(o)
    rad = np.hypot(Q[:, 0], Q[:, 1]); print('PROP', name, len(me.polygons), 'height %.3f inner %.3f' % (Q[:, 2].max(), rad.min()))
bpy.ops.export_scene.gltf(filepath='client/public/models/props.glb', export_yup=True, export_vertex_color='ACTIVE', export_animations=False)
print('DONE', os.path.getsize('client/public/models/props.glb') // 1024, 'KB')
