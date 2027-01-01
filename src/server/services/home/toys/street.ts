/** Out on the pavement: the Ledger in its box, and a hydrant that only wants to be asked. */

import { Ground, Play } from "server/services/home/ToyBox";
import { Point } from "shared/carry/carryRules";
import { SPRAYS_FOR, SPRAY } from "shared/family/home/hydrant";
import { paperOf } from "shared/jobs/cuttings";
import { PUDDLE_TAG } from "shared/tags";

const Workspace = game.GetService("Workspace");
const { Glass, Metal, SmoothPlastic } = Enum.Material;
const rgb = Color3.fromRGB;
const BOX: Point = { x: 28.3, z: -126 };
const GREEN = rgb(34, 66, 52);
const IRON = rgb(44, 42, 44);
const CREAM = rgb(232, 224, 200);
const BRASS = rgb(176, 138, 70);
const DAY = 86400;
const SPLASH = "rbxasset://textures/particles/smoke_main.dds";
const WATER = rgb(122, 172, 204);
const FOAM = rgb(206, 228, 238);

function newsBox({ make }: Ground): void {
	const { x, z } = BOX;
	make.solid([1.7, 3.8, 2], [x, 1.9, z]);
	make.finished("street/news box", [1.7, 3.9, 2.1], [x, 1.95, z], -90, () => {
		for (const dx of [-0.6, 0.6])
			for (const dz of [-0.75, 0.75]) make.block([0.16, 1, 0.16], [x + dx, 0.5, z + dz], IRON, Metal);
		make.block([1.5, 2.5, 1.9], [x, 2.2, z], GREEN, Metal);
		// The lid slopes, so that nobody leaves a cup on it. Cats do not mind.
		make.block([1.7, 0.16, 2.06], [x, 3.56, z], GREEN, Metal, [0, 0, 8]);
		make.block([0.08, 1.2, 1.5], [x - 0.76, 2.7, z], rgb(70, 84, 88), Glass);
		const page = make.block([0.06, 1, 1.2], [x - 0.79, 2.7, z], CREAM, SmoothPlastic);
		const gui = new Instance("SurfaceGui");
		gui.Face = Enum.NormalId.Left;
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud;
		gui.PixelsPerStud = 60;
		gui.LightInfluence = 1;
		gui.MaxDistance = 40;
		const name = new Instance("TextLabel");
		name.Size = UDim2.fromScale(1, 0.34);
		name.BackgroundTransparency = 1;
		name.Font = Enum.Font.Garamond;
		name.TextScaled = true;
		name.TextColor3 = rgb(34, 30, 28);
		name.Text = "The Ironvale Ledger";
		name.Parent = gui;
		for (let i = 0; i < 9; i++) {
			const line = new Instance("Frame");
			const column = i % 3;
			line.Position = UDim2.fromScale(0.06 + column * 0.31, 0.42 + math.floor(i / 3) * 0.18);
			line.Size = UDim2.fromScale(0.26, 0.1);
			line.BackgroundColor3 = rgb(120, 112, 98);
			line.BorderSizePixel = 0;
			line.Parent = gui;
		}
		gui.Parent = page;
		make.block([0.12, 0.3, 0.9], [x - 0.8, 1.62, z], BRASS, Metal);
		make.block([0.16, 0.5, 0.3], [x - 0.8, 3.1, z + 0.72], BRASS, Metal);
	});
}

function emitter(parent: Instance, more: Partial<WritableInstanceProperties<ParticleEmitter>>): ParticleEmitter {
	const made = new Instance("ParticleEmitter");
	made.Texture = SPLASH;
	made.Color = new ColorSequence(FOAM);
	made.LightEmission = 0.25;
	made.LightInfluence = 0.8;
	made.Enabled = false;
	for (const [key, value] of pairs(more)) (made as unknown as Record<string, unknown>)[key] = value;
	made.Parent = parent;
	return made;
}

/** One bow of water, out of the nozzle and down onto the road. */
function arch(
	from: BasePart,
	to: BasePart,
	color: Color3,
	[thin, wide]: readonly [number, number],
	clear: number,
): Beam {
	const [start, finish] = [new Instance("Attachment"), new Instance("Attachment")];
	// Both ends look along the way the water goes there.
	start.CFrame = CFrame.Angles(0, 0, math.rad(142));
	start.Parent = from;
	finish.CFrame = CFrame.Angles(0, 0, math.rad(-118));
	finish.Parent = to;
	const beam = new Instance("Beam");
	beam.Attachment0 = start;
	beam.Attachment1 = finish;
	beam.CurveSize0 = 4.6;
	beam.CurveSize1 = 3.4;
	beam.Segments = 18;
	beam.Width0 = thin;
	beam.Width1 = wide;
	beam.FaceCamera = true;
	beam.Color = new ColorSequence(color);
	beam.Transparency = new NumberSequence(clear, math.min(1, clear + 0.3));
	beam.LightInfluence = 0.5;
	beam.Enabled = false;
	beam.Parent = from;
	return beam;
}

