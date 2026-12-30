import { describe, expect, it } from "../framework";
import { distance } from "shared/carry/carryRules";
import { assign } from "shared/crew/choose";
import { OUTBURSTS } from "shared/crew/lines";
import { apart } from "shared/crew/routes";
import { followSpots, likedSpot } from "shared/crew/spots";
import { Helper, Situation, Task } from "shared/crew/tasks";
import { CHARACTERS, Work } from "shared/crew/traits";
import { NORMAL_STATS, MANNERS, statsOf, TRAITS } from "shared/family/crewTraits";
import { traitEffects } from "shared/family/familyText";
import { TraitId } from "shared/family/familyTypes";
import { knownFamily } from "../people";

const ALL = new Array<TraitId>();
for (const [id] of pairs(CHARACTERS)) ALL.push(id);
const VAN = { x: 0, z: 0 };
const HERE = { x: 40, z: 0 };

function helper(id: string, trait: TraitId, changes: Partial<Helper> = {}): Helper {
	const slot = id === "lou" ? 1 : 2;
	return {
		id,
		name: id,
		slot,
		at: { x: 42, z: slot === 1 ? 4 : -4 },
		trait,
		specialty: "lookout",
		holding: "nothing",
		pace: 18,
		carryPace: 9,
		allyPace: 9,
		pickupSeconds: 0.75,
		liftSeconds: 1,
		shutterSeconds: 4,
		...changes,
	};
}
/** Lou has the trait, and comes along with a Steady partner. */
function scene(trait: TraitId, changes: Partial<Situation> = {}): Situation {
	return {
		helpers: [helper("lou", trait), helper("inez", "steady")],
		boss: { id: "boss", at: HERE, up: true, holding: false },
		threats: [],
		cargo: [],
		casualties: [],
		shutters: [],
		heldBy: () => undefined,
		...changes,
	};
}
const lou = (situation: Situation): Task => assign(situation).get("lou")!;
const CASE = { id: 7, at: { x: 60, z: 0 }, to: VAN, worth: 100 };
const rival = (id: string, x: number, z = 0) => ({ id, at: { x, z } });

describe("Fourteen kinds of people", () => {
	it("all have a name, something good and something bad to say about them", () => {
		expect(ALL.size()).toBe(14);
		for (const trait of ALL) {
			expect(TRAITS[trait].title.size() > 0).toBe(true);
			expect(traitEffects(trait).size()).toBe(trait === "steady" ? 1 : 2);
		}
	});

	it("are as strong, as fast and as sharp as a Steady one, the new ones", () => {
		const [frankie] = knownFamily("Vale", 0).recruits;
		const steady = statsOf({ ...frankie, trait: "steady" });
		for (const trait of ALL) {
			if (trait === "cautious" || trait === "quick") continue;
			const stats = statsOf({ ...frankie, trait });
			expect({ ...stats, nature: undefined }).toEqual({ ...steady, nature: undefined });
			expect(MANNERS[trait]).toEqual(MANNERS.steady);
		}
		expect(NORMAL_STATS.nature).toBeUndefined();
	});

	it("have short lines, so anybody can read them in a fight", () => {
		for (const [, moments] of pairs(OUTBURSTS)) {
			for (const [, { lines }] of pairs(moments)) {
				expect(lines.size() >= 2).toBe(true);
				for (const line of lines) expect(line.size() <= 40).toBe(true);
			}
		}
	});
});

