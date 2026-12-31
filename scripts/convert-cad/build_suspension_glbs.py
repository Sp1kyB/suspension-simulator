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


def shade_smooth_with_sharp_edges(obj, angle_deg: float = 32.0):
    """Smooth shading that keeps machined edges crisp instead of smearing normals across them."""
    obj.data.set_sharp_from_angle(angle=math.radians(angle_deg))


def set_origin(obj, origin: Vector):
    """Move the object's origin without moving its vertices, so a dial can turn about its axis."""
    obj.data.transform(Matrix.Translation(-origin))
    obj.location = origin


def split_faces(obj, predicate, name: str):
    """Move the faces whose vertices all satisfy `predicate` into a new object."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    rest = bm.copy()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(predicate(v.co) for v in f.verts)], context="FACES")
    bmesh.ops.delete(rest, geom=[f for f in rest.faces if all(predicate(v.co) for v in f.verts)], context="FACES")
    assert bm.faces and rest.faces, f"Nothing to split off as {name}"
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    rest.to_mesh(obj.data)
    bm.free()
    rest.free()
    part = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(part)
    return part


def finish(obj, mat, parent, ratio: float):
    """Material, parent, decimation and crisp shading for one part."""
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    obj.parent = parent
    clean_and_decimate(obj, ratio)
    shade_smooth_with_sharp_edges(obj)


def make_dial(obj, node: str, centre: Vector, marks, mat_mark):
    """
    Name a dial, add pointer marks so its angle can be read, and put its origin on its axis.
    `marks` lists boxes as (centre offset, size) in metres.
    """
    for offset, size in marks:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=centre + Vector(offset))
        box = bpy.context.active_object
        box.data.transform(Matrix.Diagonal((*size, 1.0)))
        box.data.materials.append(mat_mark)
        bpy.ops.object.select_all(action="DESELECT")
        box.select_set(True)
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.join()
    set_origin(obj, centre)
    obj.name = node


def side_marks(radius: float, height: float, width: float):
    """One full-height mark on a knob's side and two half-height ones, so a mark is always in view."""
    marks = []
    for i, share in enumerate((1.0, 0.45, 0.45)):
        a = math.radians(-90.0 + 120.0 * i)
        marks.append(((radius * math.cos(a), radius * math.sin(a), 0.0), (width, width, height * share)))
    return marks


def is_dial(obj) -> bool:
    return obj.name.startswith("dial_")


# ============================================================================
# 1. Fox Fork (from Fox36.stl -> public/models/fox-fork.glb)
# ============================================================================
# Measured in the STL, which is in centimetres with the steerer along +Y
FORK_CAD_CROWN_RACE_Y_CM = 8.3
FORK_CAD_AXLE_Y_CM = -46.57
FORK_CAD_AXLE_AHEAD_OF_LEGS_CM = 3.93
FORK_AXLE_TO_CROWN_M = 0.583
FORK_AXLE_OFFSET_M = 0.044
FORK_STEERER_TOP_M = 0.165  # cut to end inside the stem


