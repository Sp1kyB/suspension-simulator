"""Writes the app's Capra model: one GLB with a node per moving part, and its pose table.

Needs: pip install cadquery scipy trimesh. Run from this folder:
    python export_app.py
    npx @gltf-transform/cli@4.5.1 weld capra-raw.glb weld.glb
    npx @gltf-transform/cli@4.5.1 draco weld.glb ../../public/models/capra-mx-m.glb
    cp capraPoses.ts ../../src/scene/rigs/capraPoses.ts
"""
import math, sys
import numpy as np, trimesh, cadquery as cq
import build_capra as bc, kin
from pivots import P

groups, st0 = bc.build()
g = {(grp, n): (s, c) for grp, items in groups.items() for n, s, c in items}
parts = {}                                   # node -> {colour: [shapes]}
# The app shows its own CAD fork and shock once they load, hiding every "simple*" node. Each rides
# on the moving part named here; the yoke, mount bolts, caliper and wheels are never hidden.
CHILD_OF = {"rearRim": "rearWheel", "simpleForkLower": "forkLower", "simpleShockBody": "shockBody",
            "simpleShockShaft": "clevis"}
def add(node, shape, col):
    parts.setdefault(node, {}).setdefault(tuple(col), []).append(shape)
kids = lambda key: list(g[key][0])           # compound children keep build order
col = lambda key: g[key][1]

for (grp, n), (s, c) in g.items():
    if grp in ("front_triangle", "cockpit", "seat"):
        add("frame", s, c)
    elif grp == "front_wheel":
        add("frontWheel", s, c)
    elif grp == "rear_wheel":
        # rim, tyre and spokes apart from the hub, so the app can fit the 29" size
        add("rearWheel" if n.endswith("_hub") else "rearRim", s, c)
    elif grp == "front_hose":
        add("frontHose", s, c)
# rear triangle: per side [chainstay, seatstay, S lug, U lug], then two bridges and the M axle
rt = kids(("rear_triangle", "swingarm_yellow"))
assert len(rt) == 11
for i, node in enumerate(["chainstay", "seatstay", "seatstay", "seatstay"] * 2 + ["chainstay", "seatstay", "frame"]):
    add(node, rt[i], col(("rear_triangle", "swingarm_yellow")))
for i, s in enumerate(kids(("rear_triangle", "pivot_bolts"))):   # H, M, H, M
    add("seatstay" if i % 2 == 0 else "frame", s, bc.BLACK)
add("seatstay", g[("rear_triangle", "rear_axle")][0], bc.ANOD)
for s in kids(("linkage", "rocker")):
    add("rocker", s, bc.YELLOW)
yoke = kids(("linkage", "shock_clevis"))
for s in yoke:
    add("clevis", s, bc.BLACK)
bolts = kids(("linkage", "rocker_bolts"))     # per side [R, S, U, S inner], then R axle
assert len(bolts) == 9
for i, s in enumerate(bolts):
    add("seatstay" if i in (2, 6) else "rocker", s, bc.ANOD)
body = kids(("shock", "shock_body"))
for i, s in enumerate(body):                  # child 4 is the moving eye's pin
    add("simpleShockShaft" if i == 4 else "simpleShockBody", s, col(("shock", "shock_body")))
add("simpleShockBody", g[("shock", "shock_dials")][0], bc.BLUE)
for n in ("shock_shaft", "shock_eye"):
    add("simpleShockShaft", *g[("shock", n)])
for n in ("shock_mount", "shock_bolt"):
    add("frame", *g[("shock", n)])
for n in ("stanchions", "crown", "steerer"):
    add("simpleForkUpper", *g[("fork", n)])
for n in ("lowers", "front_axle"):
    add("simpleForkLower", *g[("fork", n)])
for i, s in enumerate(kids(("fork", "fork_dials"))):   # wiper, dial, wiper, dial
    add("simpleForkLower" if i % 2 == 0 else "simpleForkUpper", s, bc.BLUE if i % 2 else bc.ANOD)
for n in ("chainring", "spider", "cranks", "pedals", "chain_guide"):
    add("frame", *g[("drivetrain", n)])
add("rearWheel", *g[("drivetrain", "cassette")])
for n in ("derailleur", "pulleys"):
    add("derailleur", *g[("drivetrain", n)])
for n, c in (("rotors", bc.SILVER), ("rotor_carriers", bc.ANOD)):
    r, f = kids(("brakes", n))
    add("rearWheel", r, c); add("frontWheel", f, c)
r_cal, f_cal = kids(("brakes", "calipers"))
add("seatstay", r_cal, bc.BLACK); add("forkLower", f_cal, bc.BLACK)
add("forkLower", g[("brakes", "caliper_lug")][0], bc.ANOD)

