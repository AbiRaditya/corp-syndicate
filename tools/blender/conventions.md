# Asset Conventions — The Corporate Syndicate

Rules every machine model must follow. `tools/blender/build_assets.py` enforces
these automatically (`pnpm assets:validate`); violations fail the build.

## Scale & units

| Rule | Value |
|---|---|
| Unit | **1 Blender unit = 1 Roblox stud** |
| Grid cell | 4 × 4 studs (`CELL_SIZE`, `src/shared/constants.ts`) |
| Footprint | ≤ **3.9 studs** wide/deep (0.1 clearance each side) |
| Tileable pieces (Conveyor, BarrierWall) | exactly **4.0 studs** along their run axis |
| Poly budget | ≤ 400–2,500 tris target, **10,000 hard limit** (Roblox MeshPart cap) |

## Orientation & pivot

- **Origin**: bottom-center of the cell, sitting at Z = 0.
- **Front / output side faces −Y** in Blender. After FBX export this is the
  side that should face Roblox −Z (`LookVector`). Verify once during Phase 0
  with a single imported conveyor against the grid arrow; if it arrives rotated,
  flip `TEMPLATE_YAW_OFFSET` in `FactoryRenderer.ts` instead of re-authoring.
- Up axis +Z throughout.

## Structure

- One `.blend` per machine in `assets/blender/`, built entirely from
  `assets/blender/machines.py` (procedural primitives — no manual sculpting).
- Multiple materials per mesh are fine (Studio's importer splits them into
  separate MeshParts); keep ≤ 4 per machine.
- Bevel modifiers allowed but must be applied before export (the build does this).
- Every mesh gets a Smart-UV unwrap automatically.

## Sockets

Named empties mark runtime attach points; the build reads their positions into
`manifest.json` and generates `src/shared/AssetSockets.ts`:

| Socket | Purpose |
|---|---|
| `SOCKET_status` | Where `FactoryRenderer` places the state light (idle/starved/processing/blocked). |
| `SOCKET_out` | Direction arrow / output-port marker. |

Both are mandatory. Add more `SOCKET_*` empties freely; they flow through the
same pipeline.

## Textures

- One PBR set per machine family under `assets/export/textures/<Name>/`:
  `base_color.png` (sRGB), `normal.png`, `roughness.png`, `metalness.png`
  (Non-Color), generated procedurally at 256 px.
- In Studio: upload each PNG, then add a `SurfaceAppearance` to the imported
  Model's main MeshPart and wire the four maps. Set `AlphaMode = Opaque`.
- Accent colors mirror `NODE_COLORS` in `FactoryRenderer.ts` so meshes, UI, and
  status lights stay coherent.

## Regenerating everything

```bash
pnpm assets:validate   # conventions check only (fast)
pnpm assets:export     # full rebuild: blends + FBX + textures + previews + TS
```

Previews land in `assets/export/previews/` (gitignored).
