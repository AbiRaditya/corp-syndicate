/**
 * The Night Whistle, first run: ride the running board of the clerk's car and
 * throw the switches ahead of it. The fast line runs past a patrol's lamp, the
 * branch has a wagon to hide behind, and every line ends at the lit platform.
 */

import { Agenda } from "server/jobs/later";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import {
	addSpot,
	buildBook,
	buildGlow,
	buildPlatformLamps,
	buildRolling,
	buildStation,
	CLERK_COAT,
	PATROL_COAT,
	putAboard,
	showGlow,
	standFigure,
} from "server/jobs/whistle/props";
import { Runner } from "server/jobs/whistle/runner";
import { bringCrew, FEET, leaveCrew, Seat } from "server/jobs/whistle/seat";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildSwitch, lightSwitch } from "server/world/JobProps";
import { SHUTTER_SECONDS } from "shared/config/balance";
import { CarOffer, Gaze, gazeAt, inLamplight, Journey, planPoints, WAGON_SPEED } from "shared/jobs/pointsRules";
import {
	BOARDING,
	BOARDING_REACH,
	BRANCH,
	DOCK_X,
	FAST,
	LINE_BLOCKS,
	LINE_FACING,
	LINE_ONE_Z,
	LINE_START,
	LINE_TWO_Z,
	LOOKED_AT,
	PATROL,
	PLATFORM,
	PLATFORM_CREW,
	PLATFORM_EXIT,
	PLATFORM_TOP,
	RAIL_CAR,
	RAIL_GIVE_UP,
	TO_ONE,
	TO_TWO,
	WAGON_FROM,
	WAGON_TO,
} from "shared/jobs/railLayout";
import { LINE_BOARDS, LINE_SCENERY, onPlan, railcarPieces, SWITCH_STANDS, wagonPieces } from "shared/jobs/railScenery";
import { between } from "shared/jobs/route";
import { lengthOf } from "shared/jobs/track";
import { Spot } from "shared/world/districtLayout";

const CLERK = "The freight clerk";
/** From the middle of the car to whoever stands on its running board, and to the clerk. */
const BOARD_SPOT = new CFrame(4.9, 2.2 + FEET, 0);
const CLERK_SPOT = new CFrame(-0.8, 2.9 + FEET, -2.4);
/** How much of the way past a switch glows. */
const GLOW_STUDS = 26;
const EAST = new Vector3(1, 0, 0);
const WEST = new Vector3(-1, 0, 0);
const GAZE_LOOKS: Record<Gaze, { readonly color: Color3; readonly transparency: number }> = {
	looking: { color: Color3.fromRGB(255, 52, 48), transparency: 0.35 },
	turning: { color: Color3.fromRGB(255, 176, 60), transparency: 0.5 },
	away: { color: Color3.fromRGB(90, 96, 90), transparency: 0.85 },
};

export class PointsJob implements Scenario {
	public readonly start = LINE_START;
	public readonly facing = LINE_FACING;
	public readonly leave = "Take the freight book";
	public readonly peaceful = true;

	private readonly trip: Journey;
	private readonly agenda: Agenda;
	private level!: Folder;
	private car!: Model;
	private runner!: Runner;
	private seat!: Seat;
	private clerkSpot!: Part;
	private wagon!: Model;
	private beam!: Part;
	private lantern!: Part;
	private readonly glows = new Map<string, ReadonlyArray<Part>>();
	private readonly stands = new Array<Model>();
	private startedAt = 0;

	constructor(private readonly scene: Scene) {
		this.trip = new Journey(planPoints(scene.rng));
		this.agenda = new Agenda(scene);
	}

