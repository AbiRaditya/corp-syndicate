/**
 * M6 gates: RaidService — async hostile takeovers vs snapshots (GDD §2.6).
 *
 * Covers: matchmaking band filtering + AI padding, preview fields,
 * shield blocks, daily limit + tick-day rollover, affordability rejected
 * BEFORE simulation, deterministic outcome hashes, loot caps (20%/5000)
 * with HQ-fall doubling, idempotent settlement under same-key retry
 * (vault pulled exactly once), FIFO eviction at 200 keys, post-raid
 * shields, and the pure raid helpers.
 */

import { nodeHpFor, type UnitId } from "shared/combat-defs";
import { nodeCost } from "shared/economy";
import {
	AI_FORTRESS_BASE_ID,
	DAILY_RAID_LIMIT,
	LOOT_CAP,
	RAID_GATES,
	SHIELD_AFTER_RAID_SECONDS,
	lootFor,
	raidKeyFor,
	turretRoundsForVault,
} from "shared/raid";
import { NodeKind } from "shared/types";
import type { RaidSnapshotAdapter, RaidSettlementView } from "server/services/RaidService";
import { LaunchResult, RaidService } from "server/services/RaidService";
import { describe, expect, it } from "../framework";

const HQ = { x: 16, z: 8 };
const GATE_0 = RAID_GATES[0];

/** Mutable fake factory floor; adapters hand frozen views to the service. */
class FakeGrid {
	public readonly cells = new Map<string, { kind: number; hp: number }>();
	public scanCalls = 0;

	public place(x: number, z: number, kind: NodeKind): void {
		this.cells.set(`${x},${z}`, { kind: kind as number, hp: nodeHpFor(kind) });
	}

	public adapter(hq: { x: number; z: number } = HQ): RaidSnapshotAdapter {
		const defenseCells: Array<{ x: number; z: number; kind: number }> = [];
		for (const [key, info] of this.cells) {
			const parts = key.split(",");
			if (info.kind === NodeKind.GunTurret || info.kind === NodeKind.Mortar || info.kind === NodeKind.ArcPylon) {
				defenseCells.push({ x: tonumber(parts[0])!, z: tonumber(parts[1])!, kind: info.kind });
			}
		}
		return {
			scan: (x, z) => {
				this.scanCalls++;
				const hit = this.cells.get(`${x},${z}`);
				return hit === undefined ? { kind: -1, hp: 0 } : { kind: hit.kind, hp: hit.hp };
			},
			defenseCells: () => defenseCells,
			hqCell: hq,
		};
	}
}

interface ChargeRecord {
	readonly userId: number;
	readonly amount: number;
	readonly reason: string;
}

/** Fake world backing every injected dep callback. */
class World {
	public now = 5000;
	public readonly banked = new Map<number, number>();
	public readonly vault = new Map<number, number>();
	public readonly shields = new Map<number, number>();
	public readonly valuations = new Map<number, number>();
	public readonly names = new Map<number, string>();
	public readonly snapshots = new Map<number, RaidSnapshotAdapter>();
	public readonly grids = new Map<number, FakeGrid>();
	public readonly candidates = new Array<number>();
	public readonly charges = new Array<ChargeRecord>();
	public pulls = 0;

	public player(id: number, name: string, valuation: number, banked: number, vault: number): void {
		this.names.set(id, name);
		this.valuations.set(id, valuation);
		this.banked.set(id, banked);
		this.vault.set(id, vault);
	}

	public giveSnapshot(id: number, grid: FakeGrid): void {
		this.grids.set(id, grid);
		this.snapshots.set(id, grid.adapter());
	}

	public scanCallsFor(id: number): number {
		return this.grids.get(id)!.scanCalls;
	}

