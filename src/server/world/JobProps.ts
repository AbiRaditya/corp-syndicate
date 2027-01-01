/** Belts, switches, carts and other things only jobs need, built from parts. */

import { buildSign } from "server/world/WorldBuilder";
import { DECOR, HIDES, isPost } from "shared/sim/sight";

const M = Enum.Material;
const IRON = Color3.fromRGB(58, 60, 66);
const STEEL = Color3.fromRGB(112, 118, 126);
const HAZARD = Color3.fromRGB(236, 182, 44);
const PARCEL = Color3.fromRGB(74, 104, 72);
const LIT = Color3.fromRGB(120, 214, 130);
const UNLIT = Color3.fromRGB(120, 60, 52);

interface Look {
	readonly color: Color3;
	readonly material?: Enum.Material;
	readonly solid?: boolean;
}

export function box(name: string, size: Vector3, at: CFrame | Vector3, look: Look, parent?: Instance): Part {
	const part = new Instance("Part");
	part.Name = name;
	part.Anchored = true;
	part.CanCollide = look.solid === true;
	part.CanQuery = look.solid === true;
	part.CanTouch = false;
	part.TopSurface = Enum.SurfaceType.Smooth;
	part.BottomSurface = Enum.SurfaceType.Smooth;
	part.Color = look.color;
	part.Material = look.material ?? M.SmoothPlastic;
	part.Size = size;
	part.CFrame = typeIs(at, "Vector3") ? new CFrame(at) : at;
	if (look.solid === true ? isPost(size) : math.max(size.X, size.Y, size.Z) > HIDES) part.AddTag(DECOR);
	part.Parent = parent;
	return part;
}

/** Keep parts together so they move as one, turning about the first. */
export function group(name: string, parts: ReadonlyArray<BasePart>, parent: Instance): Model {
	const model = new Instance("Model");
	model.Name = name;
	for (const part of parts) part.Parent = model;
	model.PrimaryPart = parts[0];
	model.Parent = parent;
	return model;
}

/** A belt that carries things from point to point. Purely for show: it is overhead or a chute. */
export function buildBelt(points: ReadonlyArray<Vector3>, parent: Instance): void {
	for (let i = 1; i < points.size(); i++) {
		const [from, to] = [points[i - 1], points[i]];
		const length = to.sub(from).Magnitude;
		const middle = CFrame.lookAt(from.add(to).div(2), to).mul(new CFrame(0, -1.5, 0));
		box("Belt", new Vector3(4, 0.5, length + 1), middle, { color: IRON, material: M.DiamondPlate }, parent);
		for (const side of [-2.2, 2.2]) {
			const rail = middle.mul(new CFrame(side, 0.4, 0));
			box("BeltRail", new Vector3(0.4, 1, length + 1), rail, { color: HAZARD }, parent);
		}
	}
}

export function buildCrate(at: Vector3, parent: Instance): Part {
	return box("PayCase", new Vector3(3, 2.2, 2.2), at, { color: PARCEL, material: M.Leather }, parent);
}

/** A lever on a post, with a lamp that says whether it is the one that counts. */
export function buildSwitch(text: string, at: Vector3, parent: Instance): Model {
	const post = box("Post", new Vector3(1.2, 4, 1.2), at.add(new Vector3(0, 2, 0)), { color: STEEL, solid: true });
	const lever = box(
		"Lever",
		new Vector3(0.4, 2.4, 0.4),
		new CFrame(at.add(new Vector3(0, 4.6, 0))).mul(CFrame.Angles(math.rad(-30), 0, 0)),
		{ color: HAZARD },
	);
	const lamp = box("Lamp", new Vector3(1.4, 1.4, 1.4), at.add(new Vector3(0, 9.6, 0)), {
		color: UNLIT,
		material: M.Neon,
	});
	const model = group("Switch", [post, lever, lamp], parent);
	buildSign(text, at.add(new Vector3(0, 7.4, 0)), new Vector3(0, 0, 1), 9, model);
	return model;
}

export function lightSwitch(model: Model, on: boolean): void {
	const lamp = model.FindFirstChild("Lamp") as Part | undefined;
	if (lamp !== undefined) lamp.Color = on ? LIT : UNLIT;
}

