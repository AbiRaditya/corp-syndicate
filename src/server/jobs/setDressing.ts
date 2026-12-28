/** Draws a job's own scenery from plain pieces, and finds and removes what a version has no use for. */

import { box } from "server/world/JobProps";
import { Paint, Piece, Side } from "shared/world/dressingLayout";
import { Placement } from "shared/world/worldMap";

const M = Enum.Material;

export interface Finish {
	readonly color: Color3;
	readonly material: Enum.Material;
	readonly transparency?: number;
}

function finish(r: number, g: number, b: number, material: Enum.Material, transparency?: number): Finish {
	return { color: Color3.fromRGB(r, g, b), material, transparency };
}

/** The colors the rest of Ironvale is painted in. */
const FINISHES: Partial<Record<Paint, Finish>> = {
	brickRed: finish(148, 82, 68, M.Brick),
	brickWine: finish(112, 58, 60, M.Brick),
	brickSoot: finish(104, 88, 86, M.Brick),
	brickTan: finish(158, 124, 96, M.Brick),
	plaster: finish(206, 200, 184, M.Plaster),
	teal: finish(74, 128, 122, M.Metal),
	tealDark: finish(38, 78, 78, M.Metal),
	concrete: finish(158, 154, 148, M.Concrete),
	concreteDark: finish(98, 96, 98, M.Concrete),
	asphalt: finish(124, 124, 136, M.Asphalt),
	trim: finish(74, 70, 74, M.Concrete),
	steel: finish(128, 134, 142, M.Metal),
	iron: finish(48, 48, 54, M.Metal),
	hazard: finish(244, 190, 40, M.SmoothPlastic),
	black: finish(26, 25, 28, M.SmoothPlastic),
	wood: finish(134, 88, 54, M.WoodPlanks),
	woodDark: finish(82, 54, 38, M.WoodPlanks),
	crate: finish(166, 122, 76, M.WoodPlanks),
	stone: finish(150, 146, 140, M.Cobblestone),
	gold: finish(206, 164, 78, M.Metal),
	canvas: finish(150, 134, 112, M.Fabric),
	toolRed: finish(160, 48, 44, M.SmoothPlastic),
	ivory: finish(232, 224, 204, M.SmoothPlastic),
	roadPaint: finish(206, 204, 196, M.SmoothPlastic),
	roadYellow: finish(218, 168, 62, M.SmoothPlastic),
	puddle: finish(58, 62, 84, M.SmoothPlastic, 0.45),
	glassDark: finish(34, 42, 54, M.SmoothPlastic),
	litWarm: finish(152, 106, 66, M.Neon),
	litCool: finish(108, 136, 144, M.Neon),
	litDim: finish(134, 100, 64, M.Neon),
	neonRed: finish(255, 48, 52, M.Neon),
	neonAmber: finish(200, 128, 54, M.Neon),
	neonTeal: finish(60, 190, 178, M.Neon),
	neonBlue: finish(64, 116, 206, M.Neon),
	shade: finish(52, 50, 60, M.SmoothPlastic),
	tower: finish(84, 80, 104, M.SmoothPlastic),
};
const PLAIN = finish(158, 154, 148, M.Concrete);
const FACES: Record<Side, Enum.NormalId> = {
	N: Enum.NormalId.Front,
	S: Enum.NormalId.Back,
	E: Enum.NormalId.Right,
	W: Enum.NormalId.Left,
};
const COOL = Color3.fromRGB(214, 230, 236);
const WARM = Color3.fromRGB(255, 200, 130);

export function finishOf(paint: Paint): Finish {
	return FINISHES[paint] ?? PLAIN;
}

export function applyFinish(part: BasePart, { color, material, transparency }: Finish): void {
	part.Color = color;
	part.Material = material;
	part.Transparency = transparency ?? 0;
}

/** Letters over a whole side of a part. */
export function writeOn(part: BasePart, face: Enum.NormalId, text: string, color: Color3): TextLabel {
	const gui = new Instance("SurfaceGui");
	gui.Face = face;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 24;
	gui.LightInfluence = 0;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(0.92, 0.84);
	label.Position = UDim2.fromScale(0.04, 0.08);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamBold;
	label.TextScaled = true;
	label.TextColor3 = color;
	label.Text = text;
	label.Parent = gui;
	gui.Parent = part;
	return label;
}

export function shine(part: BasePart, color: Color3, range: number, brightness: number): PointLight {
	const light = new Instance("PointLight");
	light.Color = color;
	light.Range = range;
	light.Brightness = brightness;
	light.Shadows = false;
	light.Parent = part;
	return light;
}

/** Boxes and upright, or lying, cylinders. None of it is solid. */
export function buildPiece(piece: Piece, { originX, originZ }: Placement, parent: Instance): Part {
	const size = new Vector3(piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0);
	const [x, y, z] = piece.turn ?? [0, 0, 0];
	const middle = new CFrame(
		originX + (piece.x0 + piece.x1) / 2,
		(piece.y0 + piece.y1) / 2,
		originZ + (piece.z0 + piece.z1) / 2,
	).mul(CFrame.Angles(math.rad(x), math.rad(y), math.rad(z)));
	const look = finishOf(piece.paint);
	const upright = piece.shape === "tubeY";
	const part = box(
		piece.name,
		upright ? new Vector3(size.Y, size.X, size.Z) : size,
		upright ? middle.mul(CFrame.Angles(0, 0, math.rad(90))) : middle,
		look,
		parent,
	);
	if (upright || piece.shape === "tubeX") part.Shape = Enum.PartType.Cylinder;
	part.Transparency = look.transparency ?? 0;
	part.CastShadow = piece.shadow === true;
	if (piece.light !== undefined) {
		shine(part, piece.paint === "litCool" ? COOL : WARM, piece.light.range, piece.light.brightness);
	}
	if (piece.lettering !== undefined) {
		const { text, side, color } = piece.lettering;
		writeOn(part, FACES[side], text, finishOf(color ?? "ivory").color);
	}
	return part;
}

export function buildPieces(pieces: ReadonlyArray<Piece>, placement: Placement, parent: Instance): void {
	for (const piece of pieces) buildPiece(piece, placement, parent);
}

/** Take away everything directly inside a place with one of these names. */
export function clearAway(level: Instance, names: ReadonlyArray<string>): void {
	for (const part of level.GetChildren()) if (names.includes(part.Name)) part.Destroy();
}
