/**
 * M1 gates: plot-region math and the BuildService validation chain —
 * the anti-exploit surface every hostile remote must survive.
 */

import { PLOT_COUNT, PLOT_SIZE, localToWorld, plotIndexOf, plotRegion, worldToLocal } from "shared/plot";
import { Direction, NodeKind } from "shared/types";
import { describe, expect, it } from "../framework";
import { FactoryGrid } from "server/factory/FactoryGrid";
import { SmartSplitter } from "server/factory/nodes/SmartSplitter";
import { BuildService } from "server/services/BuildService";
import { RemoteGuard } from "server/services/RemoteGuard";

function harness(): { grids: Map<number, FactoryGrid>; build: BuildService; guard: RemoteGuard } {
	const grids = new Map<number, FactoryGrid>();
	grids.set(0, new FactoryGrid());
	grids.set(1, new FactoryGrid());
	const guard = new RemoteGuard();
	const build = new BuildService({ gridFor: (i) => grids.get(i), guard });
	return { grids, build, guard };
}

describe("Plot regions", () => {
	it("round-trips world↔local coordinates inside a plot", () => {
		for (const index of [0, 3, 7]) {
			const region = plotRegion(index);
			expect(region.index).toBe(index);
			for (const probe of [
				{ x: region.minX, z: 0 },
				{ x: region.maxX, z: PLOT_SIZE - 1 },
				{ x: region.minX + 5, z: 17 },
			]) {
				expect(plotIndexOf(probe)).toBe(index);
				const localCell = worldToLocal(index, probe);
				const back = localToWorld(index, localCell);
				expect(back.x).toBe(probe.x);
				expect(back.z).toBe(probe.z);
			}
		}
	});

	it("rejects cells outside any plot (gaps, wrong z, out of range)", () => {
		const stride = PLOT_SIZE + 24;
		expect(plotIndexOf({ x: PLOT_SIZE, z: 0 })).toBe(-1); // gap after plot 0
		expect(plotIndexOf({ x: stride * PLOT_COUNT, z: 0 })).toBe(-1); // past last plot
		expect(plotIndexOf({ x: 5, z: -1 })).toBe(-1);
		expect(plotIndexOf({ x: 5, z: PLOT_SIZE })).toBe(-1);
	});
});

describe("RemoteGuard", () => {
	it("rate-limits bursts per channel", () => {
		const guard = new RemoteGuard();
		const fakePlayer = { UserId: 42 } as unknown as Player;
		let allowed = 0;
		for (let i = 0; i < 50; i++) {
			if (guard.allow(fakePlayer, "place")) allowed++;
		}
		expect(allowed).toBeLessThanOrEqual(12); // bucket capacity
	});

	it("validates cells strictly", () => {
		const guard = new RemoteGuard();
		expect(guard.cell({ x: 1.5, z: 2 })).toBeUndefined();
		expect(guard.cell("nope")).toBeUndefined();
		expect(guard.cell({ x: 2_000_000, z: 0 })).toBeUndefined();
		const ok = guard.cell({ x: 3, z: 4 })!;
		expect(ok.x).toBe(3);
	});

	it("deep-validates splitter rules and configs", () => {
		const guard = new RemoteGuard();
		expect(guard.rules([{ itemType: 6, side: 0 }])!.size()).toBe(1);
		expect(guard.rules([{ itemType: 999, side: 0 }])).toBeUndefined();
		expect(guard.rules([{ itemType: 6, side: 9 }])).toBeUndefined();
		expect(guard.rules("x")).toBeUndefined();
		expect(guard.config({ recipeId: 1 })!.recipeId).toBe(1);
		expect(guard.config({ evil: true })).toBeDefined(); // whitelisted copy drops extras
		expect(guard.config({ speed: -4 })).toBeUndefined();
	});
});

describe("BuildService validation chain", () => {
	it("places into the owner's grid at resolved LOCAL coordinates", () => {
		const { build, grids } = harness();
		const verdict = build.place(1, PLOT_SIZE + 24 + 5, 7, Direction.East as number, NodeKind.Conveyor as number);
		expect(verdict.ok).toBe(true);
		expect(grids.get(1)!.getNodeAt({ x: 5, z: 7 })).toBeDefined();
		expect(grids.get(0)!.getNodes().size()).toBe(0); // untouched neighbor plot
	});

	it("rejects placements outside your plot", () => {
		const { build, grids } = harness();
		// Cell belongs to plot 0 while claiming plot 1.
		expect(build.place(1, 3, 3, 0, NodeKind.Conveyor as number).ok).toBe(false);
		// Gap cell between plots.
		expect(build.place(0, PLOT_SIZE + 2, 3, 0, NodeKind.Conveyor as number).ok).toBe(false);
		expect(grids.get(0)!.getNodes().size()).toBe(0);
		expect(grids.get(1)!.getNodes().size()).toBe(0);
	});

	it("rejects malformed kinds, rotations and cells without state change", () => {
		const { build, grids } = harness();
		expect(build.place(0, 0, 0, 9, NodeKind.Conveyor as number).ok).toBe(false);
		expect(build.place(0, 0, 0, 0, 99).ok).toBe(false);
		expect(build.place(0, 0.5, 0, 0, NodeKind.Conveyor as number).ok).toBe(false);
		expect(grids.get(0)!.getNodes().size()).toBe(0);
	});

	it("refuses occupied cells", () => {
		const { build } = harness();
		expect(build.place(0, 2, 2, 0, NodeKind.Conveyor as number).ok).toBe(true);
		expect(build.place(0, 2, 2, 1, NodeKind.Extractor as number).reason).toBe("occupied");
	});

	it("removes only what exists in your own plot", () => {
		const { build, grids } = harness();
		build.place(0, 4, 4, 0, NodeKind.Conveyor as number);
		expect(build.remove(0, 4, 4).ok).toBe(true);
		expect(grids.get(0)!.getNodeAt({ x: 4, z: 4 })).toBeUndefined();
		expect(build.remove(0, 4, 4).reason).toBe("empty_cell");
		expect(build.remove(1, 56 + 4, 4).reason).toBe("empty_cell"); // plot 1 world cell, still empty
	});

	it("reconfigures splitters preserving identity; refuses non-splitters", () => {
		const { build, grids } = harness();
		build.place(0, 6, 6, 0, NodeKind.SmartSplitter as number);
		const before = grids.get(0)!.getNodeAt({ x: 6, z: 6 })!;
		const id = before.id;
		const verdict = build.configureSplitter(0, 6, 6, [{ itemType: 6, side: 1 }], 2);
		expect(verdict.ok).toBe(true);
		const after = grids.get(0)!.getNodeAt({ x: 6, z: 6 })! as SmartSplitter;
		expect(after.id).toBe(id);
		expect(after.schema.config?.defaultSide).toBe(2);

		build.place(0, 8, 8, 0, NodeKind.Conveyor as number);
		expect(build.configureSplitter(0, 8, 8, [], 0).reason).toBe("not_a_splitter");
	});

	it("batches drag-paints with per-entry verdicts", () => {
		const { build } = harness();
		const entries = [
			{ cellX: 1, cellZ: 1, rotation: 0, kind: NodeKind.Conveyor as number },
			{ cellX: 2, cellZ: 1, rotation: 0, kind: NodeKind.Conveyor as number },
			{ cellX: 1.5, cellZ: 9, rotation: 0, kind: NodeKind.Conveyor as number }, // hostile
		];
		const result = build.placeBatch(0, entries);
		expect(result.placed).toBe(2);
		expect(result.rejected).toBe(1);
	});
});
