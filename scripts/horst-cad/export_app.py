"""Writes the app's Horst bike: one GLB, one node per moving part, each in the frame of the rig group
that carries it in FullBikeEnduroRig.tsx, so the app adds no offsets of its own.

Needs numpy scipy scikit-image trimesh meshoptimizer, plus frame.npz (frame.py) and spz.pkl (parts.py).
    python frame.py 1.2 && python export_app.py horst-raw.glb
    npx @gltf-transform/cli@4.5.1 draco horst-raw.glb ../../public/models/horst-bike.glb
"""
import os, pickle, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np, trimesh, meshoptimizer as mo
from scipy.interpolate import CubicSpline
from kin import AX0, H0, M, RF, RS0, SL, SU0, ang, rot

HERE = os.path.dirname(os.path.abspath(__file__))
HTA = np.radians(63.9)
FRONT_AXLE = np.array([826., 28.])
UP = np.array([-np.cos(HTA), np.sin(HTA)])                    # up the steerer
CROWN = FRONT_AXLE - 44 * np.array([np.sin(HTA), np.cos(HTA)]) + 583 * UP
HEAD_LO = CROWN + 8 * UP
HEAD_HI = HEAD_LO + 118 * UP
AX_MULLET = np.array([-435., 9.])
# Brake caliper turned about the axle from the donor's position, to sit clear of each seatstay [deg]
CALIPER_TURN = {'seatstay29er': 22, 'seatstayMullet': 36}

# name: (linear RGB, metalness, roughness)
MATS = dict(
    paint=((.012, .10, .12), .15, .34), black=((.018, .018, .02), .6, .38), rubber=((.012, .012, .012), 0, .8),
    silver=((.55, .56, .58), .6, .32), steel=((.36, .36, .38), .5, .38), carbon=((.02, .02, .022), .2, .3),
    link=((.03, .03, .034), .85, .33), orange=((.75, .13, .02), .7, .3), saddle=((.015, .015, .016), 0, .55))

# node: (origin, angle of the group's local x axis)
FRAMES = {
    'frame': ((0, 0), 0), 'chain': ((0, 0), 0),
    'chainstay': (M, ang(H0 - M)), 'seatstay29er': (H0, ang(RS0 - H0)), 'seatstayMullet': (H0, ang(RS0 - H0)),
    'rocker': (RF, 0), 'rearWheel': (AX0, 0), 'rearTyre': (AX0, 0), 'frontWheel': (FRONT_AXLE, 0),
    'brakeHose': (HEAD_HI + 40 * UP + [55, 48], np.pi / 2 - HTA),
}
JOBS = []


def add(node, v, f, mat, err=.2, angle=35):
    f = np.asarray(f)
    if f.shape[1] == 4:
        f = np.r_[f[:, [0, 1, 2]], f[:, [0, 2, 3]]]
    JOBS.append((node, mat, np.asarray(v, float), f, err, angle))


def turn(v, about, to, a):
    v = np.array(v, float)
    v[:, :2] = (v[:, :2] - about) @ rot(a).T + to
    return v


def lathe(c, prof, n=28):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    V = [(c[0] + r * np.cos(t), c[1] + r * np.sin(t), z) for r, z in prof for t in a]
    F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)]
    return V, F


def axial(a, u, prof, n=40):
    a = np.array([*a, 0.]); u = np.array([*u, 0.]); w = np.array([0, 0, 1.]); v = np.cross(u, w)
    V = [a + u * s + r * (np.cos(q) * v + np.sin(q) * w) for r, s in prof for q in np.linspace(0, 2 * np.pi, n, endpoint=False)]
    F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)]
    return V, F


def hose(pts, r=2.5, n=8, k=48):
    p = np.array(pts, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    C = CubicSpline(d, p)(np.linspace(0, d[-1], k)); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    w = np.cross(T, [.3, .2, 1]); w /= np.linalg.norm(w, axis=1)[:, None]; v = np.cross(T, w)
    V = [C[i] + r * (np.cos(q) * w[i] + np.sin(q) * v[i]) for i in range(k) for q in np.linspace(0, 2 * np.pi, n, endpoint=False)]
    F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(k - 1) for j in range(n)]
    return V, F


def outward(v, f):
    """Flip a closed-ish surface whose faces point inwards."""
    return f if trimesh.Trimesh(v, f, process=False).volume >= 0 else f[:, ::-1]


def process(job):
    node, mat, v, f, err, angle = job
    q, inv = np.unique(np.round(v, 3), axis=0, return_inverse=True)
    f = inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    p = np.ascontiguousarray(q, np.float32); idx = np.ascontiguousarray(f.reshape(-1), np.uint32); out = np.zeros_like(idx)
    # options: 4 = error in model units, 8 = prune specks
    n = mo.simplify(out, idx, p, target_index_count=0, target_error=err, options=12)
    if not n:
        return None
    m = trimesh.Trimesh(q, outward(q, out[:n].reshape(-1, 3).astype(int)), process=False)
    m.remove_unreferenced_vertices()
    m = trimesh.graph.smooth_shade(m, angle=np.radians(angle))
    o, a = FRAMES[node]
    x, nn = np.array(m.vertices), np.array(m.vertex_normals)
    x[:, :2] = (x[:, :2] - o) @ rot(-a).T; nn[:, :2] = nn[:, :2] @ rot(-a).T
    return node, mat, x / 1000, nn, np.array(m.faces)


