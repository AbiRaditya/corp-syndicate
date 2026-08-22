/**
 * M1 gates: hostile-input gauntlet for the BuildService validation chain.
 *
 * Deterministic by construction: no os.clock/os.time/math.random anywhere —
 * every random-looking sweep is driven by a fixed-seed MINSTD generator, so
 * the same seed always reproduces the same verdicts, counts and hashes.
 *
 * Probes marked `// BUG-FILED:` assert CURRENT behavior that diverges from
 * the intended contract; they exist so the integrator can triage without
 * re-deriving repros.
 */

import { cellKey } from "shared/grid";
import { plotIndexOf, worldToLocal } from "shared/plot";
import { Direction, GridCell, ItemType, NodeKind, PortSide, SplitterRule } from "shared/types";
import { describe, expect, it } from "../framework";
import { hashGrid } from "../helpers/stateHash";
import { FactoryGrid } from "server/factory/FactoryGrid";
import { BuildService } from "server/services/BuildService";
import { RemoteGuard } from "server/services/RemoteGuard";

function harness() {
	const grids = new Map<number, FactoryGrid>();
	for (const i of [0, 1]) grids.set(i, new FactoryGrid());
	const guard = new RemoteGuard();
	return { grids, guard, build: new BuildService({ gridFor: (i) => grids.get(i), guard }) };
}

const CONVEYOR = NodeKind.Conveyor as number;
const SPLITTER = NodeKind.SmartSplitter as number;

interface HostilePayload {
	readonly name: string;
	readonly fire: () => { ok: boolean };
}

interface ShadowEntry {
	readonly cell: GridCell;
	readonly kind: number;
}

/**
 * Park–Miller MINSTD: state² stays below 2^53, so the modular arithmetic is
 * exact in IEEE doubles — identical sequences on every platform, forever.
 */
class Lcg {
	private state: number;

	constructor(seed: number) {
		this.state = seed % 2147483647;
		if (this.state <= 0) this.state += 2147483646;
	}

	public next(): number {
		this.state = (this.state * 48271) % 2147483647;
		return this.state / 2147483647;
	}

	public nextInt(min: number, max: number): number {
		return min + math.floor(this.next() * (max - min + 1));
	}
}

/** Valid individual rules, used to isolate length/defaultSide rejection paths. */
function makeRules(count: number): Array<SplitterRule> {
	const out = new Array<SplitterRule>();
	for (let i = 0; i < count; i++) out.push({ itemType: (i % 8) as ItemType, side: (i % 4) as PortSide });
	return out;
}

/** Canonical layout text of a grid (id-ordered insertion list + id counter). */
function schemaText(grid: FactoryGrid): string {
	const parts = new Array<string>();
	parts.push(`N${grid.getSchemaNextId()}`);
	for (const node of grid.getNodes()) {
		parts.push(`${node.id}:${node.kind}:${node.cell.x},${node.cell.z}:r${node.rotation}`);
	}
	return parts.join("\n");
}

