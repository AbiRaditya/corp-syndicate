/**
 * Tow Yard Trouble. In through the loose boards or the little door, past
 * Duchess, and along the wrecks until one of them is Rosa's. The magnet crane
 * takes the other car off its roof. Then out, by the gate or the shutter, with
 * whatever is left of Hale's tow trucks behind you.
 */

import { CAR_REACH, DriveCar, saloon } from "server/jobs/drive/car";
import { hasTalent, JobErrands } from "server/jobs/errands";
import { Comeback, Scene } from "server/jobs/scene";
import { Beat, StagedJob } from "server/jobs/staged";
import { Boxed, tuck } from "server/jobs/tow/boxed";
import { Duchess } from "server/jobs/tow/dog";
import { Landing, Magnet, ROOF } from "server/jobs/tow/magnet";
import { towTruck } from "server/jobs/tow/truck";
import { inside, PEN, Streets } from "server/jobs/tow/streets";
import { WaysOut } from "server/jobs/tow/ways";
import { Actor } from "server/jobs/tuesday/actor";
import { mover } from "server/places/movers";
import { raise } from "server/places/raise";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { drawCar } from "server/world/Dressing";
import { hasModel } from "server/world/Kit";
import { buildLowLever, lightSwitch } from "server/world/JobProps";
import { isUp } from "shared/combat/combatRules";
import { HuntEvent } from "shared/chase/hunt";
import { Aftermath, mannerOf, QUIET, Tally } from "shared/jobs/deeds";
import {
	ALARMS,
	Apprentice,
	BARKS_FOR,
	clippingOf,
	COMPANY,
	DARK,
	HALE,
	HEAD_START,
	HERS,
	HIDING,
	HOT_WIRE_SECONDS,
	NOT_ALONE,
	planTow,
	RADIO,
	SANDWICH,
	Surprise,
	SURPRISES,
	TEDDY,
	TOW_MEN,
	WAYS,
} from "shared/jobs/tow";
import {
	ARRIVE,
	BOARDS,
	CAR_AT,
	CRANE,
	FUEL,
	HOME,
	HUNTERS,
	KEYS,
	LEVER_DROP,
	LEVER_SOFT,
	LEVERS,
	SEEN_THROUGH,
	SOFTLY,
	STANDS,
	TOWYARD,
	WICKET,
	WINCH,
	YARD,
	YARD_TRUCK,
} from "shared/places/towyard";
import { TOW_FAR, TOW_LAMPS, TOW_MODELS, TOW_MOVERS } from "shared/places/towyardModels";
import { TOW_PIECES } from "shared/places/towyardPieces";
import { TOW_CLEAR, TOW_THINGS } from "shared/places/towyardThings";
import { Spot } from "shared/world/districtLayout";
import { Person, steeled } from "shared/watch/nerve";

const RunService = game.GetService("RunService");

type Stage = "in" | "find" | "lift" | "start" | "leave" | "chase" | "boxed" | "home";

const ROSA = "Rosa, over the fence";
/** Every cab in town can hear her. */
const ON_THE_RADIO = "Rosa, on the radio";
const HER_JACKET = Color3.fromRGB(64, 96, 148);
const HER_CAP = Color3.fromRGB(206, 164, 78);
const BY_THE_FENCE: Spot = { x: ARRIVE.x + 7, z: ARRIVE.z + 1 };
/** In front of her own garage, clear of the box where the car stops. */
const AT_HER_DOOR: Spot = { x: HOME.x + 2, z: HOME.z - 7.5 };
const ROSAS = Color3.fromRGB(64, 110, 88);
const ALIKE: ReadonlyArray<Color3> = [Color3.fromRGB(70, 104, 84), Color3.fromRGB(58, 102, 92)];
const TRUCK = Color3.fromRGB(136, 56, 47);
const OTHER_TRUCK = Color3.fromRGB(44, 62, 92);
const TOP_SPEED = 38;
const INSIDE_FROM = -33;
/** From anywhere around a car, doors and both bumpers. */
const LOOK_REACH = 11;
const LEVER_REACH = 4.5;
const LEANS = math.rad(24);
const NEAR = 6;
const PARKED = 12;
/** Out on South Street or Middle Street, and not with the trunk still in the gate. */
const IN_THE_STREET = { x0: YARD.x0, x1: YARD.x1 + 3, z0: YARD.z0, z1: YARD.z1 + 3 };
const BY_THE_DOOR: Comeback = { at: { x: -47, z: -38 }, facing: { x: 0, z: -1 } };
type Where = "softly" | "truck";
const WHERE: Record<Where, Landing> = {
	softly: { ...SOFTLY, softly: true },
	truck: { ...YARD_TRUCK, y: ROOF, softly: false },
};
const DRIVERS = [
	{ name: "Lefty Hale", jacket: Color3.fromRGB(70, 74, 84), nature: { trait: "steady", specialty: "driver" } },
	{ name: "Cousin Hale", jacket: Color3.fromRGB(96, 70, 58), nature: { trait: "cautious", specialty: "enforcer" } },
] as const;

