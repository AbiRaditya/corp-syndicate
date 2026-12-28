/** The few things on Sal's counter that move: the marked bill, the plates in the corners, and two rubber stamps. */

import { finishOf, shine, writeOn } from "server/jobs/setDressing";
import { box, group } from "server/world/JobProps";
import { TRAY_Y } from "shared/jobs/counterLayout";

const M = Enum.Material;
const GOLD = Color3.fromRGB(255, 208, 96);
const PAPER = Color3.fromRGB(246, 238, 214);
const INK = Color3.fromRGB(255, 58, 50);
const ARROW = Color3.fromRGB(255, 186, 60);
const SET = Color3.fromRGB(96, 224, 210);

/** Folded so it can be read from every side, on a silver tray. */
export function buildBill(at: Vector3, parent: Instance): Model {
	const tray = box("Tray", new Vector3(0.3, 2.7, 2.7), new CFrame(at).mul(CFrame.Angles(0, 0, math.rad(90))), {
		color: Color3.fromRGB(196, 200, 204),
		material: M.Metal,
	});
	tray.Shape = Enum.PartType.Cylinder;
	const root = box("BillRoot", Vector3.one, at, { color: PAPER });
	root.Transparency = 1;
	const parts = [root, tray];
	for (const turn of [45, -45]) {
		const frame = new CFrame(at.add(new Vector3(0, 1.1, 0))).mul(CFrame.Angles(0, math.rad(turn), 0));
		const note = box("Note", new Vector3(2.3, 1.5, 0.12), frame, { color: PAPER, material: M.Neon });
		parts.push(note);
		parts.push(box("Mark", new Vector3(0.7, 0.7, 0.2), frame, { color: GOLD, material: M.Neon }));
	}
	shine(root, GOLD, 11, 1.5);
	return group("MarkedBill", parts, parent);
}

/** The proof: his stamp across the bill, and what it says, large enough to read from behind the counter. */
export function stampBill(bill: Model): void {
	const at = bill.GetPivot().Position;
	const parts = [
		box(
			"Ink",
			new Vector3(0.25, 2, 2),
			new CFrame(at.add(new Vector3(0, 0.35, 0))).mul(CFrame.Angles(0, 0, math.rad(90))),
			{
				color: INK,
				material: M.Neon,
			},
		),
		box("Proof", new Vector3(6.4, 1.9, 0.3), at.add(new Vector3(0, 4.2, 0)), { color: Color3.fromRGB(28, 26, 28) }),
	];
	parts[0].Shape = Enum.PartType.Cylinder;
	writeOn(parts[1], Enum.NormalId.Front, "SECOND COPY", INK);
	writeOn(parts[1], Enum.NormalId.Back, "SECOND COPY", INK);
	for (const part of parts) part.Parent = bill;
}

/** A turning plate with an arrow on it. It points along its own -z. */
export function buildPlate(at: Vector3, parent: Instance): Model {
	const plate = box(
		"Plate",
		new Vector3(0.12, 3.3, 3.3),
		new CFrame(at).mul(CFrame.Angles(0, 0, math.rad(90))),
		finishOf("iron"),
	);
	plate.Shape = Enum.PartType.Cylinder;
	const root = box("PlateRoot", Vector3.one, at, { color: ARROW });
	root.Transparency = 1;
	const flat = (name: string, x: number, z: number, length: number, turn: number) =>
		box(
			name,
			new Vector3(0.6, 0.14, length),
			new CFrame(at.add(new Vector3(x, 0.12, z))).mul(CFrame.Angles(0, math.rad(turn), 0)),
			{ color: ARROW, material: M.Neon },
		);
	const parts = [
		root,
		plate,
		flat("Arrow", 0, 0.1, 3, 0),
		flat("Arrow", 0.55, -0.9, 1.8, 45),
		flat("Arrow", -0.55, -0.9, 1.8, -45),
	];
	return group("CornerPlate", parts, parent);
}

/** Point it, and color it once somebody has set it by hand. */
export function pointPlate(plate: Model, along: Vector3, turned: boolean): void {
	const { Position: at } = plate.GetPivot();
	plate.PivotTo(CFrame.lookAt(at, at.add(along)));
	for (const part of plate.GetChildren()) {
		if (part.IsA("BasePart") && part.Name === "Arrow") part.Color = turned ? SET : ARROW;
	}
}

const LIFTED = 2.5;
export interface Stamp {
	readonly model: Model;
	readonly ring: Part;
	readonly copies: ReadonlyArray<Part>;
}

/** A fat rubber stamp beside a pile of receipts. `at` is where it stands on the counter. */
export function buildStamp(at: Vector3, parent: Instance): Stamp {
	const y = (height: number) => at.add(new Vector3(0, height, 0));
	const block = box("StampBlock", new Vector3(1.3, 0.7, 1.3), y(0.35), finishOf("toolRed"));
	const grip = box("StampGrip", new Vector3(0.6, 1, 0.6), y(1.1), finishOf("woodDark"));
	const knob = box("StampKnob", new Vector3(1, 0.5, 1), y(1.7), finishOf("wood"));
	const model = group("RubberStamp", [block, grip, knob], parent);
	const ring = box("Thump", new Vector3(2.6, 0.08, 2.6), y(0.02), { color: INK, material: M.Neon }, parent);
	ring.Transparency = 1;
	const copies = [-1, 1].map((side) => {
		const copy = box(
			"Copy",
			new Vector3(1.1, 0.12, 1.5),
			at.add(new Vector3(0, 0.06, side * 1.7)),
			{ color: PAPER },
			parent,
		);
		copy.Transparency = 1;
		return copy;
	});
	return { model, ring, copies };
}

/** Up in the air, or down on the paper with a flash of red ink round it. */
export function moveStamp({ model, ring }: Stamp, at: Vector3, how: "rest" | "raised" | "down"): void {
	model.PivotTo(new CFrame(at.add(new Vector3(0, 0.35 + (how === "raised" ? LIFTED : 0), 0))));
	ring.Transparency = how === "down" ? 0.1 : 1;
}

/** How many receipts lie beside it. The second one is a carbon copy, and blue. */
export function showCopies({ copies }: Stamp, count: number): void {
	copies.forEach((copy, index) => {
		copy.Transparency = index < count ? 0 : 1;
		copy.Color = index === 0 ? PAPER : finishOf("neonBlue").color;
	});
}

export const COUNTER_SURFACE = TRAY_Y - 0.15;
