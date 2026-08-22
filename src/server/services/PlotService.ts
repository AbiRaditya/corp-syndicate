/**
 * PlotService: owns the world's plot regions — one FactoryGrid per plot,
 * server-side floor/border geometry, and plot assignment for players.
 *
 * Grids live in LOCAL plot coordinates; world placement is derived through
 * shared/plot math. Geometry is purely cosmetic (anchored slabs) — the sim
 * never touches Instances.
 */

import { CELL_SIZE } from "shared/constants";
import { localToWorld, PLOT_COUNT, PLOT_GAP, PLOT_SIZE, plotRegion } from "shared/plot";
import { Direction, NodeKind } from "shared/types";
import { FactoryGrid } from "../factory/FactoryGrid";

export class PlotService {
	public readonly grids = new Map<number, FactoryGrid>();
	private readonly owners = new Map<number, number>(); // plotIndex -> UserId
	private readonly playerPlot = new Map<number, number>(); // UserId -> plotIndex
	private geometryBuilt = false;

	/** Ensure every plot has a grid (deterministic order by index). */
	public ensureGrids(): void {
		for (let i = 0; i < PLOT_COUNT; i++) {
			if (!this.grids.has(i)) this.grids.set(i, new FactoryGrid());
		}
	}

	public gridFor(plotIndex: number): FactoryGrid | undefined {
		return this.grids.get(plotIndex);
	}

	/** All grids in stable ascending plot order (for the shared tick). */
	public orderedGrids(): ReadonlyArray<FactoryGrid> {
		const out: Array<FactoryGrid> = [];
		for (let i = 0; i < PLOT_COUNT; i++) {
			const grid = this.grids.get(i);
			if (grid !== undefined) out.push(grid);
		}
		return out;
	}

	/** Assign the lowest free plot to a user. -1 when the server is full. */
	public assign(userId: number): number {
		const existing = this.playerPlot.get(userId);
		if (existing !== undefined) return existing;
		for (let i = 0; i < PLOT_COUNT; i++) {
			if (!this.owners.has(i)) {
				this.owners.set(i, userId);
				this.playerPlot.set(userId, i);
				return i;
			}
		}
		return -1;
	}

	/** Release a user's plot. Returns the freed index or -1. */
	public release(userId: number): number {
		const plotIndex = this.playerPlot.get(userId);
		if (plotIndex === undefined) return -1;
		this.playerPlot.delete(userId);
		this.owners.delete(plotIndex);
		return plotIndex;
	}

	public plotOfPlayer(userId: number): number | undefined {
		return this.playerPlot.get(userId);
	}

	public ownerOfPlot(plotIndex: number): number | undefined {
		return this.owners.get(plotIndex);
	}

	// ── World geometry ────────────────────────────────────────────────────

