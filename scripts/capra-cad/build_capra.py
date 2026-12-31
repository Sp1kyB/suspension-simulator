"""Parametric CadQuery model of a YT Capra MX (size M) style enduro bike.

Axes: +X forward, +Z up, +Y rider's left (drive side is -Y). Units mm, origin at the BB.
Frame outlines were traced from a side-on product photo; pivots come from kin.py.

Run:  python build_capra.py            (writes STEP, GLB and measurements.json)
"""
import json
import math
import sys

import cadquery as cq
import numpy as np

import kin
import pivots

P = pivots.P
V = cq.Vector

# ---------------------------------------------------------------- geometry inputs
REACH, STACK = 444.0, 636.0
HEAD_ANGLE = 64.0
HT_LEN = 110.0
CHAINSTAY, WHEELBASE = 433.0, 1223.0
BB_DROP_F, BB_DROP_R = 30.0, 12.0
SEAT_TUBE = 420.0
FORK_OFFSET = 44.0
R_FRONT, R_REAR = 376.0, 358.0          # tyre outer radius, 29 x 2.5 / 27.5 x 2.4
TRAVEL_F = 170.0
CRANK = 170.0                           # level cranks, so the rider stands with feet even
PEDAL_Y = 150.0                         # middle of each pedal platform from the centreline
POST = 96.0                             # seatpost extension: saddle down for descending
BAR_HALF_WIDTH, GRIP_INNER = 400.0, 262.0
FRONT_ROTOR_Y = 43.0                    # inboard of the fork leg, which starts at 48
# caliper centre from the front axle: ahead (+) / up, in the fork's own frame
CAL_AHEAD, CAL_UP, CAL_HALF = -93.0, 50.0, 30.0

ha = math.radians(HEAD_ANGLE)
STEER_D = np.array([math.cos(ha), -math.sin(ha)])      # down the steerer
STEER_N = np.array([math.sin(ha), math.cos(ha)])       # forward, normal to it
HT_TOP = np.array([REACH, STACK])
HT_BOT = HT_TOP + HT_LEN * STEER_D
_t = (HT_BOT[1] + FORK_OFFSET * STEER_N[1] - BB_DROP_F) / -STEER_D[1]
FRONT_AXLE = HT_BOT + _t * STEER_D + FORK_OFFSET * STEER_N
REAR_AXLE = kin.A0

# seat post line: passes through the seat-tube top and the effective-top-tube point
_st_dir = np.array([-69.0, 414.0])
ST_TOP = _st_dir / np.linalg.norm(_st_dir) * SEAT_TUBE
ETT_POINT = np.array([REACH - 587.0, STACK])
POST_DIR = (ETT_POINT - ST_TOP) / np.linalg.norm(ETT_POINT - ST_TOP)

# ---------------------------------------------------------------- colours
YELLOW = (0.98, 0.69, 0.02)
BLACK = (0.035, 0.035, 0.04)
ANOD = (0.08, 0.08, 0.09)
RUBBER = (0.055, 0.055, 0.058)
SILVER = (0.66, 0.67, 0.69)
STEEL = (0.38, 0.39, 0.41)
BLUE = (0.05, 0.35, 0.75)


# ---------------------------------------------------------------- primitives
def v3(p, y=0.0):
    return V(float(p[0]), float(y), float(p[1]))


def cyl(a, b, r):
    a, b = V(*a), V(*b)
    d = b - a
    return cq.Solid.makeCylinder(r, d.Length, a, d.normalized())


def rod2(p, q, r, y=0.0):
    return cyl((p[0], y, p[1]), (q[0], y, q[1]), r)


def lat(p, r, y0, y1):
    """Cylinder along Y (pivot bolts, hubs, bosses)."""
    return cyl((p[0], y0, p[1]), (p[0], y1, p[1]), r)


def ring(p, r_out, r_in, y, t):
    o = lat(p, r_out, y - t / 2, y + t / 2)
    return o.cut(lat(p, r_in, y - t, y + t))


