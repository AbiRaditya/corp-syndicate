import { describe, it } from "../framework";
import { checkGround, checkScenery } from "../placeChecks";
import { BESIDE_CAR, ROADSIDE, ROADSIDE_PIECES } from "shared/places/roadside";

describe("The street by the car", () => {
	it("has room for everybody, and no way out", () => {
		checkGround(ROADSIDE.bounds, ROADSIDE.solids, BESIDE_CAR[0], BESIDE_CAR);
	});

	it("costs a phone next to nothing", () => {
		checkScenery(ROADSIDE.bounds, ROADSIDE.solids, ROADSIDE_PIECES, [], 0, ["LampPost"]);
	});
});
