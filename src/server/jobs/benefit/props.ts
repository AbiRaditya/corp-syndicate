/** Builds benefit night from its layout: the yard, the people in it, and the few things that move. */

import { BOX_COLOR, BOX_SIZE } from "server/jobs/benefit/box";
import { buildPlace, buildSolid, letter, PlaceMap } from "server/jobs/scenery";
import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	CAR_AT,
	CHUTE,
	CHUTE_END,
	CHUTE_MOUTH,
	crowdWall,
	CROWD_CALLS,
	crush,
	Fan,
	FANS,
	HALL_BLOCKS,
	HALL_PAINTS,
	HALL_SEE_THROUGH,
	HALL_TRIM,
	HALL_UNSEEN,
	PEDESTAL_TOP,
	PEDESTAL_WIDTH,
	PURSE_BLOCKS,
	Section,
	TOWARDS,
	Way,
} from "shared/jobs/benefitLayout";
import { Side } from "shared/world/dressingLayout";
import { Placement } from "shared/world/worldMap";

const M = Enum.Material;
const STEEL = Color3.fromRGB(128, 134, 142);
const IRON = Color3.fromRGB(48, 48, 54);
const IVORY = Color3.fromRGB(232, 224, 204);
const WOOD = Color3.fromRGB(134, 88, 54);
const RED = Color3.fromRGB(200, 44, 44);
const GO = Color3.fromRGB(96, 220, 120);
const STOP = Color3.fromRGB(255, 64, 56);
const UNLIT = Color3.fromRGB(92, 76, 56);
const LIT = Color3.fromRGB(255, 196, 64);
const RIVAL_PAINT = Color3.fromRGB(44, 70, 116);

const YARD: PlaceMap = {
	name: "Benefit",
	blocks: HALL_BLOCKS,
	paints: HALL_PAINTS,
	unseen: HALL_UNSEEN,
	seeThrough: HALL_SEE_THROUGH,
	pieces: HALL_TRIM,
};

export type Call = "ring" | "purse" | "corner";

export function buildYard(placement: Placement, call: Call): Folder {
	const map = call === "purse" ? { ...YARD, blocks: [...HALL_BLOCKS, ...PURSE_BLOCKS] } : YARD;
	const folder = buildPlace(map, placement);
	const at = new CFrame(placement.originX + CAR_AT.x, 0.1, placement.originZ + CAR_AT.z);
	drawCar(at.mul(CFrame.Angles(0, math.rad(180), 0)), RIVAL_PAINT).Parent = folder;
	return folder;
}

// ── People who only watch ──────────────────────────────────────────────────

const COATS: ReadonlyArray<Color3> = [
	Color3.fromRGB(176, 72, 58),
	Color3.fromRGB(70, 98, 130),
	Color3.fromRGB(196, 160, 96),
	Color3.fromRGB(92, 116, 82),
	Color3.fromRGB(132, 86, 120),
	Color3.fromRGB(206, 196, 172),
	Color3.fromRGB(88, 82, 88),
];
const SKINS: ReadonlyArray<Color3> = [
	Color3.fromRGB(236, 196, 160),
	Color3.fromRGB(186, 134, 98),
	Color3.fromRGB(122, 84, 62),
	Color3.fromRGB(214, 164, 124),
];
const TURNS: Record<Side, number> = { N: 0, S: 180, W: 90, E: -90 };

/** A block of simple figures that moves as one. They are far away, and there are many of them. */
export function buildFans(section: Section, middle: Vector3, parent: Instance): Model {
	const root = box("Middle", Vector3.one, middle, { color: IRON });
	root.Transparency = 1;
	const parts: Array<BasePart> = [root];
	FANS[section].forEach((fan: Fan, i) => {
		const feet = new CFrame(middle.add(new Vector3(fan.x, fan.y, fan.z))).mul(
			CFrame.Angles(0, math.rad(TURNS[fan.facing]), 0),
		);
		const tall = 3 + ((i * 7) % 4) * 0.2;
		const coat = { color: COATS[(i * 5 + section.size()) % COATS.size()] };
		parts.push(box("Fan", new Vector3(1.9, tall, 1.1), feet.mul(new CFrame(0, tall / 2, 0)), coat));
		const head = { color: SKINS[(i * 3) % SKINS.size()] };
		const face = box("FanHead", Vector3.one.mul(1.35), feet.mul(new CFrame(0, tall + 0.65, 0)), head);
		face.Shape = Enum.PartType.Ball;
		parts.push(face);
	});
	for (const part of parts) part.CastShadow = false;
	return group("Fans", parts, parent);
}

// ── The box and its stand ──────────────────────────────────────────────────

export function buildPedestal(at: Vector3, parent: Instance): void {
	const width = PEDESTAL_WIDTH;
	const y = (height: number) => at.add(new Vector3(0, height, 0));
	box(
		"Pedestal",
		new Vector3(width, PEDESTAL_TOP - 0.3, width),
		y(PEDESTAL_TOP / 2 - 0.15),
		{ color: IVORY },
		parent,
	);
	const top = new Vector3(width + 0.9, 0.3, width + 0.9);
	box("PedestalTop", top, y(PEDESTAL_TOP - 0.15), { color: BOX_COLOR, material: M.Metal }, parent);
}

