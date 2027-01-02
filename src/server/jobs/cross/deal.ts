/**
 * The Double Cross. A ledger is for sale on the top deck of the Crown Garage,
 * and it has been sold twice. Pay for it, pay with the sports section, or have
 * it out of Nico's trunk before he looks round. Then somebody cheats you both.
 */

import { CarLift } from "server/jobs/cross/carLift";
import { Crown, OTHER_LAMPS } from "server/jobs/cross/crown";
import { hasTalent, isAt, JobErrands } from "server/jobs/errands";
import { Comeback, Scene } from "server/jobs/scene";
import { Beat, StagedJob } from "server/jobs/staged";
import { mover } from "server/places/movers";
import { raise } from "server/places/raise";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Guard } from "server/watch/Guard";
import { drawCar } from "server/world/Dressing";
import { hasModel } from "server/world/Kit";
import { CROWN_MODELS, CROWN_MOVERS } from "shared/places/garageModels";
import { Watch } from "server/watch/Watch";
import { isUp } from "shared/combat/combatRules";
import { inReach } from "shared/carry/carryRules";
import { Aftermath, mannerOf, QUIET, Tally } from "shared/jobs/deeds";
import {
	ALARMS,
	BELOW,
	BROKERS_MEN,
	Brought,
	CAR_HORN,
	clippingOf,
	COMPANY,
	CROWN,
	DARK,
	HIDING,
	Nico as Feeling,
	NICO,
	NICO_PACE,
	NICO_RUNS,
	NOT_ALONE,
	openAfter,
	OPENS,
	PUTS_DOWN,
	Surprise,
	SURPRISES,
	THEY_COME,
	TROUBLE_AFTER,
	VINCE,
	WAYS,
} from "shared/jobs/cross";
import {
	BACK_DOOR,
	DECK,
	DRIVE_IN,
	GARAGE,
	HIS_MARK,
	LIFT_MIDDLE,
	LIFT_SWITCH_DOWN,
	LIFT_SWITCH_UP,
	NICO_CAR,
	OUR_MARK,
	SEEN_THROUGH,
	START,
	TOWARDS,
	TRUNK,
	WELL_EDGE,
	WELL_LANDS,
} from "shared/places/garage";
import { GARAGE_CARS, GARAGE_PIECES } from "shared/places/garagePieces";
import { GARAGE_CLEAR, GARAGE_THINGS } from "shared/places/garageThings";
import { High } from "shared/places/place";
import { Spot } from "shared/world/districtLayout";
import { Person, steeled } from "shared/watch/nerve";

const RunService = game.GetService("RunService");

type Stage = "pack" | "up" | "swap" | "fetch" | "stop" | "out";

const BROKER = "The broker, on both phones";
const LEDGER = "the ledger";
const REACH = 6;
const DARK_FOR = 16;
const WIDE_REACH = 9;
/** Nobody has to turn their head much to see a trunk this close. */
const SEES_TRUNK = 15;
const OUR_PAINT = Color3.fromRGB(96, 34, 40);
/** Past the garage, and round the corner. */
const AWAY: ReadonlyArray<Vector3> = [new Vector3(65, 0.05, -14), new Vector3(-90, 0.05, -14)];
const AWAY_SPEED = 24;
/** Nobody is seen here while the car drives off. */
const IN_THE_CAR: Spot = { x: 60, z: -138 };
const NICOS_PAINT = Color3.fromRGB(46, 92, 96);
const JACKETS = [Color3.fromRGB(54, 58, 72), Color3.fromRGB(72, 54, 58), Color3.fromRGB(60, 66, 58)];
/** Left of the trunk lies the money, right of it yesterday's paper. */
const MONEY: Spot = { x: TRUNK.x, z: TRUNK.z - 4 };
const PAPERS: Spot = { x: TRUNK.x, z: TRUNK.z + 4 };
const AT_THE_RAMP: Comeback = { at: { x: -30, z: -40 }, facing: { x: 0, z: -1 } };
const ON_THE_DECK: Comeback = { at: { x: -40, y: DECK, z: -38 }, facing: { x: 1, z: -0.4 } };

export class CrossJob extends StagedJob<Stage> {
	public readonly start = START;
	public readonly facing = TOWARDS;
	public readonly leave = "Drive off";
	public readonly crewFetches = true;
	private readonly surprise: Surprise;
	private crown!: Crown;
	private lift!: CarLift;
	private car!: Model;
	private watch: Watch | undefined;
	private beatEvery: RBXScriptConnection | undefined;
	private brought: Brought = "nothing";
	private packed = false;
	private ledger: number | undefined;
	private loaded = 0;
	private troubled = false;
	private dark = false;
	private opened = false;
	private feeling: Feeling = "enemy";
	private runs: number | undefined;
	private runsSince = 0;
	private readonly errands: JobErrands;