	public service(): RaidService {
		return new RaidService({
			now: () => this.now,
			valuationOf: (id) => this.valuations.get(id) ?? 0,
			vaultOf: (id) => this.vault.get(id) ?? 0,
			snapshotOf: (id) => this.snapshots.get(id),
			charge: (id, amount, reason) => {
				const balance = this.banked.get(id) ?? 0;
				if (amount !== amount || amount <= 0 || amount > balance) return false;
				this.banked.set(id, balance - amount);
				this.charges.push({ userId: id, amount, reason });
				return true;
			},
			pullVault: (id, amount) => {
				this.pulls++;
				const current = this.vault.get(id) ?? 0;
				if (amount > current) return false;
				this.vault.set(id, current - amount);
				return true;
			},
			creditBanked: (id, amount) => this.banked.set(id, (this.banked.get(id) ?? 0) + amount),
			setShield: (id, untilSec) => this.shields.set(id, untilSec),
			shieldOf: (id) => this.shields.get(id) ?? 0,
			nameOf: (id) => this.names.get(id) ?? `user_${id}`,
			candidateUserIds: () => this.candidates,
		});
	}
}

/** Empty defended floor: just the HQ core every corporation owns. */
function bareFloor(): FakeGrid {
	const grid = new FakeGrid();
	grid.place(HQ.x, HQ.z, NodeKind.HQCore);
	return grid;
}

/** Standard fixtures: attacker 1 vs raidable target 2 (turret + big vault). */
function fixture(vault: number): { world: World; svc: RaidService } {
	const world = new World();
	world.player(1, "attacker", 1000, 100000, 0);
	world.player(2, "rival", 1000, 0, vault);
	const grid = new FakeGrid();
	grid.place(16, 6, NodeKind.GunTurret); // shreds lone drones short of the HQ
	grid.place(HQ.x, HQ.z, NodeKind.HQCore);
	world.giveSnapshot(2, grid);
	world.candidates.push(2);
	return { world, svc: world.service() };
}

function expectLaunch(result: LaunchResult): RaidSettlementView {
	expect(result.ok).toBeTruthy();
	return result as RaidSettlementView;
}

describe("Raid scouting", () => {
	it("filters candidates to the ±25% band before AI padding", () => {
		const world = new World();
		world.player(1, "attacker", 1000, 0, 0);
		const roster: Array<[number, number]> = [
			[2, 1000],
			[3, 760], // lower edge (≥ 750)
			[4, 1240], // upper edge (≤ 1250)
			[5, 500], // out
			[6, 2000], // out
			[7, 100], // out
		];
		for (const [id, valuation] of roster) {
			world.player(id, `corp_${id}`, valuation, 0, 0);
			world.candidates.push(id);
		}
		const board = world.service().scout(1);
		expect(board.size()).toBe(3);
		const realIds: Array<number> = [];
		for (const target of board) {
			const inBand = target.valuation >= 750 && target.valuation <= 1250;
			expect(inBand || target.userId >= AI_FORTRESS_BASE_ID).toBeTruthy();
			if (target.userId < AI_FORTRESS_BASE_ID) realIds.push(target.userId);
		}
		// Closest valuation first, id tiebreak: gaps 0, 240, 240.
		expect(realIds).toEqual([2, 3, 4]);
	});

	it("pads thin boards with AI fortresses at ids 9001+", () => {
		const world = new World();
		world.player(1, "attacker", 1000, 0, 0);
		for (const [id, valuation] of [
			[2, 500],
			[3, 2000],
		] as Array<[number, number]>) {
			world.player(id, `corp_${id}`, valuation, 0, 0);
			world.candidates.push(id);
		}
		const board = world.service().scout(1);
		expect(board.size()).toBe(3);
		const ids: Array<number> = [];
		for (const target of board) {
			expect(target.userId >= AI_FORTRESS_BASE_ID).toBeTruthy();
			expect(target.name).toContain("AI Fortress");
			expect(target.hasIntel).toBe(false);
			ids.push(target.userId);
		}
		expect(ids).toEqual([9001, 9002, 9003]);
	});

	it("mixes real and AI targets when only some candidates qualify", () => {
		const world = new World();
		world.player(1, "attacker", 1000, 0, 0);
		for (const [id, valuation] of [
			[2, 1000],
			[3, 9999],
		] as Array<[number, number]>) {
			world.player(id, `corp_${id}`, valuation, 0, 0);
			world.candidates.push(id);
		}
		const board = world.service().scout(1);
		expect(board.size()).toBe(3);
		expect(board[0].userId).toBe(2);
		expect(board[1].userId).toBe(9001);
		expect(board[2].userId).toBe(9002);
	});

	it("previews carry Σ node-cost defense estimates, vault estimate, no intel", () => {
		const world = new World();
		world.player(1, "attacker", 1000, 0, 0);
		world.player(2, "rival", 1000, 0, 4321);
		const grid = new FakeGrid();
		grid.place(16, 6, NodeKind.GunTurret);
		grid.place(15, 9, NodeKind.BarrierWall);
		grid.place(17, 9, NodeKind.BarrierWall);
		grid.place(HQ.x, HQ.z, NodeKind.HQCore);
		world.giveSnapshot(2, grid);
		world.candidates.push(2);
		const board = world.service().scout(1);
		expect(board.size()).toBe(3); // one real candidate, AI-padded to full
		const target = board[0];
		expect(target.userId).toBe(2);
		expect(target.name).toBe("rival");
		expect(target.valuation).toBe(1000);
		expect(target.defenseEstimate).toBe(
			nodeCost(NodeKind.GunTurret) + nodeCost(NodeKind.BarrierWall) * 2 + nodeCost(NodeKind.HQCore),
		);
		expect(target.vaultEstimate).toBe(4321);
		expect(target.hasIntel).toBe(false);
		expect(board[1].userId >= AI_FORTRESS_BASE_ID).toBeTruthy();
		expect(board[2].userId >= AI_FORTRESS_BASE_ID).toBeTruthy();
	});
});

