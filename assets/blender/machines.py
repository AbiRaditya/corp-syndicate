"""Procedural builders for all 14 Corporate Syndicate node kinds.

Every builder receives a lib.Kit, composes low-poly primitives around the
bottom-center origin (front = -Y), registers SOCKET_status / SOCKET_out
empties, and is registered with its accent color mirroring NODE_COLORS in
FactoryRenderer.ts so meshes, UI, and status lights stay coherent.
"""

import math

import lib


REGISTRY = {}


def machine(name, accent):
    def deco(fn):
        REGISTRY[name] = {"build": fn, "accent": accent}
        return fn
    return deco


def _slab(k, size=(3.7, 3.7), height=0.4, mat="shell"):
    """Standard base slab every machine stands on."""
    return k.box("base_slab", (size[0], size[1], height),
                 loc=(0, 0, height / 2), mat=mat)


@machine("Extractor", (40, 120, 110))
def extractor(k):
    _slab(k)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(f"post_{sx}_{sy}", (0.3, 0.3, 2.0), loc=(sx * 1.55, sy * 1.55, 1.5), mat="steel")
    k.box("platform", (3.4, 3.4, 0.3), loc=(0, 0, 2.65), mat="shell", bevel=0.03)
    k.cyl("housing", 0.95, 1.3, loc=(0, 0.2, 3.45), mat="shell", verts=20)
    k.cyl("housing_band", 0.99, 0.18, loc=(0, 0.2, 3.9), mat="accent", verts=20)
    # Drill bit hanging under the platform, wide end up.
    k.cone("drill_bit", 0.5, 0.05, 1.6, loc=(0, 0.2, 1.7), rot=(math.pi, 0, 0), mat="steel")
    k.cyl("drill_shaft", 0.12, 2.2, loc=(0, 0.2, 3.6), mat="steel")
    k.cyl("tank", 0.55, 1.5, loc=(-1.15, 1.15, 1.25), mat="accent", verts=18)
    k.cyl("tank_cap", 0.58, 0.12, loc=(-1.15, 1.15, 2.05), mat="steel", verts=18)
    k.cyl("pipe", 0.09, 1.1, loc=(-0.65, 0.75, 2.15), rot=(0, math.pi / 2, 0), mat="steel")
    k.cyl("exhaust_stack", 0.16, 0.8, loc=(0.5, -0.45, 4.5), mat="trim")
    k.box("control_box", (0.7, 0.35, 0.5), loc=(-1.5, -1.4, 0.95), mat="trim")
    k.socket("SOCKET_status", (0, 0.2, 4.25))
    k.socket("SOCKET_out", (0, -1.85, 0.7))


@machine("Conveyor", (55, 58, 64))
def conveyor(k):
    length = 4.0  # tileable: exactly one cell along Y
    for sx in (-1, 1):
        k.box(f"rail_{sx}", (0.16, length, 0.42), loc=(sx * 0.98, 0, 0.55), mat="accent", bevel=0.02)
    k.box("belt", (1.72, length - 0.06, 0.10), loc=(0, 0, 0.63), mat="trim")
    k.box("frame", (1.9, length - 0.3, 0.16), loc=(0, 0, 0.34), mat="shell")
    for sy in (-1.5, 1.5):
        for sx in (-1, 1):
            k.box(f"leg_{sx}_{sy}", (0.12, 0.12, 0.30), loc=(sx * 0.75, sy, 0.15), mat="steel")
    for tag, sy in (("n", -length / 2 + 0.28), ("s", length / 2 - 0.28)):
        k.cyl(f"roller_{tag}", 0.16, 1.8, loc=(0, sy, 0.63), rot=(0, math.pi / 2, 0),
              mat="steel", verts=14)
    k.socket("SOCKET_status", (0.98, 0, 1.05))
    k.socket("SOCKET_out", (0, -2.0, 0.63))


