/**
 * Payroll Run. In by the gate with the night shift or over the coal, up to the
 * switch cabin, and there one of three levers: the case can go to the dock,
 * where the foreman's people wait for it, to the quiet coal yard, or to the
 * canteen, where it belongs.
 */

import { isAt } from "server/jobs/errands";
import { CraneWalk } from "server/jobs/payroll/crane";
import { buildCase, Lever } from "server/jobs/payroll/fittings";
import { Getaway } from "server/jobs/payroll/getaway";
import { Talents } from "server/jobs/payroll/talents";
import { Comeback, Scene } from "server/jobs/scene";
import { Beat, StagedJob } from "server/jobs/staged";
import { Actor } from "server/jobs/tuesday/actor";
import { Hook, Steam } from "server/places/hazards";
import { raise } from "server/places/raise";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Watch } from "server/watch/Watch";
import { distance } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { Aftermath, mannerOf, QUIET, Tally } from "shared/jobs/deeds";
import {
	ALARMS,
	BELL_AFTER,
	BELL_LATEST,
	BREAKER,
	BRANCH_SPEED,
	clippingOf,
	COMPANY,
	DARK,
	DOCK,
	FOREMAN,
	FUSE,
	GATEKEEPER,
	HIDING,
	HOOK,
	INSIDE,
	LEAK,
	LINE_SPEED,
	NOT_THE_FIRST_TIME,
	OVERALLS,
	Share,
	shareOf,
	Surprise,
	SURPRISES,
	VALVE,
	VENTS,
	WAYS,
	WHISTLE,
} from "shared/jobs/payroll";
import { peopleAt } from "shared/places/crowd";
import { CROWD_ATTRIBUTE, CROWD_TAG, FRIENDS_ATTRIBUTE } from "shared/places/crowds";
import { High } from "shared/places/place";
import {
	BRANCHES,
	GALLERY,
	Landing,
	LEVERS,
	MAIN_LINE,
	SEEN_THROUGH,
	START,
	STEEL_CROWD,
	STEELWORKS,
	TOWARDS,
} from "shared/places/steelworks";
import { STEEL_LAMPS, STEEL_MODELS } from "shared/places/steelworksModels";
import { STEEL_PIECES } from "shared/places/steelworksPieces";
import { STEEL_CLEAR, STEEL_THINGS } from "shared/places/steelworksThings";
import { GuardPlan } from "shared/watch/plan";
import { Spot } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");

type Stage = "in" | "up" | "lever" | "crane" | "follow" | "stuck" | "grab" | "out";

const LANDINGS: ReadonlyArray<Landing> = ["dock", "canteen", "coal"];
const THROW: Record<Landing, string> = {
	dock: "Send it to the dock",
	canteen: "Send it to the canteen",
	coal: "Send it to the coal yard",
};
const DEE = "Dee, night foreman";
/** What Dee says to somebody who has been here before, by what they did with the money. */
const AGAIN: Record<string, string> = {
	shared: "The boys still talk about that soup, Boss. If they wave, don't wave back. Overalls are in the bag.",
	kept: "Crane counts twice since last time. Overalls are in the bag. And the canteen's on the way, you know.",
};
const INSIDE_FROM = -37;
const HALL_FROM = -80;
const GATE: Spot = { x: -23, z: -29 };
/** At the foot of it, in the street. */
const COAL: Spot = { x: -102, z: -26 };
const BREAKER_REACH = 9;
const LEVER_REACH = 5;
const VALVE_REACH = 6;
/** Bringing the case this near to the tables is as good as an invitation. */
const TABLE_REACH = 9;
const LEAK_EVERY = 0.9;
const BACK_AT_THE_GATE: Comeback = { at: { x: -23, z: -50 }, facing: { x: 0, z: -1 } };
/** The line stops when the case is this far along its branch. */
const STOPS_AFTER = 1.6;
/** With somebody who sees him count, and puts him off. */
const STOPS_LATER = 3.4;

function endOf(landing: Landing): Spot {
	const way = BRANCHES[landing];
	const { X, Z } = way[way.size() - 1];
	return { x: X, z: Z };
}

