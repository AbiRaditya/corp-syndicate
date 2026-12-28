/** Builds Sal's diner from its layout, and the few things in it that move. */

import { POCKET_COLORS } from "server/jobs/tuesday/actor";
import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import { COUNTER_TOP, DINER_BLOCKS, DINER_TRIM, UNSEEN } from "shared/jobs/dinerLayout";
import { Pocket } from "shared/jobs/sting";
import { Paint, Piece, Side } from "shared/world/dressingLayout";
import { Placement } from "shared/world/worldMap";

const Workspace = game.GetService("Workspace");
const M = Enum.Material;

interface Finish {
	readonly color: Color3;
	readonly material: Enum.Material;
	readonly transparency?: number;
}

function finish(r: number, g: number, b: number, material: Enum.Material, transparency?: number): Finish {
	return { color: Color3.fromRGB(r, g, b), material, transparency };
}

const PLASTER = finish(206, 200, 184, M.Plaster);
const CHERRY = finish(150, 44, 46, M.SmoothPlastic);
const STEEL = finish(128, 134, 142, M.Metal);
/** The solid parts, by name. Anything missing keeps the greybox look. */
const SOLID: Partial<Record<string, Finish>> = {
	DinerFront: PLASTER,
	DinerWest: PLASTER,
	DinerEast: PLASTER,
	DinerBack: PLASTER,
	DinerGlass: finish(150, 176, 190, M.Glass, 0.75),
	DinerDoor: CHERRY,
	KitchenWest: finish(158, 124, 96, M.Brick),
	KitchenRear: finish(158, 124, 96, M.Brick),
	AlleyWest: finish(112, 58, 60, M.Brick),
	AlleyNorth: finish(104, 88, 86, M.Brick),
	AlleySouth: finish(112, 58, 60, M.Brick),
	Counter: finish(74, 128, 122, M.Metal),
	BoothTable: STEEL,
	WallTable: STEEL,
	BoothSeat: CHERRY,
	BoothBack: CHERRY,
	WallSeat: CHERRY,
	Jukebox: finish(82, 54, 38, M.WoodPlanks),
	BackBar: finish(38, 78, 78, M.Metal),
	Range: STEEL,
	Island: STEEL,
	Dumpster: finish(38, 78, 78, M.Metal),
	AlleyCrates: finish(166, 122, 76, M.WoodPlanks),
};
const TRIM: Partial<Record<Paint, Finish>> = {
	asphalt: finish(124, 124, 136, M.Asphalt),
	concrete: finish(158, 154, 148, M.Concrete),
	concreteDark: finish(98, 96, 98, M.Concrete),
	brickWine: finish(112, 58, 60, M.Brick),
	brickSoot: finish(104, 88, 86, M.Brick),
	trim: finish(74, 70, 74, M.Concrete),
	steel: STEEL,
	iron: finish(48, 48, 54, M.Metal),
	black: finish(26, 25, 28, M.SmoothPlastic),
	teal: finish(74, 128, 122, M.Metal),
	tealDark: finish(58, 98, 98, M.SmoothPlastic),
	toolRed: finish(160, 48, 44, M.SmoothPlastic),
	ivory: finish(232, 224, 204, M.SmoothPlastic),
	gold: finish(206, 164, 78, M.Metal),
	wood: finish(134, 88, 54, M.WoodPlanks),
	woodDark: finish(82, 54, 38, M.WoodPlanks),
	crate: finish(166, 122, 76, M.WoodPlanks),
	roadYellow: finish(218, 168, 62, M.SmoothPlastic),
	glassDark: finish(34, 42, 54, M.SmoothPlastic),
	litWarm: finish(152, 106, 66, M.Neon),
	litCool: finish(108, 136, 144, M.Neon),
	litDim: finish(134, 100, 64, M.Neon),
	neonAmber: finish(156, 102, 52, M.Neon),
	neonTeal: finish(60, 190, 178, M.Neon),
};
const WARM = Color3.fromRGB(255, 206, 150);
const COOL = Color3.fromRGB(214, 230, 236);
const FACES: Record<Side, Enum.NormalId> = {
	N: Enum.NormalId.Front,
	S: Enum.NormalId.Back,
	E: Enum.NormalId.Right,
	W: Enum.NormalId.Left,
};