@machine("Processor", (60, 90, 160))
def processor(k):
    _slab(k, size=(3.7, 3.4))
    k.box("body", (3.3, 2.5, 2.1), loc=(0, 0.1, 1.45), mat="shell", bevel=0.06)
    k.box("roof", (3.55, 2.75, 0.22), loc=(0, 0.1, 2.61), mat="accent")
    for sx in (-1, 1):
        k.cyl(f"stack_{sx}", 0.26, 1.3, loc=(sx * 0.95, 0.75, 3.35), mat="trim", verts=14)
        k.cyl(f"stack_cap_{sx}", 0.3, 0.12, loc=(sx * 0.95, 0.75, 4.06), mat="accent", verts=14)
    k.box("console", (1.5, 0.35, 0.95), loc=(0, -1.5, 1.35), mat="trim")
    k.box("screen", (1.2, 0.08, 0.55), loc=(0, -1.7, 1.5), mat="glow")
    for i in range(3):
        for sx in (-1, 1):
            k.box(f"vent_{sx}_{i}", (0.06, 1.6, 0.16), loc=(sx * 1.67, 0.1, 1.0 + i * 0.38),
                  mat="accent")
    # Intake hopper on the back face, wide side up.
    k.cone("hopper", 0.72, 0.3, 0.9, loc=(0, 1.02, 2.75), rot=(math.pi, 0, 0),
           mat="steel", verts=14)
    k.socket("SOCKET_status", (0, 0.1, 4.25))
    k.socket("SOCKET_out", (0, -1.78, 0.7))


@machine("Assembler", (190, 110, 40))
def assembler(k):
    _slab(k)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(f"pillar_{sx}_{sy}", (0.3, 0.3, 2.7), loc=(sx * 1.55, sy * 1.55, 1.75),
                  mat="steel")
    k.box("gantry_beam", (3.6, 0.55, 0.5), loc=(0, 0, 3.35), mat="accent", bevel=0.04)
    k.box("carriage", (0.75, 0.8, 0.55), loc=(0, 0.2, 2.85), mat="trim")
    k.box("arm_upper", (0.4, 0.4, 0.9), loc=(0, -0.15, 2.25), rot=(0, 0.5, 0), mat="steel")
    k.box("arm_fore", (0.32, 0.32, 0.8), loc=(0, -0.55, 1.72), rot=(0, -0.9, 0), mat="steel")
    k.box("wrist", (0.45, 0.45, 0.35), loc=(0, -0.85, 1.32), mat="trim")
    k.box("work_deck", (2.3, 1.6, 0.5), loc=(0, -0.55, 0.65), mat="shell")
    k.box("tool_a", (0.4, 0.4, 0.55), loc=(-0.6, -0.85, 1.15), mat="accent")
    k.box("tool_b", (0.3, 0.3, 0.35), loc=(0.1, -0.5, 1.05), mat="trim")
    k.box("tool_c", (0.5, 0.35, 0.28), loc=(0.7, -0.9, 1.02), mat="steel")
    k.socket("SOCKET_status", (0, 0, 3.78))
    k.socket("SOCKET_out", (0, -1.85, 0.7))


@machine("SmartSplitter", (130, 70, 180))
def smart_splitter(k):
    _slab(k, size=(3.4, 3.4), height=0.35)
    k.box("body", (2.5, 2.3, 1.5), loc=(0, 0.35, 1.2), mat="shell", bevel=0.05)
    # Funnel: wide rim on top narrowing into the body.
    k.cone("funnel", 1.15, 0.45, 0.95, loc=(0, 0.35, 2.42), rot=(math.pi, 0, 0),
           mat="accent", verts=14)
    k.torus("funnel_rim", 1.12, 0.08, loc=(0, 0.35, 2.88), mat="trim")
    for tag, x in (("l", -0.85), ("c", 0.0), ("r", 0.85)):
        k.box(f"chute_{tag}", (0.55, 1.05, 0.3), loc=(x, -1.15, 0.78),
              rot=(math.radians(52), 0, 0), mat="trim")
        k.box(f"chute_glow_{tag}", (0.4, 0.7, 0.08), loc=(x, -1.22, 0.86),
              rot=(math.radians(52), 0, 0), mat="glow")
    k.socket("SOCKET_status", (0, 0.35, 3.08))
    k.socket("SOCKET_out", (0, -1.75, 0.5))