/** The same box while nobody holds it: sliding, bouncing or standing on a trolley. */
export function buildBoxProp(at: Vector3, parent: Instance): Part {
	return box("CashboxProp", BOX_SIZE, at, { color: BOX_COLOR, material: M.Metal }, parent);
}

// ── The chute ──────────────────────────────────────────────────────────────

/** Lifted towards the cashier, so it never hides the hole. */
const OPEN = CFrame.Angles(math.rad(100), 0, 0);

/** Over the corner post: a funnel with a lid, and a trough down to the cashier. */
export function buildChute(origin: Vector3, works: boolean, parent: Instance): Model {
	const mouth = origin.add(CHUTE_MOUTH);
	const foot = origin.add(CHUTE_END);
	const down = foot.sub(mouth);
	const flat = new Vector3(down.X, 0, down.Z);
	// Its open side looks back into the ring.
	const frame = CFrame.lookAt(mouth, mouth.sub(flat));
	const funnel = box("Funnel", new Vector3(4.6, 1.6, 4.6), frame, { color: STEEL, material: M.Metal });
	const hole = box("Hole", new Vector3(3.6, 0.1, 3.6), frame.mul(new CFrame(0, 0.82, 0)), { color: IRON });
	const trough = box(
		"Trough",
		new Vector3(3.2, 0.5, down.Magnitude),
		CFrame.lookAt(mouth.add(foot).div(2), foot).mul(new CFrame(0, -0.6, 0)),
		{ color: STEEL, material: M.Metal },
	);
	const lid = box("Lid", new Vector3(4.6, 0.4, 4.6), frame, { color: STOP, material: M.SmoothPlastic });
	const lamp = box("Lamp", new Vector3(3.4, 1.3, 1.3), frame.mul(new CFrame(0, 7.4, 1.8)), {
		color: STOP,
		material: M.Neon,
	});
	const pole = box("Pole", new Vector3(0.5, 7, 0.5), frame.mul(new CFrame(0, 4, 2.2)), { color: IRON });
	const model = group("Chute", [funnel, hole, trough, lid, lamp, pole], parent);
	buildSign(works ? "CHUTE" : "CLOSED", frame.mul(new CFrame(0, 5, 1.6)).Position, frame.LookVector, 8, model);
	const ring = origin.add(new Vector3(CHUTE.x, 0.34, CHUTE.z));
	if (works) {
		const mat = box("ChuteMat", new Vector3(6, 0.1, 6), ring, { color: GO, material: M.Neon }, model);
		mat.Transparency = 0.35;
	}
	setLid(model, false);
	return model;
}

export function setLid(chute: Model, open: boolean): void {
	const find = (name: string) => chute.FindFirstChild(name) as Part | undefined;
	const [funnel, lid, lamp, mat] = [find("Funnel"), find("Lid"), find("Lamp"), find("ChuteMat")];
	if (funnel === undefined || lid === undefined || lamp === undefined) return;
	// It turns about its far edge.
	const hinge = funnel.CFrame.mul(new CFrame(0, 1, 2.3));
	lid.CFrame = hinge.mul(open ? OPEN : new CFrame()).mul(new CFrame(0, 0, -2.3));
	const color = open ? GO : STOP;
	lid.Color = color;
	lamp.Color = color;
	if (mat !== undefined) mat.Color = color;
}

// ── The bell ───────────────────────────────────────────────────────────────

export function buildBell(at: Vector3, parent: Instance): Model {
	const y = (height: number) => at.add(new Vector3(0, height, 0));
	const post = box("Post", new Vector3(0.6, 7, 0.6), y(3.5), { color: IRON });
	const bell = box("Bell", new Vector3(0.7, 2.6, 2.6), y(7.6), { color: BOX_COLOR, material: M.Metal });
	bell.Shape = Enum.PartType.Cylinder;
	bell.CFrame = new CFrame(y(7.6)).mul(CFrame.Angles(0, math.rad(90), 0));
	const lamp = box("Lamp", new Vector3(3, 0.7, 0.7), y(9.4), { color: UNLIT, material: M.Neon });
	return group("Bell", [post, bell, lamp], parent);
}

export function lightBell(bell: Model, on: boolean): void {
	const lamp = bell.FindFirstChild("Lamp") as Part | undefined;
	if (lamp !== undefined) lamp.Color = on ? LIT : UNLIT;
}

// ── The fake purse ─────────────────────────────────────────────────────────