	constructor(scene: Scene) {
		super(scene, GARAGE);
		this.errands = new JobErrands(scene);
		this.surprise = SURPRISES[scene.twist % SURPRISES.size()];
	}

	protected readonly beats: Record<Stage, Beat> = {
		pack: {
			task: "Pick a case: the money, or the newspapers",
			goal: { at: TRUNK, label: "Your trunk" },
			from: { at: START, facing: TOWARDS },
			chores: (_, here) => this.packFor(here),
			step: () => {
				const boss = this.scene.boss();
				if (boss !== undefined && this.scene.spotOf(boss).z < DRIVE_IN.z) this.go("up");
			},
		},
		up: {
			task: () => (this.packed ? "Meet Nico on the top deck" : "No case? Then take it from Nico's trunk"),
			goal: () =>
				this.packed
					? { at: OUR_MARK, label: "The crown", height: DECK }
					: { at: NICO_CAR, label: "Nico's car", height: DECK },
			from: AT_THE_RAMP,
			chores: (boss) => this.dealFor(boss) ?? this.trunkFor(boss) ?? this.lift.choreFor(boss),
		},
		swap: {
			task: "Take the ledger, while he counts",
			goal: { at: HIS_MARK, label: "The ledger", height: DECK },
			from: ON_THE_DECK,
			chores: (boss) => this.lift.choreFor(boss),
			step: () => {
				if (this.isHeld()) this.go("fetch");
			},
		},
		fetch: {
			task: () => (this.isUpstairs() ? "Down with it: ramp, stairs, lift or well" : "Get the ledger to your car"),
			goal: () => this.ledgerGoal(),
			from: ON_THE_DECK,
			chores: (boss) => this.shakeFor(boss) ?? this.lift.choreFor(boss),
		},
		stop: {
			task: "Nico has both cases. Stop him!",
			goal: () => this.nicoGoal(),
			from: AT_THE_RAMP,
			chores: (boss) => this.lift.choreFor(boss),
			step: () => this.chaseNico(),
		},
		out: {
			task: "Get in and drive off",
			goal: { at: TRUNK, label: "Car" },
			chores: (boss) => this.shakeFor(boss),
		},
	};

	// ── Setting it up ──────────────────────────────────────────────────────

	protected raise(): Instance {
		const { scene } = this;
		const pieces = hasModel("crown/deck") ? GARAGE_CARS : GARAGE_PIECES;
		const level = raise(GARAGE, pieces, scene.placement, {
			models: CROWN_MODELS,
			lamps: OTHER_LAMPS,
			seenThrough: SEEN_THROUGH,
		});
		this.crown = new Crown(scene, level);
		const post = new CFrame(scene.place({ x: -17.15, z: -31.4 }, 3.55));
		// Somebody has left the barrier up.
		mover(CROWN_MOVERS, "crown/barrier arm", post.mul(CFrame.Angles(0, 0, math.rad(-72))), level);
		this.lift = new CarLift(scene, level);
		const at = scene.place(NICO_CAR, DECK);
		const car = drawCar(CFrame.lookAt(at, at.add(new Vector3(-1, 0, 0))), NICOS_PAINT, "car/coupe");
		car.Name = "NicosCar";
		car.Parent = level;
		const street = scene.place({ x: AWAY[0].X, z: AWAY[0].Z }, AWAY[0].Y);
		this.car = drawCar(CFrame.lookAt(street, street.add(Vector3.xAxis)), OUR_PAINT);
		// It is drawn with its nose behind it, and drives the other way.
		this.car.WorldPivot = CFrame.lookAt(street, street.sub(Vector3.xAxis));
		this.car.Parent = level;
		this.beatEvery = RunService.Heartbeat.Connect((seconds) => this.lift.frame(seconds));
		return level;
	}