describe("Fuzz: type hostility", () => {
	it("rejects 50+ malformed payloads without ever touching grid state", () => {
		const { build, grids } = harness();
		const totalNodes = (): number => grids.get(0)!.getNodes().size() + grids.get(1)!.getNodes().size();

		const payloads: Array<HostilePayload> = [
			// NaN via 0/0 in every numeric slot.
			{ name: "NaN playerPlot", fire: () => build.place(0 / 0, 5, 5, 0, CONVEYOR) },
			{ name: "NaN cellX", fire: () => build.place(0, 0 / 0, 5, 0, CONVEYOR) },
			{ name: "NaN cellZ", fire: () => build.place(0, 5, 0 / 0, 0, CONVEYOR) },
			{ name: "NaN rotation", fire: () => build.place(0, 5, 5, 0 / 0, CONVEYOR) },
			{ name: "NaN kind", fire: () => build.place(0, 5, 5, 0, 0 / 0) },
			// ±infinity everywhere.
			{ name: "+inf cellX", fire: () => build.place(0, math.huge, 5, 0, CONVEYOR) },
			{ name: "-inf cellZ", fire: () => build.place(0, 5, -math.huge, 0, CONVEYOR) },
			{ name: "+inf rotation", fire: () => build.place(0, 5, 5, math.huge, CONVEYOR) },
			{ name: "-inf kind", fire: () => build.place(0, 5, 5, 0, -math.huge) },
			{ name: "remove +inf cellX", fire: () => build.remove(0, math.huge, 5) },
			{ name: "+inf playerPlot", fire: () => build.place(math.huge, 5, 5, 0, CONVEYOR) },
			// Huge magnitudes around 2^53.
			{ name: "2^53 cellX", fire: () => build.place(0, 2 ** 53, 5, 0, CONVEYOR) },
			{ name: "-(2^53) cellZ", fire: () => build.place(0, 5, -(2 ** 53), 0, CONVEYOR) },
			{ name: "2^60 rotation", fire: () => build.place(0, 5, 5, 2 ** 60, CONVEYOR) },
			{ name: "2^53 playerPlot", fire: () => build.place(2 ** 53, 5, 5, 0, CONVEYOR) },
			// Negatives.
			{ name: "negative cellX", fire: () => build.place(0, -1, 5, 0, CONVEYOR) },
			{ name: "negative cellZ", fire: () => build.place(0, 5, -1, 0, CONVEYOR) },
			{ name: "negative kind", fire: () => build.place(0, 5, 5, 0, -1) },
			{ name: "negative rotation", fire: () => build.place(0, 5, 5, -2, CONVEYOR) },
			{ name: "negative playerPlot", fire: () => build.place(-7, 5, 5, 0, CONVEYOR) },
			{ name: "remove negative playerPlot", fire: () => build.remove(-1, 5, 5) },
			// Fractional cells.
			{ name: "fractional cellX", fire: () => build.place(0, 3.5, 5, 0, CONVEYOR) },
			{ name: "fractional cellZ", fire: () => build.place(0, 5, 0.25, 0, CONVEYOR) },
			{ name: "fractional rotation", fire: () => build.place(0, 5, 5, 1.5, CONVEYOR) },
			{ name: "fractional kind", fire: () => build.place(0, 5, 5, 0, 2.5) },
			{ name: "fractional playerPlot", fire: () => build.place(0.5, 5, 5, 0, CONVEYOR) },
			// String numbers through hostile casts.
			{ name: '"3" cellX', fire: () => build.place(0, "3" as unknown as number, 5, 0, CONVEYOR) },
			{ name: '"0" playerPlot', fire: () => build.place("0" as unknown as number, 5, 5, 0, CONVEYOR) },
			{ name: '"1" rotation', fire: () => build.place(0, 5, 5, "1" as unknown as number, CONVEYOR) },
			{ name: '"4" kind', fire: () => build.place(0, 5, 5, 0, "4" as unknown as number) },
			{ name: 'remove "5" cellZ', fire: () => build.remove(0, 5, "5" as unknown as number) },
			// Booleans as numbers.
			{ name: "true rotation", fire: () => build.place(0, 5, 5, true as unknown as number, CONVEYOR) },
			{ name: "false kind", fire: () => build.place(0, 5, 5, 0, false as unknown as number) },
			{ name: "true cellX", fire: () => build.place(0, true as unknown as number, 5, 0, CONVEYOR) },
			{ name: "false playerPlot", fire: () => build.place(false as unknown as number, 5, 5, 0, CONVEYOR) },
			// Tables where numbers belong.
			{ name: "table cellX", fire: () => build.place(0, {} as unknown as number, 5, 0, CONVEYOR) },
			{ name: "table cellZ", fire: () => build.place(0, 5, {} as unknown as number, 0, CONVEYOR) },
			{ name: "table rotation", fire: () => build.place(0, 5, 5, {} as unknown as number, CONVEYOR) },
			{ name: "array kind", fire: () => build.place(0, 5, 5, 0, [4] as unknown as number) },
			{ name: "remove table cellX", fire: () => build.remove(0, {} as unknown as number, 5) },
			// Missing args.
			{ name: "undefined cellX", fire: () => build.place(0, undefined as unknown as number, 5, 0, CONVEYOR) },
			{ name: "undefined rotation", fire: () => build.place(0, 5, 5, undefined as unknown as number, CONVEYOR) },
			{ name: "undefined kind", fire: () => build.place(0, 5, 5, 0, undefined as unknown as number) },
			{
				name: "undefined playerPlot",
				fire: () => build.place(undefined as unknown as number, 5, 5, 0, CONVEYOR),
			},
			{ name: "undefined rules", fire: () => build.configureSplitter(0, 20, 20, undefined, 0) },
			// Arrays instead of scalars.
			{ name: "array cellX", fire: () => build.place(0, [3] as unknown as number, 5, 0, CONVEYOR) },
			{ name: "array cellZ", fire: () => build.place(0, 5, [6] as unknown as number, 0, CONVEYOR) },
			// Ownership lies.
			{ name: "gap cell x=45", fire: () => build.place(0, 45, 5, 0, CONVEYOR) },
			{ name: "far z=99", fire: () => build.place(0, 5, 99, 0, CONVEYOR) },
			{ name: "claim unprovisioned plot 2", fire: () => build.place(2, 120, 5, 0, CONVEYOR) },
			{ name: "cross-claim plot1 cell", fire: () => build.place(0, 60, 5, 0, CONVEYOR) },
			// Splitter edits against junk rules/sides (empty target cell).
			{ name: 'rules="x"', fire: () => build.configureSplitter(0, 20, 20, "x", 0) },
			{ name: "rules=42", fire: () => build.configureSplitter(0, 20, 20, 42, 0) },
			{ name: "rules=true", fire: () => build.configureSplitter(0, 20, 20, true, 0) },
			{ name: "string rule entries", fire: () => build.configureSplitter(0, 20, 20, ["nope", "junk"], 0) },
			{
				name: "mixed valid+string entry",
				fire: () => build.configureSplitter(0, 20, 20, [{ itemType: 1, side: 0 }, "bad"], 0),
			},
			{ name: "itemType=-1", fire: () => build.configureSplitter(0, 20, 20, [{ itemType: -1, side: 0 }], 0) },
			{ name: "itemType=64", fire: () => build.configureSplitter(0, 20, 20, [{ itemType: 64, side: 0 }], 0) },
			{ name: "rule side=4", fire: () => build.configureSplitter(0, 20, 20, [{ itemType: 1, side: 4 }], 0) },
			{
				name: "rule side=NaN",
				fire: () => build.configureSplitter(0, 20, 20, [{ itemType: 1, side: 0 / 0 }], 0),
			},
			{ name: "100-rule list", fire: () => build.configureSplitter(0, 20, 20, makeRules(100), 0) },
			{ name: "defaultSide=4", fire: () => build.configureSplitter(0, 20, 20, makeRules(1), 4) },
			{ name: "defaultSide=NaN", fire: () => build.configureSplitter(0, 20, 20, makeRules(1), 0 / 0) },
			{ name: "defaultSide fractional", fire: () => build.configureSplitter(0, 20, 20, makeRules(1), 1.5) },
		];

		expect(payloads.size()).toBeGreaterThanOrEqual(40);
		for (const payload of payloads) {
			const before = totalNodes();
			const verdict = payload.fire();
			if (verdict.ok) throw `hostile payload "${payload.name}" was accepted`;
			if (totalNodes() !== before) throw `hostile payload "${payload.name}" mutated node count`;
		}
	});

	it("drops deeply nested junk configs instead of rejecting them (current behavior)", () => {
		const { build, grids } = harness();
		// BUG-FILED: spec expects ok=false for junk configs; RemoteGuard.config
		// returns undefined (whole-config drop) and BuildService places anyway.
		const verdict = build.place(0, 10, 10, 0, CONVEYOR, { speed: { nested: true } });
		expect(verdict.ok).toBe(true);
		expect(grids.get(0)!.getNodeAt({ x: 10, z: 10 })!.schema.config).toBeUndefined();
	});

	it("admits NaN into conveyor speed via config (current behavior)", () => {
		const { build, grids } = harness();
		// BUG-FILED: `v <= 0 || v > 20` are both false for NaN, so
		// RemoteGuard.config stores NaN into schema.config.speed rather than
		// rejecting; the belt then advances items by NaN and jams silently.
		const verdict = build.place(0, 12, 12, 0, CONVEYOR, { speed: 0 / 0 });
		expect(verdict.ok).toBe(true);
		const speed = grids.get(0)!.getNodeAt({ x: 12, z: 12 })!.schema.config?.speed;
		if (speed === undefined) throw "expected NaN speed to persist in schema config";
		if (speed === speed) throw `expected NaN speed, got ${tostring(speed)}`;
	});

	it("lets negative-zero cellZ fork occupancy into a shadow key (current behavior)", () => {
		const { build, grids } = harness();
		// BUG-FILED: RemoteGuard.int admits -0 (it equals its own floor) and
		// cellKey stringifies it as "-0,z", so one logical cell ends up with
		// two nodes and getNodeAt({z:0}) cannot see the ghost copy.
		const first = build.place(0, 14, -0, 0, CONVEYOR);
		const second = build.place(0, 14, 0, 0, CONVEYOR);
		expect(first.ok).toBe(true);
		expect(second.ok).toBe(true);
		const grid = grids.get(0)!;
		expect(grid.getNodes().size()).toBe(2);
		expect(grid.getNodeAt({ x: 14, z: 0 })).toBeDefined();
		expect(grid.getNodeAt({ x: 14, z: -0 })).toBeDefined();
	});
});

