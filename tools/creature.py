"""Turns a rigged Tripo GLB into a game creature: lighter mesh, graded textures, extra wing bones, tentacle sway mask, and Idle/Attack/Death clips.
   python tools/creature.py NAME raw.glb [--preview out.png]        (needs: pip install bpy; raw.glb without meshopt compression)
World axes while animating: X forward, Y the creature's left, Z up. Feet on z = 0, about 1 unit tall. Pose angles are degrees about those axes."""
import bpy, sys, math, os
import numpy as np
from mathutils import Vector, Quaternion, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_clips import CREATURES
from creature_more import MORE
CREATURES.update(MORE)

FPS = 30
name, raw = sys.argv[1], sys.argv[2]
cfg = CREATURES[name]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = FPS
bpy.ops.import_scene.gltf(filepath=raw)
for o in [o for o in bpy.data.objects if o.name.startswith('Icosphere')]: bpy.data.objects.remove(o)
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
def faceX():
    bpy.context.view_layer.update(); r = Matrix.Rotation(math.radians(cfg.get('yaw', 0)), 4, 'Z')
    for o in [o for o in bpy.data.objects if o.parent is None]: o.matrix_world = r @ o.matrix_world
    bpy.context.view_layer.update()
faceX()
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))) if b > a else 1 - min(1, max(0, (x - b) / (a - b))))

# ---------------------------------------------------------------- mesh
def activate(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def islands():
    me = mesh.data; Q = np.array([v.co for v in me.vertices]); _, u = np.unique(np.round(Q, 5), axis=0, return_inverse=True); u = u.ravel(); par = np.arange(u.max() + 1)
    e = u[np.array([x.vertices[:] for x in me.edges])]
    while True:                                                          # spread the smallest label along the edges
        m = np.minimum(par[e[:, 0]], par[e[:, 1]]); new = par.copy(); np.minimum.at(new, e[:, 0], m); np.minimum.at(new, e[:, 1], m); new = new[new]
        if (new == par).all(): return par[u]
        par = new
if not arm:                                                              # unrigged export: 1 unit tall, feet on the ground, no floating crumbs
    activate(mesh); mesh.data.transform(mesh.matrix_world); mesh.parent = None; mesh.matrix_world.identity()
    lab = islands(); ids, cnt = np.unique(lab, return_counts=True); small = set(ids[cnt < .01 * len(lab)])
    if 'join' in cfg: cfg['join'](mesh, lab, ids[np.argsort(-cnt)])
    import bmesh; bm = bmesh.new(); bm.from_mesh(mesh.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in range(len(lab)) if lab[i] in small], context='VERTS'); bm.to_mesh(mesh.data); bm.free()
    z = np.array([v.co.z for v in mesh.data.vertices]); mesh.data.transform(Matrix.Scale(1 / (z.max() - z.min()), 4) @ Matrix.Translation((0, 0, -z.min()))); mesh.data.update()
if 'fix' in cfg: cfg['fix'](mesh)
activate(mesh); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')  # weld texture seams, or thinning opens cracks along them
faces = len(mesh.data.polygons)
if faces > cfg['faces']:
    d = mesh.modifiers.new('d', 'DECIMATE'); d.ratio = cfg['faces'] / faces; d.use_collapse_triangulate = True
    activate(mesh); bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d')
W = mesh.matrix_world.copy()
P = np.array([W @ v.co for v in mesh.data.vertices])

