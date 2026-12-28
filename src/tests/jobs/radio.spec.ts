import { describe, expect, it } from "../framework";
import { contains, overlaps, reachable } from "../floorplan";
import { WALK_SPEED } from "shared/config/balance";
import { JOBS } from "shared/jobs/catalog";
import { DOOR_Z, FARE_BLOCKS, FARE_BOUNDS, SIDES, STOP_IDS } from "shared/jobs/fareLayout";
import { FARE_SCENERY, FARE_SIGNS } from "shared/jobs/fareScenery";
import {
	addressAcross,
	addressesOf,
	Cab,
	CAB_OF,
	CABS,
	CLEARED,
	DEPOT_FLOOR,
	DEPOT_START,
	fareRoute,
	FIRE_LADDER,
	gateOf,
	greyRoute,
	micSpot,
	PARKED,
	postOf,
	RADIO_BLOCKS,
	RADIO_SIGNS,
	RADIO_TRIM,
	ROOF,
	SIDE_OF,
	walkToAddress,
	windowAt,
} from "shared/jobs/radioLayout";
import {
	blocksAway,
	CAB_ARRIVES,
	callLabel,
	FARE_ARRIVES,
	FOLLOWER_ARRIVES,
	GETS_OUT,
	HURRIES,
	nearerCab,
	openingLine,
	planRadio,
	RadioGame,
	RadioPlan,
	reportSign,
	sendLabel,
	taskFor,
	tripsFor,
} from "shared/jobs/radioRules";
import { studsOf } from "shared/jobs/roads";
import { lengthOf } from "shared/jobs/track";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Block, Rect, Spot } from "shared/world/districtLayout";

const plans = new Array<RadioPlan>();
for (let i = 1; i <= 300; i++) plans.push(planRadio(new Rng(i * 4987)));
const other = (cab: Cab): Cab => (cab === 1 ? 2 : 1);
const gap = (a: Spot, b: Spot) => math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
/** Four cars of about 20 parts, the depot's signs and one passenger. */
const DRAWN_BY_HAND = 95;

/** Everything solid at the height of somebody on the roof, let down to the ground for the floor plan. */
const upstairs: ReadonlyArray<Block> = RADIO_BLOCKS.map((block) => ({
	...block,
	y0: block.y0 - DEPOT_FLOOR,
	y1: block.y1 - DEPOT_FLOOR,
}));

describe("Radio dispatch: the call", () => {
	it("has one nearer cab, by a clear margin, and it isn't always the same one", () => {
		const used = new Set<string>();
		let first = 0;
		for (const plan of plans) {
			expect(math.abs(blocksAway(plan, 1) - blocksAway(plan, 2))).toBeGreaterThanOrEqual(2);
			if (nearerCab(plan) === 1) first += 1;
			used.add(`${plan.gate} ${plan.parked[2]} ${plan.door}`);
			const near = studsOf(tripsFor(plan, nearerCab(plan)).sent.route);
			expect(near).toBeLessThan(studsOf(tripsFor(plan, other(nearerCab(plan))).sent.route));
		}
		expect(used.size()).toBe(12);
		expect(first).toBeGreaterThan(100);
		expect(first).toBeLessThan(200);
		expect(planRadio(new Rng(9))).toEqual(planRadio(new Rng(9)));
	});

	it("can't be guessed from the side the gate is on", () => {
		expect(plans.some((plan) => CAB_OF[plan.gate] !== nearerCab(plan))).toBe(true);
		expect(plans.some((plan) => CAB_OF[plan.gate] === nearerCab(plan))).toBe(true);
	});

	it("sends the fare to the other yard when his gate is blocked, and to that one when it isn't", () => {
		for (const plan of plans) {
			const right = new RadioGame(plan);
			right.send(nearerCab(plan));
			expect(right.yard() !== plan.gate).toBe(true);
			const wrong = new RadioGame(plan);
			wrong.send(other(nearerCab(plan)));
			expect(wrong.yard()).toBe(plan.gate);
		}
	});

	it("can always be finished, whoever was sent and whether anybody was watching", () => {
		for (const plan of plans) {
			for (const cab of CABS) {
				for (const watching of [true, false]) {
					const play = new RadioGame(plan);
					expect(play.call("BOOKS")).toBe(undefined);
					expect(play.send(cab)).toBe(true);
					expect(play.send(cab)).toBe(false);
					play.stopInYard();
					play.seen = watching;
					play.goIn();
					expect(play.ask()).toBe(!watching);
					const names = addressesOf(play.yard()!).map((each) => each.name);
					names.forEach((name, index) => {
						if (index !== plan.door) expect(play.call(name)).toBe("wrong");
					});
					expect(play.tried.size()).toBe(2);
					expect(play.call(names[plan.door])).toBe("right");
					expect(play.phase).toBe("done");
				}
			}
		}
	});

	it("fits everything on the screen", () => {
		const fits = (text: string) => {
			if (text.size() > MOST_TEXT) throw `"${text}" is ${text.size()} long`;
		};
		for (const plan of plans) {
			expect(openingLine(plan).size()).toBeLessThan(130);
			for (const cab of CABS) {
				fits(sendLabel(plan, cab));
				fits(reportSign(plan, cab));
				for (const phase of ["send", "driving", "dropping", "call", "done"] as const) {
					for (const at of [undefined, ...CABS]) {
						for (const bits of [0, 1, 2]) {
							const play = new RadioGame(plan);
							play.send(cab);
							[play.phase, play.seen, play.asked] = [phase, bits === 1, bits === 2];
							fits(taskFor(play, at));
						}
					}
				}
			}
		}
		for (const stop of STOP_IDS) for (const { name } of addressesOf(stop)) fits(callLabel(name));
		const version = JOBS["last fare"].versions.find((each) => each.id === "radio")!;
		expect(version.released && version.pitch !== "").toBe(true);
	});
});

