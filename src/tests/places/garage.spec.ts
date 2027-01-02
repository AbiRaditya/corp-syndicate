import { describe, expect, it } from "../framework";
import { Walk } from "../walkplan";
import {
	BACK_DOOR,
	DECK,
	DRIVE_IN,
	GARAGE,
	LIFT,
	PARKED,
	PLACES_TO_BE,
	START,
	WELL,
	WELL_LANDS,
} from "shared/places/garage";
import { CROWN_MODELS } from "shared/places/garageModels";
import { Rect, Spot } from "shared/world/districtLayout";

const { bounds, solids } = GARAGE;
const round = ({ x, z }: Spot, by: number): Rect => ({ x0: x - by, x1: x + by, z0: z - 4, z1: z + 4 });

describe("The Crown Garage", () => {
	it("leads everywhere by the ramp alone and by the back stairs alone", () => {
		for (const closed of [round(DRIVE_IN, 14), round(BACK_DOOR, 5)]) {
			const walk = new Walk(bounds, solids, [closed]).from(START);
			for (const [name, spot] of pairs(PLACES_TO_BE)) {
				if (name === "drive-in" || name === "back door") continue;
				if (!walk.canReach(spot)) throw `nobody gets to the ${name}`;
			}
		}
	});

	it("lets nobody out", () => {
		expect(new Walk(bounds, solids).from(START).wayOut()).toBe(undefined);
	});

	it("keeps the lift and the light well clear, below and above", () => {
		const meets = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
		for (const hole of [LIFT, WELL]) {
			for (const each of solids) {
				if (each.y1 <= 0.1 || each.y0 > DECK + 5 || !meets(each, hole)) continue;
				if (each.name.find("Rail")[0] === undefined) throw `${each.name} is in the way`;
			}
		}
		expect(WELL_LANDS.x > WELL.x0 && WELL_LANDS.x < WELL.x1).toBe(true);
	});

	it("leaves no gap behind the cart, and its model stands where it is solid", () => {
		const cart = solids.find(({ name }) => name === "Cart")!;
		const front = solids.find(({ name }) => name === "Front")!;
		expect(cart.z1).toBe(front.z0);
		const [x, , z] = CROWN_MODELS.find(({ id }) => id === "crown/cart")!.at![0];
		expect(x).toBeCloseTo((cart.x0 + cart.x1) / 2);
		expect(z).toBeCloseTo((cart.z0 + cart.z1) / 2);
	});

	it("leaves no gap between the foot of the sign and the parapet", () => {
		const foot = solids.find(({ name }) => name === "SignFoot")!;
		const edge = solids.find(({ name, y0, z1 }) => name === "Parapet" && y0 === DECK && z1 === -30)!;
		expect(foot.z1).toBe(edge.z0);
	});

	it("parks no car inside another one", () => {
		PARKED.forEach((a, i) =>
			PARKED.forEach((b, j) => {
				if (j <= i || (a.at.y ?? 0) !== (b.at.y ?? 0)) return;
				const wide = (car: typeof a) => (car.turn === 90 ? [6.2, 3] : [3, 6.2]);
				const [p, q] = [wide(a), wide(b)];
				const apart = math.abs(a.at.x - b.at.x) >= p[0] + q[0] || math.abs(a.at.z - b.at.z) >= p[1] + q[1];
				if (!apart) throw `two cars at ${a.at.x}, ${a.at.z}`;
			}),
		);
	});
});
