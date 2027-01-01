/** Turns the sketches of the freight yard and the railway into parts. Nothing made here can be bumped into. */

import { drawCar } from "server/world/Dressing";
import { isReplaced, lampOf, middleOf, modelFor, partsOf } from "server/world/Kit";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import { Board, isYardPaint, YardPaint } from "shared/jobs/yardPaints";
import { DECOR, isInTheWay } from "shared/sim/sight";
import { Lamp, Piece, Shape, Side } from "shared/world/dressingLayout";
import { Block } from "shared/world/districtLayout";
import { Placement } from "shared/world/worldMap";

const M = Enum.Material;
const Workspace = game.GetService("Workspace");

interface Finish {
	readonly color: Color3;
	readonly material: Enum.Material;
	readonly transparency?: number;
}

function finish(r: number, g: number, b: number, material: Enum.Material, transparency?: number): Finish {
	return { color: Color3.fromRGB(r, g, b), material, transparency };
}

/** The same colors as the rest of Ironvale. */
export const FINISHES: Record<YardPaint, Finish> = {
	brickSoot: finish(104, 88, 86, M.Brick),
	brickWine: finish(112, 58, 60, M.Brick),
	teal: finish(74, 128, 122, M.Metal),
	tealDark: finish(38, 78, 78, M.Metal),
	concrete: finish(158, 154, 148, M.Concrete),
	concreteDark: finish(98, 96, 98, M.Concrete),
	asphalt: finish(124, 124, 136, M.Asphalt),
	steel: finish(118, 124, 132, M.DiamondPlate),
	iron: finish(48, 48, 54, M.Metal),
	rust: finish(142, 84, 56, M.CorrodedMetal),
	hazard: finish(244, 190, 40, M.SmoothPlastic),
	black: finish(26, 25, 28, M.SmoothPlastic),
	wood: finish(134, 88, 54, M.WoodPlanks),
	woodDark: finish(82, 54, 38, M.WoodPlanks),
	crate: finish(166, 122, 76, M.WoodPlanks),
	stone: finish(150, 146, 140, M.Cobblestone),
	canvas: finish(150, 134, 112, M.Fabric),
	toolRed: finish(160, 48, 44, M.SmoothPlastic),
	ivory: finish(232, 224, 204, M.SmoothPlastic),
	roadPaint: finish(206, 204, 196, M.SmoothPlastic),
	roadYellow: finish(218, 168, 62, M.SmoothPlastic),
	puddle: finish(58, 62, 84, M.SmoothPlastic, 0.45),
	glassDark: finish(34, 42, 54, M.SmoothPlastic),
	litWarm: finish(152, 106, 66, M.Neon),
	litDim: finish(134, 100, 64, M.Neon),
	neonRed: finish(255, 48, 52, M.Neon),
	neonAmber: finish(200, 128, 54, M.Neon),
	neonTeal: finish(60, 190, 178, M.Neon),
	signBlue: finish(34, 62, 104, M.SmoothPlastic),
	trim: finish(74, 70, 74, M.Concrete),
	tower: finish(84, 80, 104, M.SmoothPlastic),
	towerFar: finish(92, 90, 114, M.SmoothPlastic),
	path: finish(128, 118, 106, M.Pebble),
};
const LAMP_LIGHT = Color3.fromRGB(255, 190, 110);

/** Turns that stand a cylinder or wedge the way its shape name says. */
const SHAPE_TURNS: Partial<Record<Shape, CFrame>> = {
	tubeY: CFrame.Angles(0, 0, math.rad(90)),
	tubeZ: CFrame.Angles(0, math.rad(90), 0),
	wedgeN: CFrame.Angles(0, math.rad(180), 0),
	wedgeE: CFrame.Angles(0, math.rad(90), 0),
	wedgeW: CFrame.Angles(0, math.rad(-90), 0),
};
const FACES: Record<Side, Enum.NormalId> = {
	N: Enum.NormalId.Front,
	S: Enum.NormalId.Back,
	E: Enum.NormalId.Right,
	W: Enum.NormalId.Left,
};

function boundsOf({ x0, x1, y0, y1, z0, z1 }: Piece): Vector3 {
	return new Vector3(x1 - x0, y1 - y0, z1 - z0);
}

function sizeOf({ shape, x0, x1, y0, y1, z0, z1 }: Piece): Vector3 {
	const [x, y, z] = [x1 - x0, y1 - y0, z1 - z0];
	if (shape === "tubeY") return new Vector3(y, x, z);
	if (shape === "tubeZ" || shape === "wedgeE" || shape === "wedgeW") return new Vector3(z, y, x);
	return new Vector3(x, y, z);
}

