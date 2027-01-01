/** The ride as one screen shows it: scenery, rocking wagons, smoke, sparks, wind, whistle and the dark of a tunnel. */

import { isCalm } from "client/combat/comfort";
import { playAt } from "client/combat/sounds";
import { Scenery } from "client/train/scenery";
import { TrainHud } from "client/ui/TrainHud";
import { darkness, leanAt, Line, LINE_SPEED, nextBridge, planLine, secondsTo, travelled } from "shared/train/line";
import {
	behindBy,
	DUCK,
	LET_GO,
	RIDE_SECONDS,
	RIDE_SEED,
	RIDE_STARTED,
	TRAIN_CONTEXT,
	TRAIN_TAG,
	WAGON_INDEX,
} from "shared/train/marks";
import { isHit, RAILS, WARNS } from "shared/train/wagons";

const CollectionService = game.GetService("CollectionService");
const Lighting = game.GetService("Lighting");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

/** How far a wagon rolls and lifts, and how much more it leans in a curve. Only for the eyes: feet stay where they are. */
const ROLLS = math.rad(0.5);
const LIFTS = 0.05;
const LEANS = math.rad(1.1);
const VIEW_LEANS = math.rad(1.6);
/** Wheels over a joint in the rails, this many studs apart. */
const JOINTS = 46;
const LAST = 3;
/** Free sounds from the library. */
const RUMBLE = "rbxassetid://9114222297";
const WHISTLE = "rbxassetid://9112780112";

interface Seen {
	readonly model: Model;
	readonly index: number;
	readonly rest: CFrame;
}

class Ride {
	private line: Line;
	private readonly seed: number;
	private readonly seconds: number;
	private readonly origin: Vector3;
	private readonly scenery: Scenery;
	private readonly hud = new TrainHud();
	private wagons = new Array<Seen>();
	private readonly fixed = new Array<Instance>();
	private readonly rumble: Sound;
	private readonly whistle: Sound;
	private readonly sparks = new Array<ParticleEmitter>();
	private readonly dust: BasePart;
	private readonly light: { readonly ambient: Color3; readonly outdoor: Color3; readonly exposure: number };
	private whistled = -1;
	private passed = -1;
	private dark = 0;
	private flatUntil = 0;
	private jolted = 0;
	/** What it costs, for whoever measures. */
	public spent = 0;
	public moved = 0;
	public frames = 0;

	constructor(private readonly folder: Instance) {
		this.seed = folder.GetAttribute(RIDE_SEED) as number;
		this.seconds = folder.GetAttribute(RIDE_SECONDS) as number;
		this.origin = folder.GetAttribute("Origin") as Vector3;
		this.line = { startedAt: 0, things: planLine(this.seed, this.seconds) };
		this.scenery = new Scenery(this.origin, this.seed);
		this.light = {
			ambient: Lighting.Ambient,
			outdoor: Lighting.OutdoorAmbient,
			exposure: Lighting.ExposureCompensation,
		};
		this.rumble = this.sound(RUMBLE, true, 0.5);
		this.whistle = this.sound(WHISTLE, false, 0.9);
		this.rumble.Play();
		this.smoke();
		this.dust = this.streaks();
		for (const z of [-82, -54, -37, -8, 10, 32]) this.spark(z);
	}

	private keep<T extends Instance>(each: T): T {
		this.fixed.push(each);
		return each;
	}

	private sound(id: string, looped: boolean, volume: number): Sound {
		const made = this.keep(new Instance("Sound"));
		made.SoundId = id;
		made.Looped = looped;
		made.Volume = volume;
		made.Parent = Workspace;
		return made;
	}

	private holder(at: Vector3, size = Vector3.one): Part {
		const part = this.keep(new Instance("Part"));
		part.Anchored = true;
		part.CanCollide = false;
		part.CanQuery = false;
		part.CanTouch = false;
		part.Transparency = 1;
		part.Size = size;
		part.Position = this.origin.add(at);
		part.Parent = Workspace;
		return part;
	}

