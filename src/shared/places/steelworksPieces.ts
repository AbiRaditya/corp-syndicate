/** What the steelworks look like: finished models over the solid parts, and lamps. */

import { Piece, Sketch } from "shared/world/dressingLayout";

const s = new Sketch();

// The family's car at the curb, with its nose out of town, and two of the works' own trucks at the dock.
s.stand("car/sedan", "E", [96, 114], [-20, -12], [0, 5.6], { paint: "car", shadow: true });
s.stand("car/delivery truck", "S", [106.5, 115.5], [-164, -140], [0, 10], { paint: "car", shadow: true });
s.stand("car/delivery truck", "S", [106.5, 115.5], [-122, -98], [0, 10], { paint: "car", shadow: true });

export const STEEL_PIECES: ReadonlyArray<Piece> = s.pieces;