def sweep_poly(pts, r):
    """Round tube through a list of 3D points, with ball joints."""
    out = [cyl(a, b, r) for a, b in zip(pts, pts[1:])]
    out += [cq.Solid.makeSphere(r, V(*p), angleDegrees1=-90, angleDegrees2=90,
                                angleDegrees3=360) for p in pts[1:-1]]
    return cq.Compound.makeCompound(out)


def hose(pts, r):
    path = cq.Edge.makeSpline([V(*p) for p in pts])
    circle = cq.Wire.makeCircle(r, V(*pts[0]), path.tangentAt(0))
    return cq.Solid.sweep(cq.Face.makeFromWires(circle), path)


def beam(stations):
    """Smooth rectangular-section member. stations = [(x, y, z, height, thickness)]."""
    wires = []
    pts = [np.array([s[0], s[1], s[2]]) for s in stations]
    for i, s in enumerate(stations):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        ang = math.atan2(d[2], d[0])
        up = np.array([-math.sin(ang), 0, math.cos(ang)])
        side = np.array([0.0, 1.0, 0.0])
        h, t = s[3] / 2, s[4] / 2
        sec = [pts[i] + side * (t * math.copysign(abs(math.cos(q)) ** 0.62, math.cos(q)))
               + up * (h * math.copysign(abs(math.sin(q)) ** 0.62, math.sin(q)))
               for q in np.linspace(0, 2 * math.pi, 20, endpoint=False)]
        wires.append(cq.Wire.assembleEdges(
            [cq.Edge.makeSpline([V(*p) for p in sec], periodic=True)]))
    return cq.Solid.makeLoft(wires, len(wires) == 2)


def front_triangle():
    import smooth
    head = cyl(v3(HT_BOT).toTuple(), v3(HT_TOP).toTuple(), 31)
    bbshell = lat((0, 0), 36, -46, 46)
    boss = lat(P["R"], 17, -42, 42)                 # rocker pivot
    body = smooth.front_shell().fuse(head, bbshell, boss)
    body = body.cut(cyl(v3(HT_BOT - 20 * STEER_D).toTuple(),
                        v3(HT_BOT - 160 * STEER_D).toTuple(), 26))
    body = body.cut(lat((0, 0), 24, -60, 60)).clean()
    guard = smooth.guard()
    seat_clamp = rod2(ST_TOP - 4 * POST_DIR, ST_TOP + 14 * POST_DIR, 21)
    cups = cq.Compound.makeCompound([
        rod2(HT_TOP, HT_TOP - 12 * STEER_D, 31),
        rod2(HT_BOT, HT_BOT + 9 * STEER_D, 34)])
    return body, guard, seat_clamp, cups


# ---------------------------------------------------------------- suspension
def pose(rise):
    """Linkage state at a given vertical rear-axle travel."""
    if rise <= 0.01:
        st = dict(A=REAR_AXLE, H=P["H"], S=P["S"], U=P["U"], phi=0.0, psi=0.0)
    else:
        st = dict(kin.sweep(P, travel=rise)[0][-1])
    line = st["U"] - P["F"]                       # shock and clevis are collinear
    st["E"] = P["F"] + line / np.linalg.norm(line) * (np.linalg.norm(line) - kin.CLEVIS)
    return st


def carry(q, p0, p1, ang):
    """Move point q rigidly with a body that went p0 -> p1 and turned by ang."""
    return p1 + kin.rot(np.asarray(q, float) - p0, ang)


