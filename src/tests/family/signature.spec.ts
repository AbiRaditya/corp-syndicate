import { describe, expect, it } from "../framework";
import { TICS } from "shared/family/home/solo";
import { PASTS } from "shared/family/people/pasts";
import { tellId } from "shared/family/home/tells";
import { plainFace } from "../people";
import { CHARACTERS } from "shared/crew/traits";
import { TraitId } from "shared/family/familyTypes";
import { attempt, hide, TELLS } from "shared/family/home/games";
import {
	beatAt,
	GestureId,
	GESTURES,
	hopAt,
	isGesture,
	readGesture,
	secondsOf,
	writeGesture,
} from "shared/family/home/gestures";
import { describeSignature, mannerOf, readManner, signatureOf } from "shared/family/home/signature";
import { drawOutfit, newWardrobe } from "shared/family/wardrobe/outfit";
import { MOST_TEXT } from "shared/tags";
import { Rng } from "shared/rng";

const ALL = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) ALL.push(id);
const person = (id: number, trait: TraitId = "steady", hat: "none" | "fedora" = "none") => {
	const { wardrobe } = plainFace();
	return { id, trait, wardrobe: { ...wardrobe, home: { ...wardrobe.home, hat } } };
};

describe("Who somebody is, without reading a name", () => {
	it("is never the same twice in a family, even when everybody has the same trait", () => {
		// Twelve people at most at a time, handed out over a very long career.
		for (let first = 1; first < 300; first += 7) {
			const seen = new Set<string>();
			for (let id = first; id < first + 50; id++) {
				const { lean, walk } = signatureOf(person(id));
				seen.add(`${lean} ${walk}`);
			}
			expect(seen.size()).toBe(50);
		}
	});

	it("sets neighbors apart in the way they walk, lean and say hello", () => {
		for (let id = 1; id < 40; id++) {
			const [one, two] = [signatureOf(person(id)), signatureOf(person(id + 1))];
			expect(one.walk === two.walk || one.lean === two.lean).toBe(false);
			expect(one.greeting.gesture === two.greeting.gesture).toBe(false);
		}
	});

	it("stays the same for life", () => {
		expect(mannerOf(person(7, "hothead"))).toBe(mannerOf(person(7, "hothead")));
		expect(describeSignature(person(7, "hothead"))).toBe(describeSignature(person(7, "hothead")));
	});

	it("gives everyone with a hat something to do with it", () => {
		let tips = 0;
		for (let id = 1; id <= 16; id++) {
			expect(signatureOf(person(id)).greeting.gesture === "tip hat").toBe(false);
			if (signatureOf(person(id, "steady", "fedora")).greeting.gesture === "tip hat") tips += 1;
		}
		expect(tips).toBeGreaterThan(0);
	});

	it("fits on a body and is read back the same", () => {
		for (const trait of ALL) {
			const written = mannerOf(person(11, trait));
			expect(written.size() <= MOST_TEXT).toBe(true);
			expect(readManner(written)).toBeDefined();
		}
		expect(readManner("nobody/9/9")).toBeUndefined();
		expect(readManner(undefined)).toBeUndefined();
	});

	it("reads as plain sentences", () => {
		expect(describeSignature(person(1, "grudge"))).toBe(
			"Stands with crossed arms and a long look. Walks as if somebody were counting. Says hello with a finger pointed right at you.",
		);
	});
});

describe("Gestures", () => {
	it("go through every pose and then stop, or start over", () => {
		for (const [id, { beats, loops }] of pairs(GESTURES)) {
			expect(beats.size() > 0).toBe(true);
			expect(beatAt(id, 0)).toBe(beats[0]);
			const after = beatAt(id, secondsOf(id) + 0.01);
			if (loops === true) expect(after).toBeDefined();
			else expect(after).toBeUndefined();
		}
	});

	it("can be seen twice in a row", () => {
		const id: GestureId = "tip hat";
		expect(writeGesture(id, 1) === writeGesture(id, 2)).toBe(false);
		expect(readGesture(writeGesture(id, 41))).toBe(id);
		expect(readGesture("startled")).toBe("startled");
		expect(readGesture("nonsense#2")).toBeUndefined();
	});
});

describe("Which hand", () => {
	const often = (trait: TraitId, rounds = 2000) => {
		const rng = new Rng(77);
		const seen = [0, 0, 0];
		for (let i = 0; i < rounds; i++) seen[hide(trait, rng).hidden] += 1;
		return seen.map((each) => each / rounds);
	};
	it("is fair between left and right, and empty as often as it should be", () => {
		for (const trait of ALL) {
			const [left, right, neither] = often(trait);
			expect(math.abs(left - right)).toBeLessThan(0.06);
			expect(math.abs(neither - TELLS[trait].neither / 100)).toBeLessThan(0.05);
		}
	});

	it("can be read by whoever knows them", () => {
		const rng = new Rng(5);
		for (const trait of ALL) {
			const { means } = TELLS[trait];
			for (let i = 0; i < 60; i++) {
				const { hidden, shown, text } = hide(trait, rng);
				expect(text.find("{", 1, true)[0]).toBeUndefined();
				// It is in what they do now, not in what is written.
				expect(isGesture(tellId(trait, shown))).toBe(true);
				if (hidden === 2 || means === "nothing") continue;
				expect(`${trait} ${shown === hidden}`).toBe(`${trait} ${means === "true"}`);
			}
		}
	});
});

describe("A careful throw", () => {
	it("works out more often the more careful it is, and never on nonsense", () => {
		const rng = new Rng(3);
		const share = (way: number) => {
			let good = 0;
			for (let i = 0; i < 1000; i++) if (attempt(way, rng)!.good) good += 1;
			return good / 1000;
		};
		const [careful, hard, silly] = [share(0), share(1), share(2)];
		expect(careful > hard && hard > silly && silly > 0.15).toBe(true);
		expect(attempt(3, rng)).toBeUndefined();
		expect(attempt(0.5, rng)).toBeUndefined();
	});
});

describe("Old outfits", () => {
	it("still give everybody a signature", () => {
		const wardrobe = newWardrobe(drawOutfit(30, new Rng(4)));
		expect(signatureOf({ id: 1, trait: "quick", wardrobe }).stance).toBeDefined();
	});
});

describe("What people do when they do nothing", () => {
	it("is something else for every trait, and something real", () => {
		const seen = new Set<string>();
		for (const trait of ALL) {
			const { gesture } = TICS[trait];
			expect(isGesture(gesture)).toBe(true);
			seen.add(gesture!);
		}
		expect(seen.size()).toBe(ALL.size());
	});
	it("shows a past from across the room, and never the same one twice", () => {
		const seen = new Set<string>();
		for (const [story, { gesture, answer }] of pairs(PASTS)) {
			expect(`${story} ${isGesture(gesture)}`).toBe(`${story} true`);
			expect(`${story} ${seen.has(gesture)}`).toBe(`${story} false`);
			if (answer !== undefined) expect(isGesture(answer)).toBe(true);
			seen.add(gesture);
		}
	});
	it("goes up and comes down again", () => {
		expect(hopAt(writeGesture("stamp", 3, true), 0.17) > 0.6).toBe(true);
		expect(hopAt(writeGesture("stamp", 3, true), 0.5)).toBe(0);
		expect(hopAt(writeGesture("stamp", 3), 0.17)).toBe(0);
		expect(readGesture(writeGesture("tell quick 1", 7, true))).toBe("tell quick 1");
	});
});