describe("Raid launch validation", () => {
	it("blocks shielded targets before charging or simulating", () => {
		const { world, svc } = fixture(100000);
		world.shields.set(2, world.now + 1000);
		const scans = world.scanCallsFor(2);
		const result = svc.launch(1, 2, [{ unitId: "drone", count: 1 }], 0);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.reason).toBe("shielded");
		expect(world.charges.size()).toBe(0);
		expect(world.scanCallsFor(2)).toBe(scans);
		expect(svc.dailyRaidsLeft(1)).toBe(DAILY_RAID_LIMIT);
	});

	it("enforces 3 outgoing raids per tick day and rolls over next day", () => {
		const world = new World();
		world.player(1, "attacker", 1000, 1000000, 0);
		for (const id of [2, 3, 4, 5]) {
			world.player(id, `corp_${id}`, 1000, 0, 100000);
			world.giveSnapshot(id, bareFloor()); // slow drone sieges never crack the HQ
		}
		const svc = world.service();
		let launched = 0;
		for (const target of [2, 3, 4]) {
			const view = expectLaunch(svc.launch(1, target, [{ unitId: "drone", count: 1 }], 0));
			expect(view.loot).toBe(LOOT_CAP); // 20% of 100k, capped
			expect(view.hqDestroyed).toBe(false);
			launched++;
		}
		expect(launched).toBe(3);
		expect(svc.dailyRaidsLeft(1)).toBe(0);
		const fourth = svc.launch(1, 5, [{ unitId: "drone", count: 1 }], 0);
		expect(fourth.ok).toBe(false);
		if (!fourth.ok) expect(fourth.reason).toBe("daily_limit");
		world.now += 86400; // next tick-day bucket
		expect(svc.dailyRaidsLeft(1)).toBe(DAILY_RAID_LIMIT);
	});

	it("rejects unaffordable plans BEFORE charging or simulating", () => {
		const { world, svc } = fixture(50000);
		world.banked.set(1, 10); // one mech costs 80
		const scansBefore = world.scanCallsFor(2);
		const vaultBefore = world.vault.get(2);
		const result = svc.launch(1, 2, [{ unitId: "mech", count: 1 }], 0);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.reason).toBe("insufficient_credits");
		expect(world.charges.size()).toBe(0);
		expect(world.scanCallsFor(2)).toBe(scansBefore);
		expect(world.vault.get(2)).toBe(vaultBefore);
		expect(world.shields.get(2)).toBeUndefined();
	});

	it("rejects malformed plans, self-raids and unknown targets", () => {
		const { world, svc } = fixture(100000);
		expect(svc.launch(1, 2, [], 0).ok).toBe(false);
		expect(svc.launch(1, 2, [{ unitId: "drone", count: 0 }], 0).ok).toBe(false);
		expect(svc.launch(1, 2, [{ unitId: "drone", count: 1.5 }], 0).ok).toBe(false);
		expect(svc.launch(1, 2, [{ unitId: "dragon" as UnitId, count: 1 }], 0).ok).toBe(false);
		expect(svc.launch(1, 2, [{ unitId: "drone", count: 1 }], RAID_GATES.size()).ok).toBe(false);
		expect(svc.launch(1, 2, [{ unitId: "drone", count: 1 }], -1).ok).toBe(false);
		expect(svc.launch(1, 1, [{ unitId: "drone", count: 1 }], 0).ok).toBe(false); // self
		expect(svc.launch(1, 42, [{ unitId: "drone", count: 1 }], 0).ok).toBe(false); // no snapshot
		expect(world.charges.size()).toBe(0);
	});
});