def rear_triangle(st):
    M, H, S, A = P["M"], st["H"], st["S"], st["A"]
    cs_ang = math.atan2(*(H - M)[::-1]) - math.atan2(*(P["H"] - M)[::-1])
    ss_ang = math.atan2(*(S - H)[::-1]) - math.atan2(*(P["S"] - P["H"])[::-1])
    cs = lambda q: carry(q, M, M, cs_ang)
    ss = lambda q: carry(q, P["H"], H, ss_ang)

    def place(solid, p0, p1, ang):
        """Rigid move in the side plane: p0 -> p1, turned by ang."""
        o = V(float(p0[0]), 0, float(p0[1]))
        turned = solid.rotate(o, o + V(0, 1, 0), -math.degrees(ang))
        d = p1 - p0
        return turned.translate(V(float(d[0]), 0, float(d[1])))

    import smooth
    parts, bolts = [], []
    for side in (-1, 1):
        parts.append(place(smooth.rear_member(smooth.CHAINSTAY, smooth.CS_PLAN, side), M, M, cs_ang))
        parts.append(place(smooth.rear_member(smooth.SEATSTAY, smooth.SS_PLAN, side), P["H"], H, ss_ang))
        for k in ("S", "U"):
            parts.append(lat(ss(P[k]), 17, side * 30, side * 42))
        for p, r in ((ss(P["H"]), 11), (M, 13)):
            y = 66 if r == 13 else 86
            bolts.append(lat(p, r, side * (y - 9), side * y))
    bridge_a = cs((-50, 36))
    bridge_b = ss((-78, 180))
    parts.append(lat(bridge_a, 17, -58, 58))
    parts.append(lat(bridge_b, 8, -36, 36))
    parts.append(lat(M, 17, -55, 55))                    # main pivot axle housing
    axle = lat(A, 8, -88, 88)
    return (cq.Compound.makeCompound(parts), cq.Compound.makeCompound(bolts), axle)


def rocker(st):
    """Short rocker link R-S, and the shock clevis from the seatstay pivot U to eye E."""
    S, R, U, E = st["S"], P["R"], st["U"], st["E"]
    u = (U - E) / np.linalg.norm(U - E)
    mid = E + u * 26
    arms, black, bolts = [], [], []
    for side in (-1, 1):
        y = side * 48
        arms.append(beam([(S[0], y, S[1], 26, 11), ((S[0] + R[0]) / 2, y, (S[1] + R[1]) / 2, 30, 11),
                          (R[0], y, R[1], 32, 11)]))
        arms.append(lat(S, 15, y - 5.5, y + 5.5))
        arms.append(lat(R, 18, y - 5.5, y + 5.5))
        black.append(beam([(U[0], side * 48, U[1], 28, 10), (mid[0], side * 34, mid[1], 22, 9),
                           (E[0], side * 17, E[1], 22, 9)]))
        black.append(lat(U, 16, side * 43, side * 53))
        for p, r in ((R, 10), (S, 8.5), (U, 9)):
            bolts.append(lat(p, r, side * 53, side * 57))
        bolts.append(lat(S, 6, side * 36, side * 53))
    bolts.append(lat(R, 9, -53, 53))
    black.append(lat(E, 7, -22, 22))
    return (cq.Compound.makeCompound(arms), cq.Compound.makeCompound(black),
            cq.Compound.makeCompound(bolts))


def shock(st):
    F, E = P["F"], st["E"]
    u = (E - F) / np.linalg.norm(E - F)
    L = np.linalg.norm(E - F)
    n = np.array([u[1], -u[0]])
    if n[1] < 0:
        n = -n
    at = lambda d, o=0.0: F + u * d + n * o
    body = cq.Compound.makeCompound([
        lat(F, 14, -20, 20), rod2(at(6), at(34), 22), rod2(at(34), at(128), 29),
        rod2(at(128), at(146), 24), lat(E, 12, -13, 13),
        rod2(at(20, 20), at(20, 44), 13),                  # piggyback bridge
        rod2(at(8, 47), at(108, 47), 18)])
    shaft = rod2(at(140), at(L - 16), 9)
    eye = rod2(at(L - 22), at(L), 13)
    knobs = cq.Compound.makeCompound([rod2(at(-10, 47), at(8, 47), 10),
                                      rod2(at(108, 47), at(118, 47), 8)])
    tab = cq.Compound.makeCompound(
        [beam([(F[0], s * 24, F[1], 24, 8), (F[0] + 30, s * 24, F[1] - 6, 36, 8)])
         for s in (-1, 1)])
    bolt = lat(F, 6, -30, 30)
    return body, shaft, eye, knobs, tab, bolt