@machine("OverflowValve", (190, 170, 50))
def overflow_valve(k):
    _slab(k, size=(3.2, 3.2), height=0.3)
    k.box("body", (1.5, 1.5, 1.5), loc=(0, 0, 1.35), mat="accent", bevel=0.06)
    k.cyl("main_pipe", 0.42, 3.1, loc=(0, 0, 1.35), rot=(math.pi / 2, 0, 0), mat="steel", verts=14)
    for tag, y in (("n", -1.45), ("s", 1.45)):
        k.cyl(f"flange_{tag}", 0.55, 0.12, loc=(0, y, 1.35), rot=(math.pi / 2, 0, 0),
              mat="steel", verts=14)
    k.cyl("stem", 0.1, 0.7, loc=(0, 0, 2.45), mat="steel")
    k.torus("handwheel", 0.5, 0.08, loc=(0, 0, 2.82), mat="trim")
    for i in range(4):
        ang = math.radians(90 * i + 45)
        k.box(f"spoke_{i}", (0.07, 0.44, 0.06),
              loc=(math.cos(ang) * 0.24, math.sin(ang) * 0.24, 2.82),
              rot=(0, 0, ang), mat="trim")
    # Overflow chute dumping to +X.
    k.box("overflow_chute", (1.1, 0.55, 0.35), loc=(1.18, 0, 1.0), rot=(0, math.radians(-55), 0),
          mat="trim")
    k.socket("SOCKET_status", (0, 0, 3.05))
    k.socket("SOCKET_out", (0, -1.6, 1.35))


@machine("LoadBalancer", (50, 160, 180))
def load_balancer(k):
    _slab(k, size=(3.5, 3.5), height=0.35)
    k.cyl("drum", 0.85, 1.9, loc=(0, 0, 1.2), rot=(math.pi / 2, 0, 0), mat="shell", verts=20)
    for tag, y in (("n", -0.98), ("s", 0.98)):
        k.cyl(f"cap_{tag}", 0.9, 0.16, loc=(0, y, 1.2), rot=(math.pi / 2, 0, 0),
              mat="accent", verts=20)
    k.cyl("column", 0.25, 0.5, loc=(0, 0, 2.15), mat="steel")
    k.cyl("disc", 1.15, 0.22, loc=(0, 0, 2.5), mat="accent", verts=24)
    for i in range(3):
        ang = math.radians(120 * i)
        k.box(f"fin_{i}", (0.18, 1.0, 0.16),
              loc=(math.cos(ang) * 0.55, math.sin(ang) * 0.55, 2.68),
              rot=(0, 0, ang), mat="steel")
    for tag, x in (("l", -0.6), ("r", 0.6)):
        k.box(f"chute_{tag}", (0.5, 0.9, 0.28), loc=(x, -1.25, 0.75),
              rot=(math.radians(58), 0, 0), mat="trim")
    k.socket("SOCKET_status", (0, 0, 2.95))
    k.socket("SOCKET_out", (0, -1.78, 0.6))


@machine("DeliveryTerminal", (60, 170, 80))
def delivery_terminal(k):
    _slab(k, size=(3.7, 3.7), height=0.25)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(f"bump_{sx}_{sy}", (0.45, 0.45, 0.18), loc=(sx * 1.55, sy * 1.55, 0.34),
                  mat="accent")
    k.box("kiosk", (1.7, 0.8, 2.5), loc=(0, -1.2, 1.5), mat="shell", bevel=0.06)
    k.box("screen", (1.3, 0.1, 0.8), loc=(0, -1.62, 1.95), rot=(math.radians(-8), 0, 0),
          mat="glow")
    k.box("ledge", (1.4, 0.45, 0.12), loc=(0, -1.62, 1.2), mat="trim")
    k.cyl("antenna", 0.05, 1.5, loc=(0.6, -0.95, 3.5), mat="steel")
    k.sphere("antenna_tip", 0.13, loc=(0.6, -0.95, 4.28), mat="glow", segs=10, rings=6)
    k.socket("SOCKET_status", (0.6, -0.95, 4.5))
    k.socket("SOCKET_out", (0, -1.9, 0.5))


