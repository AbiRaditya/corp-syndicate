import { describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { distance, Point } from "shared/carry/carryRules";
import { chainStep, newStance, finishStrike, PLAIN_SKILL, startStrike } from "shared/combat/melee";
import { CHARACTERS } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";
import { blankFamily, SAVE_VERSION } from "shared/family/familyRules";
import { atRest, BAGS, isStill, landsOnBag, meetsBag, strikeBag, Streak, swingOn } from "shared/family/home/bags";
import { CALLERS, Callers, OPERATOR, PICKS_UP } from "shared/family/home/calls";
import { AT_SAUCER, NESTS, nestOn, SAUCER } from "shared/family/home/cat";
import { thanksFor } from "shared/family/home/coffee";
import { Guest, Room } from "shared/family/home/freeTime";
import { GESTURES, isGesture } from "shared/family/home/gestures";
import { isClear } from "shared/family/home/hall";
import { isInPuddle, SPRAY } from "shared/family/home/hydrant";
import { arc, BIN, canToss, chanceFrom, FARTHEST, NEAREST } from "shared/family/home/paperBall";
import { BEHIND_CAMERA, isInFrame, posed, POSES, sitting } from "shared/family/home/photograph";
import {
	AROUND_PIANO,
	Follower,
	LESSON_TUNE,
	LISTENS,
	MOST_LISTENERS,
	noEarIn,
	pitchOf,
	REPERTOIRE,
	STOOL,
	written,
} from "shared/family/home/piano";
import { recitalFor } from "shared/family/home/recital";
import { bundlesFor, inventory, MOST_BUNDLES } from "shared/family/home/safeBox";
import { inFrontOf, LAP, SEATS, waysToSit } from "shared/family/home/seats";
import { ENTRANCE } from "shared/family/home/spots";
import { KEYS, readToyAsk } from "shared/family/home/toyNews";
import { BETWEEN_TOUCHES, nearestToy, Toy, Turns, UNTIL_THEY_LEAVE } from "shared/family/home/toys";
import { TOY_NOISES } from "shared/family/home/toyNoises";
import { bringUpToDate } from "shared/family/saves";
import { CUTTINGS_KEPT, keepCutting, paperOf } from "shared/jobs/cuttings";
import { Clipping } from "shared/jobs/deeds";
import { Rng } from "shared/rng";
import {
	CRATE_SPOTS,
	DISTRICT_BLOCKS,
	HOME,
	HOME_GATE,
	NIGHT_WINDOW,
	PASSAGES,
	Spot,
} from "shared/world/districtLayout";
import { RouteMap } from "shared/world/routes";

const TRAITS = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) TRAITS.push(id);
const toy = (id: string, x: number, more: Partial<Toy> = {}): Toy => ({ id, at: { x, z: 0 }, label: id, ...more });
const LOU = "boss:1";
const ROSA = "boss:2";

function guest(id: number, trait: TraitId, at: Point, more: Partial<Guest> = {}): Guest {
	return { id, trait, story: "", at, facing: 0, sits: true, friends: [], quarrels: [], ...more };
}
const roomOf = (...traits: ReadonlyArray<TraitId>): Room => ({
	guests: traits.map((trait, index) => guest(index + 1, trait, { x: 52 + index * 4, z: -120 })),
});

