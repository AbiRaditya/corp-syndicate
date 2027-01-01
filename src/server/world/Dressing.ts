/**
 * Draws Ironvale over the greybox: light, sky, scenery and new paint.
 *
 * Every part made here is anchored and ignored by collisions, raycasts, touch
 * and pathfinding, so a raid plays the same with or without it. What goes where
 * is data in dressingLayout and cityLayout; this file only turns it into parts.
 */

import {
	paint,
	fromKit,
	hasModel,
	isReplaced,
	lampOf,
	middleOf,
	modelFor,
	PAINTED,
	partsOf,
	skyFromKit,
} from "server/world/Kit";
import { CITY_DRESSING } from "shared/world/cityLayout";
import {
	DISTRICT_DRESSING,
	FACTORY_DRESSING,
	FLOOR_DRESSING,
	HIDDEN,
	JAMBS,
	Lamp,
	Lettering,
	LOOKOUT_DRESSING,
	Paint,
	PARKED_CAR,
	Piece,
	REPAINT,
	REPAINT_EXACT,
	ROOF_SIGN,
	Shape,
	Side,
	TOWN_DRESSING,
} from "shared/world/dressingLayout";
import { DECOR, isInTheWay } from "shared/sim/sight";
import { HALL_NAME } from "shared/world/districtLayout";
import { FACTORY_PLACEMENTS } from "shared/world/factoryLayout";
import { ModelId } from "shared/world/models";
import { CAR_SIZE } from "shared/world/stripLayout";
import { Placement } from "shared/world/worldMap";

const Lighting = game.GetService("Lighting");
const Workspace = game.GetService("Workspace");
const M = Enum.Material;

interface Finish {
	readonly color: Color3;
	readonly material: Enum.Material;
	readonly transparency?: number;
	readonly reflectance?: number;
}

function finish(
	r: number,
	g: number,
	b: number,
	material: Enum.Material,
	extra?: Pick<Finish, "transparency" | "reflectance">,
): Finish {
	return { color: Color3.fromRGB(r, g, b), material, ...extra };
}

const FINISHES: Record<Paint, Finish> = {
	brickRed: finish(148, 82, 68, M.Brick),
	brickWine: finish(112, 58, 60, M.Brick),
	brickSoot: finish(104, 88, 86, M.Brick),
	brickTan: finish(158, 124, 96, M.Brick),
	plaster: finish(196, 202, 198, M.Plaster),
	teal: finish(74, 128, 122, M.Metal),
	tealDark: finish(38, 78, 78, M.Metal),
	door: finish(24, 60, 45, M.Metal),
	concrete: finish(158, 154, 148, M.Concrete),
	concreteDark: finish(98, 96, 98, M.Concrete),
	pavement: finish(162, 158, 156, M.Pavement),
	asphalt: finish(124, 124, 136, M.Asphalt, { reflectance: 0.1 }),
	trim: finish(74, 70, 74, M.Concrete),
	steel: finish(118, 124, 132, M.DiamondPlate),
	iron: finish(48, 48, 54, M.Metal),
	rust: finish(142, 84, 56, M.CorrodedMetal),
	hazard: finish(244, 190, 40, M.SmoothPlastic),
	black: finish(26, 25, 28, M.SmoothPlastic),
	rubber: finish(30, 30, 34, M.Rubber),
	wood: finish(134, 88, 54, M.WoodPlanks),
	woodDark: finish(82, 54, 38, M.WoodPlanks),
	crate: finish(166, 122, 76, M.WoodPlanks),
	felt: finish(28, 116, 78, M.Fabric),
	stone: finish(150, 146, 140, M.Cobblestone),
	path: finish(182, 170, 150, M.Pebble),
	lawn: finish(84, 112, 66, M.Grass),
	leaf: finish(74, 108, 62, M.LeafyGrass),
	trunk: finish(92, 70, 54, M.Wood),
	flower: finish(206, 120, 132, M.LeafyGrass),
	gold: finish(206, 164, 78, M.Metal),
	canvas: finish(150, 134, 112, M.Fabric),
	toolRed: finish(160, 48, 44, M.SmoothPlastic),
	ivory: finish(232, 224, 204, M.SmoothPlastic),
	roadPaint: finish(190, 188, 180, M.Asphalt),
	roadYellow: finish(200, 156, 66, M.Asphalt),
	puddle: finish(58, 62, 84, M.SmoothPlastic, { reflectance: 0.5, transparency: 0.45 }),
	glassDark: finish(34, 42, 54, M.SmoothPlastic, { reflectance: 0.16 }),
	litWarm: finish(152, 106, 66, M.Neon),
	litCool: finish(108, 136, 144, M.Neon),
	litDim: finish(134, 100, 64, M.Neon),
	neonRed: finish(255, 48, 52, M.Neon),
	neonAmber: finish(156, 102, 52, M.Neon),
	neonTeal: finish(60, 190, 178, M.Neon),
	neonBlue: finish(64, 116, 206, M.SmoothPlastic),
	brake: finish(255, 32, 30, M.Neon),
	glowRed: finish(255, 40, 36, M.Neon, { transparency: 0.7 }),
	shade: finish(52, 50, 60, M.SmoothPlastic),
	signBlue: finish(34, 62, 104, M.SmoothPlastic),
	tower: finish(84, 80, 104, M.SmoothPlastic),
	towerFar: finish(92, 90, 114, M.SmoothPlastic),
	accent: finish(196, 148, 52, M.SmoothPlastic),
	car: finish(120, 44, 50, M.SmoothPlastic, { reflectance: 0.08 }),
	van: finish(44, 42, 50, M.SmoothPlastic, { reflectance: 0.06 }),
};

