# Plan: Hybrid CAD `.glb` Rigs & Dual Linkage Toggle (Milestone 7)

> **Status:** experimental, on `main` behind switches that are off by default (since `2.2.0`). `M7-01` and `M7-04` to `M7-06` are built. The `M7-02` CAD bike was rejected by the owner and dropped by the owner on 2027-01-01, so the frame and wheels stay procedural.
> **Companion Docs:** [Plan.md](./Plan.md) · [implementation_plan.md](./implementation_plan.md) · [full-bike-rider-terrain.md](./full-bike-rider-terrain.md) · [DECISIONS_AND_RISKS.md](../DECISIONS_AND_RISKS.md) · [TASKS.md](../../agent/TASKS.md)

## 1. Goal

Upgrade the 3D visual fidelity of the suspension components and full-bike chassis using decimated, Draco-compressed CAD `.glb` shells while keeping all physics, zero-commit 60 fps playback, dynamic helical coil deformation, cutaway token stacks, and exact linkage closure intact—and add a **`[4-Bar Horst | 6-Bar Enduro]`** linkage toggle so users can A/B compare two real-world linkage designs with the same suspension tune.

Out of scope: modifying spring, damper, tyre, or RK4 force laws; shipping raw CAD archives (`assets-raw/` stays git-ignored); public redistribution of third-party CAD files (private/local project scope).

---

## 2. Verified CAD Asset Inventory & Feasibility (`assets-raw/`)

All source archives were evaluated offline using **FreeCAD 26.3** (`freecadcmd.exe`) and **Blender 5.3** (`blender.exe` with built-in Draco encoder):

| Target Asset | Source Archive & File | Geometry Findings | Verified Draco `.glb` |
| :--- | :--- | :--- | :--- |
| `public/models/fox-fork.glb` | `fox-float-36-2015-kashima-1` (`Fox36.stl`, 5.49 MB) | 16 loose islands; crown race at `y = 8.3 cm`, axle at `y = -46.57 cm`, 44 mm offset; one even scale (`1.0625`) to `0.583 m` A2C makes the 36 mm legs 38.3 mm | `48,537` tris · **`174.4 KB`** |
| `public/models/float-x2.glb` | `fox-float-x2-shock-absorber-1` (`FOX_FLOAT_X2.stp`, 4.64 MB) | 10 clean solids, 25 mm damper shaft, modelled at `150.6 mm` E2E; scale evenly to `0.230 m` (do not stretch), split the shaft from the head and colour it gold, keep dials as separate nodes | `33,586` tris · **`127.9 KB`** |
| `public/models/super-deluxe-coil.glb` | `rockshox-super-deluxe-coil-ultimate-1` (`.step`, 14.22 MB) | 36 solids at `250.0 mm` E2E; one even scale to `0.230 m`, which leaves 64.9 mm of clear shaft; static spring (`main body006`) replaced by the moving one, seated at `-0.0475 m` and `-0.2048 m` | `62,812` tris · **`249.5 KB`** |
| `public/models/bike-4bar-*.glb` | `enduro_bike_by_pax-1` (`AMD_Enduro_Bike.STEP` inside `.rar`, 563.8 MB) | **True classic 4-bar Horst-link** with 199 named parts (`1_Frame_main_body_AMD_bike`, `11_Frame_Swingarm_UP_AMD_Bike`, lower chainstay, `5_Frame_R_Shock_connection_AMD_Bike`, wheels, cranks, cockpit, dropper/saddle) and open vertical shock bay | Est. `~500–800 KB` *(pending full FreeCAD pass)* |
| `public/models/bike-6bar-*.glb` & shared wheels | `enduro-mountain-bike-1` (`spz_full_assy_asm.stp`, 103.2 MB) | **2020 Specialized Enduro 6-bar Horst-link** (low downtube shock tunnel); BB `347 mm` (+3 mm), CS `444 mm` (+4 mm), WB `1,230 mm` (-2.8%), 482-face carbon main frame, knobby 29er wheels (`773 mm` OD → scale `0.9625` for 29er / `0.9133` for mullet) | Est. `~650–900 KB` |

