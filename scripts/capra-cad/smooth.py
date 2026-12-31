import cadquery as cq, numpy as np
import build_capra as bc
from OCP.TColgp import TColgp_Array1OfPnt
from OCP.gp import gp_Pnt
from OCP.Geom import Geom_BezierCurve
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeEdge
V=cq.Vector

# Outlines traced from the owner's Medium (square-on drive-side photo), rectified with a
# fitted camera (pnp.py) to 1.6 px per mm. Entries: (u, v, corner setback) in that image.
OUTER=[(50,464,4),(101,450,4),(110,482,6),(130,522,20),(198,580,50),(320,503,0),(776,178,40),(829,128,14),
       (908,95,10),(994,245,10),(904,293,8),(847,315,30),(800,385,70),(650,570,120),(550,830,110),
       (505,921,20),(455,1007,40),(409,1071,40),(364,1098,40),(286,1105,40),(230,1118,30),(160,1140,30),
       (115,1100,30),(112,1030,30),(155,898,60),(150,830,20),(130,715,60),(90,595,80)]
MAIN=[(760,265,18),(780,275,14),(667,446,90),(615,535,30),(550,565,14),(542,590,14),(572,622,22),
      (500,770,60),(435,865,45),(390,862,20),(264,841,30),(215,808,20),(190,720,40),(183,660,30),
      (220,630,30),(320,565,0),(500,445,40),(640,337,40)]
LOWER=[(227,903,20),(252,896,14),(391,937,34),(393,957,20),(364,1007,45),(314,1025,30),(236,1023,28),
       (218,985,30),(220,930,26)]
GUARD=[(500,940,10),(436,1057,45),(382,1107,45),(291,1128,8),(288,1108,8),(364,1098,30),(409,1071,30),(470,985,30)]
# front-view width of the frame at height z (mm) [estimate, judged from top and rear photos]
WIDTHS = [(-80, 92), (20, 92), (90, 76), (170, 58), (300, 52), (450, 52), (560, 60), (720, 66)]


def mm(u, v):
    return np.array([-110 + u / 1.6, 700 - v / 1.6])


def rounded(corners):
    return rounded_mm([mm(a, b) for a, b, _ in corners], [r / 1.6 for _, _, r in corners])


def rounded_mm(pts, rad):
    """Closed wire: straight runs joined by tangent cubic curves at each corner."""
    n=len(pts); ends=[]
    for i,p in enumerate(pts):
        a,c=pts[i-1],pts[(i+1)%n]
        la,lc=np.linalg.norm(a-p),np.linalg.norm(c-p)
        d=max(min(rad[i], la*0.49, lc*0.49), 0.3)
        ends.append((p+(a-p)/la*d, p, p+(c-p)/lc*d))
    v=lambda q: V(float(q[0]),0,float(q[1]))
    edges=[]
    for i,(s,p,e) in enumerate(ends):
        arr=TColgp_Array1OfPnt(1,4)
        for k,q in enumerate((s, s+(p-s)*0.62, e+(p-e)*0.62, e)):
            arr.SetValue(k+1, gp_Pnt(float(q[0]),0,float(q[1])))
        edges.append(cq.Edge(BRepBuilderAPI_MakeEdge(Geom_BezierCurve(arr)).Edge()))
        nxt=ends[(i+1)%n][0]
        if np.linalg.norm(nxt-e)>1e-4: edges.append(cq.Edge.makeLine(v(e),v(nxt)))
    return cq.Wire.assembleEdges(edges)


def extrude(wires, width):
    face = cq.Face.makeFromWires(wires[0], wires[1:])
    return cq.Solid.extrudeLinear(face.translate(V(0, -width / 2, 0)), V(0, width, 0))


def round_flanks(solid, radii):
    """Fillet the outlines of both side faces, taking the largest radius that builds."""
    flank = [f for f in solid.Faces()
             if f.geomType() in ("BSPLINE", "PLANE") and abs(f.normalAt().y) > 0.9]
    edges = [e for f in flank for e in f.Edges()]
    for r in radii:
        try:
            out = solid.fillet(r, edges)
            if out.isValid():
                return out, r
        except Exception:
            pass
    raise RuntimeError("no fillet radius worked")


def front_shell():
    body = extrude([rounded(OUTER), rounded(MAIN), rounded(LOWER)], 94)

    def sec(z, w):
        return cq.Wire.makePolygon([V(-200, -w / 2, z), V(600, -w / 2, z),
                                    V(600, w / 2, z), V(-200, w / 2, z)], close=True)

    waist = cq.Solid.makeLoft([sec(z, w) for z, w in WIDTHS], False)
    solid = body.intersect(waist).Solids()[0]
    return round_flanks(solid, (13, 11.5, 10, 8, 6, 5, 4))[0]


def guard():
    plain = extrude([rounded(GUARD)], 74)
    try:
        return round_flanks(plain, (8, 6, 4, 2.5, 1.5))[0]
    except RuntimeError:
        return plain


# ---- rear triangle: side profile traced from the same photo (2.4 px per mm), plan view
#      by (x, centreline y, thickness) stations for wheel clearance [estimate]
def mm2(u, v):
    return np.array([-480 + u / 2.4, 270 - v / 2.4])


SEATSTAY = [(78,602,20),(290,492,40),(700,283,0),(1000,140,40),(1062,103,20),(1134,108,26),(1140,178,26),
            (1100,250,20),(1040,265,20),(900,300,30),(800,340,8),(775,370,6),(745,353,6),(500,468,0),
            (360,545,30),(295,618,30),(322,690,22),(290,733,24),(240,722,24),(190,696,20),(105,668,24),(72,638,20)]
CHAINSTAY = [(252,676,16),(300,652,16),(600,630,40),(930,635,45),(990,575,30),(1078,480,22),(1124,482,20),
             (1130,532,20),(1055,608,45),(1000,694,30),(935,705,30),(620,720,90),(330,736,30),(256,718,20)]
SS_PLAN = [(-460,79,13),(-395,78,15),(-300,70,19),(-150,46,17),(-85,38,14),(-30,37,13),(15,37,13)]
CS_PLAN = [(-395,77,17),(-330,75,19),(-250,68,21),(-120,56,23),(-60,54,25),(15,52,25)]


def rear_member(corners, plan, side):
    pts, rad = [mm2(a, b) for a, b, _ in corners], [r / 2.4 for _, _, r in corners]
    wire = rounded_mm(pts, rad)
    face = cq.Face.makeFromWires(wire)
    prof = cq.Solid.extrudeLinear(face.translate(V(0, -130, 0)), V(0, 260, 0))
    inner = [V(x, side * (y - t / 2), -150) for x, y, t in plan]
    outer = [V(x, side * (y + t / 2), -150) for x, y, t in plan]
    edges = [cq.Edge.makeSpline(inner), cq.Edge.makeLine(inner[-1], outer[-1]),
             cq.Edge.makeSpline(outer[::-1]), cq.Edge.makeLine(outer[0], inner[0])]
    band = cq.Solid.extrudeLinear(cq.Face.makeFromWires(cq.Wire.assembleEdges(edges)), V(0, 0, 500))
    solid = prof.intersect(band).Solids()[0]
    for r in (5, 4, 3, 2, 1):
        try:
            out = solid.fillet(r, solid.Edges())
            if out.isValid():
                return out
        except Exception:
            pass
    return solid
