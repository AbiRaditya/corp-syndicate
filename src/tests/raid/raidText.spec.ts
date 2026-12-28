import { beforeEach, describe, expect, it } from "../framework";
import { newFamily } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { attackStrength, collectionFor, Haul, quoteFor, valueOf } from "shared/raid/raidEconomy";
import {
	billFor,
	clockText,
	collectionText,
	fateText,
	giftTitle,
	goodsLines,
	guardText,
	haulText,
	jewelPlace,
	jewelStory,
	jewelTitle,
	lootText,
	moneyLines,
	practiceText,
	raidGoal,
	raidLine,
	revivalText,
	riskText,
	shareText,
	shortText,
	signedDollars,
	strengthText,
	verdictOf,
} from "shared/raid/raidText";
import { RaidReport } from "shared/raid/settlement";

const NOTHING: Haul = { cash: 0, crates: 0, jewelry: 0 };
/** The GDD's $850 district. */
const HAUL: Haul = { cash: 300, crates: 3, jewelry: 1 };

function report(role: "attacker" | "defender", taken: Haul, changes: Partial<RaidReport> = {}): RaidReport {
	const stopped = valueOf(taken) === 0;
	const quote = quoteFor(HAUL, 2);
	const collection = stopped ? collectionFor(850, 30, 40, 2) : undefined;
	return {
		id: "raid-1",
		at: 1000,
		attackerId: 1,
		attackerName: "Kings",
		defenderId: 2,
		defenderName: "Vales",
		offline: false,
		revenge: false,
		quote,
		exposed: HAUL,
		taken,
		attackers: [],
		guards: [],
		attackStrength: 30,
		districtStrength: 40,
		collection,
		recovered: 0,
		log: [],
		role,
		won: stopped === (role === "defender"),
		net: role === "attacker" ? taken.cash - quote.total : (collection?.total ?? 0) - taken.cash,
		...changes,
	};
}

const amounts = (lines: ReadonlyArray<{ readonly amount: string }>) => lines.map((line) => line.amount);

describe("raid text: words", () => {
	it("lists a haul the way people say it", () => {
		expect(haulText(NOTHING)).toBe("nothing");
		expect(haulText({ cash: 0, crates: 1, jewelry: 0 })).toBe("1 crate");
		expect(haulText({ cash: 1500, crates: 0, jewelry: 1 })).toBe("$1,500 and a piece of jewelry");
		expect(haulText(HAUL)).toBe("$300, 3 crates and a piece of jewelry");
	});

	it("signs money, except when nothing changed", () => {
		expect([90, -1038, 0].map(signedDollars)).toEqual(["+$90", "-$1,038", "$0"]);
	});

	it("shows the time into the fight", () => {
		expect([0, 7.9, 60, 151].map(clockText)).toEqual(["0:00", "0:07", "1:00", "2:31"]);
	});
});

describe("raid text: before the district is complete", () => {
	let state: FamilyState;
	beforeEach(() => {
		state = newFamily("Kings", 0);
	});

	it("starts with the first job and the free hires", () => {
		expect(raidGoal(state).progress).toBe("1 of 5 areas");
		expect(raidGoal(state).step).toContain("Payroll Run");
		state.opened = true;
		state.freeHires = 2;
		expect(raidGoal(state).step).toContain("free recruits");
	});

	it("names the areas that can be taken now", () => {
		state.opened = true;
		expect(raidGoal(state).step).toContain("Next is Garage Row. Get the keys");
		state.areas["garage row"] = true;
		expect(raidGoal(state).step).toBe("Next is Market Square or Freight Yard, in any order.");
		state.areas["market square"] = true;
		state.areas["freight yard"] = true;
		expect(raidGoal(state).progress).toBe("4 of 5 areas");
		expect(raidGoal(state).step).toContain("Next is Viaduct Crossing.");
	});
});