# ---------------------------------------------------------------- own skeleton: {name: (parent, radius, [points])}, weights by distance to the points' path
if not arm:
    arm = bpy.data.objects.new('Rig', bpy.data.armatures.new('Rig')); bpy.context.scene.collection.objects.link(arm); activate(arm); bpy.ops.object.mode_set(mode='EDIT')
    b = arm.data.edit_bones.new('BoneRoot'); b.head = (0, 0, 0); b.tail = (0, 0, .1)
    for n, (parent, _, pts) in cfg['rig'].items():
        b = arm.data.edit_bones.new(n); b.head = pts[0]; b.tail = pts[-1]; b.parent = arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT'); D = np.full((len(P), len(cfg['rig'])), 9.)
    for j, (_, rad, pts) in enumerate(cfg['rig'].values()):
        for a, b in zip(pts, pts[1:]):
            a = np.array(a); ab = np.array(b) - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); D[:, j] = np.minimum(D[:, j], np.linalg.norm(P - (a + t[:, None] * ab), axis=1) - rad)
    w = np.maximum(D, .012) ** -5.; w /= w.sum(1)[:, None]; e = np.array([x.vertices[:] for x in mesh.data.edges])
    for _ in range(12):
        s = w.copy(); c = np.ones(len(w)); np.add.at(s, e[:, 0], w[e[:, 1]]); np.add.at(s, e[:, 1], w[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); w = s / c[:, None]
    # points that share a place but not an index (texture seams) must move together
    _, u = np.unique(np.round(P, 5), axis=0, return_inverse=True); u = u.ravel(); s = np.zeros((u.max() + 1, w.shape[1])); np.add.at(s, u, w); w = s[u]
    w[w < np.sort(w, 1)[:, [-4 if w.shape[1] > 4 else 0]]] = 0; w /= w.sum(1)[:, None]
    for j, n in enumerate(cfg['rig']):
        vg = mesh.vertex_groups.new(name=n)
        for i in np.nonzero(w[:, j] > .01)[0]: vg.add([int(i)], float(w[i, j]), 'REPLACE')
    mesh.parent = arm; mesh.modifiers.new('rig', 'ARMATURE').object = arm; bpy.context.view_layer.update()

# ---------------------------------------------------------------- extra bones: {name: (head, tail, parent, weight(p) 0..1)}
extra = cfg.get('bones', {})
if extra:
    inv = arm.matrix_world.inverted(); activate(arm); bpy.ops.object.mode_set(mode='EDIT')
    for n, (h, t, parent, _) in extra.items():
        b = arm.data.edit_bones.new(n); b.head = inv @ Vector(h); b.tail = inv @ Vector(t); b.parent = arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    seg = [(np.array(arm.matrix_world @ b.head_local), np.array(arm.matrix_world @ b.tail_local), .05 if 'Thigh' in b.name or 'Calf' in b.name else 0) for b in arm.data.bones if any(k in b.name for k in cfg.get('not_wing', ['arm', 'Thigh', 'Calf', 'Hand', 'Pinky', 'Ring', 'Mid', 'Index', 'Thumb']))]
    dist = np.full(len(P), 9.)
    for a, b, thick in seg:
        ab = b - a; t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1); dist = np.minimum(dist, np.linalg.norm(P - (a + t[:, None] * ab), axis=1) - thick)
    w = np.array([[f(p, dd) for (_, _, _, f) in extra.values()] for p, dd in zip(P, dist)])
    e = np.array([x.vertices[:] for x in mesh.data.edges])
    for _ in range(6):                                                   # soften borders along the surface
        s = w.copy(); c = np.ones(len(w)); np.add.at(s, e[:, 0], w[e[:, 1]]); np.add.at(s, e[:, 1], w[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); w = s / c[:, None]
    tot = np.minimum(1, w.sum(1)); w = w / np.maximum(1, w.sum(1))[:, None]
    for i, v in enumerate(mesh.data.vertices):
        if tot[i] > .01:
            for g in v.groups: g.weight *= 1 - tot[i]
    for j, n in enumerate(extra):
        vg = mesh.vertex_groups.new(name=n)
        for i in np.nonzero(w[:, j] > .01)[0]: vg.add([int(i)], float(w[i, j]), 'REPLACE')

# tentacles and loose cloth: how far the game's shader may make each point writhe
at = mesh.data.attributes.new('_SWAY', 'FLOAT', 'POINT')
at.data.foreach_set('value', np.array([cfg['sway'](p) for p in P], dtype=np.float32) if 'sway' in cfg else np.zeros(len(P), np.float32))

# ---------------------------------------------------------------- textures
g = cfg.get('grade', {})
for m in mesh.data.materials:
    links = {l.from_node.image: l.to_socket.name for l in m.node_tree.links if l.from_node.type == 'TEX_IMAGE'}
    for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']:
        im = n.image; size = cfg.get('texture', 1024)
        if im.size[0] > size: im.scale(size, size)
        if links.get(im) == 'Base Color' and g:
            a = np.array(im.pixels[:], dtype=np.float32).reshape(-1, 4); c = a[:, :3]
            y = c @ np.array([.3, .59, .11], np.float32)
            c = y[:, None] + (c - y[:, None]) * g.get('sat', 1)
            c = c * np.array(g.get('tint', (1, 1, 1)), np.float32) * g.get('gain', 1)
            a[:, :3] = np.clip(c, 0, 1) ** g.get('gamma', 1); im.pixels[:] = a.ravel(); im.update()
        im.pack()

# ---------------------------------------------------------------- animation
B = arm.pose.bones; AW = arm.matrix_world
rest = {b.name: (AW @ b.bone.matrix_local).to_quaternion().normalized() for b in B}
head = {b.name: AW @ b.bone.head_local for b in B}
scale = AW.to_scale().x
for b in B: b.rotation_mode = 'QUATERNION'
def rot(x, y, z): return Quaternion((0, 0, 1), math.radians(z)) @ Quaternion((0, 1, 0), math.radians(y)) @ Quaternion((1, 0, 0), math.radians(x))
def side(s):
    """Rest geometry of a leg in the XZ plane, for keeping the foot planted."""
    if f'{s}_Thigh' not in head: return None
    h, k, a = head[f'{s}_Thigh'], head[f'{s}_Calf'], head[f'{s}_Foot']
    return h, k, a
def plant(s, T):
    h, k, a = side(s); hx, hz = h.x + T[0], h.z + T[2]
    l1, l2 = math.hypot(k.x - h.x, k.z - h.z), math.hypot(a.x - k.x, a.z - k.z)
    dx, dz = a.x - hx, a.z - hz; D = min(math.hypot(dx, dz), (l1 + l2) * .999)
    ang = lambda x, z: math.atan2(x, -z)                                 # 0 = straight down, positive = forward
    k1 = math.acos(max(-1, min(1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)))); base = ang(dx, dz)
    th = base + k1; kx, kz = hx + l1 * math.sin(th), hz - l1 * math.cos(th)
    a1 = th - ang(k.x - h.x, k.z - h.z); a2 = ang(a.x - kx, a.z - kz) - ang(a.x - k.x, a.z - k.z)
    return -math.degrees(a1), -math.degrees(a2)