/** Neon paint is mixed dark because the glow brightens it. The light it throws is not. */
const LAMP_COLORS: Partial<Record<Paint, Color3>> = {
	neonAmber: Color3.fromRGB(255, 176, 92),
	litCool: Color3.fromRGB(206, 228, 236),
	litWarm: Color3.fromRGB(255, 206, 140),
	felt: Color3.fromRGB(255, 226, 178),
};

/** Each family's cars, and the stripe on the van parked at their gate. */
const FAMILY_COLORS: ReadonlyArray<{ readonly car: Color3; readonly accent: Color3 }> = [
	{ car: Color3.fromRGB(128, 40, 46), accent: Color3.fromRGB(206, 62, 58) },
	{ car: Color3.fromRGB(54, 78, 112), accent: Color3.fromRGB(78, 128, 196) },
	{ car: Color3.fromRGB(116, 104, 82), accent: Color3.fromRGB(222, 170, 64) },
	{ car: Color3.fromRGB(50, 88, 80), accent: Color3.fromRGB(62, 172, 158) },
	{ car: Color3.fromRGB(96, 66, 104), accent: Color3.fromRGB(162, 104, 188) },
	{ car: Color3.fromRGB(142, 142, 148), accent: Color3.fromRGB(214, 214, 220) },
];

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

function boundsOf(piece: Piece): Vector3 {
	return new Vector3(piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0);
}

function sizeOf(piece: Piece): Vector3 {
	const { X: x, Y: y, Z: z } = boundsOf(piece);
	if (piece.shape === "tubeY") return new Vector3(y, x, z);
	if (piece.shape === "tubeZ" || piece.shape === "wedgeE" || piece.shape === "wedgeW") return new Vector3(z, y, x);
	return new Vector3(x, y, z);
}

function frameOf(piece: Piece): CFrame {
	const middle = new CFrame((piece.x0 + piece.x1) / 2, (piece.y0 + piece.y1) / 2, (piece.z0 + piece.z1) / 2);
	const [x, y, z] = piece.turn ?? [0, 0, 0];
	const turned = middle.mul(CFrame.Angles(math.rad(x), math.rad(y), math.rad(z)));
	const shapeTurn = SHAPE_TURNS[piece.shape];
	return shapeTurn !== undefined ? turned.mul(shapeTurn) : turned;
}

