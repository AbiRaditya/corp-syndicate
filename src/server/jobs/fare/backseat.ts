/**
 * Last Fare, "Backseat Boss": Mrs. Vega drives and the Boss calls the turns.
 * Name the side she remembers, slip away behind a bus, and see which door the
 * collectors use. If the tail sticks, lead it into the wrong yard first.
 */

import { buildCar, CAR_MIDDLE } from "server/jobs/fare/cars";
import {
	buildBus,
	buildFork,
	buildHat,
	buildOpenCab,
	CAB_PIVOT,
	lightFork,
	RIDER_MIDDLE,
} from "server/jobs/fare/backseatProps";
import { BODY_HEIGHT, createFigure, lettersFor } from "server/jobs/fare/props";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildPieces } from "server/jobs/setDressing";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import { distance } from "shared/carry/carryRules";
import {
	acrossBusStreet,
	BACK_STREET,
	BACKSEAT_BLOCKS,
	BACKSEAT_TRIM,
	BUS_CORNER,
	BUS_ROUTE,
	doorsIn,
	FIRST_FORK,
	getOut,
	LAST_FORK,
	lookout,
	MARK_REACH,
	RIDE_START,
	roundToYard,
	STAND,
	TAIL_START,
	tailDrivesOn,
	tailIntoYard,
	tailToBusStreet,
	tailToLastFork,
	theirCar,
	toBusStreet,
	toYard,
	Turn,
	TURNS,
	walkIn,
	YardDoor,
} from "shared/jobs/backseatLayout";
import { rest, studsOf } from "shared/jobs/roads";
import {
	BackseatGame,
	BUS_SPEED,
	BUS_WAITS,
	busLabel,
	BUSES,
	BusView,
	COLLECTOR_WALKS,
	Fork,
	landmarkAt,
	lastForkLine,
	markLabel,
	memoryAt,
	offered,
	planBackseat,
	ROLL_SPEED,
	TAIL_GAP,
	taskFor,
	TO_BUS_SECONDS,
	TO_LAST_SECONDS,
	TO_YARD_SPEED,
	turnLabel,
	viewOf,
} from "shared/jobs/backseatRules";
import { clearTrack } from "shared/jobs/moving";
import { Spot } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");
const VEGA = "Mrs. Vega";
const COLLECTOR_COAT = Color3.fromRGB(186, 48, 42);
const BUS_MIDDLE = 5.2;
/** So one comes by soon after the cab has pulled up. */
const BUS_BEFORE = 3;
const BUS_PAUSE = 5;
/** The tail is a moment behind in everything. */
const TAIL_LAG = 1;
const AT_DOOR_SECONDS = 0.8;

interface Leg {
	readonly route: ReadonlyArray<Spot>;
	readonly speed: number;
	readonly since: number;
}

function raised(route: ReadonlyArray<Spot>, y: number): Array<Vector3> {
	return route.map(({ x, z }) => new Vector3(x, y, z));
}

export class BackseatJob implements Scenario {
	public readonly start = RIDE_START;
	public readonly facing: Spot = { x: 0, z: -1 };
	public readonly leave = "Get back in the cab";
	public readonly peaceful = true;
	private readonly play: BackseatGame;
	private level: Folder | undefined;
	private cab!: Model;
	private tail!: Model;
	private readonly buses = new Array<Model>();
	private readonly arrows = new Map<Fork, Record<Turn, ReadonlyArray<Part>>>();
	private leg: Leg | undefined;
	/** The body in the back seat, or the one that got out. A Boss who comes back has a new one. */
	private known: BasePart | undefined;
	private riding = true;
	private asking = 0;
	private collector: Model | undefined;
	private view: BusView = "coming";
	private way: Spot = STAND;

