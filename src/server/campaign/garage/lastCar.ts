/** Last Car Out: turn it, let it roll, and steer it past the shutters. */

import { ChapterScene } from "server/campaign/chapterScene";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildPlace } from "server/jobs/scenery";
import { drawCar } from "server/world/Dressing";
import { box, buildLowLever, group, lightLamp } from "server/world/JobProps";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import {
	BAYS,
	BRAKE,
	CAR_SPEED,
	CAR_START,
	closesSoon,
	DRIFT,
	EXIT_Z,
	FIRST_LANE_Z,
	Heading,
	LANES,
	LastCar,
	openLane,
	RAMP_TOP,
	RAMP_WINCH,
	ROWS,
	SHOP_BLOCKS,
	SHOP_START,
	shutterBlock,
	TABLE,
	TABLE_LEVER,
	WINCH_SPEED,
	WINCHES,
} from "shared/campaign/lastCar";
import { Spot } from "shared/world/districtLayout";

const M = Enum.Material;
const STEEL = Color3.fromRGB(112, 118, 126);
const YELLOW = Color3.fromRGB(236, 182, 44);
const TURNS: Record<Heading, number> = { left: 90, ahead: 180, right: -90 };
const LAMP_OFF = Color3.fromRGB(70, 68, 70);
const CAR_REACH = 10;
const flat = ({ x, z }: Spot) => new Vector3(x, 0, z);