def ease(keys, t):
    """keys: [(time, value)] with smooth in-betweens; a third item 'snap' accelerates into that key."""
    if t <= keys[0][0]: return keys[0][1]
    for k0, k1 in zip(keys, keys[1:]):
        if t <= k1[0]:
            u = (t - k0[0]) / (k1[0] - k0[0]); u = u ** 2.6 if len(k1) > 2 else u * u * (3 - 2 * u)
            return tuple(p + (q - p) * u for p, q in zip(k0[1], k1[1]))
    return keys[-1][1]
def bake(clip, dur, fn):
    act = bpy.data.actions.new(clip); arm.animation_data_create(); arm.animation_data.action = act
    last = {}; n = round(dur * FPS)
    for f in range(0, n + 1, 2) if n % 2 == 0 else [*range(0, n, 2), n]:
        pose = fn(f / FPS); T = pose.pop('move', (0, 0, 0)); on = pose.pop('plant', 1); swell = pose.pop('swell', None); fall = pose.pop('fall', None)
        for s in 'LR':
            if side(s) and on:
                a1, a2 = plant(s, T); add = lambda n, y: pose.__setitem__(n, tuple(np.add(pose.get(n, (0, 0, 0)), (0, y * on, 0))))
                add(f'{s}_Thigh', a1); add(f'{s}_Calf', a2 - a1); add(f'{s}_Foot', -a2)
        for s in 'LR':                                                   # helper bones at the joints follow at half speed
            for j, k in (('Forearm', 'ElbowShareBone'), ('Calf', 'KneeShareBone')):
                if f'{s}_{j}' in pose and f'{s}_{k}' in B: pose[f'{s}_{k}'] = tuple(-.5 * v for v in pose[f'{s}_{j}'])
        root = cfg.get('root', 'BoneRoot'); hip = cfg.get('hip', 'Hip')
        loc = {hip: Vector(T)} if hip in B else {}
        if fall:                                                         # (about X, about Y, pivot x, lift): the whole body goes over
            q = rot(fall[0], fall[1], 0); piv = Vector((fall[2], 0, 0)); h = head[root]
            pose[root] = (fall[0], fall[1], 0); loc[root] = piv + q @ (h - piv) - h + Vector((0, 0, fall[3]))
        if swell: B[root].scale = (swell,) * 3; B[root].keyframe_insert('scale', frame=f)
        for bn, r in pose.items():
            if bn not in B: continue
            q = rest[bn].inverted() @ rot(*r) @ rest[bn]
            if bn in last and last[bn].dot(q) < 0: q.negate()
            last[bn] = q; B[bn].rotation_quaternion = q; B[bn].keyframe_insert('rotation_quaternion', frame=f)
        for bn, v in loc.items(): B[bn].location = (rest[bn].inverted() @ v) / scale; B[bn].keyframe_insert('location', frame=f)
    tr = arm.animation_data.nla_tracks.new(); tr.name = clip; tr.strips.new(clip, 0, act); arm.animation_data.action = None
    for b in B: b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0); b.scale = (1, 1, 1)
