/**
 * Where the six districts sit: two rows of three facing each other across the
 * Strip. Every family shares one world, so a raid never needs a teleport.
 */

import { FAMILIES_PER_SERVER } from "shared/config/balance";
import { Block, DISTRICT_BOUNDS, Rect, Spot } from "shared/world/districtLayout";

export interface Placement {
	readonly originX: number;
	readonly originZ: number;
	/** The far row is turned half way round so every entrance faces the Strip. */
	readonly turned: boolean;
}

const COLUMN_SPACING = 250;
const COLUMNS = 3;
export const STRIP: Rect = { x0: -400, x1: 400, z0: -35, z1: 35 };

export const PLACEMENTS: ReadonlyArray<Placement> = (() => {
	const out = new Array<Placement>();
	for (let i = 0; i < FAMILIES_PER_SERVER; i++) {
		const turned = i >= COLUMNS;
		out.push({
			originX: ((i % COLUMNS) - 1) * COLUMN_SPACING,
			originZ: turned ? STRIP.z1 : STRIP.z0,
			turned,
		});
	}
	return out;
})();

export function toWorld(placement: Placement, spot: Spot): Spot {
	const sign = placement.turned ? -1 : 1;
	return { x: placement.originX + sign * spot.x, z: placement.originZ + sign * spot.z };
}

export function toLocal(placement: Placement, spot: Spot): Spot {
	const sign = placement.turned ? -1 : 1;
	return { x: sign * (spot.x - placement.originX), z: sign * (spot.z - placement.originZ) };
}

export function worldBounds(placement: Placement): Rect {
	const a = toWorld(placement, { x: DISTRICT_BOUNDS.x0, z: DISTRICT_BOUNDS.z0 });
	const b = toWorld(placement, { x: DISTRICT_BOUNDS.x1, z: DISTRICT_BOUNDS.z1 });
	return { x0: math.min(a.x, b.x), x1: math.max(a.x, b.x), z0: math.min(a.z, b.z), z1: math.max(a.z, b.z) };
}

/** The Strip's own ground, plus walls that close every gap beside the districts. */
export function stripBlocks(): Array<Block> {
	const out: Array<Block> = [
		{ name: "StripRoad", look: "asphalt", ...STRIP, y0: -2, y1: 0 },
		{ name: "StripWest", look: "brick", x0: STRIP.x0 - 2, x1: STRIP.x0, z0: STRIP.z0, z1: STRIP.z1, y0: 0, y1: 14 },
		{ name: "StripEast", look: "brick", x0: STRIP.x1, x1: STRIP.x1 + 2, z0: STRIP.z0, z1: STRIP.z1, y0: 0, y1: 14 },
	];
	for (const turned of [false, true]) {
		const row = PLACEMENTS.filter((p) => p.turned === turned).map((p) => worldBounds(p));
		row.sort((a, b) => a.x0 < b.x0);
		const z0 = turned ? STRIP.z1 : STRIP.z0 - 2;
		let cursor = STRIP.x0;
		const close = (to: number) => {
			if (to > cursor) {
				out.push({ name: "StripGap", look: "brick", x0: cursor, x1: to, z0, z1: z0 + 2, y0: 0, y1: 14 });
			}
		};
		for (const bounds of row) {
			close(bounds.x0);
			cursor = bounds.x1;
		}
		close(STRIP.x1);
	}
	return out;
}
