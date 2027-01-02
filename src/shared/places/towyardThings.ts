/** What a fight at Hale and Sons can use, in the studs of the place. Nothing of it stands where a car has to get through. */

import { High } from "shared/places/place";
import { PLACES_TO_BE, SOFTLY, STANDS } from "shared/places/towyard";
import { Placed } from "shared/props/kinds";

export const TOW_THINGS: ReadonlyArray<Placed> = [
	// By the gate and the pump.
	{ id: "barrel", x: -26, z: -52.5 },
	{ id: "bucket", x: -17, z: -45 },
	{ id: "lid", x: -30.5, z: -42, turn: 20 },
	{ id: "crate", x: -17, z: -36, turn: 15 },
	{ id: "chair", x: -61, z: -52, turn: 170 },
	// The office. He eats at the counter.
	{ id: "chair", x: -68, z: -35.5, turn: 190 },
	{ id: "lunch tin", x: -73.5, y: 3.4, z: -38, turn: 70 },
	{ id: "newspaper", x: -73.5, y: 3.4, z: -43, turn: 100 },
	// The open yard, where most of it happens. The crates have room to fall on every side, and a car to swing round them.
	{ id: "stack", x: -33, z: -48, turn: 4 },
	{ id: "wrench", x: -33, z: -66, turn: 40 },
	{ id: "toolbox", x: -46, z: -71, turn: 110 },
	{ id: "crate", x: -43, z: -88, turn: 30 },
	{ id: "bucket", x: -47, z: -101 },
	// Between the wrecks.
	{ id: "lid", x: -72, z: -68.5, turn: 60 },
	{ id: "wrench", x: -99.5, z: -64, turn: 10 },
	{ id: "barrel", x: -123, z: -61 },
	{ id: "crate", x: -124, z: -48, turn: 22 },
	{ id: "toolbox", x: -97, z: -99.5, turn: 15 },
	{ id: "barrel", x: -124.5, z: -104 },
	{ id: "bucket", x: -95, z: -130 },
	{ id: "wrench", x: -84, z: -132, turn: 75 },
	// The workshop.
	{ id: "toolbox", x: -46, y: 3.6, z: -140, turn: 10 },
	{ id: "wrench", x: -36, y: 3.6, z: -140, turn: 80 },
	{ id: "pan", x: -28, y: 3.6, z: -140, turn: 120 },
	{ id: "chair", x: -19, z: -139, turn: 160 },
	{ id: "table", x: -40, z: -133.5 },
	{ id: "shelf", x: -44, z: -107, turn: 180 },
	{ id: "lid", x: -25, z: -108, turn: 35 },
	{ id: "bucket", x: -36, z: -109.5 },
	{ id: "lid", x: -57, z: -130.5, turn: 10 },
];

/** Where nothing may ever come to lie: levers, keys, doors, and everywhere a car has to roll. */
const clear = new Array<High>();
for (const [, spot] of pairs(PLACES_TO_BE)) clear.push(spot);
for (const { at, toGate, toShutter } of STANDS) for (const spot of [at, ...toGate, ...toShutter]) clear.push(spot);
clear.push(SOFTLY);
export const TOW_CLEAR: ReadonlyArray<High> = clear;
