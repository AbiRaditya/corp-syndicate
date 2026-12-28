/** Turns the plain-data layout into parts. What it looks like is added by Dressing. */

import { dressCity, dressDistrict } from "server/world/Dressing";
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
	board.Parent = parent;
	return label;
}

/** What a family has added to its block. */
export interface DistrictSetup {
	readonly built: Record<string, boolean>;
	/** Pool hall extensions, 0 to 3. */
	readonly floors: number;
	readonly plan: DefensePlan;
	/** Hang the Untouchable sign over the pool hall door. */
	readonly untouchable?: boolean;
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
	const roofSign = dressDistrict(placement, family, folder, { lookout, shutters, floors });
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
	if (setup.untouchable !== true) return;
	const trophies = new Instance("Folder");
	trophies.Name = "Trophies";
	const door = toWorld(placement, TROPHY_SIGN);
	buildSign("UNTOUCHABLE", new Vector3(door.x, TROPHY_SIGN.y, door.z), new Vector3(-1, 0, 0), 22, trophies);
	trophies.Parent = folder;
}

/** In front of the pool hall, just above its lit name. */
const TROPHY_SIGN = { x: 28.9, y: 19, z: -106 };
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
	buildSign("TO THE STRIP", new Vector3(gate.x, 9, gate.z + 3.7), inward, 26, district.folder);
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
