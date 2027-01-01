/**
 * All of Hale & Sons in one night. Over the boards, past the office window,
 * up with the shutter or in by the back door. The cash box goes with Old Hale
 * if he gets to his truck, and the crane can close the gateway behind him.
 */

import { Magnet } from "server/jobs/tow/magnet";
import { Scene } from "server/jobs/scene";
import { YardGate, YardShutter } from "server/jobs/tow/doors";
import { LockedDoor } from "server/night/lockedDoor";
import { YardDog } from "server/night/hale/yardDog";
import { NightRaid } from "server/night/raid";
import { RaidPlan } from "server/night/raids";
import { Ride } from "server/night/ride";
import { towTruck } from "server/jobs/tow/truck";
import { raise } from "server/places/raise";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { drawCar } from "server/world/Dressing";
import { hasModel } from "server/world/Kit";
import {
	BACK_DOOR,
	BACK_DOOR_TOP,
	BY_THE_BACK_DOOR,
	CASH_BOX,
	GATEWAY,
	HALE,
	HALE_RUNS,
	HALE_STARTS_IN,
	HALE_YARD,
	HELP_COMES,
	HELP_STOPS,
	HELPERS,
	HIS_TRUCK_LEAVES,
	IN_A_TRUNK,
	NOT_THIS_ONE,
	OLD_HALE,
	SHUTTER_OUTSIDE,
	WRECK_LIES,
} from "shared/night/places/hale";
import { LEVERS, SEEN_THROUGH, STANDS, WICKET, WINCH, YARD_TRUCK } from "shared/places/towyard";
import { TOW_FAR, TOW_LAMPS, TOW_MODELS } from "shared/places/towyardModels";
import { TOW_PIECES } from "shared/places/towyardPieces";
import { TOW_CLEAR, TOW_THINGS } from "shared/places/towyardThings";
import { Spot } from "shared/world/districtLayout";

const RunService = game.GetService("RunService");
const PAINTS: ReadonlyArray<Color3> = [
	Color3.fromRGB(70, 104, 84),
	Color3.fromRGB(112, 70, 62),
	Color3.fromRGB(82, 86, 112),
];
const HIS_TRUCK = Color3.fromRGB(44, 62, 92);
const THEIR_TRUCK = Color3.fromRGB(136, 56, 47);
/** From the crane's foot to the middle of the gateway, and a little more. */
const LONG_ARM = 92;
const LOOK_REACH = 9;
const NEAR = 6;
const HE_RUNS = 12.5;
const TRUCK_SPEED = 30;
/** Planks fly this long before the bumper gets there. */
const GATE_AT = -33;

export class HaleRaid extends NightRaid {
	private gate!: YardGate;
	private shutter!: YardShutter;
	private door!: LockedDoor;
	private magnet!: Magnet;
	private dog!: YardDog;
	private hisTruck!: Ride;
	private theirTruck: Ride | undefined;
	private beatEvery: RBXScriptConnection | undefined;
	private readonly looked = new Set<number>();
	private readonly lucky: number;
	private blocked = false;
	private drives: "his" | "theirs" | undefined;

	constructor(scene: Scene, plan: RaidPlan) {
		super(scene, HALE, plan);
		this.lucky = scene.rng.nextInteger(0, STANDS.size() - 1);
	}

	protected raise(): Instance {
		const { scene } = this;
		const level = raise(HALE_YARD, hasModel("tow/road") ? [] : TOW_PIECES, scene.placement, {
			models: [...TOW_MODELS, ...TOW_FAR],
			lamps: TOW_LAMPS,
			seenThrough: SEEN_THROUGH,
		});
		STANDS.forEach(({ at, ahead }, index) => {
			const here = scene.place(at);
			const car = drawCar(CFrame.lookAt(here, here.sub(new Vector3(ahead.x, 0, ahead.z))), PAINTS[index]);
			car.Parent = level;
		});
		this.gate = new YardGate(scene, level);
		this.shutter = new YardShutter(scene, level);
		this.door = new LockedDoor(scene, level, BACK_DOOR, BACK_DOOR_TOP);
		this.magnet = new Magnet(scene, level, WRECK_LIES, { x: 1, z: 0 }, LONG_ARM);
		this.dog = new YardDog(scene, level, this.has("sausages"));
		this.hisTruck = new Ride(scene, level, YARD_TRUCK, { x: 0, z: 1 }, towTruck(HIS_TRUCK));
		this.beatEvery = RunService.Heartbeat.Connect((seconds) => this.frame(seconds));
		return level;
	}

