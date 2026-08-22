/**
 * M4 gates: combat determinism and the unit-counter triangle (GDD §2.6,
 * M4 criteria). Runs entirely on the pure combat core with stub hosts.
 *
 * Skirmishes are fought at EQUAL CREDIT COST: the attacker spends 300
 * credits on one unit type; the defender buys a turret plus rounds with the
 * same budget. Surviving attacker HP fraction is the metric — counters must
 * hold it low, prey matchups let it rise.
 */

import { UNIT_DEFS, nodeHpFor } from "shared/combat-defs";
import { nodeCost } from "shared/economy";
import { NodeKind } from "shared/types";
import { describe, expect, it } from "../framework";
import { findPath, FlowField } from "server/combat/Pathfinding";
import { RaidInstance, type CombatBounds } from "server/combat/CombatSim";

const BOUNDS: CombatBounds = { minX: 0, minZ: 0, maxX: 15, maxZ: 15 };

/** Mutable fake world: kind per cell, hp per cell. */
class FakeWorld {
	public readonly cells = new Map<string, { kind: number; hp: number }>();
	public destroyed = new Set<string>();

	public place(x: number, z: number, kind: number): void {
		this.cells.set(`${x},${z}`, { kind, hp: nodeHpFor(kind as NodeKind) });
	}

	public scan = (x: number, z: number): { kind: number; hp: number } => {
		const hit = this.cells.get(`${x},${z}`);
		if (hit === undefined || this.destroyed.has(`${x},${z}`)) return { kind: -1, hp: 0 };
		return { kind: hit.kind, hp: hit.hp };
	};

	public damage = (x: number, z: number, amount: number): void => {
		const key = `${x},${z}`;
		const hit = this.cells.get(key);
		if (hit === undefined) return;
		hit.hp -= amount;
		if (hit.hp <= 0) this.destroyed.add(key);
	};
}

const Number_MAX_SAFE = 1 << 30;

function makeRaid(
	world: FakeWorld,
	hq: { x: number; z: number },
	seed: number,
	ammoBudget: number | undefined,
): RaidInstance {
	const defenseCells: Array<{ x: number; z: number; kind: number }> = [];
	for (const [key, info] of world.cells) {
		if (info.kind === NodeKind.GunTurret || info.kind === NodeKind.Mortar || info.kind === NodeKind.ArcPylon) {
			const [xs, zs] = key.split(",");
			defenseCells.push({ x: tonumber(xs)!, z: tonumber(zs)!, kind: info.kind });
		}
	}
	let shotsLeft = ammoBudget ?? Number_MAX_SAFE;
	return new RaidInstance(
		BOUNDS,
		hq,
		[{ x: 8, z: 15 }],
		{
			scan: world.scan,
			tryConsumeAmmo: () => {
				if (ammoBudget !== undefined && shotsLeft <= 0) return false;
				shotsLeft--;
				return true;
			},
			onNodeDamaged: (x, z, amount) => world.damage(x, z, amount),
			onNodeDestroyed: (x, z) => world.destroyed.add(`${x},${z}`),
			defenseCells: () => defenseCells,
		},
		seed,
	);
}

/** Symmetric skirmish at equal credit cost; returns surviving HP fraction. */
export function skirmish(unitId: "drone" | "mech" | "auditor", defenseKind: NodeKind): number {
	const DEFENDER_BUDGET = 300;
	const world = new FakeWorld();
	world.place(8, 6, defenseKind);
	const turretCost = nodeCost(defenseKind);
	const roundPrice = 10; // credits per round
	const ammoBudget = math.max(4, math.floor((DEFENDER_BUDGET - turretCost) / roundPrice));

	const raid = makeRaid(world, { x: 8, z: 1 }, 4242, ammoBudget);
	const def = UNIT_DEFS[unitId];
	const count = math.max(1, math.floor(DEFENDER_BUDGET / def.creditCost));
	const spawnedTotalHp = count * def.maxHp;
	raid.spawnWave([{ unitId, count }]);
	for (let i = 0; i < 2400 && !raid.raidOver; i++) raid.tick(0.1);

	let survivorsHp = 0;
	for (const u of raid.units) survivorsHp += u.hp;
	return spawnedTotalHp > 0 ? survivorsHp / spawnedTotalHp : 0;
}