describe("raid text: choosing a target", () => {
	const rival = { npc: false, haul: HAUL };

	it("compares strengths", () => {
		expect(strengthText(40, 40)).toBe("Strength 40 against your 40, evenly matched");
		expect(strengthText(40, 30)).toContain("a little stronger");
		expect(strengthText(30, 50)).toContain("much weaker");
	});

	it("adds an estimate only when there is more than cash", () => {
		expect(lootText(HAUL)).toBe("Up to $300, 3 crates and a piece of jewelry, worth about $850 in all");
		expect(lootText({ cash: 6000, crates: 0, jewelry: 0 })).toBe("Up to $6,000");
		expect(lootText(NOTHING)).toBe("Nothing to take");
	});

	it("counts guards", () => {
		expect([0, 1, 2].map((guards) => guardText({ guards }))).toEqual(["No guards", "1 guard", "2 guards"]);
	});

	it("prices the GDD's $850 haul seat by seat", () => {
		expect(amounts(billFor(rival, 0, 500).lines)).toEqual(["$85", "Nobody", "Nobody", "$85", "$415", "$765"]);
		expect(amounts(billFor(rival, 1, 500).lines)).toEqual(["$85", "$17", "Nobody", "$102", "$398", "$748"]);
		expect(amounts(billFor(rival, 2, 500).lines)).toEqual(["$85", "$17", "$26", "$128", "$372", "$722"]);
		expect(billFor(rival, 0, 500).seats).toEqual([17, 26]);
	});

	it("charges nothing for the NPC block", () => {
		const bill = billFor({ npc: true, haul: { cash: 150, crates: 1, jewelry: 0 } }, 1, 0);
		expect(amounts(bill.lines)).toEqual(["$0", "$0", "Nobody", "$0", "$0", "$250"]);
		expect(bill.short).toBe(0);
	});

	it("says how much is missing, and only suggests a smaller crew when it helps", () => {
		const full = billFor(rival, 2, 100);
		expect([full.short, amounts(full.lines)[4]]).toEqual([28, "$0"]);
		expect(shortText(full, 2, 100)).toBe(
			"You're $28 short. Bring fewer people, pick a smaller target or do a job first.",
		);
		expect(shortText(billFor(rival, 2, 50), 2, 50)).toBe(
			"You're $78 short. Pick a smaller target or do a job first.",
		);
		expect(shortText(billFor(rival, 0, 50), 0, 50)).toContain("You're $35 short. Pick");
	});

	it("warns that people can die, except on the NPC block", () => {
		const risk = riskText(false, ["Frankie Marino", "Lou Kowal"]);
		expect(risk).toContain("Frankie and Lou can die");
		expect(risk).toContain("within 30 seconds");
		expect(risk).toContain("6 hours to bring them back for $600");
		expect(riskText(false, [])).toContain("going alone");
		expect(riskText(true, ["Lou Kowal"])).toContain("Nobody can die");
	});
});