def strike(path, t0, t1, wings):
    """Attack clip made in Tripo for this same skeleton: copy its poses, trimmed to t0..t1 seconds, and walk back to the start by the end."""
    old = set(bpy.data.objects); acts = set(bpy.data.actions); bpy.ops.import_scene.gltf(filepath=path); new = [o for o in bpy.data.objects if o not in old]
    src = next(o for o in new if o.type == 'ARMATURE'); r = Matrix.Rotation(math.radians(cfg.get('yaw', 0)), 4, 'Z')
    for o in [o for o in new if o.parent is None]: o.matrix_world = r @ o.matrix_world
    bpy.context.view_layer.update(); shared = [b for b in B if b.name in src.pose.bones]; hip = cfg.get('hip', 'Hip'); poses = []; hands = []
    for b in shared: c = b.constraints.new('COPY_TRANSFORMS'); c.target = src; c.subtarget = b.name
    n = round((t1 - t0) * FPS / 2) * 2
    for f in range(0, n + 1, 2):
        x = t0 * FPS + f; bpy.context.scene.frame_set(int(x), subframe=x % 1); a = arm.evaluated_get(bpy.context.evaluated_depsgraph_get()); poses.append({b.name: arm.convert_space(pose_bone=b, matrix=a.pose.bones[b.name].matrix, from_space='POSE', to_space='LOCAL').decompose()[:2] for b in shared})
        hands.append([arm.matrix_world @ a.pose.bones[k].head for k in ('L_Hand', 'R_Hand', 'Head')])
    for b in shared:
        for c in list(b.constraints): b.constraints.remove(c)
    for o in new: bpy.data.objects.remove(o)
    for a in [a for a in bpy.data.actions if a not in acts]: bpy.data.actions.remove(a)
    act = bpy.data.actions.new('Attack'); arm.animation_data_create(); arm.animation_data.action = act; last = {}; drift = poses[-1][hip][0] - poses[0][hip][0]; up = cfg.get('upright', 0); proud = {'Waist': .2 * up, 'Spine01': .25 * up, 'NeckTwist01': .25 * up, 'Head': .3 * up} if up else {}
    for i, pose in enumerate(poses):
        u = i / (len(poses) - 1)
        for bn, (loc, q) in pose.items():
            if bn in proud: q = rest[bn].inverted() @ rot(0, -proud[bn], 0) @ rest[bn] @ q                # Tripo stoops people in robes: straighten the back so the face shows
            if bn in last and last[bn].dot(q) < 0: q.negate()
            last[bn] = q; B[bn].rotation_quaternion = q; B[bn].keyframe_insert('rotation_quaternion', frame=i * 2)
            if bn == hip: B[bn].location = loc - drift * smooth(.55, 1, u); B[bn].keyframe_insert('location', frame=i * 2)
        for bn, q in (wings(u) if wings else {}).items(): B[bn].rotation_quaternion = rest[bn].inverted() @ rot(*q) @ rest[bn]; B[bn].keyframe_insert('rotation_quaternion', frame=i * 2)
    tr = arm.animation_data.nla_tracks.new(); tr.name = 'Attack'; tr.strips.new('Attack', 0, act); arm.animation_data.action = None
    for b in B: b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0); b.scale = (1, 1, 1)
    v = [max((q - p).length for p, q in zip(a, b)) for a, b in zip(hands, hands[1:])]; print('FASTEST at', round((v.index(max(v)) + 1) * 2 / FPS, 2), 's of', round(n / FPS, 2))