	/** From the stack, over everybody's heads. */
	private smoke(): void {
		const smoke = new Instance("ParticleEmitter");
		smoke.EmissionDirection = Enum.NormalId.Back;
		smoke.Speed = new NumberRange(LINE_SPEED * 0.8, LINE_SPEED * 0.95);
		smoke.Rate = 15;
		smoke.Lifetime = new NumberRange(2.6, 3.4);
		smoke.Size = new NumberSequence([new NumberSequenceKeypoint(0, 3), new NumberSequenceKeypoint(1, 17)]);
		smoke.Transparency = new NumberSequence([
			new NumberSequenceKeypoint(0, 0.45),
			new NumberSequenceKeypoint(1, 1),
		]);
		smoke.Color = new ColorSequence(Color3.fromRGB(84, 80, 84));
		smoke.Acceleration = new Vector3(0, 3.4, 0);
		smoke.SpreadAngle = new Vector2(3, 3);
		smoke.Parent = this.holder(new Vector3(0, 5, -126));
	}

	/** Dust and cinders on the wind, past the camera. */
	private streaks(): Part {
		const part = this.holder(new Vector3(), new Vector3(46, 18, 1));
		const dust = new Instance("ParticleEmitter");
		dust.EmissionDirection = Enum.NormalId.Back;
		dust.Speed = new NumberRange(LINE_SPEED * 1.3, LINE_SPEED * 1.7);
		dust.Rate = 20;
		dust.Lifetime = new NumberRange(0.9, 1.2);
		dust.Orientation = Enum.ParticleOrientation.VelocityParallel;
		dust.Size = new NumberSequence(0.16);
		dust.Squash = new NumberSequence(3);
		dust.Transparency = new NumberSequence(0.45);
		dust.LightEmission = 0.4;
		dust.Color = new ColorSequence(Color3.fromRGB(236, 214, 184));
		dust.Parent = part;
		return part;
	}

	private spark(z: number): void {
		for (const x of [-4, 4]) {
			const sparks = new Instance("ParticleEmitter");
			sparks.Enabled = false;
			sparks.EmissionDirection = Enum.NormalId.Back;
			sparks.Speed = new NumberRange(30, 62);
			sparks.SpreadAngle = new Vector2(16, 22);
			sparks.Rate = 46;
			sparks.Lifetime = new NumberRange(0.18, 0.42);
			sparks.Size = new NumberSequence(0.34, 0.05);
			sparks.LightEmission = 1;
			sparks.Color = new ColorSequence(Color3.fromRGB(255, 214, 130), Color3.fromRGB(255, 120, 40));
			sparks.Acceleration = new Vector3(0, -50, 0);
			sparks.Parent = this.holder(new Vector3(x, RAILS + 0.6, z));
			this.sparks.push(sparks);
		}
	}

	public close(): void {
		this.scenery.close();
		for (const each of this.fixed) each.Destroy();
		this.hud.show(undefined, WARNS, false);
		Lighting.Ambient = this.light.ambient;
		Lighting.OutdoorAmbient = this.light.outdoor;
		Lighting.ExposureCompensation = this.light.exposure;
	}

	private find(): void {
		const all = this.folder.GetChildren().filter((each): each is Model => each.IsA("Model"));
		this.wagons = [];
		for (const model of all) {
			const index = model.GetAttribute(WAGON_INDEX) as number | undefined;
			if (index === undefined || model.PrimaryPart === undefined) continue;
			this.wagons.push({ model, index, rest: new CFrame(model.PrimaryPart.Position) });
		}
	}

	public step(): void {
		const began = os.clock();
		const now = Workspace.GetServerTimeNow();
		const startedAt = (this.folder.GetAttribute(RIDE_STARTED) as number | undefined) ?? now;
		if (startedAt !== this.line.startedAt) this.line = { ...this.line, startedAt };
		const camera = Workspace.CurrentCamera;
		const eye = (camera?.CFrame.Position ?? Vector3.zero).sub(this.origin);
		this.dark = darkness(this.line, eye.Z, now);
		this.moved = this.scenery.step(this.line, now, this.dark);
		this.rock(now);
		this.weather(eye);
		this.warn(now);
		this.spent += os.clock() - began;
		this.frames += 1;
	}