describe("Touching things", () => {
	it("is for one person at a time, unless there is room for more", () => {
		const turns = new Turns();
		const stool = toy("stool", 0, { lasts: UNTIL_THEY_LEAVE });
		const wall = toy("wall", 0, { lasts: UNTIL_THEY_LEAVE, room: 2 });
		turns.touch(stool, LOU, 0);
		expect(turns.mayTouch(stool, ROSA, 5)).toBe(false);
		expect(turns.letGo("stool", ROSA)).toBe(false);
		expect(turns.letGo("stool", LOU)).toBe(true);
		expect(turns.mayTouch(stool, ROSA, 5)).toBe(true);
		turns.touch(wall, LOU, 6);
		expect(turns.mayTouch(wall, ROSA, 7)).toBe(true);
		turns.touch(wall, ROSA, 7);
		expect(turns.holdersOf("wall").size()).toBe(2);
		expect(turns.mayTouch(wall, "boss:3", 8)).toBe(false);
	});

	it("cannot be done faster than hands are, however fast somebody presses", () => {
		const turns = new Turns();
		const bell = toy("bell", 0);
		let rung = 0;
		for (let ms = 0; ms < 1000; ms += 10) {
			if (!turns.mayTouch(bell, LOU, ms / 1000)) continue;
			turns.touch(bell, LOU, ms / 1000);
			rung += 1;
		}
		expect(rung).toBeLessThanOrEqual(math.ceil(1 / BETWEEN_TOUCHES));
		// Somebody else has hands of their own, but what needs a rest needs it from everybody.
		const gong = toy("gong", 0, { rests: 5 });
		turns.touch(gong, LOU, 10);
		expect(turns.mayTouch(gong, ROSA, 12)).toBe(false);
		expect(turns.mayTouch(gong, ROSA, 15.1)).toBe(true);
	});

	it("is over by itself when it has a time of its own", () => {
		const turns = new Turns();
		turns.touch(toy("phone", 0, { lasts: 3 }), LOU, 0);
		expect(turns.over(2.9).size()).toBe(0);
		expect(turns.over(3)).toEqual([["phone", LOU]]);
		expect(turns.heldBy(LOU).size()).toBe(0);
	});

	it("means the nearest one within reach, and never one that somebody stands in front of", () => {
		const all = [{ toy: toy("near", 2) }, { toy: toy("far", 3) }, { toy: toy("wide", 9, { reach: 10 }) }];
		const at = { x: 0, z: 0 };
		expect(nearestToy(all, at, math.huge, () => true)?.toy.id).toBe("near");
		expect(nearestToy(all, at, math.huge, (each) => each.toy.id !== "near")?.toy.id).toBe("far");
		expect(nearestToy(all, at, 1.5, () => true)).toBeUndefined();
		const cup = [{ toy: toy("cup", 500, { carried: true }) }];
		expect(nearestToy(cup, at, 4, () => true)?.toy.id).toBe("cup");
	});

	it("only takes what a screen may really ask for", () => {
		expect(readToyAsk({ kind: "key", key: 3 })).toEqual({ kind: "key", key: 3 });
		for (const bad of [{ kind: "key", key: 8 }, { kind: "key", key: 1.5 }, { kind: "key", key: 0 / 0 }, "key", {}])
			expect(readToyAsk(bad)).toBeUndefined();
		expect(readToyAsk({ kind: "up" })).toEqual({ kind: "up" });
	});

	it("is heard from the part of the recording that is meant", () => {
		for (const [id, clip] of pairs(TOY_NOISES)) {
			const { from, to } = clip as { from?: number; to?: number };
			if ((from === undefined) !== (to === undefined)) throw `${id} has half a region`;
			if (from !== undefined && to !== undefined && to <= from) throw `${id} ends before it begins`;
		}
	});
});

describe("Where things stand", () => {
	const walls = new RouteMap(DISTRICT_BLOCKS);
	const places: ReadonlyArray<readonly [string, Point]> = [
		...SEATS.map((seat) => [seat.id, inFrontOf(seat)] as const),
		...BAGS.map((bag) => [bag.label, bag.stand] as const),
		...NESTS.map((nest) => [nest.id, nest.foot] as const),
		["piano", { x: STOOL.x + 2.6, z: STOOL.z - 1.4 }],
		["camera", BEHIND_CAMERA],
		["saucer", AT_SAUCER],
	];

	it("can be walked to, and away from", () => {
		for (const [name, at] of places) expect(`${name} ${walls.connects(HOME, at)}`).toBe(`${name} true`);
	});

	it("is never a doorway, and never in the way of what people need", () => {
		const things: ReadonlyArray<readonly [string, Point]> = [
			...SEATS.map((seat) => [seat.id, seat] as const),
			...BAGS.map((bag) => [bag.label, bag.hook] as const),
			["bin", BIN],
			["saucer", SAUCER],
			["camera", BEHIND_CAMERA],
		];
		const needed: ReadonlyArray<Spot> = [ENTRANCE, HOME, HOME_GATE, NIGHT_WINDOW, ...CRATE_SPOTS];
		for (const [name, { x, z }] of things) {
			for (const { name: way, x0, x1, z0, z1 } of PASSAGES)
				if (x > x0 - 1 && x < x1 + 1 && z > z0 - 2.5 && z < z1 + 2.5) throw `${name} stands in the ${way}`;
			for (const spot of needed) if (distance(spot, { x, z }) < 4) throw `${name} is in the way`;
		}
	});

	it("leaves everybody a seat of their own, and a way to sit on it", () => {
		for (const one of SEATS) {
			for (const other of SEATS)
				if (one !== other && distance(one, other) < LAP) throw `${one.id} sits on ${other.id}`;
			for (const way of waysToSit(one)) expect(isGesture(way)).toBe(true);
		}
	});
});