describe("Raid determinism", () => {
	function scriptedRun(nowSec: number, gateIndex = 0): { seed: number; hash: string; loot: number } {
		const world = new World();
		world.now = nowSec;
		world.player(1, "attacker", 1000, 1000000, 0);
		world.player(2, "rival", 1000, 0, 100000);
		const grid = new FakeGrid();
		grid.place(16, 6, NodeKind.GunTurret);
		grid.place(15, 9, NodeKind.BarrierWall);
		grid.place(17, 9, NodeKind.BarrierWall);
		grid.place(HQ.x, HQ.z, NodeKind.HQCore);
		world.giveSnapshot(2, grid);
		const view = expectLaunch(
			world.service().launch(
				1,
				2,
				[
					{ unitId: "drone", count: 6 },
					{ unitId: "mech", count: 1 },
				],
				gateIndex,
			),
		);
		return { seed: view.seed, hash: view.outcomeHash, loot: view.loot };
	}

	it("same snapshot, plan and seed produce identical outcome hashes", () => {
		const a = scriptedRun(5000);
		const b = scriptedRun(5000);
		expect(a.seed).toBe(b.seed);
		expect(a.hash === b.hash && b.hash.size() > 0).toBeTruthy();
		expect(a.loot).toBe(b.loot);
	});

	it("a different time derives a different seed; a different battle a different hash", () => {
		const a = scriptedRun(5000);
		const b = scriptedRun(9000);
		expect(a.seed === b.seed).toBe(false); // context feeds seed derivation
		// The sim is seed-free once launched (RaidInstance never draws its
		// RNG), so a materially different battle needs a different approach:
		// the west gate forces a longer march than the north gate.
		const c = scriptedRun(5000, 2);
		expect(c.hash === a.hash).toBe(false);
	});
});

