import { describe, expect, it } from "../framework";
import { distance, Point } from "shared/carry/carryRules";
import { CHARACTERS } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";
import { FOLLOWS_BEYOND, Guest, isDrawnAway, nextPastime, Pastime, Room } from "shared/family/home/freeTime";
import { ahead, BESIDE, ELBOWS, facingTo, isClear, spotOf } from "shared/family/home/hall";
import { habitOf, SOLOS } from "shared/family/home/solo";
import { BENCH, ENTRANCE, HALL_SPOTS, LESSON } from "shared/family/home/spots";
import { PASTS } from "shared/family/people/pasts";
import { STORIES } from "shared/family/people/stories";
import { Rng } from "shared/rng";
import { DISTRICT_BLOCKS } from "shared/world/districtLayout";
import { RouteMap } from "shared/world/routes";

const ALL = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) ALL.push(id);
const DOOR = { x: 46, z: -106 };
/** Nobody's past at all, to see only the trait. */
const NOBODY = "";

function guest(id: number, trait: TraitId, changes: Partial<Guest> = {}): Guest {
	return { id, trait, story: NOBODY, at: DOOR, facing: 0, sits: true, friends: [], quarrels: [], ...changes };
}
const movedTo = (who: Guest, { at, facing, spot }: Pastime): Guest => ({ ...who, at, facing, spot });

/** Where somebody goes, time after time, with the same company. */
function afternoon(
	me: Guest,
	others: ReadonlyArray<Guest>,
	room: Partial<Room> = {},
	seed = 1,
	times = 30,
): Array<Pastime> {
	const rng = new Rng(seed);
	const out = new Array<Pastime>();
	let who = me;
	let last: Pastime | undefined;
	for (let i = 0; i < times; i++) {
		const plan = nextPastime(who, { guests: [who, ...others], ...room }, rng, last);
		if (plan === undefined) continue;
		out.push(plan);
		last = plan;
		who = movedTo(who, plan);
	}
	return out;
}
const kinds = (all: ReadonlyArray<Pastime>) => all.map(({ spot }) => spotOf(spot)?.kind ?? "nowhere");
const gestures = (all: ReadonlyArray<Pastime>) => {
	const seen = new Set<string>();
	for (const { acts } of all) for (const { gesture } of acts ?? []) if (gesture !== undefined) seen.add(gesture);
	return seen;
};
const LOU = guest(50, "steady", { at: { x: 51.6, z: -88 }, spot: "table near", facing: -90 });

describe("Places in the pool hall", () => {
	it("can all be reached from the front door, and nobody stands in the furniture", () => {
		const walls = new RouteMap(DISTRICT_BLOCKS);
		for (const spot of HALL_SPOTS) {
			expect(`${spot.id} ${isClear(spot)}`).toBe(`${spot.id} true`);
			expect(`${spot.id} ${walls.connects(ENTRANCE, spot)}`).toBe(`${spot.id} true`);
		}
	});

	it("leave room for somebody at every other one", () => {
		const all = [...HALL_SPOTS, ...BENCH, ...LESSON];
		for (const one of all)
			for (const other of all) {
				// One person at both machines is meant to be in the way.
				if (one === other || one.id === "both arcades" || other.id === "both arcades") continue;
				const gap = distance(one, other);
				expect(`${one.id}, ${other.id} ${gap > ELBOWS}`).toBe(`${one.id}, ${other.id} true`);
			}
	});

	it("face what they are for", () => {
		const watch = spotOf("watch")!;
		expect(math.abs(facingTo(watch, ENTRANCE) - watch.facing)).toBeLessThan(6);
		const front = ahead({ at: { x: 0, z: 0 }, facing: 90 }, 4);
		expect(front.x).toBeGreaterThan(3.9);
		const middle: Point = { x: 64, z: -113 };
		for (const id of ["game west", "game east", "game south"]) {
			const seat = spotOf(id)!;
			expect(math.abs(math.abs(facingTo(seat, middle)) - math.abs(seat.facing))).toBeLessThan(6);
		}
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
				const story = STORIES[(seed * 7 + i) % STORIES.size()].id;
				guests.push(guest(i + 1, trait, { story, sits: i % 3 !== 0, at: { x: 40 + i * 4, z: -118 } }));
			}
			for (let turn = 0; turn < 60; turn++) {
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
			expect(afternoon(guest(1, trait), []).size()).toBe(30);
			expect(afternoon(guest(1, trait), [LOU]).size()).toBe(30);
		}
	});

	it("is quiet when somebody has fallen", () => {
		for (const trait of ALL) {
			const all = afternoon(guest(1, trait, { story: "allotments" }), [LOU], { somber: true });
			expect(all.some(({ startles, sneaks }) => startles !== undefined || sneaks === true)).toBe(false);
			for (const loud of ["pump", "twist", "laugh", "bow", "thump"]) expect(gestures(all).has(loud)).toBe(false);
		}
	});
});

