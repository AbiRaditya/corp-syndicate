import { beforeEach, describe, expect, it } from "../framework";
import {
	Alliance,
	found,
	isMember,
	join,
	leave,
	MOST_MEMBERS,
	noteClear,
	peaceWith,
} from "shared/family/community/alliance";
import { CUP_RIVALS, newCupCard, rank, rate, seasonEnds, seasonOf, Standing } from "shared/family/community/cup";
import {
	BALLOTS,
	castBallot,
	drawBallot,
	enter,
	Entry,
	FEWEST_SHOWN,
	finalists,
	newCard,
	nextPart,
	phaseOf,
	Show,
	winnerOf,
} from "shared/family/community/motorShow";
import { DAY_SECONDS, WEEK_SECONDS, weekOf, weekStarts } from "shared/family/community/weeks";
import { Rng } from "shared/rng";

/** Wednesday 6 January 2027, noon UTC. */
const NOON = 1799236800;
const SATURDAY = weekStarts(weekOf(NOON)) + 5 * DAY_SECONDS + 60;
const SUNDAY = SATURDAY + DAY_SECONDS;

describe("An alliance", () => {
	let alliance: Alliance;
	beforeEach(() => {
		alliance = found("a", "The Long Table", { id: 1, name: "Ann" }, NOON);
	});
	const add = (id: number) => join(alliance, { id, name: `Boss ${id}` }, NOON + id);

	it("seats five, once each", () => {
		for (let id = 2; id <= MOST_MEMBERS; id++) expect(add(id)).toBeUndefined();
		expect(add(3)).toBeDefined();
		expect(add(6)).toBe("All five seats are taken");
	});

	it("passes to whoever has been there longest, and ends with the last one", () => {
		add(2);
		add(3);
		expect(leave(alliance, 1)).toBe(true);
		expect(alliance.leader).toBe(2);
		leave(alliance, 3);
		expect(alliance.leader).toBe(2);
		expect(leave(alliance, 2)).toBe(false);
	});

	it("takes one photo a week, of everyone who was in any of the three jobs", () => {
		add(2);
		add(3);
		add(4);
		expect(noteClear(alliance, { job: "x", families: [1, 2] }, NOON)).toBeUndefined();
		// The same result told twice, and a job with only one of them.
		expect(noteClear(alliance, { job: "x", families: [1, 2] }, NOON)).toBeUndefined();
		noteClear(alliance, { job: "y", families: [1, 99] }, NOON);
		expect(alliance.clears.size()).toBe(1);
		noteClear(alliance, { job: "z", families: [1, 2] }, NOON);
		expect(noteClear(alliance, { job: "w", families: [2, 3] }, NOON)).toEqual([1, 2, 3]);
		expect(noteClear(alliance, { job: "v", families: [1, 4] }, NOON)).toBeUndefined();
		noteClear(alliance, { job: "next", families: [1, 2] }, NOON + WEEK_SECONDS);
		expect(alliance.clears.size()).toBe(1);
		expect(alliance.photo).toBeUndefined();
	});

	it("keeps the peace inside, and for a day after", () => {
		expect(peaceWith({ allied: { id: "a", members: [1, 2] }, apart: {} }, 2, NOON)).toBeDefined();
		expect(peaceWith({ allied: { id: "a", members: [1, 2] }, apart: {} }, 3, NOON)).toBeUndefined();
		const apart = { ["2"]: NOON + DAY_SECONDS };
		expect(peaceWith({ apart }, 2, NOON + DAY_SECONDS - 1)).toBeDefined();
		expect(peaceWith({ apart }, 2, NOON + DAY_SECONDS)).toBeUndefined();
		expect(isMember(alliance, 2)).toBe(false);
	});
});

