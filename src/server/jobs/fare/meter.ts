/**
 * Last Fare, first run: Mrs. Vega drives round the block and gives one clue to
 * where she will stop. Be there first and see who takes the envelope, or read
 * it afterwards in her rear window. Either way, mark the door.
 */

import {
	BODY_HEIGHT,
	buildCab,
	buildChain,
	buildMarket,
	buildRearWindow,
	CAB_HEIGHT,
	createEnvelope,
	createFigure,
	giveEnvelope,
	lettersFor,
} from "server/jobs/fare/props";
import { Rider } from "server/jobs/fare/ride";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	CAB_START,
	cabRoute,
	curbOf,
	Door,
	doorsOf,
	FARE_ARRIVAL,
	FARE_GIVE_UP,
	FARE_START,
	rearWindow,
	rideAt,
	scoutSpot,
	SIDES,
	STOP_IDS,
	StopId,
	stopPointedAt,
	stopSeenFrom,
} from "shared/jobs/fareLayout";
import {
	cabSpeed,
	COLLECTOR_PACE,
	doorToMark,
	FarePlan,
	FareState,
	GETTING_OUT_SECONDS,
	GOING_IN_SECONDS,
	HANDOFF_SECONDS,
	inTheGlass,
	isHisDoor,
	otherStop,
	planFare,
	SCOUT_LINES,
	SET_OFF,
	SIDE_NAMES,
	STOP_NAMES,
	taskFor,
	WAITS_SECONDS,
} from "shared/jobs/fareRules";
import { Spot } from "shared/world/districtLayout";

const VEGA = "Mrs. Vega, on the radio";
const GLASS_REACH = 8;
/** Long enough to think about the clue before a Driver gives half of it away. */
const DRIVER_WAITS = 4;
/** From the middle of a body to the soles. */
const FEET = 3;
const COLLECTOR_COAT = Color3.fromRGB(150, 44, 40);
const DOORMAN_COAT = Color3.fromRGB(196, 186, 160);

export class MeterJob implements Scenario {
	public readonly start = FARE_START;
	public readonly facing = FARE_ARRIVAL;
	public readonly leave = "Leave with Mrs. Vega";
	public readonly peaceful = true;

	private readonly plan: FarePlan;
	private readonly doors: ReadonlyArray<Door>;
	private readonly rider: Rider;
	private readonly chains = new Map<StopId, Part>();
	private readonly tried = new Set<string>();
	/** Recruits sent to a stop who have not said what is there yet. */
	private readonly scouts = new Map<string, StopId>();
	private level: Instance | undefined;
	private cab: Model | undefined;
	private glass: TextLabel | undefined;
	private collector: Model | undefined;
	private doorman: Model | undefined;
	private phase: FareState["phase"] = "waiting";
	private leavesAt = math.huge;
	private ruledOut = false;
	private watching = false;
	private seen = false;
	/** A recruit saw it and said which door. */
	private told = false;
	private looked = false;

	constructor(private readonly scene: Scene) {
		this.plan = planFare(scene.rng);
		this.doors = doorsOf(this.plan.stop);
		this.rider = new Rider(scene);
	}

	public build(): Instance {
		const { placement } = this.scene;
		this.level = buildMarket(placement);
		this.cab = buildCab(placement, this.level);
		for (const stop of STOP_IDS) this.chains.set(stop, buildChain(stop, placement, this.level));
		return this.level;
	}

	private open(): boolean {
		return this.level?.Parent !== undefined;
	}

	/** Something that happens later, unless the job is over by then. */
	private later(seconds: number, what: () => void): void {
		task.delay(seconds, () => {
			if (this.open()) what();
		});
	}

	public begin(): void {
		const { scene, plan } = this;
		this.leavesAt = scene.now() + WAITS_SECONDS;
		scene.say(VEGA, plan.clue.says);
		if (scene.crew().size() > 0) scene.tell("Point a recruit at a yard's board to send them ahead");
		task.spawn(() => this.callActors());
		this.later(DRIVER_WAITS, () => {
			const driver = scene.crew().find((body) => body.stats.carCalls > 0);
			if (driver === undefined || (this.phase !== "waiting" && this.phase !== "driving")) return;
			scene.say(driver.setup.name, `I know that corner. It's the yard on the ${SIDE_NAMES[plan.stop]}.`);
		});
	}