/** By the one that is shut tonight. */
const WAYS_LEFT: Readonly<Record<string, string>> = {
	none: "Get in: loose boards, or the little door",
	boards: "Get in by the little door",
	wicket: "Get in through the loose boards",
};

export class TowJob extends StagedJob<Stage> {
	public readonly start = ARRIVE;
	public readonly facing: Spot = { x: 0, z: -1 };
	public readonly leave = "Give Rosa her keys";
	private readonly surprise: Surprise;
	private readonly plan;
	private readonly looked = new Set<number>();
	private readonly errands: JobErrands;
	private duchess!: Duchess;
	private magnet!: Magnet;
	private streets!: Streets;
	private ways!: WaysOut;
	private car!: DriveCar;
	private teddy: Actor | undefined;
	private readonly rosas = new Array<Actor>();
	private yardTruck: Model | undefined;
	private readonly levers = new Map<Where, Model>();
	private beatEvery: RBXScriptConnection | undefined;
	private drivers: ReadonlyArray<string> = [];
	private boxed: Boxed | undefined;
	private near: ReadonlyArray<number> = [];
	private sandwich = true;
	private keys = false;
	private can = false;
	private filled = false;
	private running = false;
	private crushed = false;
	private called = false;
	private apprentice: Apprentice = "left";
	private tallied: Tally = QUIET;
	private steppedAt = os.clock();

	constructor(scene: Scene) {
		super(scene, TOWYARD);
		this.surprise = SURPRISES[scene.twist % SURPRISES.size()];
		this.errands = new JobErrands(scene);
		this.plan = planTow(scene.rng, STANDS.size());
	}

	private hers(): Spot {
		return STANDS[this.plan.hers].at;
	}

