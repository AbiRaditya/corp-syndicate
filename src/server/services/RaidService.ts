/**
 * RaidService: async hostile takeovers against defender snapshots (GDD §2.6).
 *
 * Scouts a ±25% matchmaking band (AI-fortress padded), validates and charges
 * raid plans upfront, simulates the attack deterministically in a
 * RaidInstance over the target's SNAPSHOT, then settles loot through the
 * injected economy callbacks. Settlement is idempotent per
 * `raidKey = seed..targetId` (settled keys retained FIFO, cap 200) so a
 * retried settlement can never double-loot.
 *
 * Instance-free: every world touch — time, valuations, vaults, shields,
 * credits, snapshots, names and matchmaking candidates — arrives via deps,
 * keeping the service headless-testable and byte-replayable.
 */

import { nodeCost } from "shared/economy";
import { fnv1a, stateDigest } from "shared/hash";
import {
	AI_FORTRESS_BASE_ID,
	DAILY_RAID_LIMIT,
	RAID_GATES,
	RAID_MAX_STEPS,
	RAID_TICK_DT,
	SCOUT_TARGET_COUNT,
	SHIELD_AFTER_RAID_SECONDS,
	type PlanCompositionEntry,
	aiFortressPreview,
	inValuationBand,
	lootFor,
	raidKeyFor,
	tickDay,
	turretRoundsForVault,
	validatePlan,
} from "shared/raid";
import { PLOT_SIZE } from "shared/plot";
import { NodeKind, type RaidTargetPreview } from "shared/types";
import { RaidInstance, type CombatBounds } from "../combat/CombatSim";

const COMBAT_BOUNDS: CombatBounds = { minX: 0, minZ: 0, maxX: PLOT_SIZE - 1, maxZ: PLOT_SIZE - 1 };

/** FIFO cap on retained settlements (the idempotency window). */
const SETTLED_KEY_CAP = 200;

/** Seeds stay positive 31-bit so they embed cleanly into keys and replays. */
const SEED_MOD = 2147483647;

/** Snapshot adapter over one defender's frozen factory state. */
export interface RaidSnapshotAdapter {
	scan: (cellX: number, cellZ: number) => { kind: number; hp: number };
	defenseCells: () => ReadonlyArray<{ x: number; z: number; kind: number }>;
	hqCell: { x: number; z: number };
}

export interface RaidServiceDeps {
	/** Injected seconds; tests control time (tick-day + shield math use it). */
	now: () => number;
	valuationOf: (userId: number) => number;
	vaultOf: (userId: number) => number;
	snapshotOf: (userId: number) => RaidSnapshotAdapter | undefined;
	charge: (userId: number, amount: number, reason: string) => boolean;
	pullVault: (userId: number, amount: number) => boolean;
	creditBanked: (userId: number, amount: number) => void;
	setShield: (userId: number, untilSec: number) => void;
	shieldOf: (userId: number) => number;
	nameOf: (userId: number) => string;
	/** TARGET PROVIDER: candidate defender ids for matchmaking. */
	candidateUserIds: () => ReadonlyArray<number>;
}

export interface SettlementInput {
	readonly attackerUserId: number;
	readonly targetUserId: number;
	readonly seed: number;
	readonly outcomeHash: string;
	readonly hqDestroyed: boolean;
	readonly composition: ReadonlyArray<PlanCompositionEntry>;
	readonly gates: ReadonlyArray<{ x: number; z: number }>;
}

/** Full settlement record — doubles as replay data for one raid. */
export interface RaidSettlementView {
	readonly ok: true;
	readonly raidKey: string;
	readonly attackerUserId: number;
	readonly targetUserId: number;
	readonly seed: number;
	readonly outcomeHash: string;
	readonly loot: number;
	readonly hqDestroyed: boolean;
	readonly replay: {
		readonly composition: ReadonlyArray<PlanCompositionEntry>;
		readonly gates: ReadonlyArray<{ x: number; z: number }>;
	};
}

export type LaunchResult = RaidSettlementView | { ok: false; reason: string };

export class RaidService {
	private readonly settled = new Map<string, RaidSettlementView>();
	private readonly settledOrder = new Array<string>();
	private readonly dailyLaunches = new Map<string, number>();
	private launchSeq = 0;

	constructor(private readonly deps: RaidServiceDeps) {}

	// ── Scout ──────────────────────────────────────────────────────────────

