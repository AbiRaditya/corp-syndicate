/**
 * A seven-foot pool table and sixteen balls, cut out of plain shapes the way a
 * carpenter would. Every part is made once and copied after that. Where it
 * goes, and how it plays, is somebody else's business.
 */

import { END, OUTER, POCKETS, RADIUS, SIDE, WHITE } from "shared/family/pool/physics";

const GeometryService = game.GetService("GeometryService");
const { SmoothPlastic, Wood, Leather } = Enum.Material;
const rgb = Color3.fromRGB;
const CLOTH = rgb(22, 98, 68);
const CUSHION = rgb(18, 84, 58);
const MAHOGANY = rgb(84, 42, 28);
const DARK = rgb(56, 30, 22);
const LEATHER = rgb(26, 22, 22);
const IVORY = rgb(222, 214, 192);

/** From the cloth up to the top of the rails, and from the nose of a cushion to the wood behind it. */
const RAIL_TOP = 0.2;
const CUSHION_WIDE = 0.2;
const HOLE = 0.34;
const MOUTH_CORNER = 0.62;
const MOUTH_MIDDLE = 0.67;
const HOLE_DEEP = 0.62;
/** How far the cloth is above the floor. */
export const CLOTH_HEIGHT = 3;

function part(
	size: Vector3,
	at: CFrame,
	color: Color3,
	material: Enum.Material,
	shape: Enum.PartType = Enum.PartType.Block,
): Part {
	const out = new Instance("Part");
	out.Shape = shape;
	out.Anchored = true;
	out.CanCollide = false;
	out.CanQuery = false;
	out.CanTouch = false;
	out.CastShadow = false;
	out.Size = size;
	out.CFrame = at;
	out.Color = color;
	out.Material = material;
	return out;
}
const box = (size: Vector3, x: number, y: number, z: number, color: Color3, material: Enum.Material) =>
	part(size, new CFrame(x, y, z), color, material);
/** Standing up: how high, how wide, and where its middle is. */
const post = (tall: number, wide: number, x: number, y: number, z: number, color: Color3, material: Enum.Material) =>
	part(
		new Vector3(tall, wide, wide),
		new CFrame(x, y, z).mul(CFrame.Angles(0, 0, math.rad(90))),
		color,
		material,
		Enum.PartType.Cylinder,
	);

/** What is left of a part when others have been taken out of it, or the part itself when that does not work out. */
function without(from: Part, taken: ReadonlyArray<Part>): BasePart {
	const [ok, result] = pcall(
		() => GeometryService.SubtractAsync(from, [...taken], { SplitApart: false }) as Array<PartOperation>,
	);
	if (!ok || result.size() === 0) {
		warn(`[Pool] could not cut the table: ${result}`);
		return from;
	}
	const [cut] = result;
	return finished(cut, from);
}

function finished(cut: PartOperation, like: BasePart): PartOperation {
	cut.UsePartColor = true;
	cut.Color = like.Color;
	cut.Material = like.Material;
	cut.Anchored = true;
	cut.CanCollide = false;
	cut.CanQuery = false;
	cut.CanTouch = false;
	cut.CastShadow = false;
	return cut;
}

/** What is taken out for the pockets: a round hole, and the way into it. */
function holes(wide = HOLE): Array<Part> {
	const out = new Array<Part>();
	for (const { middle, x, z } of POCKETS) {
		out.push(post(3, wide * 2, x, 0, z, LEATHER, SmoothPlastic));
		const mouth = middle ? MOUTH_MIDDLE : MOUTH_CORNER;
		// From the pocket towards the middle of the table, and not much farther than the cushions.
		const long = middle ? 0.5 : 0.62;
		const back = middle ? math.sign(x) * (SIDE + 0.18) : x - math.sign(x) * 0.18;
		const deep = middle ? 0 : z - math.sign(z) * 0.18;
		out.push(
			part(
				new Vector3(long, 0.9, mouth),
				new CFrame(back, 0.45, deep).mul(
					CFrame.Angles(0, middle ? 0 : math.sign(x) * math.sign(z) * -math.rad(45), 0),
				),
				LEATHER,
				SmoothPlastic,
			),
		);
	}
	return out;
}

let sevenFoot: Model | undefined;

