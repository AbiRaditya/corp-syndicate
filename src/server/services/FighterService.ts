/** Everyone who can fight: their body in the world and the record clients read. */

import { Falldown } from "server/ragdoll/Falldown";
import { NativeBody } from "server/ragdoll/NativeBody";
import { BOSS_GROUP, CARRIED_GROUP, CREW_GROUP, FALLEN_GROUP, putInGroup, showWeapon } from "server/world/CrewModels";
import { Point } from "shared/carry/carryRules";
import { HabitId } from "shared/crew/tasks";
import { Doing } from "shared/family/people/history";
import { fallReach, Hit, reactionTo } from "shared/combat/bodyRules";
import { createFighter, equip, Fighter, issue, isUp, postureOf, recover } from "shared/combat/combatRules";
import { seenPhase } from "shared/combat/events";
import { blocksLeft, isExposed, maySidestep } from "shared/combat/melee";
import { BROKEN, FightPose, GUARDS, PISTOL_LOW, SHOTGUN_LOW, STANCES } from "shared/combat/poses";
import { GunId, isGun, isShotgun, MeleeId, paceWith, WeaponId } from "shared/combat/weapons";
import { EXPOSED_SPEED, GUARD_SPEED, HELPED_HEALTH, NATIVE_FALLS, WALK_SPEED } from "shared/config/balance";
import { Skill } from "shared/family/people/practice";
import { bossStats, CrewStats, NORMAL_STATS } from "shared/family/crewTraits";
import { FirePolicy } from "shared/family/gear";
import { Fired } from "shared/family/operations";
import { Condition } from "shared/night/night";
import { HOME, HOME_RESCUE } from "shared/world/districtLayout";
import { showArmor } from "shared/family/wardrobe/dress";
import { CAN_STEP, STEP_REACH } from "shared/sim/sidestep";
import { SWING_WAY } from "shared/sim/swing";
import { homeSite, SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";
import { FIGHTER_BODY, FighterAttribute, FIGHTERS_FOLDER } from "shared/tags";

/** From the middle of a body down to the floor, and how high that has to be to count as another floor. */
const FEET = 3.2;
const UPSTAIRS = 4;
const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const Workspace = game.GetService("Workspace");
const JUMP_HEIGHT = 7.2;
/** About how long somebody who is thrown keeps going, and how high they go when a low wall should stop them. */
const THROWN_SECONDS = 0.7;
const LOW_LIFT = 10;
/** From being hit to lying still, for a short throw. */
const FLIGHT_SECONDS = 0.55;
const ELBOW_ROOM = 2.2;
/** With a low wall nearer than this there is no room to fly. */
const WALL_CLOSE = 9;
const SWEPT = 7;
const SWEPT_LIFT = 4;
/** A drop deeper than this below the hips is an edge. */
const DEEP = 9;
/** How far they may roll after landing, and how fast they fall inwards when there is no room for that. */
const ROLLS = 6;
const INWARD = 7;
/** A Boss wears work gloves like everyone else. */

export interface FighterSetup {
	readonly id: string;
	readonly name: string;
	readonly team: string;
	/** Their own family's place on this server. */
	readonly home: number;
	readonly weapon: WeaponId;
	/** UserId of the Boss they work for, or 0 for a rival. */
	readonly owner: number;
	readonly slot: number;
	readonly isPlayer: boolean;
	/** Can be carried to safety when knocked down. */
	/** A gun that was decided on before they had a body, as for a guard. */
	readonly arms?: Loadout;
	readonly savable?: boolean;
}

/** What someone takes into a fight besides their fists. */
export interface Loadout {
	readonly gun?: GunId;
	readonly rounds: number;
	readonly policy: FirePolicy;
	/** The Boss's protection. Everyone else brings their own. */
	readonly stats?: CrewStats;
}

/** How somebody is in the middle of a night, when nothing begins afresh. */
export interface Shape extends Condition {
	/** Rounds they have fired already, where they are now. */
	readonly fired?: number;
}

export interface Body {
	readonly setup: FighterSetup;
	readonly fighter: Fighter;
	readonly record: Configuration;
	model: Model;
	root: BasePart;
	humanoid: Humanoid;
	/** Crew only: the speed their current errand needs. */
	/** What a leader adds on the way to someone who is down. */
	boost: number;
	pace: number;
	/** The numbered place they are in. */
	site: number;
	/** Where a knocked-out Boss gets up. */
	returnTo: Point;
	/** Where this side carries its wounded. */
	rescueAt: Point;
	stats: CrewStats;
	/** When they may use their gun. A Boss decides for themselves. */
	policy: FirePolicy;
	/** Rounds they have fired in this operation. */
	fired: number;
	/** Where they sit, or will sit once they have landed, while they are down. */
	rest: Point | undefined;
	/** When they were last hit. */
	struckAt: number;
	/** When a strike of theirs last reached somebody, guarded or not. */
	metAt: number;
	/** Skills they have really used since this operation began. */
	readonly practiced: Set<Skill>;
	/** What they did that may become a habit, and for whom. */
	readonly proofs: Map<HabitId, string>;
	/** Going somewhere as fast as they can. Kept up to date for recruits only. */
	hurrying: boolean;
	/** Who they last struck or shot, and when. */
	opponent: { readonly id: string; readonly at: number } | undefined;
	/** The sides they have hit in this fight, and the ones they have knocked somebody down of. */
	readonly struck: Set<string>;
	readonly felled: Set<string>;
	/** What they were in the middle of when they last went down. */
	doing: Doing;
	/** A Boss who gets up alone after a while, as in a raid. On a job somebody has to help. */
	returns: boolean;
}

/** How wide the bar over a head is, in pixels. */
const PLATE_WIDE = 76;
const PLATE = {
	ivory: Color3.fromRGB(255, 241, 201),
	night: Color3.fromRGB(2, 20, 25),
	mint: Color3.fromRGB(164, 242, 196),
	brass: Color3.fromRGB(246, 191, 85),
};

/** Name and health over someone's head. Each player's screen turns their rivals' red. */
function buildPlate(name: string, head: Instance, hideFrom: Player | undefined): void {
	const gui = new Instance("BillboardGui");
	gui.Name = "Plate";
	gui.PlayerToHideFrom = hideFrom;
	gui.Size = UDim2.fromOffset(104, 32);
	gui.StudsOffset = new Vector3(0, 1.9, 0);
	gui.LightInfluence = 0;
	gui.MaxDistance = 120;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(1, 0.6);
	label.BackgroundTransparency = 1;
	// The same letters, rims and mint as on the instruments of every screen.
	label.FontFace = new Font("rbxasset://fonts/families/TitilliumWeb.json", Enum.FontWeight.Bold);
	label.TextSize = 17;
	label.TextColor3 = PLATE.ivory;
	label.Text = name;
	const edge = new Instance("UIStroke");
	edge.Color = PLATE.night;
	edge.Thickness = 1.8;
	edge.Transparency = 0.1;
	edge.Parent = label;
	label.Parent = gui;
	const capsule = (frame: Frame, y: number, wide: number, tall: number) => {
		frame.AnchorPoint = new Vector2(0.5, 0);
		frame.Position = new UDim2(0.5, 0, 0, y);
		frame.Size = UDim2.fromOffset(wide, tall);
		frame.BorderSizePixel = 0;
		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(0.5, 0);
		corner.Parent = frame;
	};
	// Only there once it says something: whoever is unhurt needs no bar.
	const back = new Instance("Frame");
	capsule(back, 22, PLATE_WIDE, 7);
	back.BackgroundColor3 = PLATE.night;
	back.Visible = false;
	const line = new Instance("UIStroke");
	line.Color = PLATE.ivory;
	line.Thickness = 1.5;
	line.Parent = back;
	back.Parent = gui;
	const bar = new Instance("Frame");
	bar.Name = "Bar";
	bar.Size = UDim2.fromScale(1, 1);
	bar.BorderSizePixel = 0;
	bar.BackgroundColor3 = PLATE.mint;
	const tip = new Instance("UICorner");
	tip.CornerRadius = new UDim(0.5, 0);
	tip.Parent = bar;
	bar.Parent = back;
	// What the vest still takes. Without one there is nothing to see.
	const vest = new Instance("Frame");
	vest.Name = "Vest";
	capsule(vest, 17, PLATE_WIDE, 3);
	vest.BackgroundColor3 = PLATE.brass;
	vest.Visible = false;
	vest.Parent = gui;
	gui.Parent = head;
}

export class FighterService {
	private readonly bodies = new Map<string, Body>();
	private readonly folder: Folder;
	private readonly wantsSprint = new Set<string>();
	/** Held in place while both sides prepare. */
	private readonly rooted = new Set<string>();
	/** Weapons are only out during a raid, not on the Strip or at home. */
	private readonly drawn = new Set<string>();
	private lastEncounter = 0;
	/** Set by CarryService, which knows whose hands are full. */
	public isHolding: (id: string) => boolean = () => false;
	/** Set by FamilyService, which knows who was issued what. */
	public loadoutOf: (body: Body) => Loadout | undefined = () => undefined;

	/** Goes up whenever somebody comes or goes, for whoever keeps a list of them. */
	public changes = 0;
	/** What somebody who is thrown can land on or bump into. */
	private readonly ground = new RaycastParams();
	private groundAt = -1;

	constructor() {
		this.ground.FilterType = Enum.RaycastFilterType.Exclude;
		this.ground.CollisionGroup = FALLEN_GROUP;
		this.ground.RespectCanCollide = true;
		this.folder = new Instance("Folder");
		this.folder.Name = FIGHTERS_FOLDER;
		this.folder.Parent = ReplicatedStorage;
	}

	public add(setup: FighterSetup, model: Model): Body | undefined {
		const root = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const humanoid = model.FindFirstChildOfClass("Humanoid");
		if (root === undefined || humanoid === undefined) return undefined;
		const existing = this.bodies.get(setup.id);
		if (existing !== undefined) {
			this.changes += 1;
			existing.model = model;
			existing.root = root;
			existing.humanoid = humanoid;
			(existing.record.FindFirstChild(FIGHTER_BODY) as ObjectValue).Value = model;
			this.dress(existing);
			return existing;
		}
		const record = new Instance("Configuration");
		record.Name = setup.id;
		record.SetAttribute(FighterAttribute.Owner, setup.owner);
		record.SetAttribute(FighterAttribute.Slot, setup.slot);
		record.SetAttribute(FighterAttribute.Name, setup.name);
		record.SetAttribute(FighterAttribute.Team, setup.team);
		record.SetAttribute(FighterAttribute.Holding, "");
		record.SetAttribute(FighterAttribute.Status, "");
		record.SetAttribute(FighterAttribute.Problem, "");
		const pointer = new Instance("ObjectValue");
		pointer.Name = FIGHTER_BODY;
		pointer.Value = model;
		pointer.Parent = record;
		const fighter = createFighter(setup.id, setup.name, setup.team, 0, setup.weapon);
		const site = homeSite(setup.home);
		const body: Body = {
			setup,
			fighter,
			record,
			model,
			root,
			humanoid,
			boost: 0,
			pace: WALK_SPEED,
			site,
			returnTo: toWorld(SITES[site], HOME),
			rescueAt: toWorld(SITES[site], HOME_RESCUE),
			stats: setup.isPlayer ? bossStats({ owned: [] }) : NORMAL_STATS,
			policy: "melee",
			fired: 0,
			rest: undefined,
			struckAt: 0,
			metAt: 0,
			proofs: new Map<HabitId, string>(),
			hurrying: false,
			opponent: undefined,
			struck: new Set<string>(),
			felled: new Set<string>(),
			doing: "other",
			practiced: new Set<Skill>(),
			returns: true,
		};
		this.bodies.set(setup.id, body);
		this.changes += 1;
		this.dress(body);
		record.Parent = this.folder;
		return body;
	}

	public remove(id: string): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		this.bodies.delete(id);
		this.changes += 1;
		this.wantsSprint.delete(id);
		this.rooted.delete(id);
		this.drawn.delete(id);
		body.record.Destroy();
		if (!body.setup.isPlayer) body.model.Destroy();
	}

	public get(id: string): Body | undefined {
		return this.bodies.get(id);
	}

	public all(): Array<Body> {
		const out = new Array<Body>();
		for (const [, body] of this.bodies) out.push(body);
		return out;
	}

	/** Everyone in the same fight, both sides. */
	public inFightWith(body: Body): Array<Body> {
		if (body.fighter.encounter === 0) return [];
		const { encounter } = body.fighter;
		const out = new Array<Body>();
		// Asked many times a step, so nothing is copied first.
		for (const [, other] of this.bodies) if (other.fighter.encounter === encounter) out.push(other);
		return out;
	}

	/** Teammates in the same place and the same situation. */
	public alongside(body: Body): Array<Body> {
		const { fighter, setup, site } = body;
		const out = new Array<Body>();
		for (const [, other] of this.bodies) {
			if (other.setup.team !== setup.team || other.site !== site) continue;
			if (other.fighter.encounter === fighter.encounter) out.push(other);
		}
		return out;
	}

	public newEncounter(): number {
		this.lastEncounter += 1;
		return this.lastEncounter;
	}

	public setEncounter(id: string, encounter: number): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		body.fighter.encounter = encounter;
		this.refresh(id);
	}

	public root(id: string, held: boolean): void {
		if (held) this.rooted.add(id);
		else this.rooted.delete(id);
		this.refresh(id);
	}

	public draw(id: string, out: boolean): void {
		if (out) this.drawn.add(id);
		else this.drawn.delete(id);
		this.refresh(id);
	}

	/** Move someone to a spot, facing a direction if given. */
	public place(id: string, at: Point, floor = 0, facing?: Vector3): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		const position = new Vector3(at.x, floor + 3.2, at.z);
		if (NativeBody.isDown(body.model)) {
			// Anyone who is down stays down, only somewhere else.
			NativeBody.release(body.model);
			body.rest = at;
			body.model.PivotTo(new CFrame(position));
			this.hold(body);
			return;
		}
		body.model.PivotTo(facing !== undefined ? CFrame.lookAt(position, position.add(facing)) : new CFrame(position));
	}

	public models(): Array<Instance> {
		const out = new Array<Instance>();
		for (const [, body] of this.bodies) out.push(body.model);
		return out;
	}

	/** Which fighter a part belongs to, looking through hats and hair. */
	public fromPart(part: Instance): Body | undefined {
		for (const [, body] of this.bodies) if (part.IsDescendantOf(body.model)) return body;
		return undefined;
	}

	public pointOf(body: Body): Point {
		return { x: body.root.Position.X, z: body.root.Position.Z };
	}

	/** The same, with the floor under them when that is not the ground. */
	public standingAt(body: Body): Point {
		const floor = body.root.Position.Y - FEET;
		return floor > UPSTAIRS ? { ...this.pointOf(body), y: floor } : this.pointOf(body);
	}

	public setSprint(id: string, wants: boolean): void {
		if (wants) this.wantsSprint.add(id);
		else this.wantsSprint.delete(id);
		this.refresh(id);
	}

	public setWeapon(id: string, weapon: MeleeId): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		equip(body.fighter, weapon);
		this.refresh(id);
	}

	/** The one gun among these people that went off, and how often. */
	public firedBy(ids: ReadonlyArray<string>): Fired | undefined {
		for (const id of ids) {
			const body = this.bodies.get(id);
			if (body?.fighter.gun !== undefined && body.fired > 0) return { gun: body.fighter.gun, rounds: body.fired };
		}
		return undefined;
	}

	public practiceOf(id: string): Array<Skill> {
		const practiced = this.bodies.get(id)?.practiced;
		return practiced !== undefined ? [...practiced] : [];
	}

	/**
	 * At the start of an operation, and at no other time: whole armor and the rounds they were given. In the middle of a
	 * night they come as they are instead.
	 */
	public arm(id: string, as?: Shape): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		const { fighter } = body;
		const loadout = body.setup.arms ?? this.loadoutOf(body);
		if (loadout?.stats !== undefined) body.stats = loadout.stats;
		const { stats } = body;
		body.policy = loadout?.policy ?? "melee";
		const fired = as?.fired ?? 0;
		body.fired = fired;
		fighter.maxHealth = stats.health;
		fighter.maxArmor = stats.armor;
		fighter.armor = math.min(stats.armor, as?.armor ?? stats.armor);
		body.practiced.clear();
		body.proofs.clear();
		body.opponent = undefined;
		body.struck.clear();
		body.felled.clear();
		showArmor(body.model, stats.wears);
		issue(fighter, loadout?.gun, math.max(0, (loadout?.rounds ?? 0) - fired));
		this.recover(id, as?.health);
	}

	/** How they are, to go on with later. Whoever is down by then is helped up. */
	public shapeOf(id: string): Shape | undefined {
		const body = this.bodies.get(id);
		if (body === undefined) return undefined;
		const { fighter, fired } = body;
		return { health: isUp(fighter) ? fighter.health : HELPED_HEALTH, armor: fighter.armor, fired };
	}

	/** Copy the rules' state onto the body and the record. */
	public refresh(id: string): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		const { fighter, humanoid, record, stats } = body;
		const { stance } = fighter;
		const up = isUp(fighter);
		const holding = this.isHolding(id);
		record.SetAttribute(FighterAttribute.Health, fighter.health);
		record.SetAttribute(FighterAttribute.Weapon, fighter.weapon);
		record.SetAttribute(FighterAttribute.MaxHealth, fighter.maxHealth);
		record.SetAttribute(FighterAttribute.Armor, fighter.armor);
		record.SetAttribute(FighterAttribute.MaxArmor, fighter.maxArmor);
		record.SetAttribute(FighterAttribute.Phase, up ? seenPhase(stance.phase) : "");
		record.SetAttribute(FighterAttribute.Blocks, blocksLeft(stance, os.clock(), stats));
		record.SetAttribute(FighterAttribute.MaxBlocks, stats.blocks);
		record.SetAttribute(FighterAttribute.Pickup, stats.pickupSeconds);
		record.SetAttribute(FighterAttribute.Gun, fighter.gun ?? "");
		record.SetAttribute(FighterAttribute.Ammo, fighter.ammo);
		record.SetAttribute(FighterAttribute.Reserve, fighter.reserve);
		record.SetAttribute(FighterAttribute.Reloading, fighter.reloadEndsAt !== undefined);
		record.SetAttribute(FighterAttribute.Down, fighter.downSince !== undefined);
		record.SetAttribute(FighterAttribute.SittingOut, fighter.sittingOut);
		record.SetAttribute(FighterAttribute.Encounter, fighter.encounter);
		const bar = body.model.FindFirstChild("Bar", true) as Frame | undefined;
		if (bar !== undefined) {
			bar.Size = UDim2.fromScale(fighter.health / fighter.maxHealth, 1);
			(bar.Parent as Frame).Visible = fighter.health < fighter.maxHealth && !fighter.sittingOut;
		}
		const vest = bar?.Parent?.Parent?.FindFirstChild("Vest") as Frame | undefined;
		if (vest !== undefined) {
			vest.Visible = fighter.armor > 0;
			vest.Size = UDim2.fromOffset(
				(PLATE_WIDE * fighter.armor) / math.max(1, fighter.maxArmor),
				vest.Size.Y.Offset,
			);
		}

		if (!up || this.rooted.has(id)) humanoid.WalkSpeed = 0;
		else if (isExposed(stance)) humanoid.WalkSpeed = EXPOSED_SPEED;
		else if (stance.phase === "guard") humanoid.WalkSpeed = GUARD_SPEED;
		else if (holding) humanoid.WalkSpeed = this.isSaving(body) ? stats.allySpeed : stats.carrySpeed;
		// Nobody sprints and swings at the same time.
		else if (stance.phase !== "ready") humanoid.WalkSpeed = WALK_SPEED;
		else if (!body.setup.isPlayer) humanoid.WalkSpeed = math.min(body.pace, stats.sprint) + body.boost;
		else humanoid.WalkSpeed = this.wantsSprint.has(id) ? stats.sprint : WALK_SPEED;
		// A crate in both arms is a crate in both arms.
		if (!holding) humanoid.WalkSpeed *= paceWith(fighter.weapon);
		// What the player's own screen may start without asking first.
		if (body.setup.isPlayer) {
			const free = up && !holding && !this.rooted.has(id) && fighter.encounter !== 0;
			body.root.SetAttribute(CAN_STEP, free && maySidestep(stance, os.clock()));
			body.root.SetAttribute(STEP_REACH, stats.stepStuds);
			// Over, or cut short: they turn as they walk again.
			if (!up || (stance.phase !== "light" && stance.phase !== "heavy"))
				body.root.SetAttribute(SWING_WAY, undefined);
		}
		humanoid.JumpHeight = up && !this.rooted.has(id) ? JUMP_HEIGHT : 0;
		this.hold(body);

		// What they picked up shows, also where nobody has a weapon out.
		const armed = up && !holding && (this.drawn.has(id) || fighter.spare !== undefined);
		if (record.GetAttribute("Armed") !== `${armed}${fighter.weapon}`) {
			record.SetAttribute("Armed", `${armed}${fighter.weapon}`);
			record.SetAttribute(FighterAttribute.Drawn, armed);
			showWeapon(body.model, fighter.weapon, armed);
		}
	}

	private isSaving({ record }: Body): boolean {
		return record.GetAttribute(FighterAttribute.Holding) === "person";
	}

	/** Back on their feet. Their armor and ammunition stay as they were. */
	public recover(id: string, health?: number): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		recover(body.fighter);
		if (health !== undefined) body.fighter.health = math.min(health, body.fighter.maxHealth);
		this.refresh(id);
	}

	/** Put their body the way it should be: on their feet, or on the ground. */
	private hold(body: Body, falls = false): void {
		const { model, humanoid, fighter, record, root } = body;
		const posture = postureOf(fighter, record.GetAttribute(FighterAttribute.Carried) === true);
		const down = posture === "limp" || posture === "sitting";
		if (!down) body.rest = undefined;
		if (NATIVE_FALLS && NativeBody.isNative(model)) {
			// Joints that give way after a hit find their own way back.
			if (!down) {
				if (NativeBody.isDown(model)) NativeBody.release(model);
			} else if (!NativeBody.isDown(model)) {
				const { x, z } = body.rest ?? this.pointOf(body);
				const at = new Vector3(x, root.Position.Y, z);
				if (falls) NativeBody.fall(model, at);
				else NativeBody.seat(model, at);
			}
			return;
		}
		const limp = posture === "limp" && Falldown.RagdollCharacter(model);
		if (!limp) Falldown.UnragdollCharacter(model);
		const sits = posture !== "standing" && !limp;
		if (humanoid.Sit !== sits) humanoid.Sit = sits;
	}

	/** Where somebody who is down can be reached. It stays put, however they roll. */
	public restOf(body: Body): Point {
		const { y } = this.standingAt(body);
		return { ...(body.rest ?? this.pointOf(body)), y };
	}

	/**
	 * Knocked down: decide where they end up, before anything else asks. Returns
	 * how fast they are thrown.
	 */
	public dropAt(id: string, velocity: Vector3, weapon?: WeaponId, heavy = false): Vector3 {
		const body = this.bodies.get(id);
		if (body === undefined) return Vector3.zero;
		const here = this.pointOf(body);
		const tamed = this.tamed(body, velocity);
		const flat = new Vector3(tamed.X, 0, tamed.Z);
		let far = weapon !== undefined ? math.min(fallReach(weapon, heavy), flat.Magnitude * THROWN_SECONDS) : 0;
		if (far > 0) {
			// A wall behind them ends it sooner, with room to sit against it.
			const wall = Workspace.Raycast(body.root.Position, flat.Unit.mul(far + ELBOW_ROOM), this.ground);
			if (wall !== undefined) far = math.max(0, wall.Distance - ELBOW_ROOM);
		}
		if (flat.Magnitude < 0.5 || far < 0.5) {
			body.rest = here;
			return tamed;
		}
		const way = flat.Unit;
		body.rest = { x: here.x + way.X * far, z: here.z + way.Z * far };
		return way.mul(far / FLIGHT_SECONDS).add(new Vector3(0, tamed.Y, 0));
	}

	/** Let go of everything at once, and fly. */
	public knock(id: string, velocity: Vector3, strength: number, part?: BasePart): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		this.hold(body, true);
		if (NativeBody.isDown(body.model)) NativeBody.throw(body.model, velocity, strength, part);
		else Falldown.AddVelocity(body.model, velocity, part);
	}

	/** On their feet, a hit makes a few joints give way. Returns whether it did. */
	public react(id: string, hit: Omit<Hit, "right">, at: Vector3, way: Vector3): boolean {
		const body = this.bodies.get(id);
		if (body === undefined || !NATIVE_FALLS || !isUp(body.fighter)) return false;
		const side = body.root.CFrame.PointToObjectSpace(at).X >= 0 ? 1 : -1;
		const flat = new Vector3(way.X, 0, way.Z);
		if (flat.Magnitude < 0.1) return false;
		const across = body.root.CFrame.RightVector.mul(side).Dot(Vector3.yAxis.Cross(flat.Unit)) >= 0 ? 1 : -1;
		const reaction = reactionTo({ ...hit, right: side > 0 });
		return NativeBody.react(body.model, reaction, flat.Unit, across, this.poseOf(body));
	}

	/** How everybody sees them stand in a fight. */
	private poseOf({ fighter, setup }: Body): FightPose | undefined {
		if (this.isHolding(setup.id) || !this.drawn.has(setup.id)) return undefined;
		if (isGun(fighter.weapon)) return isShotgun(fighter.weapon) ? SHOTGUN_LOW : PISTOL_LOW;
		if (fighter.stance.phase === "broken") return BROKEN;
		return (fighter.stance.phase === "guard" ? GUARDS : STANCES)[fighter.weapon];
	}

	/** Nobody is thrown to where they cannot be reached: not off an edge, and not over a low wall. */
	private tamed({ root }: Body, velocity: Vector3): Vector3 {
		const flat = new Vector3(velocity.X, 0, velocity.Z);
		if (flat.Magnitude < 1) return velocity;
		if (this.groundAt !== this.changes) {
			this.groundAt = this.changes;
			this.ground.FilterDescendantsInstances = this.models();
		}
		const params = this.ground;
		const [from, way] = [root.Position, flat.Unit];
		const far = flat.Magnitude * THROWN_SECONDS + 3;
		const knees = from.sub(new Vector3(0, 1.8, 0));
		const low = Workspace.Raycast(knees, way.mul(far), params);
		const over = Workspace.Raycast(from.add(new Vector3(0, 2, 0)), way.mul(far), params);
		const lift = low !== undefined && over === undefined ? math.min(velocity.Y, LOW_LIFT) : velocity.Y;
		const room = low !== undefined ? low.Distance : far;
		if (low !== undefined && over === undefined && room < WALL_CLOSE) {
			// Their hips are already as high as the wall, so they are swept off their feet instead.
			const speed = math.min(flat.Magnitude, math.max(SWEPT, room / THROWN_SECONDS));
			return way.mul(speed).add(new Vector3(0, SWEPT_LIFT, 0));
		}
		for (let gone = 2; gone <= room; gone += 2) {
			const under = Workspace.Raycast(from.add(way.mul(gone)), new Vector3(0, -DEEP, 0), params);
			if (under !== undefined) continue;
			// Close to the edge they fold back towards whoever hit them.
			const speed = gone > ROLLS ? math.min(flat.Magnitude, (gone - ROLLS) / THROWN_SECONDS) : -INWARD;
			return way.mul(speed).add(new Vector3(0, math.min(lift, LOW_LIFT), 0));
		}
		return flat.add(new Vector3(0, lift, 0));
	}

	/** Attach someone to their carrier, or set them down where they are. */
	public hang(id: string, carrier: BasePart | undefined, at?: Point): void {
		const body = this.bodies.get(id);
		if (body === undefined) return;
		body.root.FindFirstChild("CarryWeld")?.Destroy();
		body.record.SetAttribute(FighterAttribute.Carried, carrier !== undefined);
		if (carrier !== undefined) this.hold(body);
		for (const part of body.model.GetDescendants()) {
			if (part.IsA("BasePart")) part.Massless = carrier !== undefined;
		}
		body.humanoid.PlatformStand = carrier !== undefined;
		if (carrier !== undefined) {
			putInGroup(body.model, CARRIED_GROUP);
			body.model.PivotTo(carrier.CFrame.mul(new CFrame(0, 1.6, 1.1)).mul(CFrame.Angles(math.rad(-70), 0, 0)));
			const weld = new Instance("WeldConstraint");
			weld.Name = "CarryWeld";
			weld.Part0 = carrier;
			weld.Part1 = body.root;
			weld.Parent = body.root;
			return;
		}
		putInGroup(body.model, body.setup.isPlayer ? BOSS_GROUP : CREW_GROUP);
		if (at !== undefined) this.place(id, at, at.y);
		this.hold(body);
	}

	private dress(body: Body): void {
		body.humanoid.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None;
		body.humanoid.BreakJointsOnDeath = false;
		const head = body.model.FindFirstChild("Head");
		const own = body.setup.isPlayer ? Players.GetPlayerByUserId(body.setup.owner) : undefined;
		if (head !== undefined) buildPlate(body.setup.name, head, own);
		body.record.SetAttribute("Armed", "");
		this.refresh(body.setup.id);
	}
}
