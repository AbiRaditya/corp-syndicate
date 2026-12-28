/** Turning a place's own studs into the world's, and back. */

import { FAMILY_SLOTS } from "shared/config/balance";
import { Spot } from "shared/world/districtLayout";

export interface Placement {
	readonly originX: number;
	readonly originZ: number;
}

const PER_ROW = 8;
const SPACING = 750;

/** One private place for each family, in two rows with so much empty land between them that nobody sees another. */
export function privatePlaces(firstRowZ: number): ReadonlyArray<Placement> {
	const out = new Array<Placement>();
	const away = firstRowZ < 0 ? -1 : 1;
	for (let i = 0; i < FAMILY_SLOTS; i++) {
		const row = math.floor(i / PER_ROW);
		out.push({
			originX: ((i % PER_ROW) - (PER_ROW - 1) / 2) * SPACING,
			originZ: firstRowZ + away * row * SPACING,
		});
	}
	return out;
}

export function toWorld(placement: Placement, spot: Spot): Spot {
	return { x: placement.originX + spot.x, z: placement.originZ + spot.z };
}

export function toLocal(placement: Placement, spot: Spot): Spot {
	return { x: spot.x - placement.originX, z: spot.z - placement.originZ };
}
