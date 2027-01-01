/**
 * The one thing somebody always has on them. Small, worn and real: it hangs
 * from a belt, a pocket, a neck or an ear, over any clothes and under armor.
 */

import { KeepsakeId, PASTS } from "shared/family/people/pasts";
import { Dresser, V3 } from "shared/family/wardrobe/dress";

const LAYER = "Keepsake";
const rgb = Color3.fromRGB;
const BRASS = rgb(176, 138, 70);
const STEEL = rgb(136, 140, 146);
const PAPER = rgb(214, 204, 178);
const CARD = rgb(188, 170, 132);
const INK = rgb(44, 40, 42);
const LEATHER = rgb(74, 50, 36);
const WOOD = rgb(150, 108, 66);
const PENCIL = rgb(190, 146, 58);
const CANVAS = rgb(132, 122, 98);
const OXBLOOD = rgb(110, 38, 36);
const BOTTLE = rgb(52, 82, 66);

/** Large enough to tell apart from where a player stands. */
const SEEN = 1.1;
/** In front of the thickest coat. */
const CHEST = -0.7;
const grown = ([x, y, z]: V3, flat = 1): V3 => [x * SEEN, y * SEEN, z * flat];

/** Sticking out of the breast pocket, `up` and `along` from its middle. */
function pocket(d: Dresser, size: V3, color: Color3, up = 0, along = 0, turn: V3 = [0, 0, 0]): void {
	d.block("UpperTorso", grown(size), [0.5 + along * SEEN, 0.3 + up * SEEN, CHEST], color, turn);
}

/** Hanging from the front of the belt, on the right, where no arm hides it. `size` is seen from the side. */
function belt(d: Dresser, [thick, tall, wide]: V3, color: Color3, down = 0, along = 0, turn: V3 = [0, 0, 0]): void {
	const at: V3 = [0.62 + along * SEEN, -0.1 - down * SEEN, CHEST + 0.04 - thick * 0.3];
	d.block("LowerTorso", [wide * SEEN, tall * SEEN, thick], at, color, [turn[2], turn[1], turn[0]]);
}

/** On a cord round the neck. */
function cord(d: Dresser, color: Color3): void {
	for (const side of [-1, 1])
		d.block("UpperTorso", [0.06, 0.86, 0.05], [side * 0.22, 0.46, CHEST + 0.02], color, [0, 0, side * -28]);
}
function pendant(d: Dresser, size: V3, color: Color3, down = 0, along = 0): void {
	d.block("UpperTorso", grown(size, 1.1), [along * SEEN, 0.02 - down * SEEN, CHEST - 0.04], color);
}

function pencil(d: Dresser, side: 1 | -1): void {
	d.block("Head", [0.1, 0.1, 0.92], [side * 0.6, 0.2, -0.2], PENCIL, [16, side * 6, 0]);
	d.block("Head", [0.08, 0.08, 0.14], [side * 0.56, 0.34, -0.7], INK, [16, side * 6, 0]);
}