def fork(travel=0.0):
    """170 mm single-crown fork; `travel` slides the lowers up the stanchions."""
    d, n = STEER_D, STEER_N
    crown_c = HT_BOT + 23 * d
    axle = FRONT_AXLE - d * travel
    leg = lambda s: FRONT_AXLE - d * s          # s = distance up the leg from the axle
    s_crown = float(np.dot(FRONT_AXLE - (crown_c + FORK_OFFSET * n), d))
    st, low, cr, deco = [], [], [], []
    for side in (-1, 1):
        y = side * 66
        st.append(rod2(leg(150 + travel), leg(s_crown + 8), 19, y))
        low.append(rod2(axle - d * -32, axle - d * 330, 27, y))
        low.append(rod2(axle + d * 24, axle - d * 34, 21, y))
        deco.append(rod2(axle - d * 326, axle - d * 342, 25, y))        # wiper seals
        cr.append(rod2(leg(s_crown - 14), leg(s_crown + 14), 27, y))
        deco.append(rod2(leg(s_crown + 14), leg(s_crown + 22), 12 if side < 0 else 16, y))
    c2 = leg(s_crown)
    cr.append(beam([(c2[0], -66, c2[1], 28, 36), (c2[0], 66, c2[1], 28, 36)]))
    cr.append(beam([(crown_c[0], 0, crown_c[1], 28, 70), (c2[0], 0, c2[1], 28, 70)]))
    a = axle - d * 318 + n * 26
    low.append(sweep_poly([(a[0], -66, a[1]), (a[0] + 36 * n[0], -40, a[1] + 36 * n[1]),
                           (a[0] + 46 * n[0], 0, a[1] + 46 * n[1]),
                           (a[0] + 36 * n[0], 40, a[1] + 36 * n[1]), (a[0], 66, a[1])], 11))
    steerer = rod2(crown_c, HT_TOP - 52 * d, 19)
    thru = lat(axle, 9, -84, 84)
    return (cq.Compound.makeCompound(st), cq.Compound.makeCompound(low),
            cq.Compound.makeCompound(cr), steerer, cq.Compound.makeCompound(deco), thru)


