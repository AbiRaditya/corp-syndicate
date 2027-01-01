/** A chase without Roblox: cars that scrape along walls and off each other, and whatever gets knocked over. */

import { Box, carBox, overlap, rectBox } from "shared/chase/boxes";
import { Hunt, Hunter, HuntEvent, MANNERS, Order, Role } from "shared/chase/hunt";
import { clips, doorHeight, LIES_SECONDS, OVER_IT, Spill, spillDoes, TOPPLES_AT } from "shared/chase/traps";
import { takeWheel, Trouble } from "shared/chase/wheelman";
import { distance } from "shared/carry/carryRules";
import {
	AHEAD,
	BANK,
	CAR_AT,
	CHASE_WALLS,
	Door,
	DOORS,
	DOOR_DROPS,
	DOOR_HEIGHT,
	DOOR_RISES,
	DOOR_STAYS,
	HUNTERS,
	LOT,
	SCRAP,
	STREETS,
	TOPPLES,
	WAY_OUT,
} from "shared/proto/chaseLayout";
import { bump, drive, Motion, Pedals, PLAIN, STANDING_CAR, wayOf, wrapAngle, yawTowards } from "shared/sim/carMotion";
import { shoved } from "shared/sim/shove";
import { Rng } from "shared/rng";
import { Rect, Spot } from "shared/world/districtLayout";
import { INSIDE_DEPOT, isInside, PlayerBot, Skill } from "./player";

const STEP = 1 / 60;
/** Every third step somebody decides. */
const THINKS = 3;
const TOP = 38;
const DOOR = { full: DOOR_HEIGHT, drops: DOOR_DROPS, stays: DOOR_STAYS, rises: DOOR_RISES };

export class TestCar {
	public at: Spot;
	public motion: Motion;
	public real = 0;
	public off = 0;
	public impact = 0;
	public pedals: Pedals = { steer: 0, gas: false, brake: false, hand: false };
	public trouble: Trouble = {};
	public top = TOP;
	/** In the air over the bank. */
	public flies = false;
	public hits = 0;
	public order: Order | undefined;

	constructor(at: Spot, way: Spot) {
		this.at = at;
		this.motion = { ...STANDING_CAR, yaw: yawTowards(new Vector3(way.x, 0, way.z)) };
	}

	public box(): Box {
		return carBox(this.at, this.motion.yaw);
	}

	/** One step of the same motion as everybody's, against walls that do not give. */
	public move(walls: ReadonlyArray<Rect>, others: ReadonlyArray<Box>): void {
		const met = bump(this.motion, this.real, this.off);
		if (met.impact > 3) {
			this.impact = math.max(this.impact, met.impact);
			if (met.impact > 8) this.hits += 1;
		}
		this.motion = drive(met.motion, this.pedals, { top: this.top, feel: PLAIN }, STEP);
		const way = wayOf(this.motion);
		const before = this.at;
		let at = { x: before.x + way.X * this.motion.speed * STEP, z: before.z + way.Z * this.motion.speed * STEP };
		for (let round = 0; round < 2; round++) {
			for (const other of [...walls.map(rectBox), ...others]) {
				const out = overlap(carBox(at, this.motion.yaw), other);
				if (out !== undefined) at = { x: at.x + out.x * out.depth, z: at.z + out.z * out.depth };
			}
		}
		this.at = at;
		const gone = new Vector3((at.x - before.x) / STEP, 0, (at.z - before.z) / STEP);
		this.real = gone.Magnitude;
		this.off = this.real > 0.5 ? wrapAngle(yawTowards(gone) - this.motion.yaw) : 0;
	}
}

export interface Report {
	readonly seconds: number;
	readonly ending: "lost them" | "boxed" | "time";
	readonly rams: number;
	readonly missed: number;
	readonly charges: number;
	readonly blocks: number;
	readonly dazed: number;
	readonly deeds: Map<string, number>;
	readonly crashes: number;
	/** The mean gap to the nearest hunter, and the share of the time it was under 42 studs. */
	readonly gap: number;
	readonly close: number;
	/** The longest one of them stood still without wanting to. */
	readonly stuck: number;
	/** How deep two cars ever were in each other. */
	readonly mixed: number;
	readonly speed: number;
	readonly log: Array<string>;
}

