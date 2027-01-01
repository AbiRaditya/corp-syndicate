/**
 * Payroll Run. In by the gate with the night shift or over the coal, up to the
 * switch cabin, and there one of three levers: the case can go to the dock,
 * where the foreman's people wait for it, to the quiet coal yard, or to the
 * canteen, where it belongs.
 */

import { Comeback, Goal, Scene } from "server/jobs/scene";
import { Beat, StagedJob } from "server/jobs/staged";
import { Actor } from "server/jobs/tuesday/actor";
import { Hook, Steam } from "server/places/hazards";
import { raise } from "server/places/raise";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Guard } from "server/watch/Guard";
import { Watch } from "server/watch/Watch";
import { buildLowLever, lightSwitch } from "server/world/JobProps";
import { distance } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { Aftermath, mannerOf, QUIET, Tally } from "shared/jobs/deeds";
import {
	ALARMS,
	BELL_AFTER,
	BELL_LATEST,
	BRANCH_SPEED,
	clippingOf,
	CRANE_WALK,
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
	OVER_THE_RAILING,
	OVERALLS,
	Share,
	shareOf,
	Surprise,
	SURPRISES,
	VALVE,
	VENTS,
	WHISTLE,
} from "shared/jobs/payroll";
import { peopleAt } from "shared/places/crowd";
import { CROWD_ATTRIBUTE, CROWD_TAG } from "shared/places/crowds";
import { High } from "shared/places/place";
import {
	BRANCHES,
	CAR_BOOT,
	GALLERY,
	Landing,
	LEVERS,
	MAIN_LINE,
	START,
	STEEL_CROWD,
	STEELWORKS,
	TOWARDS,
} from "shared/places/steelworks";
import { STEEL_PIECES } from "shared/places/steelworksPieces";
import { Spot } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");

type Stage = "in" | "up" | "lever" | "crane" | "follow" | "stuck" | "grab" | "out";