/** A loaded freight cart: tall enough to walk behind without being seen. */
export function buildCart(size: Vector3, at: Vector3, parent: Instance): Part {
	const cart = box(
		"FreightCart",
		size,
		at,
		{ color: Color3.fromRGB(120, 78, 52), material: M.WoodPlanks, solid: true },
		parent,
	);
	return cart;
}

// ── Shift change ───────────────────────────────────────────────────────────

const LAMP_LOOKS = {
	off: Color3.fromRGB(70, 66, 66),
	amber: Color3.fromRGB(255, 176, 60),
	red: Color3.fromRGB(255, 52, 48),
};

/** A bar over the lanes, with a lamp and a strip on the ground for each one. Returns the lamps. */
export function buildGantry(lanes: ReadonlyArray<Vector3>, parent: Instance): ReadonlyArray<Part> {
	const [first, last] = [lanes[0], lanes[lanes.size() - 1]];
	const width = last.Z - first.Z + 12;
	const top = new Vector3(first.X, 13, (first.Z + last.Z) / 2);
	box("Gantry", new Vector3(1.2, 1.2, width), top, { color: HAZARD }, parent);
	for (const z of [top.Z - width / 2, top.Z + width / 2]) {
		box("GantryPost", new Vector3(1, 13, 1), new Vector3(first.X, 6.5, z), { color: STEEL, solid: true }, parent);
	}
	return lanes.map((lane) => {
		const lamp = box(
			"LaneLamp",
			new Vector3(2, 2.4, 3.4),
			lane.add(new Vector3(0, 11, 0)),
			{
				color: LAMP_LOOKS.off,
				material: M.Neon,
			},
			parent,
		);
		const strip = box(
			"LaneStrip",
			new Vector3(8, 0.1, 6),
			new Vector3(0, -10.88, 0).add(lamp.Position),
			{
				color: LAMP_LOOKS.off,
				material: M.Neon,
			},
			lamp,
		);
		strip.Transparency = 0.45;
		return lamp;
	});
}

export function lightLamp(lamp: Part, look: keyof typeof LAMP_LOOKS): void {
	const color = LAMP_LOOKS[look];
	if (lamp.Color === color) return;
	lamp.Color = color;
	const strip = lamp.FindFirstChild("LaneStrip") as Part | undefined;
	if (strip === undefined) return;
	strip.Color = color;
	strip.Transparency = look === "off" ? 0.8 : 0.45;
}

/** Identical, except that ours flies a small red flag. */
export function buildLunchCart(at: Vector3, ours: boolean, parent: Instance): Model {
	const root = box("CartRoot", new Vector3(1, 1, 1), at, { color: STEEL });
	root.Transparency = 1;
	const put = (name: string, size: Vector3, offset: Vector3, look: Look) =>
		box(name, size, new CFrame(at).mul(new CFrame(offset)), look);
	const parts = [
		root,
		put("CartBox", new Vector3(3.6, 3, 5), new Vector3(0, 2.6, 0), { color: STEEL, material: M.Metal }),
		put("CartTop", new Vector3(4, 0.4, 5.4), new Vector3(0, 4.3, 0), { color: Color3.fromRGB(196, 200, 204) }),
		put("CartWheels", new Vector3(3.8, 1.1, 4), new Vector3(0, 0.6, 0), { color: IRON }),
	];
	if (ours) {
		parts.push(put("FlagPole", new Vector3(0.25, 4, 0.25), new Vector3(1.4, 6.4, 2), { color: IRON }));
		parts.push(
			put("Flag", new Vector3(0.2, 1.6, 2.6), new Vector3(1.4, 7.6, 0.6), {
				color: LAMP_LOOKS.red,
				material: M.Neon,
			}),
		);
	}
	return group("LunchCart", parts, parent);
}

/** Swallows the carts at the end of the street. */
export function buildTent(at: Vector3, width: number, parent: Instance): void {
	const canvas = Color3.fromRGB(150, 134, 112);
	const y = (height: number) => at.add(new Vector3(0, height, 0));
	box("TentRoof", new Vector3(10, 0.6, width), y(10), { color: canvas, material: M.Fabric }, parent);
	box(
		"TentBack",
		new Vector3(0.6, 10, width),
		y(5).add(new Vector3(4.7, 0, 0)),
		{ color: canvas, material: M.Fabric, solid: true },
		parent,
	);
	const curtain = box(
		"TentFront",
		new Vector3(0.4, 4, width),
		y(8).sub(new Vector3(4.8, 0, 0)),
		{ color: Color3.fromRGB(146, 40, 48), material: M.Fabric },
		parent,
	);
	buildSign("CANTEEN", curtain.Position.add(new Vector3(-0.5, 0, 0)), new Vector3(-1, 0, 0), 14, parent);
}