	public begin(): void {
		const { scene } = this;
		// Whoever comes with a case has an appointment.
		const expects = () => this.packed;
		const everybody = [NICO, VINCE, ...BELOW].map((each) => ({ ...each, expects }));
		this.watch = scene.watchOver({
			guards: scene.easy ? everybody.filter(({ name }) => !NOT_ALONE.includes(name)) : everybody,
			dark: DARK,
			hiding: HIDING,
			alarms: ALARMS,
			gadgets: [
				{
					...CROWN,
					started: () => this.crown.light(false),
					stopped: () => this.crown.light(!this.dark),
				},
				CAR_HORN,
			],
			storeys: true,
			ways: WAYS,
			company: COMPANY,
			onLoud: () => this.fallOut(),
		});
		scene.furnish(GARAGE_THINGS, { clear: GARAGE_CLEAR });
		this.go("pack");
	}

	public overture(over: () => void): void {
		const { scene } = this;
		const boss = scene.boss()?.model;
		const nico = this.nico()?.body()?.model;
		if (boss === undefined || nico === undefined) {
			over();
			return;
		}
		const looking = (at: Vector3) => CFrame.lookAt(at, at.add(new Vector3(0, 0, 1)));
		scene.on.cinematics.play(
			"cross arrival",
			{ player: scene.family.player },
			{
				places: {
					front: looking(scene.place(DRIVE_IN)),
					marks: looking(scene.place({ x: -1, z: HIS_MARK.z }, DECK)),
				},
				cast: { boss, nico },
				words: {},
			},
			over,
		);
	}

	public finale(over: () => void): void {
		const { scene } = this;
		const boss = scene.boss();
		if (boss === undefined) {
			over();
			return;
		}
		for (const body of [boss, ...scene.crew()])
			if (isUp(body.fighter)) scene.on.fighters.place(body.setup.id, scene.world(IN_THE_CAR));
		scene.send(this.car, AWAY, AWAY_SPEED);
		const street = scene.place({ x: 24, z: -14 });
		const friend = this.feeling === "friend";
		scene.on.cinematics.play(
			"cross getaway",
			{ player: scene.family.player },
			{
				places: { street: CFrame.lookAt(street, street.sub(Vector3.xAxis)) },
				cast: { car: this.car },
				words: {
					who: friend ? NICO.name : BROKER,
					last: friend
						? "Hey! You dropped your hat! ...Keep it. I mean, I'll keep it. We'll talk!"
						: "Hello? Yes, still available. You're my only buyer, friend.",
				},
			},
			over,
		);
	}

	public onStage(): void {
		this.scene.say(
			BROKER,
			"One ledger, top deck, under the crown. You're my only buyer, friend. Hold the line. ...You're my only buyer, friend.",
		);
	}

	// ── What you bring ─────────────────────────────────────────────────────

	private packFor(here: Spot): Chore | undefined {
		if (this.packed || !this.scene.near(here, TRUNK, WIDE_REACH)) return undefined;
		const money = math.abs(here.z - MONEY.z) <= math.abs(here.z - PAPERS.z);
		const take = (what: Brought, line: string) => () => {
			this.packed = true;
			this.brought = what;
			this.scene.say("You", line);
		};
		return money
			? {
					key: "money",
					label: "Take the money",
					seconds: 0.4,
					done: take("money", "A fair price, in a fair case."),
				}
			: {
					key: "papers",
					label: "Take the newspapers",
					seconds: 0.4,
					done: take("papers", "One real bill on top. Underneath, the sports section."),
				};
	}

	private at(body: Body, spot: High, reach = REACH): boolean {
		return isAt(this.scene, body, spot, reach);
	}

	private nico(): Guard | undefined {
		return this.watch?.guards.find(({ plan }) => plan.name === NICO.name);
	}

	private isLoud(): boolean {
		return this.watch?.isLoud() === true;
	}

	// ── Getting it ─────────────────────────────────────────────────────────

	private dealFor(boss: Body): Chore | undefined {
		if (!this.packed || this.isLoud() || !this.at(boss, OUR_MARK)) return undefined;
		return { key: "deal", label: "Put the case down", seconds: 0.6, done: () => this.swap() };
	}

	private trunkFor(boss: Body): Chore | undefined {
		if (this.ledger !== undefined || !this.at(boss, { ...NICO_CAR, x: NICO_CAR.x + 8 }, 7)) return undefined;
		return { key: "trunk", label: "Open Nico's trunk", seconds: 1.6, done: () => this.steal() };
	}

	private swap(): void {
		const { scene } = this;
		const nico = this.nico()?.body();
		if (nico === undefined || !isUp(nico.fighter)) {
			this.steal();
			return;
		}
		scene.say(NICO.name, PUTS_DOWN[this.brought]);
		this.putLedger(HIS_MARK);
		this.go("swap");
		this.after(openAfter(this.brought), () => this.openIt());
		this.after(TROUBLE_AFTER + 3, () => this.trouble());
	}