	protected readonly beats: Record<Stage, Beat> = {
		in: {
			task: () => WAYS_LEFT[this.scene.shut ?? "none"],
			goal: () => ({ at: this.nearerWay(), label: "Way in" }),
			from: { at: ARRIVE, facing: { x: 0, z: -1 } },
			step: () => {
				const boss = this.scene.boss();
				if (boss !== undefined && this.scene.spotOf(boss).z < INSIDE_FROM) this.go("find");
			},
		},
		find: {
			task: () => `Look for a horseshoe on the mirror (${this.looked.size()} of 3)`,
			from: BY_THE_DOOR,
			chores: (_, here) => this.lookInside(here) ?? this.alongTheWay(here),
		},
		lift: {
			task: "A wreck on her roof. Use the crane",
			goal: () => (this.magnet.isBusy() ? undefined : { at: LEVERS, label: "Crane" }),
			chores: (_, here) => this.leverFor(here) ?? this.alongTheWay(here),
		},
		start: {
			task: () => this.startTask(),
			goal: () => {
				if (this.isDry() && !this.can) return { at: FUEL, label: "Gas pump" };
				return { at: this.hers(), label: "Rosa's car" };
			},
			chores: (boss, here) => this.startFor(boss, here) ?? this.alongTheWay(here),
		},
		leave: {
			task: () =>
				!this.car.isDriven()
					? "Get back in"
					: this.ways.isWound()
						? "Out through the workshop"
						: "Ram the gate, or wind up the shutter",
			goal: () => {
				if (!this.car.isDriven()) return { at: this.car.where(), label: "Rosa's car" };
				if (this.ways.isWound()) return { at: { x: -11, z: -120 }, label: "Shutter" };
				return { at: { x: -41, z: -31 }, label: "Gate" };
			},
			chores: (boss, here) => this.seatFor(boss, here) ?? this.alongTheWay(here),
			step: () => {
				if (this.car.isDriven() && !inside(IN_THE_STREET, this.car.where())) this.beginChase();
			},
		},
		chase: {
			task: () => (this.car.isDriven() ? "Lose them!" : "Back in the car!"),
			goal: () => (this.car.isDriven() ? undefined : { at: this.car.where(), label: "Rosa's car" }),
			chores: (boss, here) => this.seatFor(boss, here),
		},
		boxed: {
			task: "Boxed in! Settle it, then drive on",
			goal: () => (this.missing().size() > 0 ? { at: this.car.where(), label: "Rosa's car" } : undefined),
			step: () => {
				if (this.boxed?.isSettled(this.near) !== true) return;
				this.scene.say(ON_THE_RADIO, "I can hear them lying down from here. Back in the car!");
				this.go(this.streets.pursuit?.hunt.isOver() === true ? "home" : "chase");
			},
		},
		home: {
			task: () => (this.car.isDriven() ? "You lost them. Bring her home to Rosa" : "Back in the car"),
			goal: () =>
				this.car.isDriven()
					? { at: HOME, label: "Rosa's garage" }
					: { at: this.car.where(), label: "Rosa's car" },
			chores: (boss, here) =>
				this.scene.near(this.car.where(), HOME, PARKED) ? undefined : this.seatFor(boss, here),
		},
	};

	private nearerWay(): Spot {
		const boss = this.scene.boss();
		if (this.scene.shut !== undefined) return this.scene.shut === "boards" ? WICKET : BOARDS;
		const here = boss !== undefined ? this.scene.spotOf(boss) : ARRIVE;
		return math.abs(here.x - BOARDS.x) < math.abs(here.x - WICKET.x) ? BOARDS : WICKET;
	}

	// ── Setting it up ──────────────────────────────────────────────────────

	protected raise(): Instance {
		const { scene, plan } = this;
		const level = raise(TOWYARD, hasModel("tow/road") ? [] : TOW_PIECES, scene.placement, {
			models: [...TOW_MODELS, ...TOW_FAR],
			lamps: TOW_LAMPS,
			seenThrough: SEEN_THROUGH,
		});
		this.car = new DriveCar(scene, level, TOP_SPEED, saloon(ROSAS));
		const stand = STANDS[plan.hers];
		this.car.park(stand.at, stand.ahead);
		let other = 0;
		STANDS.forEach(({ at, ahead }, index) => {
			if (index === plan.hers) return;
			const here = scene.place(at);
			const nose = here.sub(new Vector3(ahead.x, 0, ahead.z));
			const wreck = drawCar(CFrame.lookAt(here, nose), ALIKE[other++ % ALIKE.size()]);
			wreck.Name = "LooksLikeHers";
			wreck.Parent = level;
		});
		this.magnet = new Magnet(scene, level, { ...stand.at, y: ROOF }, stand.ahead);
		this.duchess = new Duchess(scene, level);
		this.streets = new Streets(scene, level, this.car, () => {
			const [body] = scene.crew();
			scene.say(body?.setup.name ?? ROSA, "We're FLYING!");
		});
		this.ways = new WaysOut(scene, level, this.car, () => {
			scene.say(HALE.name, "My GATE!");
			this.alarm("the gate came down");
		});
		const truck = scene.place(YARD_TRUCK);
		this.yardTruck = towTruck(OTHER_TRUCK)(CFrame.lookAt(truck, truck.add(new Vector3(0, 0, 1))));
		this.yardTruck.Parent = level;
		this.levers.set("softly", this.buildLever("DOWN GENTLY", LEVER_SOFT, level));
		this.levers.set("truck", this.buildLever("LET GO", LEVER_DROP, level));
		this.teddy = new Actor(
			scene,
			{ name: "Teddy", jacket: Color3.fromRGB(92, 104, 84), hat: Color3.fromRGB(70, 62, 52), pockets: false },
			level,
			TEDDY,
			{ x: 1, z: 0 },
		);
		const look = { name: "Rosa", jacket: HER_JACKET, hat: HER_CAP, pockets: false };
		this.rosas.push(new Actor(scene, look, level, BY_THE_FENCE, { x: -1, z: -0.2 }));
		this.rosas.push(new Actor(scene, look, level, AT_HER_DOOR, { x: -0.3, z: 1 }));
		this.beatEvery = RunService.Heartbeat.Connect((seconds) => this.frame(seconds));
		return level;
	}

