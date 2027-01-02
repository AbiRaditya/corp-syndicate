import { describe, expect, it } from "../framework";
import { skilledStats } from "shared/family/crewTraits";
import { BELOW, BROKERS_MEN, NICO, VINCE } from "shared/jobs/cross";
import { DOCK, FOREMAN, GATEKEEPER, INSIDE } from "shared/jobs/payroll";
import { HALE, TOW_MEN } from "shared/jobs/tow";
import { HALE as HALES_RAID } from "shared/night/places/hale";
import { STOP_IDS, StopId, STOPS } from "shared/night/stops";
import { withArmedChief, withMoreGuards } from "shared/watch/more";
import { Evening, MOST_NERVE, nerveOf, Person, steeled, withNerve, wordOf } from "shared/watch/nerve";
import { GuardPlan } from "shared/watch/plan";

const PEOPLE: Record<StopId, ReadonlyArray<GuardPlan>> = {
	payroll: [GATEKEEPER, ...INSIDE, FOREMAN, ...DOCK],
	"tow yard": [HALE, ...TOW_MEN],
	"double cross": [NICO, VINCE, ...BELOW],
};
const LEVELS: ReadonlyArray<number> = [0, 2, 3, 4];

function evening(over: Partial<Evening>): number {
	return nerveOf({ base: 0, done: 0, dangers: 0, first: false, alone: false, ...over });
}

describe("How good the people at a stop are tonight", () => {
	it("grows with the place, with what is done, and with two dangers or more", () => {
		expect(evening({})).toBe(0);
		expect(evening({ base: 1 })).toBe(1);
		expect(evening({ done: 1, dangers: 1 })).toBe(1);
		expect(evening({ done: 1, dangers: 2 })).toBe(2);
		expect(evening({ base: 1, done: 1, dangers: 3 })).toBe(3);
		expect(evening({ base: 1, done: 5, dangers: 3 })).toBe(MOST_NERVE);
	});

	it("leaves the very first stop of a new family alone, and spares whoever has no crew", () => {
		expect(evening({ base: 1, dangers: 3, first: true })).toBe(0);
		expect(evening({ base: 1, done: 2, dangers: 3, alone: true })).toBe(1);
		expect(evening({ alone: true })).toBe(0);
	});

	it("starts at the steelworks as before, and a little higher at the other two", () => {
		expect(STOPS.payroll.nerve).toBe(0);
		expect(STOPS["tow yard"].nerve).toBe(1);
		expect(STOPS["double cross"].nerve).toBe(1);
	});

	it("is said by the crew from the second stop on, and only when it means something", () => {
		expect(wordOf(1, 0)).toBe(undefined);
		expect(wordOf(0, 1)).toBe(undefined);
		const said = new Set<string>();
		for (let nerve = 1; nerve <= MOST_NERVE; nerve++) said.add(wordOf(nerve, 1)!);
		expect(said.size()).toBe(MOST_NERVE);
	});
});

describe("Everybody who works at a stop, on such a night", () => {
	it("is exactly who they always were while nobody has heard anything", () => {
		for (const stop of STOP_IDS) {
			const plan = { guards: PEOPLE[stop] };
			expect(withNerve(plan, 0)).toBe(plan);
		}
	});

	it("gets better at all three places, and has a nature of their own written down", () => {
		for (const stop of STOP_IDS)
			for (let nerve = 1; nerve <= MOST_NERVE; nerve++) {
				const { guards } = withNerve({ guards: PEOPLE[stop] }, nerve);
				guards.forEach((each, index) => {
					const was = PEOPLE[stop][index];
					if (was.harmless === true) {
						expect(each).toBe(was);
						return;
					}
					expect(was.nature !== undefined).toBe(true);
					expect(each.skills?.level).toBe(LEVELS[nerve]);
					expect(each.skills?.trait).toBe(was.nature!.trait);
					expect(each.skills?.garment).toBe(nerve >= 2 ? "vest" : "padded");
					expect(each.health).toBe(nerve >= 2 ? undefined : was.health);
					expect(each.skills?.gun).toBe(undefined);
					expect(each.weapon).toBe(nerve >= 3 && was.weapon === "fists" ? "knuckles" : was.weapon);
					// Where they walk, and what they know, is as before.
					expect(each.round).toBe(was.round);
					expect(each.knowsAll).toBe(was.knowsAll);
				});
			}
	});

	it("never gets worse at anything that counts in a fight", () => {
		const at = (level: number) => skilledStats({ level, trait: "steady", specialty: "enforcer" });
		for (let nerve = 2; nerve <= MOST_NERVE; nerve++) {
			const [less, more] = [at(LEVELS[nerve - 1]), at(LEVELS[nerve])];
			const [thin, thick] = [nerve - 1, nerve].map(
				(each) => skilledStats(steeled<Person>({}, each).skills!).armor,
			);
			expect(thick >= thin).toBe(true);
			expect(more.health >= less.health).toBe(true);
			expect(more.strength >= less.strength).toBe(true);
		}
	});

	it("still has one gun at the most, in the hand of whoever runs the place", () => {
		for (const stop of STOP_IDS) {
			const { guards } = withArmedChief(withNerve(withMoreGuards({ guards: PEOPLE[stop] }), 3));
			const armed = guards.filter(({ skills }) => skills?.gun !== undefined);
			expect(armed.size()).toBe(1);
			expect(armed[0].chief).toBe(true);
			expect(armed[0].skills?.level).toBe(4);
		}
	});

	it("leaves people with a file as their file says, and covers whoever is hired later", () => {
		for (const each of HALES_RAID.guards) expect(steeled(each, 3)).toBe(each);
		for (const { nature } of BROKERS_MEN) expect(steeled<Person>({ health: 80, nature }, 1).skills?.level).toBe(2);
	});
});