// ── Wrong truck ────────────────────────────────────────────────────────────

interface Stripe {
	readonly name: string;
	readonly color: readonly [number, number, number];
	readonly mark: string;
}

/** A notice board facing a compass direction: a heading, and a painted stripe with a number beside each line. */
export function buildBoard(
	heading: string,
	rows: ReadonlyArray<{ readonly stripe: Stripe; readonly text: string }>,
	at: Vector3,
	facing: Vector3,
	parent: Instance,
): void {
	const top = 4 + rows.size() * 3.4;
	// To the right, as the reader sees it.
	const right = new Vector3(0, 1, 0).Cross(facing);
	const spot = (across: number, y: number, out = 0) =>
		at
			.add(right.mul(across))
			.add(facing.mul(out))
			.add(new Vector3(0, y, 0));
	box("BoardPost", new Vector3(1, top, 1), spot(0, top / 2, -1), { color: STEEL, solid: true }, parent);
	buildSign(heading, spot(0, top), facing, 16, parent);
	rows.forEach(({ stripe, text }, index) => {
		const y = top - 3.4 * (index + 1);
		buildSign(text, spot(3, y), facing, 16, parent);
		const color = Color3.fromRGB(...stripe.color);
		const flat = CFrame.lookAt(spot(-8, y), spot(-8, y, 1));
		box("BoardStripe", new Vector3(5, 3, 0.5), flat, { color, material: M.Neon }, parent);
		buildSign(stripe.mark, spot(-8, y, 0.4), facing, 3, parent);
	});
}

/** A box truck that heads towards its own -z, like everything that follows a route. */
export function buildTruck(at: Vector3, stripe: Stripe, parent: Instance): Model {
	const color = Color3.fromRGB(...stripe.color);
	const root = box("TruckRoot", new Vector3(1, 1, 1), at, { color: IRON });
	root.Transparency = 1;
	const put = (name: string, size: Vector3, x: number, y: number, z: number, look: Look) =>
		box(name, size, new CFrame(at).mul(new CFrame(x, y, z)), look);
	const white = Color3.fromRGB(206, 206, 200);
	const parts = [
		root,
		put("TruckBox", new Vector3(8, 7.4, 11), 0, 5.2, 2.6, { color: white }),
		put("TruckCab", new Vector3(7.4, 5.4, 4.6), 0, 3.9, -5.4, { color: white }),
		put("TruckGlass", new Vector3(6.8, 2, 0.3), 0, 5, -7.8, { color: IRON }),
		put("TruckWheels", new Vector3(8.2, 1.8, 2.2), 0, 0.9, -5, { color: IRON }),
		put("TruckWheels", new Vector3(8.2, 1.8, 2.2), 0, 0.9, 5, { color: IRON }),
		put("TruckStripe", new Vector3(8.2, 2, 11.2), 0, 5.4, 2.6, { color, material: M.Neon }),
	];
	const truck = group("CaseTruck", parts, parent);
	truck.PivotTo(CFrame.lookAt(at, at.add(new Vector3(-1, 0, 0))));
	return truck;
}

// ── Short Weight and The Night Whistle ─────────────────────────────────────

/** A lever that never hides what it works: its name stands low in front of it. lightSwitch() lights its lamp. */
export function buildLowLever(text: string, at: Vector3, parent: Instance): Model {
	const up = (y: number, z = 0) => at.add(new Vector3(0, y, z));
	const post = box("Post", new Vector3(1.2, 3, 1.2), up(1.5), { color: STEEL, solid: true });
	const lever = box("Lever", new Vector3(0.4, 2, 0.4), new CFrame(up(3.6)).mul(CFrame.Angles(math.rad(-30), 0, 0)), {
		color: HAZARD,
	});
	const lamp = box("Lamp", new Vector3(1, 1, 1), up(5), { color: UNLIT, material: M.Neon });
	const model = group("Switch", [post, lever, lamp], parent);
	const board = buildSign(text, up(1.7, 0.9), new Vector3(0, 0, 1), 6.4, model).FindFirstAncestorOfClass("Part");
	if (board !== undefined) board.Size = new Vector3(6.4, 1.8, 0.3);
	return model;
}