function addLamp(part: BasePart, lamp: Lamp, color: Color3): void {
	const light = lamp.toward !== undefined ? new Instance("SpotLight") : new Instance("PointLight");
	if (light.IsA("SpotLight") && lamp.toward !== undefined) {
		light.Face = lamp.toward === "down" ? Enum.NormalId.Bottom : FACES[lamp.toward];
		light.Angle = 140;
	}
	light.Range = lamp.range;
	light.Brightness = lamp.brightness;
	light.Color = color;
	light.Shadows = false;
	light.Parent = part;
}

function addLettering(part: BasePart, lettering: Lettering): void {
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
	label.TextColor3 = FINISHES[lettering.color ?? "ivory"].color;
	label.Text = lettering.text;
	label.Parent = gui;
	gui.Parent = part;
}

function applyFinish(part: BasePart, look: Finish): void {
	part.Color = look.color;
	part.Material = look.material;
	part.Reflectance = look.reflectance ?? 0;
	part.Transparency = look.transparency ?? 0;
}

/** Build pieces into a model. Nothing made here can be hit, stood on or bumped into. */
function build(name: string, pieces: ReadonlyArray<Piece>, origin: CFrame, family: number): Model {
	const model = new Instance("Model");
	model.Name = name;
	const colors = FAMILY_COLORS[family % FAMILY_COLORS.size()];
	for (const piece of pieces) {
		if (isReplaced(piece)) continue;
		const made = modelFor(piece, origin.mul(middleOf(piece)), piece.paint === "car" ? colors.car : colors.accent);
		// Whatever lies on a wall is part of the wall.
		const standsFree = piece.skin !== true && isInTheWay(piece.y1, boundsOf(piece));
		if (made !== undefined) {
			if (standsFree) made.AddTag(DECOR);
			const lamp = lampOf(made);
			if (piece.light !== undefined && lamp !== undefined)
				addLamp(lamp, piece.light, LAMP_COLORS[piece.paint] ?? FINISHES[piece.paint].color);
			made.Parent = model;
			continue;
		}
		const part = piece.shape.sub(1, 5) === "wedge" ? new Instance("WedgePart") : new Instance("Part");
		if (part.IsA("Part")) {
			if (piece.shape === "ball") part.Shape = Enum.PartType.Ball;
			else if (piece.shape !== "box") part.Shape = Enum.PartType.Cylinder;
		}
		part.Name = piece.name;
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.CastShadow = piece.shadow === true;
		part.TopSurface = Enum.SurfaceType.Smooth;
		part.BottomSurface = Enum.SurfaceType.Smooth;
		applyFinish(part, FINISHES[piece.paint]);
		if (piece.paint === "car") part.Color = colors.car;
		if (piece.paint === "accent") part.Color = colors.accent;
		part.Size = sizeOf(piece);
		part.CFrame = origin.mul(frameOf(piece));
		if (piece.light !== undefined)
			addLamp(part, piece.light, LAMP_COLORS[piece.paint] ?? FINISHES[piece.paint].color);
		if (piece.lettering !== undefined) addLettering(part, piece.lettering);
		if (standsFree) part.AddTag(DECOR);
		part.Parent = model;
	}
	return model;
}

const CAR_HEIGHT = 5.6;
/** Anything else is as large as the parking bay. */
const CAR_SIZES: Partial<Record<ModelId, Vector3>> = {
	"car/cab": new Vector3(8, 6.24, 18),
	"car/coupe": new Vector3(7.6, 5.2, 17),
	"car/tow truck": new Vector3(8.5, 9, 22),
	"car/delivery truck": new Vector3(9, 10, 24),
};

