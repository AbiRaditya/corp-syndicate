/** Builds the market block, the cab and the two people who meet at the end, from the plain data in shared/jobs. */

import { createCrewModel } from "server/world/CrewModels";
import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import { CAB_START, curbOf, FARE_BLOCKS, OWN_CAR, StopId, UNSEEN } from "shared/jobs/fareLayout";
import { CHAIN_WIDTH, Deco, FARE_SCENERY, FARE_SIGNS, FarePaint } from "shared/jobs/fareScenery";
import { Placement } from "shared/world/worldMap";

const M = Enum.Material;
const Workspace = game.GetService("Workspace");

interface Finish {
	readonly color: Color3;
	readonly material: Enum.Material;
	readonly transparency?: number;
}
function finish(r: number, g: number, b: number, material: Enum.Material, transparency?: number): Finish {
	return { color: Color3.fromRGB(r, g, b), material, transparency };
}
/** The same colors the rest of Ironvale is painted in. */
const FINISHES: Record<FarePaint, Finish> = {
	iron: finish(48, 48, 54, M.Metal),
	steel: finish(118, 124, 132, M.DiamondPlate),
	wood: finish(134, 88, 54, M.WoodPlanks),
	ivory: finish(232, 224, 204, M.SmoothPlastic),
	black: finish(26, 25, 28, M.SmoothPlastic),
	concrete: finish(158, 154, 148, M.Concrete),
	puddle: finish(58, 62, 84, M.SmoothPlastic, 0.45),
	yellow: finish(236, 182, 44, M.SmoothPlastic),
	red: finish(176, 50, 46, M.SmoothPlastic),
	teal: finish(44, 128, 122, M.SmoothPlastic),
	amber: finish(214, 142, 44, M.SmoothPlastic),
	neonRed: finish(255, 48, 52, M.Neon),
	neonTeal: finish(60, 190, 178, M.Neon),
	neonAmber: finish(200, 128, 54, M.Neon),
	litWarm: finish(152, 106, 66, M.Neon),
	litDim: finish(134, 100, 64, M.Neon),
	dusk: finish(84, 80, 104, M.SmoothPlastic),
	land: finish(88, 82, 72, M.Ground),
};
/** Letters in the color of the door, bright enough to read. */
const LETTERS: Partial<Record<FarePaint, Color3>> = {
	red: Color3.fromRGB(255, 104, 96),
	teal: Color3.fromRGB(96, 224, 210),
	amber: Color3.fromRGB(255, 196, 92),
};
const BRICK = Color3.fromRGB(104, 88, 86);
const SHOP_BRICK = Color3.fromRGB(148, 82, 68);
const CAB_YELLOW = Color3.fromRGB(226, 168, 36);
const OWN_COLOR = Color3.fromRGB(96, 34, 40);

/** The middle of the cab's body when its wheels are on the road. */
export const CAB_HEIGHT = 2.9;
/** The middle of someone who stands on the ground. */
export const BODY_HEIGHT = 3;

function originOf({ originX, originZ }: Placement): Vector3 {
	return new Vector3(originX, 0, originZ);
}

function draw(deco: Deco, origin: Vector3, parent: Instance): void {
	const [x, y, z] = deco.turn ?? [0, 0, 0];
	let frame = new CFrame(origin.add(deco.at)).mul(CFrame.Angles(math.rad(x), math.rad(y), math.rad(z)));
	let { size } = deco;
	// A cylinder's round side faces along its own x.
	if (deco.round === "standing") {
		size = new Vector3(size.Z, size.X, size.Y);
		frame = frame.mul(CFrame.Angles(0, math.rad(90), 0));
	} else if (deco.round === "lying") {
		size = new Vector3(size.Y, size.X, size.Z);
		frame = frame.mul(CFrame.Angles(0, 0, math.rad(90)));
	}
	const { color, material, transparency } = FINISHES[deco.paint];
	const part = box(deco.name, size, frame, { color, material }, parent);
	if (deco.round !== undefined) part.Shape = Enum.PartType.Cylinder;
	part.Transparency = transparency ?? 0;
	part.CastShadow = false;
	if (deco.light === undefined) return;
	const light = new Instance("PointLight");
	light.Color = Color3.fromRGB(255, 190, 110);
	light.Range = deco.light.range;
	light.Brightness = deco.light.brightness;
	light.Shadows = false;
	light.Parent = part;
}

