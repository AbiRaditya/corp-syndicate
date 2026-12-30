import { beforeEach, describe, expect, it } from "../framework";
import { evenScores, knownFamily, plainFace } from "../people";
import { MELEE, strikeDamage } from "shared/combat/weapons";
import { statsOf, TRAITS } from "shared/family/crewTraits";
import { giveMark, newFamily, rateOf, talentsOf, train } from "shared/family/familyRules";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { applyOutcome, lineupOf, Outcome } from "shared/family/operations";
import {
	ATTRIBUTES,
	dealScores,
	drawTalents,
	handOf,
	orderDelayBeside,
	rallyOf,
	STARTING_SCORES,
} from "shared/family/people/attributes";
import { applicants, firstWanted, laterWanted, newPerson, TRAIT_LIST } from "shared/family/people/generate";
import { describePractice, nextBenefit, rankAt } from "shared/family/people/practice";
import { previewOf } from "shared/family/people/preview";
import { SHARED_MEMORIES, STORIES, storyOf } from "shared/family/people/stories";
import { Rng } from "shared/rng";

let state: FamilyState;
let sam: Recruit;

function total(recruit: Recruit): number {
	return ATTRIBUTES.reduce((sum, id) => sum + recruit.scores[id], 0);
}

function outcome(over: Partial<Outcome> = {}): Outcome {
	return {
		id: "one",
		title: "Payroll Run",
		progress: "paid",
		lineup: lineupOf(state, "field"),
		minutes: 2,
		pay: { cash: 300, crates: 1 },
		hurt: [],
		rescuers: [],
		now: 0,
		...over,
	};
}

describe("Drawing a family", () => {
	it("starts with two different specialties who know each other, never the same way twice in a row", () => {
		const pairsSeen = new Set<string>();
		for (let seed = 1; seed <= 60; seed++) {
			const family = newFamily("Kings", 0, new Rng(seed * 7919));
			const [a, b] = family.recruits;
			expect(a.specialty === b.specialty).toBe(false);
			expect(a.name.split(" ")[0] === b.name.split(" ")[0]).toBe(false);
			expect(a.story === b.story).toBe(false);
			expect(handOf(a.scores) === handOf(b.scores)).toBe(false);
			expect(family.sharedMemory.find(a.name.split(" ")[0], 1, true)[0]).toBeDefined();
			expect(family.sharedMemory.find("{", 1, true)[0]).toBeUndefined();
			expect([a.assignment, b.assignment]).toEqual(["field", "field"]);
			pairsSeen.add(`${a.specialty} ${b.specialty}`);
		}
		expect(pairsSeen.size()).toBe(12);
	});

	it("offers both missing specialties first, and one the family has", () => {
		for (let seed = 1; seed <= 30; seed++) {
			const family = newFamily("Kings", 0, new Rng(seed * 104_729));
			const rng = new Rng(seed);
			const faces = applicants(family, firstWanted(family, rng), rng);
			expect(faces.size()).toBe(3);
			const have = family.recruits.map((each) => each.specialty);
			expect(faces.filter((face) => !have.includes(face.specialty)).size()).toBe(2);
			const names = [...family.recruits, ...faces].map((each) => each.name.split(" ")[0]);
			expect(new Set(names).size()).toBe(5);
			expect(new Set([...family.recruits, ...faces].map((each) => each.story)).size()).toBe(5);
		}
	});

	it("brings three different specialties later on", () => {
		expect(new Set(laterWanted(new Rng(3))).size()).toBe(3);
	});

	it("deals everybody the same ten scores in another order", () => {
		const rng = new Rng(11);
		const taken = new Set<string>();
		for (let i = 0; i < 40; i++) {
			const scores = dealScores(rng, taken);
			const hand = handOf(scores);
			expect(taken.has(hand)).toBe(false);
			taken.add(hand);
			const dealt = ATTRIBUTES.map((id) => scores[id]);
			dealt.sort((a, b) => a < b);
			expect(dealt).toEqual([...STARTING_SCORES]);
			expect(dealt.reduce((sum, score) => sum + score, 0)).toBe(500);
		}
	});

	it("hides a weakness first and never their best score", () => {
		const rng = new Rng(5);
		for (let i = 0; i < 60; i++) {
			const scores = dealScores(rng);
			const [first, second] = drawTalents(scores, rng);
			expect(scores[first]).toBeLessThan(50);
			expect(scores[second]).toBeLessThan(61);
			expect(first === second).toBe(false);
		}
	});

	it("draws every trait there is, and none of them more than the others", () => {
		const drawn = new Map<string, number>();
		const rng = new Rng(11);
		const each = 200;
		for (let n = 0; n < TRAIT_LIST.size() * each; n++) {
			const { trait } = newPerson([], "driver", rng);
			drawn.set(trait, (drawn.get(trait) ?? 0) + 1);
		}
		let known = 0;
		for (const [trait] of pairs(TRAITS)) {
			known += 1;
			expect((drawn.get(trait) ?? 0) > each * 0.7).toBe(true);
			expect((drawn.get(trait) ?? 0) < each * 1.3).toBe(true);
		}
		expect([known, TRAIT_LIST.size()]).toEqual([14, 14]);
	});

	it("keeps going when every story has been told", () => {
		const known = STORIES.map((story, index) => ({ name: `Person${index} Test`, story: story.id }));
		expect(storyOf(newPerson(known, "fixer", new Rng(2)).story)).toBeDefined();
	});

	it("has whole stories that read well after a name", () => {
		expect(STORIES.size()).toBeGreaterThan(24);
		expect(new Set(STORIES.map((each) => each.id)).size()).toBe(STORIES.size());
		for (const { before, wants, object, habit, voice, mark } of STORIES) {
			for (const text of [before, wants, object, habit, voice, mark]) expect(text.size()).toBeGreaterThan(8);
			// These follow "Wants to", "Always carries" and a name.
			for (const text of [wants, object, habit, mark]) expect(text.sub(1, 1)).toBe(text.sub(1, 1).lower());
		}
		for (const memory of SHARED_MEMORIES) {
			expect(memory.find("{a}", 1, true)[0]).toBeDefined();
			expect(memory.find("{b}", 1, true)[0]).toBeDefined();
		}
	});
});