@machine("HQCore", (212, 175, 55))
def hq_core(k):
    k.cyl("plinth", 1.75, 0.5, loc=(0, 0, 0.25), mat="trim", verts=8)
    k.cyl("step", 1.45, 0.3, loc=(0, 0, 0.65), mat="steel", verts=8)
    k.cyl("tower", 1.2, 3.0, loc=(0, 0, 2.3), mat="shell", verts=8)
    for z in (2.6, 3.4):
        k.cyl(f"window_band_{z}", 1.23, 0.35, loc=(0, 0, z), mat="glow", verts=8)
    k.torus("halo_ring", 1.5, 0.1, loc=(0, 0, 3.95), mat="accent", major_segs=28)
    k.cone("crown", 0.95, 0.15, 1.1, loc=(0, 0, 4.65), mat="accent", verts=8)
    k.cyl("spire", 0.06, 0.7, loc=(0, 0, 5.5), mat="steel")
    k.sphere("beacon", 0.14, loc=(0, 0, 5.9), mat="glow", segs=10, rings=6)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * 1.35, sy * 1.35
            k.cyl(f"pylon_{sx}_{sy}", 0.15, 1.6, loc=(x, y, 1.3), mat="steel", verts=10)
            k.sphere(f"pylon_tip_{sx}_{sy}", 0.12, loc=(x, y, 2.18), mat="glow",
                     segs=10, rings=6)
    k.socket("SOCKET_status", (0, 0, 6.15))
    k.socket("SOCKET_out", (0, -1.85, 0.6))


@machine("GunTurret", (200, 60, 50))
def gun_turret(k):
    k.cyl("base", 1.5, 0.45, loc=(0, 0, 0.225), mat="trim", verts=20)
    for i in range(6):
        ang = math.radians(60 * i)
        k.cyl(f"bolt_{i}", 0.07, 0.12, loc=(math.cos(ang) * 1.2, math.sin(ang) * 1.2, 0.5),
              mat="steel", verts=8)
    k.cyl("turret_ring", 1.05, 0.35, loc=(0, 0, 0.68), mat="accent", verts=20)
    k.box("house", (1.7, 1.7, 0.85), loc=(0, 0.15, 1.35), mat="shell", bevel=0.08)
    k.box("mantlet", (0.9, 0.5, 0.5), loc=(0, -0.85, 1.5), mat="trim")
    elev = math.pi / 2 - 0.08
    for sx in (-1, 1):
        k.cyl(f"barrel_{sx}", 0.1, 1.7, loc=(sx * 0.22, -1.5, 1.55), rot=(elev, 0, 0),
              mat="steel", verts=12)
        k.cyl(f"muzzle_{sx}", 0.13, 0.15, loc=(sx * 0.22, -2.3, 1.63), rot=(elev, 0, 0),
              mat="trim", verts=12)
    k.box("ammo_feed", (0.8, 0.5, 0.6), loc=(0, 0.95, 1.2), mat="accent")
    k.box("feed_hatch", (0.6, 0.1, 0.35), loc=(0, 1.22, 1.25), mat="trim")
    k.socket("SOCKET_status", (0, 0, 2.0))
    k.socket("SOCKET_out", (0, -2.0, 1.6))


@machine("Mortar", (120, 140, 60))
def mortar(k):
    k.cyl("base", 1.35, 0.4, loc=(0, 0, 0.2), mat="trim", verts=18)
    for sx in (-1, 1):
        k.box(f"yoke_{sx}", (0.25, 1.0, 0.9), loc=(sx * 0.55, 0.3, 0.85), mat="steel")
    tilt = math.radians(52)  # muzzle leans toward -Y (forward)
    k.cyl("tube", 0.48, 2.3, loc=(0, 0.35, 1.35), rot=(tilt, 0, 0), mat="accent", verts=18)
    k.sphere("breech", 0.5, loc=(0, 0.95, 0.75), mat="trim", segs=14, rings=8)
    muzzle_dir = (0.0, -math.sin(tilt), math.cos(tilt))
    mx = tuple(0.35 + d * 1.15 for d in (0.0, 0.0, 0.0))  # placeholder replaced below
    mx = (0.0, 0.35 + muzzle_dir[1] * 1.15, 1.35 + muzzle_dir[2] * 1.15)
    k.cyl("muzzle_collar", 0.56, 0.18, loc=mx, rot=(tilt, 0, 0), mat="trim", verts=18)
    k.box("ammo_crate", (0.8, 0.8, 0.6), loc=(-0.95, -1.0, 0.5), mat="trim")
    for i in range(3):
        k.cyl(f"shell_{i}", 0.09, 0.5, loc=(-1.15 + i * 0.2, -1.0, 0.95),
              rot=(math.radians(90), 0, 0), mat="glow", verts=8)
    k.socket("SOCKET_status", (0, 0.95, 1.65))
    k.socket("SOCKET_out", (0, -1.7, 0.9))


