"""
Blender headless rigging, PBR material assignment, decimation & Draco GLB exporter (M7-02).
Outputs 5 SI-metre, Y-up glTF 2.0 binary assets into public/models/ aligned to the exact
origin/axis contracts in src/scene/rigs/FullBikeEnduroRig.tsx and src/physics/constants/frameGeometry.ts:
  - public/models/bike-4bar-front-triangle.glb (BB=(0,0,0), head tube aligned to htLower->htUpper)
  - public/models/bike-4bar-chainstay.glb      (pMain=(0,0,0), pHorst=(+lCs_m, 0, 0))
  - public/models/bike-4bar-seatstay.glb       (pHorst=(0,0,0), pRss=(+lSs_m, 0, 0))
  - public/models/bike-4bar-rocker.glb         (pRockerFrame=(0,0,0), aligned to rocker arms)
  - public/models/bike-wheel.glb               (hub=(0,0,0), axle=Z, outerRadius=0.372m exact)

Usage:
  blender --background --python scripts/convert-cad/build_bike_glbs.py -- <obj_dir> <out_glb_dir>
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector

# Exact 29er frame targets from src/physics/constants/frameGeometry.ts & FullBikeEnduroRig.tsx
HTA_RAD = math.radians(63.9)
COS_HTA = math.cos(HTA_RAD)
SIN_HTA = math.sin(HTA_RAD)
FRONT_WHEEL_R_M = 0.372
BB_HEIGHT_M = 0.344
WHEELBASE_M = 1.266
P_AXLE0 = Vector((-0.440, 0.028))
P_MAIN = Vector((-0.055, 0.062))
P_RF = Vector((-0.075, 0.2797))
P_HORST0 = Vector((-0.426, 0.014))
P_RSS0 = Vector((-0.210, 0.2692))
P_SU0 = Vector((-0.0275, 0.3326))

L_CS_M = (P_HORST0 - P_MAIN).length       # 0.37409 m
L_SS_M = (P_RSS0 - P_HORST0).length       # 0.33417 m

# Fork crown & head tube targets (FOX38_DIM: A2C=0.583, rake=0.044)
FRONT_AXLE0 = Vector((P_AXLE0.x + WHEELBASE_M, FRONT_WHEEL_R_M - BB_HEIGHT_M))
DX_FORK = 0.044 * SIN_HTA + 0.583 * COS_HTA
DY_FORK = 0.044 * COS_HTA - 0.583 * SIN_HTA
CROWN = Vector((FRONT_AXLE0.x - DX_FORK, FRONT_AXLE0.y - DY_FORK))
HT_LOWER = Vector((CROWN.x - 0.015 * COS_HTA, CROWN.y + 0.015 * SIN_HTA))
HT_UPPER = Vector((HT_LOWER.x - 0.125 * COS_HTA, HT_LOWER.y + 0.125 * SIN_HTA))
HT_MID = (HT_LOWER + HT_UPPER) * 0.5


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


def clean_and_decimate(obj, ratio: float, min_polys: int = 350):
    if obj.type != "MESH" or len(obj.data.polygons) == 0:
        return
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()

    for p in obj.data.polygons:
        p.use_smooth = True

    if ratio < 0.99 and len(obj.data.polygons) > min_polys:
        mod = obj.modifiers.new(name="Decimate", type="DECIMATE")
        mod.ratio = max(0.02, min(1.0, ratio))
        bpy.ops.object.modifier_apply(modifier=mod.name)


def world_bbox(objs):
    mn = Vector((1e18, 1e18, 1e18))
    mx = Vector((-1e18, -1e18, -1e18))
    for o in objs:
        if o.type != "MESH":
            continue
        for v in o.data.vertices:
            w = o.matrix_world @ v.co
            mn.x = min(mn.x, w.x)
            mn.y = min(mn.y, w.y)
            mn.z = min(mn.z, w.z)
            mx.x = max(mx.x, w.x)
            mx.y = max(mx.y, w.y)
            mx.z = max(mx.z, w.z)
    return mn, mx


def apply_transform(objs, mat4: Matrix):
    for o in objs:
        if o.type == "MESH":
            o.data.transform(mat4)
            o.matrix_world = Matrix.Identity(4)


def threejs_to_blender_mat():
    # glTF export_yup=True maps Blender (x, y, z) -> Three.js (x, z, -y).
    # Therefore inverse mapping Three.js (x, y, z) -> Blender (x, -z, y).
    return Matrix((
        (1.0,  0.0, 0.0, 0.0),
        (0.0,  0.0, -1.0, 0.0),
        (0.0,  1.0, 0.0, 0.0),
        (0.0,  0.0, 0.0, 1.0),
    ))


def join_by_material(objs, prefix: str):
    buckets = {}
    for o in objs:
        if o.type != "MESH" or not o.data.materials:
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
        bpy.context.view_layer.objects.active.name = f"{prefix}_{mat_name}"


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
    objs = [o for o in bpy.data.objects if o.type == "MESH"]
    tris = sum(len(o.data.polygons) for o in objs)
    mn, mx = world_bbox(objs)
    kb = os.path.getsize(out_path) / 1024.0
    # Convert Blender bbox back to Three.js (x, z, -y) for verification log
    print(
        f"[Blender] {os.path.basename(out_path):30s} | {tris:6,} tris | {kb:6.1f} KB "
        f"| 3js X=[{mn.x:+.3f},{mx.x:+.3f}] Y=[{mn.z:+.3f},{mx.z:+.3f}] Z=[{-mx.y:+.3f},{-mn.y:+.3f}]"
    )


def map_2d_segment_to_x(p0: Vector, p1: Vector, target_len: float, scale_z: float = 1.0) -> Matrix:
    """
    Build a 4x4 matrix in Three.js-space (mm -> m) that maps p0 -> (0,0,0),
    p1 -> (+target_len, 0, 0), and keeps Z as lateral axis.
    """
    dv = p1 - p0
    src_len = dv.length
    s = target_len / src_len
    ang = -math.atan2(dv.y, dv.x)
    return (
        Matrix.Diagonal((s, s, 0.001 * scale_z, 1.0))
        @ Matrix.Rotation(ang, 4, "Z")
        @ Matrix.Translation(Vector((-p0.x, -p0.y, 0.0)))
    )


# ============================================================================
# 1. Modular Front Triangle (AMD_Enduro_Bike.STEP)
# ============================================================================
def build_front_triangle(obj_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    parts = [o for o in bpy.data.objects if o.type == "MESH"]

    # AMD coords (mm): BB=(0,0,0), +X forward, +Y up, Z lateral.
    # Lower headset cup ctr=(470.6, 520.1), upper=(424.4, 616.7) -> mid=(447.5, 568.4).
    # Scale uniformly in XY so BB=(0,0) -> HT_MID lands on our simulator HT_MID, keeping Z true metres.
    amd_ht_mid = Vector((447.5, 568.4))
    scale_xy = HT_MID.length / (amd_ht_mid.length * 0.001)
    rot_z = math.atan2(HT_MID.y, HT_MID.x) - math.atan2(amd_ht_mid.y, amd_ht_mid.x)

    # Align in Three.js-like space (mm -> m), then map to Blender Y-up-export coords
    m_align_3js = (
        Matrix.Rotation(rot_z, 4, "Z")
        @ Matrix.Diagonal((0.001 * scale_xy, 0.001 * scale_xy, 0.001, 1.0))
    )
    m_total = threejs_to_blender_mat() @ m_align_3js
    apply_transform(parts, m_total)

    mat_frame = make_pbr_mat("AmdFrameSlate", (0.29, 0.34, 0.42, 1.0), 0.44, 0.36)
    mat_accent = make_pbr_mat("AmdFrameAccent", (0.14, 0.17, 0.21, 1.0), 0.58, 0.30)
    mat_black = make_pbr_mat("AmdAnodizedBlack", (0.07, 0.08, 0.10, 1.0), 0.68, 0.30)
    mat_silver = make_pbr_mat("AmdCncSilver", (0.76, 0.80, 0.84, 1.0), 0.88, 0.20)
    mat_saddle = make_pbr_mat("AmdSaddleMatte", (0.08, 0.09, 0.10, 1.0), 0.05, 0.82)

    for p in parts:
        nm = p.name.lower()
        n_poly = len(p.data.polygons)
        if "frame_main_body" in nm and "shield" not in nm:
            p.data.materials.append(mat_frame)
            clean_and_decimate(p, 0.08)
        elif "shield" in nm or "logo" in nm or "signature" in nm:
            p.data.materials.append(mat_accent)
            clean_and_decimate(p, 0.04)
        elif "ring_1" in nm or "ring_2" in nm or "cilinder" in nm or "chain_gear" in nm:
            p.data.materials.append(mat_silver)
            clean_and_decimate(p, 0.02 if "chain_gear" in nm else 0.03)
        elif "seat_upper" in nm:
            p.data.materials.append(mat_saddle)
            clean_and_decimate(p, 0.16)
        elif "crank" in nm or "stem" in nm or "handlebar" in nm or "seatpost" in nm or "grips" in nm:
            p.data.materials.append(mat_black)
            ratio = 0.03 if n_poly > 15000 else (0.05 if n_poly > 4000 else 0.14)
            clean_and_decimate(p, ratio)
        else:
            p.data.materials.append(mat_black)
            clean_and_decimate(p, 0.08)

    # Join by material to collapse 47 draw calls into 5
    join_by_material(parts, "ft")
    print(f"  [FrontTriangle] scale_xy={scale_xy:.4f}, rot_z={math.degrees(rot_z):+.2f} deg")
    export_glb(out_path)


# ============================================================================
# 2. Modular Chainstay (AMD 11_Frame_Swingarm_UP_AMD_Bike)
# ============================================================================
def build_chainstay(obj_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    parts = [o for o in bpy.data.objects if o.type == "MESH"]

    # Map main pivot (0, 136.7) -> (0,0,0) and lower rear end (-265, -5.1) -> (+L_CS_M, 0, 0),
    # flipped 180 deg about X so the chainstay arch sits level/upward instead of bowing below the dropout.
    m_align = (
        threejs_to_blender_mat()
        @ Matrix.Rotation(math.pi, 4, "X")
        @ map_2d_segment_to_x(
            Vector((0.0, 136.7)),
            Vector((-265.0, -5.1)),
            L_CS_M,
            scale_z=1.05,
        )
    )
    apply_transform(parts, m_align)

    mat_frame = make_pbr_mat("AmdChainstaySlate", (0.28, 0.33, 0.41, 1.0), 0.46, 0.35)
    for p in parts:
        p.data.materials.append(mat_frame)
        clean_and_decimate(p, 0.14)

    export_glb(out_path)


# ============================================================================
# 3. Modular Seatstay (AMD 11_Frame_Swingarm_UP_AMD_Bike001)
# ============================================================================
def build_seatstay(obj_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    parts = [o for o in bpy.data.objects if o.type == "MESH"]

    # Map rear dropout/axle (-430, 16) -> (0,0,0) and rocker-seatstay pivot (-82.5, 258.2) -> (+L_SS_M, 0, 0)
    m_align = threejs_to_blender_mat() @ map_2d_segment_to_x(
        Vector((-430.0, 16.0)),
        Vector((-82.5, 258.2)),
        L_SS_M,
        scale_z=1.0,
    )
    apply_transform(parts, m_align)

    mat_frame = make_pbr_mat("AmdSeatstaySlate", (0.26, 0.31, 0.39, 1.0), 0.48, 0.34)
    for p in parts:
        p.data.materials.append(mat_frame)
        clean_and_decimate(p, 0.08)

    export_glb(out_path)


# ============================================================================
# 4. Modular Rocker Link (AMD 5_Frame_R_Shock_connection_AMD_Bike + rings)
# ============================================================================
def build_rocker(obj_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    parts = [o for o in bpy.data.objects if o.type == "MESH"]

    # Map frame pivot (-19.0, 248.2) -> (0,0,0) and rear seatstay screw (-82.5, 258.2)
    # onto simulator (P_RSS0 - P_RF) vector.
    cad_rf = Vector((-19.0, 248.2))
    cad_rss = Vector((-82.5, 258.2))
    sim_v = P_RSS0 - P_RF
    cad_v = (cad_rss - cad_rf) * 0.001
    s = sim_v.length / cad_v.length
    ang = math.atan2(sim_v.y, sim_v.x) - math.atan2(cad_v.y, cad_v.x)

    m_align = (
        threejs_to_blender_mat()
        @ Matrix.Rotation(ang, 4, "Z")
        @ Matrix.Diagonal((0.001 * s, 0.001 * s, 0.001, 1.0))
        @ Matrix.Translation(Vector((-cad_rf.x, -cad_rf.y, 0.0)))
    )
    apply_transform(parts, m_align)

    mat_rocker = make_pbr_mat("AmdRockerAnodized", (0.20, 0.24, 0.30, 1.0), 0.72, 0.26)
    mat_silver = make_pbr_mat("AmdPivotSilver", (0.76, 0.80, 0.84, 1.0), 0.90, 0.20)
    for p in parts:
        nm = p.name.lower()
        if "ring" in nm or "screw" in nm:
            p.data.materials.append(mat_silver)
            clean_and_decimate(p, 0.03)
        else:
            p.data.materials.append(mat_rocker)
            clean_and_decimate(p, 0.07)

    join_by_material(parts, "rocker")
    print(f"  [Rocker] scale_xy={s:.4f}, rot_z={math.degrees(ang):+.2f} deg")
    export_glb(out_path)


# ============================================================================
# 5. Modular Knobby 29er Wheel (Specialized Roval + knobby tyre + 180mm rotor)
# ============================================================================
def build_wheel(obj_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    parts = [o for o in bpy.data.objects if o.type == "MESH"]

    # Specialized front wheel coords (mm): +Y up, -Z forward, +X drive side (rotor at X=-41.4).
    # Center of wheel in SPZ space: X=2.5, Y=362.3, Z=-786.1.
    # Map (x, y, z)_spz -> Three.js (-z + (-786.1), y - 362.3, x - 2.5) so:
    #   - Hub center -> (0, 0, 0)
    #   - Hub axle -> Three.js Z (rotor lands at -Z non-drive side, matching procedural wheel!)
    tyre_objs = [o for o in parts if "TYRE" in o.name.upper()]
    mn_t, mx_t = world_bbox(tyre_objs)
    cx = 2.5
    cy = (mn_t.y + mx_t.y) * 0.5
    cz = (mn_t.z + mx_t.z) * 0.5
    raw_radius_mm = max((mx_t.y - mn_t.y) * 0.5, (mx_t.z - mn_t.z) * 0.5)
    scale_m = FRONT_WHEEL_R_M / raw_radius_mm

    # Map SPZ (x, y, z) -> Three.js (-z + cz, y - cy, x - cx) scaled by scale_m (Z lateral unscaled mm->m slightly or uniform)
    m_spz_to_3js = Matrix((
        (0.0,     0.0,     -scale_m,  scale_m * cz),
        (0.0,     scale_m,  0.0,     -scale_m * cy),
        (scale_m, 0.0,      0.0,     -scale_m * cx),
        (0.0,     0.0,      0.0,      1.0),
    ))
    apply_transform(parts, threejs_to_blender_mat() @ m_spz_to_3js)

    mat_tyre = make_pbr_mat("SpzTyreRubber", (0.045, 0.050, 0.056, 1.0), 0.04, 0.88)
    mat_rim = make_pbr_mat("RovalCarbonRim", (0.08, 0.09, 0.11, 1.0), 0.42, 0.34)
    mat_hub = make_pbr_mat("RovalHubBlack", (0.07, 0.08, 0.10, 1.0), 0.72, 0.28)
    mat_spoke = make_pbr_mat("SpokeSteel", (0.34, 0.38, 0.44, 1.0), 0.82, 0.28)
    mat_rotor = make_pbr_mat("BrakeRotorSteel", (0.68, 0.72, 0.77, 1.0), 0.92, 0.20)

    # Group by material and join so 391 individual knobs/spokes become just 5 draw calls!
    buckets = {
        "tyre": [],
        "rim": [],
        "hub": [],
        "spoke": [],
        "rotor": [],
    }
    for p in parts:
        nm = p.name.upper()
        if "TYRE" in nm:
            p.data.materials.append(mat_tyre)
            # Keep carcass/knobs accurate while trimming dense sidewall rings
            if len(p.data.polygons) > 300:
                clean_and_decimate(p, 0.45)
            buckets["tyre"].append(p)
        elif "ROVAL" in nm or "SHELL" in nm:
            p.data.materials.append(mat_rim)
            clean_and_decimate(p, 0.18)
            buckets["rim"].append(p)
        elif "SOLID005" in nm or "DISC" in nm:
            p.data.materials.append(mat_rotor)
            clean_and_decimate(p, 0.05)
            buckets["rotor"].append(p)
        elif "SPOKE" in nm or "FRONT" in nm:
            p.data.materials.append(mat_spoke)
            clean_and_decimate(p, 0.04 if "NIPPLE" in nm or len(p.data.polygons) > 1000 else 0.12)
            buckets["spoke"].append(p)
        else:
            p.data.materials.append(mat_hub)
            clean_and_decimate(p, 0.04)
            buckets["hub"].append(p)

    for key, grp in buckets.items():
        if len(grp) <= 1:
            if grp:
                grp[0].name = f"wheel_{key}"
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in grp:
            o.select_set(True)
        bpy.context.view_layer.objects.active = grp[0]
        bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        joined.name = f"wheel_{key}"

    # Decimate joined tyre carcass/knobs and re-normalize XY radius to exact FRONT_WHEEL_R_M
    all_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    tyre_joined = bpy.data.objects.get("wheel_tyre")
    if tyre_joined is not None:
        clean_and_decimate(tyre_joined, 0.35)
    mn, mx = world_bbox(all_objs)
    post_max_r = max(abs(mn.x), abs(mx.x), abs(mn.z), abs(mx.z))
    if post_max_r > 0 and abs(post_max_r - FRONT_WHEEL_R_M) > 1e-4:
        renorm = FRONT_WHEEL_R_M / post_max_r
        apply_transform(all_objs, Matrix.Diagonal((renorm, 1.0, renorm, 1.0)))
        mn, mx = world_bbox(all_objs)
    print(f"  [Wheel] raw_r={raw_radius_mm:.2f} mm -> scale={scale_m:.6f} | max_r={max(abs(mn.x), abs(mx.x), abs(mn.z), abs(mx.z)):.4f} m")
    export_glb(out_path)


def main():
    argv = sys.argv
    idx = argv.index("--") + 1
    obj_dir, out_glb_dir = argv[idx], argv[idx + 1]

    build_front_triangle(
        os.path.join(obj_dir, "amd_front_triangle.obj"),
        os.path.join(out_glb_dir, "bike-4bar-front-triangle.glb"),
    )
    build_chainstay(
        os.path.join(obj_dir, "amd_chainstay.obj"),
        os.path.join(out_glb_dir, "bike-4bar-chainstay.glb"),
    )
    build_seatstay(
        os.path.join(obj_dir, "amd_seatstay.obj"),
        os.path.join(out_glb_dir, "bike-4bar-seatstay.glb"),
    )
    build_rocker(
        os.path.join(obj_dir, "amd_rocker.obj"),
        os.path.join(out_glb_dir, "bike-4bar-rocker.glb"),
    )
    build_wheel(
        os.path.join(obj_dir, "spz_front_wheel.obj"),
        os.path.join(out_glb_dir, "bike-wheel.glb"),
    )


if __name__ == "__main__":
    main()
