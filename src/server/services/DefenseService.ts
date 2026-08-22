/**
 * DefenseService: scheduled PvE "Regulatory Audit" waves and raid-time
 * combat orchestration (GDD §2.5).
 *
 * A wave = (composition, ingress gates, seed). The sim runs against a
 * snapshot adapter over the defender's LIVE grid — belts keep feeding
 * turrets during combat, exactly like raids. Damaged nodes auto-restore
 * after the wave for a repair fee through the economy ledger.
 *
 * Determinism: wave outcome depends only on (layout state at start, plan,
 * seed). Wall-clock never touches the tick path.
 */

import { UNIT_DEFS, type UnitId } from "shared/combat-defs";
import { PLOT_SIZE } from "shared/plot";
import { NodeKind } from "shared/types";
import { RaidInstance, type CombatBounds } from "../combat/CombatSim";
import { nodeHpFor } from "shared/combat-defs";
import type { FactoryGrid } from "../factory/FactoryGrid";

export interface WavePlan {
	readonly composition: ReadonlyArray<{ unitId: UnitId; count: number }>;
	readonly seed: number;
}

interface DamageRecord {
	x: number;
	z: number;
	kind: NodeKind;
	missingHp: number;
	destroyed: boolean;
}

export class DefenseService {
	/** Waves completed per plot this session (HUD stat). */
	public readonly wavesSurvived = new Map<number, number>();

	public waveCountForValuation(valuation: number): number {
		return math.clamp(2 + math.floor(math.sqrt(math.max(0, valuation)) / 120), 2, 24);
	}

	/**
	 * Build a deterministic audit wave scaled by the defender's valuation.
	 * Composition mixes the triangle as budget grows.
	 */
	public planWave(valuation: number, seed: number): WavePlan {
		const budget = math.floor(150 + valuation * 0.02);
		let remaining = budget;
		const composition: Array<{ unitId: UnitId; count: number }> = [];
		const push = (unitId: UnitId, maxShare: number) => {
			const def = UNIT_DEFS[unitId];
			const allowance = math.floor(remaining * maxShare);
			const count = math.floor(allowance / def.creditCost);
			if (count > 0) {
				composition.push({ unitId, count });
				remaining -= count * def.creditCost;
			}
		};
		push("drone", 0.5);
		push("auditor", 0.35);
		push("mech", 1.0);
		if (composition.size() === 0) composition.push({ unitId: "drone", count: 2 });
		return { composition, seed };
	}

	/**
	 * Run one full audit wave synchronously (headless-testable; live servers
	 * call step-by-step via tickWave for spectator pacing).
	 * Returns damage records for repair billing and whether HQ survived.
	 */
	public runAudit(
		grid: FactoryGrid,
		hqLocal: { x: number; z: number },
		valuation: number,
		tryConsumeAmmo: (x: number, z: number, ticksPerShot: number) => boolean,
	): { hqSurvived: boolean; repairs: Array<DamageRecord>; repairCost: number } {
		const bounds: CombatBounds = { minX: 0, minZ: 0, maxX: PLOT_SIZE - 1, maxZ: PLOT_SIZE - 1 };
		const ingress = [
			{ x: math.floor(PLOT_SIZE / 2), z: 0 },
			{ x: 0, z: math.floor(PLOT_SIZE / 2) },
			{ x: PLOT_SIZE - 1, z: math.floor(PLOT_SIZE / 2) },
		];
		const hp = new Map<string, number>();
		const destroyedSet = new Set<string>();
		const scan = (cx: number, cz: number): { kind: number; hp: number } => {
			const key = `${cx},${cz}`;
			if (destroyedSet.has(key)) return { kind: -1, hp: 0 };
			if (cx === hqLocal.x && cz === hqLocal.z) {
				const current = hp.get(key) ?? nodeHpFor(NodeKind.HQCore);
				return { kind: NodeKind.HQCore as number, hp: current };
			}
			const node = grid.getNodeAt({ x: cx, z: cz });
			if (node === undefined) return { kind: -1, hp: 0 };
			const current = hp.get(key) ?? nodeHpFor(node.kind);
			return { kind: node.kind as number, hp: current };
		};
		const defenseCells: Array<{ x: number; z: number; kind: number }> = [];
		for (const node of grid.getNodes()) {
			if (node.kind === NodeKind.GunTurret || node.kind === NodeKind.Mortar || node.kind === NodeKind.ArcPylon) {
				defenseCells.push({ x: node.cell.x, z: node.cell.z, kind: node.kind as number });
			}
		}

		const raid = new RaidInstance(
			bounds,
			hqLocal,
			ingress,
			{
				scan,
				tryConsumeAmmo,
				onNodeDamaged: (cx, cz, amount) => {
					const info = scan(cx, cz);
					if (info.kind < 0) return;
					const key = `${cx},${cz}`;
					hp.set(key, info.hp - amount);
				},
				onNodeDestroyed: (cx, cz) => {
					const key = `${cx},${cz}`;
					destroyedSet.add(key);
				},
				defenseCells: () => defenseCells,
			},
			this.planWave(valuation, 20260611).seed,
		);

		raid.spawnWave(this.planWave(valuation, 20260611).composition);

		let steps = 0;
		while (!raid.raidOver && steps < 3600) {
			steps++;
			raid.tick(0.1);
			const hqInfo = scan(hqLocal.x, hqLocal.z);
			if (hqInfo.hp <= 0) break;
			if (raid.units.size() === 0 && steps > 10) break;
		}
		raid.raidOver = true;

		const hqInfo = scan(hqLocal.x, hqLocal.z);
		const hqSurvived = hqInfo.hp > 0;

		// Collect damage records for every node that took any damage.
		const repairs = new Array<DamageRecord>();
		for (const node of grid.getNodes()) {
			this.collectDamage(node.cell.x, node.cell.z, node.kind, hp, destroyedSet, repairs);
		}
		this.collectDamage(hqLocal.x, hqLocal.z, NodeKind.HQCore, hp, destroyedSet, repairs);

		let repairCost = 0;
		for (const record of repairs) {
			repairCost += record.missingHp;
		}
		repairCost = math.floor(repairCost * 0.5); // repair fee: half a credit per HP

		return { hqSurvived, repairs, repairCost };
	}

	private collectDamage(
		x: number,
		z: number,
		kind: NodeKind,
		hp: Map<string, number>,
		destroyed: Set<string>,
		out: Array<DamageRecord>,
	): void {
		const key = `${x},${z}`;
		const maxHp = nodeHpFor(kind);
		const recorded = hp.get(key);
		const missing = recorded === undefined ? 0 : math.min(maxHp, maxHp - recorded);
		if (missing <= 0 && !destroyed.has(key)) return;
		out.push({ x, z, kind, missingHp: math.max(0, missing), destroyed: destroyed.has(key) });
	}
}
