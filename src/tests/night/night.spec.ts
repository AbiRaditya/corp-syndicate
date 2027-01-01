import { describe, expect, it } from "../framework";
import {
	ableCrew,
	afterCaught,
	beginNight,
	comeBack,
	dropOut,
	endStop,
	Night,
	offersFor,
	rivalLock,
	seenNight,
	setOut,
	spareAll,
	startRaid,
	stepBack,
	StopEnd,
	takeTrick,
} from "shared/night/night";
import { haulOf, RIVAL_IDS, RivalId, RIVALS } from "shared/night/rivals";
import { BUILT_DANGERS, DANGERS, dangersAt, MOST_DANGERS, STOP_IDS, STOPS, takeOf } from "shared/night/stops";
import { MOST_TRICKS, TRICK_IDS, TRICKS } from "shared/night/tricks";

const LINEUP = { crew: [1, 2], managers: [] };
const fine: StopEnd = { units: 1, conditions: {}, saved: [], left: [], pickedUp: false };

function night(seed = 5, rival: RivalId = "hale", first = false): Night {
	return beginNight({ id: `night:${seed}`, rival, seed, lineup: LINEUP, first });
}
/** One stop from the offer to the car, with whatever was found. */
function play(on: Night, index = 0, ending = fine): void {
	expect(setOut(on, index) !== undefined).toBe(true);
	endStop(on, ending);
	if (on.found !== undefined) expect(takeTrick(on, on.found[0])).toBe(true);
}

describe("What a night offers", () => {
	it("gives two things to choose from, the second rougher and better paid", () => {
		for (const rival of RIVAL_IDS)
			for (let seed = 1; seed <= 60; seed++) {
				const on = night(seed, rival);
				while (on.offers.size() > 0) {
					const [calm, rough] = on.offers;
					expect(on.offers.size()).toBe(2);
					expect(rough.dangers.size() > calm.dangers.size()).toBe(true);
					expect(rough.dangers.size() <= MOST_DANGERS).toBe(true);
					expect(rough.take.cash > STOPS[rough.stop].take.cash).toBe(true);
					for (const { stop, dangers } of on.offers) {
						expect(stop === RIVALS[rival].stop).toBe(false);
						expect(on.done.some((each) => each.stop === stop)).toBe(false);
						expect(new Set(dangers).size()).toBe(dangers.size());
						for (const danger of dangers) expect(dangersAt(stop).includes(danger)).toBe(true);
					}
					play(on, seed % 2);
				}
				expect(on.done.size()).toBe(STOP_IDS.size() - 1);
			}
	});

	it("is the same again for whoever leaves and comes back, and another one the next night", () => {
		const on = night(9);
		const key = (each: Night) => each.offers.map((o) => `${o.stop}${o.dangers.join()}${o.seed}`).join("|");
		expect(offersFor(on)).toEqual(on.offers);
		const kinds = new Set<string>();
		for (let seed = 1; seed <= 20; seed++) kinds.add(key(night(seed)));
		expect(kinds.size() >= 18).toBe(true);
	});

	it("never offers a danger that no place does anything with yet", () => {
		for (let seed = 1; seed <= 60; seed++)
			for (const { dangers } of night(seed).offers)
				for (const danger of dangers) expect(BUILT_DANGERS.includes(danger)).toBe(true);
	});

	it("begins with one easy stop on the very first night", () => {
		const on = night(3, "hale", true);
		expect(on.offers.map((each) => each.stop)).toEqual(["payroll"]);
		expect(on.offers[0].dangers).toEqual([]);
	});

	it("pays more for danger, and for coming later", () => {
		expect(takeOf("payroll", [], 0).cash).toBe(300);
		expect(takeOf("payroll", ["crew"], 0).cash > takeOf("payroll", ["rain"], 0).cash).toBe(true);
		expect(takeOf("payroll", [], 1).cash > takeOf("payroll", [], 0).cash).toBe(true);
	});

	it("only keeps rivals apart who have to be beaten in turn", () => {
		expect(rivalLock({}, "hale")).toBe(undefined);
		expect(rivalLock({}, "nico") !== undefined).toBe(true);
		expect(rivalLock({ hale: { tried: 3, beaten: 1 } }, "nico")).toBe(undefined);
	});
});

describe("The car and its trunk", () => {
	it("adds up what every stop paid, and a stop without a result pays nothing", () => {
		const on = night(4);
		const [first] = on.offers;
		play(on, 0);
		expect(on.car).toEqual({ cash: first.take.cash, crates: first.take.crates });
		const before = { ...on.car };
		play(on, 0, { ...fine, units: 0 });
		expect(on.car).toEqual(before);
		expect(on.phase).toBe("choose");
	});

	it("only ever finds tricks that are of use tonight, and never the same one twice", () => {
		for (const rival of RIVAL_IDS)
			for (let seed = 1; seed <= 60; seed++) {
				const on = night(seed, rival);
				while (on.offers.size() > 0) {
					setOut(on, seed % 2);
					const at = on.now!.stop;
					endStop(on, fine);
					expect(on.found?.size()).toBe(2);
					for (const trick of on.found!) {
						expect(TRICKS[trick].from.includes(at)).toBe(true);
						expect(RIVALS[rival].soft[trick] !== undefined).toBe(true);
						expect(on.tricks.includes(trick)).toBe(false);
					}
					takeTrick(on, on.found![seed % 2]);
				}
				expect(on.tricks.size() <= MOST_TRICKS).toBe(true);
			}
	});

	it("waits for the trick before anything else, and takes only one that was offered", () => {
		const on = night(4);
		setOut(on, 0);
		endStop(on, fine);
		expect(setOut(on, 0)).toBe(undefined);
		expect(startRaid(on)).toBe(false);
		const other = TRICK_IDS.find((id) => !on.found!.includes(id))!;
		expect(takeTrick(on, other)).toBe(false);
		expect(takeTrick(on, on.found![1])).toBe(true);
		expect(startRaid(on)).toBe(true);
		expect(on.phase).toBe("raid");
	});

	it("needs at least one stop before the raid", () => {
		expect(startRaid(night(2))).toBe(false);
	});

	it("loses half when they are caught, and never the last crate", () => {
		expect(afterCaught({ cash: 701, crates: 3 })).toEqual({ cash: 351, crates: 2 });
		expect(afterCaught({ cash: 0, crates: 1 })).toEqual({ cash: 0, crates: 1 });
	});
});

