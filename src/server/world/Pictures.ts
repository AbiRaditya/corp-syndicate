/**
 * What people's goals have left on the wall: a faded photograph, a sheet of
 * paper or some small thing in a frame, with a brass plate under it.
 */

type Motif = "people" | "paper" | "thing";
const WALNUT = Color3.fromRGB(70, 46, 32);
const MAT = Color3.fromRGB(196, 184, 156);
const SEPIA = Color3.fromRGB(150, 124, 92);
const SHADE = Color3.fromRGB(66, 50, 38);
const FELT = Color3.fromRGB(44, 58, 52);
const BRASS = Color3.fromRGB(150, 118, 62);
const INK = Color3.fromRGB(56, 44, 36);

const PEOPLE = ["photo", "portrait", "regulars", "family"];
const PAPER = ["map", "sign", "stub", "list", "menu", "page", "sheet", "card", "poster", "name"];

function motifOf(text: string): Motif {
	const has = (words: ReadonlyArray<string>) => words.some((word) => text.find(word, 1, true)[0] !== undefined);
	return has(PEOPLE) ? "people" : has(PAPER) ? "paper" : "thing";
}

function block(size: Vector3, at: CFrame, color: Color3, material: Enum.Material, parent: Instance): Part {
	const part = new Instance("Part");
	part.Name = "Mark";
	part.Anchored = true;
	part.CanCollide = false;
	part.CastShadow = false;
	part.Size = size;
	part.CFrame = at;
	part.Color = color;
	part.Material = material;
	part.Parent = parent;
	return part;
}

function shape(parent: Instance, at: UDim2, size: UDim2, color: Color3, soft = 0): Frame {
	const frame = new Instance("Frame");
	frame.AnchorPoint = new Vector2(0.5, 0.5);
	frame.Position = at;
	frame.Size = size;
	frame.BackgroundColor3 = color;
	frame.BorderSizePixel = 0;
	if (soft > 0) {
		const corner = new Instance("UICorner");
		corner.CornerRadius = new UDim(soft, 0);
		corner.Parent = frame;
	}
	frame.Parent = parent;
	return frame;
}

/** A few of them in a row, too faded to make out who is who. */
function group(paper: Frame, seed: number): void {
	const many = 3 + (seed % 3);
	shape(paper, UDim2.fromScale(0.5, 0.88), UDim2.fromScale(1, 0.24), SEPIA.Lerp(SHADE, 0.45));
	for (let i = 0; i < many; i++) {
		const x = 0.5 + (i - (many - 1) / 2) * 0.17;
		const tall = 0.42 + ((seed + i * 7) % 5) * 0.025;
		const color = SEPIA.Lerp(SHADE, 0.6 + ((seed + i) % 3) * 0.13);
		shape(paper, UDim2.fromScale(x, 1 - tall / 2), UDim2.fromScale(0.15, tall), color, 0.3);
		shape(paper, UDim2.fromScale(x, 1 - tall - 0.07), UDim2.fromScale(0.085, 0.15), color, 0.5);
	}
}

function lines(paper: Frame, seed: number): void {
	shape(paper, UDim2.fromScale(0.5, 0.16), UDim2.fromScale(0.5, 0.07), INK);
	for (let i = 0; i < 6; i++) {
		const wide = 0.5 + ((seed + i * 3) % 4) * 0.08;
		shape(
			paper,
			UDim2.fromScale(0.12 + wide / 2, 0.32 + i * 0.105),
			UDim2.fromScale(wide, 0.028),
			INK.Lerp(MAT, 0.35),
		);
	}
}

/** Whatever it was, it hangs from a nail on a piece of felt. */
function thing(felt: Frame): void {
	shape(felt, UDim2.fromScale(0.5, 0.2), UDim2.fromScale(0.03, 0.05), BRASS, 0.5);
	shape(felt, UDim2.fromScale(0.5, 0.34), UDim2.fromScale(0.012, 0.26), BRASS.Lerp(SHADE, 0.4));
	shape(felt, UDim2.fromScale(0.5, 0.6), UDim2.fromScale(0.25, 0.36), BRASS.Lerp(SHADE, 0.25), 0.5);
	shape(felt, UDim2.fromScale(0.5, 0.6), UDim2.fromScale(0.17, 0.245), BRASS, 0.5);
}

function face(part: BasePart, pixels: number): SurfaceGui {
	const gui = new Instance("SurfaceGui");
	gui.Face = Enum.NormalId.Front;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = pixels;
	gui.LightInfluence = 1;
	gui.MaxDistance = 60;
	gui.Parent = part;
	return gui;
}

/** On a wall that looks this way. */
export function hangPicture(at: Vector3, way: Vector3, text: string, name: string, parent: Instance): void {
	const facing = CFrame.lookAt(at, at.add(way));
	block(new Vector3(3, 2.3, 0.2), facing, WALNUT, Enum.Material.Wood, parent);
	const mat = block(new Vector3(2.7, 2, 0.06), facing.mul(new CFrame(0, 0, -0.1)), MAT, Enum.Material.Fabric, parent);
	const motif = motifOf(text);
	const seed = text.size() + name.size() * 3;
	const gui = face(mat, 60);
	const color = motif === "people" ? SEPIA : motif === "paper" ? MAT.Lerp(SEPIA, 0.25) : FELT;
	const size = motif === "paper" ? UDim2.fromScale(0.62, 0.86) : UDim2.fromScale(0.84, 0.8);
	const picture = shape(gui, UDim2.fromScale(0.5, 0.5), size, color);
	picture.ClipsDescendants = true;
	if (motif === "people") group(picture, seed);
	else if (motif === "paper") lines(picture, seed);
	else thing(picture);
	const plate = block(
		new Vector3(1.7, 0.34, 0.08),
		facing.mul(new CFrame(0, -1.4, -0.04)),
		BRASS,
		Enum.Material.Metal,
		parent,
	);
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(0.94, 0.9);
	label.Position = UDim2.fromScale(0.03, 0.05);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.Garamond;
	label.TextColor3 = Color3.fromRGB(32, 24, 18);
	label.TextScaled = true;
	label.Text = name;
	label.Parent = face(plate, 90);
}