	/** Yields while the bodies load. Until then, and if they never do, the rear window still tells. */
	private callActors(): void {
		const [ok] = pcall(() => {
			this.collector = createFigure("Collector", COLLECTOR_COAT);
			this.doorman = createFigure("Doorman", DOORMAN_COAT);
		});
		if (!ok || !this.open()) this.dismissActors();
	}

	private dismissActors(): void {
		this.collector?.Destroy();
		this.doorman?.Destroy();
		this.collector = undefined;
		this.doorman = undefined;
	}

	// ── The race ───────────────────────────────────────────────────────────

	public step(): void {
		const { scene } = this;
		const boss = scene.boss();
		if (boss === undefined || !this.open()) return;
		const here = scene.spotOf(boss);
		if (this.phase === "waiting") {
			if (!scene.near(here, FARE_START, SET_OFF) || scene.now() >= this.leavesAt) this.setOff();
		}
		const stop = stopSeenFrom(here);
		this.watching = stop === this.plan.stop;
		if (this.phase === "driving" && stop === otherStop(this.plan.stop) && !this.ruledOut) {
			this.ruledOut = true;
			scene.say("Paper seller", "No cab stops here tonight. Try the other yard, back across the square.");
		}
		if (this.phase === "handoff" && this.watching) this.seen = this.collector !== undefined;
		this.hearScouts();
	}

	private setOff(): void {
		const { scene, cab, plan } = this;
		if (cab === undefined) return;
		this.phase = "driving";
		const route = cabRoute(plan.stop).map(({ x, z }) => new Vector3(x, CAB_HEIGHT, z));
		scene.send(cab, route, cabSpeed(plan.stop), { arrived: () => this.arrive() });
		scene.say(VEGA, "Meter's running! The roofs are quickest. The lane is easier on the knees.");
	}

	private arrive(): void {
		const { scene, plan } = this;
		if (!this.open()) return;
		this.phase = "handoff";
		this.chains.get(plan.stop)?.Destroy();
		scene.say(VEGA, this.watching ? "You're quick! Watch who gets out." : "I'm here, and he's getting out. Hurry!");
		this.stageHandoff();
		this.later(HANDOFF_SECONDS, () => this.handOver());
	}

	// ── The handoff ────────────────────────────────────────────────────────

	private door(): Door {
		return this.doors[this.plan.door];
	}

	/** He gets out, crosses the yard and meets somebody at the door. */
	private stageHandoff(): void {
		const { scene, collector, doorman, level } = this;
		if (collector === undefined || doorman === undefined) return;
		const { x } = curbOf(this.plan.stop);
		const { beside, wall } = this.door();
		const out = SIDES[this.plan.stop];
		const from = new Vector3(x, BODY_HEIGHT, -187.4);
		const to = new Vector3(beside.x + out, BODY_HEIGHT, beside.z);
		const stand = (model: Model, at: Vector3, towards: Vector3) => {
			const place = scene.place({ x: at.X, z: at.Z }, at.Y);
			model.PivotTo(CFrame.lookAt(place, place.add(towards)));
		};
		stand(collector, from, to.sub(from));
		giveEnvelope(createEnvelope(), collector);
		collector.Parent = level;
		stand(doorman, new Vector3(wall.x + out * 1.6, BODY_HEIGHT, wall.z), new Vector3(out, 0, 0));
		doorman.Parent = level;
		this.later(GETTING_OUT_SECONDS, () => scene.send(collector, [from, to], COLLECTOR_PACE));
	}

	private handOver(): void {
		const { scene, collector, doorman } = this;
		const envelope = collector?.FindFirstChild("Envelope") as Part | undefined;
		if (envelope !== undefined && doorman !== undefined) giveEnvelope(envelope, doorman);
		const witness = scene.crew().find((body) => stopSeenFrom(scene.spotOf(body)) === this.plan.stop);
		if (!this.seen && witness !== undefined) {
			this.seen = true;
			this.told = true;
			scene.say(witness.setup.name, `I saw it. He gave an envelope to someone at the ${this.door().name} door.`);
		} else if (this.seen) scene.say(VEGA, "That envelope just changed hands. Which door was it?");
		this.later(GOING_IN_SECONDS, () => this.goIn());
	}

