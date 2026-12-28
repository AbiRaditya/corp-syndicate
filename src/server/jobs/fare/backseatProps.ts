/** Mrs. Vega's cab with the roof down, the bus, the arrows over a fork and a hat somebody dropped. */

import { finishOf, shine, writeOn } from "server/jobs/setDressing";
import { box, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { BUS_LENGTH, Turn, TURNS } from "shared/jobs/backseatLayout";

const M = Enum.Material;
const YELLOW = Color3.fromRGB(232, 172, 38);
const CREAM = Color3.fromRGB(236, 222, 190);
const LEATHER = Color3.fromRGB(112, 48, 40);
const DARK = Color3.fromRGB(28, 26, 30);
const LAMP = Color3.fromRGB(255, 220, 130);
/** The height a cab is drawn from: just over the seats. */
export const CAB_PIVOT = 3;
/** The middle of someone who sits on its back seat. */
export const RIDER_MIDDLE = 4;

type Put = (name: string, size: Vector3, at: Vector3, color: Color3, material?: Enum.Material) => Part;

/** Parts of something on wheels, by where they are from its turning point. Forward is -z. */
function builder(frame: CFrame, parts: Array<BasePart>): Put {
	return (name, size, at, color, material) => {
		const part = box(name, size, frame.mul(new CFrame(at)), { color, material });
		parts.push(part);
		return part;
	};
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** An open cab that turns about its back seat, so whoever sits there never slides about. */
export function buildOpenCab(at: Vector3, parent: Instance): Model {
	const parts = new Array<BasePart>();
	const put = builder(new CFrame(at), parts);
	put("CabSeatPoint", Vector3.one, v(0, 0, 0), DARK).Transparency = 1;
	put("CabFloor", v(8, 2, 17), v(0, -1.1, -3.5), YELLOW);
	put("CabHood", v(7.6, 0.9, 4.9), v(0, 0.35, -9.4), YELLOW);
	put("CabTrunk", v(7.6, 0.9, 2.6), v(0, 0.35, 3.6), YELLOW);
	put("CabSeat", v(6.6, 0.6, 2.4), v(0, 0.1, 0.1), LEATHER);
	put("CabBack", v(6.6, 2.2, 0.6), v(0, 1, 1.7), LEATHER);
	put("CabFrontSeat", v(6.6, 2, 0.6), v(0, 0.9, -2.9), LEATHER);
	put("CabGrille", v(5, 1.2, 0.2), v(0, -0.2, -12.05), finishOf("steel").color, M.Metal);
	put("CabGlass", v(7.2, 1.9, 0.2), v(0, 1.7, -6.8), Color3.fromRGB(170, 196, 206), M.Glass).Transparency = 0.65;
	for (const side of [-1, 1]) {
		put("CabDoor", v(0.4, 1.3, 9.6), v(side * 3.8, 0.5, -2.2), YELLOW);
		put("CabStripe", v(0.14, 0.6, 16), v(side * 4, -0.9, -3.5), DARK);
		put("CabHeadlight", v(1.3, 0.9, 0.2), v(side * 2.9, 0, -12.05), LAMP, M.Neon);
		put("CabTailLight", v(1.2, 0.6, 0.2), v(side * 2.9, 0, 5.02), Color3.fromRGB(255, 40, 34), M.Neon);
		put("CabBar", v(0.3, 3.4, 0.3), v(side * 3.4, 1.9, 2.6), DARK, M.Metal);
		for (const z of [-9, 2]) put("CabWheel", v(1, 2, 2.4), v(side * 3.7, -2, z), DARK);
	}
	const sign = put("CabLamp", v(6.8, 1.2, 0.8), v(0, 4, 2.6), DARK);
	writeOn(sign, Enum.NormalId.Front, "VEGA'S CAB", LAMP);
	writeOn(sign, Enum.NormalId.Back, "VEGA'S CAB", LAMP);
	shine(sign, LAMP, 16, 1);
	// Mrs. Vega, at the wheel.
	const coat = Color3.fromRGB(146, 62, 116);
	put("VegaCoat", v(2, 2.1, 1.1), v(-1.7, 1.5, -4), coat);
	put("VegaHead", v(1.15, 1.15, 1.15), v(-1.7, 3.15, -4), Color3.fromRGB(206, 160, 124));
	put("VegaHair", v(1.4, 0.8, 0.7), v(-1.7, 3.1, -3.6), Color3.fromRGB(58, 40, 36));
	put("VegaCap", v(1.5, 0.45, 1.6), v(-1.7, 3.9, -4.1), DARK);
	for (const x of [-2.5, -0.9]) put("VegaArm", v(0.5, 0.5, 1.9), v(x, 1.6, -5), coat);
	put("CabWheelRim", v(1.8, 1.5, 0.2), v(-1.7, 1.5, -6), DARK);
	return group("OpenCab", parts, parent);
}

/** The number twelve. `at` is its middle. */
export function buildBus(at: Vector3, parent: Instance): Model {
	const parts = new Array<BasePart>();
	const put = builder(new CFrame(at), parts);
	const long = BUS_LENGTH;
	put("BusBody", v(8.6, 8.6, long), v(0, 0.2, 0), Color3.fromRGB(48, 112, 104));
	put("BusRoof", v(8.2, 0.7, long - 1), v(0, 4.8, 0), CREAM);
	put("BusBand", v(8.8, 0.7, long + 0.1), v(0, -0.9, 0), CREAM);
	for (const side of [-1, 1]) {
		for (let i = 0; i < 5; i++) {
			put(
				"BusWindow",
				v(0.2, 2.6, 4.4),
				v(side * 4.32, 1.8, -11.4 + i * 5.7),
				Color3.fromRGB(255, 214, 140),
				M.Neon,
			);
		}
		for (const z of [-10, 10]) put("BusWheel", v(1, 2.6, 2.8), v(side * 4, -3.7, z), DARK);
	}
	const board = put("BusBoard", v(7.4, 1.6, 0.3), v(0, 3.4, -long / 2 - 0.1), DARK);
	writeOn(board, Enum.NormalId.Front, "12  RIVERSIDE", LAMP);
	put("BusLights", v(7, 0.8, 0.2), v(0, -2, -long / 2 - 0.1), LAMP, M.Neon);
	put("BusBackLights", v(7, 0.8, 0.2), v(0, -2, long / 2 + 0.1), Color3.fromRGB(255, 40, 34), M.Neon);
	return group("Bus", parts, parent);
}

const OFF = Color3.fromRGB(86, 74, 58);
/** Two arrows on the wall ahead, with what hangs over each side of the fork. */
export function buildFork(
	at: Vector3,
	apart: number,
	signs: Record<Turn, string>,
	parent: Instance,
): Record<Turn, ReadonlyArray<Part>> {
	const arrows = {} as Record<Turn, ReadonlyArray<Part>>;
	for (const turn of TURNS) {
		const side = turn === "left" ? -1 : 1;
		const middle = at.add(v(side * apart, 0, 0.3));
		buildSign(signs[turn], middle.add(v(0, 4.4, 0)), v(0, 0, 1), 13, parent);
		const bar = (x: number, y: number, long: number, degrees: number) =>
			box(
				"ForkArrow",
				v(long, 0.9, 0.3),
				new CFrame(middle.add(v(side * x, y, 0))).mul(CFrame.Angles(0, 0, math.rad(side * degrees))),
				{ color: OFF, material: M.Neon },
				parent,
			);
		arrows[turn] = [bar(0, 0, 7, 0), bar(2.6, 0.95, 3.2, -40), bar(2.6, -0.95, 3.2, 40)];
	}
	return arrows;
}
export function lightFork(arrows: Record<Turn, ReadonlyArray<Part>>, on: Turn | undefined): void {
	for (const turn of TURNS) {
		const color = turn === on ? LAMP : OFF;
		for (const part of arrows[turn]) if (part.Color !== color) part.Color = color;
	}
}

/** On the step of the door he ran through. */
export function buildHat(at: Vector3, parent: Instance): Model {
	const red = Color3.fromRGB(214, 48, 42);
	const brim = box("HatBrim", v(2.6, 0.24, 2.6), at.add(v(0, 0.3, 0)), { color: red, material: M.Neon });
	const crown = box("HatCrown", v(1.5, 1, 1.5), at.add(v(0, 0.9, 0)), { color: red, material: M.Neon });
	const band = box("HatBand", v(1.6, 0.3, 1.6), at.add(v(0, 0.56, 0)), { color: DARK });
	shine(brim, red, 12, 1.6);
	return group("DroppedHat", [brim, crown, band], parent);
}