const DRAWN: Record<KeepsakeId, (d: Dresser) => void> = {
	"fare slip": (d) => {
		pocket(d, [0.34, 0.5, 0.04], PAPER, 0.12, 0, [0, 0, 8]);
		pocket(d, [0.24, 0.04, 0.05], OXBLOOD, 0.22, 0, [0, 0, 8]);
	},
	scorecards: (d) => {
		belt(d, [0.16, 0.66, 0.5], CARD, 0.2, 0, [0, 0, 4]);
		belt(d, [0.18, 0.08, 0.54], OXBLOOD, 0.2, 0, [0, 0, 4]);
	},
	pencil: (d) => {
		pencil(d, 1);
		pocket(d, [0.42, 0.34, 0.05], PAPER, 0.08);
	},
	screwdriver: (d) => {
		belt(d, [0.18, 0.46, 0.18], WOOD, 0.02);
		belt(d, [0.09, 0.62, 0.09], BRASS, 0.5);
		belt(d, [0.14, 0.24, 0.3], LEATHER, 0.3);
	},
	cassette: (d) => {
		pocket(d, [0.56, 0.38, 0.09], INK, 0.12);
		pocket(d, [0.44, 0.15, 0.11], PAPER, 0.18);
	},
	"film strip": (d) => {
		cord(d, INK);
		pendant(d, [0.2, 0.86, 0.04], INK, 0.3);
		for (const down of [0.06, 0.3, 0.54]) pendant(d, [0.12, 0.15, 0.05], rgb(150, 128, 92), down);
	},
	loupe: (d) => {
		cord(d, INK);
		pendant(d, [0.32, 0.32, 0.2], INK, 0.14);
		pendant(d, [0.2, 0.2, 0.24], rgb(156, 186, 196), 0.14);
	},
	stopwatch: (d) => {
		cord(d, LEATHER);
		pendant(d, [0.36, 0.36, 0.1], STEEL, 0.16);
		pendant(d, [0.27, 0.27, 0.12], PAPER, 0.16);
		pendant(d, [0.1, 0.1, 0.1], STEEL, -0.08);
	},
	brush: (d) => {
		pocket(d, [0.1, 0.66, 0.08], rgb(52, 84, 126), 0.12, 0.06, [0, 0, -10]);
		pocket(d, [0.16, 0.22, 0.1], WOOD, 0.5, 0.13, [0, 0, -10]);
	},
	thimble: (d) => {
		d.block("LeftHand", [0.3, 0.24, 0.3], [-0.1, -0.2, -0.3], STEEL);
		d.block("UpperTorso", [0.05, 1.1, 0.05], [-0.34, 0.24, CHEST], rgb(196, 176, 96));
		d.block("UpperTorso", [0.05, 1.1, 0.05], [0.34, 0.24, CHEST], rgb(196, 176, 96));
	},
	radio: (d) => {
		belt(d, [0.22, 0.6, 0.42], rgb(70, 62, 54), 0.12);
		belt(d, [0.24, 0.24, 0.3], STEEL, 0.02);
		belt(d, [0.05, 0.72, 0.05], STEEL, -0.36, 0.14);
	},
	"bottle cap": (d) => {
		d.block("UpperTorso", [0.38, 0.38, 0.07], [-0.5, 0.42, CHEST], STEEL);
		d.block("UpperTorso", [0.24, 0.24, 0.09], [-0.5, 0.42, CHEST - 0.01], BOTTLE);
	},
	whistle: (d) => {
		cord(d, OXBLOOD);
		pendant(d, [0.38, 0.2, 0.18], STEEL, 0.14, 0.04);
		pendant(d, [0.16, 0.1, 0.16], INK, 0.08, -0.12);
	},
	"order book": (d) => {
		belt(d, [0.14, 0.6, 0.48], OXBLOOD, 0.22);
		belt(d, [0.1, 0.54, 0.5], PAPER, 0.22, 0.02);
		d.block("UpperTorso", [0.5, 0.3, 0.03], [-0.4, -0.4, CHEST + 0.02], rgb(218, 212, 198), [0, 0, 14], false);
	},
	strap: (d) => {
		d.block("UpperTorso", [0.24, 2.3, 0.05], [0, 0, CHEST], CANVAS, [0, 0, 42], false);
		d.block("UpperTorso", [0.24, 2.3, 0.05], [0, 0, 0.55], CANVAS, [0, 0, -42], false);
		d.block("UpperTorso", [0.3, 0.2, 0.08], [0.32, 0.36, CHEST - 0.01], BRASS, [0, 0, 42]);
	},
	keys: (d) => {
		belt(d, [0.06, 0.46, 0.46], BRASS, 0.18);
		belt(d, [0.07, 0.34, 0.34], INK, 0.18);
		[-0.2, -0.07, 0.07, 0.2].forEach((front, index) =>
			belt(d, [0.05, 0.46, 0.1], index % 2 === 0 ? STEEL : BRASS, 0.52, front, [front * 60, 0, 0]),
		);
	},
	"two pencils": (d) => {
		pencil(d, 1);
		pencil(d, -1);
	},
	rope: (d) => {
		for (const [size, down] of [
			[0.62, 0.24],
			[0.46, 0.24],
		] as const)
			belt(d, [0.14, size, size], size > 0.5 ? CANVAS : LEATHER, down, 0, [45, 0, 0]);
		belt(d, [0.18, 0.2, 0.2], CANVAS, -0.06);
		belt(d, [0.1, 0.6, 0.1], CANVAS, 0.6, 0.14);
	},
	hammer: (d) => {
		belt(d, [0.12, 0.92, 0.12], WOOD, 0.3);
		belt(d, [0.18, 0.2, 0.52], STEEL, -0.18);
	},
	"song sheet": (d) => {
		pocket(d, [0.46, 0.6, 0.04], PAPER, 0.14, 0, [0, 0, -6]);
		for (const up of [0.3, 0.2, 0.1]) pocket(d, [0.34, 0.025, 0.05], INK, up, 0, [0, 0, -6]);
	},
	"seed packet": (d) => {
		pocket(d, [0.36, 0.5, 0.05], rgb(196, 186, 150), 0.14);
		pocket(d, [0.24, 0.24, 0.07], rgb(86, 112, 62), 0.16);
	},
	headset: (d) => {
		d.block("Head", [1.34, 0.1, 0.16], [0, 0.68, 0.06], INK);
		for (const side of [-1, 1]) {
			d.block("Head", [0.1, 0.62, 0.14], [side * 0.65, 0.38, 0.06], INK);
			d.block("Head", [0.16, 0.38, 0.38], [side * 0.68, 0.02, 0.04], LEATHER);
		}
		d.block("Head", [0.06, 0.06, 0.56], [-0.66, -0.2, -0.28], INK, [-14, -14, 0]);
	},
	bell: (d) => {
		belt(d, [0.34, 0.26, 0.34], STEEL, 0.06);
		belt(d, [0.2, 0.36, 0.2], STEEL, 0.02);
		belt(d, [0.1, 0.08, 0.3], INK, 0.22, -0.12);
	},
	"tiny hat": (d) => {
		d.block("UpperTorso", [0.56, 0.06, 0.5], [0.72, 0.9, -0.24], OXBLOOD);
		d.block("UpperTorso", [0.32, 0.36, 0.3], [0.72, 1.08, -0.24], OXBLOOD);
		d.block("UpperTorso", [0.34, 0.08, 0.32], [0.72, 0.97, -0.24], BRASS);
	},
	"winding key": (d) => {
		cord(d, INK);
		pendant(d, [0.1, 0.72, 0.09], BRASS, 0.34);
		pendant(d, [0.42, 0.24, 0.07], BRASS, 0.06);
		pendant(d, [0.24, 0.12, 0.09], BRASS, 0.68, 0.06);
	},
	"laundry tag": (d) => {
		d.block("UpperTorso", [0.46, 0.46, 0.06], [-0.5, 0.4, CHEST], BRASS, [0, 0, 45]);
		d.block("UpperTorso", [0.2, 0.05, 0.07], [-0.52, 0.49, CHEST], INK);
		d.block("UpperTorso", [0.2, 0.05, 0.07], [-0.52, 0.4, CHEST], INK);
	},
	"black knight": (d) => {
		pocket(d, [0.24, 0.1, 0.16], INK, 0.04);
		pocket(d, [0.15, 0.34, 0.12], INK, 0.2);
		pocket(d, [0.27, 0.15, 0.12], INK, 0.4, -0.05, [0, 0, -16]);
	},
	"white gloves": (d) => {
		for (const side of ["Left", "Right"]) {
			d.block(`${side}Hand`, [1.07, 0.42, 1.1], [0, 0, 0], rgb(206, 200, 186));
			d.block(`${side}LowerArm`, [1.09, 0.2, 1.09], [0, -0.44, 0], rgb(190, 184, 168));
		}
	},
	matches: (d) => {
		pocket(d, [0.48, 0.32, 0.1], OXBLOOD, 0.06);
		pocket(d, [0.36, 0.14, 0.12], PAPER, 0.08);
	},
	ticket: (d) => {
		pocket(d, [0.52, 0.28, 0.04], rgb(170, 118, 84), 0.16, 0, [0, 0, 18]);
		pocket(d, [0.1, 0.1, 0.05], INK, 0.2, 0.14, [0, 0, 18]);
	},
};

/** Hangs it where it belongs. Safe to call as often as you like. */
export function showKeepsake(model: Instance, story: string): void {
	model.FindFirstChild(LAYER)?.Destroy();
	const past = PASTS[story] as (typeof PASTS)[string] | undefined;
	if (past === undefined) return;
	const d = new Dresser(model, LAYER);
	DRAWN[past.keepsake](d);
	d.done();
}
