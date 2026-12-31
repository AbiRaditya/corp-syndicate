/** Turns a job's plain-data map into parts: solid blocks with paint on them, and scenery nobody can bump into. */

import { isReplaced, lampOf, middleOf, modelFor, partsOf } from "server/world/Kit";
import { buildBlock } from "server/world/WorldBuilder";
import { Block } from "shared/world/districtLayout";
import { Lamp, Paint, Piece, Side } from "shared/world/dressingLayout";
import { Placement } from "shared/world/worldMap";
import { DECOR, HIDES } from "shared/sim/sight";

const Workspace = game.GetService("Workspace");
const M = Enum.Material;

export interface PlaceMap {
	readonly name: string;
	readonly blocks: ReadonlyArray<Block>;
	/** What each solid thing is painted, by name. Anything missing keeps the greybox look. */
	readonly paints: Partial<Record<string, Paint>>;
	/** Solid, but never drawn. Scenery stands in for it. */
	readonly unseen: ReadonlyArray<string>;
	/** Stops people, but not anyone's view. */
	readonly seeThrough?: ReadonlyArray<string>;
	readonly pieces: ReadonlyArray<Piece>;
}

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
	teal: finish(74, 128, 122, M.SmoothPlastic),
	tealDark: finish(38, 78, 78, M.SmoothPlastic),
	concrete: finish(158, 154, 148, M.Concrete),
	concreteDark: finish(98, 96, 98, M.Concrete),
	pavement: finish(150, 142, 138, M.Pavement),
	asphalt: finish(124, 124, 136, M.Asphalt),
	trim: finish(74, 70, 74, M.Concrete),
	steel: finish(128, 134, 142, M.Metal),
	iron: finish(48, 48, 54, M.Metal),
	black: finish(26, 25, 28, M.SmoothPlastic),
	wood: finish(134, 88, 54, M.WoodPlanks),
	woodDark: finish(82, 54, 38, M.WoodPlanks),
	crate: finish(166, 122, 76, M.WoodPlanks),
	felt: finish(28, 116, 78, M.Fabric),
	leaf: finish(74, 108, 62, M.LeafyGrass),
	gold: finish(206, 164, 78, M.Metal),
	canvas: finish(214, 204, 180, M.Fabric),
	toolRed: finish(160, 48, 44, M.SmoothPlastic),
	ivory: finish(232, 224, 204, M.SmoothPlastic),
	roadYellow: finish(218, 168, 62, M.SmoothPlastic),
	hazard: finish(244, 190, 40, M.SmoothPlastic),
	glassDark: finish(34, 42, 54, M.SmoothPlastic),
	puddle: finish(150, 176, 190, M.Glass, 0.7),
	shade: finish(52, 50, 60, M.SmoothPlastic),
	signBlue: finish(40, 74, 128, M.SmoothPlastic),
	litWarm: finish(152, 106, 66, M.Neon),
	litCool: finish(108, 136, 144, M.Neon),
	litDim: finish(134, 100, 64, M.Neon),
	neonRed: finish(255, 48, 52, M.Neon),
	neonAmber: finish(156, 102, 52, M.Neon),
	neonTeal: finish(60, 190, 178, M.Neon),
	glowRed: finish(168, 40, 44, M.Fabric),
	flower: finish(206, 120, 132, M.LeafyGrass),
};
const PLAIN = finish(158, 154, 148, M.Concrete);
const WARM = Color3.fromRGB(255, 206, 150);
const LIGHT_COLORS: Partial<Record<Paint, Color3>> = {
	litCool: Color3.fromRGB(214, 230, 236),
	neonTeal: Color3.fromRGB(120, 230, 216),
	neonRed: Color3.fromRGB(255, 120, 110),
};
const FACES: Record<Side, Enum.NormalId> = {
	N: Enum.NormalId.Front,
	S: Enum.NormalId.Back,
	E: Enum.NormalId.Right,
	W: Enum.NormalId.Left,
};

export function colorOf(paint: Paint): Color3 {
	return (FINISHES[paint] ?? PLAIN).color;
}

