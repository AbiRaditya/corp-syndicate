import { describe, expect, it } from "../framework";
import { distance } from "shared/carry/carryRules";
import { CHARACTERS } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";
import { Guest, Room } from "shared/family/home/freeTime";
import { ELBOWS, isClear } from "shared/family/home/hall";
import { nextScene, Scene, SCENE_IDS, stage } from "shared/family/home/scenes";
import { STORIES } from "shared/family/people/stories";
import { Rng } from "shared/rng";

const ALL = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) ALL.push(id);

function guest(id: number, trait: TraitId, changes: Partial<Guest> = {}): Guest {
	const story = STORIES[id % STORIES.size()].id;
	const at = { x: 42 + id * 4, z: -120 + (id % 2) * 3 };
	return { id, trait, story, at, facing: 0, sits: true, friends: [], quarrels: [], ...changes };
}

/** Everything a scene has to get right, whoever is in it. */
function check(scene: Scene, room: Room): void {
	const ids = scene.cast.map(({ id }) => id);
	expect(new Set(ids).size()).toBe(ids.size());
	for (const part of scene.cast) {
		if (part.stays !== true) expect(`${scene.id} ${isClear(part.at)}`).toBe(`${scene.id} true`);
		for (const other of scene.cast)
			if (other !== part) expect(distance(other.at, part.at) >= ELBOWS - 0.01).toBe(true);
		for (const other of room.guests)
			if (!ids.includes(other.id)) expect(distance(other.at, part.at) >= ELBOWS - 0.01).toBe(true);
		if (part.stays === true) expect(room.guests.find(({ id }) => id === part.id)!.busy === true).toBe(false);
	}
	let last = 0;
	for (const { at, who, act } of scene.cues) {
		expect(at >= last).toBe(true);
		last = at;
		expect(room.guests.some(({ id }) => id === who)).toBe(true);
		if (act?.line !== undefined) expect(act.line.size() < 60).toBe(true);
	}
	expect(scene.length >= last).toBe(true);
	// A real game takes as long as it takes.
	if (scene.plays === undefined) expect(scene.length).toBeLessThan(50);
	// Nobody says the same thing twice in one scene.
	const said = scene.cues.mapFiltered(({ act }) => act?.line);
	expect(new Set(said).size()).toBe(said.size());
}

const crowd = (seed: number): Room => {
	const guests = new Array<Guest>();
	for (let i = 1; i <= 7; i++) guests.push(guest(i, ALL[(seed * 3 + i * 5) % ALL.size()]));
	return { guests, boss: { at: { x: 48, z: -106 }, standing: true } };
};

describe("Together in the hall", () => {
	it("works with every mix of people", () => {
		const seen = new Set<Scene["id"]>();
		for (let seed = 1; seed <= 80; seed++) {
			const room = crowd(seed);
			const scene = nextScene(room, new Rng(seed * 17), []);
			if (scene === undefined) continue;
			check(scene, room);
			seen.add(scene.id);
		}
		expect(seen.size()).toBeGreaterThan(5);
	});

	it("every trait can play with every other one, unless they would rather be alone", () => {
		for (const one of ALL) {
			for (const two of ALL) {
				const room = { guests: [guest(1, one), guest(2, two)] };
				const scene = stage("dominoes", room.guests[0], room, new Rng(9));
				expect(`${one} ${two} ${scene !== undefined}`).toBe(`${one} ${two} ${two !== "loner"}`);
				if (scene !== undefined) check(scene, room);
			}
		}
		const friends = { guests: [guest(1, "steady", { friends: [2] }), guest(2, "loner")] };
		expect(stage("pool", friends.guests[0], friends, new Rng(1))).toBeDefined();
	});

	it("nobody plays with whoever they argue with, and it comes to words instead", () => {
		const room = { guests: [guest(1, "hothead", { quarrels: [2] }), guest(2, "steady", { quarrels: [1] })] };
		for (const id of SCENE_IDS) {
			const scene = stage(id, room.guests[0], room, new Rng(3));
			expect(`${id} ${scene !== undefined}`).toBe(`${id} ${id === "argument"}`);
		}
		const after = { guests: [guest(1, "hothead", { madeUp: [2] }), guest(2, "steady", { madeUp: [1] })] };
		expect(stage("truce", after.guests[0], after, new Rng(3))).toBeDefined();
	});

	it("comes from what they have been through", () => {
		const both = (changes: Partial<Guest>) => ({ guests: [guest(1, "grudge", changes), guest(2, "steady")] });
		const saved = both({ savedBy: [2] });
		check(stage("coffee", saved.guests[0], saved, new Rng(1))!, saved);
		const taught = both({ mentor: 2 });
		check(stage("lesson", taught.guests[0], taught, new Rng(1))!, taught);
		const strangers = both({});
		expect(stage("coffee", strangers.guests[0], strangers, new Rng(1))).toBeUndefined();
		expect(stage("lesson", strangers.guests[0], strangers, new Rng(1))).toBeUndefined();
	});

	it("leaves everyone alone who has to be somewhere else", () => {
		const room = {
			guests: [guest(1, "quick"), guest(2, "steady", { busy: true }), guest(3, "greedy", { engaged: true })],
		};
		expect(nextScene(room, new Rng(1), [])).toBeUndefined();
	});

	it("wakes a Sleepyhead, and lets a Prankster have it back", () => {
		const nap = { guests: [guest(1, "quick"), guest(2, "sleepyhead", { asleep: true })] };
		check(stage("wake up", nap.guests[0], nap, new Rng(1))!, nap);
		const joke = { guests: [guest(1, "scaredy"), guest(2, "prankster", { at: { x: 58, z: -119 } })] };
		const scene = stage("payback", joke.guests[0], joke, new Rng(1))!;
		check(scene, joke);
		expect(scene.cast[0].sneaks).toBe(true);
	});

	it("sticks to one subject in an argument", () => {
		const room = { guests: [guest(1, "greedy", { quarrels: [2] }), guest(2, "steady", { quarrels: [1] })] };
		for (let seed = 1; seed < 12; seed++) {
			const lines = stage("argument", room.guests[0], room, new Rng(seed))!.cues.mapFiltered(
				({ act }) => act?.line,
			);
			expect(lines.size()).toBe(4);
		}
	});

	it("leaves room for the Boss on the dance floor", () => {
		const boss = { at: { x: 37.6, z: -96.4 }, standing: true };
		const room = { guests: [guest(1, "showoff"), guest(2, "loyal"), guest(3, "copycat")], boss };
		const scene = stage("dance", room.guests[0], room, new Rng(2))!;
		expect(scene).toBeDefined();
		for (const { at } of scene.cast) expect(distance(at, boss.at) >= 3.9).toBe(true);
	});

	it("does not start with the same thing again when there is something else", () => {
		const room = crowd(4);
		let repeats = 0;
		for (let seed = 1; seed < 40; seed++)
			if (nextScene(room, new Rng(seed), ["dominoes"])?.id === "dominoes") repeats += 1;
		expect(repeats).toBe(0);
	});
});