function buildTable(): Model {
	const model = new Instance("Model");
	model.Name = "PoolTable";
	const add = (each: BasePart) => {
		each.Parent = model;
		return each;
	};
	const drilled = () => POCKETS.map(({ x, z }) => post(3, HOLE * 2, x, 0, z, LEATHER, SmoothPlastic));
	// The slate with its cloth. It goes on under the cushions.
	add(without(box(new Vector3(SIDE * 2 + 0.5, 0.16, END * 2 + 0.5), 0, -0.08, 0, CLOTH, SmoothPlastic), drilled()));
	for (const x of [-1, 1]) {
		const wide = CUSHION_WIDE;
		const at = x * (SIDE + wide / 2);
		add(without(box(new Vector3(wide, 0.17, END * 2 + wide * 2), at, 0.105, 0, CUSHION, SmoothPlastic), holes()));
		const rail = OUTER.x - SIDE - wide;
		const side = box(
			new Vector3(rail, 0.42, OUTER.z * 2),
			x * (SIDE + wide + rail / 2),
			RAIL_TOP - 0.21,
			0,
			MAHOGANY,
			Wood,
		);
		add(without(side, holes()));
	}
	for (const z of [-1, 1]) {
		const wide = CUSHION_WIDE;
		add(
			without(
				box(new Vector3(SIDE * 2, 0.17, wide), 0, 0.105, z * (END + wide / 2), CUSHION, SmoothPlastic),
				holes(),
			),
		);
		const rail = OUTER.z - END - wide;
		const size = new Vector3((SIDE + wide) * 2, 0.42, rail);
		add(without(box(size, 0, RAIL_TOP - 0.21, z * (END + wide + rail / 2), MAHOGANY, Wood), holes()));
	}
	// Leather in the pockets, and nothing but dark below it.
	for (const { x, z } of POCKETS) {
		const cup = post(HOLE_DEEP, HOLE * 2 + 0.07, x, RAIL_TOP - HOLE_DEEP / 2 + 0.012, z, LEATHER, Leather);
		add(
			without(cup, [
				post(3, HOLE * 2 - 0.03, x, 0, z, LEATHER, SmoothPlastic),
				...holes(HOLE - 0.02).filter((each) => each.Shape === Enum.PartType.Block),
			]),
		);
		add(post(0.05, HOLE * 2 + 0.02, x, RAIL_TOP - HOLE_DEEP, z, rgb(10, 9, 10), SmoothPlastic));
	}
	// Eighteen sights, an eighth of the table apart.
	const sight = (x: number, z: number) => add(post(0.02, 0.075, x, RAIL_TOP + 0.002, z, IVORY, SmoothPlastic));
	for (const side of [-1, 1]) {
		for (const z of [1, 2, 3, -1, -2, -3]) sight(side * (SIDE + 0.42), (z * END) / 4);
		for (const x of [-1, 0, 1]) sight((x * SIDE) / 2, side * (END + 0.38));
	}
	add(post(0.01, 0.07, 0, 0.004, -END / 2, rgb(16, 58, 42), SmoothPlastic));
	add(box(new Vector3(SIDE * 2, 0.006, 0.014), 0, 0.002, END / 2, rgb(22, 84, 60), SmoothPlastic));
	// The apron, a molding, and six turned legs.
	for (const x of [-1, 1]) add(without(box(new Vector3(0.24, 0.62, 9.5), x * 2.7, -0.5, 0, DARK, Wood), drilled()));
	for (const z of [-1, 1]) add(without(box(new Vector3(5.2, 0.62, 0.24), 0, -0.5, z * 4.66, DARK, Wood), drilled()));
	add(box(new Vector3(5.7, 0.1, 9.66), 0, -0.84, 0, MAHOGANY, Wood));
	for (const x of [-1, 1])
		for (const z of [-1, 0, 1]) {
			const [lx, lz] = [x * 2.2, z * 4];
			add(box(new Vector3(0.86, 0.34, 0.86), lx, -1.05, lz, MAHOGANY, Wood));
			add(post(0.14, 0.72, lx, -1.29, lz, DARK, Wood));
			add(post(1.2, 0.58, lx, -1.94, lz, MAHOGANY, Wood));
			add(post(0.12, 0.76, lx, -2.58, lz, DARK, Wood));
			add(box(new Vector3(0.7, 0.36, 0.7), lx, -2.82, lz, MAHOGANY, Wood));
		}
	model.WorldPivot = new CFrame();
	return model;
}

/** `at` is the middle of the cloth. */
export function placeTable(at: CFrame, parent: Instance): void {
	sevenFoot ??= buildTable();
	const copy = sevenFoot.Clone();
	copy.PivotTo(at);
	copy.Parent = parent;
}

// ── Balls ──────────────────────────────────────────────────────────────────

