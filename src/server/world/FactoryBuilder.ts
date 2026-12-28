/** Builds one family's factory from the plain-data layout, plus trim that nobody can bump into. */

import { dressFactory } from "server/world/Dressing";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import {
	FACTORY_BLOCKS,
	FACTORY_BOUNDS,
	FACTORY_PLACEMENTS,
	FACTORY_SECOND_EXIT,
	FACTORY_SIGNS,
	SHUTTER,
} from "shared/world/factoryLayout";
import { Placement, toWorld } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");

const WORK_LIGHT = Color3.fromRGB(255, 190, 110);
const LAMPS: ReadonlyArray<{ readonly x: number; readonly y: number; readonly z: number; readonly range: number }> = [
	{ x: 0, y: 17, z: -48, range: 40 },
	{ x: 58, y: 16, z: -119, range: 45 },
	{ x: -68, y: 19.5, z: -155, range: 35 },
	{ x: -52, y: 19, z: -155, range: 50 },
	{ x: 0, y: 19, z: -155, range: 50 },
	{ x: 58, y: 19, z: -155, range: 55 },
	{ x: 28, y: 16, z: -204, range: 45 },
];
const STACK_HEIGHT = 55;
const BOILER_ROOF = 24;

function trim(
	name: string,
	size: Vector3,
	position: Vector3,
	color: Color3,
	material: Enum.Material,
	parent: Instance,
): Part {
	const part = new Instance("Part");
	part.Name = name;
	part.Anchored = true;
	part.CanCollide = false;
	part.TopSurface = Enum.SurfaceType.Smooth;
	part.BottomSurface = Enum.SurfaceType.Smooth;
	part.Size = size;
	part.Position = position;
	part.Color = color;
	part.Material = material;
	part.Parent = parent;
	return part;
}

function factoryName(index: number): string {
	return `Factory${index + 1}`;
}

/** A point in the level, in world space. */
function at(placement: Placement, x: number, y: number, z: number): Vector3 {
	const spot = toWorld(placement, { x, z });
	return new Vector3(spot.x, y, spot.z);
}

function buildSmokestacks(placement: Placement, parent: Instance): void {
	const upright = CFrame.Angles(0, 0, math.pi / 2);
	const brick = Color3.fromRGB(120, 66, 56);
	const band = Color3.fromRGB(236, 182, 44);
	for (const x of [69, 81]) {
		const middle = at(placement, x, BOILER_ROOF + STACK_HEIGHT / 2, -204);
		const size = new Vector3(STACK_HEIGHT, 8, 8);
		const stack = trim("Smokestack", size, middle, brick, Enum.Material.Brick, parent);
		stack.Shape = Enum.PartType.Cylinder;
		stack.CFrame = new CFrame(middle).mul(upright);
		const top = at(placement, x, BOILER_ROOF + STACK_HEIGHT - 5, -204);
		const ring = trim("SmokestackBand", new Vector3(3, 8.6, 8.6), top, band, Enum.Material.SmoothPlastic, parent);
		ring.Shape = Enum.PartType.Cylinder;
		ring.CFrame = new CFrame(top).mul(upright);
	}
}

function buildLamps(placement: Placement, parent: Instance): void {
	for (const lamp of LAMPS) {
		const position = at(placement, lamp.x, lamp.y, lamp.z);
		const part = trim("WorkLight", new Vector3(4, 0.5, 1.5), position, WORK_LIGHT, Enum.Material.Neon, parent);
		part.CastShadow = false;
		const light = new Instance("PointLight");
		light.Color = WORK_LIGHT;
		light.Range = lamp.range;
		light.Brightness = 0.3;
		light.Parent = part;
	}
}

/** Two closed bays beside the open one, the car's cabin, and land outside the walls. */
function buildTrim(placement: Placement, parent: Instance): void {
	const steel = Color3.fromRGB(98, 104, 112);
	for (const x of [38, 78]) {
		const door = at(placement, x, 7, -121.8);
		trim("ClosedBay", new Vector3(14, 14, 0.4), door, steel, Enum.Material.CorrodedMetal, parent);
	}
	const b = FACTORY_BOUNDS;
	const land = at(placement, (b.x0 + b.x1) / 2, -1.5, (b.z0 + b.z1) / 2);
	const landSize = new Vector3(b.x1 - b.x0 + 200, 1, b.z1 - b.z0 + 200);
	trim("Outskirts", landSize, land, Color3.fromRGB(88, 82, 72), Enum.Material.Ground, parent);
}

export function buildFactory(index: number): Folder {
	const placement = FACTORY_PLACEMENTS[index];
	const folder = new Instance("Folder");
	folder.Name = factoryName(index);
	for (const block of FACTORY_BLOCKS) buildBlock(block, placement, folder);

	const turn = placement.turned ? -1 : 1;
	for (const sign of FACTORY_SIGNS) {
		const facing = sign.facing === "entrance" ? new Vector3(0, 0, turn) : new Vector3(-turn, 0, 0);
		buildSign(sign.text, at(placement, sign.x, sign.y, sign.z), facing, 24, folder);
	}
	buildSmokestacks(placement, folder);
	buildLamps(placement, folder);
	buildTrim(placement, folder);
	dressFactory(index, folder);
	folder.Parent = Workspace;
	return folder;
}

/** Bring the getaway car to the other exit, or back. */
export function moveCar(factory: Instance, by: number): void {
	const shift = new Vector3(by, 0, 0);
	for (const part of factory.GetChildren()) {
		if (part.IsA("BasePart") && part.Name.sub(1, 3) === "Car") part.Position = part.Position.add(shift);
		// The only thing dressed up at the factory is the car.
		else if (part.IsA("Model") && part.Name === "Dressing") part.PivotTo(part.GetPivot().add(shift));
	}
}

/** A painted circle where a Driver can bring the car. */
export function buildExitMarker(index: number, parent: Instance): void {
	const spot = at(FACTORY_PLACEMENTS[index], FACTORY_SECOND_EXIT.x, 0.12, FACTORY_SECOND_EXIT.z);
	const ring = trim("SecondExit", new Vector3(0.2, 9, 9), spot, WORK_LIGHT, Enum.Material.Neon, parent);
	ring.Shape = Enum.PartType.Cylinder;
	ring.Transparency = 0.5;
	ring.CFrame = new CFrame(spot).mul(CFrame.Angles(0, 0, math.rad(90)));
	const board = spot.add(new Vector3(0, 7, 0));
	buildSign("DRIVER: BRING THE CAR HERE", board, new Vector3(0, 0, -1), 20, parent);
}

/** Destroy the returned part to open the shortcut. */
export function buildShutter(index: number): Part {
	const folder = Workspace.FindFirstChild(factoryName(index)) ?? Workspace;
	return buildBlock(SHUTTER.block, FACTORY_PLACEMENTS[index], folder);
}