	/** On its stand, leaning towards whoever comes to pull it. */
	private buildLever(says: string, at: Spot, level: Instance): Model {
		const foot = new CFrame(this.scene.place(at, 2.9)).mul(CFrame.Angles(0, math.pi / 2, 0));
		const lever = mover(TOW_MOVERS, "tow/lever", foot.mul(CFrame.Angles(LEANS, 0, 0)), level);
		return lever ?? buildLowLever(says, this.scene.place(at), level);
	}

	private pull(lever: Model): void {
		if (lever.Name === "tow/lever") lever.PivotTo(lever.GetPivot().mul(CFrame.Angles(-2 * LEANS, 0, 0)));
		else lightSwitch(lever, true);
	}

	public begin(): void {
		const { scene } = this;
		const everybody = [HALE, ...TOW_MEN];
		scene.watchOver({
			guards: scene.easy ? everybody.filter(({ name }) => !NOT_ALONE.includes(name)) : everybody,
			dark: DARK,
			hiding: HIDING,
			alarms: ALARMS,
			gadgets: [RADIO],
			ways: WAYS,
			company: COMPANY,
		});
		scene.furnish(TOW_THINGS, { clear: TOW_CLEAR });
		this.go("in");
	}

	public overture(over: () => void): void {
		const { scene } = this;
		const boss = scene.boss()?.model;
		const rosa = this.rosas[0].body();
		if (boss === undefined || rosa === undefined) {
			over();
			return;
		}
		const looking = (at: Vector3) => CFrame.lookAt(at, at.add(new Vector3(0, 0, 1)));
		scene.on.cinematics.play(
			"tow arrival",
			{ player: scene.family.player },
			{
				places: { sign: looking(scene.place({ x: -66, z: -30 })), crane: looking(scene.place(CRANE)) },
				cast: { boss, rosa },
				words: {},
			},
			over,
		);
	}

	public finale(over: () => void): void {
		const { scene } = this;
		const rosa = this.rosas[1].body();
		if (rosa === undefined) {
			over();
			return;
		}
		const at = scene.place({ x: HOME.x, z: HOME.z - 7 });
		const last =
			this.apprentice === "hired"
				? "She's home. And there's a fellow with a broom in my kitchen who says he works here?"
				: "She's home. That dent's new. ...I like it. Leave it.";
		scene.on.cinematics.play(
			"tow home",
			{ player: scene.family.player },
			{ places: { garage: CFrame.lookAt(at, at.add(new Vector3(0, 0, 1))) }, cast: { rosa }, words: { last } },
			over,
		);
	}

	public onStage(): void {
		this.scene.say(
			ROSA,
			"Mine's the green one with a horseshoe on the mirror. There's a sandwich in your pocket. It's not for you, it's for Duchess.",
		);
	}

	// ── In the yard ────────────────────────────────────────────────────────

	private alarm(why: string): void {
		this.scene.watch?.raise(why);
	}

	private lookInside(here: Spot): Chore | undefined {
		const index = STANDS.findIndex(
			({ at }, each) => !this.looked.has(each) && this.scene.near(here, at, LOOK_REACH),
		);
		if (index < 0) return undefined;
		return { key: `look ${index}`, label: "Look inside", seconds: 0.5, done: () => this.lookAt(index) };
	}

