import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import { distance } from "shared/carry/carryRules";
import { isOpen } from "shared/chase/boxes";
import {
	BACK_DOOR,
	BY_THE_BACK_DOOR,
	CASH_BOX,
	GATEWAY,
	HALE,
	HALE_RUNS,
	HELP_COMES,
	HIS_TRUCK_LEAVES,
	IN_A_TRUNK,
	NOT_THIS_ONE,
	OLD_HALE,
	SHUTTER_OUTSIDE,
	STRETCH,
} from "shared/night/places/hale";
import { alarmsOf, guardsOf } from "shared/night/places/site";
import { RIVALS } from "shared/night/rivals";
import { TRICK_IDS } from "shared/night/tricks";
import { BOARDS, GATE, LEVERS, SHUTTER, STANDS, WICKET, WINCH } from "shared/places/towyard";
import { Rect, Spot } from "shared/world/districtLayout";

const { bounds, solids } = HALE.place;
const round = ({ x, z }: Spot, by: number): Rect => ({ x0: x - by, x1: x + by, z0: z - by, z1: z + by });
const WAYS: Record<string, Rect> = {
	boards: round(BOARDS, 3),
	wicket: round(WICKET, 3),
	shutter: SHUTTER,
	"back door": BACK_DOOR,
};
/** Everywhere one has to get to for the whole of it. */
const WANTED: Record<string, Spot> = { ...HALE.lies, levers: LEVERS, winch: WINCH };
for (const { at } of STANDS)
	WANTED[`car at ${at.x}`] = { x: at.x + (at.x < -110 ? 9 : 0), z: at.z + (at.x < -110 ? 4 : 8) };

describe("Hale & Sons, all of it", () => {
	it("can be emptied through every way in alone", () => {
		for (const [name] of pairs(WAYS)) {
			const closed = new Array<Rect>();
			closed.push(GATE);
			for (const [other, rect] of pairs(WAYS)) if (other !== name) closed.push(rect);
			const walk = new Walk(bounds, solids, closed).from(HALE.start);
			for (const [what, spot] of pairs(WANTED))
				if (!walk.canReach(spot)) throw `nobody gets to the ${what} through the ${name}`;
		}
	});

	it("is shut without a way in, and lets nobody out of the map", () => {
		const closed = [GATE, WAYS.boards, WAYS.wicket, WAYS.shutter, WAYS["back door"]];
		const walk = new Walk(bounds, solids, closed).from(HALE.start);
		for (const [what, spot] of pairs(WANTED)) if (walk.canReach(spot)) throw `the ${what} is out in the open`;
		expect(new Walk(bounds, solids).from(HALE.start).wayOut()).toBe(undefined);
	});

	it("has both cars, and what is done outside, where one gets to without going in", () => {
		const closed = [GATE, WAYS.boards, WAYS.wicket, WAYS.shutter, WAYS["back door"]];
		const walk = new Walk(bounds, solids, closed).from(HALE.start);
		for (const spot of [HALE.car.trunk, HALE.secondCar.trunk, BY_THE_BACK_DOOR, SHUTTER_OUTSIDE])
			expect(walk.canReach(spot)).toBe(true);
	});

	it("knows where every prize is, and has the crates far apart", () => {
		for (const { id } of RIVALS.hale.prizes) expect(HALE.lies[id] !== undefined || id === IN_A_TRUNK).toBe(true);
		expect(HALE.lies[CASH_BOX] !== undefined).toBe(true);
		expect(distance(HALE.lies.parts, HALE.lies.radios) > 90).toBe(true);
		expect(NOT_THIS_ONE.size() >= STANDS.size() - 1).toBe(true);
	});

	it("has as many people on watch as it says, two less the first time, and none of them in a wall", () => {
		expect(HALE.guards.size()).toBe(RIVALS.hale.guards);
		expect(guardsOf(HALE, [], true).size()).toBe(RIVALS.hale.guards - 2);
		expect(guardsOf(HALE, [], true).some(({ name }) => name === OLD_HALE)).toBe(true);
		expect(guardsOf(HALE, ["bribe"], false).some(({ name }) => name === STRETCH)).toBe(false);
		expect(alarmsOf(HALE, ["cutters"]).size()).toBe(0);
		const walk = new Walk(bounds, solids).from(HALE.start);
		for (const { name, round: stops, mutters, skills } of HALE.guards) {
			expect(skills !== undefined).toBe(true);
			expect((mutters?.size() ?? 0) >= 2).toBe(true);
			for (const stop of stops) if (!walk.canReach(stop)) throw `${name} cannot stand at ${stop.x}, ${stop.z}`;
		}
	});

	it("gives Old Hale a way to his truck, and his truck and theirs room to drive", () => {
		const walk = new Walk(bounds, solids).from(HALE.start);
		for (const spot of HALE_RUNS) expect(walk.canReach(spot)).toBe(true);
		const low = solids.filter(({ name, y0, y1 }) => y0 < 5 && y1 > 0.5 && name !== "YardTruck");
		for (const way of [HIS_TRUCK_LEAVES, HELP_COMES])
			for (let i = 1; i < way.size(); i++)
				if (!isOpen(way[i - 1], way[i], low, 2.6)) throw `no room at ${way[i].x}, ${way[i].z}`;
		expect(GATEWAY.x > GATE.x0 && GATEWAY.x < GATE.x1).toBe(true);
	});

	it("does something with every trick that is of use here", () => {
		const made = ["key", "bribe", "cutters", "plan", "second car", "flares", "sausages", "doctor"];
		for (const trick of TRICK_IDS) expect(RIVALS.hale.soft[trick] !== undefined).toBe(made.includes(trick));
	});
});