def build_fox_fork(stl_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.stl_import(filepath=stl_path)
    root_mesh = bpy.context.selected_objects[0]
    bpy.context.view_layer.objects.active = root_mesh
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")
    parts = list(bpy.data.objects)

    def raw_box(p):
        mn, mx = world_bbox([p])
        return mn, mx, mx - mn

    # Identify each island by its place and size in the raw STL (cm)
    named = {}
    for p in parts:
        mn, mx, d = raw_box(p)
        damper_side = (mn.x + mx.x) < 0
        if mx.y > 20:
            named["steerer"] = p
        elif d.y > 40:
            named["lowers"] = p
        elif d.y > 30:
            named["stanchion_damper" if damper_side else "stanchion_air"] = p
        elif d.y > 5 and d.x > 10:
            named["crown"] = p
        elif mn.y > 4:
            if not damper_side:
                named["air_cap" if d.x > 3 else "air_cap_centre"] = p
            elif mx.y < 6.5:
                named["damper_ring"] = p
            else:
                named["dial_hsc" if d.x > 3.2 else "dial_lsc"] = p
        elif mn.y > -20:
            named["wiper_damper" if damper_side else "wiper_air"] = p
        else:
            named[f"bolt_{sum(k.startswith('bolt') for k in named)}"] = p
    assert len(named) == len(parts) == 16, f"Unexpected fork islands: {sorted(named)}"

    # One uniform scale from axle and crown race to 583 mm. It turns the 36 mm legs into 38.3 mm.
    k = FORK_AXLE_TO_CROWN_M / (FORK_CAD_CROWN_RACE_Y_CM - FORK_CAD_AXLE_Y_CM)
    centres = {}
    for side in ("damper", "air"):
        mn, mx, _ = raw_box(named[f"stanchion_{side}"])
        centres[side] = (mn + mx) * 0.5
    right = (centres["damper"] - centres["air"])  # damper leg is on the rider's right
    right = Vector((right.x, 0.0, right.z)).normalized()
    up = Vector((0.0, 1.0, 0.0))
    forward = up.cross(right)
    legs = (centres["damper"] + centres["air"]) * 0.5
    # Blender axes: +X forward, +Z up, -Y right (exported as Three.js +X, +Y, +Z)
    rows = (forward * k, -right * k, up * k)
    shift = (
        FORK_AXLE_OFFSET_M - k * (forward.dot(legs) + FORK_CAD_AXLE_AHEAD_OF_LEGS_CM),
        k * right.dot(legs),
        -k * FORK_CAD_CROWN_RACE_Y_CM,
    )
    m = Matrix([(*rows[i], shift[i]) for i in range(3)] + [(0.0, 0.0, 0.0, 1.0)])
    apply_transform_to_meshes(parts, m)

    # Shorten the steerer to the length of the frame's head tube and stem
    for v in named["steerer"].data.vertices:
        if v.co.z > FORK_STEERER_TOP_M:
            v.co.z = FORK_STEERER_TOP_M

    # The rebound knob under the damper leg belongs to the same island as the lowers
    knob_top = (-49.15 - FORK_CAD_CROWN_RACE_Y_CM) * k
    knob = split_faces(named["lowers"], lambda c: c.z < knob_top and c.y < 0, "rebound_knob")

    mat_kashima = make_pbr_mat("KashimaGold", (0.76, 0.50, 0.15, 1.0), 0.88, 0.24)
    mat_lowers = make_pbr_mat("FoxLowersBlack", (0.035, 0.037, 0.042, 1.0), 0.15, 0.42)
    mat_crown = make_pbr_mat("AnodizedBlack", (0.05, 0.055, 0.065, 1.0), 0.50, 0.40)
    mat_blue = make_pbr_mat("FoxBlueDial", (0.03, 0.20, 0.80, 1.0), 0.60, 0.28)
    mat_red = make_pbr_mat("FoxRed", (0.75, 0.04, 0.05, 1.0), 0.60, 0.28)
    mat_silver = make_pbr_mat("CncSilver", (0.75, 0.78, 0.82, 1.0), 0.80, 0.28)
    mat_rubber = make_pbr_mat("WiperRubber", (0.04, 0.04, 0.05, 1.0), 0.05, 0.82)
    mat_mark = make_pbr_mat("DialMark", (0.95, 0.95, 0.95, 1.0), 0.0, 0.5)

    g_upper = create_empty("upper")
    g_stanchion_air = create_empty("stanchion_air")
    g_lower = create_empty("lower")
    named["stanchion_air"].name = "stanchion_air_mesh"

    layout = {
        "steerer": (mat_crown, g_upper, 1.0),
        "crown": (mat_crown, g_upper, 0.50),
        "stanchion_damper": (mat_kashima, g_upper, 0.60),
        "stanchion_air": (mat_kashima, g_stanchion_air, 0.60),
        "damper_ring": (mat_crown, g_upper, 0.60),
        "air_cap": (mat_silver, g_upper, 0.60),
        "air_cap_centre": (mat_blue, g_upper, 0.50),
        "dial_hsc": (mat_blue, g_upper, 0.20),
        "dial_lsc": (mat_blue, g_upper, 0.30),
        "lowers": (mat_lowers, g_lower, 0.55),
        "wiper_damper": (mat_rubber, g_lower, 0.50),
        "wiper_air": (mat_rubber, g_lower, 0.50),
    }
    for key, p in named.items():
        mat, parent, ratio = layout.get(key, (mat_silver, g_lower, 0.40))
        finish(p, mat, parent, ratio)
    finish(knob, mat_red, g_lower, 1.0)

    for key, r0, r1 in (("dial_hsc", 0.0150, 0.0195), ("dial_lsc", 0.0040, 0.0125)):
        mn, mx = world_bbox([named[key]])
        c = (mn + mx) * 0.5
        top = mx.z - c.z
        make_dial(named[key], key, c, [(((r0 + r1) / 2, 0.0, top), (r1 - r0, 0.0022, 0.0012))], mat_mark)
    # High-speed rebound is the CAD knob; low-speed rebound is an added inner knob below it
    mn, mx = world_bbox([knob])
    c = (mn + mx) * 0.5
    r = (mx.x - mn.x) * 0.5
    half = (mx.z - mn.z) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r * 0.55, depth=0.008, location=(c.x, c.y, mn.z - 0.003))
    lsr = bpy.context.active_object
    lsr_c = lsr.location.copy()
    apply_transform_to_meshes([lsr], Matrix.Translation(lsr_c))
    lsr.location = (0.0, 0.0, 0.0)
    finish(lsr, mat_crown, g_lower, 1.0)
    make_dial(knob, "dial_hsr", c, side_marks(r, half * 1.3, 0.0024), mat_mark)
    make_dial(lsr, "dial_lsr", lsr_c, side_marks(r * 0.55, 0.0070, 0.0020), mat_mark)

    join_group_by_material(g_upper, "fork_upper", keep_separate_pred=is_dial)
    join_group_by_material(g_stanchion_air, "fork_air")
    join_group_by_material(g_lower, "fork_lower", keep_separate_pred=is_dial)

    seal = (-16.2 - FORK_CAD_CROWN_RACE_Y_CM) * k
    print(f"  [Fork] scale={k * 100:.4f} | leg spacing={(centres['damper'] - centres['air']).length * k:.4f} m | seal top Y={seal:.4f} m")
    export_glb(out_path)