	/**
	 * Build anchored cosmetic geometry: per-plot floor slabs, low border
	 * walls on three sides (entrance faces the plaza at z max), and name
	 * signs. Deterministic ordering keeps instance names stable.
	 */
	public buildGeometry(parentFolder: Folder): void {
		if (this.geometryBuilt) return;
		this.geometryBuilt = true;
		for (let i = 0; i < PLOT_COUNT; i++) {
			const region = plotRegion(i);
			const originWorld = localToWorld(i, { x: 0, z: 0 });
			const cx = (originWorld.x + PLOT_SIZE / 2) * CELL_SIZE;
			const cz = (region.minZ + PLOT_SIZE / 2) * CELL_SIZE;

			const slab = new Instance("Part");
			slab.Name = `PlotFloor_${i}`;
			slab.Anchored = true;
			slab.Size = new Vector3(PLOT_SIZE * CELL_SIZE, 1, PLOT_SIZE * CELL_SIZE);
			slab.Position = new Vector3(cx, -0.5, cz);
			slab.Color = Color3.fromRGB(38, 42, 50);
			slab.Material = Enum.Material.Concrete;
			slab.Parent = parentFolder;

			// Border walls: north, east, west (south open toward the plaza).
			const half = PLOT_SIZE / 2;
			const wallDefs: Array<{ pos: Vector3; size: Vector3 }> = [
				{ pos: new Vector3(cx, 2, cz - half * CELL_SIZE), size: new Vector3(PLOT_SIZE * CELL_SIZE, 4, 1) },
				{ pos: new Vector3(cx + half * CELL_SIZE, 2, cz), size: new Vector3(1, 4, PLOT_SIZE * CELL_SIZE) },
				{ pos: new Vector3(cx - half * CELL_SIZE, 2, cz), size: new Vector3(1, 4, PLOT_SIZE * CELL_SIZE) },
			];
			for (let index = 0; index < wallDefs.size(); index++) {
				const def = wallDefs[index];
				const wall = new Instance("Part");
				wall.Name = `PlotWall_${i}_${index}`;
				wall.Anchored = true;
				wall.Size = def.size;
				wall.Position = def.pos;
				wall.Color = Color3.fromRGB(55, 60, 70);
				wall.Material = Enum.Material.Metal;
				wall.Parent = parentFolder;
			}

			const sign = new Instance("Part");
			sign.Name = `PlotSign_${i}`;
			sign.Anchored = true;
			sign.CanCollide = false;
			sign.Size = new Vector3(8, 2, 0.4);
			sign.Position = new Vector3(cx, 6, cz + (PLOT_SIZE / 2) * CELL_SIZE - 1);
			sign.Color = Color3.fromRGB(20, 22, 26);
			sign.Parent = parentFolder;

			const gui = new Instance("BillboardGui");
			gui.Name = "SignGui";
			gui.Size = UDim2.fromOffset(160, 32);
			gui.StudsOffset = new Vector3(0, 2, 0);
			gui.AlwaysOnTop = false;
			gui.MaxDistance = 220;
			gui.Parent = sign;
			const label = new Instance("TextLabel");
			label.Size = UDim2.fromScale(1, 1);
			label.BackgroundTransparency = 1;
			label.TextScaled = true;
			label.Font = Enum.Font.Code;
			label.TextColor3 = Color3.fromRGB(200, 210, 225);
			label.Text = `CORP PLOT ${i + 1}`;
			label.Parent = gui;
		}

		// Plaza strip between plots (walkable connector).
		const totalWidth = PLOT_COUNT * (PLOT_SIZE + PLOT_GAP) - PLOT_GAP;
		const plaza = new Instance("Part");
		plaza.Name = "ExchangePlaza";
		plaza.Anchored = true;
		plaza.Size = new Vector3(totalWidth * CELL_SIZE, 1, (PLOT_GAP + PLOT_SIZE) * CELL_SIZE);
		plaza.Position = new Vector3((totalWidth / 2) * CELL_SIZE, -0.6, (PLOT_SIZE + PLOT_GAP / 2) * CELL_SIZE);
		plaza.Color = Color3.fromRGB(30, 33, 40);
		plaza.Material = Enum.Material.Slate;
		plaza.Parent = parentFolder;
	}

	/** World-cell of a plot-local cell (for spawn teleport). */
	public spawnCellFor(plotIndex: number): { position: Vector3 } {
		const world = localToWorld(plotIndex, { x: math.floor(PLOT_SIZE / 2), z: PLOT_SIZE - 4 });
		return { position: new Vector3(world.x * CELL_SIZE, 3, world.z * CELL_SIZE) };
	}

	/** Convenience used by tests and onboarding: place via LOCAL coordinates. */
	public placeLocal(plotIndex: number, kind: NodeKind, x: number, z: number, rotation: Direction): boolean {
		const grid = this.grids.get(plotIndex);
		if (grid === undefined) return false;
		return grid.place(kind, { x, z }, rotation) !== undefined;
	}
}
