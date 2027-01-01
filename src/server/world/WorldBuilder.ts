/** Turns the plain-data layout into parts. What it looks like is added by Dressing. */

import { hangPicture } from "server/world/Pictures";
import { POOL_TABLES } from "shared/world/dressingLayout";
import { CLOTH_HEIGHT, placeTable } from "server/world/PoolSet";
import { dressCity, dressDistrict } from "server/world/Dressing";
import { hasModel } from "server/world/Kit";
import { DECOR, isPost } from "shared/sim/sight";
import { planBlocks, ROOF_PERCH } from "shared/defense/layout";
import { DefensePlan } from "shared/defense/plan";
import {
	BAY_LAMPS,
	Block,
	DISTRICT_BOUNDS,
	DISTRICT_BLOCKS,
	GARAGE_SHUTTERS,
	HOME_GATE,
	Look,
	POOL_HALL_FLOORS,
	SIGNS,
} from "shared/world/districtLayout";
import { BAYS, STRIP_BLOCKS } from "shared/world/stripLayout";
import { Framed, Hangs } from "shared/family/home/goals";
import { HouseSigns } from "shared/family/house";
import { Rgb } from "shared/family/style";
import { Placement, toWorld } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");

const LOOKS: Record<Look, { color: Color3; material: Enum.Material }> = {
	brick: { color: Color3.fromRGB(142, 74, 62), material: Enum.Material.Brick },
	concrete: { color: Color3.fromRGB(163, 157, 146), material: Enum.Material.Concrete },
	asphalt: { color: Color3.fromRGB(66, 66, 72), material: Enum.Material.Asphalt },
	garage: { color: Color3.fromRGB(52, 92, 80), material: Enum.Material.Concrete },
	metal: { color: Color3.fromRGB(78, 82, 88), material: Enum.Material.Metal },
	stripe: { color: Color3.fromRGB(236, 182, 44), material: Enum.Material.SmoothPlastic },
	roof: { color: Color3.fromRGB(72, 72, 78), material: Enum.Material.Slate },
	grass: { color: Color3.fromRGB(92, 120, 66), material: Enum.Material.Grass },
	car: { color: Color3.fromRGB(120, 44, 50), material: Enum.Material.SmoothPlastic },
	van: { color: Color3.fromRGB(38, 36, 40), material: Enum.Material.SmoothPlastic },
};

export function buildBlock(block: Block, placement: Placement | undefined, parent: Instance): Part {
	const look = LOOKS[block.look];
	const centre = { x: (block.x0 + block.x1) / 2, z: (block.z0 + block.z1) / 2 };
	const at = placement !== undefined ? toWorld(placement, centre) : centre;
	const part = new Instance("Part");
	part.Name = block.name;
	part.Anchored = true;
	part.TopSurface = Enum.SurfaceType.Smooth;
	part.BottomSurface = Enum.SurfaceType.Smooth;
	part.Color = look.color;
	part.Material = look.material;
	part.Size = new Vector3(block.x1 - block.x0, block.y1 - block.y0, block.z1 - block.z0);
	part.Position = new Vector3(at.x, (block.y0 + block.y1) / 2, at.z);
	if (isPost(part.Size)) part.AddTag(DECOR);
	part.Parent = parent;
	if (block.look === "van") letCameraThrough(part, parent);
	return part;
}

/**
 * Loading the van puts the camera inside it. Roblox's camera only stops at
 * parts that are both visible and solid, so split those two jobs.
 */
function letCameraThrough(part: Part, parent: Instance): void {
	const solid = part.Clone();
	solid.Name = `${part.Name}Solid`;
	solid.Transparency = 1;
	solid.Parent = parent;
	part.CanCollide = false;
}

