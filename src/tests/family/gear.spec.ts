import { settleWork, startProject } from "shared/family/projects";
import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { cardFor, sheetOf } from "shared/defense/sheet";
import { bossStats, statsOf } from "shared/family/crewTraits";
import { AREAS, assign, Pay } from "shared/family/familyRules";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import {
	AMMO,
	atRisk,
	BOSS,
	buyGear,
	buyRounds,
	hasToken,
	issuedArms,
	meetNell,
	notForSale,
	roundPrice,
	setArms,
	spendRounds,
	tidyArms,
	tokenNeeds,
	totalRisk,
	wearGear,
} from "shared/family/gear";
import { applyOutcome, lineupOf } from "shared/family/operations";
import { Rng } from "shared/rng";

let state: FamilyState;
let frankie: Recruit;
let lou: Recruit;
const pay: Pay = (cost) => {
	if (state.cash < cost.cash) return false;
	state.cash -= cost.cash;
	return true;
};

function openEverything(): void {
	reset();
	for (const area of AREAS) state.areas[area] = true;
	state.metNell = true;
	state.cash = 50_000;
	frankie.level = 7;
}

function reset(): void {
	state = knownFamily("Kings", 0);
	[frankie, lou] = state.recruits;
}

describe("Nell's window", () => {
	beforeEach(reset);

	it("opens after Freight Yard and the first Veteran, once and for free", () => {
		expect(tokenNeeds(state).size()).toBe(2);
		expect(meetNell(state)).toBe("Nobody answers. You'd need a token");
		state.areas["freight yard"] = true;
		expect(hasToken(state)).toBe(false);
		frankie.level = 4;
		expect(hasToken(state)).toBe(true);
		expect(meetNell(state)).toBe("Rosa still has to introduce you");
		expect(startProject(state, "introduction", () => true)).toBeUndefined();
		settleWork(state, true, false);
		expect(meetNell(state)).toBe("Rosa still has to introduce you");
		settleWork(state, true, false);
		expect(meetNell(state)).toBeUndefined();
		expect(state.metNell).toBe(true);
		// Losing that Veteran later never shuts it.
		frankie.level = 1;
		expect(notForSale(state, "pistol")).toBeUndefined();
	});

	it("sells each thing only after its own step", () => {
		expect(notForSale(state, "padded")).toBe("Take Garage Row first");
		expect(notForSale(state, "harness")).toBe("Take Market Square first");
		expect(notForSale(state, "vest")).toBe("Meet Nell first");
		state.metNell = true;
		expect(notForSale(state, "vest")).toBeUndefined();
		expect(notForSale(state, "heavy")).toBe("Hold all five areas first");
		for (const area of AREAS) state.areas[area] = true;
		expect(notForSale(state, "heavy")).toBeUndefined();
		expect(notForSale(state, "shotgun")).toBe("Promote someone to Capo first");
		lou.level = 7;
		expect(notForSale(state, "shotgun")).toBeUndefined();
	});
});

describe("Buying gear", () => {
	beforeEach(openEverything);

	it("belongs to one person, is never bought twice, and never from thin air", () => {
		expect(buyGear(state, lou.id, "vest", pay)).toBeUndefined();
		expect(state.cash).toBe(48_500);
		expect(lou.kit.garment).toBe("vest");
		expect(buyGear(state, lou.id, "vest", pay)).toBe("They have one already");
		expect(wearGear(state, frankie.id, "vest")).toBe("They don't have that");
		state.cash = 100;
		expect(buyGear(state, frankie.id, "padded", pay)).toBe("You need $600");
		expect(frankie.kit.owned).toEqual([]);
	});

	it("wears one garment and one accessory", () => {
		for (const item of ["padded", "vest", "wraps", "harness"] as const) buyGear(state, lou.id, item, pay);
		expect([lou.kit.garment, lou.kit.accessory]).toEqual(["padded", "wraps"]);
		wearGear(state, lou.id, "vest");
		expect(lou.kit.garment).toBe("vest");
		wearGear(state, lou.id, "vest");
		expect(lou.kit.garment).toBeUndefined();
	});

	it("does what the table says", () => {
		const wearing = (kit: Partial<Recruit["kit"]>) => statsOf({ ...lou, kit: { owned: [], ...kit } }, "none");
		expect([wearing({ garment: "padded" }).armor, wearing({ garment: "padded" }).sprint]).toEqual([15, 18]);
		expect([wearing({ garment: "vest" }).armor, wearing({ garment: "vest" }).sprint]).toEqual([30, 16]);
		const heavy = wearing({ garment: "heavy" });
		expect([heavy.armor, heavy.sprint, heavy.stepStuds]).toEqual([50, 14, 2]);
		expect(wearing({ accessory: "wraps" }).blocks).toBe(3);
		expect([wearing({}).allySpeed, wearing({ accessory: "harness" }).allySpeed]).toEqual([9, 12]);
		expect(wearing({ accessory: "harness" }).carrySpeed).toBe(9);
		const quick = { ...lou, kit: { owned: [], garment: "vest" as const }, scores: { ...lou.scores, agility: 100 } };
		expect(statsOf(quick, "none").sprint).toBeCloseTo(17, 5);
		expect(bossStats({ owned: [], garment: "vest", accessory: "wraps" }).armor).toBe(30);
	});

	it("lists what would be lost, without what a mentor passed on", () => {
		lou.invested = 3;
		for (const item of ["pistol", "vest", "wraps"] as const) buyGear(state, lou.id, item, pay);
		expect(totalRisk(lou)).toBe(5430);
		expect(atRisk(lou).size()).toBe(6);
		lou.gifted = true;
		expect(totalRisk(lou)).toBe(5330);
	});
});