describe("The piano", () => {
	it("is in tune from one C to the next", () => {
		expect(pitchOf(0)).toBe(1);
		expect(pitchOf(KEYS - 1)).toBeCloseTo(2, 4);
		for (let key = 1; key < KEYS; key++) expect(pitchOf(key)).toBeGreaterThan(pitchOf(key - 1));
		// A fifth, which everybody hears when it is wrong.
		expect(pitchOf(4)).toBeCloseTo(1.4983, 3);
	});

	it("shows the way through a tune, and forgives every wrong key", () => {
		const follower = new Follower(LESSON_TUNE);
		const { notes } = LESSON_TUNE;
		notes.forEach(([key], index) => {
			expect(follower.wanted()).toBe(key);
			expect(follower.press((key + 1) % KEYS)).toBe(false);
			expect(follower.press(key)).toBe(index === notes.size() - 1);
		});
		expect(follower.share()).toBe(0);
	});

	it("only ever asks for keys there are", () => {
		for (const { name, notes } of REPERTOIRE)
			for (const [key, beats] of notes) if (key < 0 || key >= KEYS || beats <= 0) throw name;
		const tune = written(LESSON_TUNE, () => false);
		for (let i = 1; i < tune.size(); i++) expect(tune[i][0]).toBeGreaterThan(tune[i - 1][0]);
		const slips = written(LESSON_TUNE, () => true);
		expect(slips.filter(([, key], index) => key === tune[index][1]).size()).toBe(0);
	});

	it("brings people over, each to a place of their own, and never more than there is room for", () => {
		const scene = recitalFor(roomOf("steady", "loyal", "quick", "showoff", "greedy", "hothead"), new Rng(3))!;
		expect(scene.cast.size()).toBe(MOST_LISTENERS);
		for (const one of scene.cast) {
			expect(isClear(one.at)).toBe(true);
			expect(distance(one.at, STOOL)).toBeGreaterThan(3);
			for (const other of scene.cast) if (one !== other) expect(distance(one.at, other.at)).toBeGreaterThan(2.9);
		}
		expect(AROUND_PIANO.every(isClear)).toBe(true);
		for (const trait of TRAITS) expect(isGesture(LISTENS[trait])).toBe(true);
	});

	it("drives away one person with no ear for it, and nobody when there is only one", () => {
		const scene = recitalFor(roomOf("loyal", "grudge", "loner"), new Rng(1))!;
		expect(scene.cues.filter((cue) => cue.leaves === true).map(({ who }) => who)).toEqual([2]);
		expect(noEarIn([{ id: 4, trait: "grudge" }])).toBeUndefined();
		expect(recitalFor(roomOf("grudge"), new Rng(1))!.cues.some((cue) => cue.leaves === true)).toBe(false);
	});

	it("does not call whoever is hurt or busy", () => {
		const room: Room = {
			guests: [guest(1, "loyal", HOME, { busy: true }), guest(2, "loyal", HOME, { engaged: true })],
		};
		expect(recitalFor(room, new Rng(1))).toBeUndefined();
	});
});

describe("A cup of coffee", () => {
	it("is taken differently by everybody, and too much of it is too much", () => {
		const said = new Set<string>();
		for (const trait of TRAITS) {
			const acts = thanksFor(trait, 0, new Rng(2));
			expect(acts[0].eyes).toBe("boss");
			said.add(acts[0].line!);
			expect(acts.some(({ gesture }) => gesture === "sip")).toBe(true);
			expect(thanksFor(trait, 2, new Rng(2))[0].gesture).toBe("tremble");
			expect(thanksFor(trait, 40, new Rng(2))[0].line !== undefined).toBe(true);
		}
		expect(said.size()).toBe(TRAITS.size());
	});
});