	/** Without asking. He finds out when he wants to put his own case away. */
	private steal(): void {
		const trunk: High = { ...NICO_CAR, x: NICO_CAR.x + 9 };
		const seen = (this.watch?.guards ?? []).find((guard) => {
			const body = guard.body();
			return body !== undefined && guard.isAwake() && !guard.held && this.at(body, trunk, SEES_TRUNK);
		});
		this.brought = "nothing";
		this.putLedger(trunk);
		this.scene.say("You", "Spare tire, road map, somebody's sandwich... and there it is.");
		this.go("fetch");
		// An appointment is for the front door, not for the trunk.
		if (seen !== undefined) this.watch?.raise(`${seen.plan.name} saw you at the trunk`);
		this.after(9, () => this.trouble());
		this.after(16, () => {
			if (this.isLoud() || this.opened) return;
			this.opened = true;
			this.scene.say(NICO.name, OPENS.nothing);
			this.watch?.raise("Nico looked into his trunk");
		});
	}

	private openIt(): void {
		if (this.opened || this.isLoud()) return;
		this.opened = true;
		this.scene.say(NICO.name, OPENS[this.brought]);
		if (this.brought !== "papers") return;
		this.watch?.raise("Nico read the sports section");
	}

	private putLedger(at: High): void {
		const { scene } = this;
		const world = { ...scene.world(at), y: at.y };
		const pile = { place: "safe", kind: "cash", amount: 1 } as const;
		this.ledger = scene.on.carry.put(scene.site, pile, world, scene.world(TRUNK), LEDGER, "steel/pay case");
		scene.on.carry.allow(scene.site, scene.family.team);
	}

	private item() {
		return this.ledger !== undefined ? this.scene.on.carry.board.get(this.ledger) : undefined;
	}

	private isHeld(): boolean {
		return this.item()?.carrier !== undefined;
	}

	private carrier(): Body | undefined {
		const id = this.item()?.carrier;
		return id !== undefined ? this.scene.on.fighters.get(id) : undefined;
	}

	private isUpstairs(): boolean {
		const { fighters } = this.scene.on;
		const body = this.carrier();
		const height = body !== undefined ? fighters.standingAt(body).y : this.item()?.position.y;
		return (height ?? 0) > DECK / 2;
	}

	private ledgerGoal() {
		const item = this.item();
		if (item === undefined || item.carrier !== undefined) return { at: TRUNK, label: "Your car" };
		const { placement } = this.scene;
		const at = { x: item.position.x - placement.originX, z: item.position.z - placement.originZ };
		return { at, label: "The ledger", height: item.position.y };
	}

	// ── What goes wrong ────────────────────────────────────────────────────

	private trouble(): void {
		if (this.troubled || this.beat === "out") return;
		this.troubled = true;
		if (this.surprise === "broker") this.brokersMen();
		else if (this.surprise === "lift") this.liftTrouble();
		else this.blackout();
	}

	/** First surprise: whoever sells a thing twice can also steal it once. */
	private brokersMen(): void {
		const { scene } = this;
		scene.say(BROKER, "Change of plans! Nobody's buying. Boys, bring me the ledger and both their hats.");
		const men = scene.easy ? BROKERS_MEN.filter((_, index) => index > 0) : BROKERS_MEN;
		scene.hire(
			men.map(({ name, nature, weapon: usual }, index) => {
				const person: Person = { health: 80, nature, weapon: usual };
				const { health, skills, weapon = usual } = steeled(person, scene.nerve);
				return { name, weapon, health, skills, jacket: JACKETS[index], at: { ...THEY_COME[index], y: DECK } };
			}),
		);
		this.watch?.raise("the broker sent his own people");
		// He has been cheated as well. For tonight that makes two of you.
		const together = this.brought === "money";
		this.after(1, () => {
			scene.alert(OUR_MARK);
			if (together) this.standDown();
		});
		if (together) {
			this.standDown();
			scene.say(NICO.name, "He sold it to YOU as well? That RAT. Vince, leave them be. Hit the other ones!");
		}
	}

	/** Nico and his people are not part of this fight. */
	private standDown(): void {
		const { fighters } = this.scene.on;
		for (const guard of this.watch?.guards ?? []) {
			const body = guard.body();
			if (body === undefined || guard.plan.harmless === true) continue;
			fighters.setEncounter(guard.id, 0);
			this.calm.add(guard.id);
		}
	}
	private readonly calm = new Set<string>();

