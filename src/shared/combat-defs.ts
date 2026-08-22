/**
 * Combat definitions: attacker units, defense stats, wave tuning.
 *
 * Pure data — the combat sim and UI both read from here. The unit triangle
 * (GDD §2.6): Repo Drones (fast swarm) < Mortars; Litigation Mechs (tanky)
 * < sustained Gun Turret DPS; Hostile Auditors (hunt turrets) < walls +
 * Arc Pylons. Balance target at equal credit cost ±15% is verified by
 * batch sims in tests.
 */

import { NodeKind } from "./types";

export type UnitId = "drone" | "mech" | "auditor";

export interface UnitDef {
	readonly id: UnitId;
	readonly name: string;
	readonly maxHp: number;
	readonly speedCellsPerSec: number;
	readonly dps: number;
	/** Attack multiplier against these node kinds (1 = neutral). */
	readonly bonusVs: ReadonlyArray<NodeKind>;
	readonly creditCost: number;
}

export const UNIT_DEFS: Record<UnitId, UnitDef> = {
	drone: {
		id: "drone",
		name: "Repo Drone",
		maxHp: 40,
		speedCellsPerSec: 2,
		dps: 10,
		bonusVs: [],
		creditCost: 20,
	},
	mech: {
		id: "mech",
		name: "Litigation Mech",
		maxHp: 220,
		speedCellsPerSec: 0.8,
		dps: 25,
		bonusVs: [NodeKind.HQCore],
		creditCost: 80,
	},
	auditor: {
		id: "auditor",
		name: "Hostile Auditor",
		maxHp: 90,
		speedCellsPerSec: 1.2,
		dps: 18,
		bonusVs: [NodeKind.GunTurret, NodeKind.Mortar, NodeKind.ArcPylon],
		creditCost: 50,
	},
};

/** Damage multipliers as a lookup: unit vs node kind. */
export function damageMultiplier(unit: UnitId, kind: NodeKind): number {
	const def = UNIT_DEFS[unit];
	for (const k of def.bonusVs) {
		if (k === kind) return 2;
	}
	return 1;
}

export interface DefenseStats {
	readonly ticksPerShot: number;
	readonly damagePerShot: number;
	readonly rangeCells: number;
	/** Splash: also damages units within this many cells of the target. */
	readonly splashRadiusCells?: number;
	/** Fraction of damage applied to splash targets (primary takes full). */
	readonly splashFraction?: number;
}

/** Per-kind combat stats for defense nodes (ammo-fed via belts like machines). */
export const DEFENSE_STATS: Partial<Record<NodeKind, DefenseStats>> = {
	[NodeKind.GunTurret]: { ticksPerShot: 4, damagePerShot: 26, rangeCells: 5 },
	[NodeKind.Mortar]: {
		ticksPerShot: 25,
		damagePerShot: 30,
		rangeCells: 8,
		splashRadiusCells: 1.75,
		splashFraction: 0.7,
	},
	[NodeKind.ArcPylon]: {
		ticksPerShot: 3,
		damagePerShot: 9,
		rangeCells: 3,
		splashRadiusCells: 1.4,
		splashFraction: 0.85,
	},
};

export const WALL_KINDS: ReadonlyArray<NodeKind> = [NodeKind.BarrierWall];

/** HP by node kind — everything on the grid is destructible; walls are cheap+tanky. */
export function nodeHpFor(kind: NodeKind): number {
	if (kind === NodeKind.BarrierWall) return 600;
	if (kind === NodeKind.HQCore) return 4000;
	if (kind === NodeKind.GunTurret || kind === NodeKind.Mortar || kind === NodeKind.ArcPylon) return 700;
	switch (kind) {
		case NodeKind.Extractor:
			return 250;
		case NodeKind.Processor:
			return 300;
		case NodeKind.Assembler:
			return 320;
		default:
			return 120;
	}
}
