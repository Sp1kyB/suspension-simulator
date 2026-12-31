"""
FreeCAD headless STEP -> OBJ exporter for MTB Suspension Simulator (M7-01).
Applies exact global sub-assembly placements (getGlobalPlacement) before tessellating
and strips the static coil spring from the RockShox Super Deluxe Coil assembly so
Three.js can drive a zero-GC dynamic helical coil between the CAD collar and cup.

Usage:
  CAD_EXTRACTED_DIR=<dir> CAD_OBJ_DIR=<dir> freecadcmd.exe scripts/convert-cad/export_step_to_obj.py
"""

import os
import FreeCAD
import Import
import MeshPart


def export_step(
    step_path: str,
    out_obj_path: str,
    exclude_labels=None,
    linear_deflection: float = 0.18,
    angular_deflection: float = 0.35,
):
    exclude = set(exclude_labels or [])
    doc = FreeCAD.newDocument("cad_export")
    Import.insert(step_path, doc.Name)

    leaves = [
        o for o in doc.Objects
        if o.TypeId in ("Part::Feature", "Part::FeaturePython")
        and not o.Shape.isNull()
        and o.Label not in exclude
    ]

    total_tris = 0
    with open(out_obj_path, "w", encoding="utf-8") as f:
        v_offset = 1
        for o in leaves:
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

            safe_name = o.Label.replace(" ", "_")
            f.write(f"o {safe_name}\n")
            for p in mesh.Points:
                f.write(f"v {p.x:.4f} {p.y:.4f} {p.z:.4f}\n")
            for fac in mesh.Facets:
                i0, i1, i2 = fac.PointIndices
                f.write(f"f {i0 + v_offset} {i1 + v_offset} {i2 + v_offset}\n")
            v_offset += mesh.CountPoints
            total_tris += mesh.CountFacets

    print(f"[FreeCAD] Exported {os.path.basename(out_obj_path)}: {len(leaves)} parts, {total_tris:,} tris")
    FreeCAD.closeDocument(doc.Name)


def main():
    extracted_dir = os.environ.get("CAD_EXTRACTED_DIR")
    out_dir = os.environ.get("CAD_OBJ_DIR")
    if not extracted_dir or not out_dir:
        raise SystemExit("Set CAD_EXTRACTED_DIR and CAD_OBJ_DIR environment variables before running.")
    os.makedirs(out_dir, exist_ok=True)

    export_step(
        os.path.join(extracted_dir, "FOX_FLOAT_X2.stp"),
        os.path.join(out_dir, "fox_float_x2.obj"),
        linear_deflection=0.18,
    )
    export_step(
        os.path.join(extracted_dir, "RockShox Super Deluxe Coil Ultimate.step"),
        os.path.join(out_dir, "super_deluxe_coil.obj"),
        exclude_labels={"Deluxe Coil main body006"},
        linear_deflection=0.18,
    )


main()
