/** What the steelworks look like: finished models over the solid parts, and lamps. */

import { Piece, Sketch } from "shared/world/dressingLayout";

const s = new Sketch();

// Two of the works' own trucks at the dock, and what Crane bought himself from the second payroll.
s.stand("car/coupe", "S", [106.2, 113.8], [-72, -55], [0, 5.2], { paint: "hazard", shadow: true });
s.stand("car/delivery truck", "S", [106.5, 115.5], [-164, -140], [0, 10], { paint: "tealDark", shadow: true });
s.stand("car/delivery truck", "S", [106.5, 115.5], [-122, -98], [0, 10], { paint: "tealDark", shadow: true });

export const STEEL_PIECES: ReadonlyArray<Piece> = s.pieces;
