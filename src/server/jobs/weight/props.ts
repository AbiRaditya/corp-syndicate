/** Builds the freight yard and what each version of Short Weight puts in it, from the plain data in shared/jobs. */

import { animate, settling } from "server/jobs/later";
import { box } from "server/world/JobProps";
import { buildPlace, drawModel, FINISHES } from "server/world/Scenery";
import { needleAt } from "shared/jobs/craneRules";
import { CRANE_Z, FREIGHT_CAR, FREIGHT_UNSEEN, Side, STAND_X } from "shared/jobs/freightLayout";
import {
	DIAL,
	DIAL_RADIUS,
	FREIGHT_PAINTS,
	LOAD_HALF,
	loadPieces,
	YARD_BOARDS,
	YARD_SCENERY,
} from "shared/jobs/freightScenery";
import { Board } from "shared/jobs/yardPaints";
import { Piece } from "shared/world/dressingLayout";
import { Block } from "shared/world/districtLayout";
import { Placement } from "shared/world/worldMap";

const M = Enum.Material;
const PAD_OFF = FINISHES.hazard.color;
export const PAD_ON = Color3.fromRGB(96, 232, 120);

export function buildYard(
	placement: Placement,
	blocks: ReadonlyArray<Block>,
	scenery: ReadonlyArray<Piece>,
	boards: ReadonlyArray<Board>,
	unseen: ReadonlyArray<string> = [],
): Folder {
	return buildPlace(
		{
			name: "FreightYard",
			blocks,
			unseen: [...FREIGHT_UNSEEN, ...unseen],
			paints: FREIGHT_PAINTS,
			scenery: [...YARD_SCENERY, ...scenery],
			boards: [...YARD_BOARDS, ...boards],
			car: FREIGHT_CAR,
		},
		placement,
	);
}

/** `at` is the middle of the load. */
export function buildLoad(side: Side, engines: number, at: Vector3, parent: Instance): Model {
	return drawModel("Load", loadPieces(side, engines), new CFrame(at), parent);
}

/** Take the cover off, so everyone can see what is under it. */
export function uncover(load: Model): void {
	for (const part of load.GetChildren()) if (part.Name.sub(1, 5) === "Cover") part.Destroy();
}

/** Four springs under a load. Squashed flat, or standing tall. */
export function buildSprings(side: Side, height: number, origin: Vector3, parent: Instance): void {
	const reach = LOAD_HALF - 1;
	for (const dx of [-reach, reach]) {
		for (const dz of [-reach, reach]) {
			const at = origin.add(new Vector3(STAND_X[side] + dx, 0.6 + (height - 0.6) / 2, CRANE_Z + dz));
			const size = new Vector3(height - 0.6, 1.6, 1.6);
			const frame = new CFrame(at).mul(CFrame.Angles(0, 0, math.rad(90)));
			box("Spring", size, frame, { color: FINISHES.neonAmber.color, material: M.Metal }, parent).Shape =
				Enum.PartType.Cylinder;
		}
	}
}

/** The pointer on the big dial. */
export class Needle {
	private readonly part: Part;
	private readonly middle: CFrame;
	private pounds = 0;
	private turn = 0;

	constructor(origin: Vector3, parent: Instance) {
		this.middle = new CFrame(origin.add(DIAL).add(new Vector3(0, 0, 0.7)));
		const length = DIAL_RADIUS - 1.2;
		this.part = box("Needle", new Vector3(0.7, length, 0.3), this.middle, { color: FINISHES.black.color }, parent);
		this.draw(needleAt(0));
	}

	private draw(degrees: number): void {
		const up = new CFrame(0, this.part.Size.Y / 2 - 0.6, 0);
		this.part.CFrame = this.middle.mul(CFrame.Angles(0, 0, math.rad(-degrees))).mul(up);
	}

	/** Jumps past the weight and settles on it. */
	public show(pounds: number): void {
		if (pounds === this.pounds) return;
		const [from, to] = [needleAt(this.pounds), needleAt(pounds)];
		this.pounds = pounds;
		this.turn += 1;
		const { turn } = this;
		animate(this.part, 1.6, (share) => {
			if (turn === this.turn) this.draw(from + (to - from) * settling(share));
		});
	}
}

/** A glowing frame round the pad. */
export function buildFrame(middle: Vector3, half: number, y: number, parent: Instance): ReadonlyArray<Part> {
	return [
		[0, -half, half * 2, 1],
		[0, half, half * 2, 1],
		[-half, 0, 1, half * 2],
		[half, 0, 1, half * 2],
	].map(([dx, dz, width, depth]) =>
		box(
			"PadFrame",
			new Vector3(width, 0.4, depth),
			middle.add(new Vector3(dx, y, dz)),
			{ color: PAD_OFF, material: M.Neon },
			parent,
		),
	);
}

export function lightFrame(frame: ReadonlyArray<Part>, on: boolean): void {
	const color = on ? PAD_ON : PAD_OFF;
	for (const part of frame) if (part.Color !== color) part.Color = color;
}

/** The scale's signed slip, standing up out of the printer. */
export function buildSlip(at: Vector3, parent: Instance): Part {
	const paper = { color: Color3.fromRGB(246, 240, 222), material: M.Neon };
	return box("SignedSlip", new Vector3(2.6, 3.6, 0.2), at, paper, parent);
}
