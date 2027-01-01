/** Puts up the quiet bit of street where a family stands by its car between two stops. */

import { raise } from "server/places/raise";
import { drawCar } from "server/world/Dressing";
import { toColor } from "server/world/StripDisplay";
import { FamilyState } from "shared/family/familyTypes";
import { worn } from "shared/family/style";
import { CAR, ROADSIDE, ROADSIDE_PIECES } from "shared/places/roadside";
import { Placement } from "shared/world/worldMap";

/** The car of a family that has not picked a color yet. */
const PLAIN = Color3.fromRGB(96, 34, 40);

export function paintOf(state: FamilyState): Color3 {
	const paint = worn(state, "paint")?.color;
	return paint !== undefined ? toColor(paint) : PLAIN;
}

export function buildRoadside(placement: Placement, state: FamilyState): Instance {
	const level = raise(ROADSIDE, ROADSIDE_PIECES, placement);
	const at = new Vector3(placement.originX + CAR.x, 0.1, placement.originZ + CAR.z);
	drawCar(CFrame.lookAt(at, at.add(Vector3.xAxis)), paintOf(state)).Parent = level;
	return level;
}
