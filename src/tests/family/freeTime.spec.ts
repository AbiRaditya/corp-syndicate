import { describe, expect, it } from "../framework";
import { distance, Point } from "shared/carry/carryRules";
import { CHARACTERS } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";
import {
	ahead,
	BESIDE,
	ELBOWS,
	facingTo,
	FOLLOWS_BEYOND,
	Guest,
	isClear,
	isDrawnAway,
	nextPastime,
	Pastime,
	Room,
	spotOf,
} from "shared/family/home/freeTime";
import { BENCH, ENTRANCE, HALL_SPOTS, LESSON } from "shared/family/home/spots";
import { Rng } from "shared/rng";
import { DISTRICT_BLOCKS } from "shared/world/districtLayout";
import { RouteMap } from "shared/world/routes";

const ALL = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) ALL.push(id);
const DOOR = { x: 46, z: -106 };

function guest(id: number, trait: TraitId, changes: Partial<Guest> = {}): Guest {
	return { id, trait, at: DOOR, facing: 0, sits: true, friends: [], quarrels: [], ...changes };
}
const movedTo = (who: Guest, { at, facing, spot }: Pastime): Guest => ({ ...who, at, facing, spot });

/** Where somebody goes, time after time, with the same company. */
function afternoon(me: Guest, others: ReadonlyArray<Guest>, boss?: Room["boss"], seed = 1): Array<Pastime> {
	const rng = new Rng(seed);
	const out = new Array<Pastime>();
	let who = me;
	for (let i = 0; i < 12; i++) {
		const plan = nextPastime(who, { guests: [who, ...others], boss }, rng);
		if (plan === undefined) continue;
		out.push(plan);
		who = movedTo(who, plan);
	}
	return out;
}
const kinds = (all: ReadonlyArray<Pastime>) => all.map(({ spot }) => spotOf(spot)?.kind ?? "nowhere");
const LOU = guest(50, "steady", { at: { x: 53, z: -88 }, spot: "table near", facing: -90 });

describe("Places in the pool hall", () => {
	it("can all be reached from the front door, and nobody stands in the furniture", () => {
		const walls = new RouteMap(DISTRICT_BLOCKS);
		for (const spot of HALL_SPOTS) {
			expect(isClear(spot)).toBe(true);
			expect(walls.connects(ENTRANCE, spot)).toBe(true);
		}
	});

	it("leave room for somebody at every other one", () => {
		const all: ReadonlyArray<Point> = [...HALL_SPOTS, ...BENCH, ...LESSON];
		for (const one of all)
			for (const other of all) if (one !== other) expect(distance(one, other) > ELBOWS).toBe(true);
	});

	it("face what they are for", () => {
		const watch = spotOf("watch")!;
		expect(math.abs(facingTo(watch, ENTRANCE) - watch.facing)).toBeLessThan(6);
		const front = ahead({ at: { x: 0, z: 0 }, facing: 90 }, 4);
		expect(front.x).toBeGreaterThan(3.9);
	});
});

describe("A free afternoon", () => {
	it("never puts two people in one place, in a doorway or on the Boss's toes, whoever they are", () => {
		for (let seed = 1; seed <= 12; seed++) {
			const rng = new Rng(seed * 131);
			const boss = { at: { x: 56, z: -106 }, standing: true };
			let guests: Array<Guest> = [];
			for (let i = 0; i < 7; i++) {
				const trait = ALL[(seed * 5 + i * 3) % ALL.size()];
				guests.push(guest(i + 1, trait, { sits: i % 3 !== 0, at: { x: 40 + i * 4, z: -112 } }));
			}
			for (let turn = 0; turn < 40; turn++) {
				const who = guests[turn % guests.size()];
				const plan = nextPastime(who, { guests, boss }, rng);
				if (plan === undefined) continue;
				expect(plan.stays > 0).toBe(true);
				expect(plan.seated === true && !who.sits).toBe(false);
				if (plan.seated !== true) expect(isClear(plan.at)).toBe(true);
				expect(distance(plan.at, boss.at) > 3.5).toBe(true);
				for (const other of guests) {
					if (other.id === who.id) continue;
					expect(plan.spot !== undefined && plan.spot === other.spot).toBe(false);
					expect(distance(plan.at, spotOf(other.spot) ?? other.at) >= ELBOWS - 0.01).toBe(true);
				}
				guests = guests.map((each) => (each === who ? movedTo(who, plan) : each));
			}
		}
	});

	it("always has something for everybody, alone or not", () => {
		for (const trait of ALL) {
			expect(afternoon(guest(1, trait), []).size()).toBe(12);
			expect(afternoon(guest(1, trait), [LOU]).size()).toBe(12);
		}
	});
});

