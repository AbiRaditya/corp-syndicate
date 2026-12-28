/**
 * Every hit in the game is decided here, from where the server says people
 * are. A client only sends where it was pointing.
 */

import { CarryService } from "server/services/CarryService";
import { Body, FighterService } from "server/services/FighterService";
import { Point } from "shared/carry/carryRules";
import {
	applyDamage,
	AttackVerdict,
	canHurt,
	fallVelocity,
	inMeleeReach,
	isUp,
	stagger,
	tickReload,
	tryAttack,
	tryReload,
	tryShove,
} from "shared/combat/combatRules";
import { GunWeapon, MeleeWeapon, pelletDamageAt, WEAPONS } from "shared/combat/weapons";
import { BOSS_RETURN_SECONDS, SHOVE_REACH, SHOVE_SPEED, STAGGER_SECONDS } from "shared/config/balance";
import { EffectName } from "shared/remotes";
import { Rng } from "shared/rng";
import { ROOF_FOOT } from "shared/defense/layout";
import { LOOKOUT_FOOT } from "shared/world/districtLayout";
import { fightAllowed, isDistrict, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

const Debris = game.GetService("Debris");
const Workspace = game.GetService("Workspace");
const CHEST = new Vector3(0, 1.2, 0);
const FLAT = new Vector3(1, 0, 1);
const ROOF_HEIGHT = 22;

function flat(v: Vector3): Point {
	return { x: v.X, z: v.Z };
}

export class CombatService {
	private readonly rng = new Rng(os.time());
	/** Told whenever someone is hit or shoved, to break off what they were doing. */
	public onInterrupted: (id: string) => void = () => {};
	/** Told when someone who can be carried to safety goes down. */
	public onDown: (body: Body) => void = () => {};

	constructor(
		private readonly fighters: FighterService,
		private readonly carry: CarryService,
		private readonly effects: RemoteEvent,
	) {}

	public attack(id: string, aim?: Vector3): AttackVerdict {
		const body = this.fighters.get(id);
		if (body === undefined) return "down";
		// Nobody can start anything outside a raid.
		if (body.fighter.encounter === 0) return "peace";
		const verdict = tryAttack(body.fighter, os.clock(), this.fighters.isHolding(id));
		if (verdict === "empty") this.reload(id);
		if (verdict !== "ok") return verdict;
		const weapon = WEAPONS[body.fighter.weapon];
		if (weapon.type === "gun") {
			this.fire(body, weapon, aim);
			if (body.fighter.ammo === 0) this.reload(id);
		} else {
			this.swing(body);
			task.delay(weapon.windup, () => this.land(body, weapon));
		}
		this.fighters.refresh(id);
		return verdict;
	}

	public reload(id: string): void {
		const body = this.fighters.get(id);
		if (body === undefined || !tryReload(body.fighter, os.clock(), this.fighters.isHolding(id))) return;
		this.show("reload", body.root.Position);
		this.fighters.refresh(id);
	}

	public shove(id: string): void {
		const body = this.fighters.get(id);
		if (body === undefined || body.fighter.encounter === 0) return;
		if (!tryShove(body.fighter, os.clock(), this.fighters.isHolding(id), body.stats.shoveCooldown)) return;
		this.swing(body);
		const target = this.nearestInFront(body, SHOVE_REACH);
		if (target === undefined) return;
		stagger(target.fighter, os.clock());
		this.carry.forceDrop(target);
		this.onInterrupted(target.setup.id);
		this.fighters.refresh(target.setup.id);
		const away = target.root.Position.sub(body.root.Position).mul(FLAT);
		const direction = away.Magnitude > 0.1 ? away.Unit : body.root.CFrame.LookVector;
		this.push(target.root, direction.mul(SHOVE_SPEED), body.stats.shovePush / SHOVE_SPEED);
		this.show("shove", target.root.Position);
		task.delay(STAGGER_SECONDS + 0.05, () => this.fighters.refresh(target.setup.id));
	}

	/** Reloads that have finished, and Bosses who are due back on their feet. */
	public step(bodies: ReadonlyArray<Body>): void {
		const now = os.clock();
		for (const body of bodies) {
			if (tickReload(body.fighter, now)) this.fighters.refresh(body.setup.id);
			const since = body.fighter.downSince;
			if (body.setup.isPlayer && body.returns && since !== undefined && now - since >= BOSS_RETURN_SECONDS) {
				this.fighters.recover(body.setup.id);
				this.fighters.place(body.setup.id, body.returnTo);
			}
		}
	}

	/** Can these two see each other, ignoring people and loot? */
	public clearLine(from: Vector3, to: Vector3): boolean {
		return Workspace.Raycast(from, to.sub(from), this.sceneryOnly()) === undefined;
	}

	public sceneryOnly(): RaycastParams {
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = [...this.fighters.models(), this.carry.folder];
		return params;
	}

	private fire(body: Body, gun: GunWeapon, aim: Vector3 | undefined): void {
		const chest = body.root.Position.add(CHEST);
		const wanted = aim !== undefined ? aim.sub(chest) : body.root.CFrame.LookVector;
		const direction = wanted.Magnitude > 0.5 ? wanted.Unit : body.root.CFrame.LookVector;
		this.face(body, direction);
		// Starting inside the shooter's own body means a wall can never be behind the muzzle.
		const muzzle = chest.add(direction.mul(0.8));
		const params = this.targetsOf(body);
		const damage = new Map<Body, number>();
		const ends = new Array<Vector3>();
		for (let i = 0; i < gun.pellets; i++) {
			const turn = this.rng.nextNumber() * math.pi * 2;
			const tilt = math.rad(gun.spreadDegrees) * math.sqrt(this.rng.nextNumber());
			const path = CFrame.lookAt(Vector3.zero, direction)
				.mul(CFrame.Angles(0, 0, turn))
				.mul(CFrame.Angles(tilt, 0, 0)).LookVector;
			const hit = Workspace.Raycast(muzzle, path.mul(gun.maxRange), params);
			ends.push(hit?.Position ?? muzzle.add(path.mul(gun.maxRange)));
			if (hit === undefined) continue;
			const target = this.fighters.fromPart(hit.Instance);
			if (target === undefined || !canHurt(body.fighter, target.fighter)) continue;
			if (!fightAllowed(body.site, flat(muzzle), flat(hit.Position))) continue;
			damage.set(target, (damage.get(target) ?? 0) + pelletDamageAt(gun, hit.Distance));
		}
		this.show("shot", muzzle.add(direction.mul(1.6)), ends);
		for (const [target, amount] of damage) this.hurt(target, math.round(amount), body);
	}

	/** The end of a swing: whoever is still in front and in reach gets hit. */
	private land(body: Body, weapon: MeleeWeapon): void {
		if (!isUp(body.fighter) || os.clock() < body.fighter.staggeredUntil) return;
		if (this.fighters.get(body.setup.id) !== body || this.fighters.isHolding(body.setup.id)) return;
		const target = this.nearestInFront(body, weapon.reach);
		if (target !== undefined) this.hurt(target, weapon.damage, body);
	}

	private nearestInFront(body: Body, reach: number): Body | undefined {
		const from = this.fighters.pointOf(body);
		const facing = flat(body.root.CFrame.LookVector);
		let best: Body | undefined;
		let bestGap = math.huge;
		for (const other of this.fighters.inFightWith(body)) {
			if (!canHurt(body.fighter, other.fighter)) continue;
			const to = this.fighters.pointOf(other);
			if (!inMeleeReach(from, facing, to, reach)) continue;
			if (math.abs(other.root.Position.Y - body.root.Position.Y) > 5) continue;
			if (!fightAllowed(body.site, from, to)) continue;
			if (!this.clearLine(body.root.Position, other.root.Position)) continue;
			const gap = other.root.Position.sub(body.root.Position).Magnitude;
			if (gap < bestGap) {
				best = other;
				bestGap = gap;
			}
		}
		return best;
	}

	private hurt(target: Body, amount: number, by?: Body): void {
		const down = applyDamage(target.fighter, amount, os.clock());
		this.show(down ? "down" : "hit", target.root.Position, amount, target.setup.id);
		this.onInterrupted(target.setup.id);
		if (down) {
			this.carry.forceDrop(target);
			if (!target.setup.isPlayer && isDistrict(target.site) && target.root.Position.Y > 10) {
				// Nobody can be carried down from a perch, so they end up on the ground nearby.
				const onRoof = target.root.Position.Y > ROOF_HEIGHT;
				this.fighters.place(target.setup.id, toWorld(SITES[target.site], onRoof ? ROOF_FOOT : LOOKOUT_FOOT));
			}
			if (target.setup.savable === true) {
				this.carry.addPerson(target);
				this.onDown(target);
			}
		}
		this.fighters.refresh(target.setup.id);
		if (down && by !== undefined) {
			const { x, y, z } = fallVelocity(
				by.fighter.weapon,
				this.fighters.pointOf(by),
				this.fighters.pointOf(target),
			);
			this.fighters.knock(target.setup.id, new Vector3(x, y, z));
		}
	}

	/** Everything a bullet can hit: scenery, and rivals who are still up. Bystanders cannot block it. */
	private targetsOf(body: Body): RaycastParams {
		const ignored: Array<Instance> = [this.carry.folder];
		for (const other of this.fighters.all()) {
			if (!canHurt(body.fighter, other.fighter)) ignored.push(other.model);
		}
		const params = new RaycastParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = ignored;
		return params;
	}

	/** Held for a moment, because feet stop a single nudge almost at once. */
	private push(root: BasePart, velocity: Vector3, seconds: number): void {
		const at = new Instance("Attachment");
		const force = new Instance("LinearVelocity");
		force.Attachment0 = at;
		force.RelativeTo = Enum.ActuatorRelativeTo.World;
		force.VectorVelocity = velocity;
		force.ForceLimitMode = Enum.ForceLimitMode.PerAxis;
		force.MaxAxesForce = new Vector3(math.huge, 0, math.huge);
		force.Parent = at;
		at.Parent = root;
		Debris.AddItem(at, seconds);
	}

	private swing(body: Body): void {
		this.show("swing", body.root.Position, undefined, body.setup.id);
	}

	private face(body: Body, direction: Vector3): void {
		const ahead = direction.mul(FLAT);
		if (ahead.Magnitude < 0.1 || ahead.Unit.Dot(body.root.CFrame.LookVector) > 0.94) return;
		body.root.CFrame = CFrame.lookAt(body.root.Position, body.root.Position.add(ahead));
	}

	private show(effect: EffectName, ...details: Array<unknown>): void {
		this.effects.FireAllClients(effect, ...details);
	}
}