function applyFinish(part: BasePart, { color, material, transparency }: Finish): void {
	part.Color = color;
	part.Material = material;
	part.Transparency = transparency ?? 0;
}

function buildPiece(piece: Piece, { originX, originZ }: Placement, parent: Instance): void {
	const size = new Vector3(piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0);
	const upright = piece.shape === "tubeY";
	const middle = new CFrame(
		originX + (piece.x0 + piece.x1) / 2,
		(piece.y0 + piece.y1) / 2,
		originZ + (piece.z0 + piece.z1) / 2,
	);
	const look = TRIM[piece.paint] ?? PLASTER;
	const part = box(
		piece.name,
		upright ? new Vector3(size.Y, size.X, size.Z) : size,
		upright ? middle.mul(CFrame.Angles(0, 0, math.rad(90))) : middle,
		look,
		parent,
	);
	if (upright) part.Shape = Enum.PartType.Cylinder;
	part.CastShadow = false;
	if (piece.light !== undefined) {
		const light = new Instance("PointLight");
		light.Range = piece.light.range;
		light.Brightness = piece.light.brightness;
		light.Color = piece.paint === "litCool" ? COOL : WARM;
		light.Shadows = false;
		light.Parent = part;
	}
	if (piece.lettering === undefined) return;
	const gui = new Instance("SurfaceGui");
	gui.Face = FACES[piece.lettering.side];
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
	gui.PixelsPerStud = 20;
	gui.LightInfluence = 0.2;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(0.92, 0.8);
	label.Position = UDim2.fromScale(0.04, 0.1);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamBold;
	label.TextScaled = true;
	label.TextColor3 = (TRIM[piece.lettering.color ?? "ivory"] ?? PLASTER).color;
	label.Text = piece.lettering.text;
	label.Parent = gui;
	gui.Parent = part;
}

export function buildDiner(placement: Placement): Folder {
	const folder = new Instance("Folder");
	folder.Name = "Diner";
	for (const block of DINER_BLOCKS) {
		const part = buildBlock(block, placement, folder);
		const look = SOLID[block.name];
		if (look !== undefined) applyFinish(part, look);
		if (!UNSEEN.includes(block.name)) continue;
		part.Transparency = 1;
		part.CastShadow = false;
	}
	for (const piece of DINER_TRIM) buildPiece(piece, placement, folder);
	folder.Parent = Workspace;
	return folder;
}

// ── Things that move ───────────────────────────────────────────────────────

const PAPER = Color3.fromRGB(246, 238, 214);
const INK = Color3.fromRGB(96, 88, 80);
const GLOW = Color3.fromRGB(255, 214, 120);
const LIT = Color3.fromRGB(255, 196, 64);
const UNLIT = Color3.fromRGB(96, 78, 52);
const BRASS = Color3.fromRGB(206, 164, 78);

/** Half a receipt: torn down one side, with its stamp by the tear. Round and orange, or square and blue. */
export function buildReceipt(stamp: Pocket, height: number, at: Vector3, glows: boolean, parent: Instance): Model {
	const unit = height / 4;
	const put = (
		name: string,
		size: Vector3,
		x: number,
		y: number,
		color: Color3,
		turn = 0,
		material: Enum.Material = M.SmoothPlastic,
	) =>
		box(
			name,
			size.mul(unit),
			new CFrame(at.add(new Vector3(x, y, 0).mul(unit))).mul(CFrame.Angles(0, 0, math.rad(turn))),
			{ color, material },
		);
	const parts = [put("Paper", new Vector3(3, 4, 0.16), 0, 0, PAPER)];
	for (let i = 0; i < 4; i++) parts.push(put("Tear", new Vector3(0.7, 0.7, 0.15), 1.5, 1.5 - i, PAPER, 45));
	for (const y of [1.5, 1.1, -1.5]) parts.push(put("Print", new Vector3(1.8, 0.16, 0.24), -0.4, y, INK));
	const mark = put("Stamp", new Vector3(1.7, 1.7, 0.3), 0.3, -0.2, POCKET_COLORS[stamp]);
	if (stamp === "orange") {
		mark.Shape = Enum.PartType.Cylinder;
		mark.Size = new Vector3(0.3, 1.7, 1.7).mul(unit);
		mark.CFrame = mark.CFrame.mul(CFrame.Angles(0, math.rad(90), 0));
	}
	parts.push(mark);
	if (glows) {
		const halo = put("Glow", new Vector3(4.2, 5, 0.08), 0.2, 0, GLOW, 0, M.Neon);
		halo.Transparency = 0.45;
		const light = new Instance("PointLight");
		light.Color = GLOW;
		light.Range = 12;
		light.Brightness = 1.6;
		light.Shadows = false;
		light.Parent = halo;
		parts.push(halo);
	}
	return group("Receipt", parts, parent);
}