describe("raid text: how it ended", () => {
	const bag: Haul = { cash: 90, crates: 0, jewelry: 0 };

	it("leads with who won and why", () => {
		expect(verdictOf(report("attacker", bag))).toEqual({
			title: "You won the raid on Vales",
			reason: "You got $90 out, but the trip cost $128.",
		});
		expect(verdictOf(report("attacker", HAUL)).reason).toBe("You got $300, 3 crates and a piece of jewelry out.");
		expect(verdictOf(report("attacker", NOTHING)).title).toBe("Vales held you off");
		expect(verdictOf(report("defender", bag, { offline: true }))).toEqual({
			title: "Kings won the raid on you",
			reason: "They got $90 out while you were away.",
		});
		expect(verdictOf(report("defender", NOTHING)).title).toBe("You held off Kings");
	});

	it("puts every cost and gain on its own line, adding up to the net change", () => {
		expect(amounts(moneyLines(report("attacker", bag)))).toEqual(["-$85", "-$17", "-$26", "+$90", "-$38"]);
		expect(amounts(moneyLines(report("defender", bag)))).toEqual(["-$90", "$0", "-$90"]);
		expect(amounts(moneyLines(report("defender", NOTHING)))).toEqual(["$0", "+$28", "+$28"]);
	});

	it("estimates goods apart from the cash", () => {
		expect(goodsLines(report("attacker", bag))).toEqual([]);
		const jewel = { id: "w1", kind: "watch" as const, origin: "Vales", madeAt: 0 };
		expect(goodsLines(report("attacker", HAUL, { jewel }))).toEqual([
			{ label: "3 crates", amount: "about $300" },
			{ label: "A watch, first earned by Vales", amount: "about $250" },
		]);
	});

	it("says what became of someone, and hurts nobody in a practice", () => {
		expect(fateText("fine", false)).toBe("Fine");
		expect(fateText("rescued", false)).toContain("one operation");
		expect(fateText("hurt", false)).toContain("two operations");
		expect(fateText("hurt", false, true)).toContain("one operation");
		expect(fateText("fallen", false)).toBe("Fallen");
		for (const fate of ["rescued", "hurt"] as const) {
			expect(fateText(fate, true).find("operation")[0]).toBe(undefined);
		}
		expect(revivalText("9:40 PM today")).toContain("6 hours from the raid to bring them back: until 9:40 PM today");
		expect(revivalText(undefined)).toContain("are over");
	});

	it("explains the collection as in the GDD: $375 plus $75", () => {
		const vales = { collection: collectionFor(30000, 20, 40, 2), attackStrength: 20, districtStrength: 40 };
		expect(collectionText(vales)).toBe(
			"Your neighbors start from $1,500 for what you kept safe, and this crew was half as strong as your family, so they gave $375, plus $75 for keeping both guards standing.",
		);
		expect(collectionText({ ...vales, collection: collectionFor(30000, 20, 40, 1) })).toContain(
			"one guard standing",
		);
		expect(collectionText({ ...vales, collection: collectionFor(30000, 20, 40, 0) })).toContain("they gave $375.");
	});

	it("explains why there is no collection", () => {
		expect(collectionText(report("defender", bag))).toContain("when nothing at all gets out");
		const tiny = { collection: collectionFor(10, 10, 40, 2), attackStrength: 10, districtStrength: 40 };
		expect(collectionText(tiny)).toContain("too little at stake");
	});

	it("puts strengths side by side in words", () => {
		expect(shareText(40, 40)).toBe("just as strong as");
		expect(shareText(attackStrength([2, 2]), 40)).toBe("75% as strong as");
		expect(shareText(50, 40)).toBe("25% stronger than");
	});

	it("sums up a practice", () => {
		expect(practiceText({ taken: NOTHING, exposed: HAUL })).toBe("Nothing got out. Your plan held.");
		expect(practiceText({ taken: NOTHING, exposed: HAUL }, "Vales")).toBe("Nothing got out. Vales's plan held.");
		expect(practiceText({ taken: bag, exposed: HAUL })).toBe(
			"The attack got $90 out. There was $300, 3 crates and a piece of jewelry to take.",
		);
	});
});

describe("raid text: looking back", () => {
	it("fits a raid on one line", () => {
		const crate: Haul = { cash: 90, crates: 1, jewelry: 0 };
		expect(raidLine(report("attacker", crate))).toBe("Won the raid on Vales · took $90 and 1 crate · -$38 cash");
		expect(raidLine(report("attacker", NOTHING))).toBe("Lost the raid on Vales · took nothing · -$128 cash");
		expect(raidLine(report("defender", crate))).toBe("Raided by Kings · lost $90 and 1 crate · -$90 cash");
		expect(raidLine(report("defender", NOTHING))).toBe("Held off Kings · lost nothing · +$28 cash");
	});

	it("engraves the key only when someone stood out", () => {
		expect(giftTitle({ kind: "ignition key", hero: "Lou Kowal" })).toContain("engraved with Lou Kowal's name");
		expect(giftTitle({ kind: "ignition key" })).toBe("A brass ignition key on a wooden plaque");
	});

	it("knows which piece is at stake, and where each one came from", () => {
		const state = newFamily("Vales", 0);
		const watch = { id: "w1", kind: "watch" as const, origin: "Vales", madeAt: 0 };
		const ring = { id: "r1", kind: "ring" as const, origin: "Kings", madeAt: 5, takenAt: 9 };
		state.jewelry = [watch, ring];
		expect([watch, ring].map((each) => jewelPlace(state, each))).toEqual(["storage", "case"]);
		state.vaulted = "r1";
		expect([watch, ring].map((each) => jewelPlace(state, each))).toEqual(["case", "vault"]);
		expect(jewelTitle(ring)).toBe("Ring");
		expect(jewelStory(watch, "Vales")).toBe("Earned by your own family");
		expect(jewelStory({ ...watch, takenAt: 9 }, "Vales")).toContain("won back");
		expect(jewelStory(ring, "Vales")).toBe("First earned by Kings, and taken in a raid");
	});
});