describe("Fuzz: boundary sweep", () => {
	it("accepts exactly the in-plot boundary cells and leaves neighbors untouched", () => {
		const { build, grids } = harness();
		const xs = [31, 32, 55, 56, 87, 88];
		const zs = [-1, 0, 31, 32];

		for (const plot of [0, 1]) {
			const neighbor = plot === 0 ? 1 : 0;
			const selfGrid = grids.get(plot)!;
			const neighborGrid = grids.get(neighbor)!;

			let expectedInPlot = 0;
			for (const x of xs) {
				for (const z of zs) {
					if (plotIndexOf({ x, z }) === plot) expectedInPlot++;
				}
			}

			const beforeSelf = schemaText(selfGrid);
			const beforeNeighbor = schemaText(neighborGrid);

			let successes = 0;
			for (const x of xs) {
				for (const z of zs) {
					const shouldPlace = plotIndexOf({ x, z }) === plot;
					const verdict = build.place(plot, x, z, 0, CONVEYOR);
					if (verdict.ok !== shouldPlace) {
						throw `boundary (${x},${z}) claimed for plot ${plot}: ok=${tostring(verdict.ok)}, expected ${tostring(shouldPlace)}`;
					}
					if (verdict.ok) {
						successes++;
						const localCell = worldToLocal(plot, { x, z });
						expect(selfGrid.getNodeAt(localCell)).toBeDefined();
					}
				}
			}

			expect(successes).toBe(expectedInPlot);
			expect(selfGrid.getNodes().size()).toBe(expectedInPlot);
			expect(schemaText(neighborGrid)).toBe(beforeNeighbor);
			expect(schemaText(selfGrid) === beforeSelf).toBeFalsy();
		}
	});
});