	/** Second surprise: somebody downstairs called the lift, with the ledger on it or not. */
	private liftTrouble(): void {
		const { scene } = this;
		scene.say("The car lift", "Ding. Going down.");
		const take = () => {
			const item = this.item();
			if (item === undefined || item.carrier !== undefined) return;
			scene.takeBack(item.id);
			this.putLedger(LIFT_MIDDLE);
			scene.say("Pops", "Somebody's case just came down by itself. I didn't see it.");
		};
		if (!this.isHeld()) {
			const item = this.item();
			if (item !== undefined) scene.takeBack(item.id);
			this.putLedger({ ...LIFT_MIDDLE, y: DECK });
			scene.say(NICO.name, "Who put it on the LIFT?");
		}
		this.lift.send(take);
		this.after(1.5, () => this.watch?.raise("everybody ran for the lift"));
	}

	/** Third surprise: the crown goes dark, and somebody uses it. */
	private blackout(): void {
		const { scene } = this;
		scene.say("The crown", "Bzzt. Bzzzt. And then it's dark.");
		this.dark = true;
		this.crown.light(false);
		// Pops knows where to kick it.
		this.after(DARK_FOR, () => {
			this.dark = false;
			this.crown.light(true);
		});
		const item = this.item();
		if (item === undefined || item.carrier !== undefined) {
			this.watch?.raise("somebody fell over a case in the dark");
			return;
		}
		scene.takeBack(item.id);
		this.ledger = undefined;
		this.runs = 0;
		this.go("stop");
		scene.say(NICO.name, "Nothing personal! Well. A bit personal!");
		this.sendNico();
	}

	private sendNico(): void {
		const guard = this.nico();
		if (guard === undefined || this.runs === undefined) return;
		const to = NICO_RUNS[this.runs];
		this.runsSince = this.scene.now();
		guard.run([{ to: { ...this.scene.world(to), y: to.y ?? 0 }, pace: NICO_PACE, seconds: 30 }]);
	}

	private nicoGoal() {
		const body = this.nico()?.body();
		if (body === undefined) return undefined;
		return { at: this.scene.spotOf(body), label: NICO.name, height: this.scene.on.fighters.standingAt(body).y };
	}

	private chaseNico(): void {
		const { scene } = this;
		const body = this.nico()?.body();
		if (this.runs === undefined || body === undefined) return;
		const spot: High = { ...scene.spotOf(body), y: scene.on.fighters.standingAt(body).y };
		const boss = scene.boss();
		const caught = boss !== undefined && this.at(boss, spot, 5.5);
		if (!isUp(body.fighter) || caught) {
			this.runs = undefined;
			scene.say(NICO.name, "Alright, alright! Mind the jacket!");
			this.putLedger(spot);
			this.watch?.raise("Nico was caught with both cases");
			this.go("fetch");
			return;
		}
		if (!inReach(spot, NICO_RUNS[this.runs], 5)) {
			if (scene.now() - this.runsSince > 9) this.sendNico();
			return;
		}
		if (this.runs < NICO_RUNS.size() - 1) {
			this.runs += 1;
			this.sendNico();
			return;
		}
		// At the front he runs into Pops and his broom. Nobody is punished for being a bit slow.
		this.runs = undefined;
		scene.say("Pops", "That'll be forty cents. ...No running. Put the case down, son, I'll hold your coat.");
		this.putLedger(spot);
		this.go("fetch");
	}

	/** Whatever the reason, everybody fights from here on. */
	private fallOut(): void {
		this.level?.SetAttribute("Alarm", this.scene.now());
		if (this.beat === "up" || this.beat === "pack") {
			this.putLedger({ ...NICO_CAR, x: NICO_CAR.x + 9 });
			this.scene.say(NICO.name, "You come HERE to fight? Vince, mind the trunk!");
			this.go("fetch");
			this.after(9, () => this.trouble());
		}
	}

	// ── Ways down ──────────────────────────────────────────────────────────

	/** Down the well, or down with the lift. Putting it down comes after that. */
	public whileHolding(boss: Body): Chore | undefined {
		return this.wellFor(boss) ?? (this.lift.carries(boss) ? this.lift.choreFor(boss) : undefined);
	}

	private wellFor(boss: Body): Chore | undefined {
		const item = this.item();
		if (item?.carrier !== boss.setup.id || !this.at(boss, WELL_EDGE)) return undefined;
		return { key: "well", label: "Drop it down the well", seconds: 0.3, done: () => this.dropIt() };
	}