	constructor(private readonly scene: Scene) {
		this.play = new BackseatGame(planBackseat(scene.rng));
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	public build(): Instance {
		const { scene } = this;
		const { placement } = scene;
		const { plan } = this.play;
		const level = new Instance("Folder");
		level.Name = "NightStreets";
		this.level = level;
		BACKSEAT_BLOCKS.forEach((block, index) => {
			const part = buildBlock(block, placement, level);
			if (block.look !== "brick") return;
			part.Color = index % 2 === 0 ? Color3.fromRGB(112, 62, 60) : Color3.fromRGB(104, 88, 86);
		});
		buildPieces(BACKSEAT_TRIM, placement, level);
		const signsAt = (fork: Fork): Record<Turn, string> => ({
			left: landmarkAt(plan, fork, "left").sign,
			right: landmarkAt(plan, fork, "right").sign,
		});
		this.arrows.set("first", buildFork(scene.place({ x: -50, z: -61 }, 6), 8, signsAt("first"), level));
		this.arrows.set("last", buildFork(scene.place({ x: 30, z: -171 }, 6), 11, signsAt("last"), level));
		for (const yard of TURNS) {
			const facing = new Vector3(yard === "left" ? 1 : -1, 0, 0);
			for (const { name, paint, wall } of doorsIn(yard)) {
				const at = scene.place({ x: wall.x + facing.X * 0.5, z: wall.z }, 11);
				buildSign(name, at, facing, 9, level).TextColor3 = lettersFor(paint);
			}
		}
		const north: Spot = { x: 0, z: -1 };
		const grey = Color3.fromRGB(126, 130, 138);
		const black = Color3.fromRGB(30, 30, 36);
		this.cab = buildOpenCab(scene.place(RIDE_START, CAB_PIVOT), level);
		this.tail = buildCar("Tail", grey, scene.place(TAIL_START, CAR_MIDDLE), north, { lights: true }, level);
		const theirs = scene.place(theirCar(plan.last.turn), CAR_MIDDLE);
		buildCar("TheirCar", black, theirs, { x: 1, z: 0 }, { stripe: COLLECTOR_COAT }, level);
		for (let i = 0; i < BUSES; i++) this.buses.push(buildBus(scene.place(BUS_ROUTE[0], BUS_MIDDLE), level));
		level.Parent = Workspace;
		return level;
	}

	public begin(): void {
		const { scene, play } = this;
		scene.say(VEGA, `I drove them on Tuesday, and I remember it in pieces. ${memoryAt(play.plan, "first").says}`);
		this.asking = scene.now();
		this.drive([RIDE_START, FIRST_FORK], ROLL_SPEED);
		scene.crew().forEach((body, index) => {
			const at = scene.world(lookout(TURNS[index] ?? "right"));
			scene.on.crew.station(body.setup.id, at, { ...at, floor: 0 }, false);
		});
		if (scene.crew().size() > 0) scene.tell("Your crew went ahead to watch the yards");
		task.spawn(() => this.callCollector());
	}

	/** Yields while his body loads. */
	private callCollector(): void {
		const collector = createFigure("Collector", COLLECTOR_COAT);
		if (this.open()) this.collector = collector;
		else collector.Destroy();
	}

	private open(): boolean {
		return this.level?.Parent !== undefined;
	}

	/** Also for anything that sets off when something else arrives: routes are never added while they are being walked. */
	private later(seconds: number, what: () => void): void {
		task.delay(seconds, () => {
			if (this.open()) what();
		});
	}

	// ── The cab, and who is in it ──────────────────────────────────────────

	private drive(route: ReadonlyArray<Spot>, speed: number, arrived?: () => void): void {
		const { scene } = this;
		this.leg = { route, speed, since: scene.now() };
		scene.send(this.cab, raised(route, CAB_PIVOT), speed, {
			arrived: arrived !== undefined ? () => this.later(0, arrived) : undefined,
		});
		this.sitDown();
	}

	/** The Boss follows the same route at the same time, so every screen draws both in the same place. */
	private sitDown(): void {
		const { scene, leg } = this;
		const boss = scene.boss();
		if (boss === undefined || leg === undefined) return;
		boss.root.Anchored = true;
		// No jumping or stepping aside in a moving car.
		scene.on.fighters.root(boss.setup.id, true);
		this.known = boss.root;
		const left = rest(leg.route, (scene.now() - leg.since) * leg.speed);
		scene.send(boss.model, raised(left, RIDER_MIDDLE), leg.speed);
	}

	private release(boss: Body): void {
		boss.root.Anchored = false;
		boss.humanoid.Sit = false;
		this.scene.on.fighters.root(boss.setup.id, false);
	}

	private stepOut(): void {
		const { scene } = this;
		const boss = scene.boss();
		this.riding = false;
		if (this.play.phase !== "done") this.way = BACK_STREET;
		if (boss === undefined) return;
		scene.halt(boss.model);
		// Otherwise every screen would go on holding them in the seat.
		clearTrack(boss.model);
		this.known = boss.root;
		this.release(boss);
		const yard = this.play.plan.last.turn;
		const facing = new Vector3(yard === "left" ? -1 : 1, 0, 0);
		scene.on.fighters.place(boss.setup.id, scene.world(getOut(yard, this.play.round)), 0, facing);
	}

	/** Where the cab is now, so a turn can be called while it still rolls. */
	private cabNow(): Spot {
		const { leg, scene } = this;
		return leg !== undefined ? rest(leg.route, (scene.now() - leg.since) * leg.speed)[0] : RIDE_START;
	}

	private follow(route: ReadonlyArray<Spot>, seconds: number, arrived?: () => void): void {
		this.scene.send(this.tail, raised(route, CAR_MIDDLE), studsOf(route) / seconds, {
			arrived: arrived !== undefined ? () => this.later(0, arrived) : undefined,
		});
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { play, scene } = this;
		if (play.phase === "first" || play.phase === "last") {
			const turn = offered(scene.now() - this.asking);
			const first = play.phase === "first";
			const done = () => (first ? this.turnFirst(turn) : this.turnLast(turn));
			return { key: `turn ${turn}`, label: turnLabel(turn), seconds: 0, done };
		}
		if (play.phase === "bus" && this.view !== "crossing") {
			return { key: "bus", label: busLabel(this.view), seconds: 0, done: () => this.turnAtBus() };
		}
		if (play.phase !== "mark") return undefined;
		let best: YardDoor | undefined;
		for (const door of doorsIn(play.plan.last.turn)) {
			const gap = distance(here, door.beside);
			if (play.tried.has(door.name) || gap > MARK_REACH) continue;
			if (best === undefined || gap < distance(here, best.beside)) best = door;
		}
		if (best === undefined) return undefined;
		const { name } = best;
		return { key: `mark ${name}`, label: markLabel(name), seconds: 0.5, done: () => this.mark(name) };
	}

	// ── The three forks ────────────────────────────────────────────────────

	private turnFirst(turn: Turn): void {
		const { play, scene } = this;
		if (!play.turnFirst(turn)) return;
		const pace = play.caught ? "caught" : "ahead";
		const route = toBusStreet(this.cabNow(), turn);
		const seconds = TO_BUS_SECONDS[pace];
		this.drive(route, studsOf(route) / seconds, () => this.atBusStreet());
		this.follow(tailToBusStreet(turn, TAIL_GAP[pace]), seconds + TAIL_LAG);
		if (play.caught) {
			scene.say(VEGA, "This isn't it. Cobbles! And there's a grey car behind us, catching up.");
		} else scene.say(VEGA, "That's the one! Don't look now, but a grey car just pulled out behind us.");
		this.later(math.max(0, seconds - BUS_BEFORE), () => this.startBuses());
	}

	/** One after the other, round and round, for as long as the cab waits at the corner. */
	private startBuses(): void {
		const lap = studsOf(BUS_ROUTE) / BUS_SPEED;
		this.buses.forEach((bus, index) => this.later((lap / BUSES) * index, () => this.runBus(bus)));
	}

	private runBus(bus: Model): void {
		const { phase } = this.play;
		if (phase !== "to bus" && phase !== "bus") return;
		this.scene.send(bus, raised(BUS_ROUTE, BUS_MIDDLE), BUS_SPEED, {
			arrived: () => this.later(0, () => this.runBus(bus)),
		});
	}

	/** The next one brakes for whoever is turning. */
	private holdBuses(brief: boolean): void {
		const { scene } = this;
		for (const bus of this.buses) {
			const at = scene.whereIs(bus);
			if (at === undefined || at.x <= BUS_WAITS) continue;
			const stop = { x: BUS_WAITS, z: at.z };
			scene.send(bus, raised([at, stop], BUS_MIDDLE), BUS_SPEED);
			if (!brief) continue;
			this.later(BUS_PAUSE, () => scene.send(bus, raised([stop, BUS_ROUTE[1]], BUS_MIDDLE), BUS_SPEED));
		}
	}

	private atBusStreet(): void {
		this.play.arrive();
		this.scene.say(VEGA, "We turn left here. When a bus goes by, tuck in right behind it and he'll never see us.");
	}

	private turnAtBus(): void {
		const { play, scene } = this;
		if (!play.turnAtBus(this.view)) return;
		this.holdBuses(!play.tailed);
		const route = acrossBusStreet();
		const gap = TAIL_GAP[play.caught ? "caught" : "ahead"];
		this.drive(route, studsOf(route) / TO_LAST_SECONDS, () => this.atLastFork());
		if (play.tailed) {
			this.follow(tailToLastFork(gap), TO_LAST_SECONDS + TAIL_LAG);
			scene.say(VEGA, "He saw that. He's coming after us!");
			return;
		}
		this.follow(tailDrivesOn(gap), 6, () => this.tail.Destroy());
		scene.say(VEGA, "Ha! Look at him, straight on behind the bus. We've lost him.");
	}

	private atLastFork(): void {
		const { play, scene } = this;
		play.arrive();
		this.asking = scene.now();
		scene.say(VEGA, lastForkLine(play.plan, play.tailed));
		scene.crew().forEach((body, index) => {
			const yard = TURNS[index] ?? "right";
			const here = yard === play.plan.last.turn;
			scene.say(body.setup.name, here ? `Their black car's in the ${yard} yard.` : `Nobody in the ${yard} yard.`);
		});
	}

	private turnLast(turn: Turn): void {
		const { play, scene } = this;
		const { tailed, plan } = play;
		if (!play.turnLast(turn)) return;
		const yard = plan.last.turn;
		const from = this.cabNow();
		const route = play.round ? roundToYard(from, yard) : toYard(from, yard);
		const seconds = studsOf(route) / TO_YARD_SPEED;
		this.drive(route, TO_YARD_SPEED, () => this.atYard());
		if (tailed) {
			const after = tailIntoYard(turn, play.round);
			this.follow(after, studsOf(after) / TO_YARD_SPEED + TAIL_LAG);
		}
		if (play.round && tailed) scene.say(VEGA, "In one side and out round the back. He's stuck in there!");
		else if (play.round) scene.say(VEGA, "Nobody here. It must be the other yard. Round the back we go!");
		else if (tailed) scene.say(VEGA, "He's still on us, and they've seen him! They're running for a door!");
		else scene.say(VEGA, "That's it, there's their car. Watch him!");
		if (play.inTime) this.later(math.max(0, seconds - 1), () => this.showCollector());
		else {
			const { beside } = doorsIn(yard)[plan.door];
			buildHat(scene.place(beside), this.level!);
		}
	}

	// ── The yard ───────────────────────────────────────────────────────────

	private showCollector(): void {
		const { collector, scene, play, level } = this;
		if (collector === undefined || level === undefined) return;
		const route = walkIn(play.plan.last.turn, play.plan.door);
		const from = scene.place(route[0], BODY_HEIGHT);
		collector.PivotTo(CFrame.lookAt(from, scene.place(route[1], BODY_HEIGHT)));
		collector.Parent = level;
		scene.send(collector, raised(route, BODY_HEIGHT), COLLECTOR_WALKS, {
			arrived: () => this.later(AT_DOOR_SECONDS, () => this.dismiss()),
		});
	}

	private dismiss(): void {
		this.collector?.Destroy();
		this.collector = undefined;
	}

	private atYard(): void {
		const { play, scene } = this;
		play.arrive();
		this.stepOut();
		if (play.inTime) scene.say(VEGA, "Out you get. See which door he takes, and mark it.");
		else scene.say(VEGA, "They're in already. But somebody left in a hurry. Isn't that a hat on the step?");
	}

	private mark(name: string): void {
		const { play, scene } = this;
		const result = play.mark(name);
		if (result === "wrong") scene.say(VEGA, `Not ${name}. It's bolted from outside. Try another.`);
		if (result !== "right") return;
		this.way = getOut(play.plan.last.turn, play.round);
		scene.say(VEGA, "That's the door. They paid me in cash, out of an envelope. Get in, I'll take you home.");
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const { scene, play } = this;
		if (!this.open()) return;
		const boss = scene.boss();
		if (boss !== undefined) {
			// Somebody who dropped out and came back stands at the cab stand until now.
			if (this.known !== boss.root) {
				if (this.riding) this.sitDown();
				else this.stepOut();
			}
			if (this.riding && !boss.humanoid.Sit) boss.humanoid.Sit = true;
		}
		const at = new Array<number>();
		for (const bus of this.buses) {
			const where = scene.whereIs(bus);
			if (where !== undefined) at.push(where.x);
		}
		this.view = viewOf(at, play.caught);
		const { phase } = play;
		for (const [fork, arrows] of this.arrows) {
			lightFork(arrows, phase === fork ? offered(scene.now() - this.asking) : undefined);
		}
	}

	public pointed(): string | undefined {
		return this.riding ? "I'm in the yard, keeping watch" : undefined;
	}

	public exit(): Spot {
		return this.way;
	}

	public units(): number {
		return this.play.phase === "done" ? 1 : 0;
	}

	public task(): string {
		return taskFor(this.play, this.view);
	}

	public goal(): Goal {
		const { phase, plan } = this.play;
		if (phase === "first") return { at: { x: FIRST_FORK.x, z: -60 }, label: "Left or right?" };
		if (phase === "to bus" || phase === "bus")
			return { at: { x: LAST_FORK.x, z: BUS_CORNER.z - 12 }, label: "Turn here" };
		if (phase === "to last" || phase === "last")
			return { at: { x: LAST_FORK.x, z: -170 }, label: "Left or right?" };
		if (phase === "done") return { at: this.way, label: "The cab" };
		return { at: doorsIn(plan.last.turn)[1].beside, label: "The doors" };
	}

	public close(): void {
		this.dismiss();
		const boss = this.scene.boss();
		if (boss === undefined || !this.riding) return;
		clearTrack(boss.model);
		this.release(boss);
	}
}