describe("Ammunition", () => {
	beforeEach(() => {
		openEverything();
		buyGear(state, lou.id, "pistol", pay);
		buyGear(state, BOSS, "shotgun", pay);
		buyRounds(state, "pistol", pay);
		buyRounds(state, "pistol", pay);
		buyRounds(state, "shotgun", pay);
	});

	it("costs $50 a round and $100 a shell", () => {
		expect([roundPrice("pistol"), roundPrice("shotgun")]).toEqual([50, 100]);
		expect([state.ammo.pistol, state.ammo.shotgun]).toEqual([12, 4]);
		expect(AMMO.pistol.cost + 3000).toBe(300 * 11);
	});

	it("shares rounds between guns of the same kind", () => {
		buyGear(state, lou.id, "revolver", pay);
		expect(setArms(state, "field", { who: lou.id, gun: "revolver", rounds: 6, policy: "will" })).toBeUndefined();
		spendRounds(state, "field", "revolver", 4);
		expect([state.ammo.pistol, state.ammo.shotgun]).toEqual([8, 4]);
		buyGear(state, BOSS, "sawnoff", pay);
		setArms(state, "home", { who: BOSS, gun: "sawnoff", rounds: 2, policy: "will" });
		expect([state.ammo.pistol, state.ammo.shotgun]).toEqual([8, 2]);
		setArms(state, "home", undefined);
		expect([state.ammo.pistol, state.ammo.shotgun]).toEqual([8, 4]);
	});

	it("arms one person at a time, who has to own the gun", () => {
		expect(setArms(state, "field", { who: frankie.id, gun: "pistol", rounds: 6, policy: "will" })).toBeDefined();
		expect(setArms(state, "field", { who: lou.id, gun: "pistol", rounds: 99, policy: "will" })).toBeUndefined();
		expect(state.fieldArms?.rounds).toBe(12);
		// Nothing leaves the stock until it is fired.
		expect(state.ammo.pistol).toBe(12);
		expect(issuedArms(state, "field")?.rounds).toBe(12);
		state.ammo.pistol = 5;
		expect(issuedArms(state, "field")?.rounds).toBe(5);
		state.ammo.pistol = 0;
		expect(issuedArms(state, "field")).toBeUndefined();
	});

	it("sets rounds aside for the guards, and gives back what they did not use", () => {
		assign(state, lou.id, "guard");
		setArms(state, "home", { who: lou.id, gun: "pistol", rounds: 6, policy: "return" });
		expect([state.ammo.pistol, state.homeArms?.rounds]).toEqual([6, 6]);
		spendRounds(state, "home", "pistol", 2);
		expect([state.ammo.pistol, state.homeArms?.rounds]).toEqual([6, 4]);
		expect(sheetOf(1, state).guards[0].arms?.rounds).toBe(4);
		expect(cardFor(sheetOf(1, state), { npc: false, offline: false, revenge: false }).armed).toBe("pistol");
		assign(state, lou.id, "reserve");
		tidyArms(state);
		expect(state.homeArms).toBeUndefined();
		expect(state.ammo.pistol).toBe(10);
	});

	it("changes the seal of a raid when a guard is armed", () => {
		assign(state, lou.id, "guard");
		const seal = () => cardFor(sheetOf(1, state), { npc: false, offline: false, revenge: false }).seal;
		const before = seal();
		setArms(state, "home", { who: lou.id, gun: "pistol", rounds: 6, policy: "will" });
		expect(seal() === before).toBe(false);
	});

	it("stays spent, win or lose, and is counted once", () => {
		setArms(state, "field", { who: lou.id, gun: "pistol", rounds: 12, policy: "will" });
		const lost = {
			id: "x",
			title: "Payroll Run",
			progress: "none" as const,
			lineup: lineupOf(state, "field"),
			minutes: 0,
			pay: { cash: 0, crates: 0 },
			hurt: [],
			rescuers: [],
			fired: { gun: "pistol" as const, rounds: 2 },
			now: 0,
		};
		const report = applyOutcome(state, lost, new Rng(1))!;
		expect(state.ammo.pistol).toBe(10);
		expect(report.lines[0].text).toBe("Fired 2 rounds, $100 to replace");
		expect(applyOutcome(state, lost, new Rng(1))).toBeUndefined();
		expect(state.ammo.pistol).toBe(10);
	});

	it("leaves nobody armed who has fallen or stayed at home", () => {
		setArms(state, "field", { who: lou.id, gun: "pistol", rounds: 6, policy: "will" });
		lou.fellAt = 0;
		tidyArms(state);
		expect(state.fieldArms).toBeUndefined();
		setArms(state, "field", { who: BOSS, gun: "shotgun", rounds: 4, policy: "will" });
		tidyArms(state);
		expect(state.fieldArms?.who).toBe(BOSS);
	});
});