const LANDINGS: ReadonlyArray<Landing> = ["dock", "canteen", "coal"];
const SIGNS: Record<Landing, string> = { dock: "DOCK", canteen: "CANTEEN", coal: "COAL" };
const THROW: Record<Landing, string> = {
	dock: "Send it to the dock",
	canteen: "Send it to the canteen",
	coal: "Send it to the coal yard",
};
const DEE = "Dee, night foreman";
const INSIDE_FROM = -37;
const GATE: Spot = { x: -23, z: -29 };
/** Turns the line on again after somebody has pulled the stop. */
const BREAKER: Spot = { x: -38, z: -175 };
const BREAKER_REACH = 9;
const LEVER_REACH = 5;
const VALVE_REACH = 6;
/** Crane looks round when somebody is this close. */
const CRANE_NOTICES = 9;
/** Bringing the case this near to the tables is as good as an invitation. */
const TABLE_REACH = 9;
const LEAK_EVERY = 0.9;
const CRANE_PACE = 9;
const CRANE_FORGETS = 9;
/** Longer than he waits anywhere. */
const STANDS_BY = 30;
const BACK_AT_THE_GATE: Comeback = { at: { x: -23, z: -50 }, facing: { x: 0, z: -1 } };
/** The line stops when the case is this far along its branch. */
const STOPS_AFTER = 1.6;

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
	private readonly levers = new Map<Landing, Model>();
	private readonly steam = new Array<Steam>();
	private hook: Hook | undefined;
	private dee: Actor | undefined;
	private case: BasePart | undefined;
	private landing: Landing = "dock";
	private chosen = false;
	private rang = false;
	private galleryAt: number | undefined;
	private openedAt = 0;
	private loaded = 0;
	private watch: Watch | undefined;
	private sentCraneAt = 0;
	private leak: Steam | undefined;
	private leaking = false;
	private held: BasePart | undefined;
	private leg = 0;
	private legUntil: number | undefined;
	private gave = false;

	constructor(scene: Scene) {
		super(scene, STEELWORKS);
		this.surprise = SURPRISES[scene.twist % SURPRISES.size()];
	}

	protected readonly beats: Record<Stage, Beat> = {
		in: {
			task: "Get in: with the shift, or over the coal",
			goal: { at: GATE, label: "Main gate" },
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
			task: "Crane has the case himself. Stop him before his car",
			goal: () => this.craneGoal(),
			step: () => this.followCrane(),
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
					? { key: "breaker", label: "Throw the breaker", seconds: 1.1, done: () => this.restart() }
					: undefined,
		},
		grab: {
			task: "Get the case to the car",
			chores: (boss, here) => this.hookFor(here) ?? this.valveFor(boss),
			step: () => this.offerShare(),
		},
		out: { task: "Get in and drive off", goal: { at: CAR_BOOT, label: "Car" } },
	};

	// ── Setting it up ──────────────────────────────────────────────────────

	protected raise(): Instance {
		const { scene } = this;
		const level = raise(STEELWORKS, STEEL_PIECES, scene.placement);
		level.SetAttribute(CROWD_ATTRIBUTE, "steelworks");
		level.SetAttribute("Origin", scene.place({ x: 0, z: 0 }));
		level.AddTag(CROWD_TAG);
		for (const landing of LANDINGS) {
			const { x, y = 0, z } = LEVERS[landing];
			this.levers.set(landing, buildLowLever(SIGNS[landing], scene.place({ x, z }, y), level));
		}
		VENTS.forEach((vent, index) => this.steam.push(new Steam(scene, vent, level, 5.5, 4 + index * 2.2)));
		this.leak = new Steam(scene, LEAK, level, LEAK_EVERY, 0);
		this.hook = new Hook(scene, HOOK.from, HOOK.to, level);
		this.dee = new Actor(
			scene,
			{ name: "Dee", jacket: Color3.fromRGB(70, 74, 82), hat: Color3.fromRGB(58, 52, 48), pockets: false },
			level,
			{ x: START.x + 7, z: START.z + 2 },
			{ x: -1, z: 0 },
		);
		return level;
	}

	public begin(): void {
		const { scene } = this;
		// Everybody does their work, until somebody gives them a reason not to.
		this.watch = scene.watchOver({
			guards: [GATEKEEPER, ...INSIDE, FOREMAN, ...DOCK],
			dark: DARK,
			hiding: HIDING,
			alarms: ALARMS,
			gadgets: [WHISTLE, FUSE],
			clothes: OVERALLS,
			crowd: () => peopleAt(STEEL_CROWD, Workspace.GetServerTimeNow()),
			storeys: true,
			onLoud: () => this.soundSiren(),
		});
		this.go("in");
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
		this.scene.say(
			DEE,
			"I've overalls in the bag if you want to walk in with the shift. Or climb the coal like a goat. I know which I'd pay to see.",
		);
	}

	// ── The line ───────────────────────────────────────────────────────────

	private isUpThere(spot: High, reach: number): boolean {
		const boss = this.scene.boss();
		return boss !== undefined && this.isAt(boss, spot, reach);
	}

	private isAt(body: Body, spot: High, reach: number): boolean {
		const floor = spot.y ?? 0;
		return this.scene.near(this.scene.spotOf(body), spot, reach) && math.abs(body.root.Position.Y - 3 - floor) < 5;
	}

	/** The office rings when the Boss has seen where the levers are, or has taken long enough. */
	private watchTheClock(): void {
		if (this.rang || this.openedAt === 0) return;
		const now = this.scene.now();
		const boss = this.scene.boss();
		if (this.galleryAt === undefined && boss !== undefined && boss.root.Position.Y > GALLERY - 2)
			this.galleryAt = now;
		const due = this.galleryAt !== undefined ? this.galleryAt + BELL_AFTER : this.openedAt + BELL_LATEST;
		if (now < due) return;
		this.rang = true;
		if (this.surprise === "foreman") {
			this.scene.say(FOREMAN.name, "That's the bell. Not on the line, not tonight. Tonight I carry it myself.");
			this.giveCase();
			this.go("crane");
			return;
		}
		this.scene.say(FOREMAN.name, "That's the bell. Up she goes, and nobody look up.");
		this.sendCase();
	}

	// ── Crane carries it himself ───────────────────────────────────────────

	private foreman(): Guard | undefined {
		return this.watch?.guards.find(({ plan }) => plan === FOREMAN);
	}

	private crane(): Body | undefined {
		return this.foreman()?.body();
	}

	private craneGoal(): Goal | undefined {
		const crane = this.crane();
		if (crane === undefined) return undefined;
		const height = math.max(0, crane.root.Position.Y - 3);
		return { at: this.scene.spotOf(crane), label: "Foreman Crane", height };
	}

	private giveCase(): void {
		const hand = this.crane()?.model.FindFirstChild("RightHand");
		if (hand === undefined || !hand.IsA("BasePart")) return;
		const part = this.makeCase(hand.CFrame.mul(new CFrame(0, -1.4, 0)));
		part.Anchored = false;
		part.Massless = true;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = hand;
		weld.Part1 = part;
		weld.Parent = part;
		this.held = part;
		this.sendCrane();
	}

	private sendCrane(): void {
		const guard = this.foreman();
		if (guard === undefined) return;
		const at = this.scene.world(CRANE_WALK[this.leg].at);
		this.sentCraneAt = this.scene.now();
		if (this.isLoud()) this.scene.on.crew.repost(guard.id, { ...at, floor: 0 });
		else guard.run([{ to: { ...at, y: 0 }, pace: CRANE_PACE, seconds: STANDS_BY }]);
	}

	private followCrane(): void {
		const { scene } = this;
		const crane = this.crane();
		if (crane === undefined || !isUp(crane.fighter)) {
			const upstairs = crane !== undefined && crane.root.Position.Y > GALLERY / 2;
			if (upstairs) scene.say(FOREMAN.name, "My case! It went over the railing!");
			this.dropCase(crane === undefined || upstairs ? OVER_THE_RAILING : scene.spotOf(crane));
			return;
		}
		const here = scene.spotOf(crane);
		const boss = scene.boss();
		if (
			!this.isLoud() &&
			boss !== undefined &&
			boss.root.Position.sub(crane.root.Position).Magnitude < CRANE_NOTICES
		) {
			scene.say(FOREMAN.name, "Hey! Hands off my... off the company's case!");
			this.raiseAlarm("Crane holds on to his case");
		}
		const { at, waits } = CRANE_WALK[this.leg];
		if (!scene.near(here, at, 4) || crane.root.Position.Y > GALLERY / 2) {
			// A noise, or somebody in his way, and he has forgotten where he was going.
			const lost = scene.now() - this.sentCraneAt > CRANE_FORGETS;
			if (lost && (this.isLoud() || this.foreman()?.isFree() === true)) this.sendCrane();
			return;
		}
		if (this.leg === CRANE_WALK.size() - 1) {
			scene.say(FOREMAN.name, "In the trunk. Nobody touches my car.");
			this.raiseAlarm("Crane wants his car watched");
			this.dropCase(at);
			return;
		}
		const now = scene.now();
		this.legUntil ??= now + waits;
		if (now < this.legUntil) return;
		this.legUntil = undefined;
		this.leg += 1;
		this.sendCrane();
	}

	private dropCase(at: Spot): void {
		this.held?.Destroy();
		this.held = undefined;
		this.scene.putCase(at, CAR_BOOT, "the payroll");
		this.go("grab");
	}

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
		if (!this.leaking || !this.isAt(boss, VALVE, VALVE_REACH)) return undefined;
		const shut = () => {
			this.leaking = false;
			this.leak?.shut();
		};
		return { key: "valve", label: "Shut the valve", seconds: 1, done: shut };
	}

	// ── The case on the line ───────────────────────────────────────────────

	private makeCase(at: CFrame): BasePart {
		const part = new Instance("Part");
		part.Name = "PayCase";
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.Size = new Vector3(3.2, 2.2, 1.4);
		part.Color = Color3.fromRGB(104, 60, 38);
		part.CFrame = at;
		part.Parent = this.level;
		return part;
	}

	private sendCase(): void {
		const { scene } = this;
		const { X, Y, Z } = MAIN_LINE[0];
		const part = this.makeCase(new CFrame(scene.place({ x: X, z: Z }, Y)));
		part.SetAttribute("Hanging", true);
		this.case = part;
		scene.send(part, MAIN_LINE, LINE_SPEED, { arrived: () => this.takeBranch() });
	}

	private leverFor(boss: Body): Chore | undefined {
		if (this.case !== undefined && this.beat !== "lever") return undefined;
		// Whichever is nearest, so that a thumb does not have to be exact.
		const here = this.scene.spotOf(boss);
		let nearest = LANDINGS[0];
		for (const landing of LANDINGS)
			if (distance(here, LEVERS[landing]) < distance(here, LEVERS[nearest])) nearest = landing;
		if (!this.isAt(boss, LEVERS[nearest], LEVER_REACH) || (this.chosen && this.landing === nearest))
			return undefined;
		return { key: `lever ${nearest}`, label: THROW[nearest], seconds: 0.45, done: () => this.choose(nearest) };
	}

	private choose(landing: Landing): void {
		this.chosen = true;
		this.landing = landing;
		for (const [each, model] of this.levers) lightSwitch(model, each === landing);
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
		if (this.surprise === "siren") this.after(STOPS_AFTER, () => this.stop());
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
		if (this.beat === "crane") this.sendCrane();
	}

	private land(): void {
		const { scene, landing } = this;
		this.case?.Destroy();
		this.case = undefined;
		scene.putCase(endOf(landing), CAR_BOOT, "the payroll");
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

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		super.step();
		this.dee?.step();
		this.watchTheClock();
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
		return CAR_BOOT;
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
		const boss = scene.boss()?.model;
		if (boss === undefined) {
			over();
			return;
		}
		const car = scene.place(CAR_BOOT);
		scene.on.cinematics.play(
			"payroll getaway",
			{ player: scene.family.player },
			{
				places: { car: CFrame.lookAt(car, car.add(new Vector3(-1, 0, 0))) },
				cast: { boss },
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