*Skipped archive:* `mtb-fork-100x15mm-29-27-5-1` (`55-7200.stp`) — confirmed 32 mm stanchion, 100 mm XC fork with only `81.9 mm` exposed stanchion (would clip crown before `170 mm` stroke) and a bolted Hope Mono M4 caliper.

---

## 3. Hybrid 3D Architecture (Supersedes Procedural-Only Part of ADR-P3)

1. **Offline Conversion Pipeline (`scripts/convert-cad/`):**
   - `export_step_to_obj.py` (FreeCAD headless): applies `getGlobalPlacement()` per leaf `Part::Feature` before tessellating (`LinearDeflection = 0.18–0.25 mm`).
   - `build_suspension_glbs.py` & `build_bike_glbs.py` (Blender headless): normalizes SI metres / Y-up / exact `rigTypes.ts` origins, cleans non-manifold vertices, assigns Principled BSDF PBR materials, decimates to ~30–55k tris per rig, and exports Draco level 6 `.glb`s to `public/models/`.
   - Local Draco decoders (`draco_decoder.wasm`, `draco_wasm_wrapper.js`, `draco_decoder.js`) copied from `node_modules/three/examples/jsm/libs/draco/gltf/` into `public/draco/` so `useGLTF(url, '/draco/')` runs offline with zero CDN fetch.
2. **Imperative Zero-Commit Runtime (`src/scene/`):**
   - `CadSuspensionRigs.tsx` (`Fox38HybridRig`, `FloatX2HybridRig`, `SuperDeluxeCoilHybridRig`) implements `ProceduralRigHandle` (`applyState(stroke_m, shaftVel_mps, bottomOutActive)`), clones `gltf.scene` with unique disposable materials per mount, and drives `lower` (`+stroke_m`), `preload_collar` (`-preloadOffset_m`), cutaway opacity (`stanchion_air` / `air_sleeve`), `InstancedMesh` token stacks, and the zero-GC dynamic helical coil imperatively inside `useFrame`.
   - Each hybrid rig wraps its CAD inner component in `RigErrorBoundary` + `<Suspense>` falling back directly to the existing procedural rigs (preserving headless Vitest and instant first paint). `useGLTF.preload(...)` is guarded to browser environments only.
   - `SimViewportCanvas.tsx` adds a lightweight procedural studio `<Environment resolution={256} frames={1}>` with 4 `<Lightformer>` panels (zero external HDR download) so metallic Kashima and anodized CAD finishes reflect accurately.

---

## 4. Dual Linkage Toggle (`[4-Bar Horst | 6-Bar Enduro]`)

`FrameKinematicsPort` in `src/types/contracts.ts` already isolates linkage geometry from all component force laws:

| Linkage Mode | Visual Bike | Shock Mount & Fit | Kinematics (`230×65` shock) |
| :--- | :--- | :--- | :--- |
| **`horst4Bar`** *(default)* | `AMD_Enduro_Bike.STEP` (classic 4-bar Horst-link) | Open front-triangle diagonal mount (seat-tube rocker → lower downtube) | Existing closed-loop 4-bar Horst-link (`LR: 2.805 → 2.217:1`, `161.5 mm` travel) |
| **`enduro6Bar`** | `spz_full_assy_asm.stp` (2020 Specialized Enduro 6-bar) | Low-slung downtube tunnel mount (normalized `25 mm` forward from stock `205×60` to fit our `230×65` shocks cleanly for apples-to-apples A/B comparison) | Closed-loop 6-bar solver (`[CALIBRATED ESTIMATE]` Specialized Enduro-style curve: higher starting leverage `LR: ~3.05 → 2.38:1`, `~170 mm` travel, rearward initial axle path) |