	/**
	 * Matchmaking board: up to SCOUT_TARGET_COUNT candidates inside the
	 * ±25% valuation band, closest first (id tiebreak), padded with AI
	 * fortress previews at synthetic ids 9001+ when real targets are thin.
	 */
	public scout(attackerUserId: number): ReadonlyArray<RaidTargetPreview> {
		const reference = math.max(1, this.deps.valuationOf(attackerUserId));
		const ranked = this.deps
			.candidateUserIds()
			.filter((id) => id !== attackerUserId)
			.map((id) => ({ id, gap: math.abs(this.deps.valuationOf(id) - reference) }));
		ranked.sort((a, b) => a.gap < b.gap || (a.gap === b.gap && a.id < b.id));

		const picked: Array<RaidTargetPreview> = [];
		for (const entry of ranked) {
			if (picked.size() >= SCOUT_TARGET_COUNT) break;
			if (!inValuationBand(this.deps.valuationOf(entry.id), reference)) continue;
			picked.push(this.previewOf(entry.id));
		}
		let nextId = AI_FORTRESS_BASE_ID;
		while (picked.size() < SCOUT_TARGET_COUNT) {
			while (ranked.some((candidate) => candidate.id === nextId)) nextId++;
			picked.push(aiFortressPreview(nextId, picked.size(), reference));
			nextId++;
		}
		return picked;
	}

	// ── Launch ─────────────────────────────────────────────────────────────

	/**
	 * Validate → shield-check → daily-cap → charge upfront ("raid_cost") →
	 * simulate vs snapshot → settle idempotently. Affordability fails before
	 * any simulation runs; failed launches never consume daily capacity.
	 */
	public launch(
		attackerUserId: number,
		targetUserId: number,
		composition: ReadonlyArray<PlanCompositionEntry>,
		gateIndex: number,
	): LaunchResult {
		const plan = validatePlan(composition, gateIndex);
		if (!plan.ok) return { ok: false, reason: plan.reason };
		if (targetUserId === attackerUserId) return { ok: false, reason: "self_raid" };
		const snapshot = this.deps.snapshotOf(targetUserId);
		if (snapshot === undefined) return { ok: false, reason: "no_target" };
		if (this.deps.shieldOf(targetUserId) > this.deps.now()) return { ok: false, reason: "shielded" };
		if (this.dailyRaidsLeft(attackerUserId) <= 0) return { ok: false, reason: "daily_limit" };
		if (!this.deps.charge(attackerUserId, plan.cost, "raid_cost")) {
			return { ok: false, reason: "insufficient_credits" };
		}

		const seed = this.deriveSeed(attackerUserId, targetUserId);
		const gates: ReadonlyArray<{ x: number; z: number }> = [RAID_GATES[gateIndex]];
		const outcome = this.runSimulation(snapshot, composition, gates, seed, targetUserId);

		this.bumpDaily(attackerUserId);
		return this.settle({
			attackerUserId,
			targetUserId,
			seed,
			outcomeHash: outcome.outcomeHash,
			hqDestroyed: outcome.hqDestroyed,
			composition,
			gates,
		});
	}

	// ── Settle (idempotent) & reads ────────────────────────────────────────

	/**
	 * Settle one raid by `raidKey = seed..targetId`. First call pulls the
	 * loot from the target vault, credits the attacker's banked balance and
	 * grants the 12h post-raid shield; any replay of the same key returns
	 * the stored result without touching the economy again.
	 */
	public settle(input: SettlementInput): RaidSettlementView {
		const key = raidKeyFor(input.seed, input.targetUserId);
		const cached = this.settled.get(key);
		if (cached !== undefined) return cached;

		const rawLoot = lootFor(this.deps.vaultOf(input.targetUserId), input.hqDestroyed);
		const pulled = rawLoot > 0 ? this.deps.pullVault(input.targetUserId, rawLoot) : false;
		const loot = pulled ? rawLoot : 0;
		if (loot > 0) this.deps.creditBanked(input.attackerUserId, loot);
		this.deps.setShield(input.targetUserId, this.deps.now() + SHIELD_AFTER_RAID_SECONDS);

		const view: RaidSettlementView = {
			ok: true,
			raidKey: key,
			attackerUserId: input.attackerUserId,
			targetUserId: input.targetUserId,
			seed: input.seed,
			outcomeHash: input.outcomeHash,
			loot,
			hqDestroyed: input.hqDestroyed,
			replay: { composition: input.composition, gates: input.gates },
		};
		this.settled.set(key, view);
		this.settledOrder.push(key);
		if (this.settledOrder.size() > SETTLED_KEY_CAP) {
			const evicted = this.settledOrder.shift();
			if (evicted !== undefined) this.settled.delete(evicted);
		}
		return view;
	}

	/** Idempotent read of a stored settlement (undefined when evicted/unknown). */
	public resultFor(raidKey: string): RaidSettlementView | undefined {
		return this.settled.get(raidKey);
	}

	/** Remaining outgoing raids for the current tick-day bucket. */
	public dailyRaidsLeft(attackerUserId: number): number {
		const used = this.dailyLaunches.get(`${attackerUserId}:${tickDay(this.deps.now())}`) ?? 0;
		return math.max(0, DAILY_RAID_LIMIT - used);
	}

