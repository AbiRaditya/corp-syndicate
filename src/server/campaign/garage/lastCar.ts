/** Last Car Out: turn it, let the brake go, and bring it past the shutters yourself. */

import { ChapterScene } from "server/campaign/chapterScene";
import { CAR_REACH, DriveCar, saloon } from "server/jobs/drive/car";
import { Goal } from "server/jobs/scene";
import { buildPlace } from "server/jobs/scenery";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildLowLever, group, lightLamp } from "server/world/JobProps";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import {
	BAYS,
	CAR_START,
	closesSoon,
	isUnder,
	LANES,
	LastCar,
	LEVERS,
	openLane,
	PULLS,
	ROLL_TOP,
	ROWS,
	SHOP_BLOCKS,
	SHOP_START,
	shutterBlock,
	TABLE,
	WINCH_SPEED,
} from "shared/campaign/lastCar";
import { Spot } from "shared/world/districtLayout";

const M = Enum.Material;
const STEEL = Color3.fromRGB(112, 118, 126);
const YELLOW = Color3.fromRGB(236, 182, 44);
/** How long the plate takes for one turn, car and all. */
const TURN_SECONDS = 0.8;
const LAMP_OFF = Color3.fromRGB(70, 68, 70);
/** Slower than this it has stopped, wherever that is. */
const STOPPED = 1;

export class LastCarScene extends ChapterScene {
	public readonly start = SHOP_START;
	public readonly facing: Spot = { x: 0, z: 1 };
	private readonly rules = new LastCar(this.scene.rng.nextInteger(0, 1) === 0 ? "left" : "right");
	private readonly firstOpen = this.scene.rng.nextInteger(0, 1);
	private readonly shutters = new Array<ReadonlyArray<Part>>();
	private readonly lamps = new Array<ReadonlyArray<Part>>();
	private car!: DriveCar;
	private table: Model | undefined;
	private startedAt = 0;
	private winding = false;
	private turning = false;

	public build(): Instance {
		const { scene } = this;
		const map = { name: "Workshop", blocks: SHOP_BLOCKS, paints: {}, unseen: [], pieces: [] };
		const level = buildPlace(map, scene.placement);
		this.level = level;
		const plate = new CFrame(scene.place(TABLE, 0.15)).mul(CFrame.Angles(0, 0, math.rad(90)));
		const round = box("Turntable", new Vector3(0.3, 17, 17), plate, { color: STEEL, material: M.DiamondPlate });
		round.Shape = Enum.PartType.Cylinder;
		const arrow = box("Arrow", new Vector3(2, 0.1, 7), scene.place(TABLE, 0.36), {
			color: YELLOW,
			material: M.Neon,
		});
		const tip = box("Arrow", new Vector3(4, 0.1, 1.6), scene.place({ x: TABLE.x, z: TABLE.z - 3.4 }, 0.36), {
			color: YELLOW,
			material: M.Neon,
		});
		this.table = group("Table", [arrow, round, tip], level);
		buildLowLever("TURN", scene.place(LEVERS), level);
		for (const side of ["left", "right"] as const) {
			buildSign("SERVICE", scene.place(BAYS[side], 9), new Vector3(0, 0, -1), 9, level);
		}
		ROWS.forEach((z, row) => {
			this.shutters.push(LANES.map((_, lane) => buildBlock(shutterBlock(row, lane), scene.placement, level)));
			this.lamps.push(
				LANES.map((x) =>
					box(
						"ShutterLamp",
						new Vector3(3, 1, 0.6),
						scene.place({ x, z: z - 0.8 }, 12),
						{ color: LAMP_OFF },
						level,
					),
				),
			);
		});
		for (const x of LANES) this.prop("Lane", new Vector3(0.5, 0.06, 44), { x, z: -22 }, 0.14, { color: YELLOW });
		this.car = new DriveCar(scene, level, ROLL_TOP, saloon(Color3.fromRGB(62, 104, 158)));
		this.car.park(CAR_START, this.rules.way());
		this.pointTable(math.pi);
		return level;
	}

	public begin(): void {
		this.startedAt = this.scene.now();
		this.scene.say("Rosa", "No engine, but the floor slopes. Get in, and I'll work the plate and the winch.");
	}

	// ── The car ────────────────────────────────────────────────────────────

	private slope(): void {
		const { x, z } = this.rules.way();
		this.car.setSlope(new Vector3(x, 0, z).mul(PULLS));
	}