	private lookAt(index: number): void {
		const { scene, plan } = this;
		this.looked.add(index);
		if (index !== plan.hers) {
			scene.tell(plan.others[index]);
			return;
		}
		scene.tell(HERS);
		scene.say(ROSA, "And there's half a sedan on her roof? Hale, you animal. Ask the crane nicely.");
		this.go("lift");
		if (this.surprise === "early") this.after(7, () => this.comeBackEarly());
	}

	/** Third surprise: dinner was short. */
	private comeBackEarly(): void {
		if (this.called || this.beat === "chase") return;
		this.called = true;
		this.scene.say(HALE.name, "Boys, you're back early! Good. Somebody's been feeding my dog.");
		this.scene.watch?.noise("door", { x: -41, z: -40 });
		this.scene.watch?.noise("fight", this.hers());
	}

	/** What one can always do here, whatever comes next. */
	private alongTheWay(here: Spot): Chore | undefined {
		const { scene, duchess } = this;
		if (this.car.isDriven()) return undefined;
		if (this.sandwich && duchess.canBeFed(here) && duchess.mood() !== "sleeps")
			return { key: "sandwich", label: "Throw the sandwich", seconds: 0, done: () => this.feed() };
		if (!this.keys && !this.running && scene.near(here, KEYS, NEAR))
			return {
				key: "keys",
				label: "Take her keys",
				seconds: 0.5,
				done: () => {
					this.keys = true;
					scene.tell("Rosa's keys. Somebody has written TROUBLE on the label.");
				},
			};
		if (!this.ways.isWound() && scene.near(here, WINCH, NEAR))
			return { key: "winch", label: "Wind up the shutter", seconds: 1.8, done: () => this.wind() };
		if (this.apprentice === "left" && this.looked.has(this.plan.hers) && scene.near(here, TEDDY, NEAR))
			return { key: "teddy", label: "Offer him a job at Rosa's", seconds: 0.9, done: () => this.hire() };
		return undefined;
	}

	private feed(): void {
		this.sandwich = false;
		this.duchess.feed();
		this.scene.say(...SANDWICH);
	}

	private wind(): void {
		this.ways.wind();
		this.scene.watch?.noise("door", WINCH);
		this.scene.say("The shutter", "Clack, clack, clack. Up it goes, and there it stays.");
	}

	private hire(): void {
		this.apprentice = "hired";
		const { scene, teddy } = this;
		scene.say("Teddy", "Rosa's? Where they FIX cars? ...Give me a second. I have to tell the broom.");
		const way = [TEDDY, { x: -74, z: -95 }, { x: -56, z: -94 }, { x: -52, z: -56 }, { x: -55, z: -38 }, WICKET];
		teddy?.walk(
			way.map((spot) => scene.place(spot)),
			11,
			() => teddy.vanish(),
		);
	}

	// ── The crane ──────────────────────────────────────────────────────────

	private leverFor(here: Spot): Chore | undefined {
		if (this.magnet.isBusy() || this.magnet.lifted) return undefined;
		if (this.scene.near(here, LEVER_SOFT, LEVER_REACH))
			return { key: "softly", label: "Put it down gently", seconds: 0.4, done: () => this.swing("softly") };
		if (this.scene.near(here, LEVER_DROP, LEVER_REACH))
			return { key: "drop", label: "Drop it on their truck", seconds: 0.4, done: () => this.swing("truck") };
		return undefined;
	}

	private swing(where: Where): void {
		const { scene, magnet } = this;
		this.pull(this.levers.get(where)!);
		// They hear that crane every night.
		if (this.apprentice === "left")
			scene.say("Teddy", "You're not the Tuesday guy. ...I didn't see anything. I never do.");
		magnet.lift(
			WHERE[where],
			() => this.go("start"),
			() => {
				if (where === "softly") {
					scene.watch?.noise("door", YARD_TRUCK);
					return;
				}
				this.crushed = true;
				this.yardTruck?.ScaleTo(0.99);
				scene.say("The other tow truck", "KRRRUNCH. It is a lot flatter now.");
				this.alarm("a car fell out of the sky");
			},
		);
	}

	// ── Getting her to run ─────────────────────────────────────────────────