# ---------------------------------------------------------------- wheels
def wheel(c, radius, tyre_r, hub_half, rim_r):
    cx, cz = float(c[0]), float(c[1])
    O, Y = V(cx, 0, cz), V(0, 1, 0)
    carcass_r = radius - 5
    tyre = cq.Solid.makeTorus(carcass_r - tyre_r, tyre_r, O, Y)
    knobs = []
    count = int(2 * math.pi * radius / 34)
    for row, yoff, rr, w, ln in ((0, 0, radius - 2.5, 14, 13), (1, 21, radius - 9, 10, 17),
                                 (1, -21, radius - 9, 10, 17)):
        proto = cq.Solid.makeBox(ln, w, 8, V(-ln / 2, yoff - w / 2, rr - 6))
        if yoff:
            proto = proto.rotate(V(0, yoff, rr - 2), V(1, yoff, rr - 2), -32 * np.sign(yoff))
        for i in range(count):
            ang = 360 * (i + 0.5 * row) / count
            knobs.append(proto.rotate(V(0, 0, 0), V(0, 1, 0), ang).moved(cq.Location(O)))
    rim = ring((cx, cz), rim_r + 6, rim_r - 17, 0, 34)
    hub = [lat((cx, cz), 22, -hub_half + 14, hub_half - 14),
           lat((cx, cz), 30, -hub_half + 16, -hub_half + 22),
           lat((cx, cz), 30, hub_half - 22, hub_half - 16),
           lat((cx, cz), 12, -hub_half, hub_half)]
    spokes = []
    for i in range(32):
        a = 2 * math.pi * i / 32
        side = 1 if i % 2 else -1
        a_hub = a + (0.55 if (i // 2) % 2 else -0.55)
        p0 = (cx + 29 * math.cos(a_hub), side * (hub_half - 19), cz + 29 * math.sin(a_hub))
        p1 = (cx + (rim_r - 15) * math.cos(a), side * 3, cz + (rim_r - 15) * math.sin(a))
        spokes.append(cyl(p0, p1, 1.1))
    mk = cq.Compound.makeCompound
    return tyre, mk(knobs), rim, mk(hub), mk(spokes)


def rotor(c, r, y):
    body = ring(c, r, r - 17, y, 2.2)
    for i in range(24):
        a = 2 * math.pi * i / 24
        body = body.cut(lat((c[0] + (r - 8) * math.cos(a), c[1] + (r - 8) * math.sin(a)),
                            4.2, y - 4, y + 4))
    carrier = [ring(c, 33, 14, y, 3)]
    for i in range(6):
        a = 2 * math.pi * i / 6
        carrier.append(rod2((c[0] + 27 * math.cos(a), c[1] + 27 * math.sin(a)),
                            (c[0] + (r - 14) * math.cos(a + .55),
                             c[1] + (r - 14) * math.sin(a + .55)), 3.5, y))
    return body, cq.Compound.makeCompound(carrier)


# ---------------------------------------------------------------- drivetrain
def sprocket(c, r, y, t, teeth, inner):
    pts = []
    for i in range(teeth * 2):
        a = math.pi * i / teeth
        rr = r if i % 2 == 0 else r - 6
        pts.append((c[0] + rr * math.cos(a), c[1] + rr * math.sin(a)))
    s = cq.Workplane("XZ", origin=(0, y + t / 2, 0)).polyline(pts).close().extrude(t).val()
    return s.cut(lat(c, inner, y - t, y + t))


def drivetrain(st):
    A = st["A"]
    ring_r = 66.0
    chainring = sprocket((0, 0), ring_r, -52, 4, 32, 45)
    spider = [rod2((0, 0), (52 * math.cos(a), 52 * math.sin(a)), 8, -50)
              for a in np.linspace(0.3, 0.3 + 2 * math.pi, 5)[:-1]]
    spider.append(lat((0, 0), 24, -60, -46))
    cassette = []
    for i, (r, teeth) in enumerate(zip((106, 90, 76, 64, 54, 45, 37, 31, 26, 22),
                                       (52, 44, 36, 30, 26, 22, 18, 15, 12, 10))):
        cassette.append(sprocket(A, r, -36 - i * 4.2, 2.0, teeth, max(r - 16, 14)))
    cassette.append(lat(A, 18, -76, -34))

    spindle = lat((0, 0), 15, -86, 86)
    cranks, pedals = [spindle], []
    for side, sgn in ((-1, 1), (1, -1)):
        tip = (CRANK * sgn, 0.0)
        y = side * 82
        cranks.append(beam([(0, y, 0, 46, 15), (tip[0] * .5, y, 0, 30, 14),
                            (tip[0], y, 0, 34, 14)] if sgn > 0 else
                           [(tip[0], y, 0, 34, 14), (tip[0] * .5, y, 0, 30, 14),
                            (0, y, 0, 46, 15)]))
        pedals.append(lat(tip, 7, side * 88, side * 112))
        pedals.append(beam([(tip[0] - 55, side * PEDAL_Y, 0, 14, 100),
                            (tip[0] + 55, side * PEDAL_Y, 0, 14, 100)]))

    guide = beam([(-20, -52, ring_r + 8, 14, 16), (25, -52, ring_r + 6, 14, 16)])

    y_ch = -55.0
    top_cog, up_c, lo_c = 40.0, (A[0] + 22, A[1] - 92), (A[0] + 36, A[1] - 172)
    mech = cq.Compound.makeCompound([
        rod2((A[0] - 2, A[1] - 6), (A[0] + 8, A[1] - 62), 12, -86),
        rod2((A[0] + 8, A[1] - 62), up_c, 13, -76),
        beam([(lo_c[0], -68, lo_c[1], 24, 6), (up_c[0], -68, up_c[1], 30, 6)])])
    pulleys = cq.Compound.makeCompound(
        [sprocket(up_c, 26, y_ch, 3, 14, 7), sprocket(lo_c, 28, y_ch, 3, 14, 7)])

    def arc(c, r, a0, a1, n=14):
        return [(c[0] + r * math.cos(a), y_ch, c[1] + r * math.sin(a))
                for a in np.radians(np.linspace(a0, a1, n))]

    loop = (arc(A, top_cog, 250, 92)                 # around the cog
            + arc((0, 0), ring_r - 3, 92, -92)       # around the chainring
            + arc(lo_c, 27, 270, 160, 8)             # lower pulley
            + arc(up_c, 26, -20, 70, 6))
    loop.append(loop[0])
    chain = sweep_poly(loop, 3.6)
    return (chainring, cq.Compound.makeCompound(spider), cq.Compound.makeCompound(cassette),
            cq.Compound.makeCompound(cranks), cq.Compound.makeCompound(pedals), guide,
            mech, pulleys, chain)


def brakes(st, front_travel=0.0):
    A, F_ax = st["A"], FRONT_AXLE - STEER_D * front_travel
    y = 58.0
    cal_r = A + 88 * np.array([math.cos(math.radians(62)), math.sin(math.radians(62))])
    up = -STEER_D
    cal_f = F_ax + STEER_N * CAL_AHEAD + up * CAL_UP        # behind the fork leg
    cals = [beam([(cal_r[0] - 30, 58, cal_r[1] + 14, 26, 34),
                  (cal_r[0] + 30, 58, cal_r[1] - 14, 26, 34)]),
            beam([(*(cal_f - up * CAL_HALF)[:1], FRONT_ROTOR_Y, (cal_f - up * CAL_HALF)[1], 34, 30),
                  (*(cal_f + up * CAL_HALF)[:1], FRONT_ROTOR_Y, (cal_f + up * CAL_HALF)[1], 34, 30)])]
    # mounting lug into the back of the leg, its own part so the caliper body stays measurable
    lug = beam([((cal_f + STEER_N * 12)[0], 54, (cal_f + STEER_N * 12)[1], 16, 10),
                ((cal_f + STEER_N * 70)[0], 54, (cal_f + STEER_N * 70)[1], 16, 10)])
    r_body, r_car = rotor(A, 101.5, y)
    f_body, f_car = rotor(F_ax, 110.0, FRONT_ROTOR_Y)
    mk = cq.Compound.makeCompound
    return mk([r_body, f_body]), mk([r_car, f_car]), mk(cals), lug


# ---------------------------------------------------------------- cockpit / saddle
# Fixed/moving join: fork frame (ahead, up from the crown), then Y. Behind the left stanchion, the
# only line the arch, the lowers and the tyre never sweep through as the fork compresses
HOSE_TOP = (-40.0, -5.0, 55.0)


def fork_point(ahead, up):
    """Side-view point in the CAD fork's frame: origin where the app mounts its crown."""
    crown = FRONT_AXLE - STEER_N * 44.0 - STEER_D * 583.0
    return crown + STEER_N * ahead - STEER_D * up


def banjo_up():
    return -583.0 + CAL_UP + CAL_HALF


def front_hose(front_travel=0.0):
    """Behind the crown to the caliper, down the back of the left leg."""
    route = [HOSE_TOP, (-40, -60, 60), (-35, -130, 61), (-32, -330, 61), (-38, -440, 58),
             (44.0 + CAL_AHEAD, banjo_up(), FRONT_ROTOR_Y + 8)]
    pts = []
    for ahead, up, y in route:
        p = fork_point(ahead, up)
        pts.append((p[0], y, p[1]))
    return hose(pts, 2.8)


def cockpit():
    d, n = STEER_D, STEER_N
    stem_c = HT_TOP - 34 * d
    bar_c = stem_c + n * 40
    spacers = rod2(HT_TOP - 12 * d, HT_TOP - 18 * d, 22)
    stem = cq.Compound.makeCompound([
        rod2(HT_TOP - 18 * d, HT_TOP - 54 * d, 23),
        beam([(stem_c[0], 0, stem_c[1], 30, 42), (bar_c[0], 0, bar_c[1], 30, 46)]),
        lat(bar_c, 21, -26, 26)])
    x, z = float(bar_c[0]), float(bar_c[1])
    path = [(x - 26, -BAR_HALF_WIDTH, z + 36), (x - 12, -250, z + 32), (x + 4, -90, z + 24),
            (x, -40, z), (x, 40, z), (x + 4, 90, z + 24), (x - 12, 250, z + 32),
            (x - 26, BAR_HALF_WIDTH, z + 36)]
    bar = sweep_poly(path, 13)
    grips, levers = [], []
    for s in (-1, 1):
        a = np.array((x - 26, s * BAR_HALF_WIDTH, z + 36))
        b = np.array((x - 13.5, s * GRIP_INNER, z + 32.5))
        grips.append(cyl(tuple(a), tuple(b), 17.5))
        levers.append(cyl((x - 7, s * 240, z + 32), (x + 6, s * 232, z + 30), 16))
        levers.append(sweep_poly([(x + 6, s * 235, z + 30), (x + 44, s * 262, z + 18),
                                  (x + 40, s * 345, z + 16)], 5.5))
    # The front hose is in two pieces: the fixed one here goes over the crown to its left side,
    # where front_hose() carries it on down to the caliper
    over = [(*fork_point(ahead, up), y) for ahead, up, y in
            ((46, 6, -30), (24, 14, 46), (-18, 8, 56), HOSE_TOP)]
    hoses = [hose([(x + 8, -232, z + 36), (x + 90, -90, z + 30), (x + 100, -30, z - 60),
                         *[(px, y, pz) for px, pz, y in over]], 2.8),
             hose([(x + 8, 232, z + 36), (x + 75, 80, z + 40),
                         (HT_TOP[0] + 34, 34, HT_TOP[1] - 30)], 2.8)]
    mk = cq.Compound.makeCompound
    return spacers, stem, bar, mk(grips), mk(levers), mk(hoses)


def seat(extension):
    top = ST_TOP + POST_DIR * extension
    lower = rod2(ST_TOP, ST_TOP + POST_DIR * (extension * 0.35), 17.5)
    upper = rod2(ST_TOP + POST_DIR * (extension * 0.3), top, 15.5)
    head = lat(top, 13, -24, 24)
    x, z = float(top[0]), float(top[1])
    rails = cq.Compound.makeCompound(
        [sweep_poly([(x - 90, s * 34, z + 34), (x - 30, s * 22, z + 8),
                     (x + 40, s * 22, z + 10), (x + 105, s * 6, z + 30)], 3.6)
         for s in (-1, 1)])
    wires = []
    for dx, w, h, dz in ((-120, 130, 16, 46), (-80, 138, 28, 40), (-20, 90, 24, 36),
                         (50, 46, 22, 38), (110, 34, 20, 38), (150, 22, 10, 36)):
        pts = [V(x + dx, w / 2 * math.cos(a), z + dz + h / 2 * math.sin(a))
               for a in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
        wires.append(cq.Wire.assembleEdges(
            [cq.Edge.makeSpline(pts, periodic=True)]))
    saddle = cq.Solid.makeLoft(wires)
    return lower, upper, head, rails, saddle


# ---------------------------------------------------------------- assembly
def build(rear_travel=0.0, fork_travel=0.0, post=POST):
    st = pose(rear_travel)
    groups = {}

    def add(group, name, shape, col):
        groups.setdefault(group, []).append((name, shape, col))

    body, guard, clamp, cups = front_triangle()
    add("front_triangle", "frame", body, YELLOW)
    add("front_triangle", "downtube_guard", guard, BLACK)
    add("front_triangle", "seat_clamp", clamp, ANOD)
    add("front_triangle", "headset", cups, ANOD)

    rt, rt_bolts, axle = rear_triangle(st)
    add("rear_triangle", "swingarm_yellow", rt, YELLOW)
    add("rear_triangle", "pivot_bolts", rt_bolts, BLACK)
    add("rear_triangle", "rear_axle", axle, ANOD)

    arms, yoke, bolts = rocker(st)
    add("linkage", "rocker", arms, YELLOW)
    add("linkage", "shock_clevis", yoke, BLACK)
    add("linkage", "rocker_bolts", bolts, ANOD)

    for name, shp, col in zip(("shock_body", "shock_shaft", "shock_eye", "shock_dials",
                               "shock_mount", "shock_bolt"), shock(st),
                              (ANOD, BLACK, ANOD, BLUE, YELLOW, STEEL)):
        add("shock", name, shp, col)

    for name, shp, col in zip(("stanchions", "lowers", "crown", "steerer", "fork_dials",
                               "front_axle"), fork(fork_travel),
                              (BLACK, ANOD, ANOD, ANOD, BLUE, ANOD)):
        add("fork", name, shp, col)

    f_ax = FRONT_AXLE - STEER_D * fork_travel
    for tag, c, r, tr, hh, rim in (("front_wheel", f_ax, R_FRONT, 31.5, 55, 311),
                                   ("rear_wheel", st["A"], R_REAR, 30.5, 74, 292)):
        for name, shp, col in zip(("tyre", "knobs", "rim", "hub", "spokes"),
                                  wheel(c, r, tr, hh, rim),
                                  (RUBBER, RUBBER, ANOD, ANOD, STEEL)):
            add(tag, f"{tag}_{name}", shp, col)

    for name, shp, col in zip(("chainring", "spider", "cassette", "cranks", "pedals",
                               "chain_guide", "derailleur", "pulleys", "chain"),
                              drivetrain(st),
                              (BLACK, ANOD, STEEL, ANOD, BLACK, BLACK, ANOD, BLACK, STEEL)):
        add("drivetrain", name, shp, col)

    for name, shp, col in zip(("rotors", "rotor_carriers", "calipers", "caliper_lug"),
                              brakes(st, fork_travel), (SILVER, ANOD, BLACK, ANOD)):
        add("brakes", name, shp, col)
    add("front_hose", "front_hose", front_hose(fork_travel), BLACK)

    for name, shp, col in zip(("spacers", "stem", "handlebar", "grips", "levers", "hoses"),
                              cockpit(), (ANOD, ANOD, ANOD, BLACK, BLACK, BLACK)):
        add("cockpit", name, shp, col)

    for name, shp, col in zip(("post_lower", "post_upper", "post_head", "rails", "saddle"),
                              seat(post), (ANOD, BLACK, ANOD, ANOD, BLACK)):
        add("seat", name, shp, col)
    return groups, st


def to_assembly(groups):
    top = cq.Assembly(name="capra_mx_m")
    for g, items in groups.items():
        sub = cq.Assembly(name=g)
        for name, shape, col in items:
            sub.add(cq.Workplane("XY").add(shape), name=name, color=cq.Color(*col))
        top.add(sub)
    return top


def grip_centre():
    """Middle of the grips, side view."""
    d, n = STEER_D, STEER_N
    bar = HT_TOP - 34 * d + n * 40
    return bar + np.array([-19.75, 34.25])


def measurements():
    st_len = float(np.linalg.norm(ST_TOP))
    post_at_stack = ST_TOP + POST_DIR * ((STACK - ST_TOP[1]) / POST_DIR[1])
    out, _ = kin.sweep(P)
    mid, lr, rise, comp = kin.lr_curve(out)
    return dict(
        reach=REACH, stack=STACK, head_tube=HT_LEN, head_angle=HEAD_ANGLE,
        effective_top_tube=float(REACH - post_at_stack[0]),
        seat_tube_cc=st_len,
        seat_angle_effective=math.degrees(math.atan2(STACK, -post_at_stack[0])),
        chainstay=float(np.linalg.norm(REAR_AXLE)),
        wheelbase=float(FRONT_AXLE[0] - REAR_AXLE[0]),
        front_axle=[float(a) for a in FRONT_AXLE], rear_axle=[float(a) for a in REAR_AXLE],
        bb_height=float((R_FRONT - FRONT_AXLE[1] + R_REAR - REAR_AXLE[1]) / 2),
        rear_travel=float(rise[-1]), shock_stroke=float(comp[-1]),
        shock_eye_to_eye=float(np.linalg.norm(P["F"] - pose(0)["E"])),
        clevis_length=kin.CLEVIS,
        leverage_start=float(lr[0]), leverage_end=float(lr[-1]),
        pivots={k: [float(a) for a in v] for k, v in P.items()},
        curve=dict(travel=[round(float(a), 1) for a in mid[::2]],
                   leverage=[round(float(a), 3) for a in lr[::2]]),
    )


if __name__ == "__main__":
    groups, _ = build()
    asm = to_assembly(groups)
    asm.export("capra_mx_m.step")
    asm.export("capra_mx_m.glb", tolerance=0.3, angularTolerance=0.25)
    m = measurements()
    json.dump(m, open("measurements.json", "w"), indent=1)
    for k, v in m.items():
        if k not in ("curve", "pivots"):
            print(k, v)
    bad = [n for items in groups.values() for n, s, _ in items if not s.isValid()]
    print("invalid solids:", bad)
