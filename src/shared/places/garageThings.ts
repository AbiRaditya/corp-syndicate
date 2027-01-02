/** What a fight at the Crown Garage can use, on both floors. */

import { DECK, LIFT_MIDDLE, PLACES_TO_BE } from "shared/places/garage";
import { High } from "shared/places/place";
import { Placed } from "shared/props/kinds";

export const GARAGE_THINGS: ReadonlyArray<Placed> = [
	// Pops and his booth.
	{ id: "chair", x: -17, z: -42, turn: 80 },
	{ id: "newspaper", x: -17.5, z: -38, turn: 20 },
	{ id: "bucket", x: -4, z: -41 },
	{ id: "lid", x: -46, z: -42, turn: 50 },
	// The ground floor, between the cars.
	{ id: "barrel", x: -52, z: -74 },
	{ id: "crate", x: -28, z: -75, turn: 20 },
	{ id: "toolbox", x: -14, z: -86, turn: 40 },
	{ id: "wrench", x: 16, z: -86, turn: 15 },
	{ id: "stack", x: 24, z: -76, turn: 5 },
	{ id: "bucket", x: 49, z: -72 },
	{ id: "crate", x: 53, z: -86, turn: 10 },
	{ id: "barrel", x: 48, z: -118 },
	{ id: "lid", x: 22, z: -118, turn: 30 },
	{ id: "barrel", x: -52, z: -118 },
	{ id: "wrench", x: 2, y: 3.6, z: -146, turn: 70 },
	{ id: "toolbox", x: 9, y: 3.6, z: -146, turn: 5 },
	{ id: "table", x: -12, z: -138, turn: 0 },
	{ id: "shelf", x: 24, z: -147, turn: 180 },
	// The deck. Everybody who waits up here brings something to sit on.
	{ id: "chair", x: -17, y: DECK, z: -47, turn: 120 },
	{ id: "chair", x: 14, y: DECK, z: -58, turn: 250 },
	{ id: "crate", x: -19, y: DECK, z: -62, turn: 25 },
	{ id: "newspaper", x: 12, y: DECK, z: -45, turn: 60 },
	{ id: "bucket", x: 22, y: DECK, z: -48 },
	{ id: "toolbox", x: 24, y: DECK, z: -68, turn: 100 },
	{ id: "lid", x: 2, y: DECK, z: -70, turn: 45 },
	{ id: "wrench", x: -24, y: DECK, z: -80, turn: 10 },
	{ id: "barrel", x: -36, y: DECK, z: -106 },
	{ id: "crate", x: -24, y: DECK, z: -118, turn: 40 },
	{ id: "stack", x: 20.5, y: DECK, z: -122, turn: 6 },
	{ id: "barrel", x: 50, y: DECK, z: -120 },
	{ id: "bucket", x: -44, y: DECK, z: -124 },
	{ id: "wrench", x: 56, y: DECK, z: -72, turn: 80 },
	// It only ever goes one way: down the ramp.
	{ id: "barrel", x: -70, y: DECK, z: -129, way: { x: 0, z: 1 } },
];

/** Where nothing may ever come to lie: marks, switches, the lift and the foot of every way up. */
const clear = new Array<High>();
for (const [, spot] of pairs(PLACES_TO_BE)) clear.push(spot);
clear.push(LIFT_MIDDLE, { ...LIFT_MIDDLE, y: DECK }, { x: -70, z: -40 }, { x: 73, z: -41 }, { x: 73, y: DECK, z: -74 });
export const GARAGE_CLEAR: ReadonlyArray<High> = clear;