function frameOf(piece: Piece): CFrame {
	const [x, y, z] = piece.turn ?? [0, 0, 0];
	const middle = new CFrame((piece.x0 + piece.x1) / 2, (piece.y0 + piece.y1) / 2, (piece.z0 + piece.z1) / 2);
	return middle
		.mul(CFrame.Angles(math.rad(x), math.rad(y), math.rad(z)))
		.mul(SHAPE_TURNS[piece.shape] ?? new CFrame());
}

function addLamp(part: BasePart, { range, brightness, toward }: Lamp): void {
	const light = toward !== undefined ? new Instance("SpotLight") : new Instance("PointLight");
	if (light.IsA("SpotLight") && toward !== undefined) {
		light.Face = toward === "down" ? Enum.NormalId.Bottom : FACES[toward];
		light.Angle = 140;
	}
	light.Color = LAMP_LIGHT;
	light.Range = range;
	light.Brightness = brightness;
	light.Shadows = false;
	light.Parent = part;
}

/** Pieces around `origin`, as loose parts. */
export function drawPieces(pieces: ReadonlyArray<Piece>, origin: CFrame): Array<BasePart> {
	const parts = new Array<BasePart>();
	for (const piece of pieces) {
		if (isReplaced(piece)) continue;
		const paint = FINISHES[isYardPaint(piece.paint) ? piece.paint : "concrete"].color;
		const made = modelFor(piece, origin.mul(middleOf(piece)), paint);
		if (made !== undefined) {
			const all = partsOf(made);
			const lamp = lampOf(made);
			if (piece.light !== undefined && lamp !== undefined) addLamp(lamp, piece.light);
			for (const part of all) parts.push(part);
			if (isInTheWay(piece.y1, boundsOf(piece))) for (const part of all) part.AddTag(DECOR);
			continue;
		}
		const part = piece.shape.sub(1, 5) === "wedge" ? new Instance("WedgePart") : new Instance("Part");
		if (part.IsA("Part")) {
			if (piece.shape === "ball") part.Shape = Enum.PartType.Ball;
			else if (piece.shape !== "box") part.Shape = Enum.PartType.Cylinder;
		}
		const look = FINISHES[isYardPaint(piece.paint) ? piece.paint : "concrete"];
		part.Name = piece.name;
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.CastShadow = piece.shadow === true;
		part.TopSurface = Enum.SurfaceType.Smooth;
		part.BottomSurface = Enum.SurfaceType.Smooth;
		part.Color = look.color;
		part.Material = look.material;
		part.Transparency = look.transparency ?? 0;
		part.Size = sizeOf(piece);
		part.CFrame = origin.mul(frameOf(piece));
		if (piece.light !== undefined) addLamp(part, piece.light);
		if (isInTheWay(piece.y1, boundsOf(piece))) part.AddTag(DECOR);
		parts.push(part);
	}
	return parts;
}

/** The same, kept together so they move as one about `origin`. */
export function drawModel(name: string, pieces: ReadonlyArray<Piece>, origin: CFrame, parent: Instance): Model {
	const model = new Instance("Model");
	model.Name = name;
	for (const part of drawPieces(pieces, origin)) part.Parent = model;
	model.WorldPivot = origin;
	model.Parent = parent;
	return model;
}

export interface PlacePlan {
	readonly name: string;
	readonly blocks: ReadonlyArray<Block>;
	/** Solid, but not drawn. The camera looks straight through them. */
	readonly unseen: ReadonlyArray<string>;
	/** What a block is painted instead of its usual look, by name. */
	readonly paints: ReadonlyMap<string, YardPaint>;
	readonly scenery: ReadonlyArray<Piece>;
	readonly boards: ReadonlyArray<Board>;
	/** Where the Boss's own car stands, nose towards +z. */
	readonly car: Block;
}

const OWN_COLOR = Color3.fromRGB(96, 34, 40);

export function buildPlace(plan: PlacePlan, placement: Placement): Folder {
	const folder = new Instance("Folder");
	folder.Name = plan.name;
	const origin = new Vector3(placement.originX, 0, placement.originZ);
	for (const block of plan.blocks) {
		const part = buildBlock(block, placement, folder);
		const paint = plan.paints.get(block.name);
		if (paint !== undefined) {
			part.Color = FINISHES[paint].color;
			part.Material = FINISHES[paint].material;
		}
		if (!plan.unseen.includes(block.name)) continue;
		part.Transparency = 1;
		part.CastShadow = false;
	}
	for (const part of drawPieces(plan.scenery, new CFrame(origin))) part.Parent = folder;
	for (const { text, at, facing, width } of plan.boards) buildSign(text, origin.add(at), facing, width, folder);
	const { x0, x1, z0, z1 } = plan.car;
	drawCar(new CFrame(origin.add(new Vector3((x0 + x1) / 2, 0.05, (z0 + z1) / 2))), OWN_COLOR).Parent = folder;
	folder.Parent = Workspace;
	return folder;
}
