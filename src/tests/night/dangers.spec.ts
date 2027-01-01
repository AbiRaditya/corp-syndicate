import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import { BELOW, COMPANY as CROWN_COMPANY, NICO, VINCE, WAYS as CROWN_WAYS } from "shared/jobs/cross";
import { COMPANY as STEEL_COMPANY, DOCK, FOREMAN, GATEKEEPER, INSIDE, WAYS as STEEL_WAYS } from "shared/jobs/payroll";
import { ASLEEP, COMPANY as TOW_COMPANY, heed, HALE, RESTLESS, TOW_MEN, WAYS as TOW_WAYS } from "shared/jobs/tow";
import { GARAGE, PLACES_TO_BE as IN_GARAGE, START as AT_GARAGE } from "shared/places/garage";
import { High, Place, Solid } from "shared/places/place";
import { PLACES_TO_BE as IN_WORKS, START as AT_WORKS, STEELWORKS } from "shared/places/steelworks";
import { ARRIVE, GATE, PLACES_TO_BE as IN_YARD, SHUTTER, TOWYARD } from "shared/places/towyard";
import { withArmedChief } from "shared/watch/more";
import { GuardPlan, WayIn } from "shared/watch/plan";
import { isUnlit } from "shared/watch/senses";
import { Rect, Spot } from "shared/world/districtLayout";

interface Stop {
	readonly place: Place;
	readonly from: Spot;
	readonly to: Readonly<Record<string, High>>;
	readonly ways: ReadonlyArray<WayIn>;
	readonly company: ReadonlyArray<High>;
	readonly guards: ReadonlyArray<GuardPlan>;
	/** Shut until somebody opens it from inside. */
	readonly closed: ReadonlyArray<Rect>;
}
const STOPS: Record<string, Stop> = {
	steelworks: {
		place: STEELWORKS,
		from: AT_WORKS,
		to: IN_WORKS,
		ways: STEEL_WAYS,
		company: STEEL_COMPANY,
		guards: [GATEKEEPER, ...INSIDE, FOREMAN, ...DOCK],
		closed: [],
	},
	"tow yard": {
		place: TOWYARD,
		from: ARRIVE,
		to: IN_YARD,
		ways: TOW_WAYS,
		company: TOW_COMPANY,
		guards: [HALE, ...TOW_MEN],
		closed: [GATE, SHUTTER],
	},
	"crown garage": {
		place: GARAGE,
		from: AT_GARAGE,
		to: IN_GARAGE,
		ways: CROWN_WAYS,
		company: CROWN_COMPANY,
		guards: [NICO, VINCE, ...BELOW],
		closed: [],
	},
};

function boards({ name, over, from = 0, top }: WayIn): Solid {
	return { name, look: "metal", ...over, y0: from, y1: top };
}

describe("What makes a stop harder", () => {
	it("shuts one way in, and always leaves another to everything there is", () => {
		for (const [name, { closed, from, place, to, ways }] of pairs(STOPS)) {
			expect(ways.size() >= 2).toBe(true);
			for (const shut of ways) {
				const walk = new Walk(place.bounds, [...place.solids, boards(shut)], closed).from(from);
				for (const [what, spot] of pairs(to))
					if (!walk.canReach(spot) && !(spot.x === shut.over.x0 && spot.z === shut.over.z0))
						throw `${name}, ${shut.name} shut: nobody gets to the ${what}`;
			}
		}
	});

	it("really shuts it: with every way in closed nobody gets anywhere", () => {
		const { closed, from, place, ways } = STOPS["tow yard"];
		const walk = new Walk(place.bounds, [...place.solids, ...ways.map(boards)], closed).from(from);
		expect(walk.canReach(IN_YARD.keys)).toBe(false);
	});

	it("gives exactly one person in every place a gun, and nobody else anything", () => {
		for (const [, { guards }] of pairs(STOPS)) {
			const armed = withArmedChief({ guards }).guards;
			expect(armed.filter(({ skills }) => skills?.gun !== undefined).size()).toBe(1);
			guards.forEach((each, index) => {
				if (each.chief !== true) expect(armed[index]).toBe(each);
			});
		}
	});

	it("lets another crew in where one can stand, in the street", () => {
		for (const [, { company, from, place }] of pairs(STOPS)) {
			const walk = new Walk(place.bounds, place.solids).from(from);
			expect(company.size() >= 2).toBe(true);
			for (const spot of company) expect(walk.canReach(spot)).toBe(true);
		}
	});

	it("keeps Duchess awake once she has had her nap, and no less friendly for a sandwich", () => {
		let dog = RESTLESS;
		for (let i = 0; i < 100; i++) dog = heed(dog, 0, 1);
		expect(dog.mood).toBe("listens");
		const steps = (from: typeof dog) => {
			let [now, count] = [from, 0];
			while (now.mood !== "barks" && count < 1000) {
				now = heed(now, 0.3, 0.1);
				count += 1;
			}
			return count;
		};
		expect(steps(RESTLESS) < steps(ASLEEP)).toBe(true);
	});
});

describe("Half the lamps out", () => {
	const lamps = [
		{ at: { x: 0, y: 0, z: 0 }, reach: 30, on: true },
		{ at: { x: 40, y: 0, z: 0 }, reach: 30, on: false },
		{ at: { x: 40, y: 18, z: 0 }, reach: 30, on: true },
	];

	it("is dark under the ones that are out, and where none ever reached", () => {
		expect(isUnlit({ x: 5, y: 0, z: 0 }, lamps)).toBe(false);
		expect(isUnlit({ x: 35, y: 0, z: 0 }, lamps)).toBe(true);
		expect(isUnlit({ x: 5, y: 0, z: 90 }, lamps)).toBe(true);
	});

	it("asks the lamps of the same floor only", () => {
		expect(isUnlit({ x: 35, y: 17, z: 0 }, lamps)).toBe(false);
	});
});