	private rock(now: number): void {
		if (this.wagons.size() < 5) this.find();
		const gone = travelled(this.line, now);
		const lean = leanAt(gone);
		const letGo = this.folder.GetAttribute(LET_GO) as number | undefined;
		for (const { model, index, rest } of this.wagons) {
			const beat = (gone + index * 46) / JOINTS;
			const knock = math.exp(-((beat % 1) * 9)) * LIFTS;
			const roll = math.sin(now * 2.3 + index * 1.7) * ROLLS - lean * LEANS * 0.4;
			const back = index === LAST && letGo !== undefined ? behindBy(now - letGo) : 0;
			model.PivotTo(rest.add(new Vector3(0, -knock, back)).mul(CFrame.Angles(0, 0, roll)));
		}
		const grinds = math.abs(lean) > 0.86;
		this.sparks.forEach((sparks, index) => (sparks.Enabled = grinds && index % 2 === (lean > 0 ? 0 : 1)));
	}

	/** Dark, and every lamp that goes by can be seen on coats and faces. */
	private weather(eye: Vector3): void {
		const { ambient, outdoor, exposure } = this.light;
		const deep = this.dark;
		Lighting.Ambient = ambient.Lerp(Color3.fromRGB(38, 34, 40), deep);
		Lighting.OutdoorAmbient = outdoor.Lerp(Color3.fromRGB(34, 31, 38), deep);
		Lighting.ExposureCompensation = exposure - 0.35 * deep;
		this.dust.Position = this.origin.add(new Vector3(eye.X, eye.Y + 1, eye.Z - 52));
		this.rumble.Volume = 0.45 + 0.5 * deep;
		this.rumble.PlaybackSpeed = 1 + 0.12 * deep;
	}

	private warn(now: number): void {
		const player = Players.LocalPlayer;
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root === undefined) return;
		const z = root.Position.Z - this.origin.Z;
		const bridge = nextBridge(this.line, z, now, WARNS);
		const thing = bridge !== undefined ? this.line.things[bridge.which] : undefined;
		if (bridge !== undefined && bridge.which !== this.whistled) {
			this.whistled = bridge.which;
			this.whistle.Play();
		}
		if (thing !== undefined && secondsTo(this.line, thing, z, now) < 0.12 && this.passed !== bridge!.which) {
			this.passed = bridge!.which;
			playAt("swing heavy", root.Position.add(new Vector3(0, 4, 0)), 2, 0.5);
			if (!isCalm()) this.jolted = now;
		}
		const action = player.FindFirstChild(TRAIN_CONTEXT)?.FindFirstChild(DUCK) as InputAction | undefined;
		if ((action?.GetState() as unknown) === true && bridge !== undefined && bridge.seconds < 1.6)
			this.flatUntil = now + bridge.seconds + 0.3;
		const flat = now < this.flatUntil;
		const counts = bridge !== undefined && bridge.seconds > -0.05 && (flat || isHit(root.Position.Y, false));
		this.hud.show(counts ? math.max(0, bridge.seconds) : undefined, WARNS, flat);
	}
	/** After the camera: a little of the curve, a little of the track. */
	public view(camera: Camera): void {
		if (isCalm()) return;
		const now = Workspace.GetServerTimeNow();
		const gone = travelled(this.line, now);
		const knock = math.exp(-(((gone / JOINTS) % 1) * 8)) * 0.035;
		const jolt = math.max(0, 0.25 - (now - this.jolted)) * 0.5;
		const turn = CFrame.Angles(math.sin(now * 61) * jolt * 0.1, 0, -leanAt(gone) * VIEW_LEANS);
		camera.CFrame = camera.CFrame.mul(new CFrame(0, -knock, 0)).mul(turn);
	}
}

export function startTrainRides(): void {
	let ride: Ride | undefined;
	let on: Instance | undefined;
	RunService.RenderStepped.Connect(() => {
		const here = CollectionService.GetTagged(TRAIN_TAG)[0] as Instance | undefined;
		if (here !== on) {
			ride?.close();
			on = here;
			ride = here !== undefined ? new Ride(here) : undefined;
		}
		ride?.step();
		(_G as { trainRide?: unknown }).trainRide = ride;
	});
	RunService.BindToRenderStep("TrainView", Enum.RenderPriority.Camera.Value + 2, () => {
		const camera = Workspace.CurrentCamera;
		if (camera !== undefined) ride?.view(camera);
	});
}