describe("In the pool hall you can tell", () => {
	it("a Cautious one by the seat, and by the door they look at when they have to stand", () => {
		expect(kinds(afternoon(guest(1, "cautious"), [])).every((kind) => kind === "bench")).toBe(true);
		expect(kinds(afternoon(guest(1, "cautious", { sits: false }), []))[0]).toBe("watch");
	});

	it("Quick Hands by never doing the same thing twice in a row", () => {
		const all = kinds(afternoon(guest(1, "quick"), []));
		for (let i = 1; i < all.size(); i++) expect(all[i] === all[i - 1]).toBe(false);
		expect(new Set(all)).toEqual(new Set(["table", "arcade"]));
	});

	it("a Steady one by the place, which is always the same", () => {
		const all = afternoon(guest(4, "steady"), []);
		expect(new Set(all.map(({ spot }) => spot)).size()).toBe(1);
		expect(afternoon(guest(4, "steady"), [], undefined, 9)[0].spot).toBe(all[0].spot);
		expect(all[0].stays).toBeGreaterThan(300);
	});

	it("a Hothead by the pacing, and by who wants a rematch", () => {
		const all = afternoon(guest(1, "hothead"), [LOU]);
		expect(new Set(kinds(all))).toEqual(new Set(["pace", "table"]));
		expect(all.some(({ line }) => line !== undefined)).toBe(true);
	});

	it("a Loyal one by who they stand next to", () => {
		const boss = { at: { x: 74, z: -112 }, standing: true };
		const me = guest(1, "loyal");
		expect(isDrawnAway(me, { guests: [me], boss }, me.at)).toBe(true);
		const [plan] = afternoon(me, [], boss);
		expect(distance(plan.at, boss.at)).toBeLessThan(FOLLOWS_BEYOND);
		expect(isDrawnAway(me, { guests: [me], boss }, plan.at)).toBe(false);
		// Nobody runs after a Boss who is only passing through.
		expect(isDrawnAway(me, { guests: [me], boss: { ...boss, standing: false } }, me.at)).toBe(false);
	});

	it("a Copycat by doing the very same", () => {
		const boss = { at: { x: 38, z: -85 }, standing: true };
		const [plan] = afternoon(guest(1, "copycat"), [], boss);
		expect(distance(plan.at, boss.at)).toBeLessThan(9);
		expect(plan.facing).toBe(180);
		expect(kinds(afternoon(guest(1, "copycat", { at: { x: 60, z: -110 } }), [LOU]))[0]).toBe("table");
	});

	it("a Lone Wolf by the empty corner", () => {
		expect(kinds(afternoon(guest(1, "loner"), [LOU]))[0]).toBe("corner");
	});

	it("a Grudge Holder by who they keep away from", () => {
		for (let seed = 1; seed < 8; seed++) {
			const all = afternoon(guest(1, "grudge", { quarrels: [50] }), [LOU], undefined, seed);
			for (const { at } of all) expect(distance(at, LOU.at)).toBeGreaterThan(13.9);
		}
	});

	it("a Greedy one by the safe and the till", () => {
		expect(new Set(kinds(afternoon(guest(1, "greedy"), [])))).toEqual(new Set(["safe", "till"]));
	});

	it("a Showoff by the pose under the portraits", () => {
		const [plan] = afternoon(guest(1, "showoff"), []);
		expect(spotOf(plan.spot)?.kind).toBe("portraits");
		expect(plan.mood).toBe("posing");
	});

	it("a Prankster by the fright they give somebody", () => {
		const all = afternoon(guest(1, "prankster", { at: { x: 70, z: -118 } }), [LOU]);
		const trick = all.find(({ startles }) => startles === 50)!;
		expect(trick.sneaks).toBe(true);
		// Behind them, where they cannot see it coming.
		expect(trick.at.x).toBeGreaterThan(LOU.at.x + 2);
	});

	it("a Chatterbox by the company", () => {
		const inez = guest(51, "steady", { at: { x: 49, z: -130 }, spot: "counter" });
		const all = afternoon(guest(1, "chatterbox"), [LOU, inez]);
		for (const { at, line } of all) {
			expect(line).toBeDefined();
			expect(math.min(distance(at, LOU.at), distance(at, inez.at))).toBeLessThan(BESIDE + 0.1);
		}
	});

	it("a Sleepyhead by the snoring", () => {
		const [plan] = afternoon(guest(1, "sleepyhead"), []);
		expect(plan.seated).toBe(true);
		expect(plan.mood).toBe("dozing");
		expect(plan.stays).toBeGreaterThan(60);
	});

	it("friends by standing near each other", () => {
		let near = 0;
		for (let seed = 1; seed <= 30; seed++) {
			const [plan] = afternoon(guest(1, "grudge", { friends: [50] }), [LOU], undefined, seed);
			if (distance(plan.at, LOU.at) < 14) near += 1;
		}
		expect(near).toBeGreaterThan(20);
	});
});
