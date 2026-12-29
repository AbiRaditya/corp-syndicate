/** What every job at the wheel shares: the place, the car, getting in and out of it, and whoever waits at the end. */

import { CAR_REACH, DriveCar, Shape } from "server/jobs/drive/car";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildPlace, buildSolid, PlaceMap } from "server/jobs/scenery";
import { Actor } from "server/jobs/tuesday/actor";
import { HANDS_UP, UPRIGHT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Specialty } from "shared/family/familyTypes";
import { Block, Spot } from "shared/world/districtLayout";

const RunService = game.GetService("RunService");

/** The parts of a job at the wheel that differ from one place to the next. */
export interface Course {
	readonly map: PlaceMap;
	readonly start: Spot;
	readonly carAt: Spot;
	readonly ahead: Spot;
	/** Where the ride ends once everything is done, and where to give up before that. */
	readonly meet: Spot;
	readonly giveUp: Spot;
	readonly host: { readonly name: string; readonly at: Spot; readonly jacket: Color3; readonly hat: Color3 };
}

const TOP_SPEED = 38;
/** Slow enough to open the door. */
const STANDING = 3;
/** Anywhere in the painted box counts as parked, corners too. */
const PARKED_REACH = 11;

export abstract class DriveJob implements Scenario {
	public readonly start: Spot;
	public readonly facing: Spot;
	public readonly peaceful = true;
	public abstract readonly leave: string;
	protected level!: Folder;
	protected car!: DriveCar;
	protected done = false;
	protected host: Actor | undefined;
	private beat: RBXScriptConnection | undefined;
	private due = new Array<{ readonly at: number; readonly run: () => void }>();

	constructor(
		protected readonly scene: Scene,
		protected readonly course: Course,
		private readonly shape: Shape,
	) {
		this.start = course.start;
		this.facing = course.ahead;
	}

	protected readonly startLabel: string = "Get in and start the engine";
	protected abstract furnish(): void;
	protected abstract started(): void;
	/** Every frame, for things that glide. */
	protected abstract frame(seconds: number): void;
	protected abstract driving(): string;
	protected abstract route(): Goal;
	public abstract begin(): void;

	protected stand(block: Block): Part {
		return buildSolid(block, this.course.map, this.scene.placement, this.level);
	}

	public build(): Instance {
		const { scene, course } = this;
		this.level = buildPlace(course.map, scene.placement);
		this.car = new DriveCar(scene, this.level, TOP_SPEED, this.shape);
		this.car.park(course.carAt, course.ahead);
		const { name, at, jacket, hat } = course.host;
		this.host = new Actor(scene, { name, jacket, hat, pockets: false }, this.level, at, {
			x: course.meet.x - at.x,
			z: course.meet.z - at.z,
		});
		this.furnish();
		this.beat = RunService.Heartbeat.Connect((seconds) => this.frame(seconds));
		return this.level;
	}

	protected later(seconds: number, run: () => void): void {
		this.due.push({ at: os.clock() + seconds, run });
	}

	protected begun = false;

	protected is(recruit: Body, specialty: Specialty): boolean {
		return this.scene.on.families.recruitOf(this.scene.family, recruit.setup.id)?.specialty === specialty;
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const { car, scene } = this;
		if (car.isDriven()) {
			const special = this.atTheWheel(here);
			if (special !== undefined || this.done || math.abs(car.speed()) > STANDING) return special;
			if (car.door() === undefined)
				return { key: "no door", label: "No room for the door", seconds: 0, done: () => {} };
			return { key: "get out", label: "Get out", seconds: 0, done: () => car.leave() };
		}
		const job = this.onFoot(here);
		if (job !== undefined) return job;
		if (!scene.near(here, car.where(), CAR_REACH)) return undefined;
		return {
			key: "get in",
			label: this.begun ? "Get back in" : this.startLabel,
			seconds: 0,
			done: () => {
				car.enter(boss);
				if (this.begun) return;
				this.begun = true;
				this.started();
			},
		};
	}

	/** What the button does at the wheel, and beside the car. */
	protected abstract atTheWheel(here: Spot): Chore | undefined;
	protected abstract onFoot(here: Spot): Chore | undefined;

	/** Out, with everything that has to come along. */
	protected abstract isClear(): boolean;
	/** What the host says about it. */
	protected abstract cheer(): void;
	protected abstract readonly finalTask: string;

	public step(): void {
		this.car.check(this.scene.boss());
		const now = os.clock();
		const ready = this.due.filter((each) => each.at <= now);
		this.due = this.due.filter((each) => each.at > now);
		for (const { run } of ready) run();
		if (this.done || !this.isClear()) return;
		this.done = true;
		this.host?.act(HANDS_UP);
		this.later(2, () => this.host?.act(UPRIGHT));
		this.cheer();
	}

	public exit(): Spot {
		return this.done ? this.course.meet : this.course.giveUp;
	}

	public exitReach(): number | undefined {
		return this.done ? PARKED_REACH : undefined;
	}

	public units(): number {
		return this.done ? 1 : 0;
	}

	public task(): string {
		if (this.done) return this.finalTask;
		if (!this.begun) return "Get in the car";
		return this.driving();
	}

	public goal(): Goal {
		if (this.done) return { at: this.course.meet, label: this.course.host.name };
		if (!this.car.isDriven() && this.begun === false) return { at: this.car.where(), label: "The car" };
		return this.route();
	}

	public close(): void {
		this.beat?.Disconnect();
		this.car.release();
	}
}