cut = f'tools/attacks/{name}.glb' if 'strike' in cfg else None
for clip, (dur, fn) in cfg['clips'](ease).items():
    if clip == 'Attack' and cut: strike(cut, *cfg['strike'], cfg.get('strike_wings'))
    else: bake(clip, dur, fn)

# ---------------------------------------------------------------- preview and export
if '--preview' in sys.argv:
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 6; s.cycles.use_denoising = False; s.render.resolution_x = 330; s.render.resolution_y = 330
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .55, .62, 1)
    l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 4; l.rotation_euler = (.6, .5, 1.2); s.collection.objects.link(l)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = float(os.environ.get('PV', 1.75))
    d = Vector((.8, .42, .38)).normalized(); cam.location = Vector((0, 0, .5)) + d * 6; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    from PIL import Image
    sheet = Image.new('RGB', (330 * 6, 330 * 3)); out = sys.argv[sys.argv.index('--preview') + 1]
    for r, tr in enumerate(arm.animation_data.nla_tracks):
        for x in arm.animation_data.nla_tracks: x.mute = x != tr
        for i in range(6):
            s.frame_set(round(tr.strips[0].frame_end * (i / 5 if tr.name != 'Idle' else i / 6))); s.render.filepath = f'/tmp/_{name}.png'; bpy.ops.render.render(write_still=True)
            sheet.paste(Image.open(f'/tmp/_{name}.png').convert('RGB'), (330 * i, 330 * r))
    sheet.save(out)
    for x in arm.animation_data.nla_tracks: x.mute = False
    for o in (cam, l): bpy.data.objects.remove(o)
turn = Matrix.Rotation(math.radians(-90), 4, 'Z')                        # the game wants creatures facing +Z in glTF space
for o in [o for o in bpy.data.objects if o.parent is None]: o.matrix_world = turn @ o.matrix_world
out = f'client/public/models/{name}.glb'
bpy.ops.export_scene.gltf(filepath=out, export_animation_mode='NLA_TRACKS', export_attributes=True, export_image_format='WEBP', export_image_quality=86, export_optimize_animation_size=True, export_frame_step=2, export_yup=True)
print('DONE', name, len(mesh.data.polygons), 'faces', os.path.getsize(out) // 1024, 'KB')