	protected open(): void {
		const clear = [...TOW_CLEAR, BY_THE_BACK_DOOR, { x: -19, z: -139 }, ...HALE_RUNS, GATEWAY];
		for (const [, spot] of pairs(HALE.lies)) clear.push(spot);
		this.scene.furnish(TOW_THINGS, { clear });
	}

	// ── What can be done here ──────────────────────────────────────────────

	protected choresHere(_: Body, here: Spot): Chore | undefined {
		const { dog, door, scene, shutter } = this;
		const fed = dog.chore(here);
		if (fed !== undefined) return fed;
		if (!door.open && this.has("key") && scene.near(here, BY_THE_BACK_DOOR, NEAR))
			return { key: "back door", label: "Unlock the back door", seconds: 0.5, done: () => this.unlock() };
		if (!shutter.wound && scene.near(here, WINCH, NEAR))
			return { key: "winch", label: "Wind up the shutter", seconds: 1.8, done: () => this.wind(WINCH) };
		if (!shutter.wound && scene.near(here, SHUTTER_OUTSIDE, NEAR))
			return { key: "lift", label: "Force the shutter up", seconds: 3.2, done: () => this.wind(SHUTTER_OUTSIDE) };
		return this.leverFor(here) ?? this.trunkFor(here);
	}

	private unlock(): void {
		this.door.unlock();
		this.scene.say("The lock", "Click. Somebody oiled it. How thoughtful.");
	}

	private wind(from: Spot): void {
		this.shutter.wind();
		this.watch.noise("door", from);
		this.scene.say("The shutter", "Clack, clack, clack. Up it goes, and there it stays.");
	}

	private trunkFor(here: Spot): Chore | undefined {
		const index = STANDS.findIndex(
			({ at }, each) => !this.looked.has(each) && this.scene.near(here, at, LOOK_REACH),
		);
		if (index < 0) return undefined;
		return { key: `trunk ${index}`, label: "Open the trunk", seconds: 0.9, done: () => this.look(index, here) };
	}

	private look(index: number, here: Spot): void {
		this.looked.add(index);
		if (index !== this.lucky) {
			this.scene.say("The trunk", NOT_THIS_ONE[index % NOT_THIS_ONE.size()]);
			return;
		}
		this.scene.say("The trunk", "A shoe box. A heavy one, and it isn't shoes.");
		this.lay(IN_A_TRUNK, here);
	}

	private leverFor(here: Spot): Chore | undefined {
		if (this.blocked || this.magnet.isBusy() || !this.scene.near(here, LEVERS, NEAR)) return undefined;
		return { key: "crane", label: "Drop a wreck in the gateway", seconds: 0.5, done: () => this.block() };
	}

	/** The toy: whatever wants in or out by the gate has to go round a car with no wheels. */
	private block(): void {
		const { scene } = this;
		this.blocked = true;
		scene.say("The crane", "It wakes up, one floor at a time.");
		this.magnet.lift(
			{ ...GATEWAY, softly: false },
			() => this.watch.noise("door", WRECK_LIES),
			() => {
				this.watch.noise("fight", GATEWAY);
				const bought = this.help.block();
				scene.say(
					"The gateway",
					bought ? "KRRRUNCH. Nobody drives through that in a hurry." : "KRRRUNCH. That gate is shut.",
				);
			},
		);
	}

