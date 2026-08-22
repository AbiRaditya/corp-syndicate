/**
 * CombatSim / RaidInstance: deterministic tower-defense simulation over a
 * plot grid. Same philosophy as belts — no physics, pure math per tick.
 *
 * A raid is fully described by (grid snapshot, attacker plan, seed); the
 * same triple always yields the same outcome hash. Hosts integrate via
 * callbacks so this module stays Instance-free and headless-testable:
 *   - scan(cell)            → what occupies each cell + current HP
 *   - tryConsumeAmmo(cell)  → defense asks its belt-fed buffer for one shot
 *   - onNodeDamaged/Destroyed → host applies damage/repair bookkeeping
 */

import { DEFENSE_STATS, UNIT_DEFS, damageMultiplier } from "shared/combat-defs";
import type { UnitId } from "shared/combat-defs";
import { Rng } from "shared/rng";
import { FlowField } from "./Pathfinding";

export interface CombatBounds {
	minX: number;
	minZ: number;
	maxX: number;
	maxZ: number;
}

export interface CombatUnit {
	readonly unitId: UnitId;
	hp: number;
	/** Cell currently occupied. */
	cellX: number;
	cellZ: number;
	/** Progress [0..1) toward `movingTo`. */
	progress: number;
	movingToX: number;
	movingToZ: number;
	alive: boolean;
	/** Ticks until this unit may strike again. */
	strikeCooldown: number;
}

export interface SpawnOrder {
	readonly unitId: UnitId;
	readonly count: number;
}

export interface RaidHost {
	/** What occupies each cell right now (kind -1 = empty). */
	scan: (cellX: number, cellZ: number) => { kind: number; hp: number };
	/** Pull one round from the belt-fed buffer; false = hold fire. */
	tryConsumeAmmo: (cellX: number, cellZ: number, ticksPerShot: number) => boolean;
	onNodeDamaged: (cellX: number, cellZ: number, amount: number) => void;
	onNodeDestroyed: (cellX: number, cellZ: number) => void;
	/** Turret cells in stable registration order. */
	defenseCells: () => ReadonlyArray<{ x: number; z: number; kind: number }>;
}

export class RaidInstance {
	public readonly units = new Array<CombatUnit>();
	public tickCount = 0;
	public raidOver = false;

	private readonly rng: Rng;
	private readonly fireCooldowns = new Map<string, number>();
	private readonly field: FlowField;
	private seq = 0;

	constructor(
		private readonly bounds: CombatBounds,
		private readonly hq: { x: number; z: number },
		private readonly ingress: ReadonlyArray<{ x: number; z: number }>,
		private readonly host: RaidHost,
		seed: number,
	) {
		this.rng = new Rng(seed);
		this.field = new FlowField(this.hq, bounds, (c) => host.scan(c.x, c.z));
	}

	/** Spawn a wave split round-robin across gates. Deterministic ordering. */
	public spawnWave(order: ReadonlyArray<SpawnOrder>): void {
		let gateCursor = 0;
		for (const spec of order) {
			const def = UNIT_DEFS[spec.unitId];
			for (let i = 0; i < spec.count; i++) {
				const gate = this.ingress[gateCursor % this.ingress.size()];
				gateCursor++;
				this.units.push({
					unitId: spec.unitId,
					hp: def.maxHp,
					cellX: gate.x,
					cellZ: gate.z,
					progress: 0,
					movingToX: gate.x,
					movingToZ: gate.z,
					alive: true,
					strikeCooldown: 0,
				});
			}
		}
		this.seq += this.units.size();
	}

