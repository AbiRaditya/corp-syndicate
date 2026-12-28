/** Turns the plain-data layout into parts. Greybox only: shapes and signs. */

import { Block, DISTRICT_BLOCKS, Look, SIGNS, SPAWN } from "shared/world/districtLayout";
import { Placement, PLACEMENTS, stripBlocks, toWorld } from "shared/world/worldMap";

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

function buildBlock(block: Block, placement: Placement | undefined, parent: Instance): void {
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

function buildSign(text: string, position: Vector3, facing: Vector3, width: number, parent: Instance): TextLabel {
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

export interface BuiltDistrict {
	readonly placement: Placement;
	readonly spawn: SpawnLocation;
	readonly nameSign: TextLabel;
}

export function buildWorld(): Array<BuiltDistrict> {
	const world = new Instance("Folder");
	world.Name = "Ironvale";
	for (const block of stripBlocks()) buildBlock(block, undefined, world);

	const built = PLACEMENTS.map((placement, index) => {
		const folder = new Instance("Folder");
		folder.Name = `District${index + 1}`;
		for (const block of DISTRICT_BLOCKS) buildBlock(block, placement, folder);

		const turn = placement.turned ? -1 : 1;
		const towardsEntrance = new Vector3(0, 0, turn);
		const towardsRoad = new Vector3(-turn, 0, 0);
		for (const sign of SIGNS) {
			const at = toWorld(placement, sign);
			const facing = sign.facing === "entrance" ? towardsEntrance : towardsRoad;
			buildSign(sign.text, new Vector3(at.x, sign.y, at.z), facing, 24, folder);
		}

		const nameAt = toWorld(placement, { x: -85, z: -13.8 });
		const nameSign = buildSign("Empty block", new Vector3(nameAt.x, 10, nameAt.z), towardsEntrance, 26, folder);

		const spawnAt = toWorld(placement, SPAWN);
		const spawn = new Instance("SpawnLocation");
		spawn.Name = "Spawn";
		spawn.Anchored = true;
		spawn.CanCollide = false;
		spawn.Transparency = 1;
		spawn.Duration = 0;
		spawn.Size = new Vector3(6, 1, 6);
		const spawnPosition = new Vector3(spawnAt.x, 0.5, spawnAt.z);
		// Face into the district.
		spawn.CFrame = CFrame.lookAt(spawnPosition, spawnPosition.sub(towardsEntrance));
		spawn.Parent = folder;

		folder.Parent = world;
		return { placement, spawn, nameSign };
	});
	world.Parent = game.GetService("Workspace");
	return built;
}
