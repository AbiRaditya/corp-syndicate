/**
 * The Crown in one night. Up the ramp, up the back stairs or up with the
 * lift, and down with everything: by the same way, or down the light well,
 * which is quick and can be heard in the next street.
 */

import { CarLift } from "server/jobs/cross/carLift";
import { Crown, OTHER_LAMPS } from "server/jobs/cross/crown";
import { saloon } from "server/jobs/drive/car";
import { isAt } from "server/jobs/errands";
import { Scene } from "server/jobs/scene";
import { LockedDoor } from "server/night/lockedDoor";
import { LiftCar } from "server/night/nico/liftCar";
import { Shaft } from "server/night/nico/shaft";
import { NightRaid } from "server/night/raid";
import { RaidPlan } from "server/night/raids";
import { Ride } from "server/night/ride";
import { mover } from "server/places/movers";
import { raise } from "server/places/raise";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { drawCar } from "server/world/Dressing";
import { hasModel } from "server/world/Kit";
import { CROWN, NICO_PACE } from "shared/jobs/cross";
import {
	BY_THE_SHAFT,
	BY_THE_STAFF_DOOR,
	CROWN_PLACE,
	HE_RUNS,
	HELP_COMES,
	HELP_STOPS,
	HIS_CASE,
	HIS_RIDE_TAKES,
	NICO,
	NICO_HELPERS,
	NICOS_GARAGE,
	ON_THE_LIFT,
	POPS,
	RIDE_COMES,
	RIDE_GOES,
	STAFF_DOOR,
	STAFF_DOOR_TOP,
} from "shared/night/places/nico";
import { DECK, NICO_CAR, SEEN_THROUGH, WELL_EDGE, WELL_LANDS } from "shared/places/garage";
import { CROWN_MODELS, CROWN_MOVERS } from "shared/places/garageModels";
import { GARAGE_CARS, GARAGE_PIECES } from "shared/places/garagePieces";
import { GARAGE_CLEAR, GARAGE_THINGS } from "shared/places/garageThings";
import { Gadget } from "shared/watch/plan";
import { Spot } from "shared/world/districtLayout";

const RunService = game.GetService("RunService");
const NICOS_PAINT = Color3.fromRGB(46, 92, 96);
const RIDE = Color3.fromRGB(58, 54, 70);
const THEIRS = Color3.fromRGB(92, 48, 56);
const NEAR = 6;
const TRUNK_REACH = 10;
const CAR_SPEED = 30;

export class CrownRaid extends NightRaid {
	private crown!: Crown;
	private lift!: CarLift;
	private liftCar!: LiftCar;
	private door!: LockedDoor;
	private shaft!: Shaft;
	private opened = false;
	private helpStands = false;
	private beatEvery: RBXScriptConnection | undefined;

	constructor(scene: Scene, plan: RaidPlan) {
		super(scene, CROWN_PLACE, plan);
	}

	protected raise(): Instance {
		const { scene } = this;
		const pieces = hasModel("crown/deck") ? GARAGE_CARS : GARAGE_PIECES;
		const level = raise(NICOS_GARAGE, pieces, scene.placement, {
			models: CROWN_MODELS,
			lamps: OTHER_LAMPS,
			seenThrough: SEEN_THROUGH,
		});
		this.crown = new Crown(scene, level);
		const post = new CFrame(scene.place({ x: -17.15, z: -31.4 }, 3.55));
		mover(CROWN_MOVERS, "crown/barrier arm", post.mul(CFrame.Angles(0, 0, math.rad(-72))), level);
		const at = scene.place(NICO_CAR, DECK);
		drawCar(CFrame.lookAt(at, at.add(new Vector3(-1, 0, 0))), NICOS_PAINT, "car/coupe").Parent = level;
		this.lift = new CarLift(scene, level);
		this.liftCar = new LiftCar(scene, level, this.lift);
		this.door = new LockedDoor(scene, level, STAFF_DOOR, STAFF_DOOR_TOP);
		this.shaft = new Shaft(scene, level);
		this.beatEvery = RunService.Heartbeat.Connect((seconds) => {
			this.lift.frame(seconds);
			this.liftCar.frame();
		});
		return level;
	}

	protected gadgets(): ReadonlyArray<Gadget> {
		return CROWN_PLACE.gadgets.map((each) =>
			each.id === CROWN.id
				? { ...each, started: () => this.crown.light(false), stopped: () => this.crown.light(true) }
				: each,
		);
	}

	protected open(): void {
		const clear = [...GARAGE_CLEAR, BY_THE_STAFF_DOOR, BY_THE_SHAFT];
		for (const [, spot] of pairs(CROWN_PLACE.lies)) clear.push(spot);
		this.scene.furnish(GARAGE_THINGS, { clear });
	}

	// ── What can be done here ──────────────────────────────────────────────