describe("The people along for the night", () => {
	it("remembers wounds, and does without whoever was carried out or left behind", () => {
		const on = night(8);
		play(on, 0, { ...fine, conditions: { "0": { health: 40, armor: 0 } }, saved: [1] });
		expect(on.conditions["0"].health).toBe(40);
		expect(ableCrew(on)).toEqual([2]);
		play(on, 0, { ...fine, left: [2], pickedUp: true });
		expect(ableCrew(on)).toEqual([]);
		expect(on.out).toEqual([1]);
		expect(on.lost).toEqual([2]);
		expect(on.pickedUp).toBe(true);
	});

	it("puts them back before the same stop after one lost connection, and ends the night at the second", () => {
		const on = night(6);
		const before = on.offers;
		setOut(on, 1);
		expect(dropOut(on)).toBe(true);
		stepBack(on);
		expect(on.offers).toEqual(before);
		expect(on.now).toBe(undefined);
		setOut(on, 1);
		expect(dropOut(on)).toBe(false);
	});
});

describe("Coming back to a night", () => {
	it("changes nothing for whoever left while choosing, however often", () => {
		const on = night(6);
		for (let i = 0; i < 5; i++) expect(comeBack(on)).toBe("on");
		expect(on.drops).toBe(0);
	});

	it("stands before the same stop once, and is caught the second time, with nobody lost for it", () => {
		const on = night(6);
		const before = on.offers;
		const first = setOut(on, 1);
		expect(comeBack(on)).toBe("again");
		expect(on.offers).toEqual(before);
		expect(setOut(on, 1)).toEqual(first);
		expect(comeBack(on)).toBe("caught");
		expect(on.phase).toBe("choose");
		expect(on.lost).toEqual([]);
	});

	it("counts a raid like a stop, and may start it again", () => {
		const on = night(6);
		play(on);
		startRaid(on);
		expect(comeBack(on)).toBe("again");
		expect(startRaid(on)).toBe(true);
	});

	it("only hurts people in the very first stop", () => {
		const ending = spareAll({ ...fine, saved: [1], left: [1, 2] });
		expect(ending.left).toEqual([]);
		expect(ending.saved).toEqual([1, 2]);
	});

	it("tells a screen nothing about what is going to happen", () => {
		const on = night(6);
		setOut(on, 1);
		on.notes.rescuers.push(1);
		const seen = seenNight(on);
		for (const each of [seen.now!, ...seen.offers]) expect(each.seed + each.twist).toBe(0);
		expect(seen.seed).toBe(0);
		expect(seen.notes.rescuers).toEqual([]);
		expect(seen.offers.map((each) => each.take)).toEqual(on.offers.map((each) => each.take));
		expect(on.offers[0].seed > 0).toBe(true);
	});
});

describe("Rivals", () => {
	it("have more to take than any stop on the way", () => {
		for (const rival of RIVAL_IDS) {
			const on = night(1, rival);
			const best = math.max(
				...STOP_IDS.map(
					(stop) =>
						takeOf(
							stop,
							dangersAt(stop).filter((_, i) => i < 3),
							1,
						).cash,
				),
			);
			expect(haulOf(rival).cash > best).toBe(true);
			expect(on.offers.size()).toBe(2);
		}
	});

	it("can be helped against with at least two tricks from every stop on the way", () => {
		for (const rival of RIVAL_IDS) {
			for (const stop of STOP_IDS) {
				if (stop === RIVALS[rival].stop) continue;
				const use = TRICK_IDS.filter(
					(id) => TRICKS[id].from.includes(stop) && RIVALS[rival].soft[id] !== undefined,
				);
				// Two are offered, and one may be in the trunk already.
				expect(use.size() >= 3).toBe(true);
			}
		}
	});

	it("never promises a trick that cannot be found on the way to them", () => {
		for (const rival of RIVAL_IDS)
			for (const trick of TRICK_IDS) {
				if (RIVALS[rival].soft[trick] === undefined) continue;
				expect(TRICKS[trick].from.some((stop) => stop !== RIVALS[rival].stop)).toBe(true);
			}
	});

	it("says every danger in a few words", () => {
		for (const [, { title, text }] of pairs(DANGERS)) expect(title.size() <= 16 && text.size() <= 48).toBe(true);
	});
});