export function buildSign(
	text: string,
	position: Vector3,
	facing: Vector3,
	width: number,
	parent: Instance,
): TextLabel {
	const board = new Instance("Part");
	board.Name = "Sign";
	board.Anchored = true;
	board.CanCollide = false;
	board.Color = Color3.fromRGB(28, 26, 28);
	board.Material = Enum.Material.SmoothPlastic;
	board.Size = new Vector3(width, 3.4, 0.4);
	// A part's Front face looks along its own LookVector.
	board.CFrame = CFrame.lookAt(position, position.add(facing));
	const gui = new Instance("SurfaceGui");
	gui.Face = Enum.NormalId.Front;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 24;
	gui.LightInfluence = 0;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(1, 1);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamBold;
	label.TextScaled = true;
	label.TextColor3 = Color3.fromRGB(255, 226, 170);
	label.Text = text;
	label.Parent = gui;
	gui.Parent = board;
	board.AddTag(DECOR);
	board.Parent = parent;
	return label;
}

/** Letters straight on the brick, a little faded, instead of on a board. */
function paintOnWall(label: TextLabel): void {
	const board = label.FindFirstAncestorOfClass("Part");
	const gui = label.FindFirstAncestorOfClass("SurfaceGui");
	if (board !== undefined) board.Transparency = 1;
	if (gui !== undefined) gui.LightInfluence = 1;
	label.Font = Enum.Font.Oswald;
	label.TextColor3 = Color3.fromRGB(226, 214, 190);
	label.TextTransparency = 0.15;
}

/** What a family has added to its block. */
export interface DistrictSetup {
	readonly built: Record<string, boolean>;
	/** Pool hall extensions, 0 to 3. */
	readonly floors: number;
	readonly plan: DefensePlan;
	/** Hang the Untouchable sign over the pool hall door. */
	readonly untouchable?: boolean;
	readonly signs?: HouseSigns;
	/** What people's goals left behind. */
	readonly marks?: ReadonlyArray<Framed>;
	readonly garageName?: string;
	/** The Art Deco look for the pool hall. Only color and light: cover and doors stay as they are. */
	readonly deco?: boolean;
}

export interface BuiltDistrict {
	readonly placement: Placement;
	readonly nameSign: TextLabel;
	/** Parts of the block that depend on what the family has built. */
	readonly folder: Folder;
	readonly lookout: Folder;
	readonly shutters: Folder;
	readonly floors: ReadonlyArray<Folder>;
	/** Stands on the pool hall until a floor is built there. */
	readonly roofSign: Model;
	readonly lamps: readonly [Part, Part];
}

/** A lamp that is dark until someone turns it on. */
function buildLamp(position: Vector3, parent: Instance): Part {
	const lamp = new Instance("Part");
	lamp.Name = "BayLamp";
	lamp.Anchored = true;
	lamp.CanCollide = false;
	lamp.CanQuery = false;
	lamp.Size = new Vector3(5, 0.8, 1);
	lamp.Position = position;
	const light = new Instance("PointLight");
	light.Color = Color3.fromRGB(255, 170, 70);
	light.Range = 26;
	light.Brightness = 2;
	light.Parent = lamp;
	lamp.Parent = parent;
	return lamp;
}

/** Blocks kept together so they can be shown or taken away as one. */
function buildGroup(name: string, blocks: ReadonlyArray<Block>, placement: Placement): Folder {
	const group = new Instance("Folder");
	group.Name = name;
	for (const block of blocks) buildBlock(block, placement, group);
	return group;
}

/** Ground beyond the walls, so nobody on a lookout post sees the world end. */
function buildOutskirts(placement: Placement, parent: Instance): void {
	const b = DISTRICT_BOUNDS;
	const land = buildBlock(
		{
			name: "Outskirts",
			look: "asphalt",
			x0: b.x0 - 260,
			x1: b.x1 + 260,
			z0: b.z0 - 260,
			z1: 260,
			y0: -3,
			y1: -2.1,
		},
		placement,
		parent,
	);
	land.CastShadow = false;
}

