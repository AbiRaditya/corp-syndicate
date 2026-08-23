"""Headless build/validate/export for Corporate Syndicate machine assets.

Run from the repo root:
  <Blender binary> -b --python tools/blender/build_assets.py -- [--validate-only] [--no-previews]

Per machine: reset scene -> build -> finalize (apply transforms, bevels, smart-UV)
-> validate conventions -> save .blend -> export FBX -> write PBR PNG set ->
render a Cycles preview. Emits assets/export/manifest.json plus the generated
socket module src/shared/AssetSockets.ts. Exits non-zero on validation errors.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))  # tools/blender
ROOT = os.path.dirname(os.path.dirname(HERE))  # repo root
ASSETS = os.path.join(ROOT, "assets")
BLEND_DIR = os.path.join(ASSETS, "blender")
EXPORT_DIR = os.path.join(ASSETS, "export")
FBX_DIR = os.path.join(EXPORT_DIR, "fbx")
TEX_ROOT = os.path.join(EXPORT_DIR, "textures")
PREVIEW_DIR = os.path.join(EXPORT_DIR, "previews")

sys.path.insert(0, os.path.join(ASSETS, "blender"))

import lib  # noqa: E402
import machines as M  # noqa: E402
import textures as T  # noqa: E402

TILEABLE = {"Conveyor", "BarrierWall"}  # exactly 4.0 studs long on Y


def parse_opts():
    rest = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return {
        "validate_only": "--validate-only" in rest,
        "no_previews": "--no-previews" in rest,
    }


def rel(path):
    return os.path.relpath(path, ROOT).replace(os.sep, "/")


def validate(stats, name):
    errs, warns = [], []
    lo, hi = stats["lo"], stats["hi"]
    w, d, h = hi.x - lo.x, hi.y - lo.y, hi.z - lo.z

    long_axis = max(w, d)
    short_axis = min(w, d)
    if name in TILEABLE:
        if not (3.97 <= long_axis <= 4.03):
            errs.append(f"tileable length {long_axis:.3f} != 4.0")
        if short_axis > lib.MAX_FOOTPRINT + 1e-3:
            errs.append(f"cross-section {short_axis:.3f} exceeds {lib.MAX_FOOTPRINT}")
    else:
        if max(w, d) > lib.MAX_FOOTPRINT + 1e-3:
            errs.append(f"footprint {max(w, d):.3f} exceeds {lib.MAX_FOOTPRINT}")

    if abs(lo.z) > 5e-3:
        errs.append(f"origin not at bottom (min z = {lo.z:.4f})")
    if abs((lo.x + hi.x) / 2) > 0.03:
        errs.append(f"x not centered (center {((lo.x + hi.x) / 2):.4f})")
    if abs((lo.y + hi.y) / 2) > 0.03:
        warns.append(f"y off-center by {((lo.y + hi.y) / 2):.4f}")

    tris = stats["tris"]
    if tris > 10000:
        errs.append(f"{tris} triangles exceeds Roblox MeshPart limit (10000)")
    elif tris > 2500:
        warns.append(f"{tris} triangles above target budget (2500)")

    for required in ("SOCKET_status", "SOCKET_out"):
        if required not in stats["sockets"]:
            errs.append(f"missing socket {required}")
    return errs, warns, {"w": w, "d": d, "h": h}


def export_fbx(path):
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    base = {"filepath": path, "use_selection": True}
    try:
        bpy.ops.export_scene.fbx(
            **base,
            apply_scale_options="FBX_SCALE_ALL",
            bake_space_transform=True,
            object_types={"MESH"},
            add_leaf_bones=False,
            path_mode="ABSOLUTE",
        )
    except (AttributeError, TypeError, RuntimeError):
        # Newer exporter operator or changed kwargs: fall back to minimal args.
        bpy.ops.export_scene.fbx(**base)


def setup_preview_camera(stats):
    center = (stats["lo"] + stats["hi"]) / 2
    radius = max((stats["hi"] - stats["lo"]).length / 2, 1.5)

    cam_data = bpy.data.cameras.new("preview_cam")
    cam_data.lens = 50
    cam = bpy.data.objects.new("preview_cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    direction = Vector((1.0, -1.35, 0.75)).normalized()
    cam.location = center + direction * radius * 2.7

    target = bpy.data.objects.new("preview_target", None)
    bpy.context.scene.collection.objects.link(target)
    target.location = center
    track = cam.constraints.new("TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    sun_data = bpy.data.lights.new("key", "SUN")
    sun_data.energy = 3.5
    sun_data.angle = math.radians(15)
    sun = bpy.data.objects.new("key", sun_data)
    bpy.context.scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-30))

    fill_data = bpy.data.lights.new("fill", "AREA")
    fill_data.energy = radius * radius * 60
    fill_data.size = radius * 2
    fill = bpy.data.objects.new("fill", fill_data)
    bpy.context.scene.collection.objects.link(fill)
    fill.location = center + Vector((-2.0, -1.2, 1.6)) * radius

    world = bpy.data.worlds.new("preview_world")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.85, 0.86, 0.88, 1.0)
    bg.inputs[1].default_value = 0.7
    bpy.context.scene.world = world
    return {"cam": cam, "target": target, "lights": (sun, fill), "world": world}


def render_preview(path):
    scene = bpy.context.scene
    rig = setup_preview_camera(lib.scene_stats())
    scene.camera = rig["cam"]
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.render.resolution_x = 448
    scene.render.resolution_y = 448
    scene.render.filepath = path
    try:
        scene.view_settings.view_transform = "Standard"
    except TypeError:
        pass
    bpy.ops.render.render(write_still=True)
    for obj in (*rig["lights"], rig["target"], rig["cam"]):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.worlds.remove(rig["world"])


def write_ts_sockets(manifest, path):
    lines = [
        "/**",
        " * AUTO-GENERATED by tools/blender/build_assets.py — do not edit by hand.",
        " * Socket offsets are in asset-local space as authored in Blender:",
        " * +X right, +Y back, +Z up, origin at bottom-center (studs).",
        " * FactoryRenderer converts these to Roblox part-local space.",
        " */",
        "",
        "export interface AssetSocketSet {",
        "\treadonly status: ReadonlyArray<number>;",
        "\treadonly out: ReadonlyArray<number>;",
        "}",
        "",
        "export const ASSET_SOCKETS: ReadonlyMap<string, AssetSocketSet> = new Map([",
    ]
    for name in sorted(manifest["machines"]):
        entry = manifest["machines"][name]
        status = ", ".join(f"{v:.3f}" for v in entry["sockets"]["SOCKET_status"])
        out = ", ".join(f"{v:.3f}" for v in entry["sockets"]["SOCKET_out"])
        lines.append(f'\t["{name}", {{ status: [{status}], out: [{out}] }}],')
    lines.extend(["]);", ""])
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))


def main():
    opts = parse_opts()
    for d in (BLEND_DIR, FBX_DIR, TEX_ROOT, PREVIEW_DIR, EXPORT_DIR):
        os.makedirs(d, exist_ok=True)

    manifest = {
        "generator": "tools/blender/build_assets.py",
        "units": "1 Blender unit = 1 Roblox stud",
        "orientation": "-Y is authored forward; up is +Z; origin at bottom-center",
        "machines": {},
    }
    failed = []
    for name, spec in M.REGISTRY.items():
        print(f"\n=== {name} ===", flush=True)
        lib.reset_scene()
        kit = lib.Kit(lib.rgb(*spec["accent"]))
        spec["build"](kit)
        lib.finalize_scene()
        stats = lib.scene_stats()
        errs, warns, dims = validate(stats, name)

        blend_path = os.path.join(BLEND_DIR, f"{name}.blend")
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)

        entry = {
            "blend": rel(blend_path),
            "triangles": stats["tris"],
            "dimensionsStuds": {"width": round(dims["w"], 3),
                                "depth": round(dims["d"], 3),
                                "height": round(dims["h"], 3)},
            "sockets": {k: [round(c, 4) for c in v] for k, v in stats["sockets"].items()},
        }

        if errs:
            for e in errs:
                print(f"[ERROR] {name}: {e}", flush=True)
            failed.append(name)
            manifest["machines"][name] = entry
            continue

        fbx_path = os.path.join(FBX_DIR, f"{name}.fbx")
        export_fbx(fbx_path)
        tex_files = T.write_set(os.path.join(TEX_ROOT, name), spec["accent"])
        entry.update({
            "fbx": rel(fbx_path),
            "textures": {slot: rel(os.path.join(TEX_ROOT, name, fname))
                         for slot, fname in tex_files.items()},
        })

        if not opts["no_previews"]:
            preview_path = os.path.join(PREVIEW_DIR, f"{name}.png")
            render_preview(preview_path)
            entry["preview"] = rel(preview_path)

        for warn in warns:
            print(f"[WARN] {name}: {warn}", flush=True)
        print(f"[OK] {name}: tris={entry['triangles']} "
              f"wxdxh={dims['w']:.2f}x{dims['d']:.2f}x{dims['h']:.2f}", flush=True)
        manifest["machines"][name] = entry

    manifest_path = os.path.join(EXPORT_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2, sort_keys=True)

    ts_path = os.path.join(ROOT, "src", "shared", "AssetSockets.ts")
    write_ts_sockets(manifest, ts_path)

    built = len(manifest["machines"]) - len(failed)
    print(f"\nDone: {built}/{len(M.REGISTRY)} machines exported; "
          f"manifest={rel(manifest_path)} sockets={rel(ts_path)}", flush=True)
    if failed:
        print(f"VALIDATION FAILURES: {', '.join(failed)}", flush=True)
        sys.exit(2)


main()