/** A trolley with a box on it. Only from this side can you see the ribbon on the real one. */
export function buildTrolley(at: Vector3, real: boolean, parent: Instance): Model {
	const put = (name: string, size: Vector3, offset: Vector3, color: Color3, material?: Enum.Material) =>
		box(name, size, at.add(offset), { color, material });
	const root = put("TrolleyRoot", Vector3.one, Vector3.zero, IRON);
	root.Transparency = 1;
	const y = PEDESTAL_TOP;
	const parts = [
		root,
		put("TrolleyTop", new Vector3(5, 0.4, 3.4), new Vector3(0, y - 0.2, 0), WOOD, M.WoodPlanks),
		put("TrolleyShelf", new Vector3(4.6, 0.3, 3), new Vector3(0, 0.9, 0), WOOD, M.WoodPlanks),
		put("TrolleyLeg", new Vector3(0.4, y - 0.4, 3), new Vector3(-2.2, y / 2, 0), IRON),
		put("TrolleyLeg", new Vector3(0.4, y - 0.4, 3), new Vector3(2.2, y / 2, 0), IRON),
		put("TrolleyBox", BOX_SIZE, new Vector3(0, y + BOX_SIZE.Y / 2, 0), BOX_COLOR, M.Metal),
	];
	if (real) {
		parts.push(put("Ribbon", new Vector3(0.6, 1.9, 0.2), new Vector3(0, y + 0.9, 0.86), RED, M.Neon));
		parts.push(put("Ribbon", new Vector3(1.8, 0.6, 0.3), new Vector3(0, y + 1.5, 1.1), RED, M.Neon));
		parts.push(put("RibbonTail", new Vector3(1.6, 1.7, 0.12), new Vector3(0, y - 1.1, 1.8), RED, M.Fabric));
	}
	return group("Trolley", parts, parent);
}

/** Everything but the trolley, once the box on it has become something to carry. */
export function emptyTrolley(trolley: Model): void {
	trolley.FindFirstChild("TrolleyBox")?.Destroy();
	for (const part of trolley.GetChildren()) if (part.Name === "Ribbon") part.Destroy();
}

/** Lid up, and money in the light: real all the way down, or one row of it over old handbills. */
export function openTrolley(trolley: Model, open: boolean): void {
	trolley.FindFirstChild("Shine")?.Destroy();
	const chest = trolley.FindFirstChild("TrolleyBox") as Part | undefined;
	if (!open || chest === undefined) return;
	const shine = new Instance("Model");
	shine.Name = "Shine";
	const lid = chest.CFrame.mul(new CFrame(0, 1.5, 0.9)).mul(CFrame.Angles(math.rad(20), 0, 0));
	box("OpenLid", new Vector3(2.4, 1.6, 0.2), lid, { color: BOX_COLOR, material: M.Metal }, shine);
	const notes = box(
		"Notes",
		new Vector3(2, 0.5, 1.2),
		chest.CFrame.mul(new CFrame(0, 1.1, 0)),
		{ color: GO, material: M.Neon },
		shine,
	);
	const light = new Instance("PointLight");
	light.Color = Color3.fromRGB(170, 255, 160);
	light.Range = 16;
	light.Brightness = 2;
	light.Shadows = false;
	light.Parent = notes;
	shine.Parent = trolley;
}

// ── Corner team ────────────────────────────────────────────────────────────

/** A megaphone on a post. An arrow says which aisle it is for. */
export function buildCall(way: Way, origin: Vector3, parent: Instance): Model {
	const { x, z } = CROWD_CALLS[way];
	const at = (dx: number, y: number, dz: number) => origin.add(new Vector3(x + dx, y, z + dz));
	const side = TOWARDS[way];
	const post = box("Post", new Vector3(0.7, 4.4, 0.7), at(0, 2.2, 0), { color: IRON });
	const horn = box("Horn", new Vector3(2.6, 1.7, 1.7), at(side * 1.2, 4.9, 0), { color: RED });
	horn.Shape = Enum.PartType.Cylinder;
	const lamp = box("Lamp", new Vector3(1, 0.8, 1), at(-side * 0.4, 5, 0), { color: LIT, material: M.Neon });
	const model = group("CrowdCall", [post, horn, lamp], parent);
	buildSign(way === "west" ? "< CROWD WEST" : "CROWD EAST >", at(0, 7.8, 0), new Vector3(0, 0, 1), 11, model);
	return model;
}

export function useCall(call: Model): void {
	const lamp = call.FindFirstChild("Lamp") as Part | undefined;
	if (lamp !== undefined) lamp.Color = UNLIT;
}

/** Painted where the crowd will stand. */
export function buildCrush(way: Way, origin: Vector3, parent: Instance): Part {
	const { x0, x1, z0, z1 } = crush(way);
	const at = origin.add(new Vector3((x0 + x1) / 2, 0.36, (z0 + z1) / 2));
	const paint = box("Crush", new Vector3(x1 - x0, 0.06, z1 - z0), at, { color: LIT, material: M.Neon }, parent);
	paint.Transparency = 0.72;
	const label = letter(paint, "N", "", LIT);
	(label.Parent as SurfaceGui).Face = Enum.NormalId.Top;
	label.Text = "CROWD GOES HERE";
	return paint;
}

export function closeAisle(way: Way, placement: Placement, parent: Instance): Part {
	return buildSolid(crowdWall(way), YARD, placement, parent);
}