describe("Raid settlement", () => {
	it("caps loot at min(20% of vault, 5000) while the HQ stands", () => {
		const { world, svc } = fixture(1000000);
		const bankedBefore = world.banked.get(1)!;
		const view = expectLaunch(svc.launch(1, 2, [{ unitId: "drone", count: 1 }], 0));
		expect(view.hqDestroyed).toBe(false);
		expect(view.loot).toBe(LOOT_CAP);
		expect(world.vault.get(2)).toBe(1000000 - LOOT_CAP);
		expect(world.banked.get(1)).toBe(bankedBefore - 20 + LOOT_CAP); // drone cost then loot
		expect(world.charges.size()).toBe(1);
		expect(world.charges[0].reason).toBe("raid_cost");
		expect(world.pulls).toBe(1);
	});

	it("doubles the capped loot when the HQ falls", () => {
		const world = new World();
		world.player(1, "attacker", 1000, 1000000, 0);
		world.player(2, "rival", 1000, 0, 1000000);
		world.giveSnapshot(2, bareFloor()); // undefended floor
		const view = expectLaunch(world.service().launch(1, 2, [{ unitId: "mech", count: 20 }], 0));
		expect(view.hqDestroyed).toBe(true);
		expect(view.loot).toBe(LOOT_CAP * 2);
		expect(world.vault.get(2)).toBe(1000000 - LOOT_CAP * 2);
	});

	it("pays the uncapped 20% share for small vaults", () => {
		const world = new World();
		world.player(1, "attacker", 1000, 1000000, 0);
		world.player(2, "rival", 1000, 0, 20000); // 20% = 4000 < cap
		world.giveSnapshot(2, bareFloor());
		const view = expectLaunch(world.service().launch(1, 2, [{ unitId: "drone", count: 1 }], 0));
		expect(view.hqDestroyed).toBe(false);
		expect(view.loot).toBe(4000);
		expect(world.vault.get(2)).toBe(16000);
	});

	it("replaying the same raidKey returns the SAME result without re-looting", () => {
		const { world, svc } = fixture(1000000);
		const first = expectLaunch(svc.launch(1, 2, [{ unitId: "drone", count: 1 }], 0));
		const pullsAfterLaunch = world.pulls;
		const vaultAfterLaunch = world.vault.get(2);
		const bankedAfterLaunch = world.banked.get(1);

		const replay = svc.settle({
			attackerUserId: 1,
			targetUserId: 2,
			seed: first.seed,
			outcomeHash: first.outcomeHash,
			hqDestroyed: first.hqDestroyed,
			composition: [{ unitId: "drone", count: 1 }],
			gates: [GATE_0],
		});
		expect(replay.raidKey).toBe(first.raidKey);
		expect(replay.loot).toBe(first.loot);
		expect(replay.outcomeHash).toBe(first.outcomeHash);
		expect(world.pulls).toBe(pullsAfterLaunch); // vault pulled exactly once
		expect(world.vault.get(2)).toBe(vaultAfterLaunch);
		expect(world.banked.get(1)).toBe(bankedAfterLaunch); // credited exactly once

		const read = svc.resultFor(first.raidKey);
		expect(read).toBeDefined();
		expect(read!.loot).toBe(first.loot);
		expect(read!.outcomeHash).toBe(first.outcomeHash);
		expect(read!.replay.composition.size()).toBe(1);
		expect(read!.replay.gates[0].x).toBe(GATE_0.x);
		expect(svc.resultFor("missing")).toBeUndefined();
	});

	it("retains at most 200 settlements FIFO; unique keys still settle once each", () => {
		const world = new World();
		world.player(1, "attacker", 1000, 0, 0);
		world.player(2, "rival", 1000, 0, 1000000000);
		const svc = world.service();
		for (let seed = 1; seed <= 201; seed++) {
			svc.settle({
				attackerUserId: 1,
				targetUserId: 2,
				seed,
				outcomeHash: `h${seed}`,
				hqDestroyed: false,
				composition: [{ unitId: "drone", count: 1 }],
				gates: [GATE_0],
			});
		}
		expect(svc.resultFor(raidKeyFor(1, 2))).toBeUndefined(); // oldest evicted
		expect(svc.resultFor(raidKeyFor(2, 2))).toBeDefined(); // window slides
		expect(svc.resultFor(raidKeyFor(201, 2))).toBeDefined(); // newest kept
		expect(world.pulls).toBe(201); // every unique key looted exactly once
	});

	it("grants raided targets a 12h shield that blocks follow-up raids", () => {
		const { world, svc } = fixture(100000);
		const view = expectLaunch(svc.launch(1, 2, [{ unitId: "drone", count: 1 }], 0));
		expect(view.ok).toBe(true);
		expect(world.shields.get(2)).toBe(world.now + SHIELD_AFTER_RAID_SECONDS);
		const again = svc.launch(1, 2, [{ unitId: "drone", count: 1 }], 0);
		expect(again.ok).toBe(false);
		if (!again.ok) expect(again.reason).toBe("shielded");
	});
});

describe("Raid pure helpers", () => {
	it("lootFor caps at 5000 and doubles after an HQ kill", () => {
		expect(lootFor(1000000, false)).toBe(LOOT_CAP);
		expect(lootFor(1000000, true)).toBe(LOOT_CAP * 2);
		expect(lootFor(1000, false)).toBe(200);
		expect(lootFor(24, true)).toBe(8);
		expect(lootFor(0, false)).toBe(0);
		expect(lootFor(-5, false)).toBe(0);
		expect(lootFor((0 / 0) as number, true)).toBe(0);
	});

	it("turret ammo pools derive floor(vault / 10) rounds from the vault", () => {
		expect(turretRoundsForVault(95)).toBe(9);
		expect(turretRoundsForVault(100)).toBe(10);
		expect(turretRoundsForVault(0)).toBe(0);
		expect(turretRoundsForVault(-50)).toBe(0);
	});
});