describe("Nobody's character comes before", () => {
	const threats = [rival("sentry", 50), rival("other", 48, 8)];

	it("an order from the Boss", () => {
		const given = { kind: "hold" as const, point: { x: 10, z: 10 } };
		for (const trait of ALL) {
			const helpers = [helper("lou", trait, { given }), helper("inez", "steady")];
			const boss = { id: "boss", at: HERE, up: true, holding: true, fighting: "sentry" };
			const task = lou(scene(trait, { helpers, threats, cargo: [CASE], boss }));
			expect(task.order).toBe(given);
			expect(task.trait).toBeUndefined();
		}
	});

	it("somebody who is down, when they are the only one there", () => {
		const down = { id: "frankie", name: "Frankie", at: { x: 55, z: 0 }, to: VAN, carried: false };
		for (const trait of ALL) {
			const helpers = [helper("lou", trait)];
			const task = lou(scene(trait, { helpers, threats, cargo: [CASE], casualties: [down] }));
			expect(task.order.kind).toBe("rescue");
		}
	});

	it("what they already have in their hands", () => {
		for (const trait of ALL) {
			const helpers = [helper("lou", trait, { holding: "loot" }), helper("inez", "steady")];
			expect(lou(scene(trait, { helpers, threats })).order.kind).toBe("collect");
		}
	});

	it("the work itself: alone and undisturbed, everybody fetches the case", () => {
		for (const trait of ALL) {
			const helpers = [helper("lou", trait)];
			expect(lou(scene(trait, { helpers, cargo: [CASE] })).order.lootId).toBe(7);
		}
	});

	it("doing something: with two of a kind the case still gets fetched", () => {
		for (const trait of ALL) {
			const helpers = [helper("lou", trait), helper("inez", trait)];
			const tasks = assign(scene(trait, { helpers, cargo: [CASE], threats: [rival("sentry", 56)] }));
			expect([...tasks].some(([, { order }]) => order.kind === "collect")).toBe(true);
		}
	});
});

describe("A Hothead", () => {
	it("goes for a rival nobody else would bother with yet, and says so", () => {
		const threats = [rival("sentry", 70)];
		const task = lou(scene("hothead", { threats }));
		expect(task.order.targetId).toBe("sentry");
		expect(task.trait).toBe("hothead");
		expect(lou(scene("steady", { threats })).order.kind).toBe("regroup");
	});

	it("leaves the carrier to somebody else", () => {
		const boss = { id: "boss", at: HERE, up: true, holding: true };
		const tasks = assign(scene("hothead", { boss, threats: [rival("near", 50), rival("far", 57)] }));
		expect(tasks.get("lou")!.order.kind).toBe("intercept");
		expect(tasks.get("inez")!.order.kind).toBe("protect");
	});

	it("lets go of somebody who is too far away", () => {
		expect(lou(scene("hothead", { threats: [rival("sentry", 85)] })).order.kind).toBe("regroup");
	});
});

describe("A Loyal one", () => {
	it("steps in when somebody comes near the Boss", () => {
		const task = lou(scene("loyal", { threats: [rival("sentry", 55)] }));
		expect(task.order.targetId).toBe("sentry");
		expect(task.trait).toBe("loyal");
	});

	it("is the one who gets the Boss up, unless a First Responder is there", () => {
		const boss = { id: "boss", at: HERE, up: false, holding: false };
		const casualties = [{ id: "boss", name: "You", at: HERE, carried: false }];
		// The other one is a little nearer.
		const steady = helper("inez", "steady", { at: { x: 40, z: -3 } });
		const loyal = helper("lou", "loyal", { at: { x: 46, z: 6 } });
		expect(lou(scene("loyal", { boss, casualties, helpers: [loyal, steady] })).order.kind).toBe("rescue");
		const responder = { ...steady, habit: "responder" as const };
		const tasks = assign(scene("loyal", { boss, casualties, helpers: [loyal, responder] }));
		expect(tasks.get("inez")!.order.kind).toBe("rescue");
	});

	it("leaves fetching to the other one", () => {
		expect(lou(scene("loyal", { cargo: [CASE] })).order.kind).toBe("cover");
	});
});

describe("A Copycat", () => {
	const threats = [rival("one", 50), rival("two", 66)];

	it("picks a fight when the Boss is in one, with the other rival if there is one", () => {
		expect(lou(scene("copycat", { threats: [threats[1]] })).order.kind).toBe("regroup");
		const boss = { id: "boss", at: HERE, up: true, holding: false, fighting: "one" };
		const task = lou(scene("copycat", { threats, boss }));
		expect(task.order.targetId).toBe("two");
		expect(task.trait).toBe("copycat");
		expect(lou(scene("copycat", { threats: [threats[0]], boss })).order.targetId).toBe("one");
	});

	it("carries when the Boss carries, even with a rival about", () => {
		const boss = { id: "boss", at: HERE, up: true, holding: true };
		const situation = { boss, cargo: [CASE], threats: [rival("sentry", 55)] };
		expect(lou(scene("copycat", situation)).order.lootId).toBe(7);
		// Never a trip the Boss has not opened the way to.
		expect(lou(scene("copycat", { ...situation, cargo: [] })).order.lootId).toBeUndefined();
	});
});