const TOWARDS_STAFF = new Vector3(0, 0, -1);

/** On the counter, its drawer towards the staff. */
export function buildTill(at: Vector3, parent: Instance): Model {
	const on = (x: number, y: number, z: number) => at.add(new Vector3(x, COUNTER_TOP + 0.2 + y, z));
	const body = box("Till", new Vector3(3, 1.8, 2), on(0, 0.9, 0), { color: BRASS, material: M.Metal });
	const drawer = box("Drawer", new Vector3(2.6, 0.6, 1.8), on(0, 0.4, -0.15), { color: PAPER });
	const lamp = box("Lamp", new Vector3(2, 0.7, 0.8), on(0, 2.15, 0), { color: UNLIT, material: M.Neon });
	const till = group("Till", [body, drawer, lamp], parent);
	buildSign("RING THE TILL", at.add(new Vector3(0, 10.2, 0)), TOWARDS_STAFF, 9, till);
	return till;
}

export function ringTill(till: Model): void {
	const drawer = till.FindFirstChild("Drawer") as Part | undefined;
	if (drawer !== undefined) drawer.CFrame = drawer.CFrame.add(new Vector3(0, 0, -1.7));
	light(till);
}

/** A brass bell on a stand. It tells Sal to shout. */
export function buildBell(at: Vector3, parent: Instance): Model {
	const on = (x: number, y: number) => at.add(new Vector3(x, COUNTER_TOP + 0.2 + y, 0));
	const post = box("Post", new Vector3(0.3, 2.8, 0.3), on(0, 1.4), { color: INK, material: M.Metal });
	const arm = box("Arm", new Vector3(1.6, 0.25, 0.3), on(0.7, 2.7), { color: INK, material: M.Metal });
	const bell = box("Bell", new Vector3(1.3, 1.2, 1.3), on(1.3, 2), { color: BRASS, material: M.Metal });
	const lamp = box("Lamp", new Vector3(0.8, 0.7, 0.8), on(0, 3.1), { color: UNLIT, material: M.Neon });
	const model = group("Bell", [post, arm, bell, lamp], parent);
	buildSign("BOSS OUTSIDE!", at.add(new Vector3(0, 10.2, 0)), TOWARDS_STAFF, 9, model);
	return model;
}

export function pullBell(model: Model): void {
	const bell = model.FindFirstChild("Bell") as Part | undefined;
	if (bell !== undefined) bell.CFrame = bell.CFrame.mul(CFrame.Angles(0, 0, math.rad(28)));
	light(model);
}

function light(model: Model): void {
	const lamp = model.FindFirstChild("Lamp") as Part | undefined;
	if (lamp !== undefined) lamp.Color = LIT;
}

/** The Boss's own car, ready to pull up. It drives the way its unseen middle faces. */
export function buildOwnCar(at: Vector3, color: Color3, parent: Instance): Model {
	const car = drawCar(new CFrame(at).mul(CFrame.Angles(0, math.rad(180), 0)), color);
	const middle = box("CarMiddle", Vector3.one, at, { color: INK }, car);
	middle.Transparency = 1;
	car.PrimaryPart = middle;
	car.Parent = parent;
	return car;
}
