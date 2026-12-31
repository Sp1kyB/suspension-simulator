"""
STEP -> OBJ exporter for machines without FreeCAD (pip install cadquery-ocp).
Writes one named OBJ object per STEP part with its assembly placement applied, in the same
form as export_step_to_obj.py, so build_suspension_glbs.py accepts either.

Usage:
  python export_step_to_obj_ocp.py <in.step> <out.obj> [linear_deflection_mm]
"""

import os
import sys

from OCP.BRep import BRep_Tool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.collections import Sequence_TDF_Label
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDF import TDF_Label
from OCP.TDocStd import TDocStd_Document
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED, TopAbs_SOLID
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS
from OCP.XCAFDoc import XCAFDoc_DocumentTool

to_face = getattr(TopoDS, "Face_s", None) or TopoDS.Face


def label_name(label) -> str:
    attr = TDataStd_Name()
    found = label.FindAttribute(TDataStd_Name.GetID_s(), attr)
    return attr.Get().ToExtString() if found else "part"


def leaves(tool, label, loc):
    """Yield (name, placed shape) for every part below `label`."""
    if tool.IsReference_s(label):
        loc = loc.Multiplied(tool.GetLocation_s(label))
        target = TDF_Label()
        tool.GetReferredShape_s(label, target)
        label = target
    if tool.IsAssembly_s(label):
        children = Sequence_TDF_Label()
        tool.GetComponents_s(label, children)
        for i in range(1, children.Length() + 1):
            yield from leaves(tool, children.Value(i), loc)
    else:
        shape, name = tool.GetShape_s(label).Moved(loc), label_name(label)
        # A part can hold many solids: number them (part, part001, part002, ...) as FreeCAD does
        solids = TopExp_Explorer(shape, TopAbs_SOLID)
        found = []
        while solids.More():
            found.append(solids.Current())
            solids.Next()
        if len(found) < 2:
            yield name, shape
        else:
            for i, solid in enumerate(found):
                yield (f"{name}{i:03d}" if i else name), solid


def tessellate(shape, linear: float, angular: float = 0.2):
    BRepMesh_IncrementalMesh(shape, linear, False, angular, True)
    points, tris = [], []
    explorer = TopExp_Explorer(shape, TopAbs_FACE)
    while explorer.More():
        face = to_face(explorer.Current())
        loc = TopLoc_Location()
        mesh = BRep_Tool.Triangulation_s(face, loc)
        if mesh is not None:
            base, trsf = len(points), loc.Transformation()
            for i in range(1, mesh.NbNodes() + 1):
                p = mesh.Node(i).Transformed(trsf)
                points.append((p.X(), p.Y(), p.Z()))
            for i in range(1, mesh.NbTriangles() + 1):
                a, b, c = mesh.Triangle(i).Get()
                if face.Orientation() == TopAbs_REVERSED:
                    b, c = c, b
                tris.append((base + a, base + b, base + c))
        explorer.Next()
    return points, tris


def main():
    step_path, obj_path = sys.argv[1], sys.argv[2]
    linear = float(sys.argv[3]) if len(sys.argv) > 3 else 0.05
    doc = TDocStd_Document(TCollection_ExtendedString("cad"))
    reader = STEPCAFControl_Reader()
    reader.SetNameMode(True)
    reader.ReadFile(step_path)
    reader.Transfer(doc)
    tool = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    roots = Sequence_TDF_Label()
    tool.GetFreeShapes(roots)

    offset = total = 0
    os.makedirs(os.path.dirname(os.path.abspath(obj_path)), exist_ok=True)
    with open(obj_path, "w", encoding="utf-8") as f:
        for r in range(1, roots.Length() + 1):
            for name, shape in leaves(tool, roots.Value(r), TopLoc_Location()):
                points, tris = tessellate(shape, linear)
                f.write(f"o {name.replace(' ', '_')}\n")
                f.writelines(f"v {x:.4f} {y:.4f} {z:.4f}\n" for x, y, z in points)
                f.writelines(f"f {a + offset} {b + offset} {c + offset}\n" for a, b, c in tris)
                offset += len(points)
                total += len(tris)
                print(f"  {name}: {len(tris):,} tris")
    print(f"Exported {os.path.basename(obj_path)}: {total:,} tris")


if __name__ == "__main__":
    main()