/** One family's block, bare. arrange() adds what they have built. */
export function buildDistrict(placement: Placement, name: string, family: number): BuiltDistrict {
	const folder = new Instance("Folder");
	folder.Name = name;
	const isLookout = (block: Block) => block.name.sub(1, 7) === "Lookout";
	for (const block of DISTRICT_BLOCKS) if (!isLookout(block)) buildBlock(block, placement, folder);
	buildOutskirts(placement, folder);
	const lookout = buildGroup("Lookout", DISTRICT_BLOCKS.filter(isLookout), placement);
	const shutters = buildGroup("Shutters", GARAGE_SHUTTERS, placement);
	const floors = POOL_HALL_FLOORS.map((blocks, floor) => buildGroup(`Floor${floor + 2}`, blocks, placement));
	const [near, far] = BAY_LAMPS.map((spot) => {
		const at = toWorld(placement, spot);
		return buildLamp(new Vector3(at.x, 15, at.z), folder);
	});

	const towardsEntrance = new Vector3(0, 0, 1);
	const towardsRoad = new Vector3(-1, 0, 0);
	for (const sign of SIGNS) {
		const at = toWorld(placement, sign);
		const facing = sign.facing === "entrance" ? towardsEntrance : towardsRoad;
		buildSign(sign.text, new Vector3(at.x, sign.y, at.z), facing, 24, folder);
	}
	const nameAt = toWorld(placement, { x: -85, z: -13.8 });
	const nameSign = buildSign("Empty block", new Vector3(nameAt.x, 10, nameAt.z), towardsEntrance, 26, folder);
	paintOnWall(nameSign);
	const roofSign = dressDistrict(placement, family, folder, { lookout, shutters, floors });
	// Cutting the first one takes a moment. Nobody is anywhere near it yet.
	task.spawn(() => {
		for (const spot of POOL_TABLES) {
			const { x, z } = toWorld(placement, spot);
			placeTable(new CFrame(x, CLOTH_HEIGHT, z), folder);
		}
	});
	return { placement, nameSign, folder, lookout, shutters, floors, roofSign, lamps: [near, far] as const };
}

/** Put up what the family has built and placed, and leave out what it has not. */
export function arrange(district: BuiltDistrict, setup: DistrictSetup): void {
	const { folder, placement, lookout, shutters, floors, roofSign } = district;
	const { built, plan } = setup;
	const hasPerch = built.lookout === true;
	lookout.Parent = hasPerch && plan.perch === "road" ? folder : undefined;
	shutters.Parent = built.garage === true ? undefined : folder;
	floors.forEach((floor, i) => {
		floor.Parent = i < setup.floors ? folder : undefined;
	});
	roofSign.Parent = setup.floors === 0 ? folder : undefined;
	folder.FindFirstChild("Defense")?.Destroy();
	const pieces = planBlocks(plan);
	if (hasPerch && plan.perch === "roof") for (const block of ROOF_PERCH) pieces.push(block);
	buildGroup("Defense", pieces, placement).Parent = folder;
	folder.FindFirstChild("Trophies")?.Destroy();
	const trophies = new Instance("Folder");
	trophies.Name = "Trophies";
	if (setup.untouchable === true) {
		const spot = setup.floors === 0 ? TROPHY_SIGN : TROPHY_SIGN_ON_FLOOR;
		const door = toWorld(placement, spot);
		buildSign("UNTOUCHABLE", new Vector3(door.x, spot.y, door.z), TO_ROAD, 22, trophies);
	}
	if (setup.signs !== undefined) paintSigns(placement, setup.signs, ROOF_HEIGHTS[setup.floors], trophies);
	if (setup.marks !== undefined) hangMarks(placement, setup.marks, trophies);
	if (setup.garageName !== undefined) {
		const at = toWorld(placement, { x: -50, z: -75.4 });
		buildSign(setup.garageName, new Vector3(at.x, 12.2, at.z), new Vector3(0, 0, 1), 20, trophies);
	}
	if (setup.deco === true) hangDeco(placement, trophies);
	trophies.Parent = folder;
}