describe("Radio dispatch: the roof", () => {
	const canReach = reachable(ROOF, upstairs, DEPOT_START);

	it("is flat, closed all round and open in between", () => {
		const hall = FARE_BLOCKS.find((block) => block.name === "Hall")!;
		expect(contains(hall, ROOF) && hall.y1 === DEPOT_FLOOR).toBe(true);
		for (const cab of CABS) {
			for (const spot of [micSpot(cab), postOf(cab)])
				if (!canReach(spot)) throw `(${spot.x}, ${spot.z}) is cut off`;
			// The whole length of a window can be walked, so any door can be faced.
			for (const z of DOOR_Z) expect(canReach({ x: SIDE_OF[cab] * 21, z })).toBe(true);
		}
		expect(canReach(FIRE_LADDER)).toBe(true);
		const edges = RADIO_BLOCKS.filter((block) => block.name === "RoofGuard");
		expect(edges.size()).toBe(4);
		for (const edge of edges) expect(edge.y1 - DEPOT_FLOOR).toBeGreaterThan(8);
		for (let x = ROOF.x0 + 0.5; x < ROOF.x1; x++) {
			expect(canReach({ x, z: ROOF.z0 + 0.5 }) || canReach({ x, z: ROOF.z1 - 0.5 })).toBe(false);
		}
	});

	it("knows which window somebody is at", () => {
		expect(windowAt(DEPOT_START)).toBe(undefined);
		expect(windowAt(FIRE_LADDER)).toBe(undefined);
		for (const cab of CABS) for (const spot of [micSpot(cab), postOf(cab)]) expect(windowAt(spot)).toBe(cab);
	});

	it("puts every door across from its own stretch of the edge", () => {
		for (const stop of STOP_IDS) {
			for (const address of addressesOf(stop)) {
				const here = { x: SIDES[stop] * 22, z: address.wall.z };
				expect(addressAcross(stop, here, new Set<string>())).toEqual(address);
			}
		}
	});

	it("keeps giving up away from both windows", () => {
		for (const cab of CABS) expect(gap(FIRE_LADDER, micSpot(cab))).toBeGreaterThan(25);
		expect(gap(FIRE_LADDER, DEPOT_START)).toBeGreaterThan(25);
	});
});