	// ── When it gets loud ──────────────────────────────────────────────────

	protected loud(): void {
		const { scene } = this;
		if (this.has("cutters")) scene.say(OLD_HALE, "The phone's dead! Somebody run for the boys. On FOOT!");
		const guard = this.guard(OLD_HALE);
		if (guard === undefined || !guard.isAwake() || this.lies(CASH_BOX) === undefined) return;
		if (!this.has("cutters")) scene.say(OLD_HALE, "Not the box! Anything but the box!");
		this.flee(CASH_BOX, {
			guard,
			way: HALE_RUNS,
			pace: HE_RUNS,
			// The first thing on his way is the box.
			grabsAfter: 1,
			waits: HALE_STARTS_IN,
			grabbed: () => scene.say(OLD_HALE, "Got it. GOT IT. Keep them busy, I'm warming up the truck!"),
			leaves: () => this.driveOff(),
		});
	}

	private driveOff(): boolean {
		const { scene } = this;
		if (this.blocked) {
			scene.say(OLD_HALE, "Who parked a WRECK in my gateway?! Fine. FINE. Come here!");
			return false;
		}
		const solid = this.level.FindFirstChild("YardTruck");
		if (solid?.IsA("BasePart") === true) solid.CanCollide = false;
		this.drives = "his";
		this.hisTruck.drive(HIS_TRUCK_LEAVES, TRUCK_SPEED * 0.8, () => {
			this.drives = undefined;
			this.hisTruck.leave();
		});
		scene.say(OLD_HALE, "So long, boys! Lock up when they're done!");
		return true;
	}

	protected bringHelp(wave: number): void {
		const { scene } = this;
		const people = HELPERS.filter((_, index) => math.floor(index / 2) === wave - 1);
		// Behind a wreck, or behind the truck of those who came first, they get out in the street.
		const outside = this.blocked || this.theirTruck !== undefined;
		const way = outside ? HELP_STOPS : HELP_COMES;
		const truck = new Ride(scene, this.level, way[0], { x: 1, z: 0 }, towTruck(THEIR_TRUCK));
		this.theirTruck = truck;
		this.drives = outside ? undefined : "theirs";
		scene.say(
			"Out in the street",
			this.blocked ? "HONK! HONK HOOONK! ...All right, we walk." : "Hold on to your hats, boys!",
		);
		truck.drive(way, TRUCK_SPEED, () => {
			this.drives = undefined;
			truck.stand();
			const { x, z } = way[way.size() - 1];
			const out = outside
				? [WICKET, { x: WICKET.x, z: WICKET.z + 4 }]
				: [
						{ x: x - 6, z },
						{ x: x + 6, z },
					];
			this.hireHelp(people, out, LEVERS);
		});
	}

	// ── While it runs ──────────────────────────────────────────────────────

	private frame(seconds: number): void {
		this.magnet.reach();
		this.shutter.frame(seconds);
		if (this.drives === undefined || this.gate.broken) return;
		const at = (this.drives === "his" ? this.hisTruck : this.theirTruck)?.whereIs();
		if (at === undefined || at.x < -56) return;
		if (this.drives === "his" ? at.z > GATE_AT - 8 : at.z < GATE_AT + 8 && at.x > -50) {
			this.gate.smash(this.drives === "theirs");
			this.scene.say("The gate", "CRASH.");
		}
	}

	public step(): void {
		super.step();
		this.dog.step(this.watch);
	}

	protected lastWord(): readonly [string, string] {
		if (!this.isLoud()) return [OLD_HALE, "Quiet night. ...Has anybody seen my cash box?"];
		return this.taken().cash >= 450
			? [OLD_HALE, "I'll have you TOWED! All of you! Wherever you PARK!"]
			: [OLD_HALE, "And don't come back! ...Did they get the box? Tell me they didn't get the box."];
	}

	public close(): void {
		super.close();
		this.beatEvery?.Disconnect();
	}
}