	public build(): Instance {
		const { scene, trip } = this;
		const level = buildStation(scene.placement, LINE_BLOCKS, LINE_SCENERY, LINE_BOARDS, RAIL_CAR);
		this.level = level;
		const origin = scene.place({ x: 0, z: 0 });
		const way = trip.way();
		this.car = buildRolling("ClerksCar", railcarPieces(), origin.add(way[0]), EAST, level);
		this.runner = new Runner(scene, this.car, way, 0);
		this.seat = new Seat(scene, addSpot(this.car, "BoardSpot", BOARD_SPOT));
		this.clerkSpot = addSpot(this.car, "ClerkSpot", CLERK_SPOT);
		this.wagon = buildRolling(
			"EmptyWagon",
			wagonPieces("canvas", 11),
			scene.place(WAGON_FROM),
			new Vector3(0, 0, -1),
			level,
		);

		for (const [name, piece] of [
			["fast", FAST],
			["branch", BRANCH],
			["one", TO_ONE],
			["two", TO_TWO],
		] as const) {
			this.glows.set(name, buildGlow(between(piece, 1, GLOW_STUDS), origin, level));
		}
		SWITCH_STANDS.forEach((stand, index) => {
			this.stands.push(buildSwitch(`SWITCH ${index + 1}`, scene.place(stand), level));
		});
		const { lit } = trip.plan;
		buildPlatformLamps(origin, PLATFORM.z1 - 1.4, lit === "one", level);
		buildPlatformLamps(origin, PLATFORM.z0 + 1.4, lit === "two", level);
		// The same lamp on the plan across from the start.
		const mark = origin.add(onPlan({ x: DOCK_X, z: lit === "one" ? LINE_ONE_Z : LINE_TWO_Z }));
		const glow = { color: GAZE_LOOKS.turning.color, material: Enum.Material.Neon };
		box("PlanLamp", new Vector3(2.4, 1.2, 0.5), mark, glow, level);

		const ground = scene.place({ x: (LOOKED_AT.x0 + PATROL.x) / 2, z: PATROL.z }, 0.9);
		const size = new Vector3(PATROL.x - LOOKED_AT.x0, 0.12, LOOKED_AT.z1 - LOOKED_AT.z0);
		this.beam = box(
			"PatrolBeam",
			size,
			ground,
			{ color: GAZE_LOOKS.away.color, material: Enum.Material.Neon },
			level,
		);
		const lamp = scene.place({ x: PATROL.x - 3, z: PATROL.z }, 5);
		this.lantern = box("PatrolLamp", new Vector3(1.6, 2.2, 1.6), lamp, glow, level);
		this.showSwitches();
		return level;
	}

	public begin(): void {
		const { scene, trip } = this;
		this.startedAt = scene.now();
		scene.say(
			CLERK,
			`Hop on beside me. I show nobody that book in the dark. The lamp is on line ${trip.plan.lit}.`,
		);
		task.spawn(() => putAboard(this.car, this.clerkSpot, "Freight clerk", CLERK_COAT));
		for (const dz of [-3, 3]) {
			const at = scene.place({ x: PATROL.x, z: PATROL.z + dz }, FEET + 0.5);
			task.spawn(() => standFigure("Patrol", PATROL_COAT, at, WEST, this.level));
		}
		// Whoever knows switches sets the far one while everyone is still climbing on.
		const fixer = scene.crew().find((body) => body.stats.shutterSeconds < SHUTTER_SECONDS);
		if (fixer === undefined || trip.last === trip.plan.lit) return;
		this.agenda.after(3, () => {
			if (trip.seen || trip.last === trip.plan.lit) return;
			trip.last = trip.plan.lit;
			this.runner.reroute(trip.way());
			this.showSwitches();
			scene.say(fixer.setup.name, "I've set the far switch for the lit platform. One less to worry about.");
		});
	}

	private showSwitches(): void {
		const { trip } = this;
		for (const [name, glow] of this.glows) {
			const on = name === trip.first || name === trip.last;
			showGlow(glow, on, name === trip.plan.lit || name === "branch" ? "neonTeal" : "neonRed");
		}
		lightSwitch(this.stands[0], trip.first === "branch");
		lightSwitch(this.stands[1], trip.last === trip.plan.lit);
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { trip, scene } = this;
		if (!trip.aboard) {
			if (!scene.near(here, BOARDING, BOARDING_REACH)) return undefined;
			return { key: "aboard", label: "Step aboard", seconds: 0, done: () => this.board() };
		}
		const offer = trip.offer(this.runner.along());
		if (offer === undefined) return undefined;
		return { key: offer.label, label: offer.label, seconds: 0, done: () => this.act(offer) };
	}

	private board(): void {
		if (this.trip.aboard) return;
		this.trip.aboard = true;
		leaveCrew(this.scene);
		this.seat.take();
		this.scene.say(CLERK, "Read the plan if you like. Say when. I'll do the driving, you do the switches.");
	}