export class SteelJob extends StagedJob<Stage> {
	public readonly start = START;
	public readonly facing = TOWARDS;
	public readonly leave = "Drive off";
	public readonly crewFetches = true;
	private readonly surprise: Surprise;
	private readonly levers = new Map<Landing, Lever>();
	private readonly steam = new Array<Steam>();
	private hook: Hook | undefined;
	private dee: Actor | undefined;
	private case: Model | undefined;
	private landing: Landing = "dock";
	private chosen = false;
	private rang = false;
	private galleryAt: number | undefined;
	private openedAt = 0;
	private loaded = 0;
	private watch: Watch | undefined;
	private leak: Steam | undefined;
	private leaking = false;
	private gave = false;
	private car!: Getaway;
	private talents!: Talents;
	private crane: CraneWalk | undefined;

	constructor(scene: Scene) {
		super(scene, STEELWORKS);
		this.surprise = SURPRISES[scene.twist % SURPRISES.size()];
	}

	protected readonly beats: Record<Stage, Beat> = {
		in: {
			task: "Get in: with the shift, or over the coal",
			goal: () =>
				this.scene.shut === "gate" ? { at: COAL, label: "Coal heap" } : { at: GATE, label: "Main gate" },
			from: { at: START, facing: TOWARDS },
			step: () => {
				const boss = this.scene.boss();
				if (boss !== undefined && this.scene.spotOf(boss).z < INSIDE_FROM) this.go("up");
			},
		},
		up: {
			task: "Up the stairs, to the switch cabin",
			goal: { at: LEVERS.canteen, label: "Switch cabin", height: GALLERY },
			from: BACK_AT_THE_GATE,
			step: () => {
				if (this.isUpThere(LEVERS.canteen, 14)) this.go("lever");
			},
		},
		lever: {
			task: () =>
				this.chosen ? "Watch it go by, or change your mind" : "Three levers. Pick where the case goes",
			goal: () => (this.chosen ? undefined : { at: LEVERS.canteen, label: "Levers", height: GALLERY }),
			chores: (boss) => this.leverFor(boss),
		},
		crane: {
			task: "Stop Crane before he gets to his car",
			goal: () => this.crane?.goal(),
			step: () => this.crane?.step(),
		},
		follow: {
			chores: (boss) => this.valveFor(boss),
			task: () => `Be there when it lands: ${this.landing === "coal" ? "the coal yard" : `the ${this.landing}`}`,
			goal: () => ({ at: endOf(this.landing), label: "It lands here" }),
		},
		stuck: {
			task: "Somebody stopped the line. Turn it on again",
			goal: { at: BREAKER, label: "Breaker" },
			chores: (_, here) =>
				this.scene.near(here, BREAKER, BREAKER_REACH)
					? { key: "breaker", label: "Throw the breaker", seconds: 0.6, done: () => this.restart() }
					: undefined,
		},
		grab: {
			task: "Get the case to the car",
			chores: (boss, here) => this.hookFor(here) ?? this.valveFor(boss),
			step: () => this.offerShare(),
		},
		out: { task: "Get in and drive off", goal: () => ({ at: this.car.boot, label: "Car" }) },
	};

	// ── Setting it up ──────────────────────────────────────────────────────

	protected raise(): Instance {
		const { scene } = this;
		const level = raise(STEELWORKS, STEEL_PIECES, scene.placement, {
			models: STEEL_MODELS,
			lamps: STEEL_LAMPS,
			seenThrough: SEEN_THROUGH,
		});
		level.SetAttribute(CROWD_ATTRIBUTE, "steelworks");
		level.SetAttribute(FRIENDS_ATTRIBUTE, scene.family.state.deeds.payroll === "shared");
		level.SetAttribute("Origin", scene.place({ x: 0, z: 0 }));
		level.AddTag(CROWD_TAG);
		for (const landing of LANDINGS) this.levers.set(landing, new Lever(scene, landing, level));
		VENTS.forEach((vent, index) => this.steam.push(new Steam(scene, vent, level, 5.5, 4 + index * 2.2)));
		this.car = new Getaway(scene, level);
		this.leak = new Steam(scene, LEAK, level, LEAK_EVERY, 0);
		const hook = new Hook(scene, HOOK.from, HOOK.to, level);
		this.hook = hook;
		this.talents = new Talents(scene, hook, {
			isCarHere: () => !this.car.hasMoved(),
			bringCar: () => this.bringCar(),
			fixLine: () => this.beat === "stuck" && this.restart(),
		});
		this.dee = new Actor(
			scene,
			{ name: "Dee", jacket: Color3.fromRGB(70, 74, 82), hat: Color3.fromRGB(58, 52, 48), pockets: false },
			level,
			{ x: START.x + 12, z: START.z + 1 },
			{ x: -1, z: 0 },
		);
		return level;
	}

