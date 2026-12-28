import { describe, expect, it } from "../framework";
import { findTrap, overlaps, reachable } from "../floorplan";
import { JOBS } from "shared/jobs/catalog";
import { DINER_BLOCKS, DINER_BOUNDS, DINER_TRIM } from "shared/jobs/dinerLayout";
import {
	CASES,
	CLEARED,
	LANDMARKS,
	LOOK_FROM,
	onMap,
	PIN_REACH,
	PIN_SPOTS,
	PLACES,
	QUIET_CORNER,
	REGULARS_START,
	REGULARS_TRIM,
	roomBlocks,
	ROOMS,
	SAL_STANDS,
	SEAT_NUMBERS,
	SEAT_REACH,
	SEATS_AT,
	sees,
	TABLE,
	WITNESS_SPOTS,
} from "shared/jobs/regularsLayout";
import {
	askLabel,
	lookLine,
	MEMORIES,
	memoryLine,
	pinLabel,
	planRegulars,
	RegularsGame,
	RegularsPlan,
	taskFor,
	viewFrom,
	WITNESSES,
} from "shared/jobs/regularsRules";
import { Rng } from "shared/rng";
import { MOST_TEXT } from "shared/tags";
import { Rect, Spot } from "shared/world/districtLayout";

const plans = new Array<RegularsPlan>();
for (let i = 1; i <= 300; i++) plans.push(planRegulars(new Rng(i * 4987)));
const gap = (a: Spot, b: Spot) => math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);
/** The map, pins, threads, signs, lanterns, screens and the glass. */
const DRAWN_BY_HAND = 95;

describe("The regulars: the puzzle", () => {
	it("always has exactly one seat with a clear view of both places", () => {
		for (const { room, places, seat } of plans) {
			expect(places.dot !== places.walt).toBe(true);
			const both = SEAT_NUMBERS.filter((each) => sees(room, each, places.dot) && sees(room, each, places.walt));
			expect(both).toEqual([seat]);
			// And not by a hair's breadth.
			expect(sees(room, seat, places.dot, 0.3) && sees(room, seat, places.walt, 0.3)).toBe(true);
		}
	});

	it("uses every room, seat, place and memory, and repeats a setup exactly", () => {
		const used = new Set<string>();
		for (const { room, seat, places, memories, taker } of plans) {
			used.add(`room ${room}`);
			used.add(`seat ${seat}`);
			used.add(taker);
			for (const who of WITNESSES) {
				used.add(`${who} ${places[who]}`);
				used.add(memories[who].says);
				expect(MEMORIES[places[who]].includes(memories[who])).toBe(true);
			}
		}
		expect(used.size()).toBe(ROOMS.size() + SEAT_NUMBERS.size() + 2 + 8 + 8);
		expect(CASES.size()).toBeGreaterThan(9);
		expect(planRegulars(new Rng(5))).toEqual(planRegulars(new Rng(5)));
	});

	it("never names the place in a memory", () => {
		for (const place of LANDMARKS) {
			for (const { says, short } of MEMORIES[place]) {
				for (const word of ["jukebox", "door", "hatch", "phone", "kitchen"]) {
					expect(says.lower().find(word, 1, true)[0]).toBe(undefined);
					expect(short.lower().find(word, 1, true)[0]).toBe(undefined);
				}
			}
		}
	});

	it("is solved by two right pins and the right seat, and by nothing else", () => {
		for (const plan of plans) {
			const play = new RegularsGame(plan);
			expect(play.look(plan.seat)).toBe(undefined);
			for (const who of WITNESSES) {
				play.ask(who);
				expect(play.canLook()).toBe(false);
				expect(play.place(plan.places[who])).toBe(who);
			}
			for (const seat of SEAT_NUMBERS) {
				if (seat !== plan.seat) expect(play.look(seat)?.kind).toBe("hidden");
			}
			expect(play.done).toBe(false);
			expect(play.look(plan.seat)?.kind).toBe("seen");
			expect(play.done).toBe(true);
			expect(play.ask("dot")).toBe(undefined);
		}
	});

	it("says which pin is wrong, and lets it be moved", () => {
		for (const plan of plans) {
			for (const whose of WITNESSES) {
				const play = new RegularsGame(plan);
				for (const who of WITNESSES) {
					play.ask(who);
					play.place(who === whose ? LANDMARKS.find((each) => each !== plan.places[who])! : plan.places[who]);
				}
				expect(play.look(plan.seat)).toEqual({ kind: "wrong pin", whose });
				play.ask(whose);
				play.place(plan.places[whose]);
				expect(play.look(plan.seat)?.kind).toBe("seen");
			}
		}
	});

	it("fits everything on the screen", () => {
		const fits = (text: string) => {
			if (text.size() > MOST_TEXT) throw `"${text}" is ${text.size()} long`;
		};
		for (const plan of plans) {
			const play = new RegularsGame(plan);
			fits(taskFor(play));
			for (const who of WITNESSES) {
				play.ask(who);
				fits(taskFor(play));
				expect(memoryLine(plan, who).size()).toBeLessThan(110);
				play.place(plan.places[who]);
				fits(taskFor(play));
			}
			for (const seat of SEAT_NUMBERS) {
				for (const sharp of [true, false]) fits(viewFrom(play, seat, LANDMARKS, sharp));
			}
			play.done = true;
			fits(taskFor(play));
			for (const whose of WITNESSES)
				expect(lookLine(plan, { kind: "wrong pin", whose }).size()).toBeLessThan(130);
			expect(lookLine(plan, { kind: "seen" }).size()).toBeLessThan(140);
		}
		for (const who of WITNESSES) {
			for (const placed of [true, false]) fits(askLabel(who, placed));
			for (const place of LANDMARKS) fits(pinLabel(who, place));
		}
		const version = JOBS.tuesday.versions.find((each) => each.id === "regulars")!;
		expect(version.released && version.pitch !== "").toBe(true);
	});
});

