/** What the tow yard and the streets around it look like, over the solid parts. */

import { STREETS, STACKS, DEPOT, LOT } from "shared/places/towyard";
import { Paint, Piece, Sketch, Span } from "shared/world/dressingLayout";
import { Rect } from "shared/world/districtLayout";

const s = new Sketch();
const SHELLS: ReadonlyArray<Paint> = ["rust", "teal", "toolRed", "steel", "signBlue", "canvas", "trim"];
/** Old cars piled three high, each a little askew. */
function pile(rect: Rect, seed: number): void {
	let i = seed;
	for (let level = 0; level < 3; level++) {
		for (let z = rect.z0; z < rect.z1 - 4; z += 6) {
			i += 1;
			const inset = 0.6 + ((i * 5) % 3) * 0.5;
			const y = level * 3.6;
			const paint = SHELLS[(i * 3) % SHELLS.size()];
			s.put("Shell", paint, [rect.x0 + inset, rect.x1 - 1], [z + 0.3, z + 5.4], [y, y + 2.2]);
			s.put("ShellRoof", "glassDark", [rect.x0 + inset + 3, rect.x1 - 4], [z + 0.7, z + 5], [y + 2.2, y + 3.6]);
		}
	}
}
STACKS.forEach((stack, index) => pile(stack, index * 11 + 3));
s.put("OfficeSign", "signBlue", [-84, -58], [-29.9, -29.5], [9.6, 13], {
	lettering: { text: "HALE & SONS TOWING", side: "S" },
});
s.panel("OfficeWindow", "litWarm", "E", -58, [-38.5, -34], [4, 8.5], 0.2);
s.put("KeyBoard", "woodDark", [-82, -81.7], [-44, -36], [4, 8]);

const dash = (x: Span, z: Span) => s.put("RoadDash", "roadYellow", x, z, [0, 0.12]);
for (let x = -126; x <= 126; x += 18) for (const z of [-20, -280]) dash([x, x + 8], [z - 0.3, z + 0.3]);
for (let z = -262; z <= -40; z += 18) for (const x of [-140, 0, 140]) dash([x - 0.3, x + 0.3], [z, z + 8]);
for (const x of [LOT.x0 - 1, LOT.x1 - 0.4]) s.put("LotSign", "hazard", [x, x + 1.4], [-30.2, -29.6], [8, 14]);
for (const x of [DEPOT.x0 - 0.3, DEPOT.x1 + 0.1]) s.put("DepotSign", "signBlue", [x, x + 0.3], [-222, -208], [14, 18]);
for (const [x, z] of [
	[-128, -28],
	[12, -28],
	[128, -28],
	[-128, -272],
	[12, -272],
	[128, -272],
	[-58, -66],
	[-98, -122],
] as ReadonlyArray<Span>) {
	s.post("LampPost", "iron", x, z, 0.6, [0, 15]);
	s.put("LampHead", "litWarm", [x - 1.4, x + 1.4], [z - 0.7, z + 0.7], [14.6, 15.2], {
		light: { range: 46, brightness: 1.6, toward: "down" },
	});
}
/** Where to stop in front of Rosa's. */
const { SE } = STREETS.corners;
s.put("StopBox", "neonAmber", [SE.x - 36, SE.x - 20], [-28.4, -28], [0, 0.16]);

export const TOW_PIECES: ReadonlyArray<Piece> = s.pieces;