describe("Fuzz: seeded random gauntlet", () => {
	/**
	 * One full 2000-placement seeded sweep against a fresh harness. Verifies
	 * zero throws, node-count conservation, and a live/shadow occupancy
	 * bijection per grid; returns a digest for cross-run reproduction.
	 */
	function seededFuzzRound(seed: number): {
		placed: number;
		errors: number;
		firstError: string | undefined;
		digest: string;
	} {
		const { build, grids } = harness();
		const rng = new Lcg(seed);
		const shadows = [new Map<string, ShadowEntry>(), new Map<string, ShadowEntry>()];

		let placed = 0;
		let errors = 0;
		let firstError: string | undefined;

		for (let i = 0; i < 2000; i++) {
			const plot = i % 2;
			const wx = rng.nextInt(-50, 150);
			const wz = rng.nextInt(-20, 60);
			const rot = rng.nextInt(-2, 6);
			const kind = rng.nextInt(-1, 9);

			const roll = rng.next();
			let cfg: object | undefined;
			if (roll < 0.25) {
				cfg = { recipeId: rng.nextInt(0, 255) };
			} else if (roll < 0.5) {
				cfg = { speed: rng.next() * 30 - 5 };
			} else if (roll < 0.75) {
				cfg = { junk: { nested: true, deeper: [1, 2, 3] } };
			}

			const [ok, err] = pcall(() => {
				const verdict = build.place(plot, wx, wz, rot, kind, cfg);
				if (verdict.ok) {
					placed++;
					const localCell = worldToLocal(plot, { x: wx, z: wz });
					shadows[plot].set(cellKey(localCell), { cell: localCell, kind });
				}
			});
			if (!ok) {
				errors++;
				if (firstError === undefined) firstError = tostring(err);
			}
		}

		if (errors !== 0) throw `seeded fuzz threw ${errors} time(s); first: ${firstError}`;

		const liveTotal = grids.get(0)!.getNodes().size() + grids.get(1)!.getNodes().size();
		if (liveTotal !== placed) throw `conservation broke: placed=${placed}, live nodes=${liveTotal}`;

		for (const plot of [0, 1]) {
			const grid = grids.get(plot)!;
			const shadow = shadows[plot];
			if (shadow.size() !== grid.getNodes().size()) {
				throw `plot ${plot}: shadow ${shadow.size()} vs live ${grid.getNodes().size()}`;
			}
			for (const node of grid.getNodes()) {
				if (!shadow.has(cellKey(node.cell)))
					throw `plot ${plot}: unshadowed live node at ${cellKey(node.cell)}`;
			}
			for (const [key, entry] of shadow) {
				const liveNode = grid.getNodeAt(entry.cell);
				if (liveNode === undefined) throw `plot ${plot}: shadow cell ${key} vacant in live grid`;
				if (liveNode.kind !== entry.kind) throw `plot ${plot}: kind drift at ${key}`;
			}
		}

		return { placed, errors, firstError, digest: `${hashGrid(grids.get(0)!)}|${hashGrid(grids.get(1)!)}` };
	}

	it("survives 2000 seeded placements, conserves state, and reproduces bit-for-bit", () => {
		const first = seededFuzzRound(12345);
		const second = seededFuzzRound(12345);
		expect(first.errors).toBe(0);
		expect(first.placed).toBeGreaterThan(0);
		expect(second.errors).toBe(0);
		expect(second.placed).toBe(first.placed);
		expect(second.digest).toBe(first.digest);
	});
});