	public begin(): void {
		const { scene } = this;
		// Everybody does their work, until somebody gives them a reason not to.
		const watch = scene.watchOver({
			guards: this.guards(),
			dark: DARK,
			hiding: HIDING,
			alarms: ALARMS,
			gadgets: [WHISTLE, FUSE],
			clothes: OVERALLS,
			crowd: () => peopleAt(STEEL_CROWD, Workspace.GetServerTimeNow()),
			storeys: true,
			ways: WAYS,
			company: COMPANY,
			onLoud: () => this.soundSiren(),
		});
		this.watch = watch;
		scene.furnish(STEEL_THINGS, { clear: STEEL_CLEAR, pipes: this.steam });
		this.crane = new CraneWalk(scene, watch, (at) => {
			this.putCase(at);
			this.go("grab");
		});
		this.go("in");
	}

	/** Whoever is alone here on their very first job meets two of them, and a foreman who would rather watch. */
	private guards(): ReadonlyArray<GuardPlan> {
		const all = [GATEKEEPER, ...INSIDE, FOREMAN, ...DOCK];
		if (!this.scene.tutorial) return all;
		return all
			.filter(({ name }) => !NOT_THE_FIRST_TIME.includes(name))
			.map((each) => (each === FOREMAN ? { ...each, harmless: true } : each));
	}

	public overture(over: () => void): void {
		const { scene } = this;
		const boss = scene.boss()?.model;
		const dee = this.dee?.body();
		if (boss === undefined || dee === undefined) {
			over();
			return;
		}
		const facing = (at: Vector3, way: Vector3) => CFrame.lookAt(at, at.add(way));
		scene.on.cinematics.play(
			"payroll arrival",
			{ player: scene.family.player },
			{
				places: {
					gate: facing(scene.place(GATE), new Vector3(0, 0, 1)),
					cabin: facing(scene.place({ x: -53, z: -138 }, GALLERY), new Vector3(1, 0, 0)),
				},
				cast: { boss, dee },
				words: {},
			},
			over,
		);
	}

	public onStage(): void {
		this.openedAt = this.scene.now();
		const before = this.scene.family.state.deeds.payroll;
		if (before !== undefined) {
			this.scene.say(DEE, AGAIN[before] ?? AGAIN.kept);
			return;
		}
		this.scene.say(
			DEE,
			"I've overalls in the bag if you want to walk in with the shift. Or climb the coal like a goat. I know which I'd pay to see.",
		);
	}

	// ── The line ───────────────────────────────────────────────────────────

	private isUpThere(spot: High, reach: number): boolean {
		const boss = this.scene.boss();
		return boss !== undefined && isAt(this.scene, boss, spot, reach);
	}

	/** The office rings when the Boss has seen where the levers are, or has taken long enough. */
	private watchTheClock(): void {
		if (this.rang || this.openedAt === 0) return;
		const now = this.scene.now();
		const boss = this.scene.boss();
		// On top of the coal one is as high up, and as far from the levers as can be.
		const isUpstairs =
			boss !== undefined && boss.root.Position.Y > GALLERY - 2 && this.scene.spotOf(boss).z < HALL_FROM;
		if (this.galleryAt === undefined && isUpstairs) this.galleryAt = now;
		const due = this.galleryAt !== undefined ? this.galleryAt + BELL_AFTER : this.openedAt + BELL_LATEST;
		if (now < due) return;
		this.rang = true;
		this.level?.SetAttribute("Bell", now);
		if (this.surprise === "foreman") {
			this.scene.say(FOREMAN.name, "That's the bell. Not on the line, not tonight. Tonight I carry it myself.");
			// Whatever the levers say: nothing flies tonight.
			this.landing = "dock";
			this.go("crane");
			this.crane?.begin(this.level!);
			return;
		}
		this.scene.say(FOREMAN.name, "That's the bell. Up she goes, and nobody look up.");
		this.sendCase();
	}