def frame_parts():
    Z = np.load(f'{HERE}/frame.npz')
    for key, node in dict(front='frame', csR='chainstay', csL='chainstay', rockerR='rocker', rockerL='rocker').items():
        add(node, Z[key + '_v'], Z[key + '_f'], 'link' if node == 'rocker' else 'paint', .2 if key == 'front' else .12, 50)
    for node, left in (('seatstay29er', 'ssL'), ('seatstayMullet', 'ssLm')):
        right = left.replace('L', 'R')
        for k in (left, right):
            add(node, Z[k + '_v'], Z[k + '_f'], 'paint', .12, 50)

    def bolt(c, z, s, r, node):
        add(node, *lathe(c, [(0, z), (r, z), (r, z + s * 1.2), (r - 1.2, z + s * 2.6), (r * .45, z + s * 2.6), (r * .4, z + s * .8), (0, z + s * .8)]), 'orange', .05)
    for s in (1, -1):
        bolt(M, s * 45.5, s, 13, 'frame'); bolt(SL, s * 49, s, 9, 'frame'); bolt(RF, s * 61, s, 17, 'rocker')
        bolt(RS0, s * 61, s, 12, 'rocker'); bolt(SU0, s * 61, s, 9.5, 'rocker'); bolt(H0, s * 90.5, s, 9.5, 'chainstay')
        add('rocker', *lathe(RS0, [(9, s * 50), (9, s * 53)]), 'silver', .05)
        add('rocker', *lathe(SU0, [(7.5, s * 13), (7.5, s * 60)]), 'link', .05)
        add('frame', *lathe((0, 0), [(18, s * 36), (23.5, s * 36.3), (23.5, s * 43), (21, s * 45), (12, s * 45)]), 'black', .05)
    for a, b in ((M, 46), (RF, 60), (SL, 49)):
        add('frame', *lathe(a, [(7.4, -b), (7.4, b)]), 'silver', .05)
    for node, ax in (('seatstay29er', AX0), ('seatstayMullet', AX_MULLET)):
        end = 83 if ax is AX0 else 80     # the mullet axle sits under the Horst pivot, so it stops short of it
        add(node, *lathe(ax, [(0, -84), (10, -84), (10, -82), (7.8, -82), (7.8, end), (0, end)]), 'black', .05)
    add('frame', *axial(HEAD_LO, -UP, [(22, 0), (27.2, 0), (27.2, 3), (25, 7), (18, 7)]), 'black', .05)
    add('frame', *axial(HEAD_HI, UP, [(22, 0), (27.2, 0), (26.5, 4), (19, 7.5)]), 'black', .05)
    sa = np.radians(75.4); sd = np.array([-np.cos(sa), np.sin(sa)]); st = np.array([-62., 356.]) + sd * 118
    add('frame', *axial(st - sd * 9, sd, [(18.6, 0), (21.5, 0), (21.5, 13), (20.5, 15), (15.6, 15)]), 'black', .05)
    b = HEAD_HI + UP * 40
    add('brakeHose', *hose([(b[0] + 55, b[1] + 48, -205), (b[0] + 110, b[1] + 35, -120), (b[0] + 118, b[1] - 70, -60), (CROWN[0] + 72, CROWN[1] - 60, -74), (CROWN[0] + 150, CROWN[1] - 260, -84), (CROWN[0] + 218, CROWN[1] - 395, -78)]), 'black', .05, 80)
    add('frame', *hose([(b[0] + 55, b[1] + 48, 205), (b[0] + 115, b[1] + 30, 90), (b[0] + 95, b[1] - 40, 34), (HEAD_HI[0] + 8, HEAD_HI[1] - 60, 27), (HEAD_HI[0] - 20, HEAD_HI[1] - 85, 20)]), 'black', .05, 80)
    add('frame', *hose([(b[0] + 45, b[1] + 30, 215), (b[0] + 100, b[1] + 5, 105), (b[0] + 82, b[1] - 60, 40), (HEAD_HI[0] + 12, HEAD_HI[1] - 78, 27), (HEAD_HI[0] - 14, HEAD_HI[1] - 100, 20)]), 'black', .05, 80)


SKIP = ('SPZ_MAIN', 'SPZ_CHAINSTAY', 'SPZ_SUSP', 'SPZ_SHOCK', 'SPZ_SWING', 'SPZ_ROCKER', 'SPZ_LINKAGE', 'SPZ_FORK',
        'SPZ_FRONT_AXLE', 'SPZ_BOTTOM', 'M5_X', 'PAD_', 'PISTON', 'HOSE_', 'PULLEY_B', 'PULLEY_W')
