/** The family's quiet corner: a stone for everyone lost, and a candle for anyone who can still come back. */

import { Memorial, Recruit } from "shared/family/familyTypes";
import { stonesInOrder } from "shared/family/home/farewell";
import { rankOf } from "shared/family/familyRules";
import { Placement, toWorld } from "shared/world/worldMap";

const COLUMNS = 5;
const ROWS = 5;
const SPACING = 6;
/** Kept clear of the garden's benches and trees. */
const FIRST = { x: 103, z: -98 };
const STONE = Color3.fromRGB(150, 148, 142);

function block(
	name: string,
	size: Vector3,
	at: CFrame,
	color: Color3,
	material: Enum.Material,
	parent: Instance,
): Part {
	const part = new Instance("Part");
	part.Name = name;
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.Size = size;
	part.CFrame = at;
	part.Color = color;
	part.Material = material;
	part.Parent = parent;
	return part;
}

function engrave(face: Part, text: string): void {
	const gui = new Instance("SurfaceGui");
	gui.Face = Enum.NormalId.Front;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 40;
	gui.MaxDistance = 60;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(0.9, 0.8);
	label.Position = UDim2.fromScale(0.05, 0.08);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamMedium;
	label.TextScaled = true;
	label.TextColor3 = Color3.fromRGB(44, 42, 40);
	label.Text = text;
	label.Parent = gui;
	gui.Parent = face;
}

export function buildGraveyard(
	placement: Placement,
	graves: ReadonlyArray<Memorial>,
	fallen: ReadonlyArray<Recruit>,
): Folder {
	const folder = new Instance("Folder");
	folder.Name = "Graves";
	const facing = new Vector3(0, 0, 1);
	const plot = (index: number): Vector3 => {
		const spot = {
			x: FIRST.x + (index % COLUMNS) * SPACING,
			z: FIRST.z - math.floor(index / COLUMNS) * SPACING,
		};
		const at = toWorld(placement, spot);
		return new Vector3(at.x, 0, at.z);
	};
	let index = 0;
	for (const recruit of fallen) {
		const base = plot(index);
		index += 1;
		block(
			"Candle",
			new Vector3(0.5, 1.2, 0.5),
			new CFrame(base.add(new Vector3(0, 0.7, 0))),
			Color3.fromRGB(240, 230, 208),
			Enum.Material.SmoothPlastic,
			folder,
		);
		const flame = block(
			"Flame",
			new Vector3(0.25, 0.45, 0.25),
			new CFrame(base.add(new Vector3(0, 1.55, 0))),
			Color3.fromRGB(255, 190, 90),
			Enum.Material.Neon,
			folder,
		);
		const glow = new Instance("PointLight");
		glow.Color = Color3.fromRGB(255, 180, 90);
		glow.Range = 9;
		glow.Parent = flame;
		const card = block(
			"Card",
			new Vector3(2.4, 1.2, 0.15),
			CFrame.lookAt(base.add(new Vector3(1.8, 0.8, 0)), base.add(new Vector3(1.8, 0.8, 0)).add(facing)),
			Color3.fromRGB(228, 220, 200),
			Enum.Material.SmoothPlastic,
			folder,
		);
		engrave(card, `For ${recruit.name}`);
	}
	// The stones the Boss chose stand along the path, then the newest. The register keeps every one of them.
	const room = COLUMNS * ROWS - index;
	const shown = stonesInOrder(graves).filter((_, i) => i < room);
	for (const grave of shown) {
		const base = plot(index);
		index += 1;
		const centre = base.add(new Vector3(0, 1.8, 0));
		const stone = block(
			"Headstone",
			new Vector3(3, 3.6, 0.7),
			CFrame.lookAt(centre, centre.add(facing)),
			STONE,
			Enum.Material.Slate,
			folder,
		);
		engrave(stone, `${grave.name}\n${rankOf(grave.level)}`);
		block(
			"Plinth",
			new Vector3(3.6, 0.4, 1.4),
			new CFrame(base.add(new Vector3(0, 0.2, 0))),
			STONE,
			Enum.Material.Slate,
			folder,
		);
		if (grave.keepsake === undefined) continue;
		const left = block(
			"Keepsake",
			new Vector3(1.3, 0.5, 0.5),
			CFrame.lookAt(base.add(new Vector3(0, 0.65, 0.95)), base.add(new Vector3(0, 0.65, 0.95)).add(facing)),
			Color3.fromRGB(196, 158, 84),
			Enum.Material.SmoothPlastic,
			folder,
		);
		engrave(left, grave.keepsake);
	}
	return folder;
}
