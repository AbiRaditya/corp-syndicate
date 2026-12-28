import { describe, expect, it } from "../framework";
import { contains, findTrap, overlaps, reachable } from "../floorplan";
import {
	acrossBusStreet,
	BACK_STREET,
	BACKSEAT_BLOCKS,
	BACKSEAT_BOUNDS,
	BACKSEAT_TRIM,
	BUS_CORNER,
	BUS_LENGTH,
	BUS_ROUTE,
	CAB_NOSE,
	CAB_TAIL,
	cabStops,
	doorsIn,
	FIRST_FORK,
	getOut,
	LAST_FORK,
	lookout,
	MARK_REACH,
	otherTurn,
	RIDE_START,
	roundToYard,
	STAND,
	tailDrivesOn,
	tailIntoYard,
	tailToBusStreet,
	tailToLastFork,
	theirCar,
	toBusStreet,
	toYard,
	TURNS,
	walkIn,
} from "shared/jobs/backseatLayout";
import { rest, rounded, studsOf } from "shared/jobs/roads";
import {
	BackseatGame,
	BackseatPlan,
	BUS_SPEED,
	BUS_WAITS,
	busLabel,
	BUSES,
	BusView,
	busView,
	COLLECTOR_WALKS,
	FIRST_PAIRS,
	HIDDEN_SECONDS,
	landmarkAt,
	LAST_PAIRS,
	lastForkLine,
	markLabel,
	memoryAt,
	offered,
	OFFER_SECONDS,
	planBackseat,
	TAIL_GAP,
	taskFor,
	TO_BUS_SECONDS,
	turnLabel,
	viewOf,
} from "shared/jobs/backseatRules";
import { JOBS } from "shared/jobs/catalog";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Rect, Spot } from "shared/world/districtLayout";

const plans = new Array<BackseatPlan>();
for (let i = 1; i <= 300; i++) plans.push(planBackseat(new Rng(i * 4987)));
const gap = (a: Spot, b: Spot) => math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
/** The cab, two buses, two cars, arrows, signs, a hat and a man. */
const DRAWN_BY_HAND = 165;