scene = trimesh.Scene()
mats = {}
tri = 0
for node, by_col in parts.items():
    parent = CHILD_OF.get(node, "world")
    if parent != "world":
        scene.graph.update(frame_from="world", frame_to=parent)
    scene.graph.update(frame_from=parent, frame_to=node)
    for k, (colour, shapes) in enumerate(by_col.items()):
        V, F = [], []
        n = 0
        for shape in shapes:
            # the long thin front hose would otherwise cost a tenth of the whole file
            v, f = shape.tessellate(*((2.0, 1.0) if node == "frontHose" else (0.7, 0.4)))
            V += [(p.x / 1000, p.z / 1000, -p.y / 1000) for p in v]
            F += [(a + n, b + n, c + n) for a, b, c in f]
            n += len(v)
        m = trimesh.Trimesh(np.array(V), np.array(F), process=True)
        if colour not in mats:
            rgb = colour[:3]
            metal = 0.1 if colour in (tuple(bc.YELLOW), tuple(bc.RUBBER), tuple(bc.BLACK)) else 0.6
            mats[colour] = trimesh.visual.material.PBRMaterial(
                name=f"m{len(mats)}", baseColorFactor=[*rgb, 1.0], metallicFactor=metal,
                roughnessFactor=0.9 if colour == tuple(bc.RUBBER) else 0.4)
        m.visual = trimesh.visual.TextureVisuals(material=mats[colour])
        tri += len(m.faces)
        scene.add_geometry(m, node_name=f"{node}_{k}", geom_name=f"{node}_{k}", parent_node_name=node)
open("capra-raw.glb", "wb").write(scene.export(file_type="glb"))
print("nodes", list(parts), "triangles", tri)

# pose table
out, _ = kin.sweep(P)
F = P["F"]
L0 = np.linalg.norm(P["U"] - F)
rows = [(0.0, *P["H"], *P["S"])]
last = 0.0
for s in out:
    stroke = L0 - np.linalg.norm(s["U"] - F)
    if stroke - last >= 2.0 or s is out[-1]:
        rows.append((stroke, *s["H"], *s["S"])); last = stroke
mm = lambda p: f"[{p[0]:.2f}, {p[1]:.2f}]"
lines = ["// Generated by scripts/capra-cad/export_app.py. Do not edit by hand.",
         "// Side view, mm from the bottom bracket (+x forward, +y up).", "",
         "export const CAPRA_PIVOTS = {"]
for name, p in (("main", P["M"]), ("horst0", P["H"]), ("rockerSeatstay0", P["S"]),
                ("rockerFrame", P["R"]), ("shockUpper0", P["U"]), ("shockLower", F), ("axle0", bc.REAR_AXLE),
                ("frontAxle0", bc.FRONT_AXLE)):
    lines.append(f"  {name}: {mm(p)},")
d = bc.STEER_D
up = -bc.STEER_D
along = lambda ahead, h: float(np.dot(bc.fork_point(ahead, h), up))
grip = bc.grip_centre()
lines += ["} as const;", "",
          "/** Tyre outer radius as modelled, a mullet. */",
          f"export const CAPRA_TYRE_RADIUS_MM = {{ front: {bc.R_FRONT:g}, rear: {bc.R_REAR:g} }} as const;",
          "/** Level cranks: pedal spindles fore and aft of the BB, and out from the centreline. */",
          f"export const CAPRA_PEDALS_MM = {{ crank: {bc.CRANK:g}, halfSpacing: {bc.PEDAL_Y:g} }} as const;",
          f"export const CAPRA_GRIP_MM = [{grip[0]:.1f}, {grip[1]:.1f}] as const;",
          "/** Front brake hose: how far up the fork axis its fixed end and its caliper end sit. */",
          f"export const CAPRA_HOSE_MM = {{ top: {along(*bc.HOSE_TOP[:2]):.2f}, bottom: {along(44.0 + bc.CAL_AHEAD, bc.banjo_up()):.2f} }} as const;",
          "",
          f"/** Unit vector the fork lowers slide along as the fork compresses. */",
          f"export const CAPRA_FORK_UP = [{-d[0]:.6f}, {-d[1]:.6f}] as const;",
          f"export const CAPRA_BB_HEIGHT_MM = {bc.measurements()['bb_height']:.1f};",
          "", "/** [shock stroke, Horst x, Horst y, rocker-seatstay x, rocker-seatstay y] */",
          "export const CAPRA_POSES: readonly (readonly [number, number, number, number, number])[] = ["]
lines += ["  [" + ", ".join(f"{v:.3f}" for v in r) + "]," for r in rows]
lines += ["];", ""]
open("capraPoses.ts", "w").write("\n".join(lines))
print("poses", len(rows), "max stroke", rows[-1][0])
