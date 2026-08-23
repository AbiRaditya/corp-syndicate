"""Shared modeling helpers for Corporate Syndicate machines.

Conventions (see tools/blender/conventions.md):
  * 1 Blender unit == 1 Roblox stud.
  * Grid cell is 4x4 studs; footprints stay <= 3.9 studs wide/deep
    (tileable pieces span exactly 4.0 along their axis).
  * Origin sits at the bottom-center of the cell.
  * Machine front / output side faces -Y.
  * Up axis is +Z. Named empties (SOCKET_*) mark runtime attach points.
"""

import math

import bpy
from mathutils import Vector

CELL = 4.0
MAX_FOOTPRINT = CELL - 0.1

# Palette (linear values derived from sRGB via ^2.2).
GUNMETAL = tuple((c / 255.0) ** 2.2 for c in (58, 63, 71)) + (1.0,)
DARK_TRIM = tuple((c / 255.0) ** 2.2 for c in (30, 33, 38)) + (1.0,)
STEEL = tuple((c / 255.0) ** 2.2 for c in (112, 118, 128)) + (1.0,)
CONCRETE = tuple((c / 255.0) ** 2.2 for c in (138, 138, 134)) + (1.0,)


def rgb(r, g, b):
    """8-bit sRGB -> Blender linear RGBA."""
    return ((r / 255.0) ** 2.2, (g / 255.0) ** 2.2, (b / 255.0) ** 2.2, 1.0)


def reset_scene():
    """Remove every object and orphan data block (cheap enough per machine)."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for blocks in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.worlds,
    ):
        for block in list(blocks):
            if block.users == 0:
                blocks.remove(block)


def make_mat(name, color, metallic=0.35, roughness=0.55, glow=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if glow > 0.0:
        for key in ("Emission Color", "Emission"):
            sock = bsdf.inputs.get(key)
            if sock is not None:
                sock.default_value = color
                break
        strength = bsdf.inputs.get("Emission Strength")
        if strength is not None:
            strength.default_value = glow
    return mat


class Kit:
    """Primitive kit bound to one machine scene.

    Materials are addressed by string key so builders stay terse:
    shell / trim / steel / accent / glow (+ any extras passed in).
    """

    def __init__(self, accent_linear, extras=None):
        self.mats = {
            "shell": make_mat("shell", GUNMETAL),
            "trim": make_mat("trim", DARK_TRIM, metallic=0.5, roughness=0.45),
            "steel": make_mat("steel", STEEL, metallic=0.8, roughness=0.35),
            "accent": make_mat("accent", accent_linear, metallic=0.25, roughness=0.5),
            "glow": make_mat("glow", accent_linear, metallic=0.0, roughness=0.3, glow=3.0),
        }
        if extras:
            self.mats.update(extras)

    def _mat(self, mat):
        if mat is None or isinstance(mat, bpy.types.Material):
            return mat
        return self.mats[mat]

    def _finish(self, obj, loc, rot, mat):
        obj.location = loc
        if any(rot):
            obj.rotation_euler = rot
        material = self._mat(mat)
        if material is not None:
            obj.data.materials.append(material)
        return obj

    def box(self, name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat="shell", bevel=0.0):
        bpy.ops.mesh.primitive_cube_add(size=1.0)
        obj = bpy.context.active_object
        obj.name = name
        obj.scale = size
        if bevel > 0.0:
            mod = obj.modifiers.new("bevel", "BEVEL")
            mod.width = bevel
            mod.segments = 2
            mod.limit_method = "ANGLE"
        return self._finish(obj, loc, rot, mat)

    def cyl(self, name, radius, depth, loc=(0, 0, 0), rot=(0, 0, 0), mat="shell",
            verts=16):
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth)
        return self._finish(bpy.context.active_object, loc, rot, mat)

    def cone(self, name, r_bottom, r_top, depth, loc=(0, 0, 0), rot=(0, 0, 0),
             mat="shell", verts=16):
        bpy.ops.mesh.primitive_cone_add(
            vertices=verts, radius1=r_bottom, radius2=r_top, depth=depth)
        return self._finish(bpy.context.active_object, loc, rot, mat)

    def torus(self, name, major, minor, loc=(0, 0, 0), rot=(0, 0, 0), mat="accent",
              major_segs=24, minor_segs=10):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=major, minor_radius=minor,
            major_segments=major_segs, minor_segments=minor_segs,
            location=loc, rotation=rot)
        return self._finish(bpy.context.active_object, loc, rot, mat)

    def sphere(self, name, radius, loc=(0, 0, 0), mat="glow", segs=16, rings=8):
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=segs, ring_count=rings, radius=radius, location=loc)
        return self._finish(bpy.context.active_object, loc, (0, 0, 0), mat)

    def socket(self, name, loc):
        emp = bpy.data.objects.new(name, None)
        emp.empty_display_size = 0.2
        bpy.context.scene.collection.objects.link(emp)
        emp.location = loc
        return emp


def finalize_scene():
    """Apply transforms/modifiers and give every mesh a UV map."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        return
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    try:
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    except RuntimeError:
        pass
    for o in meshes:
        while o.modifiers:
            mod = o.modifiers[0]
            bpy.context.view_layer.objects.active = o
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except RuntimeError:
                o.modifiers.remove(mod)
    try:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.03)
        bpy.ops.object.mode_set(mode="OBJECT")
    except RuntimeError:
        pass


def scene_stats():
    """Aggregate triangle count, world bounds, and socket positions."""
    tris = 0
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
        for corner in o.bound_box:
            w = o.matrix_world @ Vector(corner)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    sockets = {
        o.name: tuple(o.location)
        for o in bpy.context.scene.objects
        if o.type == "EMPTY" and o.name.startswith("SOCKET_")
    }
    return {"tris": tris, "lo": lo, "hi": hi, "sockets": sockets}