@machine("ArcPylon", (170, 120, 255))
def arc_pylon(k):
    k.box("footing", (1.8, 1.8, 0.35), loc=(0, 0, 0.175), mat="shell", bevel=0.04)
    k.cone("shaft", 0.75, 0.32, 3.2, loc=(0, 0, 2.0), mat="trim", verts=12)
    for i in range(3):
        major = 0.95 - 0.12 * i
        k.torus(f"coil_{i}", major, 0.07, loc=(0, 0, 1.2 + i * 1.05), mat="glow",
                major_segs=26)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.cyl(f"insulator_{sx}_{sy}", 0.09, 0.5,
                  loc=(sx * 0.7, sy * 0.7, 0.55), mat="steel", verts=8)
    k.cyl("cap", 0.3, 0.3, loc=(0, 0, 3.75), mat="steel", verts=12)
    k.sphere("orb", 0.32, loc=(0, 0, 4.12), mat="glow", segs=16, rings=10)
    k.socket("SOCKET_status", (0, 0, 4.7))
    k.socket("SOCKET_out", (0, -0.95, 1.2))


@machine("BarrierWall", (150, 150, 148))
def barrier_wall(k):
    k.mats["hazard"] = lib.make_mat("hazard", lib.rgb(230, 160, 40),
                                    metallic=0.2, roughness=0.5)
    length = 4.0  # tileable along Y
    k.box("wall", (0.55, length, 2.5), loc=(0, 0, 1.25), mat="accent", bevel=0.04)
    k.box("cap", (0.75, length, 0.18), loc=(0, 0, 2.59), mat="shell")
    for tag, y in (("n", -1.7), ("s", 1.7)):
        k.box(f"footing_{tag}", (0.9, 0.6, 0.3), loc=(0, y, 0.15), mat="shell")
    k.box("hazard_stripe", (0.57, length, 0.26), loc=(0, 0, 1.9), mat="hazard")
    k.socket("SOCKET_status", (0.29, 0, 2.85))
    k.socket("SOCKET_out", (0, -2.0, 1.0))


@machine("StorageSilo", (110, 160, 170))
def storage_silo(k):
    for i in range(4):
        ang = math.radians(90 * i + 45)
        x, y = math.cos(ang), math.sin(ang)
        k.cyl(f"leg_{i}", 0.12, 0.9, loc=(x, y, 0.45), mat="steel", verts=8)
    k.cyl("skirt", 1.4, 0.5, loc=(0, 0, 1.15), mat="shell", verts=22)
    k.cyl("body", 1.4, 2.4, loc=(0, 0, 2.6), mat="accent", verts=22)
    for z in (1.9, 3.3):
        k.torus(f"band_{z}", 1.42, 0.06, loc=(0, 0, z), mat="steel", major_segs=26)
    k.cone("dome", 1.4, 0.25, 0.8, loc=(0, 0, 4.2), mat="shell", verts=22)
    k.cyl("vent", 0.14, 0.4, loc=(0, 0, 4.8), mat="steel", verts=8)
    for sx in (-1, 1):
        k.box(f"ladder_rail_{sx}", (0.05, 0.05, 2.8), loc=(sx * 0.25, -1.45, 1.9), mat="steel")
    for i in range(6):
        k.box(f"ladder_rung_{i}", (0.55, 0.05, 0.05), loc=(0, -1.45, 0.9 + i * 0.45),
              mat="steel")
    k.socket("SOCKET_status", (0, 0, 5.15))
    k.socket("SOCKET_out", (0, -1.55, 0.6))