describe("The regulars: the room", () => {
	it("lets anyone reach the witnesses, every side of the map and every seat", () => {
		ROOMS.forEach((_, room) => {
			const canReach = reachable(DINER_BOUNDS, roomBlocks(room), REGULARS_START);
			const spots = [QUIET_CORNER, ...WITNESSES.map((who) => WITNESS_SPOTS[who])];
			for (const place of LANDMARKS) spots.push(PIN_SPOTS[place]);
			for (const seat of SEAT_NUMBERS) spots.push(LOOK_FROM[seat]);
			for (const spot of spots) if (!canReach(spot)) throw `room ${room}: no way to (${spot.x}, ${spot.z})`;
			const trap = findTrap(roomBlocks(room));
			if (trap !== undefined) throw `room ${room}: ${trap}`;
		});
	});

	it("keeps people and furniture apart", () => {
		ROOMS.forEach((_, room) => {
			for (const { x, z } of [
				REGULARS_START,
				{ x: REGULARS_START.x - 5, z: REGULARS_START.z + 3 },
				{ x: REGULARS_START.x + 5, z: REGULARS_START.z + 3 },
				SAL_STANDS,
				WITNESS_SPOTS.dot,
				WITNESS_SPOTS.walt,
				SEATS_AT[3],
				SEATS_AT[4],
				SEATS_AT[5],
				SEATS_AT[6],
			]) {
				const body: Rect = { x0: x - 1, x1: x + 1, z0: z - 1, z1: z + 1 };
				const hit = roomBlocks(room).find((b) => b.y1 > 0.2 && b.y0 < 5 && overlaps(body, b));
				if (hit !== undefined) throw `room ${room}: (${x}, ${z}) is in ${hit.name}`;
			}
		});
	});

	it("asks for the side of the map someone stands at, and not for a neighbor", () => {
		for (const place of LANDMARKS) {
			for (const other of LANDMARKS) {
				if (other !== place) expect(gap(PIN_SPOTS[place], PIN_SPOTS[other])).toBeGreaterThan(PIN_REACH + 1.5);
			}
			const { x, z } = onMap(PLACES[place]);
			expect(x > TABLE.x0 && x < TABLE.x1 && z > TABLE.z0 && z < TABLE.z1).toBe(true);
			// The place lies on its own side of the map.
			const side = PIN_SPOTS[place];
			for (const other of LANDMARKS) {
				if (other !== place) expect(gap(side, onMap(PLACES[other]))).toBeGreaterThan(gap(side, { x, z }));
			}
		}
	});

	it("starts beside the first question and keeps giving up out of the way", () => {
		for (const who of WITNESSES) expect(gap(REGULARS_START, WITNESS_SPOTS[who])).toBeLessThan(10);
		const busy = [
			REGULARS_START,
			...LANDMARKS.map((each) => PIN_SPOTS[each]),
			...SEAT_NUMBERS.map((n) => LOOK_FROM[n]),
		];
		for (const spot of busy) expect(gap(QUIET_CORNER, spot)).toBeGreaterThan(SEAT_REACH + 8);
	});

	it("stays small enough for a phone", () => {
		const names = new Set<string>(DINER_TRIM.map((each) => each.name));
		for (const name of CLEARED) if (!names.has(name)) throw `there is no ${name} to clear away`;
		expect(DINER_BLOCKS.size() + DINER_TRIM.size() + REGULARS_TRIM.size() + DRAWN_BY_HAND).toBeLessThan(350);
	});
});