# ============================================================================
# 2. Fox Float X2 (from fox_float_x2.obj -> public/models/float-x2.glb)
# ============================================================================
X2_CAD_EYE_TO_EYE_MM = 150.6  # bushing centres at x = 19.0 and x = -131.6
X2_CAD_UPPER_EYE_X_MM = 19.0
X2_CAD_SHAFT_RADIUS_MM = 12.5
X2_EYE_TO_EYE_M = 0.230
X2_CAD_DIAL_AXIS = (0.76604, -0.64279, 0.0)  # Blender axes: forward and towards the viewer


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
    mat_mark = make_pbr_mat("DialMark", (0.95, 0.95, 0.95, 1.0), 0.0, 0.5)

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
    shaft_r = X2_CAD_SHAFT_RADIUS_MM * k
    head_z = (-0.7 - X2_CAD_UPPER_EYE_X_MM) * k
    shaft = split_faces(
        parts["SPZ_SHOCK_UPPER"],
        lambda c: math.hypot(c.x, c.y) < shaft_r * 1.01 and c.z < head_z,
        "KashimaShaft",
    )
    parts["KashimaShaft"] = shaft
    layout["KashimaShaft"] = (mat_kashima, g_upper, 1.0)

    # Each adjuster is a high-speed ring around a low-speed centre: split them so both can turn.
    # Their faces are angled 50 degrees forward, so work in a frame where the dial axis is +Z.
    tilt = Vector((0.0, 0.0, 1.0)).rotation_difference(Vector(X2_CAD_DIAL_AXIS))
    dials = []
    for name, ring, hub, split_mm in (
        ("SPZ_SHOCK_ADJUSTER_1", "dial_hsc", "dial_lsc", 3.6),
        ("SPZ_SHOCK_ADJUSTER_2", "dial_hsr", "dial_lsr", 2.4),
    ):
        p = parts[name]
        p.data.transform(tilt.inverted().to_matrix().to_4x4())
        mn, mx = world_bbox([p])
        c = (mn + mx) * 0.5
        assert abs((mx.x - mn.x) - (mx.y - mn.y)) < 1e-5, f"{name} is not square to its axis"
        p.data.transform(Matrix.Translation(-c))
        radius = (mx.x - mn.x) * 0.5
        parts[hub] = split_faces(p, lambda v, r=split_mm * k: math.hypot(v.x, v.y) < r, hub)
        layout[hub] = (mat_black, g_upper, 0.20)
        dials.append((name, ring, tilt @ c, split_mm * k, radius))
        dials.append((hub, hub, tilt @ c, 0.0, split_mm * k))

    for name, (mat, parent, ratio) in layout.items():
        finish(parts[name], mat, parent, ratio)

    for name, node, c, r0, r1 in dials:
        p = parts[name]
        lo, hi = r0 + (r1 - r0) * 0.15, r0 + (r1 - r0) * 0.75
        face = max(v.co.z for v in p.data.vertices if lo < math.hypot(v.co.x, v.co.y) < hi)
        make_dial(p, node, Vector((0.0, 0.0, 0.0)), [(((lo + hi) / 2, 0.0, face), (hi - lo, 0.0013, 0.0008))], mat_mark)
        p.rotation_mode = "QUATERNION"
        p.rotation_quaternion = tilt
        p.location = c

    def centre_z(name):
        mn, mx = world_bbox([parts[name]])
        return (mn.z + mx.z) * 0.5

    e2e = centre_z("SPZ_SHOCK_BUSH_2") - centre_z("SPZ_SHOCK_BUSH")
    can_top = world_bbox([parts["SPZ_SHOCK_LOWER"]])[1].z
    print(f"  [FloatX2] E2E={e2e:.4f} m | visible shaft={world_bbox([shaft])[1].z - can_top:.4f} m | can top Y={can_top:.4f} m")
    assert abs(e2e - X2_EYE_TO_EYE_M) < 5e-4

    join_group_by_material(g_upper, "x2_upper", keep_separate_pred=is_dial)
    join_group_by_material(g_lower, "x2_lower", keep_separate_pred=is_dial)
    join_group_by_material(g_air_sleeve, "x2_sleeve")
    export_glb(out_path)


