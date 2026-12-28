/** The few things in Sal's dining room that change: papers, reflections, a glass and a bell. */

import { box, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { MIRROR } from "shared/jobs/seatLayout";

const M = Enum.Material;
const PAPER = Color3.fromRGB(246, 238, 214);
const INK = Color3.fromRGB(70, 62, 56);
const GLOW = Color3.fromRGB(255, 214, 120);
const BRASS = Color3.fromRGB(206, 164, 78);
const GLASS = Color3.fromRGB(190, 224, 232);

/** Folded on the table until it is opened up, large enough to read from every chair. */
export function buildPaper(at: Vector3, parent: Instance): Part {
	return box("FoldedPaper", new Vector3(2.4, 0.3, 1.6), at, { color: PAPER, material: M.Neon }, parent);
}

export function openPaper(folded: Part, text: string): void {
	const at = folded.Position;
	const parent = folded.Parent!;
	folded.Destroy();
	const card = box("Paper", new Vector3(5.6, 3.6, 0.2), at, { color: PAPER }, parent);
	const gui = new Instance("SurfaceGui");
	gui.Face = Enum.NormalId.Back;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 30;
	gui.LightInfluence = 0.1;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(0.9, 0.9);
	label.Position = UDim2.fromScale(0.05, 0.05);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamBold;
	label.TextScaled = true;
	label.TextColor3 = INK;
	label.Text = text;
	label.Parent = gui;
	gui.Parent = card;
	const halo = box(
		"PaperGlow",
		new Vector3(6.2, 4.2, 0.1),
		at.sub(new Vector3(0, 0, 0.12)),
		{ color: GLOW, material: M.Neon },
		parent,
	);
	halo.Transparency = 0.4;
}

/** What the mirror shows: someone's back, and a hand in the air. */
export function buildReflection(origin: Vector3, share: number, coat: Color3, hat: Color3, parent: Instance): void {
	const x = MIRROR.x[0] + (MIRROR.x[1] - MIRROR.x[0]) * share;
	const at = (dx: number, y: number) => origin.add(new Vector3(x + dx, MIRROR.y[0] + y, MIRROR.z + 0.12));
	const look = { color: coat, material: M.SmoothPlastic };
	box("Reflection", new Vector3(3.4, 3.8, 0.14), at(0, 2), look, parent);
	box("Reflection", new Vector3(1.8, 1.8, 0.14), at(0, 4.8), { color: Color3.fromRGB(214, 164, 124) }, parent);
	box("Reflection", new Vector3(2.6, 0.7, 0.16), at(0, 5.9), { color: hat }, parent);
	const arm = new CFrame(at(2.2, 4.6)).mul(CFrame.Angles(0, 0, math.rad(-18)));
	box("Reflection", new Vector3(0.9, 3.8, 0.16), arm, look, parent);
	box("Reflection", new Vector3(1.2, 1.2, 0.18), at(2.8, 6.9), { color: GLOW, material: M.Neon }, parent);
}

/** A tall glass with a spoon in it, on a stand of its own. */
export function buildGlass(at: Vector3, parent: Instance): Model {
	const y = (height: number, dx = 0) => at.add(new Vector3(dx, height, 0));
	const stand = box("GlassStand", new Vector3(1.4, 3.2, 1.4), y(1.6), {
		color: BRASS,
		material: M.Metal,
		solid: true,
	});
	const top = box("GlassTop", new Vector3(2.4, 0.3, 2.4), y(3.3), { color: BRASS, material: M.Metal });
	const glass = box("Glass", new Vector3(1.7, 1, 1), y(4.3), { color: GLASS, material: M.Neon });
	glass.Shape = Enum.PartType.Cylinder;
	glass.CFrame = new CFrame(y(4.3)).mul(CFrame.Angles(0, 0, math.rad(90)));
	const spoon = box(
		"Spoon",
		new Vector3(0.2, 2.6, 0.2),
		new CFrame(y(5, 0.3)).mul(CFrame.Angles(0, 0, math.rad(-16))),
		{
			color: PAPER,
			material: M.Metal,
		},
	);
	return group("ToastGlass", [stand, top, glass, spoon], parent);
}

export function shineGlass(model: Model, on: boolean): void {
	const glass = model.FindFirstChild("Glass") as Part | undefined;
	if (glass !== undefined) glass.Color = on ? GLOW : GLASS;
}

/** The evening's paper on the wall: a heading and a line for every hour. */
export function buildNews(at: Vector3, heading: string, lines: ReadonlyArray<string>, parent: Instance): void {
	const south = new Vector3(0, 0, 1);
	const height = 2.6;
	box("NewsBack", new Vector3(15.8, height * 4 + 1, 0.3), at.sub(new Vector3(0, 0, 0.4)), { color: PAPER }, parent);
	[heading, ...lines].forEach((text, i) => {
		const spot = at.add(new Vector3(0, height * (1.5 - i), 0));
		const label = buildSign(text, spot, south, 15, parent);
		const board = label.Parent!.Parent as Part;
		board.Size = new Vector3(15, height - 0.3, 0.4);
	});
}

/** Rings, and everyone comes in. */
export function buildDoorbell(at: Vector3, parent: Instance): Model {
	const y = (height: number) => at.add(new Vector3(0, height, 0));
	const post = box("Post", new Vector3(0.8, 3.6, 0.8), y(1.8), { color: BRASS, material: M.Metal, solid: true });
	const bell = box("Bell", new Vector3(2, 1.6, 2), y(4.4), { color: GLOW, material: M.Neon });
	const model = group("DoorBell", [post, bell], parent);
	buildSign("LET THEM IN", y(7.2), new Vector3(0, 0, 1), 9, model);
	return model;
}

export function quietBell(model: Model): void {
	const bell = model.FindFirstChild("Bell") as Part | undefined;
	if (bell !== undefined) bell.Color = BRASS;
}
