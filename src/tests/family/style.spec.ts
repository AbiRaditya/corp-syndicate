import { beforeEach, describe, expect, it } from "../framework";
import { bestStory } from "shared/family/home/memories";
import { knownFamily, plainFace } from "../people";
import { cardItems, familyCard } from "shared/family/card";
import { FamilyState } from "shared/family/familyTypes";
import { expire, fall, hire, MAX_LEVEL, retire, REVIVE_SECONDS } from "shared/family/familyRules";
import { whyNot } from "shared/family/familyText";
import { applyOutcome, lineupOf } from "shared/family/operations";
import { portraitOf } from "shared/family/portrait";
import {
	buyStyle,
	feature,
	featured,
	owns,
	pickFirstLook,
	STYLE_ITEMS,
	STYLE_KINDS,
	STYLE_PRICES,
	wear,
	worn,
} from "shared/family/style";
import { Rng } from "shared/rng";

const PICKS = { paint: "paint sea", suit: "suit navy", pose: "pose hips" };
const free = () => true;
let state: FamilyState;
let jobs = 0;

function job(hurt: ReadonlyArray<number> = [], rescuers: ReadonlyArray<number> = []): void {
	jobs += 1;
	applyOutcome(
		state,
		{
			id: `style-${jobs}`,
			title: "Payroll Run",
			progress: "paid",
			job: "payroll",
			lineup: lineupOf(state, "field"),
			minutes: 2,
			pay: { cash: 300, crates: 1 },
			hurt: hurt.map((id) => ({ id, misses: 1 })),
			rescuers,
			rescues: rescuers.map((by) => ({ by, who: state.recruits[1].id })),
			now: 1000,
		},
		new Rng(3),
	);
}

function opened(): void {
	state = knownFamily("Kings", 0);
	job();
}

describe("Style: the first look", () => {
	beforeEach(opened);

	it("waits for the first job, and is free once", () => {
		const fresh = knownFamily("Vales", 0);
		expect(pickFirstLook(fresh, PICKS) ?? "").toContain("first job");
		const { wallet, cash } = state;
		expect(pickFirstLook(state, PICKS)).toBe(undefined);
		expect(STYLE_KINDS.map((kind) => worn(state, kind)?.id)).toEqual(["paint sea", "suit navy", "pose hips"]);
		expect([state.wallet, state.cash]).toEqual([wallet, cash]);
		expect(pickFirstLook(state, { ...PICKS, paint: "paint plum" }) ?? "").toContain("already");
		expect(owns(state, "paint plum")).toBe(false);
	});

	it("takes exactly one of each kind", () => {
		expect(pickFirstLook(state, { ...PICKS, paint: "suit cream" }) ?? "").toContain("one paint");
		expect(pickFirstLook(state, { ...PICKS, pose: "nonsense" }) ?? "").toContain("one pose");
		expect(state.style.chosen).toBe(false);
	});
});

describe("Style: personal cash", () => {
	beforeEach(() => {
		opened();
		state.wallet = 900;
	});

	it("sells nothing before the free picks", () => {
		expect(buyStyle(state, "paint plum") ?? "").toContain("free picks");
		expect(state.wallet).toBe(900);
	});

	it("charges the wallet and never the family", () => {
		pickFirstLook(state, PICKS);
		state.cash = 5000;
		expect(buyStyle(state, "paint plum")).toBe(undefined);
		expect(buyStyle(state, "suit cream")).toBe(undefined);
		expect([state.wallet, state.cash]).toEqual([200, 5000]);
		expect([worn(state, "paint")?.id, worn(state, "suit")?.id]).toEqual(["paint plum", "suit cream"]);
		expect(buyStyle(state, "pose wave")).toBe("You need $300 of personal cash");
		expect(buyStyle(state, "paint plum") ?? "").toContain("already");
		expect(buyStyle(state, "paint gold") ?? "").toContain("Nobody sells");
		expect(state.wallet).toBe(200);
	});

	it("lets a Boss go back to anything they own, and nothing else", () => {
		pickFirstLook(state, PICKS);
		buyStyle(state, "paint plum");
		expect(wear(state, "paint sea")).toBe(undefined);
		expect(worn(state, "paint")?.id).toBe("paint sea");
		expect(wear(state, "suit burgundy") ?? "").toContain("don't own");
	});

	it("offers a few of each at the GDD's prices", () => {
		expect([STYLE_PRICES.paint, STYLE_PRICES.pose, STYLE_PRICES.suit]).toEqual([200, 300, 500]);
		const seen = new Set<string>();
		for (const item of STYLE_ITEMS) {
			expect(seen.has(item.id)).toBe(false);
			seen.add(item.id);
			expect((item.kind === "pose" ? item.pose : item.color) === undefined).toBe(false);
		}
		for (const kind of STYLE_KINDS)
			expect(STYLE_ITEMS.filter((each) => each.kind === kind).size()).toBeGreaterThanOrEqual(4);
	});
});

