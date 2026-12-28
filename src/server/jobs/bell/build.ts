/** Turns the plain data of the two Bell Street places into parts: the solid blocks, and the scenery on them. */

import { box } from "server/world/JobProps";
import { buildBlock } from "server/world/WorldBuilder";
import { Block } from "shared/world/districtLayout";
import { Paint, Piece, Shape, Side } from "shared/world/dressingLayout";
import { Placement } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");
const M = Enum.Material;

interface Finish {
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
	tealDark: finish(38, 78, 78, M.SmoothPlastic),
	concrete: finish(158, 154, 148, M.Concrete),
	concreteDark: finish(98, 96, 98, M.Concrete),
	pavement: finish(162, 158, 156, M.Pavement),
	asphalt: finish(124, 124, 136, M.Asphalt),
	trim: finish(74, 70, 74, M.Concrete),
	steel: finish(118, 124, 132, M.DiamondPlate),
	iron: finish(48, 48, 54, M.Metal),
	hazard: finish(244, 190, 40, M.SmoothPlastic),
	black: finish(26, 25, 28, M.SmoothPlastic),
	rubber: finish(30, 30, 34, M.Rubber),
	wood: finish(134, 88, 54, M.WoodPlanks),
	woodDark: finish(82, 54, 38, M.WoodPlanks),
	crate: finish(166, 122, 76, M.WoodPlanks),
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
	shade: finish(52, 50, 60, M.SmoothPlastic),
	signBlue: finish(34, 62, 104, M.SmoothPlastic),
	tower: finish(84, 80, 104, M.SmoothPlastic),
};
const PLAIN = finish(158, 154, 148, M.Concrete);
const LAMP = Color3.fromRGB(255, 206, 150);
const COLD_LAMP = Color3.fromRGB(214, 230, 236);

const FACES: Record<Side, Enum.NormalId> = {
	N: Enum.NormalId.Front,
	S: Enum.NormalId.Back,
	E: Enum.NormalId.Right,
	W: Enum.NormalId.Left,
};
/** Turns that lay a cylinder the way its shape says. */
const TURNS: Partial<Record<Shape, CFrame>> = {
	tubeY: CFrame.Angles(0, 0, math.rad(90)),
	tubeZ: CFrame.Angles(0, math.rad(90), 0),
};

export function paintOf(paint: Paint): Finish {
	return FINISHES[paint] ?? PLAIN;
}

export function originOf({ originX, originZ }: Placement): Vector3 {
	return new Vector3(originX, 0, originZ);
}

export function repaint(part: BasePart, paint: Paint): void {
	const { color, material, transparency } = paintOf(paint);
	part.Color = color;
	part.Material = material;
	part.Transparency = transparency ?? 0;
}

function buildPiece(piece: Piece, origin: Vector3, parent: Instance): void {
	const [x, y, z] = [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0];
	const middle = new Vector3((piece.x0 + piece.x1) / 2, (piece.y0 + piece.y1) / 2, (piece.z0 + piece.z1) / 2);
	const [tx, ty, tz] = piece.turn ?? [0, 0, 0];
	let frame = new CFrame(origin.add(middle)).mul(CFrame.Angles(math.rad(tx), math.rad(ty), math.rad(tz)));
	let size = new Vector3(x, y, z);
	if (piece.shape === "tubeY") size = new Vector3(y, x, z);
	else if (piece.shape === "tubeZ") size = new Vector3(z, y, x);
	const turn = TURNS[piece.shape];
	if (turn !== undefined) frame = frame.mul(turn);
	const part = box(piece.name, size, frame, paintOf(piece.paint), parent);
	part.Transparency = paintOf(piece.paint).transparency ?? 0;
	if (piece.shape === "ball") part.Shape = Enum.PartType.Ball;
	else if (piece.shape !== "box") part.Shape = Enum.PartType.Cylinder;
	part.CastShadow = piece.shadow === true;
	if (piece.light !== undefined) {
		const light = new Instance("PointLight");
		light.Range = piece.light.range;
		light.Brightness = piece.light.brightness;
		light.Color = piece.paint === "litCool" ? COLD_LAMP : LAMP;
		light.Shadows = false;
		light.Parent = part;
	}
	const { lettering } = piece;
	if (lettering === undefined) return;
	const gui = new Instance("SurfaceGui");
	gui.Face = FACES[lettering.side];
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 20;
	gui.LightInfluence = 0.2;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(0.92, 0.8);
	label.Position = UDim2.fromScale(0.04, 0.1);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamBold;
	label.TextScaled = true;
	label.TextColor3 = paintOf(lettering.color ?? "ivory").color;
	label.Text = lettering.text;
	label.Parent = gui;
	gui.Parent = part;
}

/** What a place is made of, as plain data. */
export interface Place {
	readonly name: string;
	readonly blocks: ReadonlyArray<Block>;
	readonly trim: ReadonlyArray<Piece>;
	/** How each solid block is painted, by name. */
	readonly paints: Partial<Record<string, Paint>>;
	/** Solid but not drawn: something else is drawn there, or people should see through. */
	readonly unseen: ReadonlyArray<string>;
}

export function buildPlace(place: Place, placement: Placement): Folder {
	const folder = new Instance("Folder");
	folder.Name = place.name;
	for (const block of place.blocks) {
		const part = buildBlock(block, placement, folder);
		const paint = place.paints[block.name];
		if (paint !== undefined) repaint(part, paint);
		if (!place.unseen.includes(block.name)) continue;
		part.Transparency = 1;
		part.CastShadow = false;
	}
	const origin = originOf(placement);
	for (const piece of place.trim) buildPiece(piece, origin, folder);
	folder.Parent = Workspace;
	return folder;
}
