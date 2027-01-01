/** What the Crown Garage looks like, over the solid parts. */

import { DECK, DRIVE_IN, LIFT, PARKED, WELL } from "shared/places/garage";
import { Paint, Piece, Sketch, Span } from "shared/world/dressingLayout";

const s = new Sketch();
const COATS: ReadonlyArray<Paint> = ["tealDark", "toolRed", "steel", "signBlue", "canvas", "rust"];
PARKED.forEach(({ at, turn }, index) => {
	const [x, z] = turn === 90 ? [5.7, 2.7] : [2.7, 5.7];
	const y = at.y ?? 0;
	s.stand(
		index % 4 === 1 ? "car/coupe" : "car/sedan",
		turn === 90 ? "E" : "S",
		[at.x - x, at.x + x],
		[at.z - z, at.z + z],
		[y, y + 5.2],
		{ paint: COATS[index % COATS.size()], shadow: true },
	);
});

/** They park there whatever the rest looks like. */
export const GARAGE_CARS: ReadonlyArray<Piece> = [...s.pieces];

// The crown: five points of light on a frame, over the street side of the deck.
for (const x of [-12, 12]) s.put("CrownLeg", "iron", [x - 0.5, x + 0.5], [-35, -34], [DECK, DECK + 12]);
s.put("CrownBand", "neonAmber", [-13, 13], [-34.8, -34.2], [DECK + 11, DECK + 13]);
for (const [x, high] of [
	[-12, 19],
	[-6, 17],
	[0, 21],
	[6, 17],
	[12, 19],
] as ReadonlyArray<Span>)
	s.put("CrownPoint", "neonAmber", [x - 0.7, x + 0.7], [-34.8, -34.2], [DECK + 13, DECK + high]);
s.put("CrownGlow", "litWarm", [-1, 1], [-37, -36], [DECK + 9, DECK + 9.6], {
	light: { range: 58, brightness: 2.2, toward: "down" },
});
s.put("GarageSign", "signBlue", [DRIVE_IN.x - 12, DRIVE_IN.x + 12], [-29.9, -29.5], [13.4, 16.4], {
	lettering: { text: "CROWN GARAGE", side: "S" },
});

// Low light below, one lamp over every way one could go.
for (const [x, z, y] of [
	[-30, -52, 16],
	[0, -104, 16],
	[36, -92, 16],
	[62, -52, 16],
	[-20, -128, 16],
	[-44, -76, DECK + 14],
	[58, -76, DECK + 14],
	[0, -136, DECK + 14],
] as ReadonlyArray<readonly [number, number, number]>) {
	if (y > DECK) s.post("LampPost", "iron", x, z, 0.5, [DECK, y]);
	s.put("LampHead", "litWarm", [x - 1.2, x + 1.2], [z - 0.6, z + 0.6], [y - 0.5, y], {
		light: { range: y > DECK ? 46 : 38, brightness: 1.2, toward: "down" },
	});
}
for (let x = -90; x <= 90; x += 18) s.put("RoadDash", "roadYellow", [x, x + 8], [-14.3, -13.7], [0.1, 0.2]);
for (const [x0, x1] of [
	[-4, -12],
	[10, 2],
]) {
	const middle = (x0 + x1) / 2;
	s.put("ChalkMark", "canvas", [middle - 2, middle + 2], [-52.2, -51.8], [DECK, DECK + 0.08]);
	s.put("ChalkMark", "canvas", [middle - 0.2, middle + 0.2], [-54, -50], [DECK, DECK + 0.08]);
}
for (const x of [LIFT.x0, LIFT.x1]) s.put("LiftStripe", "hazard", [x - 0.5, x + 0.5], [LIFT.z0, LIFT.z1], [0.1, 0.2]);
s.put("WellStripe", "hazard", [WELL.x0, WELL.x1], [WELL.z1, WELL.z1 + 0.6], [DECK, DECK + 0.08]);

/** With everything else, drawn plainly until the finished models stand. */
export const GARAGE_PIECES: ReadonlyArray<Piece> = s.pieces;