describe("The bags", () => {
	const push = (id: "heavy" | "speed", strike: "light" | "heavy") => {
		const swing = atRest();
		strikeBag(swing, id, { x: 0, z: 1 }, strike);
		let most = 0;
		let knocks = 0;
		let seconds = 0;
		while (!isStill(swing) && seconds < 30) {
			if (swingOn(swing, id, 1 / 60) > 1) knocks += 1;
			most = math.max(most, math.abs(swing.z));
			seconds += 1 / 60;
		}
		return { most, knocks, seconds, aside: swing.x };
	};

	it("swing farther for a heavy strike, and always come to rest", () => {
		const [light, heavy] = [push("heavy", "light"), push("heavy", "heavy")];
		expect(heavy.most).toBeGreaterThan(light.most * 2);
		expect(light.most).toBeGreaterThan(0.12);
		expect(heavy.seconds).toBeLessThan(8);
		expect(heavy.aside).toBe(0);
	});

	it("rattle against the board when they are small", () => {
		const { knocks, most } = push("speed", "light");
		expect(knocks).toBeGreaterThan(1);
		expect(most).toBeLessThanOrEqual(1.2001);
	});

	it("behave the same on a slow phone as on a fast one", () => {
		const [fast, slow] = [atRest(), atRest()];
		for (const each of [fast, slow]) strikeBag(each, "heavy", { x: 1, z: 0 }, "heavy");
		for (let i = 0; i < 60; i++) swingOn(fast, "heavy", 1 / 60);
		for (let i = 0; i < 15; i++) swingOn(slow, "heavy", 1 / 15);
		expect(math.abs(fast.x - slow.x)).toBeLessThan(0.01);
	});

	it("are only hit from where a fist gets to, and towards them", () => {
		for (const bag of BAGS) {
			const [dx, dz] = [bag.hook.x - bag.stand.x, bag.hook.z - bag.stand.z];
			const far = math.sqrt(dx * dx + dz * dz);
			const way = { x: dx / far, z: dz / far };
			expect(meetsBag(bag, bag.stand, way)).toBe(true);
			expect(meetsBag(bag, bag.stand, { x: -way.x, z: -way.z })).toBe(false);
			expect(meetsBag(bag, { x: bag.stand.x - way.x * 4, z: bag.stand.z - way.z * 4 }, way)).toBe(false);
		}
	});

	it("keep a row of strikes going, like anybody who is hit", () => {
		const stance = newStance();
		const seen = new Array<number>();
		let now = 0;
		for (let i = 0; i < 3; i++) {
			const lands = startStrike(stance, "fists", "light", now)!;
			const step = chainStep(stance);
			seen.push(step);
			// The fight thinks there was nothing there.
			finishStrike(stance, "fists", false, lands, PLAIN_SKILL);
			landsOnBag(stance, "fists", "light", step, lands, PLAIN_SKILL);
			now = stance.until;
		}
		expect(seen).toEqual([0, 1, 2]);
	});

	it("count hits in a row, and remember the most", () => {
		const streak = new Streak();
		for (let i = 0; i < 5; i++) streak.hit(i);
		expect([streak.count, streak.best]).toEqual([5, 5]);
		expect(streak.hit(20)).toBe(false);
		expect([streak.count, streak.best]).toEqual([1, 5]);
	});
});

describe("The Ironvale Ledger", () => {
	const story = (headline: string): Clipping => ({ headline, text: "So they say." });

	it("keeps the last few things this family was in it for, and the same one only once", () => {
		const cuttings = new Array<Clipping>();
		for (let i = 0; i < 9; i++) keepCutting(cuttings, story(`NIGHT ${i}`));
		keepCutting(cuttings, story("NIGHT 8"));
		expect(cuttings.size()).toBe(CUTTINGS_KEPT);
		expect(cuttings[CUTTINGS_KEPT - 1].headline).toBe("NIGHT 8");
	});

	it("has the newest first, and something about the town every day", () => {
		const cuttings = [story("OLD"), story("NEW")];
		const today = paperOf(cuttings, 3);
		expect([today[0].headline, today[1].headline]).toEqual(["NEW", "OLD"]);
		expect(today.size()).toBe(3);
		expect(paperOf([], 3).size()).toBe(2);
		expect(paperOf([], 3)[0].headline === paperOf([], 4)[0].headline).toBe(false);
	});

	it("gives a family from an older save a cutting, and touches nothing else", () => {
		const state = knownFamily("Marlowe", 0);
		const old = state as unknown as Record<string, unknown>;
		state.opened = true;
		state.cash = 777;
		state.version = 4;
		old.cuttings = undefined;
		bringUpToDate(state);
		expect([state.version, state.cash, state.cuttings.size()]).toEqual([SAVE_VERSION, 777, 1]);
		const kept = state.cuttings[0];
		bringUpToDate(state);
		expect(state.cuttings[0] === kept).toBe(true);
		expect(state.photograph).toBeUndefined();
		const fresh = blankFamily("New");
		(fresh as unknown as Record<string, unknown>).cuttings = undefined;
		fresh.version = 4;
		bringUpToDate(fresh);
		expect(fresh.cuttings.size()).toBe(0);
	});
});

