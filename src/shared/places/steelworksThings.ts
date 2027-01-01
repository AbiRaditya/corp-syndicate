/** What a fight at Ironvale Steel can use, in the studs of the place. One line each. */

import { GALLERY, PLACES_TO_BE } from "shared/places/steelworks";
import { High } from "shared/places/place";
import { Placed } from "shared/props/kinds";

export const STEEL_THINGS: ReadonlyArray<Placed> = [
	// The yard, and the gatekeeper's corner.
	{ id: "lid", x: -6.5, z: -48.2 },
	{ id: "bucket", x: -14.5, z: -53 },
	{ id: "toolbox", x: 4.5, z: -50, turn: 30 },
	{ id: "barrel", x: 9, z: -56 },
	{ id: "crate", x: 14.5, z: -50, turn: 12 },
	{ id: "stack", x: 24, z: -65.5, turn: 4 },
	{ id: "crate", x: 13.5, z: -71, turn: 25 },
	{ id: "planks", x: 39, z: -35.4, turn: 180 },
	{ id: "wrench", x: 41, z: -62, turn: 60 },

	// The canteen. The cook will want all of it back.
	{ id: "pan", x: -79.3, y: 4, z: -57, turn: 80 },
	{ id: "pan", x: -79.3, y: 4, z: -69, turn: 120 },
	{ id: "flour", x: -74.6, z: -69.5, turn: 20 },
	{ id: "chair", x: -73.2, z: -57.6, turn: 200 },
	{ id: "chair", x: -52.8, z: -68.4, turn: 10 },
	{ id: "bucket", x: -74.5, z: -51 },
	{ id: "newspaper", x: -58.4, y: 2.75, z: -53.3, turn: 70 },
	{ id: "lunch tin", x: -65.2, y: 2.75, z: -72.4, turn: 15 },

	// The hall, from the door to the furnace.
	{ id: "chair", x: -43, z: -93, turn: 150 },
	{ id: "barrel", x: -45, z: -106 },
	{ id: "wrench", x: -36, z: -104, turn: 40 },
	{ id: "barrel", x: 8.5, z: -119 },
	{ id: "stack", x: -20.5, z: -121.5 },
	{ id: "crate", x: -49.5, z: -124, turn: 20 },
	{ id: "chair", x: -42.5, z: -134, turn: 250 },
	{ id: "crate", x: -20.5, z: -152, turn: 8 },
	{ id: "barrel", x: -52, z: -160 },
	{ id: "bucket", x: -32, z: -172 },
	{ id: "toolbox", x: 9.3, z: -147, turn: 80 },
	{ id: "bucket", x: -26.6, z: -111 },
	{ id: "lunch tin", x: 2.5, z: -102, turn: 70 },
	{ id: "lid", x: -22.5, z: -134 },
	{ id: "wrench", x: 9, z: -138.5, turn: 15 },
	{ id: "chair", x: -32, z: -142.5, turn: 190 },
	{ id: "hanging", x: -6, y: 30, z: -152, hangs: 25.4 },
	{ id: "shelf", x: 48.8, z: -140, turn: 90 },
	{ id: "switch", x: 49.5, y: 3, z: -106, turn: 90, reach: 78, label: "Cut the lamps" },
	{ id: "table", x: 40, z: -108, turn: 90 },
	{ id: "chair", x: 30, z: -119.5, turn: 20 },
	{ id: "lunch tin", x: 36, z: -105, turn: 100 },

	// Up on the gallery. The barrels only ever go one way: down the stairs.
	{ id: "barrel", x: -54, y: GALLERY, z: -84.4, way: { x: 0, z: -1 } },
	{ id: "barrel", x: 16, y: GALLERY, z: -84.4, way: { x: 0, z: -1 } },
	{ id: "toolbox", x: -68.6, y: GALLERY, z: -125, turn: 90 },
	{ id: "chair", x: -68.4, y: GALLERY, z: -167, turn: 270 },
	{ id: "bucket", x: -68.6, y: GALLERY, z: -92 },
	{ id: "wrench", x: -30, y: GALLERY, z: -81.5, turn: 90 },
	{ id: "lunch tin", x: 5, y: GALLERY, z: -81.2 },
	{ id: "newspaper", x: -58.4, y: GALLERY, z: -144.8, turn: 60 },
	{ id: "chair", x: 47.8, y: GALLERY, z: -85, turn: 110 },
	{ id: "newspaper", x: 41.5, y: GALLERY + 3.5, z: -91, turn: 80 },

	// The loading dock, where they wait for the case.
	{ id: "barrel", x: 97, z: -137.5 },
	{ id: "barrel", x: 74, z: -111 },
	{ id: "stack", x: 75.5, z: -138, turn: 5 },
	{ id: "crate", x: 79.5, z: -152, turn: 30 },
	{ id: "crate", x: 103.5, z: -126, turn: 10 },
	{ id: "toolbox", x: 91, z: -127, turn: 130 },
	{ id: "lid", x: 102.5, z: -94 },
	{ id: "bucket", x: 93, z: -79.5 },
	{ id: "wrench", x: 99, z: -113, turn: 20 },
	{ id: "door", x: 106.5, y: 1.3, z: -61, turn: 90, paint: [205, 150, 38] },
	{ id: "hydrant", x: 71.6, z: -47 },
	{ id: "window", x: 53.5, y: 1, z: -140, turn: 90 },
	{ id: "planks", x: 53.9, z: -156, turn: 90 },
	{ id: "valve", x: 55.2, y: 3.1, z: -146, turn: -90, there: true, works: 0 },
	{ id: "valve", x: 55.2, y: 3.1, z: -104, turn: -90, there: true, works: 1 },
	{ id: "valve", x: 72.9, y: 3.1, z: -62, turn: -90, there: true, works: 2 },

	// The boiler house and the coal, for whoever is followed there.
	{ id: "wrench", x: -92, z: -169, turn: 45 },
	{ id: "bucket", x: -106, z: -188 },
	{ id: "crate", x: -93.6, z: -122, turn: 15 },
	{ id: "bucket", x: -109.5, z: -88 },
	{ id: "barrel", x: -95, z: -104 },
];

/** Where nothing may ever come to lie: levers, the case, stairs and doors. */
const clear = new Array<High>();
for (const [, spot] of pairs(PLACES_TO_BE)) clear.push(spot);
export const STEEL_CLEAR: ReadonlyArray<High> = clear;