	// ── Internals ──────────────────────────────────────────────────────────

	private previewOf(userId: number): RaidTargetPreview {
		const snapshot = this.deps.snapshotOf(userId);
		return {
			userId,
			name: this.deps.nameOf(userId),
			valuation: this.deps.valuationOf(userId),
			defenseEstimate: snapshot === undefined ? 0 : this.estimateDefense(snapshot),
			vaultEstimate: this.deps.vaultOf(userId),
			hasIntel: false,
		};
	}

	/** Σ node costs across the snapshot grid (plot-local bounds). */
	private estimateDefense(snapshot: RaidSnapshotAdapter): number {
		let total = 0;
		for (let x = COMBAT_BOUNDS.minX; x <= COMBAT_BOUNDS.maxX; x++) {
			for (let z = COMBAT_BOUNDS.minZ; z <= COMBAT_BOUNDS.maxZ; z++) {
				const info = snapshot.scan(x, z);
				if (info.kind >= 0) total += nodeCost(info.kind as NodeKind);
			}
		}
		return total;
	}

	/** Context-derived positive seed; identical contexts collide deliberately. */
	private deriveSeed(attackerUserId: number, targetUserId: number): number {
		this.launchSeq++;
		return fnv1a(`${attackerUserId}:${targetUserId}:${this.deps.now()}:${this.launchSeq}`) % SEED_MOD;
	}

	/**
	 * Run the raid deterministically against a frozen copy of the target's
	 * snapshot. Turret ammo is a finite pool of floor(vault / 10) rounds —
	 * belts keep feeding live bases mid-raid, but snapshots model it finite.
	 */
	private runSimulation(
		snapshot: RaidSnapshotAdapter,
		composition: ReadonlyArray<PlanCompositionEntry>,
		gates: ReadonlyArray<{ x: number; z: number }>,
		seed: number,
		targetUserId: number,
	): { outcomeHash: string; hqDestroyed: boolean } {
		// Freeze defender state at battle start: raids hit the snapshot,
		// never live edits (GDD §2.6 determinism contract).
		const baseline = new Map<string, { kind: number; hp: number }>();
		for (let x = COMBAT_BOUNDS.minX; x <= COMBAT_BOUNDS.maxX; x++) {
			for (let z = COMBAT_BOUNDS.minZ; z <= COMBAT_BOUNDS.maxZ; z++) {
				const info = snapshot.scan(x, z);
				if (info.kind >= 0) baseline.set(`${x},${z}`, { kind: info.kind, hp: info.hp });
			}
		}
		const damage = new Map<string, number>();
		const destroyed = new Set<string>();
		const scan = (x: number, z: number): { kind: number; hp: number } => {
			const key = `${x},${z}`;
			const cell = baseline.get(key);
			if (cell === undefined || destroyed.has(key)) return { kind: -1, hp: 0 };
			const hurt = damage.get(key);
			return { kind: cell.kind, hp: hurt === undefined ? cell.hp : cell.hp - hurt };
		};
		let rounds = turretRoundsForVault(this.deps.vaultOf(targetUserId));

		const raid = new RaidInstance(
			COMBAT_BOUNDS,
			snapshot.hqCell,
			gates,
			{
				scan,
				tryConsumeAmmo: () => {
					if (rounds <= 0) return false;
					rounds--;
					return true;
				},
				onNodeDamaged: (x, z, amount) => {
					const key = `${x},${z}`;
					damage.set(key, (damage.get(key) ?? 0) + amount);
				},
				onNodeDestroyed: (x, z) => destroyed.add(`${x},${z}`),
				defenseCells: () => snapshot.defenseCells(),
			},
			seed,
		);
		raid.spawnWave(composition);

		let steps = 0;
		while (!raid.raidOver && steps < RAID_MAX_STEPS) {
			steps++;
			raid.tick(RAID_TICK_DT);
			const hqInfo = scan(snapshot.hqCell.x, snapshot.hqCell.z);
			if (hqInfo.kind < 0 || hqInfo.hp <= 0) break;
			if (raid.units.size() === 0 && steps > 1) break;
		}
		raid.raidOver = true;

		const hqInfo = scan(snapshot.hqCell.x, snapshot.hqCell.z);
		const hqDestroyed = hqInfo.kind < 0 || hqInfo.hp <= 0;
		const text = `${raid.outcomeText()}|d${destroyed.size()}|a${rounds}`;
		return { outcomeHash: stateDigest(text), hqDestroyed };
	}

	private bumpDaily(attackerUserId: number): void {
		const key = `${attackerUserId}:${tickDay(this.deps.now())}`;
		this.dailyLaunches.set(key, (this.dailyLaunches.get(key) ?? 0) + 1);
	}
}