describe("Backseat Boss: the turns", () => {
	it("has one side that fits the memory at each fork, and uses every setup", () => {
		const used = new Set<string>();
		for (const plan of plans) {
			for (const fork of ["first", "last"] as const) {
				const [left, right] = [landmarkAt(plan, fork, "left"), landmarkAt(plan, fork, "right")];
				expect(left.sign !== right.sign).toBe(true);
				expect(memoryAt(plan, fork)).toEqual(plan[fork].turn === "left" ? left : right);
				used.add(`${fork} ${plan[fork].turn} ${memoryAt(plan, fork).sign}`);
			}
			used.add(`door ${plan.door}`);
		}
		expect(used.size()).toBe(8 + 8 + 3);
		expect(planBackseat(new Rng(3))).toEqual(planBackseat(new Rng(3)));
	});

	it("never names the sign in a memory", () => {
		for (const pair of [...FIRST_PAIRS, ...LAST_PAIRS]) {
			for (const { sign, says, short } of pair) {
				for (const text of [says, short]) expect(text.lower().find(sign.lower(), 1, true)[0]).toBe(undefined);
			}
		}
	});

	it("keeps offering both sides, long enough to answer", () => {
		expect(OFFER_SECONDS).toBeGreaterThanOrEqual(2);
		expect(offered(0)).toBe("left");
		expect(offered(OFFER_SECONDS + 0.1)).toBe("right");
		expect(offered(OFFER_SECONDS * 20 + 0.1)).toBe("left");
	});

	const ways: ReadonlyArray<{ readonly first: boolean; readonly bus: BusView; readonly last: boolean }> = [
		true,
		false,
	].reduce((all, first) => {
		for (const bus of ["hiding", "coming"] as ReadonlyArray<BusView>) {
			for (const last of [true, false]) all.push({ first, bus, last });
		}
		return all;
	}, new Array<{ readonly first: boolean; readonly bus: BusView; readonly last: boolean }>());

	it("ends in the right yard whatever is called", () => {
		for (const plan of plans) {
			for (const { first, bus, last } of ways) {
				const play = new BackseatGame(plan);
				expect(play.turnLast("left")).toBe(false);
				expect(play.turnFirst(first ? plan.first.turn : otherTurn(plan.first.turn))).toBe(true);
				expect(play.caught).toBe(!first);
				play.arrive();
				expect(play.turnAtBus("crossing")).toBe(false);
				expect(play.turnAtBus(bus)).toBe(true);
				expect(play.tailed).toBe(bus !== "hiding");
				play.arrive();
				expect(play.turnLast(last ? plan.last.turn : otherTurn(plan.last.turn))).toBe(true);
				// Straight there without a tail, or through the wrong yard with one.
				expect(play.inTime).toBe(last === (bus === "hiding"));
				play.arrive();
				const names = doorsIn(plan.last.turn).map((door) => door.name);
				names.forEach((name, index) => {
					if (index !== plan.door) expect(play.mark(name)).toBe("wrong");
				});
				expect(play.mark(names[plan.door])).toBe("right");
				expect(play.phase).toBe("done");
			}
		}
	});

	it("fits everything on the screen", () => {
		const fits = (text: string) => {
			if (text.size() > MOST_TEXT) throw `"${text}" is ${text.size()} long`;
		};
		for (const plan of plans) {
			const play = new BackseatGame(plan);
			for (const phase of ["first", "to bus", "bus", "to last", "last", "to yard", "mark", "done"] as const) {
				for (const view of ["coming", "crossing", "hiding"] as const) {
					for (const tailed of [true, false]) {
						[play.phase, play.tailed, play.inTime] = [phase, tailed, !tailed];
						fits(taskFor(play, view));
						fits(busLabel(view));
					}
				}
			}
			for (const tailed of [true, false]) expect(lastForkLine(plan, tailed).size()).toBeLessThan(150);
		}
		for (const turn of TURNS) {
			fits(turnLabel(turn));
			for (const { name } of doorsIn(turn)) fits(markLabel(name));
		}
		const version = JOBS["last fare"].versions.find((each) => each.id === "backseat")!;
		expect(version.released && version.pitch !== "").toBe(true);
	});
});

describe("Backseat Boss: the bus", () => {
	const lap = studsOf(BUS_ROUTE) / BUS_SPEED;
	const at = (t: number) => BUS_ROUTE[0].x - (t % lap) * BUS_SPEED;
	const views = (caught: boolean) => {
		const out = new Array<BusView>();
		for (let t = 0; t < lap; t += 0.05) {
			const buses = new Array<number>();
			for (let i = 0; i < BUSES; i++) buses.push(at(t + (lap / BUSES) * i));
			out.push(viewOf(buses, caught));
		}
		return out;
	};

	it("hides the turn for long enough, and less when the tail is close", () => {
		for (const caught of [false, true]) {
			const hiding =
				views(caught)
					.filter((view) => view === "hiding")
					.size() * 0.05;
			const wanted = caught ? HIDDEN_SECONDS.caught : HIDDEN_SECONDS.ahead;
			expect(hiding / BUSES).toBeCloseTo(wanted, 0);
			expect(wanted).toBeGreaterThan(1.7);
		}
	});

	it("comes again soon, and always crosses before it hides", () => {
		const seen = [...views(false), ...views(false)];
		let since = 0;
		let longest = 0;
		seen.forEach((view, i) => {
			since = view === "hiding" ? 0 : since + 0.05;
			longest = math.max(longest, since);
			if (view === "hiding" && i > 0 && seen[i - 1] !== "hiding") expect(seen[i - 1]).toBe("crossing");
		});
		expect(longest).toBeLessThan(6);
	});

	it("is never anywhere near the cab when the cab may go", () => {
		const cross: Rect = { x0: 26, x1: 34, z0: -123, z1: -112 };
		for (let x = BUS_ROUTE[0].x; x > BUS_ROUTE[1].x; x -= 0.5) {
			if (busView(x, false) !== "hiding") continue;
			expect(x + BUS_LENGTH / 2).toBeLessThanOrEqual(cross.x0);
		}
		// The next one is held up well short of the turn, and nobody can go once it is closer than that.
		expect(BUS_WAITS - BUS_LENGTH / 2).toBeGreaterThan(cross.x1 + 6);
		expect(busView(BUS_WAITS - 0.1, false)).toBe("crossing");
		expect(busView(BUS_WAITS + 0.1, false)).toBe("coming");
	});
});