/** A saloon standing at `at`, nose towards its +z. With a model, that car instead of a plain one. */
export function drawCar(at: CFrame, color: Color3, id: ModelId = "car/sedan"): Model {
	if (hasModel(id)) {
		const size = CAR_SIZES[id] ?? new Vector3(CAR_SIZE.width, CAR_HEIGHT, CAR_SIZE.length);
		const made = fromKit(id, size, at.mul(new CFrame(0, size.Y / 2, 0)), color);
		if (made?.IsA("Model") === true) {
			made.AddTag(DECOR);
			return made;
		}
	}
	const car = build("ParkedCar", PARKED_CAR, at, 0);
	paintCar(car, color);
	car.AddTag(DECOR);
	return car;
}

export function paintCar(car: Model, color: Color3): void {
	for (const part of partsOf(car)) {
		if (part.Name === "CarBody" || part.Name === "CarRoof" || part.Name === PAINTED) paint(part, color);
	}
}

function paintFor(blockName: string): Paint | undefined {
	const jamb = JAMBS.find(([start, model]) => blockName.sub(1, start.size()) === start && hasModel(model));
	if (jamb !== undefined) return jamb[2];
	return REPAINT_EXACT.get(blockName) ?? REPAINT.find(([start]) => blockName.sub(1, start.size()) === start)?.[1];
}

/** The hall's name glows red. Its finished sign has the name on it already. */
function restyleSign(board: BasePart): void {
	const label = board.FindFirstChildWhichIsA("TextLabel", true);
	if (label === undefined || label.Text !== HALL_NAME) return;
	label.TextColor3 = FINISHES.neonRed.color;
	if (hasModel("place/hall sign")) board.Parent = undefined;
}

/** Paint the blocks directly inside this folder. */
function repaint(folder: Instance): void {
	for (const block of folder.GetChildren()) {
		if (!block.IsA("BasePart")) continue;
		if (block.Name === "Sign") {
			restyleSign(block);
			continue;
		}
		if (block.Transparency === 1) continue;
		const paint = paintFor(block.Name);
		if (HIDDEN.includes(block.Name)) block.Transparency = 1;
		else if (paint !== undefined) applyFinish(block, FINISHES[paint]);
	}
}

/** The parts of a block that only stand there once the family has built them. */
export interface UpgradeFolders {
	readonly lookout: Folder;
	readonly shutters: Folder;
	readonly floors: ReadonlyArray<Folder>;
}

/** Paint one district's blocks and hang its scenery. Returns the sign that sits on the pool hall's first roof. */
export function dressDistrict(placement: Placement, index: number, folder: Instance, upgrades: UpgradeFolders): Model {
	const origin = new CFrame(placement.originX, 0, placement.originZ);
	for (const each of [folder, upgrades.lookout, upgrades.shutters, ...upgrades.floors]) repaint(each);
	build("Dressing", DISTRICT_DRESSING, origin, index).Parent = folder;
	build("Town", TOWN_DRESSING, origin, index).Parent = folder;
	build("LookoutDressing", LOOKOUT_DRESSING, origin, index).Parent = upgrades.lookout;
	upgrades.floors.forEach((floor, i) => {
		build("FloorDressing", FLOOR_DRESSING[i], origin, index).Parent = floor;
	});
	return build("RoofSign", ROOF_SIGN, origin, index);
}

/** Darken a factory's brick to suit the dusk and draw its car. */
export function dressFactory(index: number, folder: Instance): void {
	const placement = FACTORY_PLACEMENTS[index];
	for (const block of folder.GetChildren()) {
		if (!block.IsA("BasePart") || block.Transparency === 1) continue;
		if (block.Name === "Car") block.Transparency = 1;
		else if (block.Material === M.Brick) applyFinish(block, FINISHES.brickSoot);
	}
	const origin = new CFrame(placement.originX, 0, placement.originZ);
	build("Dressing", FACTORY_DRESSING, origin, index).Parent = folder;
}

