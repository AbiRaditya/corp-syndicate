/** Hale's tow trucks. */

import { saloon, Shape } from "server/jobs/drive/car";
import { mover } from "server/places/movers";
import { TOW_MOVERS } from "shared/places/towyardModels";
import { DECOR } from "shared/sim/sight";

/** Drawn as large as the delivery truck, and driven through streets a car and a half wide. */
const GROWN = Vector3.one.mul(0.6);
const BOOM_FOOT = new CFrame(0, 3.701 * 0.6, -3.06 * 0.6);

export function towTruck(color: Color3): Shape {
	return (at) => {
		// Like every car from the workshop it looks the other way.
		const turned = at.mul(CFrame.Angles(0, math.pi, 0));
		const truck = mover(TOW_MOVERS, "tow/truck", turned, undefined, GROWN, color);
		if (truck === undefined) return saloon(color)(at);
		const boom = mover(TOW_MOVERS, "tow/truck boom", turned.mul(BOOM_FOOT), undefined, GROWN);
		for (const part of boom?.GetChildren() ?? []) part.Parent = truck;
		truck.AddTag(DECOR);
		return truck;
	};
}