export function buildMarket(placement: Placement): Folder {
	const folder = new Instance("Folder");
	folder.Name = "MarketBlock";
	const origin = originOf(placement);
	for (const block of FARE_BLOCKS) {
		const part = buildBlock(block, placement, folder);
		if (block.look === "brick") part.Color = block.name.sub(1, 5) === "House" ? BRICK : SHOP_BRICK;
	}
	// Roblox's camera only stops at what is both solid and visible, so these don't hold it up.
	for (const part of folder.GetChildren()) {
		if (!part.IsA("BasePart") || !UNSEEN.includes(part.Name)) continue;
		part.Transparency = 1;
		part.CastShadow = false;
	}
	for (const deco of FARE_SCENERY) draw(deco, origin, folder);
	for (const { text, at, facing, width, paint } of FARE_SIGNS) {
		const label = buildSign(text, origin.add(at), facing, width, folder);
		const color = paint !== undefined ? LETTERS[paint] : undefined;
		if (color !== undefined) label.TextColor3 = color;
	}
	const { x0, x1, z0, z1 } = OWN_CAR;
	const parked = new CFrame(origin.add(new Vector3((x0 + x1) / 2, 0.05, (z0 + z1) / 2)));
	// Nose out, ready to go.
	drawCar(parked.mul(CFrame.Angles(0, math.rad(180), 0)), OWN_COLOR).Parent = folder;
	folder.Parent = Workspace;
	return folder;
}

/** Across the curb until the cab is there. */
export function buildChain(stop: StopId, placement: Placement, parent: Instance): Part {
	const at = originOf(placement).add(new Vector3(curbOf(stop).x, 3, -190.5));
	return box("Chain", new Vector3(CHAIN_WIDTH, 0.4, 0.4), at, { color: FINISHES.yellow.color }, parent);
}

export function buildCab(placement: Placement, parent: Instance): Model {
	const at = originOf(placement).add(new Vector3(CAB_START.x, CAB_HEIGHT, CAB_START.z));
	// Things on a route look along their own -z, and she sets off to the east.
	const frame = CFrame.lookAt(at, at.add(new Vector3(1, 0, 0)));
	const body = box("CabSolid", new Vector3(8, 5.6, 18), frame, { color: CAB_YELLOW, solid: true });
	body.Transparency = 1;
	body.CastShadow = false;
	const parts: Array<BasePart> = [body];
	const car = drawCar(
		frame.mul(new CFrame(0, -CAB_HEIGHT + 0.1, 0)).mul(CFrame.Angles(0, math.rad(180), 0)),
		CAB_YELLOW,
	);
	for (const part of car.GetChildren()) if (part.IsA("BasePart")) parts.push(part);
	const lamp = { color: Color3.fromRGB(255, 214, 120), material: M.Neon };
	parts.push(box("CabLamp", new Vector3(3.4, 1, 1.4), frame.mul(new CFrame(0, 3.5, -0.6)), lamp));
	const stripe = { color: FINISHES.black.color };
	for (const side of [-4, 4]) {
		parts.push(box("CabStripe", new Vector3(0.1, 0.6, 15), frame.mul(new CFrame(side, 0.4, 0)), stripe));
	}
	const cab = group("Cab", parts, parent);
	car.Destroy();
	return cab;
}

/** The cab's rear window, big enough to read from the yard. Dark until somebody looks into it. */
export function buildRearWindow(stop: StopId, placement: Placement, parent: Instance): TextLabel {
	const at = originOf(placement).add(new Vector3(curbOf(stop).x + 4, 8.6, -190.2));
	const frame = { color: FINISHES.ivory.color, material: M.Neon };
	box("GlassFrame", new Vector3(13, 4.4, 0.2), at.sub(new Vector3(0, 0, 0.2)), frame, parent);
	return buildSign("", at, new Vector3(0, 0, 1), 12, parent);
}

export function lettersFor(paint: FarePaint): Color3 {
	return LETTERS[paint] ?? FINISHES.ivory.color;
}

/** Somebody who is only there to be watched. Yields while the body loads. */
export function createFigure(name: string, jacket: Color3): Model {
	const model = createCrewModel(name, jacket);
	for (const part of model.GetDescendants()) {
		if (!part.IsA("BasePart")) continue;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
	}
	const root = model.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	if (root !== undefined) {
		// The joints hold the rest of the body to it.
		root.Anchored = true;
		model.PrimaryPart = root;
	}
	const humanoid = model.FindFirstChildOfClass("Humanoid");
	if (humanoid !== undefined) {
		humanoid.EvaluateStateMachine = false;
		humanoid.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff;
		humanoid.NameDisplayDistance = 0;
	}
	return model;
}

/** Put the envelope in someone's hands. It moves with them from then on. */
export function giveEnvelope(envelope: Part, to: Model): void {
	envelope.CFrame = to
		.GetPivot()
		.mul(new CFrame(0, 0.5, -1.4))
		.mul(CFrame.Angles(math.rad(-20), 0, 0));
	envelope.Parent = to;
}

export function createEnvelope(): Part {
	return box("Envelope", new Vector3(2, 1.3, 0.2), Vector3.zero, { color: FINISHES.ivory.color, material: M.Neon });
}