describe("Style: beside the car", () => {
	beforeEach(opened);

	it("never changes what someone does", () => {
		const before = state.recruits.map((each) => each.assignment);
		expect(feature(state, 2)).toBe(undefined);
		expect(featured(state)?.id).toBe(2);
		expect(state.recruits.map((each) => each.assignment)).toEqual(before);
		expect(feature(state, 99) ?? "").toContain("can't");
		expect(featured(state)?.id).toBe(2);
		feature(state, undefined);
		expect(featured(state)).toBe(undefined);
	});

	it("ends for good when they fall or retire", () => {
		feature(state, 1);
		fall(state, 1, 0);
		expect(featured(state)).toBe(undefined);
		expect(feature(state, 1) ?? "").toContain("can't");
		state.recruits[0].fellAt = undefined;
		expect(featured(state)).toBe(undefined);
		feature(state, 2);
		state.recruits[1].assignment = "reserve";
		// Asking whether they could retire must not take them off the Strip.
		expect(whyNot(state, { cash: 0, crates: 0 }, (copy) => retire(copy, 2, 0))).toBe(undefined);
		expect(featured(state)?.id).toBe(2);
		retire(state, 2, 0);
		expect(state.style.friend).toBe(undefined);
	});
});

describe("First Four", () => {
	beforeEach(opened);

	it("is taken when the last founder joins, and stays as it was", () => {
		expect(portraitOf(state)).toBe(undefined);
		expect(whyNot(state, { cash: 0, crates: 0 }, (copy, pay) => hire(copy, 0, pay, 0))).toBe(undefined);
		expect(state.founders.size()).toBe(2);
		hire(state, 0, free, 0);
		hire(state, 0, free, 0);
		const names = state.recruits.map((each) => each.name);
		expect(portraitOf(state)?.people.map((each) => each.name)).toEqual(names);
		state.candidates = [plainFace({ name: "Dom Hale", specialty: "lookout", trait: "cautious", look: 2 })];
		hire(state, 0, free, 0);
		state.recruits[0].assignment = "reserve";
		retire(state, 1, 0);
		expect(portraitOf(state)?.people.map((each) => each.name)).toEqual(names);
	});

	it("gets a gold frame once all four made Capo, even if some are gone", () => {
		hire(state, 0, free, 0);
		hire(state, 0, free, 0);
		state.recruits.forEach((each, index) => (each.level = index === 3 ? MAX_LEVEL - 1 : MAX_LEVEL));
		state.recruits[0].assignment = "reserve";
		retire(state, 1, 0);
		fall(state, 2, 0);
		expire(state, REVIVE_SECONDS);
		expect(portraitOf(state)?.gold).toBe(false);
		state.recruits.find((each) => each.id === 4)!.level = MAX_LEVEL;
		expect(portraitOf(state)?.gold).toBe(true);
	});
});

describe("Family card", () => {
	beforeEach(opened);

	it("gives away nothing a rival could use", () => {
		pickFirstLook(state, PICKS);
		feature(state, 1);
		state.recruits[0].injury = 2;
		state.cash = 98_765;
		const card = familyCard(7, "Kings", state) as unknown as Record<string, unknown>;
		const keys = new Set<string>();
		for (const [key] of pairs(card)) keys.add(key as string);
		for (const secret of ["cash", "crates", "guards", "defense", "injury", "wallet", "reputation", "recruits"]) {
			expect(keys.has(secret)).toBe(false);
		}
		for (const { value, how } of cardItems(familyCard(7, "Kings", state))) {
			for (const words of ["98", "Hurt", "hard way"]) {
				expect(value.find(words, 1, true)[0]).toBe(undefined);
				expect(how.find(words, 1, true)[0]).toBe(undefined);
			}
		}
	});

	it("tells the best story, without saying who got hurt", () => {
		const [frankie, lou] = state.recruits;
		job([frankie.id]);
		expect(bestStory(frankie)).toBe("Came through Payroll Run");
		frankie.injury = 0;
		frankie.assignment = "field";
		job([], [frankie.id]);
		job();
		expect(bestStory(frankie)).toBe("Carried Lou Kowal out of Payroll Run");
		expect(bestStory(lou)).toBe("Carried out of Payroll Run by Frankie Marino");
		lou.memories = [];
		expect(bestStory(lou)).toBe(undefined);
	});

	it("shows titles and trophies as they are earned", () => {
		const about = (reputation: number) => {
			state.reputation = reputation;
			const { title, trophies } = familyCard(7, "Kings", state);
			return [title, ...trophies];
		};
		expect(about(2)).toEqual(["Boss"]);
		expect(about(3)).toEqual(["Boss", "shop sign"]);
		expect(about(10)).toEqual(["Block Captain", "shop sign"]);
		expect(about(25)).toEqual(["Block Captain", "shop sign", "rooftop sign"]);
		state.stopped = [1, 2, 3, 4, 5];
		expect(about(0)).toEqual(["Boss", "untouchable"]);
		expect(cardItems(familyCard(7, "Kings", state)).some((each) => each.value === "Untouchable sign")).toBe(true);
	});
});
