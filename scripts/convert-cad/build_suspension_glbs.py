"""
Blender headless rigging, PBR material assignment, decimation & Draco GLB exporter (M7-01).
Outputs 3 SI-metre, Y-up glTF 2.0 binary assets into public/models/ aligned to the exact
origin/axis contracts in src/scene/rigs/rigTypes.ts:
  - public/models/fox-fork.glb          (origin=crown, axis=-Y, rake=+X, A2C=0.583m)
  - public/models/float-x2.glb          (origin=upper eyelet, axis=-Y, E2E=0.230m, piggyback=+X)
  - public/models/super-deluxe-coil.glb (origin=upper eyelet, axis=-Y, E2E=0.230m, piggyback=+X)

Usage:
  blender --background --python scripts/convert-cad/build_suspension_glbs.py -- <extracted_dir> <obj_dir> <out_glb_dir> [fork|x2|coil]
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name: str, rgba, metallic: float, roughness: float):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def clean_and_decimate(obj, ratio: float):
    if obj.type != "MESH" or len(obj.data.polygons) == 0:
        return
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)

    # Merge duplicate vertices & fix winding before decimation
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()

    # Smooth shading
    for p in obj.data.polygons:
        p.use_smooth = True

    if ratio < 0.99 and len(obj.data.polygons) > 400:
        mod = obj.modifiers.new(name="Decimate", type="DECIMATE")
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)


def world_bbox(objs):
    min_v = Vector((1e18, 1e18, 1e18))
    max_v = Vector((-1e18, -1e18, -1e18))
    for o in objs:
        if o.type != "MESH":
            continue
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            min_v.x = min(min_v.x, w.x)
            min_v.y = min(min_v.y, w.y)
            min_v.z = min(min_v.z, w.z)
            max_v.x = max(max_v.x, w.x)
            max_v.y = max(max_v.y, w.y)
            max_v.z = max(max_v.z, w.z)
    return min_v, max_v


def apply_transform_to_meshes(objs, mat4: Matrix):
    for o in objs:
        if o.type == "MESH":
            o.data.transform(mat4)
            o.matrix_world = Matrix.Identity(4)


def create_empty(name: str, parent=None):
    empty = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(empty)
    if parent is not None:
        empty.parent = parent
    return empty


def join_group_by_material(parent_empty, prefix: str, keep_separate_pred=None):
    """Join child meshes under `parent_empty` by material to minimize draw calls."""
    buckets = {}
    for o in list(bpy.data.objects):
        if o.type != "MESH" or o.parent != parent_empty or not o.data.materials:
            continue
        if keep_separate_pred is not None and keep_separate_pred(o):
            continue
        mat_name = o.data.materials[0].name
        buckets.setdefault(mat_name, []).append(o)
    for mat_name, grp in buckets.items():
        if len(grp) == 1:
            grp[0].name = f"{prefix}_{mat_name}"
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in grp:
            o.select_set(True)
        bpy.context.view_layer.objects.active = grp[0]
        bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        joined.name = f"{prefix}_{mat_name}"
        joined.parent = parent_empty


def export_glb(out_path: str):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    kb = os.path.getsize(out_path) / 1024.0
    print(f"[Blender] Exported {os.path.basename(out_path):24s} | {tris:6,} tris | {kb:6.1f} KB")


# ============================================================================
# 1. Fox Fork (from Fox36.stl -> public/models/fox-fork.glb)
# ============================================================================
def build_fox_fork(stl_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.stl_import(filepath=stl_path)
    root_mesh = bpy.context.selected_objects[0]
    bpy.context.view_layer.objects.active = root_mesh
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")

    parts = list(bpy.data.objects)

    # Identify stanchions by height (~32.7 cm) and diameter (~3.6 cm)
    stanchions = []
    for p in parts:
        mn, mx = world_bbox([p])
        d = mx - mn
        if 25.0 < d.y < 40.0 and 3.0 < d.x < 4.5 and 3.0 < d.z < 4.5:
            stanchions.append((p, (mn + mx) * 0.5))
    assert len(stanchions) == 2, f"Expected 2 stanchions, found {len(stanchions)}"

    # Map STL (x, y, z) -> Blender (x, -z, y) so steerer is +Z
    m_yup_to_zup = Matrix.Rotation(math.radians(90.0), 4, "X")
    apply_transform_to_meshes(parts, m_yup_to_zup)

    # Recompute stanchion centers in Blender Z-up space and align lateral axis to Blender Y (Three.js Z)
    s_centers = []
    for p, _ in stanchions:
        mn, mx = world_bbox([p])
        s_centers.append((mn + mx) * 0.5)
    v_lat = s_centers[1] - s_centers[0]
    rot_z = math.atan2(v_lat.x, v_lat.y)
    apply_transform_to_meshes(parts, Matrix.Rotation(rot_z, 4, "Z"))

    # Ensure dropout rake points along +X (check pinch bolts average X)
    bolts = [p for p in parts if len(p.data.polygons) < 1000 and world_bbox([p])[1].z < -30.0]
    if bolts:
        bmn, bmx = world_bbox(bolts)
        if (bmn.x + bmx.x) * 0.5 < 0:
            apply_transform_to_meshes(parts, Matrix.Rotation(math.radians(180.0), 4, "Z"))

    # Normalize crown to (0, 0, 0) and scale uniformly so A2C = 0.583 m
    crown_candidates = [p for p in parts if 10000 < len(p.data.polygons) < 15000]
    crown_obj = crown_candidates[0]
    cmn, cmx = world_bbox([crown_obj])
    crown_z = (cmn.z + cmx.z) * 0.5

    steerer_obj = [p for p in parts if world_bbox([p])[1].z > 20.0][0]
    smn, smx = world_bbox([steerer_obj])
    steerer_x = (smn.x + smx.x) * 0.5
    steerer_y = (smn.y + smx.y) * 0.5

    lowers_obj = max(parts, key=lambda o: len(o.data.polygons))
    lmn, _ = world_bbox([lowers_obj])
    axle_z = (world_bbox(bolts)[0].z + world_bbox(bolts)[1].z) * 0.5 if bolts else (lmn.z + 2.8)
    raw_a2c_cm = crown_z - axle_z
    scale_to_m = 0.583 / raw_a2c_cm

    m_norm = Matrix.Scale(scale_to_m, 4) @ Matrix.Translation(Vector((-steerer_x, -steerer_y, -crown_z)))
    apply_transform_to_meshes(parts, m_norm)

    # Materials
    mat_kashima = make_pbr_mat("KashimaGold", (0.76, 0.56, 0.19, 1.0), 0.88, 0.20)
    mat_lowers = make_pbr_mat("FoxLowersBlack", (0.09, 0.10, 0.12, 1.0), 0.35, 0.36)
    mat_crown = make_pbr_mat("AnodizedBlack", (0.07, 0.08, 0.10, 1.0), 0.68, 0.30)
    mat_steerer = make_pbr_mat("SteererAlloy", (0.62, 0.66, 0.70, 1.0), 0.85, 0.26)
    mat_blue = make_pbr_mat("FoxBlueDial", (0.07, 0.34, 0.86, 1.0), 0.78, 0.24)
    mat_silver = make_pbr_mat("CncSilver", (0.75, 0.78, 0.82, 1.0), 0.90, 0.20)
    mat_rubber = make_pbr_mat("WiperRubber", (0.04, 0.04, 0.05, 1.0), 0.05, 0.82)

    g_upper = create_empty("upper")
    g_stanchion_air = create_empty("stanchion_air")
    g_lower = create_empty("lower")

    stanchion_set = {p for p, _ in stanchions}
    for p in parts:
        mn, mx = world_bbox([p])
        cz = (mn.z + mx.z) * 0.5
        cy = (mn.y + mx.y) * 0.5

        if p in stanchion_set:
            p.data.materials.append(mat_kashima)
            p.parent = g_stanchion_air if cy > 0 else g_upper
            clean_and_decimate(p, 0.25)
        elif p == lowers_obj:
            p.data.materials.append(mat_lowers)
            p.parent = g_lower
            clean_and_decimate(p, 0.16)
        elif p == steerer_obj:
            p.data.materials.append(mat_steerer)
            p.parent = g_upper
            clean_and_decimate(p, 0.25)
        elif p == crown_obj:
            p.data.materials.append(mat_crown)
            p.parent = g_upper
            clean_and_decimate(p, 0.16)
        elif cz < -0.10:
            p.data.materials.append(mat_rubber if cz > -0.30 else mat_silver)
            p.parent = g_lower
            clean_and_decimate(p, 0.18)
        else:
            p.data.materials.append(mat_blue if len(p.data.polygons) > 3000 else mat_silver)
            p.parent = g_upper
            clean_and_decimate(p, 0.08)

    join_group_by_material(g_upper, "fork_upper")
    join_group_by_material(g_stanchion_air, "fork_air")
    join_group_by_material(g_lower, "fork_lower")

    all_mn, all_mx = world_bbox([o for o in bpy.data.objects if o.type == "MESH"])
    _, l_mx = world_bbox([o for o in bpy.data.objects if o.type == "MESH" and o.parent == g_lower])
    print(f"  [Fork] Scale={scale_to_m:.5f} | Three.js Y=[{all_mn.z:.3f}, {all_mx.z:.3f}] | Lowers top Y={l_mx.z:.3f} m")
    export_glb(out_path)


# ============================================================================
# 2. Fox Float X2 (from fox_float_x2.obj -> public/models/float-x2.glb)
# ============================================================================
X2_CAD_EYE_TO_EYE_MM = 150.6  # bushing centres at x = 19.0 and x = -131.6
X2_CAD_UPPER_EYE_X_MM = 19.0
X2_CAD_SHAFT_RADIUS_MM = 12.5
X2_EYE_TO_EYE_M = 0.230


def shade_smooth_with_sharp_edges(obj, angle_deg: float = 32.0):
    """Smooth shading that keeps machined edges crisp instead of smearing normals across them."""
    obj.data.set_sharp_from_angle(angle=math.radians(angle_deg))


def set_origin(obj, origin: Vector):
    """Move the object's origin without moving its vertices, so a dial can turn about its axis."""
    obj.data.transform(Matrix.Translation(-origin))
    obj.location = origin