	private isDry(): boolean {
		return this.surprise === "dry" && this.called && !this.filled;
	}

	private startTask(): string {
		if (this.isDry()) return this.can ? "Pour it in" : "Out of gas. Fill a can at the pump";
		if (this.keys) return "Get in. You have her keys";
		return "Hot-wire her, or find her keys";
	}

	private startFor(boss: Body, here: Spot): Chore | undefined {
		const { scene } = this;
		if (this.isDry() && !this.can) {
			if (!scene.near(here, FUEL, NEAR)) return undefined;
			return { key: "can", label: "Fill a can", seconds: 1.2, done: () => (this.can = true) };
		}
		if (!scene.near(here, this.hers(), LOOK_REACH)) return undefined;
		if (this.isDry()) {
			const pour = () => {
				this.filled = true;
				scene.say(ROSA, "That'll get you home. Maybe don't idle.");
			};
			return { key: "pour", label: "Pour it in", seconds: 1, done: pour };
		}
		if (this.keys) return { key: "start", label: "Turn the key", seconds: 0, done: () => this.turnOver(boss) };
		return { key: "wire", label: "Hot-wire her", seconds: HOT_WIRE_SECONDS, done: () => this.turnOver(boss) };
	}

	private turnOver(boss: Body): void {
		const { scene } = this;
		if (this.surprise === "dry" && !this.called) {
			this.called = true;
			scene.say("The engine", "Cough. Cough cough. Sigh.");
			return;
		}
		this.running = true;
		this.take(boss);
		// With her own key she purrs. With two bare wires everybody knows.
		if (!this.keys) {
			scene.watch?.noise("fight", this.hers());
			this.duchess.wake();
		}
		if (this.surprise === "passenger") this.joinIn();
		this.go("leave");
	}

	/** First surprise: whoever lies on the back seat was there before you. */
	private joinIn(): void {
		this.called = true;
		this.duchess.leave();
		const fed = this.duchess.isFriend();
		this.scene.say(
			"Duchess",
			fed
				? "Woof. She's on the back seat, and she is not getting out."
				: "WOOF! She's on the back seat. Nobody knows since when.",
		);
	}

	/** Who lies somewhere and has not been carried to the car. */
	private missing(): ReadonlyArray<string> {
		const { families, fighters } = this.scene.on;
		const names = new Array<string>();
		for (const id of families.fieldCrew(this.scene.family)) {
			const body = fighters.get(id);
			if (body?.fighter.downSince !== undefined && !this.scene.saved.has(id)) names.push(body.setup.name);
		}
		return names;
	}

	/** On foot somewhere on the way: whoever goes down is carried to the car, and not to where it all began. */
	private loadHere(): void {
		const { scene } = this;
		const { carry, families, fighters } = scene.on;
		// Beside it, where somebody can stand.
		const at = scene.world(this.car.door() ?? this.car.where());
		carry.moveVan(scene.site, at);
		for (const id of families.fieldCrew(scene.family)) {
			const body = fighters.get(id);
			if (body !== undefined) body.rescueAt = at;
		}
	}

	/** With somebody in their arms either side of the car will do: where the Boss stands is where they are put in. */
	public whileHolding(boss: Body): Chore | undefined {
		const { scene, car } = this;
		const { carry, fighters } = scene.on;
		if ((this.beat !== "leave" && this.beat !== "boxed") || car.isDriven()) return undefined;
		if (carry.board.carriedBy(boss.setup.id)?.fighterId === undefined) return undefined;
		if (!scene.near(scene.spotOf(boss), car.where(), CAR_REACH)) return undefined;
		carry.moveVan(scene.site, fighters.pointOf(boss));
		return carry.loadChore(boss);
	}

	private take(boss: Body): void {
		const missing = this.missing();
		if (missing.size() > 0 && this.beat !== "boxed")
			this.scene.say(ON_THE_RADIO, `Is that ${missing.join(" and ")} on the ground? Stop, and go get them!`);
		const { scene, car } = this;
		car.enter(boss);
		scene.on.fighters.draw(boss.setup.id, false);
		scene.on.fighters.setEncounter(boss.setup.id, 0);
		for (const body of scene.crew()) tuck(scene, body.setup.id);
	}