describe("What a score does", () => {
	const at = (id: keyof Recruit["scores"], score: number, over: Partial<Recruit> = {}) =>
		statsOf({ ...sam, ...over, scores: { ...evenScores(), [id]: score } }, "none");

	beforeEach(() => {
		state = knownFamily("Kings", 0);
		sam = { ...state.recruits[1], specialty: "driver", trait: "steady" };
	});

	it("matches the design's table at 50 and at 100", () => {
		const bat = (score: number) => strikeDamage("bat", "heavy", at("strength", score).strength);
		expect([bat(50), bat(55), bat(60), bat(100)]).toEqual([35, 35, 36, 39]);
		expect(strikeDamage("bat", "light", at("strength", 100).strength)).toBe(22);
		expect(at("agility", 100).sprint).toBeCloseTo(19, 5);
		expect(at("endurance", 100).health).toBe(110);
		expect([at("accuracy", 50).aimDegrees, at("accuracy", 100).aimDegrees]).toEqual([4, 2]);
		expect(at("reflexes", 100).reaction).toBeCloseTo(0.4, 5);
		expect(at("intelligence", 100).rerouteSeconds).toBeCloseTo(1, 5);
		expect(at("intelligence", 100).shutterSeconds).toBeCloseTo(3.2, 5);
		expect([at("perception", 50).sight, at("perception", 100).sight]).toEqual([45, 55]);
		expect(at("composure", 100).flinchDegrees).toBeCloseTo(1, 5);
		expect([orderDelayBeside(40), orderDelayBeside(50)]).toEqual([0.5, 0.5]);
		expect(orderDelayBeside(100)).toBeCloseTo(0.35, 5);
		expect([18 + rallyOf(50), 18 + rallyOf(100)]).toEqual([20.5, 23]);
	});

	it("earns ten dollars more at a business with 100 Charisma", () => {
		const capo = { ...sam, level: 7, invested: 3 };
		expect(rateOf(capo)).toBe(95);
		expect(rateOf({ ...capo, scores: { ...evenScores(), charisma: 100 } })).toBe(105);
	});

	it("gives Eddie the numbers in the design", () => {
		const eddie: Recruit = {
			...sam,
			specialty: "lookout",
			trait: "cautious",
			firearms: 10,
			scores: { ...evenScores(), reflexes: 65, perception: 45, accuracy: 80, composure: 40 },
		};
		const stats = statsOf(eddie, "none");
		expect(stats.sight).toBe(46);
		expect(stats.reaction).toBeCloseTo(0.54, 5);
		expect(stats.aimDegrees).toBeCloseTo(2.24, 5);
		expect(stats.aimDegrees + stats.flinchDegrees).toBeCloseTo(5.64, 5);
		expect(statsOf({ ...eddie, firearms: 0 }, "none").aimDegrees).toBeCloseTo(2.8, 5);
	});

	it("shortens a missed heavy and the guard's rest with practice, down to half a second", () => {
		const master = statsOf({ ...sam, melee: 10 }, "none");
		expect(master.heavyMissSeconds).toBeCloseTo(0.65, 5);
		expect(master.guardResetSeconds).toBeCloseTo(0.8, 5);
		const enforcer = { ...sam, melee: 10, specialty: "enforcer" as const, perks: ["quick-recovery"] };
		expect(statsOf(enforcer, "none").heavyMissSeconds).toBeCloseTo(0.5, 5);
		expect(statsOf({ ...sam, firearms: 6 }, "none").reloadSooner).toBeCloseTo(0.15, 5);
	});

	it("never changes what a weapon can do", () => {
		expect(MELEE.bat.reach).toBe(7);
		expect(at("strength", 100).blocks).toBe(2);
		expect(at("reflexes", 100).parrySeconds).toBe(0.2);
	});
});