describe("Radio dispatch: the traffic", () => {
	/** Is the middle of something at this height hidden from someone's eyes at the edge of the roof? */
	const hidden = (cab: Cab, to: Spot, height: number): string | undefined => {
		const eye = { x: SIDE_OF[cab] * 21.5, y: DEPOT_FLOOR + 5, z: -166 };
		for (const block of FARE_BLOCKS) {
			if (block.name === "Hall" || block.name.find("Rail", 1, true)[0] !== undefined || block.y1 < 1) continue;
			for (let i = 1; i < 200; i++) {
				const t = i / 200;
				const x = eye.x + (to.x - eye.x) * t;
				const y = eye.y + (height - eye.y) * t;
				const z = eye.z + (to.z - eye.z) * t;
				if (x > block.x0 && x < block.x1 && z > block.z0 && z < block.z1 && y > block.y0 && y < block.y1)
					return block.name;
			}
		}
		return undefined;
	};

	it("shows each cab from its own window, unless it is far down the side road", () => {
		expect(hidden(1, PARKED.end, 3)).toBe(undefined);
		expect(hidden(2, PARKED.corner, 3)).toBe(undefined);
		expect(hidden(2, PARKED.down, 3) !== undefined).toBe(true);
	});

	it("shows the gate, the passenger and every door from the right window", () => {
		for (const stop of STOP_IDS) {
			const cab = CAB_OF[stop];
			expect(hidden(cab, gateOf(stop), 3)).toBe(undefined);
			addressesOf(stop).forEach((_, door) => {
				for (const at of walkToAddress(stop, door)) {
					const wall = hidden(cab, at, 3);
					if (wall !== undefined) throw `${wall} hides (${at.x}, ${at.z})`;
				}
			});
		}
	});

	it("stays on the road and in the yards", () => {
		const roads: ReadonlyArray<Rect> = [
			{ x0: -70, x1: 88, z0: -218, z1: -190 },
			{ x0: 71, x1: 88, z0: -218, z1: -30 },
			{ x0: -50, x1: -26, z0: -192, z1: -118 },
			{ x0: 26, x1: 50, z0: -192, z1: -118 },
		];
		const check = (name: string, route: ReadonlyArray<Spot>) => {
			for (let i = 1; i < route.size(); i++) {
				for (let step = 0; step <= 30; step++) {
					const x = route[i - 1].x + ((route[i].x - route[i - 1].x) * step) / 30;
					const z = route[i - 1].z + ((route[i].z - route[i - 1].z) * step) / 30;
					const body: Rect = { x0: x - 4, x1: x + 4, z0: z - 4, z1: z + 4 };
					if (!contains(FARE_BOUNDS, body)) throw `${name} leaves the map at (${x}, ${z})`;
					if (!roads.some((road) => x >= road.x0 && x <= road.x1 && z >= road.z0 && z <= road.z1))
						throw `${name} is off the road at (${x}, ${z})`;
				}
			}
		};
		for (const plan of plans) {
			for (const cab of CABS) {
				const trips = tripsFor(plan, cab);
				check("the cab", trips.sent.route);
				check("the other cab", trips.other.route);
				check("the grey car", trips.grey.route);
				check("the black car", trips.fare.route);
			}
		}
		for (const stop of STOP_IDS) expect(greyRoute(stop).size()).toBe(2);
	});

	it("never parks two cars in one place", () => {
		const last = (route: ReadonlyArray<Spot>) => route[route.size() - 1];
		for (const plan of plans) {
			for (const cab of CABS) {
				const { sent, other: second, grey, fare } = tripsFor(plan, cab);
				const stops = [sent, second, grey, fare].map((trip) => last(trip.route));
				for (let i = 0; i < 4; i++) {
					for (let j = 0; j < i; j++) {
						const [dx, dz] = [math.abs(stops[i].x - stops[j].x), math.abs(stops[i].z - stops[j].z)];
						if (dx < 9 && dz < 8) throw `cars ${j} and ${i} share (${stops[i].x}, ${stops[i].z})`;
					}
				}
			}
		}
	});

	it("drives at speeds a car could have, and gives time to cross the roof", () => {
		for (const plan of plans) {
			for (const cab of CABS) {
				const trips = tripsFor(plan, cab);
				for (const { route, seconds } of [trips.sent, trips.other, trips.grey, trips.fare]) {
					expect(studsOf(route) / seconds).toBeLessThan(55);
				}
			}
		}
		const across = gap(micSpot(1), micSpot(2)) / WALK_SPEED;
		expect(across + 3).toBeLessThan(FARE_ARRIVES);
		expect(CAB_ARRIVES).toBeLessThan(FARE_ARRIVES);
		expect(FOLLOWER_ARRIVES).toBeGreaterThan(FARE_ARRIVES);
		for (const stop of STOP_IDS) {
			for (let door = 0; door < 3; door++) {
				const steps = lengthOf(walkToAddress(stop, door).map(({ x, z }) => new Vector3(x, 0, z)));
				expect(GETS_OUT + steps / HURRIES).toBeGreaterThan(1.4);
			}
			expect(fareRoute(stop)[0]).toEqual(fareRoute("fish")[0]);
		}
	});
});

describe("Radio dispatch: scenery", () => {
	it("stays small enough for a phone", () => {
		const kept = FARE_SCENERY.filter((deco) => !CLEARED.includes(deco.name));
		for (const name of CLEARED) {
			if (!FARE_SCENERY.some((deco) => deco.name === name)) throw `there is no ${name} to clear away`;
		}
		const parts =
			FARE_BLOCKS.size() +
			kept.size() +
			FARE_SIGNS.size() +
			RADIO_BLOCKS.size() +
			RADIO_TRIM.size() +
			RADIO_SIGNS.size();
		if (parts + DRAWN_BY_HAND > 360) throw `${parts} parts`;
		const lights = [...kept, ...RADIO_TRIM].filter((each) => each.light !== undefined).size();
		expect(lights).toBeLessThanOrEqual(10);
	});

	it("leaves nothing in the way on the roof", () => {
		for (const cab of CABS) {
			const { x, z } = micSpot(cab);
			const body: Rect = { x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 };
			const hit = RADIO_TRIM.find(
				(piece) => piece.y1 > DEPOT_FLOOR + 0.4 && piece.y0 < DEPOT_FLOOR + 6 && overlaps(body, piece),
			);
			if (hit !== undefined) throw `${hit.name} stands on the microphone's spot`;
		}
	});
});