	private seatFor(boss: Body, here: Spot): Chore | undefined {
		const { car, scene } = this;
		if (car.isDriven()) {
			if (this.beat !== "leave" || math.abs(car.speed()) > 3 || car.door() === undefined) return undefined;
			return { key: "get out", label: "Get out", seconds: 0, done: () => this.getOut(boss) };
		}
		if (!scene.near(here, car.where(), LOOK_REACH)) return undefined;
		const missing = this.missing();
		const label = missing.size() > 0 ? `Get in without ${missing.join(" and ")}` : "Get back in";
		return { key: "get in", label, seconds: missing.size() > 0 ? 1.2 : 0, done: () => this.take(boss) };
	}

	/** To wind the shutter up, say. Whoever sat beside them comes along. */
	private getOut(boss: Body): void {
		const { scene, car } = this;
		const { fighters, crew } = scene.on;
		car.leave();
		const loud = scene.watch?.isLoud() === true;
		fighters.draw(boss.setup.id, loud);
		fighters.setEncounter(boss.setup.id, scene.stage.encounter);
		for (const body of scene.crew()) {
			crew.station(body.setup.id, scene.world(car.where()), undefined, false);
			fighters.root(body.setup.id, false);
			fighters.setEncounter(body.setup.id, scene.stage.encounter);
		}
		if (!car.isDriven()) car.clearOut();
		this.loadHere();
	}

	// ── The chase ──────────────────────────────────────────────────────────

	private beginChase(): void {
		const { scene, streets } = this;
		const { watch } = scene;
		if (watch !== undefined) {
			const { loud, noticed, asleep, knockedOut, shots } = watch.tally();
			this.tallied = { loud, noticed, asleep, beaten: knockedOut, shots };
			watch.end();
		}
		const clean = !this.tallied.loud && !this.ways.isBroken();
		for (const id of scene.rivals) tuck(scene, id);
		this.yardTruck?.Destroy();
		this.drivers = scene.hire(
			DRIVERS.map(({ jacket, name, nature }) => {
				const person: Person = { nature, weapon: "fists" };
				const { health, skills, weapon = "fists" } = steeled(person, scene.nerve);
				return { name, jacket, health, skills, weapon, at: { ...PEN, y: 0 } };
			}),
		);
		this.boxed = new Boxed(scene, this.car, this.drivers);
		for (const id of this.drivers) this.after(1.5, () => this.near.size() === 0 && tuck(scene, id));
		this.go("chase");
		const chasers = HUNTERS.filter((_, index) => index === 0 || !this.crushed).map((each, index) => ({
			...each,
			role: index === 0 ? ("rammer" as const) : ("cutter" as const),
			color: index === 0 ? TRUCK : OTHER_TRUCK,
			shape: towTruck,
		}));
		const go = () => streets.hunt(chasers, (event) => this.heard(event));
		if (clean) {
			scene.say(ON_THE_RADIO, "Nobody's even looked up! Drive like you own her. ...Oh. Now they've looked up.");
			this.after(HEAD_START, go);
			return;
		}
		go();
		scene.say(
			ON_THE_RADIO,
			this.crushed ? "One truck's flat and the other one's angry. DRIVE!" : "Both trucks! Use the alleys, DRIVE!",
		);
	}

	private heard(event: HuntEvent): void {
		const { scene, streets } = this;
		if (event.kind === "out") {
			this.near = event.cars;
			this.boxed?.begin(streets.pursuit!, event.cars);
			this.loadHere();
			scene.say(DRIVERS[0].name, "End of the road. Out!");
			this.go("boxed");
		} else if (event.kind === "lost") {
			const over = streets.pursuit?.hunt.isOver() === true;
			if (over && this.beat === "chase") {
				scene.say(
					ON_THE_RADIO,
					"Listen to that. Nothing! Nice and slow now, you're scratching my paint just by breathing.",
				);
				this.go("home");
			} else scene.say(ON_THE_RADIO, "One of them's had enough!");
		} else if (event.kind === "blocks") scene.say(ON_THE_RADIO, "He's in front of you! Go round!");
	}

