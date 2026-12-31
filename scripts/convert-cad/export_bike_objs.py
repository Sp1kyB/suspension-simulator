"""
FreeCAD headless STEP -> OBJ exporter for modular bike chassis & wheel assets (M7-02).
Extracts only the required geometry subsets from:
  - AMD_Enduro_Bike.STEP -> front_triangle, chainstay, seatstay, rocker, amd_front_wheel
  - spz_full_assy_asm.stp -> spz_front_wheel (knobby tread/rim/hub/spokes/rotor)

Usage:
  CAD_EXTRACTED_DIR=<dir> CAD_OBJ_DIR=<dir> freecadcmd.exe scripts/convert-cad/export_bike_objs.py
"""

import os
import re
import FreeCAD
import Import
import MeshPart


def write_group_obj(objs, out_path: str, linear_deflection: float = 0.25, angular_deflection: float = 0.40):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    total_tris = 0
    written = 0
    with open(out_path, "w", encoding="utf-8") as f:
        v_offset = 1
        for o in objs:
            sh = o.Shape.copy()
            gp = o.getGlobalPlacement()
            parent_pl = gp.multiply(o.Placement.inverse())
            sh.transformShape(parent_pl.toMatrix())

            mesh = MeshPart.meshFromShape(
                Shape=sh,
                LinearDeflection=linear_deflection,
                AngularDeflection=angular_deflection,
                Relative=False,
            )
            if mesh.CountFacets == 0:
                continue

            safe_name = re.sub(r"[^A-Za-z0-9_]+", "_", o.Label).strip("_") or o.Name
            f.write(f"o {safe_name}\n")
            for p in mesh.Points:
                f.write(f"v {p.x:.3f} {p.y:.3f} {p.z:.3f}\n")
            for fac in mesh.Facets:
                i0, i1, i2 = fac.PointIndices
                f.write(f"f {i0 + v_offset} {i1 + v_offset} {i2 + v_offset}\n")
            v_offset += mesh.CountPoints
            total_tris += mesh.CountFacets
            written += 1

    print(f"[FreeCAD] Exported {os.path.basename(out_path):28s}: {written:4d} parts, {total_tris:,} tris")


def get_parents(o):
    parents = []
    cur = o
    while cur.InList:
        p = cur.InList[0]
        parents.append(p.Label)
        cur = p
    return parents


def export_spz_wheel(step_path: str, out_dir: str):
    doc = FreeCAD.newDocument("spz_wheel")
    Import.insert(step_path, doc.Name)

    wheel_parents = {
        "SPZ_ROVAL_FRONT_HUB",
        "SPZ_FRONT_WHEEL_ASSY_ASM",
        "SPZ_TYRE324",
        "SPZ_DISC_ASSY_ASM",
        "SPZ_DISC",
        "SPZ_DISC_BOBBIN006",
        "SPZ_FRONT_SPOKES028",
        "SPZ__FRONT_SPOKE_NIPPLES_ASM",
    }

    leaves = []
    for o in doc.Objects:
        if o.TypeId not in ("Part::Feature", "Part::FeaturePython") or o.Shape.isNull():
            continue
        parents = get_parents(o)
        if not parents:
            continue
        if parents[0] not in wheel_parents:
            continue
        # Guard against stray rear parts sharing parent names: front wheel sits near Z = -786 mm
        gp = o.getGlobalPlacement()
        parent_pl = gp.multiply(o.Placement.inverse())
        sh = o.Shape.copy()
        sh.transformShape(parent_pl.toMatrix())
        if sh.BoundBox.Center.z < -350.0:
            leaves.append(o)

    write_group_obj(leaves, os.path.join(out_dir, "spz_front_wheel.obj"), linear_deflection=0.35, angular_deflection=0.45)
    FreeCAD.closeDocument(doc.Name)


def export_amd_bike(step_path: str, out_dir: str):
    doc = FreeCAD.newDocument("amd_bike")
    Import.insert(step_path, doc.Name)

    front_triangle = []
    chainstay = []
    seatstay = []
    rocker = []
    amd_front_wheel = []

    for o in doc.Objects:
        if o.TypeId not in ("Part::Feature", "Part::FeaturePython") or o.Shape.isNull():
            continue
        lbl = o.Label
        low = lbl.lower()

        # Modular rear linkage parts
        if lbl == "11_Frame_Swingarm_UP_AMD_Bike":
            chainstay.append(o)
        elif lbl == "11_Frame_Swingarm_UP_AMD_Bike001":
            seatstay.append(o)
        elif lbl.startswith(("5_Frame_R_Shock_connection", "6_Frame_R_Shock_connection", "7_Frame_R_Shock_connection", "8_Frame_R_Shock_connection")):
            rocker.append(o)
        # Front wheel (for comparison / solid tyre + rim + hub + disc)
        elif "front_wheel" in low or lbl.startswith("14_Fork_Maxle"):
            amd_front_wheel.append(o)
        # Front triangle + static cockpit / seat / drivetrain (skip chain/pedals/screws/shifters/brakes/fork/shock)
        elif (
            lbl.startswith((
                "1_Frame_main_body",
                "2_Frame_small_logo",
                "3_Frame_Ring_1",
                "4_Frame_Ring_2",
                "13_Frame_paX_Signature",
                "14_Frame_paX_Big_Frame_Cilinder",
                "15_Frame_main_body_shield",
                "21_Seatpost_lock",
                "1_seatpost_main_tube",
                "3_seatpost_moveing_tube",
                "2_seatpost_seat_fixer",
                "4_seatpost_side lockers",
                "6._seat_upper",
                "1.Crankset_main",
                "2.Crankset_Crank_Arm",
                "2.1.Crankset_Crank_Arm_Left",
                "3.Crankset_Chain_Gear",
                "5.Crankset_holder",
                "1.Stem",
                "3.Stem_headset",
                "1_Handlebar",
                "1_Grips",
                "3_Grips_lock",
                "5_Grips_lock_cover",
            ))
            and "screw" not in low
            and "rubber" not in low  # skip 15,404-face knurled grip rubber
        ):
            front_triangle.append(o)

    write_group_obj(front_triangle, os.path.join(out_dir, "amd_front_triangle.obj"), linear_deflection=0.35, angular_deflection=0.45)
    write_group_obj(chainstay, os.path.join(out_dir, "amd_chainstay.obj"), linear_deflection=0.25, angular_deflection=0.40)
    write_group_obj(seatstay, os.path.join(out_dir, "amd_seatstay.obj"), linear_deflection=0.25, angular_deflection=0.40)
    write_group_obj(rocker, os.path.join(out_dir, "amd_rocker.obj"), linear_deflection=0.25, angular_deflection=0.40)
    write_group_obj(amd_front_wheel, os.path.join(out_dir, "amd_front_wheel.obj"), linear_deflection=0.40, angular_deflection=0.48)
    FreeCAD.closeDocument(doc.Name)


def main():
    extracted_dir = os.environ.get("CAD_EXTRACTED_DIR")
    out_dir = os.environ.get("CAD_OBJ_DIR")
    if not extracted_dir or not out_dir:
        raise SystemExit("Set CAD_EXTRACTED_DIR and CAD_OBJ_DIR environment variables before running.")
    os.makedirs(out_dir, exist_ok=True)

    export_spz_wheel(os.path.join(extracted_dir, "spz_full_assy_asm.stp"), out_dir)
    export_amd_bike(os.path.join(extracted_dir, "AMD_Enduro_Bike.STEP"), out_dir)


main()