describe("Promotions", () => {
	beforeEach(() => {
		state = knownFamily("Kings", 0);
		sam = state.recruits[1];
		sam.scores = { ...evenScores(), strength: 50, composure: 40, accuracy: 60, charisma: 50 };
		sam.talents = ["composure", "accuracy"];
	});

	it("bring two points each, a talent at three and another at five, and 580 in all", () => {
		sam.scores = dealScores(new Rng(3));
		sam.talents = drawTalents(sam.scores, new Rng(4));
		const [first, second] = [...sam.talents];
		const before = { ...sam.scores };
		giveMark(sam);
		expect([sam.level, sam.points, talentsOf(sam).size()]).toEqual([2, 2, 0]);
		giveMark(sam);
		expect(talentsOf(sam)).toEqual([first]);
		expect(sam.scores[first]).toBe(before[first] + 10);
		giveMark(sam);
		giveMark(sam);
		expect(talentsOf(sam)).toEqual([first, second]);
		while (giveMark(sam)) {
			// All the way to Capo.
		}
		expect([sam.level, sam.points]).toEqual([7, 12]);
		expect(total(sam)).toBe(520);
		for (const id of ATTRIBUTES) {
			while (sam.points > 0 && sam.scores[id] < 100) train(state, sam.id, { [id]: 1 });
		}
		expect(total(sam)).toBe(580);
	});

	it("only spend what they have, in whole points, up to 100", () => {
		expect(train(state, sam.id, { strength: 1 })).toBe("Not enough points");
		sam.points = 12;
		expect(train(state, sam.id, {})).toBe("Choose what to train first");
		expect(train(state, sam.id, { strength: 0.5 })).toBeDefined();
		expect(train(state, sam.id, { strength: -1, agility: 1 })).toBeDefined();
		expect(train(state, sam.id, { strength: 11 })).toBe("Strength can't go higher");
		expect(train(state, sam.id, { strength: 1, agility: 1 })).toBeUndefined();
		expect([sam.scores.strength, sam.scores.agility, sam.points]).toEqual([55, 55, 10]);
	});

	it("say so when rounding would swallow a point", () => {
		sam.weapon = "bat";
		const one = previewOf(sam, "strength", 1);
		expect(one.note).toBe("Next damage increase at 60 Strength");
		const two = previewOf(sam, "strength", 2);
		expect(two.later?.find("36 heavy", 1, true)[0]).toBeDefined();
		expect(two.note).toBeUndefined();
		expect(previewOf(sam, "leadership", 0).later).toBeUndefined();
		expect(previewOf(sam, "charisma", 2).later).toBe("$22 every two minutes");
	});
});

describe("Practice", () => {
	beforeEach(() => {
		state = knownFamily("Kings", 0);
		sam = state.recruits[1];
	});

	it("climbs at 1, 3, 6 and 10 credits", () => {
		expect([0, 1, 2, 3, 5, 6, 9, 10, 40].map((credits) => rankAt(credits))).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
		expect(describePractice(5)).toBe("Skilled · 5 of 6 toward Expert");
		expect(nextBenefit("melee", 3)).toBe("Expert: guard reset from 0.90 to 0.85 seconds");
		expect(nextBenefit("firearms", 10)).toBeUndefined();
	});

	it("gives one credit per skill for each operation they come through, however often they used it", () => {
		const used = [
			{ id: sam.id, skill: "melee" as const },
			{ id: sam.id, skill: "melee" as const },
			{ id: sam.id, skill: "firearms" as const },
		];
		const report = applyOutcome(state, outcome({ practiced: used }), new Rng(1))!;
		expect([sam.melee, sam.firearms]).toEqual([1, 1]);
		expect(state.recruits[0].melee).toBe(0);
		expect(report.lines.some((line) => line.text === "Lou Kowal is now trained in melee")).toBe(true);
	});

	it("gives nothing for practice, a loss or a stand-in raid, nor to anyone who fell", () => {
		const practiced = [{ id: sam.id, skill: "melee" as const }];
		applyOutcome(state, outcome({ id: "a", progress: "none", practiced }), new Rng(1));
		applyOutcome(state, outcome({ id: "b", progress: "npc raid", practiced }), new Rng(1));
		expect(sam.melee).toBe(0);
		sam.fellAt = 0;
		applyOutcome(state, outcome({ id: "c", practiced }), new Rng(1));
		expect(sam.melee).toBe(0);
		sam.fellAt = undefined;
		applyOutcome(state, outcome({ id: "d", progress: "takeover", practiced }), new Rng(1));
		expect(sam.melee).toBe(1);
	});
});

describe("A plain face", () => {
	it("is average in everything", () => {
		expect(plainFace().scores.strength).toBe(50);
	});
});
