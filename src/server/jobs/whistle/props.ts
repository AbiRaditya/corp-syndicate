/** Builds the goods station and everything that rolls through it, from the plain data in shared/jobs. */

import { createFigure } from "server/jobs/fare/props";
import { box } from "server/world/JobProps";
import { buildPlace, drawPieces, FINISHES } from "server/world/Scenery";
import { PLATFORM_TOP, RAIL_UNSEEN } from "shared/jobs/railLayout";
import { RAIL_PAINTS } from "shared/jobs/railScenery";
import { Way } from "shared/jobs/route";
import { Board, YardPaint } from "shared/jobs/yardPaints";
import { Piece } from "shared/world/dressingLayout";
import { Block } from "shared/world/districtLayout";
import { Placement } from "shared/world/worldMap";

const M = Enum.Material;
export const CLERK_COAT = Color3.fromRGB(58, 84, 112);
export const PATROL_COAT = Color3.fromRGB(120, 44, 48);
const LAMP_LIT = Color3.fromRGB(255, 206, 120);
const LAMP_DARK = Color3.fromRGB(70, 66, 66);

export function buildStation(
	placement: Placement,
	blocks: ReadonlyArray<Block>,
	scenery: ReadonlyArray<Piece>,
	boards: ReadonlyArray<Board>,
	car: Block,
): Folder {
	return buildPlace(
		{ name: "GoodsStation", blocks, unseen: RAIL_UNSEEN, paints: RAIL_PAINTS, scenery, boards, car },
		placement,
	);
}

/** Something that rolls, about an unseen middle at the height of the way. It starts facing along `ahead`. */
export function buildRolling(
	name: string,
	pieces: ReadonlyArray<Piece>,
	at: Vector3,
	ahead: Vector3,
	parent: Instance,
): Model {
	const flat = new Vector3(ahead.X, 0, ahead.Z);
	const frame = CFrame.lookAt(at, at.add(flat));
	const root = box("RollingRoot", new Vector3(1, 1, 1), frame, { color: FINISHES.iron.color });
	root.Transparency = 1;
	const model = new Instance("Model");
	model.Name = name;
	root.Parent = model;
	for (const part of drawPieces(pieces, frame)) part.Parent = model;
	model.PrimaryPart = root;
	model.Parent = parent;
	return model;
}

/** An unseen part of something that rolls, for whoever rides there. */
export function addSpot(model: Model, name: string, offset: CFrame): Part {
	const frame = model.PrimaryPart!.CFrame.mul(offset);
	const spot = box(name, new Vector3(1, 1, 1), frame, { color: FINISHES.iron.color }, model);
	spot.Transparency = 1;
	return spot;
}

/** Yields while the body loads. Stands on whatever rolls, and rolls with it. */
export function putAboard(model: Model, spot: BasePart, name: string, coat: Color3): Model | undefined {
	const [ok, figure] = pcall(() => createFigure(name, coat));
	if (!ok) return undefined;
	if (model.Parent === undefined) {
		figure.Destroy();
		return undefined;
	}
	figure.PivotTo(spot.CFrame);
	figure.Parent = model;
	return figure;
}

/** Yields while the body loads. Somebody who only stands there. */
export function standFigure(
	name: string,
	coat: Color3,
	at: Vector3,
	facing: Vector3,
	parent: Instance,
): Model | undefined {
	const [ok, figure] = pcall(() => createFigure(name, coat));
	if (!ok) return undefined;
	if (parent.Parent === undefined) {
		figure.Destroy();
		return undefined;
	}
	figure.PivotTo(CFrame.lookAt(at, at.add(facing)));
	figure.Parent = parent;
	return figure;
}

/** A row of lamps along one face of the platform, lit or dark. */
export function buildPlatformLamps(origin: Vector3, z: number, lit: boolean, parent: Instance): void {
	for (const x of [-44, -20, -2]) {
		const at = origin.add(new Vector3(x, 12.4, z));
		const color = lit ? LAMP_LIT : LAMP_DARK;
		const lamp = box("FaceLamp", new Vector3(10, 0.7, 1.2), at, { color, material: M.Neon }, parent);
		if (!lit || x !== -20) continue;
		const light = new Instance("PointLight");
		light.Color = LAMP_LIT;
		light.Range = 46;
		light.Brightness = 2.6;
		light.Shadows = false;
		light.Parent = lamp;
	}
	if (!lit) return;
	const strip = origin.add(new Vector3(-20, PLATFORM_TOP + 0.08, z));
	box("LitStrip", new Vector3(70, 0.12, 1.6), strip, { color: LAMP_LIT, material: M.Neon }, parent);
}

/** Glowing dashes over the rails, to show which way a switch stands. */
export function buildGlow(way: Way, origin: Vector3, parent: Instance): Array<Part> {
	const out = new Array<Part>();
	for (let i = 1; i < way.size(); i++) {
		const [from, to] = [origin.add(way[i - 1]), origin.add(way[i])];
		const length = to.sub(from).Magnitude;
		if (length < 0.5) continue;
		const frame = CFrame.lookAt(
			from
				.add(to)
				.div(2)
				.add(new Vector3(0, 0.62, 0)),
			to.add(new Vector3(0, 0.62, 0)),
		);
		const look = { color: FINISHES.neonTeal.color, material: M.Neon };
		out.push(box("SwitchGlow", new Vector3(1.4, 0.16, length), frame, look, parent));
	}
	return out;
}

export function showGlow(glow: ReadonlyArray<Part>, on: boolean, paint: YardPaint): void {
	for (const part of glow) {
		part.Transparency = on ? 0 : 1;
		part.Color = FINISHES[paint].color;
	}
}

/** What the clerk hands over. */
export function buildBook(at: Vector3, parent: Instance): Model {
	const book = new Instance("Model");
	book.Name = "FreightBook";
	const cover = { color: FINISHES.toolRed.color, material: M.SmoothPlastic };
	box("BookCover", new Vector3(2.4, 3.2, 0.7), at, cover, book);
	const pages = { color: FINISHES.ivory.color, material: M.Neon };
	box("BookPages", new Vector3(2.2, 2.9, 0.8), at.add(new Vector3(0.2, 0, 0)), pages, book);
	book.Parent = parent;
	return book;
}