	private dropIt(): void {
		const item = this.item();
		if (item === undefined) return;
		this.scene.takeBack(item.id);
		this.putLedger(WELL_LANDS);
		this.scene.say("You hear", "Fffffft. Whump. Right on a sedan's good side.");
		this.watch?.noise("break", WELL_LANDS);
	}

	// ── Nico ───────────────────────────────────────────────────────────────

	/** He sits there with his hat in his hand, or stands there without a fight left in him. */
	private shakeFor(boss: Body): Chore | undefined {
		if (this.feeling === "friend" || this.ledger === undefined) return undefined;
		// At the car with something in it, driving off comes before good manners.
		if (this.units() > 0 && this.scene.near(this.scene.spotOf(boss), TRUNK, boss.stats.vanReach)) return undefined;
		const guard = this.nico();
		const body = guard?.body();
		if (guard === undefined || body === undefined) return undefined;
		const down = !isUp(body.fighter);
		const quiet = !this.isLoud() && this.brought === "money";
		if (!down && !quiet && !this.calm.has(guard.id)) return undefined;
		const spot: High = { ...this.scene.spotOf(body), y: this.scene.on.fighters.standingAt(body).y };
		if (!this.at(boss, spot, 7)) return undefined;
		const label = down ? "Pull Nico to his feet" : "Shake his hand";
		return { key: "nico", label, seconds: 0.8, done: () => this.makeFriends(down) };
	}

	private makeFriends(down: boolean): void {
		this.feeling = "friend";
		const { scene } = this;
		if (down) {
			const guard = this.nico();
			if (guard !== undefined) {
				scene.on.fighters.recover(guard.id);
				scene.on.fighters.setEncounter(guard.id, 0);
				this.calm.add(guard.id);
			}
			scene.say(
				NICO.name,
				"...You hit like a bus and then you help me up? I don't know what to do with that. I owe you one.",
			);
			return;
		}
		scene.say(
			NICO.name,
			"Pleasure. A real one, for once. If you ever need a second pair of fists, I come with Vince.",
		);
	}

	// ── What the crew is good at ───────────────────────────────────────────

	public pointed(recruit: Body, at: Spot): string | undefined {
		const { scene } = this;
		if (
			hasTalent(scene, recruit, "fixer") &&
			(scene.near(at, LIFT_SWITCH_UP, 10) || scene.near(at, LIFT_MIDDLE, 8))
		) {
			const upstairs = (scene.on.fighters.standingAt(recruit).y ?? 0) > DECK / 2;
			this.errands.send(recruit, upstairs ? LIFT_SWITCH_UP : LIFT_SWITCH_DOWN, 1, () => this.lift.send());
			return "I'll send it where you need it.";
		}
		if (hasTalent(scene, recruit, "lookout") && scene.near(at, BACK_DOOR, 12)) {
			this.errands.send(recruit, { x: 71, z: -38 }, 1, () =>
				scene.say(recruit.setup.name, "Stairs are clear, Boss."),
			);
			return "I'll watch the stairs.";
		}
		return undefined;
	}

	public reordered(recruit: Body): void {
		this.errands.drop(recruit);
	}

	// ── What the job service asks ──────────────────────────────────────────

	public step(): void {
		super.step();
		this.errands.step();
	}

	public delivered(): void {
		this.loaded += 1;
		this.go("out");
		if (this.feeling === "enemy") this.scene.say(NICO.name, "I KNOW YOUR HAT! I'll know it ANYWHERE!");
	}

	public units(): number {
		return this.loaded > 0 ? 1 : 0;
	}

	public exit(): Spot {
		return TRUNK;
	}

	protected putBack(): void {
		const { scene } = this;
		for (const id of scene.rivals) {
			const body = scene.on.fighters.get(id);
			if (body !== undefined && isUp(body.fighter)) scene.on.fighters.recover(id);
		}
		scene.say("Pops", "You can't lie there, that's a reserved spot. Up you get.");
	}

	private tally(): Tally {
		const how = this.watch?.tally();
		if (how === undefined) return QUIET;
		const { loud, noticed, asleep, knockedOut, shots } = how;
		return { loud, noticed, asleep, beaten: knockedOut, shots };
	}

	public aftermath(): Aftermath {
		return { deed: this.feeling, clipping: clippingOf(this.feeling, mannerOf(this.tally())) };
	}

	public close(): void {
		super.close();
		this.beatEvery?.Disconnect();
		this.lift.letGo();
	}
}