export class LastCarScene extends ChapterScene {
	public readonly start = SHOP_START;
	public readonly facing: Spot = { x: 0, z: 1 };
	private readonly rules = new LastCar(this.scene.rng.nextInteger(0, 1) === 0 ? "left" : "right");
	private readonly firstOpen = this.scene.rng.nextInteger(0, 1);
	private readonly shutters = new Array<ReadonlyArray<Part>>();
	private readonly lamps = new Array<ReadonlyArray<Part>>();
	private car: Model | undefined;
	private table: Model | undefined;
	private startedAt = 0;
	/** Between the posts of a row. Nobody can steer it there. */
	private passing = false;
	/** The next row it comes to. */
	private row = 0;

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
		buildLowLever("TURN", scene.place(TABLE_LEVER), level);
		for (const side of ["left", "right"] as const) {
			buildLowLever("WINCH", scene.place(WINCHES[side]), level);
			buildSign("SERVICE", scene.place(BAYS[side], 9), new Vector3(0, 0, -1), 9, level);
		}
		buildLowLever("WINCH", scene.place(RAMP_WINCH), level);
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
		this.car = drawCar(new CFrame(scene.place(CAR_START)), Color3.fromRGB(62, 104, 158));
		this.car.Name = "CustomerCar";
		this.car.Parent = level;
		this.pointTable();
		return level;
	}

	public begin(): void {
		this.startedAt = this.scene.now();
		this.scene.say(
			"Rosa",
			"No engine, but the floor slopes. Let the brake off and mind which way the plate points.",
		);
	}

	// ── The car ────────────────────────────────────────────────────────────

	private drive(points: ReadonlyArray<Vector3>, speed: number, arrived: () => void): void {
		if (this.car !== undefined && this.level?.Parent !== undefined)
			this.scene.send(this.car, points, speed, { arrived });
	}

	private release(): void {
		const { rules } = this;
		if (!rules.release()) return;
		if (rules.where === "table") {
			this.drive([flat(CAR_START), flat(TABLE)], CAR_SPEED, () => {
				rules.stopped();
				this.scene.say("Rosa", "It's on the plate. Turn it towards the ramp before you let go again.");
			});
		} else if (rules.where === "bay") {
			const bay = rules.heading as "left" | "right";
			this.drive([flat(TABLE), flat(BAYS[bay])], CAR_SPEED, () => {
				rules.stopped();
				this.scene.say("Rosa", "That's the service bay. No harm done, use the winch.");
			});
		} else {
			rules.lane = this.scene.rng.nextInteger(0, 1);
			const x = LANES[rules.lane];
			this.drive([flat(TABLE), flat(RAMP_TOP), new Vector3(x, 0, FIRST_LANE_Z)], CAR_SPEED, () => this.rollTo(0));
		}
	}

	/** On to the next row of shutters, or out. */
	private rollTo(row: number): void {
		const at = this.carAt();
		const z = row < ROWS.size() ? ROWS[row] - 6 : EXIT_Z;
		this.drive([flat(at), new Vector3(LANES[this.rules.lane], 0, z)], CAR_SPEED, () => this.reach(row));
	}

	private reach(row: number): void {
		const { rules, scene } = this;
		if (row >= ROWS.size()) {
			rules.crosses();
			scene.say("Customer", "Would you look at that. She's never been so quiet!");
			this.finish();
			return;
		}
		if (!rules.meets(this.openNow(row))) {
			scene.say("Shutter", "Clang! It stops at the shutter. The winch by the ramp can pull it back up.");
			return;
		}
		// Past the shutter before anyone can steer it into the post beside it.
		const x = LANES[rules.lane];
		this.passing = true;
		this.drive([flat(this.carAt()), new Vector3(x, 0, ROWS[row] + 7)], CAR_SPEED, () => {
			this.passing = false;
			this.row = row + 1;
			this.rollTo(row + 1);
		});
	}
	private steer(): void {
		const lane = this.rules.steer();
		if (lane === undefined) return;
		const at = this.carAt();
		const stop = this.row < ROWS.size() ? ROWS[this.row] - 6 : EXIT_Z;
		const x = LANES[lane];
		const settled = math.min(at.z + DRIFT, stop);
		this.drive([flat(at), new Vector3(x, 0, settled), new Vector3(x, 0, stop)], CAR_SPEED, () =>
			this.reach(this.row),
		);
	}

	private winch(): void {
		const from = this.carAt();
		if (!this.rules.winch()) return;
		this.row = 0;
		this.drive([flat(from), flat(RAMP_TOP), flat(TABLE)], WINCH_SPEED, () => this.rules.stopped());
	}

	private carAt(): Spot {
		const { car, scene } = this;
		if (car === undefined) return CAR_START;
		const { X, Z } = car.GetPivot().Position;
		return scene.whereIs(car) ?? { x: X - scene.placement.originX, z: Z - scene.placement.originZ };
	}

	// ── The shutters ───────────────────────────────────────────────────────

	private openNow(row: number): number {
		return openLane(row, this.scene.now() - this.startedAt, this.firstOpen);
	}

	public step(): void {
		const seconds = this.scene.now() - this.startedAt;
		this.shutters.forEach((row, index) => {
			const open = openLane(index, seconds, this.firstOpen);
			const soon = closesSoon(index, seconds);
			row.forEach((shutter, lane) => {
				const up = lane === open;
				if (shutter.CanCollide === up) {
					shutter.CanCollide = !up;
					shutter.Transparency = up ? 1 : 0;
				}
				lightLamp(this.lamps[index][lane], up ? (soon ? "amber" : "off") : soon ? "off" : "red");
			});
		});
	}

	private pointTable(): void {
		const at = this.scene.place(TABLE, 0.36);
		this.table?.PivotTo(new CFrame(at).mul(CFrame.Angles(0, math.rad(TURNS[this.rules.heading]), 0)));
	}

	// ── The Boss ───────────────────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { rules } = this;
		if (this.isDone()) return undefined;
		if (rules.where === "top" && this.near(here, BRAKE, 9)) {
			return { key: "brake", label: "Let the brake off", seconds: 0.5, done: () => this.release() };
		}
		if (rules.where === "table" && !rules.rolling) {
			if (this.near(here, TABLE_LEVER)) {
				const done = () => {
					rules.turn();
					this.pointTable();
				};
				return { key: `turn ${rules.heading}`, label: "Turn the plate", seconds: 0.5, done };
			}
			if (this.near(here, TABLE, 9)) {
				return { key: "roll", label: "Let it roll", seconds: 0.4, done: () => this.release() };
			}
		}
		const winch = this.winchSpot();
		if (winch !== undefined && this.near(here, winch, 7)) {
			return { key: "winch", label: "Winch it back", seconds: 1, done: () => this.winch() };
		}
		if (rules.where !== "ramp" || this.passing || !this.near(here, this.carAt(), CAR_REACH)) return undefined;
		const at = this.carAt();
		if (at.z < FIRST_LANE_Z || this.row >= ROWS.size() || at.z + DRIFT > ROWS[this.row] - 6) return undefined;
		return { key: `steer ${rules.lane}`, label: "Steer it across", seconds: 0.3, done: () => this.steer() };
	}

	private winchSpot(): Spot | undefined {
		const { rules } = this;
		if (rules.rolling) return undefined;
		if (rules.where === "shutter") return RAMP_WINCH;
		return rules.where === "bay" ? WINCHES[rules.heading as "left" | "right"] : undefined;
	}

	public goal(): Goal | undefined {
		const { rules } = this;
		const winch = this.winchSpot();
		if (winch !== undefined) return { at: winch, label: "Winch" };
		if (rules.where === "table" && !rules.rolling && rules.heading !== "ahead")
			return { at: TABLE_LEVER, label: "Turn" };
		return { at: this.carAt(), label: "The car" };
	}

	public task(): string {
		const { rules } = this;
		if (this.isDone()) return "Out on the street!";
		if (this.winchSpot() !== undefined) return "Winch the car back to the plate";
		if (rules.where === "top") return "Let the brake off";
		if (rules.where === "table") {
			return rules.heading === "ahead" ? "Let it roll down the ramp" : "Turn the plate towards the ramp";
		}
		return "Run along and steer it to the open shutter";
	}
}
