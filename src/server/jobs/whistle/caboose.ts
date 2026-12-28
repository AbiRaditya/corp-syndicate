/**
 * The Night Whistle, a return call: the caboose is loose with the Boss on it.
 * One brake, one long grade, and a clerk on a platform at the bottom. Miss him
 * and the siding beyond climbs until it rolls back for another try.
 */

import { Goal, Scenario, Scene } from "server/jobs/scene";
import {
	addSpot,
	buildBook,
	buildPlatformLamps,
	buildRolling,
	buildStation,
	CLERK_COAT,
	standFigure,
} from "server/jobs/whistle/props";
import { Runner } from "server/jobs/whistle/runner";
import { bringCrew, FEET, Seat } from "server/jobs/whistle/seat";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { SHUTTER_SECONDS } from "shared/config/balance";
import { DOCK_AT, Runaway } from "shared/jobs/cabooseRules";
import {
	CABOOSE_START,
	DOCK_X,
	GRADE,
	GRADE_BLOCKS,
	GRADE_CAR,
	GRADE_GIVE_UP,
	LINE_ONE_Z,
	PLATFORM,
	PLATFORM_CREW,
	PLATFORM_EXIT,
	PLATFORM_TOP,
} from "shared/jobs/railLayout";
import { CABOOSE_ROOF, caboosePieces, GRADE_BOARDS, GRADE_SCENERY } from "shared/jobs/railScenery";
import { Spot } from "shared/world/districtLayout";

const CLERK = "The freight clerk";
/** On the roof, behind the brake wheel. */
const DRIVER_SPOT = new CFrame(0, CABOOSE_ROOF + 0.15 + FEET, -2.4);
const SOUTH = new Vector3(0, 0, 1);
/** What is drawn may be off by this much before a new speed is sent to every screen. */
const NOTICEABLE = 1;

export class CabooseJob implements Scenario {
	public readonly start = CABOOSE_START;
	public readonly facing: Spot = { x: 0, z: 1 };
	public readonly leave = "Take the freight book";
	public readonly peaceful = true;

	private readonly run = new Runaway();
	private level!: Folder;
	private van!: Model;
	private runner!: Runner;
	private seat!: Seat;
	private steppedAt = 0;
	private missed = 0;
	private called = false;

	constructor(private readonly scene: Scene) {}

	public build(): Instance {
		const { scene, run } = this;
		const level = buildStation(scene.placement, GRADE_BLOCKS, GRADE_SCENERY, GRADE_BOARDS, GRADE_CAR);
		this.level = level;
		const origin = scene.place({ x: 0, z: 0 });
		const ahead = new Vector3(1, 0, 0);
		this.van = buildRolling(
			"Caboose",
			caboosePieces(),
			origin.add(GRADE[0]).add(ahead.mul(run.along)),
			ahead,
			level,
		);
		this.runner = new Runner(scene, this.van, GRADE, run.along);
		this.seat = new Seat(scene, addSpot(this.van, "DriverSpot", DRIVER_SPOT));
		buildPlatformLamps(origin, PLATFORM.z1 - 1.4, true, level);
		this.showBrake();
		return level;
	}

	public begin(): void {
		const { scene, run } = this;
		this.seat.take();
		this.steppedAt = scene.now();
		this.runner.go(run.speed);
		scene.say(CLERK, "She's loose, and you're on her! The brake's in front of you. Stop her at my platform!");
		const at = scene.place({ x: DOCK_X, z: PLATFORM.z1 - 3 }, PLATFORM_TOP + FEET);
		task.spawn(() => standFigure("Freight clerk", CLERK_COAT, at, SOUTH, this.level));
	}

	private showBrake(): void {
		const glow = this.van.FindFirstChild("BrakeGlow") as Part | undefined;
		if (glow !== undefined) glow.Transparency = this.run.braking ? 0 : 1;
	}

	public choreFor(): Chore | undefined {
		const { run } = this;
		if (run.docked) return undefined;
		const label = run.label();
		return { key: label, label, seconds: 0, done: () => this.brake() };
	}

	private brake(): void {
		this.run.braking = !this.run.braking;
		this.showBrake();
	}

	public step(): void {
		const { scene, run, runner } = this;
		this.seat.step();
		if (run.docked) return;
		const now = scene.now();
		// A long wait for a lost connection is not a long roll.
		const seconds = math.min(0.4, now - this.steppedAt);
		this.steppedAt = now;
		run.step(seconds, runner.along());
		const [wanted, drawn] = [run.speed, runner.going()];
		const turned = wanted !== 0 && drawn !== 0 && math.sign(wanted) !== math.sign(drawn);
		if (turned || (wanted === 0) !== (drawn === 0) || math.abs(wanted - drawn) >= NOTICEABLE) runner.go(wanted);
		if (run.docked) this.dock();
		else this.shout();
	}

	private shout(): void {
		const { scene, run } = this;
		if (run.missed > this.missed) {
			this.missed = run.missed;
			this.called = false;
			const uphill = run.along > DOCK_AT;
			scene.say(
				CLERK,
				uphill ? "Too far! The siding climbs. It'll roll you back to me." : "Past me again! It'll come back.",
			);
			return;
		}
		if (this.called || run.braking || run.speed === 0) return;
		// Whoever knows brakes knows how long they take.
		const fixer: Body | undefined = scene.crew().find((body) => body.stats.shutterSeconds < SHUTTER_SECONDS);
		if (fixer === undefined || (run.restsAt() - DOCK_AT) * math.sign(run.speed) < -3) return;
		this.called = true;
		scene.say(fixer.setup.name, "Now! Brake now!");
	}

	private dock(): void {
		const { scene, level } = this;
		this.runner.go(0);
		this.seat.leave({ x: PLATFORM_EXIT.x - 4, z: PLATFORM_EXIT.z }, PLATFORM_TOP, SOUTH);
		bringCrew(scene, PLATFORM_CREW, PLATFORM_TOP, SOUTH);
		buildBook(scene.place({ x: DOCK_X + 3, z: PLATFORM.z1 - 3 }, PLATFORM_TOP + 3), level);
		scene.say(
			CLERK,
			"Well driven! Here's the book. That caboose was cut loose on purpose, and so was your freight.",
		);
	}

	// ── Where it stands ────────────────────────────────────────────────────

	public exit(): Spot {
		return this.run.docked ? PLATFORM_EXIT : GRADE_GIVE_UP;
	}

	public units(): number {
		return this.run.docked ? 1 : 0;
	}

	public task(): string {
		return this.run.task();
	}

	public goal(): Goal {
		if (this.run.docked) return { at: PLATFORM_EXIT, label: "Freight book" };
		return { at: { x: DOCK_X, z: LINE_ONE_Z }, label: "Stop here" };
	}

	public close(): void {
		this.seat.release();
	}
}