describe("Combat pathfinding", () => {
	it("routes around a wall when the detour is cheaper than chewing", () => {
		const world = new FakeWorld();
		for (let x = 4; x <= 12; x++) world.place(x, 8, NodeKind.BarrierWall); // thick wall
		const path = findPath((c) => world.scan(c.x, c.z), BOUNDS, { x: 8, z: 14 }, { x: 8, z: 1 }, 20);
		expect(path).toBeDefined();
		let crossesWallColumn = false;
		for (const step of path!) {
			if (step.z === 8 && step.x >= 4 && step.x <= 12) crossesWallColumn = true;
		}
		expect(crossesWallColumn).toBe(false); // detours instead of chewing 600 HP walls
	});

	it("flows descend toward the goal", () => {
		const world = new FakeWorld();
		const field = new FlowField({ x: 8, z: 1 }, BOUNDS, (c) => world.scan(c.x, c.z));
		const step = field.descend({ x: 8, z: 10 });
		expect(step).toBeDefined();
		if (step !== undefined) expect(step.z).toBeLessThan(10);
	});
});

describe("Combat determinism", () => {
	it("same seed and plan produce byte-identical outcomes across runs", () => {
		const run = (): string => {
			const world = new FakeWorld();
			world.place(7, 5, NodeKind.BarrierWall);
			world.place(8, 5, NodeKind.BarrierWall);
			world.place(9, 5, NodeKind.BarrierWall);
			world.place(11, 4, NodeKind.GunTurret);
			// Endless ammo here: pure determinism probe.
			const raid = makeRaid(world, { x: 8, z: 1 }, 777, undefined);
			raid.spawnWave([
				{ unitId: "drone", count: 6 },
				{ unitId: "mech", count: 1 },
			]);
			for (let i = 0; i < 1200 && !raid.raidOver; i++) raid.tick(0.1);
			return raid.outcomeText() + "|" + world.destroyed.size();
		};
		expect(run()).toBe(run());
	});
});

describe("Unit-counter triangle", () => {
	it("mortars shred drone swarms (counter holds)", () => {
		expect(skirmish("drone", NodeKind.Mortar)).toBeLessThan(0.35);
	});

	it("gun turret DPS grinds tanky mechs down (counter holds)", () => {
		expect(skirmish("mech", NodeKind.GunTurret)).toBeLessThan(0.5);
	});

	it("walls + arc pylons punish auditor rushes (counter holds)", () => {
		const world = new FakeWorld();
		world.place(7, 9, NodeKind.BarrierWall);
		world.place(9, 9, NodeKind.BarrierWall);
		world.place(8, 8, NodeKind.ArcPylon);
		let arcShots = 20; // auditor-budgeted rounds
		const raid = new RaidInstance(
			BOUNDS,
			{ x: 8, z: 1 },
			[{ x: 8, z: 15 }],
			{
				scan: world.scan,
				tryConsumeAmmo: () => {
					if (arcShots <= 0) return false;
					arcShots--;
					return true;
				},
				onNodeDamaged: (x, z, amount) => world.damage(x, z, amount),
				onNodeDestroyed: (x, z) => world.destroyed.add(`${x},${z}`),
				defenseCells: () => [{ x: 8, z: 8, kind: NodeKind.ArcPylon as number }],
			},
			99,
		);
		raid.spawnWave([{ unitId: "auditor", count: 4 }]);
		for (let i = 0; i < 2400 && !raid.raidOver; i++) raid.tick(0.1);
		let survivors = 0;
		for (const u of raid.units) survivors += u.alive ? 1 : 0;
		expect(survivors).toBeLessThanOrEqual(2);
	});

	it("turrets are weaker vs drone swarms than vs their mech prey", () => {
		const dronesVsGun = skirmish("drone", NodeKind.GunTurret);
		const mechsVsGun = skirmish("mech", NodeKind.GunTurret);
		expect(dronesVsGun).toBeGreaterThan(mechsVsGun);
	});
});
