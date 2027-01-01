/** Cars that come after the Boss's car: their bodies, what their drivers make of it, and the news of it for every screen. */

import { DriveCar, saloon, Shape } from "server/jobs/drive/car";
import { RoadCar } from "server/jobs/drive/roadCar";
import { Scene } from "server/jobs/scene";
import { distance } from "shared/carry/carryRules";
import { carBox, seenFrom } from "shared/chase/boxes";
import { Ground, Hunt, HuntEvent, MANNERS, Mood, Role, You } from "shared/chase/hunt";
import { OVER_IT, Spill, spillDoes } from "shared/chase/traps";
import { takeWheel, Trouble } from "shared/chase/wheelman";
import { packCars, Sign } from "shared/chase/wire";
import { waitForTraffic } from "shared/remotes";
import { Rng } from "shared/rng";
import { Spot } from "shared/world/districtLayout";

const Players = game.GetService("Players");

export interface Chaser {
	readonly role: Role;
	readonly at: Spot;
	readonly way: Spot;
	readonly color: Color3;
	/** What they drive. An everyday saloon when that is missing. */
	readonly shape?: (color: Color3) => Shape;
}

/** They look, think and tell everybody this often. */
const THINKS = 1 / 20;
const TOP = 54;
const SIGNS: Record<Mood, Sign> = {
	chase: "drives",
	"winds up": "warns",
	charge: "charges",
	block: "blocks",
	dazed: "dazed",
	box: "drives",
	search: "searches",
	lost: "gone",
};
/** Screens further away than this hear nothing of it. */
const NEWS_REACH = 420;
/** Hit something this hard, and they meet it for the first time. */
const TUMBLED = 30;
const CRASHES = 12;

export class Pursuit {
	public readonly cars: ReadonlyArray<RoadCar>;
	public readonly hunt: Hunt;
	/** Things knocked into the road. */
	public readonly spills = new Map<string, Spill>();
	private readonly troubles: Array<Trouble>;
	private readonly roles: ReadonlyArray<Role>;
	private elapsed = 0;
	private lastSpeed = 0;
	/** Seconds of thinking, for whoever measures. */
	public spent = 0;

	constructor(
		private readonly scene: Scene,
		level: Instance,
		private readonly ground: Ground,
		private readonly you: DriveCar,
		chasers: ReadonlyArray<Chaser>,
		/** Anybody else on the road who should be on the same screens. */
		private readonly others: ReadonlyArray<RoadCar>,
		private readonly heard: (event: HuntEvent) => void,
	) {
		this.cars = chasers.map(
			({ at, way, color, shape = saloon }) => new RoadCar(scene, level, shape(color), at, way),
		);
		this.roles = chasers.map(({ role }) => role);
		this.troubles = chasers.map(() => ({}));
		this.hunt = new Hunt(ground, this.roles, this.yours(), time(), new Rng(scene.rng.nextInteger(1, 1e6)));
	}

	private yours(): You {
		const { yaw, slide } = this.you.heading();
		return { at: this.you.where(), yaw, slide, speed: math.abs(this.you.speed()) };
	}

	/** Every frame. Most of the time nothing happens. */
	public step(seconds: number): void {
		this.elapsed += seconds;
		if (this.elapsed < THINKS) return;
		this.elapsed %= THINKS;
		const began = os.clock();
		const you = this.yours();
		const now = time();
		if (this.lastSpeed - you.speed > CRASHES) this.hunt.youCrashed(now);
		this.lastSpeed = you.speed;
		const box = carBox(you.at, you.yaw);
		for (const car of this.cars) car.yields = box;
		this.think(now, you);
		this.tell(now);
		this.spent += os.clock() - began;
	}

	private think(now: number, you: You): void {
		const { cars, hunt, ground } = this;
		const slowed = new Set<RoadCar>();
		const looks = cars.map((car, index) => {
			let impact = car.impact();
			for (const [, spill] of this.spills) {
				const does = spillDoes(spill, car.box(), now);
				if (does !== "nothing") slowed.add(car);
				if (does !== "dazes" || spill.met.has(index) || car.real() < 9) continue;
				spill.met.add(index);
				impact = TUMBLED;
			}
			return { at: car.where(), motion: car.motion(), real: car.real(), impact };
		});
		const { orders, events } = hunt.step(now, you, looks);
		for (const event of events) {
			if (event.kind === "ram") this.you.knock(event.shove);
			this.heard(event);
		}
		this.runInto(now, you);
		orders.forEach((order, index) => {
			const car = cars[index];
			const { at, motion, real } = looks[index];
			const sight = { now, at, motion, real, hazards: order.hazards, walls: ground.walls };
			const { pedals, trouble } = takeWheel(
				sight,
				order.errand,
				MANNERS[this.roles[index]],
				this.troubles[index],
			);
			this.troubles[index] = trouble;
			car.pedals = pedals;
			car.top = slowed.has(car) ? OVER_IT : math.min(TOP, order.top);
			car.sign = SIGNS[order.mood];
			car.nerve = math.max(0, hunt.nerveOf(index));
			car.settle();
		});
	}

	/** Driven into from behind: they feel it, and so do you. */
	private runInto(now: number, you: You): void {
		this.cars.forEach((car, index) => {
			const { front, right } = seenFrom(you.at, you.yaw, car.where());
			if (front < 4 || front > 12 || math.abs(right) > 4.6) return;
			const closing = you.speed - car.real();
			if (closing < 5 || this.hunt.moodOf(index) === "dazed") return;
			this.you.knock(this.hunt.shunted(index, closing, now));
		});
	}

	private tell(now: number): void {
		const { originX, originZ } = this.scene.placement;
		const all = [...this.cars, ...this.others].map((car) => car.state());
		const here = this.you.where();
		const middle = new Vector3(originX + here.x, 0, originZ + here.z);
		const news = packCars(now, all);
		const remote = waitForTraffic();
		for (const player of Players.GetPlayers()) {
			const at = (player.Character?.PrimaryPart ?? undefined)?.Position;
			if (at !== undefined && at.sub(middle).Magnitude < NEWS_REACH) remote.FireClient(player, news);
		}
	}

	/** Whoever is near enough to get out as well. */
	public near(reach: number): Array<number> {
		const here = this.you.where();
		const out = new Array<number>();
		this.cars.forEach((car, index) => {
			if (this.hunt.moodOf(index) !== "lost" && distance(car.where(), here) < reach) out.push(index);
		});
		return out;
	}

	public close(): void {
		for (const car of this.cars) car.close();
	}
}