describe("Fuzz: place→remove round-trip invariant", () => {
	it("tears down 30 seeded placements back to a node-free grid, ids monotonic", () => {
		const { build, grids } = harness();
		const grid0 = grids.get(0)!;

		const rng = new Lcg(777);
		const placedCells = new Array<GridCell>();
		let attempts = 0;
		while (placedCells.size() < 30 && attempts < 600) {
			attempts++;
			const lx = rng.nextInt(0, 31);
			const lz = rng.nextInt(0, 31);
			const rot = rng.nextInt(0, 3);
			const kind = rng.nextInt(0, 7);
			const verdict = build.place(0, lx, lz, rot, kind);
			if (verdict.ok) placedCells.push({ x: lx, z: lz });
		}
		expect(placedCells.size()).toBe(30);

		// hashGrid embeds the monotonic nextNodeId in its header by design, so
		// a virgin empty grid can never hash equal after churn; instead compare
		// against an equally-churned reference whose counter advanced to the
		// same value — any layout/state residue would still shift the digest.
		const reference = new FactoryGrid();
		for (let i = 0; i < 30; i++) {
			const dummy = reference.place((i % 8) as NodeKind, { x: 100 + i, z: 100 }, Direction.North);
			if (dummy !== undefined) reference.remove(dummy.id);
		}

		const populatedDigest = hashGrid(grid0);
		expect(populatedDigest === hashGrid(reference)).toBeFalsy();

		const nextIdBefore = grid0.getSchemaNextId();
		for (let i = placedCells.size() - 1; i >= 0; i--) {
			const cell = placedCells[i];
			const verdict = build.remove(0, cell.x, cell.z);
			if (!verdict.ok) throw `reverse teardown failed at (${cell.x},${cell.z}): ${tostring(verdict.reason)}`;
			if (grid0.getNodeAt(cell) !== undefined) throw `cell (${cell.x},${cell.z}) still occupied after removal`;
		}

		expect(grid0.getNodes().size()).toBe(0);
		expect(hashGrid(grid0)).toBe(hashGrid(reference));
		expect(grid0.getSchemaNextId()).toBeGreaterThanOrEqual(nextIdBefore);
	});
});