	/** One fixed-timestep combat tick. Order: defenses fire → units act. */
	public tick(dt: number): void {
		if (this.raidOver) return;
		this.tickCount++;

		// ── Defenses: nearest-to-HQ unit inside range; one ammo per shot. ──
		for (let dIndex = 0; dIndex < this.host.defenseCells().size(); dIndex++) {
			const defense = this.host.defenseCells()[dIndex];
			const stats = DEFENSE_STATS[defense.kind as keyof typeof DEFENSE_STATS];
			if (stats === undefined) continue;
			// Rate limit first, then acquire, then spend ammo — never burn
			// rounds into empty air.
			const cooldownKey = `${defense.x},${defense.z}`;
			const cooling = this.fireCooldowns.get(cooldownKey) ?? 0;
			if (cooling > 0) {
				this.fireCooldowns.set(cooldownKey, cooling - 1);
				continue;
			}
			const target = this.pickTarget(defense.x, defense.z, stats.rangeCells);
			if (target === undefined) continue;
			if (!this.host.tryConsumeAmmo(defense.x, defense.z, stats.ticksPerShot)) continue;
			this.fireCooldowns.set(cooldownKey, stats.ticksPerShot);
			this.applyDamage(target, stats.damagePerShot);
			if (stats.splashRadiusCells !== undefined) {
				const fraction = stats.splashFraction ?? 0.5;
				const dxT = target.cellX - defense.x;
				const dzT = target.cellZ - defense.z;
				for (let i = 0; i < this.units.size(); i++) {
					const other = this.units[i];
					if (!other.alive || other === target) continue;
					const dxO = other.cellX - defense.x;
					const dzO = other.cellZ - defense.z;
					const distSq = (dxO - dxT) * (dxO - dxT) + (dzO - dzT) * (dzO - dzT);
					const radiusSq = stats.splashRadiusCells * stats.splashRadiusCells;
					if (distSq <= radiusSq * (dxT === 0 && dzT === 0 ? 1 : 1)) {
						this.applyDamage(other, stats.damagePerShot * fraction);
					}
				}
			}
		}

		// ── Units: advance or chew. ────────────────────────────────────────
		for (let i = 0; i < this.units.size(); i++) {
			const unit = this.units[i];
			if (!unit.alive) continue;
			const def = UNIT_DEFS[unit.unitId];

			// Standing at HQ: siege it.
			if (unit.cellX === this.hq.x && unit.cellZ === this.hq.z) {
				this.damageNode(this.hq.x, this.hq.z, def.dps * dt * damageMultiplier(unit.unitId, NodeKindOfHQ));
				continue;
			}

			// Choose next step descending the flow field when not moving.
			if (unit.movingToX === unit.cellX && unit.movingToZ === unit.cellZ) {
				const step = this.field.descend({ x: unit.cellX, z: unit.cellZ });
				if (step === undefined) continue; // walled in; waits (deterministic stall)
				unit.movingToX = step.x;
				unit.movingToZ = step.z;
				unit.progress = 0;
			}

			const info = this.host.scan(unit.movingToX, unit.movingToZ);
			if (info.kind >= 0 && info.hp > 0) {
				// Obstacle ahead: attack it instead of walking.
				if (unit.strikeCooldown > 0) {
					unit.strikeCooldown--;
					continue;
				}
				const mult = damageMultiplier(unit.unitId, info.kind);
				this.damageNode(unit.movingToX, unit.movingToZ, def.dps * dt * mult);
				continue;
			}

			// Walk.
			const stepDist = math.max(
				1e-6,
				math.abs(unit.movingToX - unit.cellX) + math.abs(unit.movingToZ - unit.cellZ),
			);
			unit.progress += (def.speedCellsPerSec * dt) / stepDist;
			if (unit.progress >= 1) {
				unit.cellX = unit.movingToX;
				unit.cellZ = unit.movingToZ;
				unit.progress = 0;
				unit.movingToX = unit.cellX;
				unit.movingToZ = unit.cellZ;
				if (unit.cellX === this.hq.x && unit.cellZ === this.hq.z) {
					// Reached HQ; next tick begins the siege.
					continue;
				}
			}
		}

		// Reap dead units after both phases (stable order).
		for (let i = this.units.size() - 1; i >= 0; i--) {
			if (!this.units[i].alive) this.units.remove(i);
		}
	}

	private applyDamage(unit: CombatUnit, amount: number): void {
		unit.hp -= amount;
		if (unit.hp <= 0 && unit.alive) unit.alive = false;
	}

	private damageNode(x: number, z: number, amount: number): void {
		this.host.onNodeDamaged(x, z, amount);
		const info = this.host.scan(x, z);
		if (info.kind >= 0 && info.hp <= 0) {
			this.host.onNodeDestroyed(x, z);
			// Topology change: routes must recompute.
			this.field.rebuild();
		}
	}

	private pickTarget(x: number, z: number, rangeCells: number): CombatUnit | undefined {
		let best: CombatUnit | undefined;
		let bestDist = rangeCells * rangeCells + 1e-6;
		let bestSeq = 1 << 30;
		for (let i = 0; i < this.units.size(); i++) {
			const u = this.units[i];
			if (!u.alive) continue;
			const dx = u.cellX - x;
			const dz = u.cellZ - z;
			const distSq = dx * dx + dz * dz;
			if (distSq <= bestDist || (distSq === bestDist && i < bestSeq)) {
				// Prefer closest; ties break by earliest-spawned index (stable).
				bestDist = distSq;
				bestSeq = i;
				best = u;
			}
		}
		return best;
	}

	// ── Outcome hashing ───────────────────────────────────────────────────

	public outcomeText(): string {
		const parts = new Array<string>();
		parts.push(`t${this.tickCount}`);
		let aliveHp = 0;
		for (const u of this.units) aliveHp += math.floor(math.max(0, u.hp));
		parts.push(`u${this.units.size()}@${aliveHp}`);
		const hqInfo = this.host.scan(this.hq.x, this.hq.z);
		parts.push(`hq${math.max(0, math.floor(hqInfo.hp))}`);
		parts.push(`over${this.raidOver ? 1 : 0}`);
		return parts.join("|");
	}
}

const NodeKindOfHQ = 8; // NodeKind.HQCore — numeric to keep this module import-light

export { NodeKindOfHQ };