CALIPER = ('CALIPER', 'LARGE_B', 'M8_N', 'SPZ_CALIPER')
WHEEL = ('SPZ_TYRE', 'SPZ_ROVAL_RIM', 'SPZ_SPOKE', 'SPZ_REAR_SPOKES')
HUB = ('SPZ_CASSETE', 'SPZ_DISC', 'SPZ_DICC', 'SHELL', 'SPZ_REAR_HUB')


def donor_parts():
    P = pickle.load(open(f'{HERE}/spz.pkl', 'rb')); s = P[40][1]
    t = ((s[:, :2] - [432.3, 982.2]) @ UP).min(); cockpit = HEAD_HI + UP * 7.5 - ([432.3, 982.2] + UP * t)
    rear = np.array([4.3, -337.5])
    for i, (n, v, f) in enumerate(P):
        lo, hi = v.min(0), v.max(0); c = (lo + hi) / 2; v = v.astype(float).copy()
        if i in (4, 5, 34, 35, 36, 37) or 'CABLE' in n or n.startswith(SKIP):
            continue
        disc = 'DISC_ROTOR' in n or i in (68, 143)
        mat = ('rubber' if 'TYRE' in n or 'GRIP' in n else 'saddle' if 'RADIUS' in n else 'carbon' if 'RIM' in n else 'black' if 'SPOKES' in n
               else 'steel' if disc or 'CASSETE' in n else 'silver' if any(k in n for k in ('BOLT', 'DIN', 'NIPPLE', 'BOBBIN')) else 'black')
        err = .6 if 'TYRE' in n or 'GRIP' in n else .45 if 'SPOKE' in n else .3
        if max(hi - lo) < 7 and not n.startswith(('SPZ_CHAIN_1', 'COMPOUND')):
            continue
        if 40 <= i <= 51 or (lo[1] > 980 and c[0] > 190):
            v[:, :2] += cockpit; node = 'frame'
        elif c[0] > 600 or 'SPOKE' in n and c[0] > 200:
            v[:, :2] += FRONT_AXLE - [786, 362]; node = 'frontWheel'
        elif lo[1] > 690 and c[0] < 60 or 'RADIUS' in n or 'RAIL_7' in n or n.startswith('SPZ_SEAT'):
            v[:, :2] += [-17.2, -347]; node = 'frame'
        elif n.startswith(('SPZ_CHAIN_1', 'SPZ_CHAIN_LINK')) or (n.startswith('COMPOUND') and max(hi - lo) < 25 and 48 < c[2] < 54):
            mat, err = 'steel', .4
            if c[0] > 0:                              # on the chainring
                v[:, 1] -= 347; node = 'frame'
            elif c[0] < -444:                         # on the cassette and derailleur
                v[:, :2] += rear; node = 'rearWheel'
            else:                                     # the two free runs, sheared as the axle moves
                a = (-v[:, 0] / 444.3)[:, None]; v[:, :2] += (1 - a) * [0, -347.] + a * rear; node = 'chain'
        elif c[0] < -150:
            v[:, :2] += rear
            if n.startswith(WHEEL):
                node = 'rearTyre'
            elif n.startswith(HUB) or disc or n == 'SOLID':
                node = 'rearWheel'
            else:
                for node, ax in (('seatstay29er', AX0), ('seatstayMullet', AX_MULLET)):
                    a = np.radians(CALIPER_TURN[node]) if n.startswith(CALIPER) and c[1] > 380 and c[2] < 0 else 0
                    add(node, turn(v, AX0, ax, a), f, mat, err)
                continue
        elif abs(c[0]) < 120:
            v[:, 1] -= 347; node = 'frame'
        else:
            print('skipped', i, n); continue
        add(node, v, f, mat, err)


if __name__ == '__main__':
    frame_parts(); donor_parts()
    with ProcessPoolExecutor() as ex:
        done = [r for r in ex.map(process, JOBS, chunksize=4) if r]
    scene = trimesh.Scene(); groups = {}
    for node, mat, v, n, f in done:
        groups.setdefault((node, mat), []).append((v, n, f))
    mats = {k: trimesh.visual.material.PBRMaterial(name=k, baseColorFactor=np.array([*c, 1.]), metallicFactor=m, roughnessFactor=r) for k, (c, m, r) in MATS.items()}
    for node in FRAMES:
        scene.graph.update(frame_from='world', frame_to=node); total = 0
        for (nd, mat), items in groups.items():
            if nd != node:
                continue
            off = np.cumsum([0] + [len(v) for v, _, _ in items])
            m = trimesh.Trimesh(np.vstack([v for v, _, _ in items]), np.vstack([f + o for (_, _, f), o in zip(items, off)]),
                                vertex_normals=np.vstack([n for _, n, _ in items]), process=False)
            m.visual = trimesh.visual.TextureVisuals(material=mats[mat]); total += len(m.faces)
            scene.add_geometry(m, node_name=f'{node}_{mat}', geom_name=f'{node}_{mat}', parent_node_name=node)
        print(node, total)
    open(sys.argv[1], 'wb').write(scene.export(file_type='glb', include_normals=True))
