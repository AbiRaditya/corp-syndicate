# 3D Assets — Blender → Roblox Pipeline

Machine meshes are authored procedurally in Blender (headless) and exported as
FBX + PBR textures. **This is direct human-approved work (2026-08-23 session),
not a worker-branch stray** — see `tools/blender/conventions.md` for the rules
the validator enforces.

## Layout

| Path | What |
|---|---|
| `assets/blender/*.py` | Generators: `lib.py` helpers, `machines.py` (all 14 node kinds), `textures.py` (PBR sets) |
| `assets/blender/*.blend` | Saved scenes per machine |
| `assets/export/fbx/*.fbx` | Roblox-ready meshes (1 unit = 1 stud) |
| `assets/export/textures/<Kind>/` | `base_color` / `normal` / `roughness` / `metalness` PNGs |
| `assets/export/manifest.json` | Tri counts, dimensions, socket positions |
| `src/shared/AssetSockets.ts` | Auto-generated socket constants (do not edit) |
| `tools/blender/build_assets.py` | Headless build/validate/export orchestrator |

## Commands

```bash
pnpm assets:validate   # conventions check only (fast)
pnpm assets:export     # full rebuild incl. preview renders (Blender headless)
pnpm assets:fast       # rebuild without previews
```

Requires Blender (found automatically at `/Applications/Blender.app`; override
with `BLENDER_BIN`). Validation fails the build on convention violations:
footprint ≤ 3.9 studs, tileables exactly 4.0, origin at bottom-center, ≤ 10k tris,
mandatory `SOCKET_status` / `SOCKET_out` empties.

## Importing into Roblox Studio (manual, one-time per machine)

1. **Import**: Asset Manager → Bulk Import `assets/export/fbx/<Kind>.fbx`
   (3D Importer defaults). Multi-material meshes arrive as multi-part Models.
2. **Orient & pivot**: front should face −Z (`LookVector`). If it faces +Z,
   flip `TEMPLATE_YAW_OFFSET` to `math.pi` in `FactoryRenderer.ts` — no other
   change needed. Set the model's pivot to the **bottom-center** of its bounds.
3. **Install**: name the Model exactly `<Kind>` (e.g. `GunTurret`, per
   `KIND_NAMES`) and parent it under `ReplicatedStorage/MachineTemplates/`.
   The renderer picks it up automatically and falls back to the procedural
   silhouette when a kind is missing — partial imports are safe.
4. **Textures** (optional but recommended): upload the four PNGs, add a
   `SurfaceAppearance` to the main MeshPart, wire BaseColor/Normal/Roughness/
   Metalness maps, set `AlphaMode = Opaque`.
5. **Collision**: leave `CollisionFidelity = Default`; machines are cosmetic
   anchors — gameplay uses grid logic, not physics.

Status lights snap to each mesh's authored `SOCKET_status` position via
`AssetSockets.ts`, so state colors (idle/starved/processing/blocked) land on
the modeled beacon mount without manual placement.

## Current inventory (validated 2026-08-23)

All 14 kinds export clean; largest is HQCore at 1,432 tris (6.0 studs tall),
smallest BarrierWall at 156 tris. GunTurret/Mortar carry an intentional
off-center lean into their firing arcs (validator warnings, not errors).