describe("The Motor Show", () => {
	let show: Show;
	const car = (id: number) => ({ id, name: `Boss ${id}`, paint: "paint cherry" });
	beforeEach(() => {
		show = { week: weekOf(NOON), entries: {} };
	});

	it("takes cars on Saturday and votes on Sunday, UTC", () => {
		expect([phaseOf(NOON), phaseOf(SATURDAY), phaseOf(SUNDAY)]).toEqual(["closed", "entries", "votes"]);
		expect(phaseOf(nextPart(NOON))).toBe("entries");
		expect(phaseOf(nextPart(SATURDAY))).toBe("votes");
		expect(phaseOf(nextPart(SUNDAY))).toBe("closed");
		expect(enter(show, newCard(NOON), car(1), NOON)).toBeDefined();
		expect(enter(show, newCard(SATURDAY), car(1), SATURDAY)).toBeUndefined();
		expect(enter(show, newCard(SATURDAY), car(1), SATURDAY)).toBe("Your car is in already");
	});

	it("shows three others, never your own and never twice, five times at most", () => {
		for (let id = 1; id <= 30; id++) enter(show, newCard(SATURDAY), car(id), SATURDAY);
		const card = newCard(SUNDAY);
		const rng = new Rng(3);
		for (let i = 0; i < BALLOTS; i++) {
			const ballot = drawBallot(show, card, 1, SUNDAY, rng);
			if (typeIs(ballot, "string")) throw ballot;
			const ids = ballot.map((each) => each.id);
			expect(ids.size()).toBe(3);
			expect(ids.includes(1)).toBe(false);
			for (const id of ids) expect(card.seen.includes(id)).toBe(false);
			expect(castBallot(show, ids, ids[0])).toBe(true);
			card.ballots += 1;
			for (const id of ids) card.seen.push(id);
		}
		expect(typeIs(drawBallot(show, card, 1, SUNDAY, rng), "string")).toBe(true);
		expect(castBallot(show, [2, 3, 4], 9)).toBe(false);
	});

	it("spreads the looks evenly", () => {
		for (let id = 1; id <= 9; id++) enter(show, newCard(SATURDAY), car(id), SATURDAY);
		for (let voter = 100; voter < 130; voter++) {
			const ballot = drawBallot(show, newCard(SUNDAY), voter, SUNDAY, new Rng(voter)) as ReadonlyArray<Entry>;
			castBallot(
				show,
				ballot.map((each) => each.id),
				ballot[0].id,
			);
		}
		for (const [, entry] of pairs(show.entries)) expect(entry.shown).toBe(10);
	});

	it("names a winner only when it is clear", () => {
		const put = (id: number, shown: number, votes: number) =>
			(show.entries[tostring(id)] = { ...car(id), shown, votes });
		put(1, 12, 6);
		put(2, 20, 9);
		expect(winnerOf(show)?.id).toBe(1);
		put(3, 24, 12);
		expect(winnerOf(show)).toBeUndefined();
		put(3, FEWEST_SHOWN - 1, 0);
		expect(winnerOf(show)).toBeUndefined();
		expect(finalists(show).map((each) => each.id)).toEqual([1, 2, 3]);
	});
});

describe("The Ironvale Cup", () => {
	it("counts a pair once a day, in either direction", () => {
		const card = newCupCard(NOON);
		expect(rate(card, { rivalId: 2, won: true, counts: true, at: NOON })).toBe(true);
		expect(rate(card, { rivalId: 2, won: false, counts: true, at: NOON + 60 })).toBe(false);
		expect(rate(card, { rivalId: 3, won: true, counts: false, at: NOON })).toBe(false);
		expect(card.points).toBe(1010);
		rate(card, { rivalId: 2, won: false, counts: true, at: NOON + DAY_SECONDS });
		expect(card.points).toBe(1000);
	});

	it("starts over every four weeks", () => {
		const card = newCupCard(NOON);
		rate(card, { rivalId: 2, won: true, counts: true, at: NOON });
		const later = seasonEnds(seasonOf(NOON)) + 5;
		rate(card, { rivalId: 2, won: true, counts: true, at: later });
		expect(card.points).toBe(1010);
		expect(card.rivals.size()).toBe(1);
		expect(card.season).toBe(seasonOf(NOON) + 1);
	});

	it("ranks by points, then rivals, then who was first", () => {
		const boss = (id: number, points: number, rivals: number, at: number): Standing => {
			const met = new Array<number>();
			for (let i = 0; i < rivals; i++) met.push(i + 100);
			return { ...newCupCard(NOON), id, name: "x", points, rivals: met, at };
		};
		const list = [
			boss(1, 1100, CUP_RIVALS, 5),
			boss(2, 1100, CUP_RIVALS, 3),
			boss(3, 1100, CUP_RIVALS + 1, 9),
			boss(4, 2000, 9, 1),
		];
		expect(rank(list).map((each) => each.id)).toEqual([3, 2, 1]);
	});
});