describe("Backseat Boss: the streets", () => {
	const drivers: ReadonlyArray<readonly [string, ReadonlyArray<Spot>, number, number]> = [
		...TURNS.reduce((all, turn) => {
			all.push(["cab", toBusStreet(FIRST_FORK, turn), CAB_NOSE, CAB_TAIL]);
			all.push(["cab", toBusStreet({ x: -50, z: -20 }, turn), CAB_NOSE, CAB_TAIL]);
			all.push(["cab", toYard(LAST_FORK, turn), CAB_NOSE, CAB_TAIL]);
			all.push(["cab", roundToYard(LAST_FORK, turn), CAB_NOSE, CAB_TAIL]);
			all.push(["tail", tailIntoYard(turn, true), 9, 9]);
			all.push(["tail", tailIntoYard(turn, false), 9, 9]);
			return all;
		}, new Array<readonly [string, ReadonlyArray<Spot>, number, number]>()),
		["cab", acrossBusStreet(), CAB_NOSE, CAB_TAIL],
		["tail", tailToLastFork(24), 9, 9],
	];

	it("are wide enough for every car on its whole way, corners included", () => {
		for (const [name, route, nose, back] of drivers) {
			const total = studsOf(route);
			for (let done = 0; done < total - 0.5; done += 0.5) {
				const [from, to] = [rest(route, done)[0], rest(route, done + 0.3)[0]];
				const [dx, dz] = [(to.x - from.x) / gap(from, to), (to.z - from.z) / gap(from, to)];
				for (const along of [nose, 0, -back]) {
					for (const side of [-3.8, 3.8]) {
						const x = from.x + dx * along - dz * side;
						const z = from.z + dz * along + dx * side;
						const hit = BACKSEAT_BLOCKS.find(
							(b) => b.y1 > 0.5 && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1,
						);
						if (hit !== undefined) throw `the ${name} scrapes ${hit.name} at (${x}, ${z})`;
					}
				}
			}
		}
	});

	it("join up, so nothing jumps", () => {
		for (const turn of TURNS) {
			const way = toBusStreet(FIRST_FORK, turn);
			expect(way[way.size() - 1]).toEqual(acrossBusStreet()[0]);
			for (const pace of ["ahead", "caught"] as const) {
				const tail = tailToBusStreet(turn, TAIL_GAP[pace]);
				expect(tail[tail.size() - 1]).toEqual(tailToLastFork(TAIL_GAP[pace])[0]);
				expect(tail[tail.size() - 1]).toEqual(tailDrivesOn(TAIL_GAP[pace])[0]);
			}
			const into = tailToLastFork(24);
			expect(into[into.size() - 1]).toEqual(tailIntoYard(turn, true)[0]);
			for (const round of [true, false]) {
				const last = round ? roundToYard(LAST_FORK, turn) : toYard(LAST_FORK, turn);
				expect(last[last.size() - 1]).toEqual(cabStops(turn, round));
			}
		}
		const route = rounded([RIDE_START, FIRST_FORK, BUS_CORNER]);
		expect(rest(route, 0)[0]).toEqual(RIDE_START);
		expect(studsOf(rest(route, 10))).toBeCloseTo(studsOf(route) - 10, 1);
		expect(rest(route, 9999)[0]).toEqual(BUS_CORNER);
	});

	it("keep the tail behind the cab at the bus stop and at the last fork", () => {
		for (const pace of ["ahead", "caught"] as const) {
			expect(BUS_CORNER.x - CAB_TAIL - (BUS_CORNER.x - TAIL_GAP[pace] + 9)).toBeGreaterThan(4);
		}
		expect(-118 - 9 - (LAST_FORK.z + CAB_TAIL)).toBeGreaterThan(4);
		expect(TO_BUS_SECONDS.caught).toBeGreaterThan(TO_BUS_SECONDS.ahead + 2);
	});

	it("let the Boss walk from the cab to every door, and out of nowhere", () => {
		const wide: Rect = { x0: -110, x1: 110, z0: -240, z1: 20 };
		for (const yard of TURNS) {
			for (const round of [true, false]) {
				const canReach = reachable(wide, BACKSEAT_BLOCKS, getOut(yard, round));
				for (const door of doorsIn(yard)) expect(canReach(door.beside)).toBe(true);
				for (const spot of [BACK_STREET, RIDE_START, lookout(yard)]) expect(canReach(spot)).toBe(true);
				for (let x = wide.x0; x < wide.x1; x += 3) {
					expect(canReach({ x, z: wide.z0 + 1 }) || canReach({ x, z: wide.z1 - 2 })).toBe(false);
				}
				for (let z = wide.z0; z < wide.z1; z += 3) {
					expect(canReach({ x: wide.x0 + 1, z }) || canReach({ x: wide.x1 - 2, z })).toBe(false);
				}
			}
		}
		for (const block of BACKSEAT_BLOCKS) if (!contains(BACKSEAT_BOUNDS, block)) throw `${block.name} sticks out`;
		expect(findTrap(BACKSEAT_BLOCKS)).toBe(undefined);
	});

	it("put the ending beside the last door, and giving up away from it", () => {
		for (const yard of TURNS) {
			for (const round of [true, false]) {
				const out = getOut(yard, round);
				const cab = cabStops(yard, round);
				expect(math.abs(out.x - cab.x)).toBeGreaterThan(5);
				for (const door of doorsIn(yard)) {
					expect(gap(out, door.beside)).toBeLessThan(20);
					expect(gap(BACK_STREET, door.beside)).toBeGreaterThan(40);
				}
				const parked = theirCar(yard);
				const body: Rect = { x0: parked.x - 9, x1: parked.x + 9, z0: parked.z - 4, z1: parked.z + 4 };
				expect(contains({ x0: -27, x1: 87, z0: -218, z1: -171 }, body)).toBe(true);
			}
			const doors = doorsIn(yard);
			for (let i = 1; i < doors.size(); i++) {
				expect(gap(doors[i].beside, doors[i - 1].beside)).toBeGreaterThan(MARK_REACH + 3);
			}
		}
		expect(gap(STAND, RIDE_START)).toBeGreaterThan(8);
	});

	it("give the collector a walk that can be watched", () => {
		for (const yard of TURNS) {
			for (let door = 0; door < 3; door++) {
				const route = walkIn(yard, door);
				expect(studsOf(route) / COLLECTOR_WALKS).toBeGreaterThan(1.3);
				for (let i = 0; i <= 20; i++) {
					const { x, z } = rest(route, (studsOf(route) * i) / 20.01)[0];
					const body: Rect = { x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 };
					const hit = BACKSEAT_BLOCKS.find((b) => b.y1 > 0.5 && overlaps(body, b));
					if (hit !== undefined) throw `he walks into ${hit.name}`;
				}
			}
		}
	});

	it("stay small enough for a phone, with nothing standing in the road", () => {
		const parts = BACKSEAT_BLOCKS.size() + BACKSEAT_TRIM.size() + DRAWN_BY_HAND;
		if (parts > 360) throw `${parts} parts`;
		// The cab's sign and the hat bring their own.
		expect(BACKSEAT_TRIM.filter((piece) => piece.light !== undefined).size()).toBeLessThanOrEqual(8);
		for (const piece of BACKSEAT_TRIM) {
			for (const length of [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0]) {
				if (length < 0.049 || length > 2048) throw `${piece.name} is ${length} studs`;
			}
			if (piece.y1 < 0.5 || piece.y0 > 9 || !overlaps(piece, BACKSEAT_BOUNDS)) continue;
			const wall = BACKSEAT_BLOCKS.some(
				(b) =>
					b.y1 > 1 &&
					piece.x0 >= b.x0 - 3.1 &&
					piece.x1 <= b.x1 + 3.1 &&
					piece.z0 >= b.z0 - 3.1 &&
					piece.z1 <= b.z1 + 3.1,
			);
			if (!wall) throw `${piece.name} at (${piece.x0}, ${piece.z0}) stands in the street`;
		}
	});
});
