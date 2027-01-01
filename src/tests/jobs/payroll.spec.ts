import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import { WALK_SPEED } from "shared/config/balance";
import { Manner } from "shared/jobs/deeds";
import {
	ALARMS,
	BELL_AFTER,
	clippingOf,
	CRANE_WALK,
	DOCK,
	DRIVES_IN,
	FOREMAN,
	FUSE,
	GATEKEEPER,
	HIDING,
	HOOK,
	INSIDE,
	LEAK,
	LINE_SPEED,
	OVER_THE_RAILING,
	OVERALLS,
	SECOND_BOOT,
	shareOf,
	SURPRISES,
	VALVE,
	VENTS,
	WHISTLE,
} from "shared/jobs/payroll";
import { TWISTS } from "shared/jobs/rotation";
import { secondsFor } from "shared/jobs/track";
import { BRANCHES, GALLERY, Landing, LEVERS, MAIN_LINE, START, STEELWORKS } from "shared/places/steelworks";

const { bounds, solids } = STEELWORKS;
const walk = new Walk(bounds, solids).from(START);
const LANDINGS: ReadonlyArray<Landing> = ["dock", "coal", "canteen"];
/** Walls with a slot for the line. */
const SLOTS = ["HallFront", "HallWest", "HallEast", "CanteenRoof", "HallFrontLintel", "HallEastLintel"];

/** What something this big runs into on its way, apart from walls with a slot. */
function meets(way: ReadonlyArray<Vector3>, half: number, below: number): string | undefined {
	for (let i = 1; i < way.size(); i++) {
		const leg = way[i].sub(way[i - 1]);
		const steps = math.ceil(leg.Magnitude);
		for (let step = 0; step <= steps; step++) {
			const { X, Y, Z } = way[i - 1].add(leg.mul(step / steps));
			const hit = solids.find(
				(solid) =>
					X > solid.x0 - half &&
					X < solid.x1 + half &&
					Z > solid.z0 - half &&
					Z < solid.z1 + half &&
					solid.y1 > Y - below + 0.5 &&
					solid.y0 < Y,
			);
			if (hit !== undefined && !SLOTS.includes(hit.name)) return `${hit.name} at (${X}, ${Y}, ${Z})`;
		}
	}
	return undefined;
}

describe("Payroll Run", () => {
	it("has everybody on a floor they can walk about on", () => {
		for (const { name, round } of [GATEKEEPER, ...INSIDE, FOREMAN, ...DOCK])
			for (const spot of round) if (!walk.canReach(spot)) throw `${name} cannot stand at ${spot.x}, ${spot.z}`;
		for (const landing of LANDINGS) {
			const way = BRANCHES[landing];
			const { X, Z } = way[way.size() - 1];
			if (!walk.canReach({ x: X, z: Z })) throw `nobody gets to the case at the ${landing}`;
			if (!walk.canReach(LEVERS[landing])) throw `nobody gets to the lever for the ${landing}`;
		}
		for (const spot of HIDING) if (!walk.canReach(spot)) throw `nobody can hide ${spot.where}`;
		for (const spot of ALARMS) if (!walk.canReach(spot)) throw `nobody gets to the ${spot.kind}`;
		for (const spot of [WHISTLE, FUSE, OVERALLS.at])
			if (!walk.canReach(spot)) throw `nobody gets to ${spot.x}, ${spot.z}`;
		if (!walk.canReach(HOOK.lever)) throw "nobody gets to the lever of the hook";
		if (!walk.canReach(VALVE)) throw "nobody gets to the valve";
		if (!walk.canReach(OVER_THE_RAILING)) throw "nobody gets to what fell over the railing";
		for (const { at } of CRANE_WALK) if (!walk.canReach(at)) throw `Crane cannot stop at ${at.x}, ${at.z}`;
	});

	it("has room for the car to come in by the dock gate", () => {
		for (let i = 1; i < DRIVES_IN.size(); i++) {
			const [a, b] = [DRIVES_IN[i - 1], DRIVES_IN[i]];
			const leg = new Vector3(b.x - a.x, 0, b.z - a.z);
			for (let step = 0; step <= leg.Magnitude; step++) {
				const { X, Z } = new Vector3(a.x, 0, a.z).add(leg.Unit.mul(step));
				const hit = solids.find(
					({ name, x0, x1, z0, z1, y0, y1 }) =>
						name !== "Car" && y1 > 1 && y0 < 5 && X > x0 - 4 && X < x1 + 4 && Z > z0 - 4 && Z < z1 + 4,
				);
				if (hit !== undefined) throw `the car hits ${hit.name} at ${X}, ${Z}`;
			}
		}
		expect(walk.canReach(SECOND_BOOT)).toBe(true);
	});

	it("sends the case over everybody's heads, and through no wall without a slot", () => {
		expect(meets(MAIN_LINE, 1.5, 4)).toBe(undefined);
		for (const landing of LANDINGS) expect(meets(BRANCHES[landing], 1.5, 2)).toBe(undefined);
	});

	it("leaves time to get from the stairs to a lever, and to change one's mind", () => {
		const top = { x: -54, z: -88 };
		const way = math.abs(LEVERS.coal.z - top.z) + math.abs(LEVERS.coal.x + 64) + math.abs(top.x + 64);
		const time = BELL_AFTER + secondsFor({ points: MAIN_LINE, speed: LINE_SPEED });
		expect(way / WALK_SPEED + 4 < time).toBe(true);
	});

	it("has room for the hook to swing, and for steam to blow", () => {
		const low = (x: number, z: number) => new Vector3(x, 6, z);
		expect(meets([low(HOOK.from.x, HOOK.from.z), low(HOOK.to.x, HOOK.to.z)], 2, 5)).toBe(undefined);
		for (const { at, way, reach } of [...VENTS, LEAK]) {
			const from = low(at.x + way.x * 2, at.z + way.z * 2);
			expect(meets([from, low(at.x + way.x * reach, at.z + way.z * reach)], 1, 5)).toBe(undefined);
		}
	});

	it("keeps the levers upstairs and a hand's breadth apart", () => {
		for (const landing of LANDINGS) expect(LEVERS[landing].y).toBe(GALLERY);
		expect(math.abs(LEVERS.dock.z - LEVERS.canteen.z) >= 3).toBe(true);
	});

	it("has something new go wrong each time, and a headline for every way it can go", () => {
		expect(SURPRISES.size()).toBe(TWISTS);
		const manners: ReadonlyArray<Manner> = ["ghost", "quiet", "loud", "gunfire"];
		const seen = new Set<string>();
		for (const landing of LANDINGS)
			for (const manner of manners) seen.add(clippingOf(shareOf(landing), manner).headline);
		expect(seen.size()).toBe(8);
	});
});