describe("The photograph", () => {
	it("has room for everybody in front of the wall, and a face for every kind of person", () => {
		const scene = sitting(roomOf("steady", "loyal", "quick", "showoff", "greedy", "hothead", "scaredy"), 0)!;
		expect(scene.cast.size()).toBeGreaterThan(5);
		for (const one of scene.cast) {
			expect(isInFrame(one.at)).toBe(true);
			expect(isClear(one.at)).toBe(true);
			for (const other of scene.cast) if (one !== other) expect(distance(one.at, other.at)).toBeGreaterThan(2.3);
		}
		for (const trait of TRAITS) expect(isGesture(POSES[trait])).toBe(true);
		expect(sitting({ guests: [] }, 0)).toBeUndefined();
	});

	it("is not for whoever is under the cloth", () => {
		expect(isInFrame(BEHIND_CAMERA)).toBe(false);
		const { across, back, id } = posed(0, "say cheese", { x: 78.04, z: -96.61 });
		expect([id, across, back]).toEqual([0, -2, 0.6]);
	});
});

describe("Small things", () => {
	it("call everybody once before anybody calls twice", () => {
		const rng = new Rng(9);
		const callers = new Callers((most) => rng.nextInteger(0, most - 1));
		const heard = new Set<string>();
		for (let i = 0; i < CALLERS.size(); i++) heard.add(callers.next().who);
		expect(heard.size()).toBe(CALLERS.size());
		for (const { lines } of [...CALLERS, ...OPERATOR]) expect(lines.size()).toBeGreaterThan(0);
		expect(PICKS_UP.size()).toBeGreaterThan(2);
	});

	it("make a paper ball harder from farther away, and only towards the bin", () => {
		expect(chanceFrom(NEAREST)).toBeGreaterThan(chanceFrom(FARTHEST));
		const from = { x: BIN.x + 7, z: BIN.z };
		expect(canToss(from, { x: -1, z: 0 })).toBe(true);
		expect(canToss(from, { x: 1, z: 0 })).toBe(false);
		expect(canToss({ x: BIN.x + 2, z: BIN.z }, { x: -1, z: 0 })).toBe(false);
		const way = arc(new Vector3(0, 4, 0), new Vector3(8, 2, 0));
		expect(way[0].Y).toBeCloseTo(4, 3);
		expect(way[way.size() - 1].Y).toBeCloseTo(2, 3);
		expect(way[6].Y).toBeGreaterThan(5);
	});

	it("show more of more money, and a moth of none", () => {
		expect([bundlesFor(0), bundlesFor(1)]).toEqual([0, 1]);
		expect(bundlesFor(9000)).toBeGreaterThan(bundlesFor(600));
		expect(bundlesFor(9e8)).toBe(MOST_BUNDLES);
		expect(inventory(0, 0)).toContain("moth");
		expect(inventory(1234, 1)).toContain("$1,234");
	});

	it("let the cat sleep somewhere else every day, and everywhere in the end", () => {
		for (let block = 0; block < 12; block++) {
			const seen = new Set<string>();
			for (let day = 20000; day < 20000 + NESTS.size(); day++) {
				expect(nestOn(day, block).id === nestOn(day + 1, block).id).toBe(false);
				seen.add(nestOn(day, block).id);
			}
			expect(seen.size()).toBe(NESTS.size());
		}
	});

	it("wet only the road", () => {
		const { puddle } = SPRAY;
		expect(isInPuddle(puddle)).toBe(true);
		expect(isInPuddle(SPRAY.at)).toBe(false);
		expect(math.abs(puddle.x) + puddle.wide / 2).toBeLessThan(20);
	});

	it("all have a body to go with them", () => {
		for (const [id, { beats }] of pairs(GESTURES)) if (beats.size() === 0) throw id;
	});
});