def build_float_x2(obj_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    parts = {o.name: o for o in bpy.data.objects if o.type == "MESH"}

    # The CAD is a scaled-down shock: 150.6 mm eye to eye with 12 mm bushings. One uniform scale to
    # 230 mm keeps its proportions and leaves 83 mm of visible shaft, enough for the 65 mm stroke.
    # STEP (mm) -> Blender (m): upper eyelet at the origin, axis = -Z (Three.js -Y), piggyback = +X.
    # Mirrored in depth so the dials face +Z in Three.js, the side the default camera looks from.
    k = X2_EYE_TO_EYE_M / X2_CAD_EYE_TO_EYE_MM
    m_step_to_blender = Matrix((
        (0.0, k, 0.0, 0.0),
        (0.0, 0.0, k, 0.0),
        (k, 0.0, 0.0, -X2_CAD_UPPER_EYE_X_MM * k),
        (0.0, 0.0, 0.0, 1.0),
    ))
    apply_transform_to_meshes(list(parts.values()), m_step_to_blender)

    mat_kashima = make_pbr_mat("KashimaGold", (0.76, 0.50, 0.15, 1.0), 0.88, 0.24)
    mat_black = make_pbr_mat("AnodizedBlack", (0.07, 0.08, 0.10, 1.0), 0.60, 0.36)
    mat_sleeve = make_pbr_mat("EvolAirSleeve", (0.045, 0.05, 0.06, 1.0), 0.50, 0.28)
    mat_blue = make_pbr_mat("FoxBlue", (0.03, 0.20, 0.80, 1.0), 0.60, 0.28)
    mat_red = make_pbr_mat("FoxRed", (0.75, 0.04, 0.05, 1.0), 0.60, 0.28)
    mat_brass = make_pbr_mat("BrassBushing", (0.78, 0.62, 0.16, 1.0), 0.70, 0.34)

    g_upper = create_empty("upper")
    g_lower = create_empty("lower")
    g_air_sleeve = create_empty("air_sleeve", parent=g_lower)

    # name -> (material, parent, share of triangles kept)
    layout = {
        "SPZ_SHOCK_UPPER": (mat_black, g_upper, 0.30),
        "SPZ_SHOCK_ADJUSTER_1": (mat_blue, g_upper, 0.12),
        "SPZ_SHOCK_ADJUSTER_2": (mat_red, g_upper, 0.12),
        "SPZ_SHOCK_ADJUSTER_3": (mat_blue, g_upper, 0.08),
        "SPZ_SHOCK_ADJUSTER_4": (mat_blue, g_upper, 0.08),
        "SPZ_SHOCK_BUSH_2": (mat_brass, g_upper, 0.06),
        "SPZ_SHOCK_LOWER": (mat_sleeve, g_air_sleeve, 0.20),
        "SPZ_SHOCK_ADJUSTER_5": (mat_red, g_lower, 0.03),
        "SPZ_SHOCK_VALVE": (mat_black, g_lower, 0.05),
        "SPZ_SHOCK_BUSH": (mat_brass, g_lower, 0.06),
    }
    assert set(layout) == set(parts), f"Unexpected STEP parts: {set(parts) ^ set(layout)}"

    # The damper shaft is part of the same solid as the head: split it off so it can be gold
    upper = parts["SPZ_SHOCK_UPPER"]
    shaft_r = X2_CAD_SHAFT_RADIUS_MM * k
    head_z = (-0.7 - X2_CAD_UPPER_EYE_X_MM) * k
    bm = bmesh.new()
    bm.from_mesh(upper.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    shaft_faces = [
        f for f in bm.faces
        if all(math.hypot(v.co.x, v.co.y) < shaft_r * 1.01 and v.co.z < head_z for v in f.verts)
    ]
    assert shaft_faces, "Damper shaft not found in SPZ_SHOCK_UPPER"
    bmesh.ops.split(bm, geom=shaft_faces)
    shaft_bm = bm.copy()
    for mesh_bm, keep_shaft in ((bm, False), (shaft_bm, True)):
        doomed = [
            f for f in mesh_bm.faces
            if all(math.hypot(v.co.x, v.co.y) < shaft_r * 1.01 and v.co.z < head_z for v in f.verts)
            != keep_shaft
        ]
        bmesh.ops.delete(mesh_bm, geom=doomed, context="FACES")
    shaft_mesh = bpy.data.meshes.new("KashimaShaft")
    shaft_bm.to_mesh(shaft_mesh)
    bm.to_mesh(upper.data)
    bm.free()
    shaft_bm.free()
    shaft = bpy.data.objects.new("KashimaShaft", shaft_mesh)
    bpy.context.collection.objects.link(shaft)
    parts["KashimaShaft"] = shaft
    layout["KashimaShaft"] = (mat_kashima, g_upper, 1.0)

    for name, (mat, parent, ratio) in layout.items():
        p = parts[name]
        p.data.materials.clear()
        p.data.materials.append(mat)
        p.parent = parent
        clean_and_decimate(p, ratio)
        shade_smooth_with_sharp_edges(p)

    # Adjusters stay separate nodes with their origin on their own axis, so the app can turn them
    dials = {
        "SPZ_SHOCK_ADJUSTER_1": "dial_blue",
        "SPZ_SHOCK_ADJUSTER_2": "dial_red",
        "SPZ_SHOCK_ADJUSTER_5": "dial_lower",
    }
    for name, node in dials.items():
        mn, mx = world_bbox([parts[name]])
        set_origin(parts[name], (mn + mx) * 0.5)
        parts[name].name = node

    def centre_z(name):
        mn, mx = world_bbox([parts[name]])
        return (mn.z + mx.z) * 0.5

    e2e = centre_z("SPZ_SHOCK_BUSH_2") - centre_z("SPZ_SHOCK_BUSH")
    can_top = world_bbox([parts["SPZ_SHOCK_LOWER"]])[1].z
    print(f"  [FloatX2] E2E={e2e:.4f} m | visible shaft={world_bbox([shaft])[1].z - can_top:.4f} m | can top Y={can_top:.4f} m")
    assert abs(e2e - X2_EYE_TO_EYE_M) < 5e-4

    def is_dial(o):
        return o.name.startswith("dial_")

    join_group_by_material(g_upper, "x2_upper", keep_separate_pred=is_dial)
    join_group_by_material(g_lower, "x2_lower", keep_separate_pred=is_dial)
    join_group_by_material(g_air_sleeve, "x2_sleeve")
    export_glb(out_path)


# ============================================================================
# 3. RockShox Super Deluxe Coil (from super_deluxe_coil.obj -> public/models/super-deluxe-coil.glb)
# ============================================================================
def build_super_deluxe_coil(obj_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    parts = [o for o in bpy.data.objects if o.type == "MESH"]

    m_step_to_blender = Matrix((
        ( 0.0,   0.001,  0.0,   0.0),
        ( 0.0,   0.0,   -0.001, 0.0),
        (-0.001, 0.0,    0.0,   0.0),
        ( 0.0,   0.0,    0.0,   1.0),
    ))
    apply_transform_to_meshes(parts, m_step_to_blender)

    # Shift lower shaft assembly inward +20 mm so E2E = 0.230 m
    m_shorten = Matrix.Translation(Vector((0.0, 0.0, 0.020)))
    for p in parts:
        if "Shaft" in p.name:
            apply_transform_to_meshes([p], m_shorten)

    mat_black = make_pbr_mat("RsAnodizedBlack", (0.06, 0.07, 0.09, 1.0), 0.72, 0.28)
    mat_dark_steel = make_pbr_mat("RsThreadedBody", (0.16, 0.18, 0.22, 1.0), 0.84, 0.24)
    mat_red = make_pbr_mat("RsRedDial", (0.82, 0.10, 0.10, 1.0), 0.70, 0.26)
    mat_blue = make_pbr_mat("RsBlueAccent", (0.06, 0.45, 0.88, 1.0), 0.75, 0.25)
    mat_silver = make_pbr_mat("RsSilver", (0.76, 0.80, 0.84, 1.0), 0.90, 0.20)
    mat_brass = make_pbr_mat("RsBrassBushing", (0.78, 0.62, 0.16, 1.0), 0.82, 0.28)
    mat_bumper = make_pbr_mat("RsBumper", (0.14, 0.14, 0.15, 1.0), 0.06, 0.78)

    g_upper = create_empty("upper")
    g_preload = create_empty("preload_collar")
    g_lower = create_empty("lower")

    collar_obj = None
    cup_obj = None
    up_bush = None
    lo_bush = None

    for p in parts:
        nm = p.name
        if nm == "Deluxe_Coil_main_body004":
            p.data.materials.append(mat_black)
            p.parent = g_preload
            collar_obj = p
            clean_and_decimate(p, 0.14)
        elif "Shaft" in nm:
            if nm == "Deluxe_Coil_Shaft011":
                p.data.materials.append(mat_brass)
                lo_bush = p
            elif nm == "Deluxe_Coil_Shaft009":
                p.data.materials.append(mat_red)
            elif nm == "Deluxe_Coil_Shaft008":
                p.data.materials.append(mat_bumper)
            elif nm == "Deluxe_Coil_Shaft010":
                p.data.materials.append(mat_black)
                cup_obj = p
            elif nm in ("Deluxe_Coil_Shaft", "Deluxe_Coil_Shaft002"):
                p.data.materials.append(mat_dark_steel)
            else:
                p.data.materials.append(mat_black)
            p.parent = g_lower
            clean_and_decimate(p, 0.10)
        else:
            if nm == "Deluxe_Coil_main_body013":
                p.data.materials.append(mat_brass)
                up_bush = p
            elif nm == "Deluxe_Coil_main_body017":
                p.data.materials.append(mat_dark_steel)
            elif nm in ("Deluxe_Coil_main_body009", "Deluxe_Coil_main_body010"):
                p.data.materials.append(mat_blue)
            elif nm in ("Deluxe_Coil_main_body007", "Deluxe_Coil_main_body001"):
                p.data.materials.append(mat_silver)
            else:
                p.data.materials.append(mat_black)
            p.parent = g_upper
            clean_and_decimate(p, 0.06 if nm == "Deluxe_Coil_main_body017" else 0.09)

    if up_bush and lo_bush:
        cu = (world_bbox([up_bush])[0] + world_bbox([up_bush])[1]) * 0.5
        cl = (world_bbox([lo_bush])[0] + world_bbox([lo_bush])[1]) * 0.5
        print(f"  [SuperDeluxe] Upper Z={cu.z:.4f} m | Lower Z={cl.z:.4f} m | E2E={(cu.z - cl.z):.4f} m")
    if collar_obj and cup_obj:
        col_mn, _ = world_bbox([collar_obj])
        _, cup_mx = world_bbox([cup_obj])
        print(f"  [SuperDeluxe] Preload collar bottom Y={col_mn.z:.4f} m | Retainer cup top Y={cup_mx.z:.4f} m")

    # Preserve Shaft008 name separately so SuperDeluxeCoilCadInner finds the bottom-out bumper
    join_group_by_material(g_upper, "rs_upper")
    join_group_by_material(g_preload, "rs_preload")
    join_group_by_material(g_lower, "rs_lower", keep_separate_pred=lambda o: "Shaft008" in o.name)
    export_glb(out_path)


def main():
    argv = sys.argv
    idx = argv.index("--") + 1
    extracted_dir, obj_dir, out_glb_dir = argv[idx], argv[idx + 1], argv[idx + 2]

    # Optional 4th argument limits the run to one model: fork, x2 or coil
    only = argv[idx + 3] if len(argv) > idx + 3 else None

    if only in (None, "fork"):
        build_fox_fork(
            os.path.join(extracted_dir, "Fox36.stl"),
            os.path.join(out_glb_dir, "fox-fork.glb"),
        )
    if only in (None, "x2"):
        build_float_x2(
            os.path.join(obj_dir, "fox_float_x2.obj"),
            os.path.join(out_glb_dir, "float-x2.glb"),
        )
    if only in (None, "coil"):
        build_super_deluxe_coil(
            os.path.join(obj_dir, "super_deluxe_coil.obj"),
            os.path.join(out_glb_dir, "super-deluxe-coil.glb"),
        )


if __name__ == "__main__":
    main()