	protected choresHere(boss: Body, here: Spot): Chore | undefined {
		const { door, scene, shaft } = this;
		if (!door.open && this.has("key") && scene.near(here, BY_THE_STAFF_DOOR, NEAR))
			return { key: "staff door", label: "Unlock the staff door", seconds: 0.5, done: () => this.unlock() };
		if (this.has("truck") && !shaft.coming && isAt(scene, boss, { ...BY_THE_SHAFT, y: 0 }, NEAR))
			return { key: "truck", label: "Whistle for the tow truck", seconds: 0.6, done: () => this.pull() };
		// Nobody gets at the lift from the ground floor while the shutter is on.
		const shut = !shaft.open && !this.lift.carries(boss) && (scene.on.fighters.standingAt(boss).y ?? 0) < DECK / 2;
		return shut ? undefined : (this.trunkFor(boss) ?? this.lift.choreFor(boss));
	}

	private unlock(): void {
		this.door.unlock();
		this.scene.say("The lock", "Click. STAFF ONLY. You're staff now.");
	}

	private pull(): void {
		const { scene, shaft } = this;
		scene.say("Your driver", "I see it. Stand back from the shutter. No, further.");
		shaft.whistle(() => {
			scene.say("The shutter", "SKREEEEEEK. It was never a very good shutter.");
			this.watch.raise("a tow truck took the shutter off the lift");
		});
	}

	private trunkFor(boss: Body): Chore | undefined {
		if (this.opened || this.lift.isMoving() || !isAt(this.scene, boss, this.liftCar.where(), TRUNK_REACH))
			return undefined;
		return { key: "trunk", label: "Open the trunk", seconds: 1.4, done: () => this.openTrunk(boss) };
	}

	private openTrunk(boss: Body): void {
		this.opened = true;
		const { scene } = this;
		scene.say("The trunk", "A blanket. Under the blanket, a bag. Under the bag, a note: NOT YOURS.");
		this.lay(ON_THE_LIFT, { ...scene.spotOf(boss), y: scene.on.fighters.standingAt(boss).y });
	}

	/** Down the well, or down with the lift. Putting it down comes after that. */
	public whileHolding(boss: Body): Chore | undefined {
		return this.wellFor(boss) ?? (this.lift.carries(boss) ? this.lift.choreFor(boss) : undefined);
	}

	/** Whatever is in your hands. It is quick, and everybody downstairs hears where it lands. */
	private wellFor(boss: Body): Chore | undefined {
		const held = this.scene.on.carry.board.carriedBy(boss.setup.id);
		if (held === undefined || held.fighterId !== undefined || !isAt(this.scene, boss, WELL_EDGE, NEAR))
			return undefined;
		return { key: "well", label: "Drop it down the well", seconds: 0.3, done: () => this.dropIt(held.id) };
	}

	private dropIt(item: number): void {
		if (!this.move(item, WELL_LANDS)) return;
		this.scene.say("You hear", "Fffffft. Whump. Right on a sedan's good side.");
		this.watch.noise("break", WELL_LANDS);
	}

	// ── When it gets loud ──────────────────────────────────────────────────

	protected loud(): void {
		const { scene } = this;
		this.level.SetAttribute("Alarm", scene.now());
		if (this.has("cutters")) scene.say(POPS, "Phone's dead, Nico. ...I said the PHONE'S... never mind.");
		const guard = this.guard(NICO);
		if (guard === undefined || !guard.isAwake() || this.lies(HIS_CASE) === undefined) return;
		let ride: Ride | undefined;
		this.flee(HIS_CASE, {
			guard,
			way: HE_RUNS,
			pace: NICO_PACE,
			grabsAfter: 0,
			waits: HIS_RIDE_TAKES,
			grabbed: () => scene.say(NICO, "Vince, they're all yours! I'm taking the case for a walk!"),
			waiting: () => {
				scene.say(NICO, "TAXI!");
				ride = new Ride(scene, this.level, RIDE_COMES[0], { x: 1, z: 0 }, saloon(RIDE));
				ride.drive(RIDE_COMES, CAR_SPEED, () => {});
			},
			leaves: () => {
				ride?.drive(RIDE_GOES, CAR_SPEED, () => ride?.leave());
				scene.say(NICO, "Keep the lights on! I'll send a postcard!");
				return true;
			},
		});
	}

	protected bringHelp(wave: number): void {
		const { scene } = this;
		const people = NICO_HELPERS.filter((_, index) => math.floor(index / 2) === wave - 1);
		const outside = this.helpStands;
		const way = outside ? HELP_STOPS : HELP_COMES;
		const ride = new Ride(scene, this.level, way[0], { x: 1, z: 0 }, saloon(THEIRS));
		scene.say("Down at the barrier", "We're with Nico! Which way's UP?");
		this.helpStands = true;
		ride.drive(way, CAR_SPEED, () => {
			ride.stand();
			const { x, z } = way[way.size() - 1];
			this.hireHelp(
				people,
				outside
					? [
							{ x: x + 9, z },
							{ x: x + 13, z },
						]
					: [
							{ x: x - 6, z },
							{ x: x + 6, z },
						],
				{
					x: -56,
					z: -38,
				},
			);
		});
	}

	protected lastWord(): readonly [string, string] {
		if (!this.isLoud()) return [POPS, "Evening. That'll be forty cents. ...No? Must be somebody else's car, then."];
		return this.taken().cash >= 700
			? [NICO, "You robbed me under my own CROWN! That's... honestly, that's very good."]
			: [NICO, "Is that ALL you got? I'm almost insulted!"];
	}

	public close(): void {
		super.close();
		this.beatEvery?.Disconnect();
		this.lift.letGo();
	}
}
