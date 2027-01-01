/** What a fight at Ironvale Steel can use, in the studs of the place. One line each. */

import { PLACES_TO_BE } from "shared/places/steelworks";
import { High } from "shared/places/place";
import { Placed } from "shared/props/kinds";

export const STEEL_THINGS: ReadonlyArray<Placed> = [
	// Hall, on the way from the door to the stairs.
	{ id: "chair", x: -40, z: -92, turn: 150 },
	{ id: "chair", x: -33, z: -110, turn: 40 },
	{ id: "barrel", x: -46, z: -100 },
	{ id: "barrel", x: 6, z: -112 },
];

/** Where nothing may ever come to lie: levers, the case, stairs and doors. */
const clear = new Array<High>();
for (const [, spot] of pairs(PLACES_TO_BE)) clear.push(spot);
export const STEEL_CLEAR: ReadonlyArray<High> = clear;