	/** Standing on the plate, which then swings round to where it should point. */
	private onPlate(from: Spot): void {
		const { car, rules } = this;
		car.standAt(TABLE, from, true);
		car.setSlope(new Vector3());
		this.turning = true;
		const done = () => {
			this.turning = false;
			car.standAt(TABLE, rules.way(), true);
			this.slope();
		};
		car.spin(rules.way(), TURN_SECONDS, (yaw) => this.pointTable(yaw), done);
	}

	private roll(): void {
		const { car, rules, scene } = this;
		if (rules.where === "plate" && !car.isParked()) rules.leaves();
		const reached = rules.passes(car.where());
		if (reached === "plate") {
			this.onPlate({ x: 0, z: 1 });
			scene.say("Rosa", "Whoa, the plate swings when there's weight on it! Have me turn it towards the ramp.");
		} else if (reached === "bay" && !car.isParked()) {
			car.standAt(BAYS[rules.heading as "left" | "right"], rules.way(), true);
			scene.say("Rosa", "That's the service bay. No harm done, I'll winch you back.");
		} else if (reached === "out") {
			car.leave();
			scene.say("Customer", "Would you look at that. She's never been so quiet!");
			this.finish();
		}
	}

	private winch(): void {
		const { car, rules } = this;
		if (this.winding || !rules.winch()) return;
		this.winding = true;
		car.pull(TABLE, WINCH_SPEED, () => {
			this.winding = false;
			this.onPlate(rules.way());
		});
	}

	// ── The shutters ───────────────────────────────────────────────────────

	public step(): void {
		const seconds = this.scene.now() - this.startedAt;
		this.car.check(this.scene.boss());
		if (!this.isDone() && !this.winding && !this.turning && this.car.isDriven()) this.roll();
		const at = this.car.where();
		this.shutters.forEach((row, index) => {
			const open = openLane(index, seconds, this.firstOpen);
			const soon = closesSoon(index, seconds);
			row.forEach((shutter, lane) => {
				const up = lane === open;
				// It never comes down on a car.
				const waits = !up && !shutter.CanCollide && isUnder(index, lane, at);
				if (shutter.CanCollide === up && !waits) {
					shutter.CanCollide = !up;
					shutter.Transparency = up ? 1 : 0;
				}
				lightLamp(this.lamps[index][lane], up ? (soon ? "amber" : "off") : soon ? "off" : "red");
			});
		});
	}

	private pointTable(yaw: number): void {
		const at = this.scene.place(TABLE, 0.36);
		this.table?.PivotTo(new CFrame(at).mul(CFrame.Angles(0, yaw, 0)));
	}

	// ── The Boss ───────────────────────────────────────────────────────────

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const { car, rules } = this;
		if (this.isDone() || this.winding || this.turning) return undefined;
		if (!car.isDriven()) {
			if (!this.near(here, car.where(), CAR_REACH)) return undefined;
			const enter = () => {
				car.enter(boss, true);
				this.turning = false;
				this.winding = false;
				this.slope();
			};
			return { key: "get in", label: "Get in", seconds: 0, done: enter };
		}
		if (rules.where === "plate" && car.isParked()) {
			const turn = () => {
				const from = rules.way();
				rules.turn();
				this.onPlate(from);
			};
			return { key: `turn ${rules.heading}`, label: "Turn the plate", seconds: 0.3, done: turn };
		}
		if ((rules.where === "bay" || rules.where === "ramp") && math.abs(car.speed()) < STOPPED) {
			return { key: "winch", label: "Winch it back", seconds: 0.8, done: () => this.winch() };
		}
		return undefined;
	}

	public close(): void {
		this.car.release();
	}

	public goal(): Goal | undefined {
		const { car, rules } = this;
		if (!car.isDriven()) return { at: car.where(), label: "The car" };
		if (rules.where === "top") return { at: TABLE, label: "The plate" };
		return { at: { x: 0, z: 4 }, label: "The street" };
	}

	public task(): string {
		const { car, rules } = this;
		if (this.isDone()) return "Out on the street!";
		if (!car.isDriven()) return "Get in the car";
		if (this.winding) return "Rosa winds you back to the plate";
		if (rules.where === "top") return "Tap the brake to let it roll";
		if (rules.where === "plate") {
			return rules.heading === "ahead"
				? "Tap the brake to roll down the ramp"
				: "Turn the plate until you face the ramp";
		}
		if (rules.where === "bay") return "Have Rosa winch it back to the plate";
		return "Steer for the open shutter. Brake to wait";
	}
}