	private putCase(at: Spot): void {
		this.scene.putCase(at, this.car.boot, "the payroll", "steel/pay case");
	}

	// ── The workers' share ─────────────────────────────────────────────────

	/** Whoever walks into the canteen with it has made up their mind. */
	private offerShare(): void {
		const { scene } = this;
		const boss = scene.boss();
		if (this.gave || this.landing === "canteen" || boss === undefined) return;
		if (scene.on.carry.board.carriedBy(boss.setup.id) === undefined) return;
		if (scene.near(scene.spotOf(boss), endOf("canteen"), TABLE_REACH)) this.share();
	}

	private share(): void {
		this.gave = true;
		this.level?.SetAttribute("Feast", this.scene.now());
		this.scene.say("The canteen", "It's raining wages! ...Leave the boss their half, lads. Fair's fair.");
	}

	private shareNow(): Share {
		return this.gave ? "shared" : shareOf(this.landing);
	}

	// ── The pipe ───────────────────────────────────────────────────────────

	private spring(): void {
		this.leaking = true;
		this.scene.say(
			DEE,
			"That pipe by the stairs just let go! Wait for it to breathe in, or find the wheel up there.",
		);
	}

	private valveFor(boss: Body): Chore | undefined {
		if (!this.leaking || !isAt(this.scene, boss, VALVE, VALVE_REACH)) return undefined;
		const shut = () => {
			this.leaking = false;
			this.leak?.shut();
		};
		return { key: "valve", label: "Shut the valve", seconds: 1, done: shut };
	}

	// ── The case on the line ───────────────────────────────────────────────

	private sendCase(): void {
		const { scene } = this;
		const { X, Y, Z } = MAIN_LINE[0];
		const hanging = buildCase(new CFrame(scene.place({ x: X, z: Z }, Y)), true, this.level!);
		this.case = hanging;
		scene.send(hanging, MAIN_LINE, LINE_SPEED, { arrived: () => this.takeBranch() });
	}

	private leverFor(boss: Body): Chore | undefined {
		// Whichever is nearest, so that a thumb does not have to be exact.
		const here = this.scene.spotOf(boss);
		let nearest = LANDINGS[0];
		for (const landing of LANDINGS)
			if (distance(here, LEVERS[landing]) < distance(here, LEVERS[nearest])) nearest = landing;
		if (!isAt(this.scene, boss, LEVERS[nearest], LEVER_REACH) || (this.chosen && this.landing === nearest))
			return undefined;
		return { key: `lever ${nearest}`, label: THROW[nearest], seconds: 0.45, done: () => this.choose(nearest) };
	}

	private choose(landing: Landing): void {
		this.chosen = true;
		this.level?.SetAttribute("Lever", this.scene.now());
		this.landing = landing;
		for (const [each, lever] of this.levers) lever.throw(each === landing);
		if (landing === "canteen")
			this.scene.say(DEE, "The canteen? Half the men in there are owed that money. Boss... that's something.");
		else if (landing === "dock") this.scene.say(DEE, "The dock's quickest. Crane's people think so too.");
		else this.scene.say(DEE, "The coal yard. Nobody goes there who doesn't have to.");
	}

	/** The fork. From here on it only goes one way, whether anybody chose it or not. */
	private takeBranch(): void {
		const { scene, landing } = this;
		scene.send(this.case!, BRANCHES[landing], BRANCH_SPEED, { arrived: () => this.land() });
		if (!this.chosen) scene.say(FOREMAN.name, "Dock, as always. Like a clock.");
		this.go("follow");
		if (this.surprise === "siren") {
			const lookout = this.talents.lookout();
			if (lookout !== undefined)
				scene.say(lookout.setup.name, "He's counting the hooks, Boss. He's getting to ours!");
			this.after(lookout !== undefined ? STOPS_LATER : STOPS_AFTER, () => this.stop());
		}
		if (this.surprise === "steam") this.after(STOPS_AFTER, () => this.spring());
	}

