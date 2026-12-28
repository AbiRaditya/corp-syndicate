import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { FamilyState } from "shared/family/familyTypes";
import { buyProblem, itemsOf, owns, pickFirstLook, STYLE_KINDS, styleItem, wear } from "shared/family/style";
import { suitUp } from "shared/family/wardrobe/outfit";
import { honorReceipt, OFFERS, partyProblem, SHOP_OPEN } from "shared/shop/offers";

describe("The Robux shelf", () => {
	let state: FamilyState;
	beforeEach(() => {
		state = knownFamily("Kings", 0);
		state.opened = true;
	});

	it("is closed, and has no product numbers in it yet", () => {
		expect(SHOP_OPEN).toBe(false);
		for (const offer of OFFERS) expect(offer.roblox).toBe(0);
		expect(OFFERS.map((each) => each.proposed)).toEqual([49, 99, 199, 299, 29]);
	});

	it("never shows or sells a collection's pieces to someone without it", () => {
		for (const kind of STYLE_KINDS) for (const item of itemsOf(kind, state)) expect(item.offer).toBeUndefined();
		state.wallet = 9999;
		state.style.chosen = true;
		expect(buyProblem(state, "suit velvet")).toBe("Nobody sells that");
		expect(wear(state, "suit velvet")).toBeDefined();
		state.style.chosen = false;
		const picks = { paint: "paint champagne", suit: "suit navy", pose: "pose wave" };
		expect(pickFirstLook(state, picks)).toBeDefined();
	});

	it("gives everything in a collection at once", () => {
		state.purse.passes.tailor = true;
		expect(owns(state, "suit velvet")).toBe(true);
		expect(wear(state, "suit velvet")).toBeUndefined();
		expect(itemsOf("suit", state).some((each) => each.id === "suit wine")).toBe(true);
		expect(owns(state, "paint champagne")).toBe(false);
		expect(styleItem("paint champagne")?.offer).toBe("motor club");
	});

	it("dresses the chosen ones for the Strip and leaves their other looks alone", () => {
		const [frankie, lou] = state.recruits;
		const before = { ...frankie.wardrobe.home };
		expect(suitUp(state, [frankie.id], "coal")).toBeUndefined();
		expect(frankie.wardrobe.strip.jacket).toBe("suit");
		expect(frankie.wardrobe.home).toEqual(before);
		expect(lou.wardrobe.strip).toEqual(lou.wardrobe.original);
	});

	it("counts a receipt once, however often Roblox sends it", () => {
		for (let i = 0; i < 3; i++) expect(honorReceipt(state, "abc")).toBe(true);
		expect(state.purse.parties).toBe(1);
		honorReceipt(state, "def");
		expect(state.purse.parties).toBe(2);
	});

	it("keeps a party for later while another one is on", () => {
		expect(partyProblem(state, false)).toBeDefined();
		honorReceipt(state, "abc");
		expect(partyProblem(state, true)).toBeDefined();
		expect(partyProblem(state, false)).toBeUndefined();
	});
});