	private goIn(): void {
		const { scene, plan } = this;
		this.dismissActors();
		this.phase = "parked";
		if (this.seen) return;
		this.glass = buildRearWindow(plan.stop, scene.placement, this.level!);
		scene.say(
			VEGA,
			`He's gone in. I'm at the ${STOP_NAMES[plan.stop]}. My rear window caught the sign, so have a look.`,
		);
	}

	// ── What the Boss can do ───────────────────────────────────────────────

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		if (this.rider.busy()) return undefined;
		const feet = boss.root.Position.Y - FEET;
		if (this.phase === "parked") {
			if (!this.seen && !this.looked && this.scene.near(here, rearWindow(this.plan.stop), GLASS_REACH)) {
				return { key: "glass", label: "Look in the rear window", seconds: 0, done: () => this.look() };
			}
			const door = doorToMark(this.plan.stop, here, feet, this.tried);
			if (door !== undefined) {
				const label = `Mark the ${door.name} door`;
				return { key: `mark ${door.name}`, label, seconds: 0.5, done: () => this.mark(door) };
			}
		}
		const ride = rideAt(here, feet);
		if (ride === undefined) return undefined;
		return { key: ride.key, label: ride.label, seconds: 0, done: () => this.rider.start(boss, ride) };
	}

	private look(): void {
		if (this.looked) return;
		this.looked = true;
		const door = this.door();
		if (this.glass !== undefined) {
			this.glass.Text = inTheGlass(door);
			this.glass.TextColor3 = lettersFor(door.paint);
		}
		this.scene.say("In the glass", `A ${door.paint} sign, back to front: ${inTheGlass(door)}.`);
	}

	private mark(door: Door): void {
		const { scene } = this;
		if (this.phase !== "parked" || this.tried.has(door.name)) return;
		if (!isHisDoor(this.plan, door)) {
			this.tried.add(door.name);
			scene.say(VEGA, `Not the ${door.name} door. Nobody's been through there tonight. Try another.`);
			return;
		}
		this.phase = "done";
		scene.say(
			VEGA,
			"That's the one. They booked me by phone and paid in cash, in an envelope. Get in, I'll drive.",
		);
	}

	/** Sent to a stop, a recruit runs there, says what it looks like and keeps watch. */
	public pointed(recruit: Body, at: Spot): string | undefined {
		if (this.phase !== "waiting" && this.phase !== "driving") return undefined;
		const stop = stopPointedAt(at);
		if (stop === undefined) return undefined;
		const { scene } = this;
		this.scouts.set(recruit.setup.id, stop);
		scene.on.crew.goHold(recruit.setup.id, scene.world(scoutSpot(stop)));
		return "I'll run ahead and tell you what's there";
	}

	private hearScouts(): void {
		if (this.scouts.size() === 0) return;
		const { scene } = this;
		for (const body of scene.crew()) {
			const stop = this.scouts.get(body.setup.id);
			if (stop === undefined || stopSeenFrom(scene.spotOf(body)) !== stop) continue;
			this.scouts.delete(body.setup.id);
			scene.say(body.setup.name, SCOUT_LINES[stop]);
		}
	}

	// ── What the screen says ───────────────────────────────────────────────

	public exit(): Spot {
		return this.phase === "done" ? curbOf(this.plan.stop) : FARE_GIVE_UP;
	}

	public units(): number {
		return this.phase === "done" ? 1 : 0;
	}

	public task(): string {
		const { phase, plan, ruledOut, watching, seen, looked } = this;
		return taskFor({ phase, plan, ruledOut, watching, seen, looked });
	}

	/** There is always one, or the screen would point at the car you give up with. */
	public goal(): Goal {
		const { phase, plan } = this;
		const curb = curbOf(plan.stop);
		if (phase === "waiting" || phase === "driving") {
			if (this.watching) return { at: curb, label: "She stops here" };
			if (this.ruledOut) return { at: curb, label: `The ${STOP_NAMES[plan.stop]}` };
			const { cab } = this;
			return { at: (cab !== undefined ? this.scene.whereIs(cab) : undefined) ?? CAB_START, label: "The cab" };
		}
		if (phase === "parked" && this.told) return { at: this.door().beside, label: "That door" };
		if (phase === "parked" && !this.seen && !this.looked)
			return { at: rearWindow(plan.stop), label: "Rear window" };
		return { at: curb, label: "The cab" };
	}

	public close(): void {
		this.rider.stop();
		this.dismissActors();
	}
}