	/** First surprise: somebody has counted the hooks, and pulls the stop. */
	private stop(): void {
		const { scene } = this;
		if (this.case === undefined) return;
		this.resume = scene.pause(this.case);
		if (this.resume === undefined) return;
		scene.say(FOREMAN.name, "Stop the line! STOP THE LINE! That's not my hook!");
		this.raiseAlarm("Crane counted the hooks");
		this.go("stuck");
	}
	private resume: (() => void) | undefined;

	private restart(): void {
		this.resume?.();
		this.resume = undefined;
		this.scene.say(DEE, "There she goes. Run!");
		this.go("follow");
	}

	private isLoud(): boolean {
		return this.watch?.isLoud() === true;
	}

	/** For reasons of the story. People on watch do it themselves as well. */
	private raiseAlarm(why: string): void {
		this.watch?.raise(why);
	}

	private soundSiren(): void {
		this.level?.SetAttribute("Alarm", this.scene.now());
		if (this.beat === "crane") this.crane?.send();
	}

	private land(): void {
		const { scene, landing } = this;
		this.case?.Destroy();
		this.case = undefined;
		this.putCase(endOf(landing));
		if (landing === "dock") {
			scene.say(DOCK[0].name, "That's... hey. HEY! Who are you?");
			this.raiseAlarm("they were waiting for it");
			scene.alert(endOf(landing));
		} else if (landing === "canteen") {
			this.share();
		} else scene.say(DEE, "Soft as a pillow. A dirty, dirty pillow.");
		this.go("grab");
	}

	private hookFor(here: Spot): Chore | undefined {
		if (this.hook?.isReady() !== true || !this.scene.near(here, HOOK.lever, 5)) return undefined;
		return { key: "hook", label: "Send the hook", seconds: 0.3, done: () => this.hook!.send() };
	}

	// ── What the crew is good at ───────────────────────────────────────────

	public pointed(recruit: Body, at: Spot): string | undefined {
		return this.talents.pointed(recruit, at);
	}

	public reordered(recruit: Body): void {
		this.talents.reordered(recruit);
	}

	/** Everybody carries the case there from now on, and whoever is hurt. */
	private bringCar(): void {
		this.car.bringRound(() => {
			const { scene } = this;
			scene.on.carry.moveVan(scene.site, scene.world(this.car.boot));
			this.scene.say("At the dock gate", "Trunk's open, Boss!");
		});
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		super.step();
		this.dee?.step();
		this.watchTheClock();
		this.talents.step(this.isLoud());
		this.hook?.step();
		// The dock only steams while somebody is there to see it.
		if (this.isLoud()) for (const vent of this.steam) vent.step();
		if (this.leaking) this.leak?.step();
	}

	public delivered(): void {
		this.loaded += 1;
		this.go("out");
	}

	public arriving(): Spot | undefined {
		return this.beat === "follow" ? endOf(this.landing) : undefined;
	}

	public units(): number {
		return this.loaded > 0 ? 1 : 0;
	}

	public exit(): Spot {
		return this.car.boot;
	}

	protected putBack(): void {
		const { scene } = this;
		// They think that was the end of it, and go back to what they were doing.
		for (const id of scene.rivals) {
			const body = scene.on.fighters.get(id);
			if (body === undefined || !isUp(body.fighter)) continue;
			scene.on.fighters.recover(id);
		}
		scene.say(DEE, "On your feet, Boss. I told them you were the new fire inspector.");
	}

	private tally(): Tally {
		const how = this.watch?.tally();
		if (how === undefined) return QUIET;
		const { loud, noticed, asleep, knockedOut, shots } = how;
		return { loud, noticed, asleep, beaten: knockedOut, shots };
	}

	public aftermath(): Aftermath {
		const share = this.shareNow();
		return { deed: share, clipping: clippingOf(share, mannerOf(this.tally())) };
	}

	public finale(over: () => void): void {
		const { scene } = this;
		const boss = scene.boss();
		if (boss === undefined) {
			over();
			return;
		}
		const street = this.car.leave([boss, ...scene.crew()]);
		scene.on.cinematics.play(
			"payroll getaway",
			{ player: scene.family.player },
			{
				places: { street },
				cast: { boss: boss.model, car: this.car.model },
				words: {
					last:
						this.shareNow() === "shared"
							? "Forty men in there will swear they never saw you. Best soup of their lives."
							: "Crane's still counting hooks. Drive, before he runs out of fingers.",
				},
			},
			over,
		);
	}
}