export function playChase(skill: Skill, seed: number, most = 150, slow = false): Report {
	const you = new TestCar(CAR_AT, AHEAD);
	const cars = HUNTERS.map(({ at, way }) => new TestCar(at, way));
	const roles: Array<Role> = ["rammer", "cutter"];
	const bot = new PlayerBot(skill, seed);
	const spills = new Map<string, Spill>();
	const doors = new Map<Door, number>();
	const ground = {
		map: STREETS,
		walls: CHASE_WALLS,
		shut: new Set<string>(["lot"]),
		hazards: [],
		wayOut: (at: Spot) => {
			if (!INSIDE_DEPOT(at)) return undefined;
			for (const [door] of doors) return WAY_OUT[door];
		},
	};
	const seat = () => ({ at: you.at, yaw: you.motion.yaw, speed: you.real, slide: you.motion.slide });
	const hunt = new Hunt(ground, roles, seat(), 0, new Rng(seed + 1));
	const counts = { rams: 0, missed: 0, charges: 0, blocks: 0, dazed: 0 };
	const deeds = new Map<string, number>();
	const log = new Array<string>();
	let [gaps, close, looks, stuck, mixed, sped] = [0, 0, 0, 0, 0, 0];
	const still = cars.map(() => 0);
	let warnedAt: number | undefined;
	let inDepot = false;
	let out = false;
	let ending: Report["ending"] = "time";
	let now = 0;
	const note = (text: string) => log.push(string.format("%.1f %s", now, text));
	const walls = new Array<Rect>();
	const hear = (event: HuntEvent) => {
		if (event.kind === "ram") {
			counts.rams += 1;
			you.motion = shoved(you.motion, event.shove);
			warnedAt = undefined;
		} else if (event.kind === "winds up") {
			counts.charges += 1;
			warnedAt = now;
		} else if (event.kind === "missed") {
			counts.missed += 1;
			warnedAt = undefined;
		} else if (event.kind === "blocks") counts.blocks += 1;
		else if (event.kind === "dazed") counts.dazed += 1;
		else if (event.kind === "deed") deeds.set(event.deed, (deeds.get(event.deed) ?? 0) + 1);
		else if (event.kind === "out") out = true;
		note(
			event.kind +
				("car" in event ? ` ${event.car}` : "") +
				(event.kind === "deed" ? ` ${event.deed}` : event.kind === "shaken" ? ` (${event.left} left)` : ""),
		);
	};
	for (let tick = 0; now < most; tick++) {
		now = tick * STEP;
		const flying =
			isInside(SCRAP, you.at) ||
			(you.at.z < BANK.lip + 9 && you.at.z > SCRAP.z0 && you.at.x > LOT.x0 && you.at.x < LOT.x1);
		if (flying && !you.flies && you.motion.speed > 29) {
			you.flies = true;
			hunt.impress("jump", now);
		} else if (!flying) you.flies = false;
		walls.clear();
		for (const wall of CHASE_WALLS) walls.push(wall);
		for (const [door, at] of doors) {
			if (doorHeight(now - at, DOOR) < 5.5) walls.push(DOORS[door]);
			if (now - at > DOOR_DROPS + DOOR_STAYS + DOOR_RISES) doors.delete(door);
		}
		const yours = you.flies ? walls.filter((wall) => wall !== CHASE_WALLS[CHASE_WALLS.size() - 1]) : walls;
		if (tick % THINKS === 0) {
			you.pedals = bot.pedals({
				now,
				at: you.at,
				motion: you.motion,
				real: you.real,
				warnedAt,
				others: cars.map(({ at }) => at),
			});
			const before = inDepot;
			inDepot = INSIDE_DEPOT(you.at);
			// Well inside, the door you came through is let go.
			if (inDepot && !before) doors.set(you.at.x < -70 ? "west" : "east", now + 0.25);
			if (doors.size() > 0 && !ground.shut.has("depot")) hunt.impress("gate", now);
			ground.shut = new Set<string>(doors.size() > 0 ? ["lot", "depot"] : ["lot"]);
			for (const { id, post, spill } of TOPPLES) {
				const old = spills.get(id);
				if (old !== undefined && now - old.knockedAt < LIES_SECONDS) continue;
				if (you.real < TOPPLES_AT || !clips(you.box(), post)) continue;
				spills.set(id, { rect: spill, knockedAt: now, met: new Set<number>() });
				hunt.impress("dropped", now);
				note(`knocks over ${id}`);
			}
			const looksAt: Array<Hunter> = cars.map((car, index) => {
				const { at, motion, real, impact } = car;
				car.impact = 0;
				let hard = impact;
				car.top = 54;
				for (const [, spill] of spills) {
					const does = spillDoes(spill, car.box(), now);
					if (does === "dazes" && real > 9 && !spill.met.has(index)) {
						spill.met.add(index);
						hard = 30;
					}
					if (does !== "nothing") car.top = OVER_IT;
				}
				return { at, motion, real, impact: hard };
			});
			if (you.impact > 10) hunt.youCrashed(now);
			you.impact = 0;
			const { orders, events } = hunt.step(now, seat(), looksAt);
			for (const event of events) hear(event);
			if (out) {
				ending = "boxed";
				break;
			}
			orders.forEach((order, index) => {
				const car = cars[index];
				car.order = order;
				car.top = math.min(car.top, order.top);
				const sight = { now, at: car.at, motion: car.motion, real: car.real, hazards: order.hazards, walls };
				const { pedals, trouble } = takeWheel(sight, order.errand, MANNERS[roles[index]], car.trouble);
				car.pedals = pedals;
				car.trouble = trouble;
			});
			if (hunt.isOver()) {
				ending = "lost them";
				break;
			}
		}
		you.move(
			yours,
			cars.filter(({ real }) => real < 3).map((car) => car.box()),
		);
		cars.forEach((car, index) => {
			const others = cars.filter((_, other) => other !== index).map((other) => other.box());
			car.move(walls, [...others, you.box()]);
		});
		let nearest = math.huge;
		cars.forEach((car, index) => {
			nearest = math.min(nearest, distance(car.at, you.at));
			const wants =
				(car.order?.errand.most ?? 0) > 6 && hunt.moodOf(index) !== "dazed" && hunt.moodOf(index) !== "box";
			still[index] = wants && car.real < 2 && hunt.moodOf(index) !== "lost" ? still[index] + STEP : 0;
			if (still[index] > 3 && stuck <= 3)
				note(`STUCK ${index} at ${math.floor(car.at.x)},${math.floor(car.at.z)}`);
			stuck = math.max(stuck, still[index]);
			mixed = math.max(mixed, overlap(car.box(), you.box())?.depth ?? 0);
		});
		gaps += nearest;
		sped += you.real;
		looks += 1;
		if (nearest < 42) close += 1;
		if (slow && tick % 60 === 0) {
			const where = ({ at, real, motion, pedals, order, trouble }: TestCar) => {
				const { steer, gas, brake } = pedals;
				const keys = `${gas ? "G" : ""}${brake ? "B" : ""}${trouble.until !== undefined ? "!" : ""}`;
				const aim = order?.errand.way[1];
				return string.format(
					"(%d,%d) y%d v%d s%.1f %s most %d to %d,%d",
					at.x,
					at.z,
					math.deg(motion.yaw),
					real,
					steer,
					keys,
					order?.errand.most ?? 0,
					aim?.x ?? 0,
					aim?.z ?? 0,
				);
			};
			const theirs = cars.map((car, index) => `${hunt.moodOf(index)} ${where(car)}`).join(" | ");
			note(`you ${where(you)} | ${theirs}`);
		}
	}
	return {
		seconds: now,
		ending,
		...counts,
		deeds,
		crashes: you.hits,
		gap: gaps / looks,
		close: close / looks,
		stuck,
		mixed,
		speed: sped / looks,
		log,
	};
}