const YELLOW = rgb(224, 172, 44);
const COLORS: ReadonlyArray<Color3> = [
	...[rgb(232, 226, 210), YELLOW, rgb(32, 62, 142), rgb(178, 40, 36), rgb(76, 44, 116)],
	...[rgb(212, 98, 34), rgb(58, 168, 78), rgb(108, 30, 32), rgb(22, 20, 22)],
];
/** Made large and then shrunk, because nothing can be cut this small. */
const LARGE = 4;

interface Cuts {
	readonly cap: BasePart;
	readonly band: BasePart;
	readonly dot: BasePart;
}
let cuts: Cuts | undefined;

function within(ball: Part, other: Part): BasePart {
	const [ok, result] = pcall(() => GeometryService.IntersectAsync(ball, [other]) as Array<PartOperation>);
	if (!ok || result.size() === 0) {
		warn(`[Pool] could not cut a ball: ${result}`);
		ball.Transparency = 1;
		return ball;
	}
	return finished(result[0], ball);
}

function cut(): Cuts {
	const skin = (more: number) =>
		part(Vector3.one.mul(LARGE * more), new CFrame(), IVORY, SmoothPlastic, Enum.PartType.Ball);
	const rod = (wide: number) =>
		part(new Vector3(LARGE * 2, wide, wide), new CFrame(), IVORY, SmoothPlastic, Enum.PartType.Cylinder);
	cuts ??= {
		cap: within(skin(1.012), rod(LARGE * 0.46)),
		band: within(
			skin(1.006),
			part(new Vector3(LARGE * 2, LARGE * 0.56, LARGE * 2), new CFrame(), IVORY, SmoothPlastic),
		),
		dot: within(skin(1.008), rod(LARGE * 0.16)),
	};
	return cuts;
}

function digits(id: number, side: number): Part {
	const plate = part(
		new Vector3(LARGE * 0.4, LARGE * 0.4, 0.05),
		new CFrame(side * LARGE * 0.496, 0, 0).mul(CFrame.Angles(0, -side * math.rad(90), 0)),
		IVORY,
		SmoothPlastic,
	);
	plate.Transparency = 1;
	const gui = new Instance("SurfaceGui");
	gui.Face = Enum.NormalId.Front;
	gui.SizingMode = Enum.SurfaceGuiSizingMode.FixedSize;
	gui.CanvasSize = new Vector2(64, 64);
	gui.LightInfluence = 1;
	gui.MaxDistance = 30;
	const label = new Instance("TextLabel");
	label.Size = UDim2.fromScale(1, 1);
	label.BackgroundTransparency = 1;
	label.Font = Enum.Font.GothamBold;
	label.TextColor3 = rgb(24, 22, 24);
	label.TextScaled = true;
	label.Text = tostring(id);
	label.Parent = gui;
	gui.Parent = plate;
	return plate;
}

/** One ball with its number on both sides, its pivot in the middle. */
export function makeBall(id: number): Model {
	const { band, cap, dot } = cut();
	const model = new Instance("Model");
	model.Name = `PoolBall${id}`;
	const striped = id > 8;
	const color = COLORS[striped ? id - 8 : id];
	const body = part(
		Vector3.one.mul(LARGE),
		new CFrame(),
		striped ? COLORS[0] : color,
		SmoothPlastic,
		Enum.PartType.Ball,
	);
	body.Reflectance = 0.05;
	body.Parent = model;
	const wear = (piece: BasePart, paint: Color3, turn = new CFrame()) => {
		const copy = piece.Clone();
		copy.Color = paint;
		copy.CFrame = turn.mul(copy.CFrame);
		copy.Reflectance = 0.05;
		copy.Parent = model;
	};
	if (id === WHITE) {
		// Six small dots, so everybody can see it spin.
		const red = rgb(176, 48, 42);
		wear(dot, red);
		wear(dot, red, CFrame.Angles(0, math.rad(90), 0));
		wear(dot, red, CFrame.Angles(0, 0, math.rad(90)));
	} else {
		if (striped) wear(band, color);
		wear(cap, COLORS[0]);
		for (const side of [-1, 1]) digits(id, side).Parent = model;
	}
	model.PrimaryPart = body;
	model.WorldPivot = new CFrame();
	model.ScaleTo((RADIUS * 2) / LARGE);
	// One piece from here on, so no part of it can ever be somewhere else.
	for (const piece of model.GetDescendants()) {
		if (!piece.IsA("BasePart") || piece === body) continue;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = body;
		weld.Part1 = piece;
		weld.Parent = piece;
		piece.Massless = true;
		piece.Anchored = false;
	}
	return model;
}