const DECO_GOLD = Color3.fromRGB(206, 164, 78);
/** Thin gold lines along the walls, a dark floor and a fan of light over the door. Nothing to hide behind. */
function hangDeco(placement: Placement, parent: Instance): void {
	const strip = (x: number, y: number, z: number, size: Vector3, color: Color3, neon: boolean) => {
		const at = toWorld(placement, { x, z });
		const part = new Instance("Part");
		part.Name = "Deco";
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.CastShadow = false;
		part.Size = size;
		part.Position = new Vector3(at.x, y, at.z);
		part.Color = color;
		part.Material = neon ? Enum.Material.Neon : Enum.Material.SmoothPlastic;
		part.Parent = parent;
	};
	strip(58, 0.12, -106.5, new Vector3(51.6, 0.06, 56.6), Color3.fromRGB(34, 38, 48), false);
	for (const y of [6, 6.6, 14]) {
		strip(58, y, -78.35, new Vector3(51.6, 0.2, 0.2), DECO_GOLD, y === 14);
		strip(83.65, y, -106.5, new Vector3(0.2, 0.2, 56.6), DECO_GOLD, y === 14);
	}
	for (let i = -3; i <= 3; i++)
		strip(
			30.4,
			15 + (3 - math.abs(i)) * 0.7,
			-106 + i * 1.6,
			new Vector3(0.3, 3 + (3 - math.abs(i)) * 1.4, 0.4),
			DECO_GOLD,
			true,
		);
}

interface Wall {
	/** The first place on it, and the way to the next one. */
	readonly from: Vector3;
	readonly apart: Vector3;
	readonly way: Vector3;
	readonly rows: number;
	readonly room: number;
}
/** Where small framed things hang, the newest first. */
const HANGS: Record<Hangs, Wall> = {
	door: {
		from: new Vector3(32.5, 9.6, -116.4),
		apart: new Vector3(0, 0, -3.8),
		way: Vector3.xAxis,
		rows: 2,
		room: 5,
	},
	counter: { from: new Vector3(41, 12.6, -134.5), apart: new Vector3(4, 0, 0), way: Vector3.zAxis, rows: 1, room: 3 },
	tables: {
		from: new Vector3(47, 9.6, -78.5),
		apart: new Vector3(4, 0, 0),
		way: new Vector3(0, 0, -1),
		rows: 1,
		room: 4,
	},
	back: {
		from: new Vector3(83.5, 10.4, -116),
		apart: new Vector3(0, 0, -4),
		way: new Vector3(-1, 0, 0),
		rows: 1,
		room: 3,
	},
};

function hangMarks(placement: Placement, marks: ReadonlyArray<Framed>, parent: Instance): void {
	const hung: Record<Hangs, number> = { door: 0, counter: 0, tables: 0, back: 0 };
	for (let i = marks.size() - 1; i >= 0; i--) {
		const { text, name, where = "door" } = marks[i];
		const { from, apart, way, rows, room } = HANGS[where];
		const index = hung[where];
		if (index >= rows * room) continue;
		hung[where] = index + 1;
		const { X, Y, Z } = from.add(apart.mul(index % room));
		const at = toWorld(placement, { x: X, z: Z });
		hangPicture(new Vector3(at.x, Y - math.floor(index / room) * 3, at.z), way, text, name, parent);
	}
}

const TO_ROAD = new Vector3(-1, 0, 0);
/** The top of the pool hall with this many floors added, and how far its front stands back. */
const ROOF_HEIGHTS: ReadonlyArray<{ readonly y: number; readonly x: number }> = [
	{ y: 24, x: 34 },
	{ y: 32, x: 33 },
	{ y: 44, x: 41 },
	{ y: 55, x: 49 },
];

function rgb([r, g, b]: Rgb): Color3 {
	return Color3.fromRGB(r, g, b);
}