describe("In the pool hall you can tell", () => {
	/** What only this kind of person is ever seen doing. */
	const GIVEN_AWAY: Record<TraitId, string> = {
		cautious: "peek",
		quick: "rattle the bag",
		steady: "wipe",
		hothead: "thump",
		loyal: "wipe",
		copycat: "think",
		loner: "read",
		grudge: "write",
		greedy: "count",
		showoff: "bow",
		scaredy: "hide",
		prankster: "laugh",
		chatterbox: "phone",
		sleepyhead: "dozing",
	};
	it("every trait by something they do alone", () => {
		for (const trait of ALL) {
			expect(SOLOS[trait].size() > 0).toBe(true);
			const seen = gestures(afternoon(guest(4, trait), [LOU], {}, 3, 60));
			expect(`${trait} ${seen.has(GIVEN_AWAY[trait])}`).toBe(`${trait} true`);
		}
	});

	it("no two traits have the same free afternoon", () => {
		const seen = new Map<string, TraitId>();
		for (const trait of ALL) {
			const all = afternoon(guest(4, trait), [LOU], {}, 3, 60);
			const what = new Set<string>();
			for (const kind of kinds(all)) what.add(kind);
			for (const gesture of gestures(all)) what.add(gesture);
			const key = [...what].sort((a, b) => a < b).join(" ");
			expect(seen.get(key)).toBeUndefined();
			seen.set(key, trait);
		}
	});

	it("a Cautious one by the round: window, front door, back door, always in that order", () => {
		const all = kinds(afternoon(guest(1, "cautious"), [], {}, 2, 60));
		let rounds = 0;
		all.forEach((kind, i) => {
			if (kind !== "front") return;
			if (all[i - 1] === "window") rounds += 1;
			if (i + 1 < all.size()) expect(all[i + 1]).toBe("back");
		});
		expect(rounds).toBeGreaterThan(0);
	});

	it("a Loyal one by who they stand next to", () => {
		const boss = { at: { x: 74, z: -112 }, standing: true };
		const me = guest(1, "loyal");
		expect(isDrawnAway(me, { guests: [me], boss }, me.at)).toBe(true);
		const [plan] = afternoon(me, [], { boss });
		expect(distance(plan.at, boss.at)).toBeLessThan(FOLLOWS_BEYOND);
		expect(isDrawnAway(me, { guests: [me], boss }, plan.at)).toBe(false);
		// Nobody runs after a Boss who is only passing through.
		expect(isDrawnAway(me, { guests: [me], boss: { ...boss, standing: false } }, me.at)).toBe(false);
	});

	it("a Copycat by who they are copying", () => {
		const all = afternoon(guest(1, "copycat"), [LOU]);
		const copies = all.filter((plan) => plan.copies === LOU.id);
		expect(copies.size()).toBeGreaterThan(8);
		for (const { at, facing } of copies) {
			expect(distance(at, LOU.at)).toBeLessThan(BESIDE + 0.1);
			expect(facing).toBe(LOU.facing);
		}
	});

	it("a Grudge Holder by who they keep away from", () => {
		for (let seed = 1; seed < 8; seed++) {
			const me = guest(1, "grudge", { quarrels: [50], story: "tailor's back room" });
			for (const { at } of afternoon(me, [LOU], {}, seed)) expect(distance(at, LOU.at)).toBeGreaterThan(13.9);
		}
	});

	it("a Prankster by the fright they give somebody", () => {
		const all = afternoon(guest(1, "prankster", { at: { x: 70, z: -118 } }), [LOU]);
		const trick = all.find(({ startles }) => startles === 50)!;
		expect(trick.sneaks).toBe(true);
		// Behind them, where they cannot see it coming.
		expect(trick.at.x).toBeGreaterThan(LOU.at.x + 2);
	});

	it("friends by standing near each other", () => {
		let near = 0;
		let far = 0;
		for (let seed = 1; seed <= 40; seed++) {
			const once = (friends: ReadonlyArray<number>) =>
				afternoon(guest(1, "scaredy", { friends, sits: false }), [LOU], { somber: true }, seed, 1)[0];
			if (distance(once([50]).at, LOU.at) < 14) near += 1;
			if (distance(once([]).at, LOU.at) < 14) far += 1;
		}
		expect(near >= far).toBe(true);
	});
});

describe("What people did before", () => {
	it("shows in all thirty of them: an object, a place and two things to say", () => {
		const objects = new Set<string>();
		for (const { id } of STORIES) {
			const past = PASTS[id];
			expect(past).toBeDefined();
			objects.add(past.keepsake);
			if (past.where !== "somebody") expect(HALL_SPOTS.some(({ kind }) => kind === past.where)).toBe(true);
			expect(past.lines[0] === past.lines[1]).toBe(false);
		}
		expect([STORIES.size(), objects.size()]).toEqual([30, 30]);
	});

	it("is something each of them is caught doing, whatever their trait", () => {
		for (const { id } of STORIES) {
			for (const trait of ALL) {
				const me = guest(1, trait, { story: id });
				const all = afternoon(me, [LOU], {}, 5, 40);
				const { lines } = PASTS[id];
				const said = all.some(({ acts }) =>
					(acts ?? []).some(
						({ line }) => line !== undefined && lines.some((each) => each.lower() === line.lower()),
					),
				);
				expect(`${id} ${trait} ${said}`).toBe(`${id} ${trait} true`);
			}
		}
	});

	it("looks different on everybody: the trait changes how it is done", () => {
		const seen = new Set<string>();
		for (const trait of ALL) {
			const acts = habitOf("allotments", trait, new Rng(1));
			seen.add(acts.map(({ gesture, seconds, line }) => `${gesture} ${seconds} ${line}`).join(","));
		}
		expect(seen.size()).toBe(ALL.size());
	});

	it("rubs off on whoever they taught", () => {
		const teacher = guest(9, "steady", { story: "allotments", at: { x: 60, z: -120 } });
		const all = afternoon(guest(1, "steady", { mentor: 9 }), [teacher], {}, 2, 40);
		expect(gestures(all).has("water")).toBe(true);
	});
});