# ============================================================================
# 3. RockShox Super Deluxe Coil (from super_deluxe_coil.obj -> public/models/super-deluxe-coil.glb)
# ============================================================================
COIL_CAD_EYE_TO_EYE_MM = 250.0
COIL_CAD_RESERVOIR_Y_MM = 44.8
COIL_EYE_TO_EYE_M = 0.230


def build_super_deluxe_coil(obj_path: str, out_path: str):
    reset_scene()
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    parts = {o.name.replace("Deluxe_Coil_", ""): o for o in bpy.data.objects if o.type == "MESH"}

    # One uniform scale from 250 to 230 mm. The clear shaft between body and bumper becomes
    # 64.9 mm, which matches the 65 mm stroke. Mirrored in depth like the Float X2, so the
    # climb lever and rebound dial are on the side the default camera looks from.
    k = COIL_EYE_TO_EYE_M / COIL_CAD_EYE_TO_EYE_MM
    m_step_to_blender = Matrix((
        (0.0, k, 0.0, 0.0),
        (0.0, 0.0, k, 0.0),
        (-k, 0.0, 0.0, 0.0),
        (0.0, 0.0, 0.0, 1.0),
    ))
    apply_transform_to_meshes(list(parts.values()), m_step_to_blender)

    # Drop the static spring, which the app replaces with a moving one, and the piston parts
    # sealed inside the body, which can never be seen
    hidden = ("Shaft001", "Shaft002", "Shaft003", "Shaft004", "Shaft005", "Shaft006", "main_body016")
    for name in ("main_body006", *hidden):
        bpy.data.objects.remove(parts.pop(name))

    mat_black = make_pbr_mat("RsAnodizedBlack", (0.05, 0.055, 0.065, 1.0), 0.55, 0.36)
    mat_steel = make_pbr_mat("RsShaftSteel", (0.32, 0.34, 0.38, 1.0), 0.90, 0.18)
    mat_red = make_pbr_mat("RsRedDial", (0.75, 0.04, 0.05, 1.0), 0.60, 0.28)
    mat_blue = make_pbr_mat("RsBlueAccent", (0.02, 0.42, 0.80, 1.0), 0.40, 0.35)
    mat_silver = make_pbr_mat("RsSilver", (0.70, 0.74, 0.78, 1.0), 0.85, 0.26)
    mat_brass = make_pbr_mat("RsBrassBushing", (0.78, 0.62, 0.16, 1.0), 0.70, 0.34)
    mat_bumper = make_pbr_mat("RsBumper", (0.10, 0.10, 0.11, 1.0), 0.06, 0.78)
    mat_mark = make_pbr_mat("DialMark", (0.95, 0.95, 0.95, 1.0), 0.0, 0.5)

    g_upper = create_empty("upper")
    g_preload = create_empty("preload_collar")
    g_lower = create_empty("lower")

    materials = {
        "Shaft": mat_steel,
        "Shaft008": mat_bumper,
        "Shaft011": mat_brass,
        "main_body013": mat_brass,
        "main_body010": mat_blue,
        "main_body011": mat_silver,
        "main_body012": mat_silver,
        "main_body015": mat_red,
    }
    ratios = {"main_body017": 0.12, "Shaft": 0.15, "Shaft007": 0.35, "main_body003": 0.35}
    # The rebound screw at the lower eyelet is filed under the main body but moves with the shaft
    lower_extra = {"main_body015"}
    for name, p in parts.items():
        if name == "main_body004":
            parent = g_preload
        elif name.startswith("Shaft") or name in lower_extra:
            parent = g_lower
        else:
            parent = g_upper
        finish(p, materials.get(name, mat_black), parent, ratios.get(name, 0.20))

    def centre(name):
        mn, mx = world_bbox([parts[name]])
        return (mn + mx) * 0.5

    axis_x = COIL_CAD_RESERVOIR_Y_MM * k
    # Low-speed compression: the CAD knob on top of the reservoir
    mn, mx = world_bbox([parts["main_body001"]])
    c = Vector((axis_x, 0.0, (mn.z + mx.z) * 0.5))
    r = (mx.y - mn.y) * 0.5
    make_dial(parts["main_body001"], "dial_lsc", c, [
        ((0.0, -r * 0.55, (mx.z - mn.z) * 0.5), (0.0016, r * 0.8, 0.0010)),
        ((0.0, -r, (mx.z - mn.z) * 0.2), (0.0016, 0.0012, (mx.z - mn.z) * 0.5)),
    ], mat_mark)
    # High-speed compression: not in the CAD, so a plain ring is added under the low-speed knob
    ring_z = mn.z + 0.0035
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r * 1.25, depth=0.004, location=(0.0, 0.0, 0.0))
    ring = bpy.context.active_object
    ring_c = Vector((axis_x, 0.0, ring_z))
    apply_transform_to_meshes([ring], Matrix.Translation(ring_c))
    finish(ring, mat_silver, g_upper, 1.0)
    make_dial(ring, "dial_hsc", ring_c, side_marks(r * 1.25, 0.0038, 0.0020), mat_black)
    # Hydraulic bottom-out: the cap at the foot of the reservoir
    mn, mx = world_bbox([parts["main_body007"]])
    c = Vector((axis_x, 0.0, (mn.z + mx.z) * 0.5))
    make_dial(parts["main_body007"], "dial_hbo", c, [
        ((0.0, mn.y - 0.0002, mn.z - c.z + 0.005), (0.0022, 0.0012, 0.006)),
    ], mat_mark)
    # Low-speed rebound at the lower eyelet: the red knob and its barrel turn about a fore-aft axis
    knob = parts["Shaft009"]
    c = centre("Shaft009")
    tilt = Vector((0.0, 0.0, 1.0)).rotation_difference(Vector((1.0, 0.0, 0.0)))
    to_axis = tilt.inverted().to_matrix().to_4x4() @ Matrix.Translation(-c)
    for name in ("Shaft009", "main_body015"):
        parts[name].data.transform(to_axis)
    mn, mx = world_bbox([knob])
    bpy.ops.object.select_all(action="DESELECT")
    parts["main_body015"].select_set(True)
    knob.select_set(True)
    bpy.context.view_layer.objects.active = knob
    bpy.ops.object.join()
    marks = [((x, y, mx.z - 0.003), size) for (x, y, _), size in side_marks((mx.x - mn.x) * 0.5, 0.005, 0.0016)]
    make_dial(knob, "dial_lsr", Vector((0.0, 0.0, 0.0)), marks, mat_mark)
    knob.rotation_mode = "QUATERNION"
    knob.rotation_quaternion = tilt
    knob.location = c

    e2e = centre("main_body013").z - centre("Shaft011").z
    collar_low = world_bbox([parts["main_body004"]])[0].z
    cup_top = world_bbox([parts["Shaft010"]])[1].z
    print(f"  [SuperDeluxe] E2E={e2e:.4f} m | collar bottom Y={collar_low:.4f} m | cup top Y={cup_top:.4f} m")
    assert abs(e2e - COIL_EYE_TO_EYE_M) < 5e-4

    # The app lights the bumper at bottom-out, so it stays a separate, named mesh
    parts["Shaft008"].name = "bumper"

    join_group_by_material(g_upper, "rs_upper", keep_separate_pred=is_dial)
    join_group_by_material(g_preload, "rs_preload")
    join_group_by_material(g_lower, "rs_lower", keep_separate_pred=lambda o: is_dial(o) or o.name == "bumper")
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