/**
 * Just after sunset: a deep blue sky with the last pink in the clouds, and
 * lamps that do the work. Ambient light stays high enough for a phone screen
 * outdoors to read the streets. LightingStyle keeps its default, Soft: it is
 * the cheaper one, and only Studio may change it, not scripts.
 */
function lightCity(): void {
	Lighting.ClockTime = 17.6;
	Lighting.GeographicLatitude = 32;
	Lighting.Brightness = 1.3;
	Lighting.GlobalShadows = true;
	Lighting.Ambient = Color3.fromRGB(118, 116, 146);
	Lighting.OutdoorAmbient = Color3.fromRGB(138, 140, 188);
	Lighting.ColorShift_Top = Color3.fromRGB(40, 20, 8);
	Lighting.EnvironmentDiffuseScale = 0.6;
	Lighting.EnvironmentSpecularScale = 1;
	Lighting.ExposureCompensation = 0.3;

	const painted = skyFromKit();
	const sky = painted ?? new Instance("Sky");
	sky.CelestialBodiesShown = false;
	sky.StarCount = 0;
	sky.Parent = Lighting;

	const air = new Instance("Atmosphere");
	air.Density = 0.24;
	air.Offset = 0;
	air.Color = Color3.fromRGB(128, 128, 200);
	air.Decay = Color3.fromRGB(150, 96, 130);
	air.Glare = 0;
	air.Haze = 0;
	air.Parent = Lighting;

	const bloom = new Instance("BloomEffect");
	bloom.Intensity = 0.4;
	bloom.Size = 20;
	bloom.Threshold = 1.9;
	bloom.Parent = Lighting;

	const grade = new Instance("ColorCorrectionEffect");
	grade.Contrast = 0.1;
	grade.Saturation = 0.1;
	grade.TintColor = Color3.fromRGB(255, 248, 242);
	grade.Parent = Lighting;

	// The painted sky has its own.
	if (painted !== undefined) return;
	const clouds = new Instance("Clouds");
	clouds.Cover = 0.52;
	clouds.Density = 0.35;
	clouds.Color = Color3.fromRGB(255, 160, 170);
	clouds.Parent = Workspace.Terrain;
}

/** Our own textures replace Roblox's, wherever that material is used. Without them, Roblox's stay. */
function useOwnTextures(): void {
	const MaterialService = game.GetService("MaterialService");
	for (const each of MaterialService.GetDescendants()) {
		if (each.IsA("MaterialVariant")) MaterialService.SetBaseMaterialOverride(each.BaseMaterial, each.Name);
	}
}

/** What the Strip's own blocks are made of. */
const STRIP_FINISHES: ReadonlyArray<readonly [string, Paint]> = [
	["StripLot", "asphalt"],
	["StripRoad", "asphalt"],
	["StripGround", "pavement"],
	["StripPoolHall", "brickRed"],
	["StripGarage", "tealDark"],
	["StripDiner", "plaster"],
	["StripGate", "steel"],
	["StripEast", "brickSoot"],
	["StripWest", "brickSoot"],
	["StripColumn", "concrete"],
	["StripTowerLeg", "rust"],
];

/** Light and sky, the Strip's finishes, the expressway and the skyline. */
export function dressCity(strip: Instance): void {
	useOwnTextures();
	lightCity();
	for (const block of strip.GetChildren()) {
		if (!block.IsA("BasePart")) continue;
		const known = STRIP_FINISHES.find(([name]) => name === block.Name);
		if (known !== undefined) applyFinish(block, FINISHES[known[1]]);
		// Bars are drawn in its place, so people can see through.
		else if (block.Name === "StripFence") block.Transparency = 1;
	}
	const city = build("IronvaleSkyline", CITY_DRESSING, new CFrame(), 1);
	// Few parts, and landmarks are only useful if they never stream out.
	city.ModelStreamingMode = Enum.ModelStreamingMode.Persistent;
	city.Parent = Workspace;
}