### Contract Changes (`M7-03` — Blocked Pending `src/types/**` Approval)
- `src/types/suspension.ts`: add `export type LinkageArchitectureId = 'horst4Bar' | 'enduro6Bar'` and `readonly linkageId: LinkageArchitectureId` on `SuspensionTuningParams` (default `'horst4Bar'`).
- `src/types/telemetry.ts`: add optional `SixBarExtraPivots` (`auxLinkLower: Point2D`, `auxLinkUpper: Point2D`) on `BikePoseSnapshot` so `FullBikeEnduroRig` animates the two extra 6-bar links with zero allocations.
- `TopControlBar.tsx`: add `[4-Bar | 6-Bar]` toggle beside `[29er | Mullet]`, preserving pinned A/B ghost traces across linkage switches.

---

## 5. Build Order & Verification Gate 5

What is left to build is tracked in [agent/TASKS.md](../../agent/TASKS.md):
- **`M7-01` `[Neon]` Suspension CAD `.glb` Pipeline & Hybrid Rigs:** `scripts/convert-cad/**`, `public/models/{fox-fork,float-x2,super-deluxe-coil}.glb`, `public/draco/*`, `src/scene/rigs/CadSuspensionRigs.tsx`, studio `<Environment>` IBL in `SimViewportCanvas.tsx`, and `FullBikeEnduroRig.tsx` wiring. *(No `src/types/**` changes.)*
- **`M7-02` `[Neon]` Modular CAD Bike Chassis & Wheels:** `bike-chassis` + `bike-wheel-front` + `bike-wheel-rear` Draco `.glb` skins integrated into `FullBikeEnduroRig.tsx` with `29er`/`mullet` scaling flush on `Y = 0` and procedural fallbacks. *(No `src/types/**` changes.)*
- **`M7-03` `[Carbon]` `[4-Bar | 6-Bar]` Linkage Toggle & Dual-Bike Solver:** Blocked on `src/types/**` approval; adds `sixBarEnduroGeometry.ts`, `sixBarEnduroSolver.ts`, `kinematicsAdapter.ts` dispatch, 4-bar (`AMD_Enduro_Bike.STEP`) vs. 6-bar (`spz_full_assy_asm.stp`) skins, and `TopControlBar` toggle.

### Verification Gate 5
1. **Asset Budget & Offline Load:** Total suspension `.glb` payload `< 600 KB`, total bike + wheels `< 1.5 MB`, local `/draco/` decoding with zero external network requests.
2. **Zero-Commit & Performance:** React `<Profiler>` records `0` commits across 300 frames (`tests/zeroCommitPlayback.test.tsx`), `< 4.0 ms` JS frame budget maintained.
3. **Kinematics Closure:** `1,000`-point sweep asserts `< 1e-6 mm` pin-to-pin closure and exact `230.000 → 165.000 mm` shock E2E on both `horst4Bar` and `enduro6Bar` across `29er` and `mullet`.
4. **Visual Grounding & Fit:** Unloaded `29er` (`372/372 mm`) and `mullet` (`372/353 mm`) CAD tyres sit flush on `Y = 0`; zero eyelet detachment or fork-crown clipping across `0–100%` travel.

---

## 6. Experimental Release on `main` (`M7-04`)

Approved by the owner on 2026-12-31. The CAD fork and shocks go to `main` behind a **Realistic models** switch that is off by default.

1. **Switch:** a "Realistic models (experimental)" button in the 3D viewport header, beside Full Bike / Isolated. It is stored in the view settings in `useSimConfigStore`, not in the tuning, so it cannot affect physics, A/B pins or `src/types/**`.
2. **Off:** the app draws the same procedural rigs and lighting as today and downloads no CAD file or decoder. The preloads at the top of `CadSuspensionRigs.tsx` move behind the switch, and the studio lighting applies only when it is on.
3. **On:** the CAD fork and shocks load, with the procedural rigs shown until they are ready or if they fail. The frame and wheels stay procedural.
4. **Tests:** switch off makes no request for `/models/` or `/draco/`; switch on loads all three; switching while paused keeps the pose and the run; browser tests cover both states and the frame budget.
5. **Release:** one pull request into `main` as `2.2.0-alpha.1`, reviewed and merged by the owner, then a GitHub pre-release on the merge commit. `v2.1.1` stays the latest release.
6. **Way back:** revert the one pull request.
