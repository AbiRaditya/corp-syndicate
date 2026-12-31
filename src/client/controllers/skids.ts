/** Black lines and smoke behind a car that slides. Every screen draws its own. */

/** Where the back wheels touch the ground, seen from the middle of whoever drives. */
const WHEELS = [new Vector3(-2.68, -2.92, 4.36), new Vector3(2.68, -2.92, 4.36)];
const HALF_TIRE = new Vector3(0.34, 0, 0);
const MARKS = 0.12;
const LASTS = 5;
const PUFFS = 46;

interface Skid {
	readonly line: Trail;
	readonly smoke: ParticleEmitter;
}

const skids = new Map<BasePart, ReadonlyArray<Skid>>();

function spot(root: BasePart, at: Vector3): Attachment {
	const attachment = new Instance("Attachment");
	attachment.Name = "Skid";
	attachment.Position = at;
	attachment.Parent = root;
	return attachment;
}

function make(root: BasePart, at: Vector3): Skid {
	const middle = spot(root, at);
	const line = new Instance("Trail");
	line.Attachment0 = spot(root, at.sub(HALF_TIRE));
	line.Attachment1 = spot(root, at.add(HALF_TIRE));
	line.Color = new ColorSequence(Color3.fromRGB(16, 16, 18));
	line.Transparency = new NumberSequence(0.35, 1);
	line.Lifetime = LASTS;
	line.MinLength = 0.3;
	line.LightInfluence = 1;
	line.Enabled = false;
	line.Parent = middle;
	const smoke = new Instance("ParticleEmitter");
	smoke.Texture = "rbxasset://textures/particles/smoke_main.dds";
	smoke.Color = new ColorSequence(Color3.fromRGB(214, 214, 216));
	smoke.Size = new NumberSequence(1.2, 5.5);
	smoke.Transparency = new NumberSequence(0.62, 1);
	smoke.Lifetime = new NumberRange(0.6, 1.3);
	smoke.Speed = new NumberRange(1, 4);
	smoke.SpreadAngle = new Vector2(50, 50);
	smoke.Acceleration = new Vector3(0, 4, 0);
	smoke.Rotation = new NumberRange(0, 360);
	smoke.LightInfluence = 1;
	smoke.Rate = 0;
	smoke.Parent = middle;
	return { line, smoke };
}

/** `slide` in radians. In the air nothing touches the road. */
export function drawSkids(root: BasePart, slide: number, stopping: boolean): void {
	let mine = skids.get(root);
	if (mine === undefined) {
		mine = WHEELS.map((at) => make(root, at));
		skids.set(root, mine);
	}
	const grounded = math.abs(root.AssemblyLinearVelocity.Y) < 14;
	const slips = grounded ? math.max(0, math.abs(slide) - MARKS) : 0;
	for (const { line, smoke } of mine) {
		line.Enabled = slips > 0 || (grounded && stopping);
		smoke.Rate = PUFFS * math.min(1, slips * 2.4);
	}
}

/** Whoever gets out takes the marks along. */
export function dropSkids(root: BasePart): void {
	for (const { line } of skids.get(root) ?? []) {
		line.Attachment0?.Destroy();
		line.Attachment1?.Destroy();
		line.Parent?.Destroy();
	}
	skids.delete(root);
}
