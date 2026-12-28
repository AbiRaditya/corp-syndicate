import { beforeEach, describe, expect, it } from "../framework";
import { knownFamily } from "../people";
import { cardItems, familyCard } from "shared/family/card";
import { FamilyState } from "shared/family/familyTypes";
import {
	bestKnownFor,
	COMPLIMENTS,
	endRivalry,
	NEIGHBORS,
	notePartner,
	praise,
	recordLine,
	rivalryWith,
	settleTies,
	startRivalry,
} from "shared/family/community/ties";
import { DAY_SECONDS, weekday, weekOf, weekStarts } from "shared/family/community/weeks";
import { hasPin, wallOf } from "shared/family/home/goals";
import { applyOutcome, lineupOf } from "shared/family/operations";
import { meetingProblem } from "shared/raid/challenge";
import { Rng } from "shared/rng";

let state: FamilyState;
/** Wednesday 6 January 2027, noon UTC. */
const NOON = 1799236800;

function reset(): void {
	state = knownFamily("Kings", 0);
	state.opened = true;
}

describe("Kind words", () => {
	beforeEach(reset);

	it("come once a day from each visitor, and never as free text", () => {
		expect(praise(state, 1, 7, "Vera", NOON)).toBeUndefined();
		expect(praise(state, 2, 7, "Vera", NOON + 60)).toBe("You already left one today");
		expect(praise(state, 2, 7, "Vera", NOON + DAY_SECONDS)).toBeUndefined();
		expect(praise(state, 99, 8, "Sam", NOON)).toBeDefined();
		praise(state, 1, 9, "Ida", NOON);
		expect(bestKnownFor(state)).toBe(COMPLIMENTS[1]);
		expect(cardItems(familyCard(1, "Kings", state)).some((each) => each.value === COMPLIMENTS[1])).toBe(true);
	});

	it("stay a short list however many visitors come", () => {
		for (let i = 0; i < 60; i++) praise(state, i % 8, i, "Someone", NOON);
		expect(state.social.compliments.size()).toBeLessThan(21);
	});
});

describe("A rivalry", () => {
	beforeEach(reset);
	const raid = (won: boolean, rivalId = 5) =>
		settleTies(state, { rivalId, rival: "Sam", won, score: "Took $400", at: NOON });

	it("counts only from the moment both agreed, and stops when it ends", () => {
		raid(true);
		startRivalry(state, 5, "Sam", NOON);
		raid(true);
		raid(true);
		raid(false);
		raid(true, 6);
		expect(recordLine(rivalryWith(state, 5)!)).toBe("You lead 2 to 1");
		endRivalry(state, 5);
		expect(rivalryWith(state, 5)).toBeUndefined();
	});

	it("frames the rival's card after a raid that went well, and only then", () => {
		raid(false);
		expect(wallOf(state).size()).toBe(0);
		raid(true);
		expect(wallOf(state)[0]).toEqual({ text: "Sam's calling card", name: "Took $400" });
	});
});

describe("Meeting other Bosses", () => {
	beforeEach(reset);

	it("needs both of them free and willing", () => {
		const me = { id: 1, areas: 0, busy: false, muted: false, waiting: false };
		const them = { ...me, id: 2 };
		expect(meetingProblem(me, them)).toBeUndefined();
		expect(meetingProblem(me, { ...them, muted: true })).toBeDefined();
		expect(meetingProblem(me, { ...them, busy: true })).toBeDefined();
		expect(meetingProblem(me, me)).toBeDefined();
	});

	it("makes a good neighbor after five different ones", () => {
		for (let id = 1; id < NEIGHBORS; id++) expect(notePartner(state, id, NOON)).toBe(false);
		expect(notePartner(state, 1, NOON)).toBe(false);
		expect(notePartner(state, NEIGHBORS, NOON)).toBe(true);
		expect(notePartner(state, NEIGHBORS + 1, NOON)).toBe(false);
		expect(familyCard(1, "Kings", state).trophies.includes("good neighbor")).toBe(true);
	});
});

describe("The gold wheel pin", () => {
	beforeEach(reset);
	let count = 0;
	const job = (contract: "payroll" | "tuesday" | "last fare", clean: boolean) => {
		count += 1;
		applyOutcome(
			state,
			{
				id: `pin ${count}`,
				title: contract,
				progress: "paid",
				job: contract,
				lineup: lineupOf(state, "field"),
				minutes: 2,
				pay: { cash: 1, crates: 0 },
				hurt: [],
				rescuers: [],
				clean,
				now: count,
			},
			new Rng(count),
		);
	};

	it("goes to a Driver after three different jobs without a knockdown", () => {
		const [frankie, lou] = state.recruits;
		job("payroll", true);
		job("payroll", true);
		job("tuesday", false);
		job("tuesday", true);
		expect(hasPin(frankie)).toBe(false);
		job("last fare", true);
		expect(hasPin(frankie)).toBe(true);
		expect(hasPin(lou)).toBe(false);
	});

	it("needs both recruits along", () => {
		state.recruits[1].assignment = "reserve";
		job("payroll", true);
		job("tuesday", true);
		job("last fare", true);
		expect(hasPin(state.recruits[0])).toBe(false);
	});
});

describe("Weeks", () => {
	it("turn over on Monday at midnight UTC", () => {
		const monday = weekStarts(weekOf(NOON));
		expect(weekday(NOON)).toBe(2);
		expect(weekday(monday)).toBe(0);
		expect(weekOf(monday - 1)).toBe(weekOf(monday) - 1);
		expect(weekday(monday + 5 * DAY_SECONDS)).toBe(5);
	});
});