describe("Fuzz: splitter edit abuse", () => {
	it("rejects malformed rule edits and preserves the splitter schema untouched", () => {
		const { build, grids } = harness();
		expect(build.place(0, 5, 5, 0, SPLITTER).ok).toBe(true);
		const baseline: Array<SplitterRule> = [
			{ itemType: ItemType.RawSilica, side: PortSide.Right },
			{ itemType: ItemType.Microchip, side: PortSide.Forward },
		];
		expect(build.configureSplitter(0, 5, 5, baseline, PortSide.Left as number).ok).toBe(true);

		const node = grids.get(0)!.getNodeAt({ x: 5, z: 5 })!;
		const preservedRules = node.schema.config?.rules;
		if (preservedRules === undefined) throw "baseline rules vanished after successful edit";

		const abuses: Array<HostilePayload> = [
			{ name: "itemType=-1", fire: () => build.configureSplitter(0, 5, 5, [{ itemType: -1, side: 0 }], 0) },
			{ name: "itemType=64", fire: () => build.configureSplitter(0, 5, 5, [{ itemType: 64, side: 0 }], 0) },
			{ name: "rule side=4", fire: () => build.configureSplitter(0, 5, 5, [{ itemType: 1, side: 4 }], 0) },
			{ name: "rule side=NaN", fire: () => build.configureSplitter(0, 5, 5, [{ itemType: 1, side: 0 / 0 }], 0) },
			{ name: "string entries", fire: () => build.configureSplitter(0, 5, 5, ["nope"], 0) },
			{
				name: "mixed valid+string",
				fire: () => build.configureSplitter(0, 5, 5, [{ itemType: 1, side: 0 }, "bad"], 0),
			},
			{ name: "17-entry list (over limit)", fire: () => build.configureSplitter(0, 5, 5, makeRules(17), 0) },
			{ name: "100-entry list", fire: () => build.configureSplitter(0, 5, 5, makeRules(100), 0) },
			{ name: "rules=42", fire: () => build.configureSplitter(0, 5, 5, 42, 0) },
			{ name: "rules=true", fire: () => build.configureSplitter(0, 5, 5, true, 0) },
			{ name: "rules=undefined", fire: () => build.configureSplitter(0, 5, 5, undefined, 0) },
			{ name: "rules=nested junk map", fire: () => build.configureSplitter(0, 5, 5, { junk: { x: 1 } }, 0) },
			{ name: "defaultSide=4", fire: () => build.configureSplitter(0, 5, 5, makeRules(1), 4) },
			{ name: "defaultSide=-1", fire: () => build.configureSplitter(0, 5, 5, makeRules(1), -1) },
			{ name: "defaultSide=NaN", fire: () => build.configureSplitter(0, 5, 5, makeRules(1), 0 / 0) },
			{ name: "defaultSide fractional", fire: () => build.configureSplitter(0, 5, 5, makeRules(1), 1.5) },
		];

		for (const abuse of abuses) {
			const verdict = abuse.fire();
			if (verdict.ok) throw `splitter abuse "${abuse.name}" was accepted`;
			const after = grids.get(0)!.getNodeAt({ x: 5, z: 5 })!;
			if (after.id !== node.id) throw `abuse "${abuse.name}" changed node identity`;
			if (after.schema.config?.rules !== preservedRules) {
				throw `abuse "${abuse.name}" swapped the config.rules reference`;
			}
			expect(after.schema.config?.rules).toEqual(baseline);
			expect(after.schema.config?.defaultSide).toBe(PortSide.Left as number);
		}
	});

	it("accepts duplicate-itemType rule lists (current behavior)", () => {
		const { build, grids } = harness();
		expect(build.place(0, 7, 7, 0, SPLITTER).ok).toBe(true);
		const dups: Array<SplitterRule> = [
			{ itemType: ItemType.CrudeBiomass, side: PortSide.Right },
			{ itemType: ItemType.CrudeBiomass, side: PortSide.Back },
		];
		// BUG-FILED: spec expects duplicate-itemType lists to be rejected, but
		// RemoteGuard.rules validates entries independently and never dedupes.
		expect(build.configureSplitter(0, 7, 7, dups, PortSide.Forward as number).ok).toBe(true);
		expect(grids.get(0)!.getNodeAt({ x: 7, z: 7 })!.schema.config?.rules).toEqual(dups);
	});

	it("rejects dict-shaped rule lists and preserves the stored rules", () => {
		const { build, grids } = harness();
		expect(build.place(0, 9, 9, 0, SPLITTER).ok).toBe(true);
		expect(build.configureSplitter(0, 9, 9, makeRules(2), PortSide.Back as number).ok).toBe(true);
		const beforeRules = grids.get(0)!.getNodeAt({ x: 9, z: 9 })!.schema.config?.rules;
		if (beforeRules === undefined) throw "stored rules vanished after baseline edit";
		// Luau generalized iteration visits the string keys of a dictionary
		// payload, so each junk entry fails entry validation → whole list nil.
		const verdict = build.configureSplitter(0, 9, 9, { speed: { nested: true } }, 0);
		if (verdict.ok) throw "dict-shaped rules payload was accepted";
		const node = grids.get(0)!.getNodeAt({ x: 9, z: 9 })!;
		expect(node.schema.config?.rules).toBe(beforeRules);
		expect(node.schema.config?.rules).toEqual(makeRules(2));
	});
});