describe("A Grudge Holder", () => {
	it("only has eyes for whoever knocked one of us down", () => {
		const threats = [rival("near", 52), { ...rival("culprit", 74), wronged: true }];
		const task = lou(scene("grudge", { threats }));
		expect(task.order.targetId).toBe("culprit");
		expect(task.trait).toBe("grudge");
		expect(lou(scene("grudge", { threats: [rival("near", 66)] })).order.kind).toBe("regroup");
	});
});

describe("A Greedy one", () => {
	it("walks past the small change for what is worth most", () => {
		const cargo = [CASE, { id: 8, at: { x: 75, z: 10 }, to: VAN, worth: 250 }];
		expect(lou(scene("greedy", { cargo })).order.lootId).toBe(8);
		expect(lou(scene("quick", { cargo })).order.lootId).toBe(7);
	});
});

describe("A Showoff", () => {
	it("takes the rival nobody is fighting, and leaves the Boss's own alone", () => {
		const boss = { id: "boss", at: HERE, up: true, holding: false, fighting: "one" };
		const threats = [rival("one", 45), rival("two", 65)];
		expect(lou(scene("showoff", { boss, threats })).order.targetId).toBe("two");
	});
});

describe("Those who would rather not", () => {
	it("let a partner fight, and one of them runs for the case instead", () => {
		const threats = [rival("sentry", 52)];
		for (const trait of ["scaredy", "sleepyhead"] as const)
			expect(lou(scene(trait, { threats })).order.kind).toBe("regroup");
		expect(lou(scene("scaredy", { threats, cargo: [CASE] })).order.lootId).toBe(7);
		expect(lou(scene("sleepyhead", { cargo: [CASE] })).order.kind).toBe("cover");
	});

	it("still fight when nobody else is there", () => {
		for (const trait of ["scaredy", "sleepyhead"] as const) {
			const helpers = [helper("lou", trait)];
			expect(lou(scene(trait, { helpers, threats: [rival("sentry", 52)] })).order.kind).toBe("intercept");
		}
	});
});

describe("Where they walk", () => {
	const boss = { at: { x: 0, z: 0 }, way: { x: 0, z: -1 } };
	const [spot] = followSpots(boss);

	it("is closer for one, farther for another, and behind the Boss for a third", () => {
		const usual = distance(spot, boss.at);
		expect(likedSpot(spot, boss, "beside")).toBe(spot);
		expect(distance(likedSpot(spot, boss, "close"), boss.at)).toBeLessThan(usual);
		expect(distance(likedSpot(spot, boss, "far"), boss.at)).toBeGreaterThan(usual * 1.8);
		const trouble = { x: 20, z: 0 };
		const hidden = likedSpot(spot, boss, "behind", trouble);
		expect(hidden.x).toBeLessThan(-4);
		expect(math.abs(hidden.z)).toBeLessThan(0.1);
	});

	it("never is in front of the camera while nothing is wrong", () => {
		for (const each of followSpots(boss)) {
			for (const place of ["close", "far", "behind"] as const)
				expect(likedSpot(each, boss, place).z).toBeGreaterThan(0);
		}
	});

	it("is the other side for a Lone Wolf, as long as that is not twice as far", () => {
		const left = [
			{ x: 0, z: 0 },
			{ x: -10, z: 20 },
			{ x: 0, z: 40 },
		];
		const right = left.map(({ x, z }) => ({ x: -x, z }));
		const miles = [left[0], { x: 90, z: 20 }, left[2]];
		expect(apart([left, right, miles], { x: -12, z: 20 })).toBe(1);
	});
});

describe("What they like", () => {
	it("never makes a job nobody would do", () => {
		const works: ReadonlyArray<Work> = ["protect", "fetch", "stop", "save", "help"];
		for (const work of works) expect(ALL.some((trait) => (CHARACTERS[trait].leans[work] ?? 0) >= 0)).toBe(true);
		// A rescue is never left to somebody else on purpose.
		for (const trait of ALL) {
			const { save, help } = CHARACTERS[trait].leans;
			expect((save ?? 0) >= 0 && (help ?? 0) >= 0).toBe(true);
		}
	});
});