export function street(ground: Ground): ReadonlyArray<Play> {
	const { family, make, noise, tellOne } = ground;
	newsBox(ground);
	const { at: nozzle, puddle } = SPRAY;
	// An arch of water over the gutter, and mist where it comes down.
	const mouth = make.block([0.2, 0.2, 0.2], [nozzle.x, 1.35, nozzle.z], IRON);
	mouth.Transparency = 1;
	const wet = make.block([puddle.wide, 0.1, puddle.long], [puddle.x, 0.3, puddle.z], WATER);
	wet.Transparency = 1;
	// A bright rope of it, and a thinner sheet around that.
	const jets = [arch(mouth, wet, FOAM, [0.35, 0.8], 0.25), arch(mouth, wet, WATER, [0.8, 2.6], 0.5)];
	const nose = make.block([0.2, 0.2, 0.2], [nozzle.x, 1.4, nozzle.z], IRON, undefined, [0, 0, 52]);
	nose.Transparency = 1;
	const drops = emitter(nose, {
		Color: new ColorSequence(FOAM),
		Rate: 70,
		Lifetime: new NumberRange(0.78, 0.92),
		Speed: new NumberRange(15, 18),
		SpreadAngle: new Vector2(7, 7),
		Acceleration: new Vector3(0, -26.5, 0),
		Size: new NumberSequence(0.16, 0.5),
		Transparency: new NumberSequence(0, 0.6),
	});
	const mist = emitter(wet, {
		Rate: 22,
		Lifetime: new NumberRange(0.4, 0.8),
		Speed: new NumberRange(2, 5),
		SpreadAngle: new Vector2(60, 60),
		Acceleration: new Vector3(0, -12, 0),
		Size: new NumberSequence(0.5, 1.5),
		Transparency: new NumberSequence(0.6, 1),
	});
	const pool = make.tube(0.06, puddle.wide, [puddle.x, 0.2, puddle.z], rgb(50, 72, 98), SmoothPlastic, [0, 0, 90]);
	pool.Reflectance = 0.2;
	pool.Transparency = 1;
	pool.AddTag(PUDDLE_TAG);
	let stopsAt = 0;
	let drop: Sound | undefined;
	const open = (on: boolean) => {
		for (const jet of jets) jet.Enabled = on;
		drops.Enabled = on;
		mist.Enabled = on;
		pool.Transparency = on ? 0.22 : 1;
		pool.SetAttribute("Wet", on);
		if (on) drop = noise("water", mouth.Position);
		else {
			drop?.Destroy();
			drop = undefined;
		}
	};
	return [
		{
			toy: {
				...{ id: "ledger", at: { x: BOX.x - 1.8, z: BOX.z }, label: "Read the paper" },
				...{ reach: 3, rests: 0.6, noise: "page", hands: { gesture: "read", seconds: 2.4, prop: "paper" } },
			},
			begin: (by) => {
				const day = Workspace.GetServerTimeNow() / DAY;
				tellOne(by, { kind: "ledger", cuttings: paperOf(family.state.cuttings, day) });
				task.delay(2.4, () => ground.hold(by, "none"));
			},
		},
		{
			toy: {
				...{
					id: "hydrant",
					at: { x: nozzle.x + 1, z: nozzle.z },
					label: "Open the hydrant",
					reach: 3.4,
					rests: 1,
				},
				...{ hands: { gesture: "turn a wheel", seconds: 1 }, noise: "valve" },
			},
			label: () => (mist.Enabled ? "Shut the hydrant" : "Open the hydrant"),
			begin: () => {
				const on = !mist.Enabled;
				stopsAt = os.clock() + SPRAYS_FOR;
				task.delay(0.5, () => {
					if (make.folder.Parent === undefined || mist.Enabled === on) return;
					open(on);
				});
			},
			step: (now) => {
				if (mist.Enabled && now > stopsAt) open(false);
			},
			close: () => open(false),
		},
	];
}