	// ── What the crew is good at ───────────────────────────────────────────

	public pointed(recruit: Body, at: Spot): string | undefined {
		const { scene } = this;
		if (!this.ways.isWound() && hasTalent(scene, recruit, "fixer") && scene.near(at, WINCH, 10)) {
			this.errands.send(recruit, WINCH, 2, () => this.wind());
			return "A winch? Turn your back for two seconds.";
		}
		if (!this.keys && !this.running && hasTalent(scene, recruit, "lookout") && scene.near(at, KEYS, 10)) {
			this.errands.send(recruit, KEYS, 1.5, () => {
				this.keys = true;
				scene.say(recruit.setup.name, "Got them. He labels everything.");
			});
			return "He'll never know I was there.";
		}
		return undefined;
	}

	public reordered(recruit: Body): void {
		this.errands.drop(recruit);
	}

	// ── While it runs ──────────────────────────────────────────────────────

	private frame(seconds: number): void {
		this.car.checkDriver();
		this.magnet.reach();
		this.ways.frame(seconds);
		this.streets.frame(seconds);
	}

	public step(): void {
		const now = os.clock();
		const seconds = math.min(0.5, now - this.steppedAt);
		this.steppedAt = now;
		this.car.check(this.scene.boss());
		super.step();
		this.teddy?.step();
		for (const rosa of this.rosas) rosa.step();
		this.errands.step();
		if (this.beat === "chase" || this.beat === "boxed" || this.beat === "home") return;
		this.minding(seconds);
	}

	/** What Duchess makes of everybody on foot. */
	private minding(seconds: number): void {
		const { scene, duchess } = this;
		const boss = scene.boss();
		const people = this.car.isDriven() || boss === undefined ? [] : [boss, ...scene.crew()];
		const before = duchess.mood();
		duchess.step(
			people.map((body) => ({
				at: scene.spotOf(body),
				pace: body.root.AssemblyLinearVelocity.mul(new Vector3(1, 0, 1)).Magnitude,
			})),
			seconds,
		);
		const mood = duchess.mood();
		if (mood === "listens" && before === "sleeps") scene.say("Duchess", "Hrrm?");
		if (mood === "barks" && before !== "barks") scene.say("Duchess", "WOOF! WOOF WOOF!");
		if (duchess.barked() > BARKS_FOR) this.alarm("Duchess told everybody");
	}

	// ── What the job service asks ──────────────────────────────────────────

	public exit(): Spot {
		return this.beat === "home" ? HOME : CAR_AT;
	}

	public exitReach(): number | undefined {
		return this.beat === "home" ? PARKED : undefined;
	}

	public units(): number {
		return this.beat === "home" && this.scene.near(this.car.where(), HOME, PARKED) ? 1 : 0;
	}

	public secondChance(): Comeback | undefined {
		if (this.beat !== "boxed" && this.beat !== "chase") return super.secondChance();
		// They think that settles it, and drive home. The car is where it was.
		const at = this.car.where();
		for (const id of this.drivers) tuck(this.scene, id);
		this.scene.say(ON_THE_RADIO, "They took your hat and left my car? Amateurs. Get up, get in!");
		this.go(this.streets.pursuit?.hunt.isOver() === true ? "home" : "chase");
		const way = this.car.ahead();
		return { at: { x: at.x - way.x * 9, z: at.z - way.z * 9 }, facing: way };
	}

	protected putBack(): void {
		const { scene } = this;
		for (const id of scene.rivals) {
			const body = scene.on.fighters.get(id);
			if (body !== undefined && isUp(body.fighter)) scene.on.fighters.recover(id);
		}
		scene.say(ROSA, "Up you get. I told Hale you were here about the fence.");
	}

	public aftermath(): Aftermath {
		return { deed: this.apprentice, clipping: clippingOf(this.apprentice, mannerOf(this.tallied)) };
	}

	public close(): void {
		super.close();
		this.beatEvery?.Disconnect();
		this.car.release();
		this.streets.close();
	}
}