function apply(part: BasePart, { color, material, transparency }: Finish): void {
	part.Color = color;
	part.Material = material;
	part.Transparency = transparency ?? 0;
}

/** A sign painted straight on one side of something. */
export function letter(part: BasePart, side: Side, text: string, color: Color3): TextLabel {
	const gui = new Instance("SurfaceGui");
	gui.Face = FACES[side];
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 20;
	gui.LightInfluence = 0.2;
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

/** Turns that stand a cylinder the way its shape name says. */
const UPRIGHT = CFrame.Angles(0, 0, math.rad(90));
const ALONG_Z = CFrame.Angles(0, math.rad(90), 0);

function addLamp(part: BasePart, light: Lamp, paint: Paint): void {
	const lamp = new Instance("PointLight");
	lamp.Range = light.range;
	lamp.Brightness = light.brightness;
	lamp.Color = LIGHT_COLORS[paint] ?? WARM;
	lamp.Shadows = false;
	lamp.Parent = part;
}

function buildPiece(piece: Piece, { originX, originZ }: Placement, parent: Instance): void {
	const { shape, light, lettering } = piece;
	if (isReplaced(piece)) return;
	const made = modelFor(piece, new CFrame(originX, 0, originZ).mul(middleOf(piece)));
	if (made !== undefined) {
		const parts = partsOf(made);
		const lamp = lampOf(made);
		if (light !== undefined && lamp !== undefined) addLamp(lamp, light, piece.paint);
		for (const each of parts) if (math.max(each.Size.X, each.Size.Y, each.Size.Z) > HIDES) each.AddTag(DECOR);
		made.Parent = parent;
		return;
	}
	const [x, y, z] = [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0];
	const part = new Instance("Part");
	part.Name = piece.name;
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.CastShadow = piece.shadow === true;
	part.TopSurface = Enum.SurfaceType.Smooth;
	part.BottomSurface = Enum.SurfaceType.Smooth;
	const [rx, ry, rz] = piece.turn ?? [0, 0, 0];
	let frame = new CFrame(
		originX + (piece.x0 + piece.x1) / 2,
		(piece.y0 + piece.y1) / 2,
		originZ + (piece.z0 + piece.z1) / 2,
	).mul(CFrame.Angles(math.rad(rx), math.rad(ry), math.rad(rz)));
	let size = new Vector3(x, y, z);
	if (shape === "ball") part.Shape = Enum.PartType.Ball;
	else if (shape !== "box") part.Shape = Enum.PartType.Cylinder;
	if (shape === "tubeY") {
		size = new Vector3(y, x, z);
		frame = frame.mul(UPRIGHT);
	} else if (shape === "tubeZ") {
		size = new Vector3(z, y, x);
		frame = frame.mul(ALONG_Z);
	}
	part.Size = size;
	part.CFrame = frame;
	apply(part, FINISHES[piece.paint] ?? PLAIN);
	if (light !== undefined) addLamp(part, light, piece.paint);
	if (lettering !== undefined) {
		letter(part, lettering.side, lettering.text, colorOf(lettering.color ?? "ivory"));
	}
	if (math.max(size.X, size.Y, size.Z) > HIDES) part.AddTag(DECOR);
	part.Parent = parent;
}

/** One solid thing that comes or goes while the job runs. */
export function buildSolid(block: Block, map: PlaceMap, placement: Placement, parent: Instance): Part {
	const part = buildBlock(block, placement, parent);
	const paint = map.paints[block.name];
	const look = paint !== undefined ? FINISHES[paint] : undefined;
	if (look !== undefined) apply(part, look);
	if (map.unseen.includes(block.name)) {
		part.Transparency = 1;
		part.CastShadow = false;
	}
	if (map.seeThrough?.includes(block.name) === true) part.CanQuery = false;
	return part;
}

export function buildPlace(map: PlaceMap, placement: Placement): Folder {
	const folder = new Instance("Folder");
	folder.Name = map.name;
	for (const block of map.blocks) buildSolid(block, map, placement, folder);
	for (const piece of map.pieces) buildPiece(piece, placement, folder);
	folder.Parent = Workspace;
	return folder;
}