	private act(offer: CarOffer): void {
		const { trip, runner, scene } = this;
		const along = runner.along();
		if (offer.kind === "roll") {
			trip.rolling = true;
			runner.go(trip.speedAt(along));
		} else if (offer.kind === "brake") {
			trip.rolling = false;
			runner.go(0);
		} else if (trip.pull(offer.lever, along)) {
			if (offer.lever === "wagon") {
				const [from, to] = [WAGON_FROM, WAGON_TO].map(({ x, z }) => new Vector3(x, 0, z));
				scene.send(this.wagon, [from, to], WAGON_SPEED);
				scene.say(CLERK, "There it goes! Right between them and us.");
			} else if (offer.lever === "crossover") {
				if (runner.going() === 0) runner.go(trip.speedAt(along));
				scene.say(CLERK, "That's it. Round the end and back in, on the bright side.");
			} else runner.reroute(trip.way());
			this.showSwitches();
		}
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const { trip, runner, scene } = this;
		this.agenda.step();
		this.seat.step();
		const gaze = gazeAt(trip.plan.phase, scene.now() - this.startedAt);
		this.showGaze(gaze);
		if (!trip.aboard || trip.docked) return;
		const along = runner.along();
		const waits = trip.waitsAt();
		if (waits !== undefined && along >= waits && trip.rolling) {
			trip.rolling = false;
			runner.go(0);
			scene.say(CLERK, "End of the line, unless you throw that crossover.");
		}
		if (trip.rolling && runner.going() !== trip.speedAt(along)) runner.go(trip.speedAt(along));
		if (gaze === "looking" && !trip.seen && !this.isHidden()) this.watch();
		if (along >= lengthOf(trip.way()) - 0.1) this.dock();
	}

	private isHidden(): boolean {
		return this.trip.wagonSent && math.abs((this.scene.whereIs(this.wagon) ?? WAGON_TO).z - WAGON_TO.z) < 5;
	}

	private showGaze(gaze: Gaze): void {
		const { color, transparency } = GAZE_LOOKS[gaze];
		const { beam, lantern, scene } = this;
		const from = this.isHidden() ? WAGON_TO.x + 4 : LOOKED_AT.x0;
		const width = PATROL.x - from;
		if (beam.Size.X !== width) {
			beam.Size = new Vector3(width, beam.Size.Y, beam.Size.Z);
			beam.CFrame = new CFrame(scene.place({ x: from + width / 2, z: PATROL.z }, beam.Position.Y));
		}
		if (beam.Color === color) return;
		beam.Color = color;
		beam.Transparency = transparency;
		lantern.Color = color;
	}

	private watch(): void {
		const { trip, scene, runner } = this;
		const at = scene.whereIs(this.car) ?? this.whereItStands();
		if (!inLamplight(at)) return;
		trip.spot();
		runner.reroute(trip.way());
		this.showSwitches();
		scene.say("Patrol", "That's the clerk! Set the switch against him!");
		this.agenda.after(3, () =>
			scene.say(CLERK, "Never mind. We'll run past the dark side. There's a crossover at the far end."),
		);
	}

	private whereItStands(): Spot {
		const { X, Z } = this.car.GetPivot().Position;
		const { originX, originZ } = this.scene.placement;
		return { x: X - originX, z: Z - originZ };
	}

	private dock(): void {
		const { trip, scene, runner } = this;
		trip.docked = true;
		trip.rolling = false;
		runner.go(0);
		const facing = new Vector3(0, 0, trip.plan.lit === "one" ? 1 : -1);
		this.seat.leave({ x: PLATFORM_EXIT.x - 4, z: PLATFORM_EXIT.z }, PLATFORM_TOP, facing);
		bringCrew(scene, PLATFORM_CREW, PLATFORM_TOP, facing);
		const stand = { x: DOCK_X, z: trip.plan.lit === "one" ? PLATFORM.z1 - 3 : PLATFORM.z0 + 3 };
		buildBook(scene.place(stand, PLATFORM_TOP + 3), this.level);
		scene.say(CLERK, "Now that's a lamp. Here's the book. Somebody has been paying to move your freight.");
	}

	// ── Where it stands ────────────────────────────────────────────────────

	public exit(): Spot {
		return this.trip.docked ? PLATFORM_EXIT : RAIL_GIVE_UP;
	}

	public units(): number {
		return this.trip.docked ? 1 : 0;
	}

	public task(): string {
		return this.trip.task(this.runner.along());
	}

	public goal(): Goal {
		const { trip } = this;
		if (!trip.aboard) return { at: BOARDING, label: "The clerk" };
		if (trip.docked) return { at: PLATFORM_EXIT, label: "Freight book" };
		const lever = trip.leverAt(this.runner.along());
		if (lever === "wagon") return { at: WAGON_FROM, label: "Empty wagon" };
		if (lever === "crossover") return { at: { x: -79, z: (LINE_ONE_Z + LINE_TWO_Z) / 2 }, label: "Crossover" };
		const { first, joined } = trip.marks();
		const along = this.runner.along();
		if (along > first && along < joined && trip.first === "fast") return { at: PATROL, label: "Patrol's lamp" };
		return { at: { x: DOCK_X, z: trip.plan.lit === "one" ? PLATFORM.z1 : PLATFORM.z0 }, label: "Lit platform" };
	}

	public close(): void {
		this.seat.release();
	}
}