/** A strip of the family's colors for everyone, and names in paint and light for those who earned them. */
function paintSigns(
	placement: Placement,
	signs: HouseSigns,
	roof: { readonly y: number; readonly x: number },
	parent: Instance,
): void {
	// Two painted bands under the cornice, along the road and round the corner.
	const band = (name: string, y: number, color: Rgb, x: number, z: number, size: Vector3) => {
		const at = toWorld(placement, { x, z });
		const part = new Instance("Part");
		part.Name = name;
		part.Anchored = true;
		part.CanCollide = false;
		part.Material = Enum.Material.SmoothPlastic;
		part.Color = rgb(color);
		part.Size = size;
		part.CFrame = new CFrame(at.x, y, at.z);
		part.Parent = parent;
	};
	for (const [name, y, color] of [
		["MainColor", 16.3, signs.main],
		["AccentColor", 17, signs.accent],
	] as const) {
		band(name, y, color, 29.7, -106.5, new Vector3(0.5, 0.7, 54.4));
		band(name, y, color, 57.6, -75.75, new Vector3(50.6, 0.7, 0.5));
	}
	if (signs.shop) {
		const at = toWorld(placement, { x: 52, z: -75.3 });
		const label = buildSign(signs.text, new Vector3(at.x, 12.6, at.z), new Vector3(0, 0, 1), 18, parent);
		label.TextColor3 = rgb(signs.main);
		const board = label.FindFirstAncestorOfClass("Part");
		if (board !== undefined) board.Color = rgb(signs.accent).Lerp(Color3.fromRGB(20, 18, 20), 0.72);
	}
	if (!signs.rooftop) return;
	const at = toWorld(placement, { x: roof.x, z: -106 });
	const label = buildSign(signs.text, new Vector3(at.x, roof.y + 4.4, at.z), TO_ROAD, 34, parent);
	label.TextColor3 = rgb(signs.main);
	const board = label.FindFirstAncestorOfClass("Part");
	if (board === undefined) return;
	board.Size = new Vector3(34, 6, 0.5);
	const glow = new Instance("PointLight");
	glow.Color = rgb(signs.main);
	glow.Range = 26;
	glow.Brightness = 1.4;
	glow.Parent = board;
	for (const side of [-14, 14]) {
		const post = new Instance("Part");
		post.Name = "SignPost";
		post.Anchored = true;
		post.CanCollide = false;
		post.Material = Enum.Material.Metal;
		post.Color = Color3.fromRGB(70, 72, 78);
		post.Size = new Vector3(0.5, 3, 0.5);
		post.CFrame = new CFrame(at.x + 0.6, roof.y + 1.2, at.z + side);
		post.Parent = parent;
	}
}

/** In front of the pool hall, just above its lit name. */
const TROPHY_SIGN = { x: 29.1, y: 22.5, z: -106 };
/** Higher up, once there is a second floor. */
const TROPHY_SIGN_ON_FLOOR = { x: 31.6, y: 29.8, z: -106 };
const LAMP_ON = Color3.fromRGB(255, 190, 90);
const LAMP_OFF = Color3.fromRGB(70, 64, 56);

/** During a raid only the bay with the crates is lit. Otherwise both are. */
export function lightBay(district: BuiltDistrict, bay: "near" | "far" | undefined): void {
	district.lamps.forEach((lamp, i) => {
		const on = bay === undefined || (i === 0) === (bay === "near");
		lamp.Color = on ? LAMP_ON : LAMP_OFF;
		lamp.Material = on ? Enum.Material.Neon : Enum.Material.Metal;
		(lamp.FindFirstChildOfClass("PointLight") as PointLight).Enabled = on;
	});
}

/** A family's own block, with the way back to the Strip. The caller puts up what they have built. */
export function buildHome(placement: Placement, name: string, family: number): BuiltDistrict {
	const district = buildDistrict(placement, name, family);
	const gate = toWorld(placement, HOME_GATE);
	const inward = new Vector3(0, 0, -1);
	// The finished gate has a road sign of its own.
	if (!hasModel("wall/gate"))
		buildSign("THE STRIP", new Vector3(gate.x, 9, gate.z + 3.7), inward, 26, district.folder);
	district.folder.Parent = Workspace;
	return district;
}

/** The Strip, and the spot where Roblox puts characters before the server moves them to their own bay. */
export function buildWorld(): void {
	const strip = new Instance("Folder");
	strip.Name = "Strip";
	for (const block of STRIP_BLOCKS) buildBlock(block, undefined, strip);
	const spawn = new Instance("SpawnLocation");
	spawn.Name = "Spawn";
	spawn.Anchored = true;
	spawn.CanCollide = false;
	spawn.Transparency = 1;
	spawn.Duration = 0;
	spawn.Size = new Vector3(6, 1, 6);
	const { x, z } = BAYS[0].boss;
	spawn.Position = new Vector3(x, 0.5, z);
	spawn.Parent = strip;
	strip.Parent = Workspace;
	dressCity(strip);
}
