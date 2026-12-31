/** Keeps the camera behind the car, and whatever hangs on its hook behind that. Shows the pedals, and lets everybody hear the engine. */

import { TOWED_BY, TOWED_TAG } from "shared/jobs/towing";
import { follow, hookOf } from "shared/jobs/towRules";
import { isCalm } from "client/combat/comfort";
import { playAt } from "client/combat/sounds";
import { DriveHud } from "client/ui/DriveHud";
import { headingOf } from "shared/sim/carMotion";
import { easeLoad, oneLoopSpeed, voiceFor } from "shared/sim/carVoice";
import { Gearbox, IDLING, runGearbox } from "shared/sim/gearbox";
import { drawSkids, dropSkids } from "client/controllers/skids";
import {
	DRIVE_FEEL,
	DRIVE_FLAGS,
	DRIVE_PACE,
	DRIVE_SAG,
	DRIVE_SLIDE,
	DRIVE_SLOPE,
	DRIVE_SPEED,
	DRIVE_STUCK,
	DRIVE_TOP,
	isHeld,
	PARKED,
	startDriving,
} from "shared/sim/driving";
import { crossesBox, DECOR } from "shared/sim/sight";
import { Spot } from "shared/world/districtLayout";

const CollectionService = game.GetService("CollectionService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");

/** How far back, how high, and how eagerly it swings round. */
const BACK = 21;
/** A little further at full speed, so there is more road to see. */
const BACK_FAST = 4;
const LOOKS_DOWN = math.rad(17);
const SWINGS = 2.6;
const LOOKS_ALONG = 0.7;
/** Degrees wider at full speed, and a little more in a slide. */
const WIDER = 9;
const WIDER_SLIDING = 7;
/** How much of whatever is in the way is taken away, and how quickly. */
const SEE_THROUGH = 0.85;
const FADES = 9;
/** After looking round by hand it stays there for a while. */
const HANDS_OFF = 1.6;

/** Free sounds. The engine loop is made for this: it is played faster with the revs. */
const ENGINE = "rbxassetid://138474360849146";
const TIRES = "rbxassetid://9113661517";
const HORN = "rbxassetid://110523809903348";
/** From here on the tires can be heard. */
const SQUEALS = 0.12;

interface Voice {
	readonly engine: Sound;
	readonly tires: Sound;
	readonly horn: Sound;
	honked: unknown;
	box: Gearbox;
	load: number;
}

const voices = new Map<BasePart, Voice>();

function voiceOf(root: BasePart): Voice {
	const known = voices.get(root);
	if (known !== undefined) return known;
	const make = (name: string, id: string, looped: boolean) => {
		const sound = new Instance("Sound");
		sound.Name = name;
		sound.SoundId = id;
		sound.Looped = looped;
		sound.Volume = 0;
		sound.RollOffMinDistance = 16;
		sound.RollOffMaxDistance = 170;
		sound.Parent = root;
		if (looped) sound.Play();
		return sound;
	};
	const honked = root.Parent?.FindFirstChild("CarShell")?.GetAttribute("Horn");
	const voice: Voice = {
		engine: make("Engine", ENGINE, true),
		tires: make("Tires", TIRES, true),
		horn: make("Horn", HORN, false),
		honked,
		box: IDLING,
		load: 0,
	};
	voice.horn.Volume = 0.7;
	voices.set(root, voice);
	return voice;
}

/** The gear your own car is in. Undefined for anything that has none. */
function gearOf(root: BasePart): number | undefined {
	return root.GetAttribute(DRIVE_FEEL) !== undefined ? voices.get(root)?.box.gear : undefined;
}

/** Every car somebody sits in, heard from where it is. */
function soundCars(dt: number): void {
	for (const [root, { engine, tires, horn }] of voices) {
		if (root.Parent !== undefined && root.GetAttribute(DRIVE_TOP) !== undefined) continue;
		for (const each of [engine, tires, horn]) each.Destroy();
		dropSkids(root);
		voices.delete(root);
	}
	for (const player of Players.GetPlayers()) {
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const top = root?.GetAttribute(DRIVE_TOP) as number | undefined;
		if (root === undefined || top === undefined) continue;
		const voice = voiceOf(root);
		lightBrakes(player, root);
		const speed = (root.GetAttribute(DRIVE_SPEED) as number | undefined) ?? 0;
		const share = math.clamp(math.abs(speed) / top, 0, 1);
		const slide = math.abs((root.GetAttribute(DRIVE_SLIDE) as number | undefined) ?? 0);
		const stopping = share > 0.35 && (isHeld(player, "Brake") || isHeld(player, "Hand"));
		// Without an engine only the tires are left.
		voice.engine.Volume = root.GetAttribute(DRIVE_SLOPE) !== undefined ? 0 : 0.22 + 0.2 * share;
		voice.engine.PlaybackSpeed = 0.8 + 1.2 * share + (isHeld(player, "Gas") ? 0.15 : 0);
		voice.tires.Volume = math.clamp((slide - SQUEALS) * 1.4 + (stopping ? 0.18 : 0), 0, 0.5);
		if (root.GetAttribute(DRIVE_FEEL) !== undefined) {
			// A car with gears is heard changing them.
			const gas = isHeld(player, "Gas");
			voice.load = easeLoad(voice.load, gas, dt);
			voice.box = runGearbox(voice.box, speed / top, gas, dt);
			const { pulling, coasting, squeal } = voiceFor({
				box: voice.box,
				load: voice.load,
				share,
				slide,
				stopping,
			});
			let loud = 0;
			for (const { gain } of [...pulling, ...coasting]) loud += gain * gain;
			voice.engine.Volume = 0.6 * math.sqrt(loud);
			voice.engine.PlaybackSpeed = oneLoopSpeed(voice.box.revs);
			voice.tires.Volume = squeal.gain;
			voice.tires.PlaybackSpeed = squeal.speed;
			drawSkids(root, slide, stopping);
		}
		const honk = player.Character?.FindFirstChild("CarShell")?.GetAttribute("Horn");
		if (honk !== undefined && honk !== voice.honked) voice.horn.Play();
		voice.honked = honk;
	}
}

const hanging = new Map<PVInstance, Spot>();

/** Swing towed cars round behind whoever pulls them. */
function drawTowed(): void {
	for (const [car] of hanging) if (car.Parent === undefined) hanging.delete(car);
	for (const car of CollectionService.GetTagged(TOWED_TAG)) {
		if (!car.IsA("PVInstance")) continue;
		const id = car.GetAttribute(TOWED_BY) as number | undefined;
		const root = Players.GetPlayers()
			.find((each) => each.UserId === id)
			?.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		if (root === undefined) continue;
		const now = car.GetPivot().Position;
		const { LookVector, Position } = root.CFrame;
		const hook = hookOf({ x: Position.X, z: Position.Z }, { x: LookVector.X, z: LookVector.Z });
		const at = follow(hanging.get(car) ?? { x: now.X, z: now.Z }, hook);
		hanging.set(car, at);
		const place = new Vector3(at.x, now.Y, at.z);
		car.PivotTo(CFrame.lookAt(place, new Vector3(hook.x, now.Y, hook.z)));
	}
}

/** Whatever stands between the camera and the car, and how much of it has been taken away. */
const faded = new Map<BasePart, number>();

/** Lamps, hoods and signs, which Roblox leaves out when it looks for something in the way. */
let hiding: ReadonlyArray<BasePart> = [];
let lookedFor = 0;
const LOOKS_EVERY = 0.1;
const NEARBY = 60;

function decorBetween(eye: Vector3, ends: ReadonlyArray<Vector3>): ReadonlyArray<BasePart> {
	if (os.clock() - lookedFor < LOOKS_EVERY) return hiding;
	lookedFor = os.clock();
	hiding = CollectionService.GetTagged(DECOR).filter((part): part is BasePart => {
		if (!part.IsA("BasePart") || part.Position.sub(eye).Magnitude > NEARBY) return false;
		const half = part.Size.div(2).add(Vector3.one.mul(0.6));
		const from = part.CFrame.PointToObjectSpace(eye);
		return ends.some((spot) => crossesBox(half, from, part.CFrame.PointToObjectSpace(spot)));
	});
	return hiding;
}

/** Posts, gates and crew in the way turn see-through, and come back when they are not. */
function clearView(camera: Camera, eye: Vector3, root: BasePart | undefined, dt: number): void {
	const wanted = new Set<BasePart>();
	if (root !== undefined) {
		const { Position, CFrame: at } = root;
		const ends = [
			Position,
			at.mul(new Vector3(2.4, 1, 5)),
			at.mul(new Vector3(-2.4, 1, 5)),
			at.mul(new Vector3(0, 2, -4)),
		];
		const ignore = root.Parent !== undefined ? [root.Parent] : [];
		const near = Workspace.GetPartBoundsInRadius(eye, 2.5);
		for (const part of [...camera.GetPartsObscuringTarget(ends, ignore), ...near, ...decorBetween(eye, ends)]) {
			// Never the ground it stands on.
			if (!part.IsA("BasePart") || part.Transparency >= 0.9) continue;
			if (root.Parent !== undefined && part.IsDescendantOf(root.Parent)) continue;
			if (part.Position.Y + part.Size.Y / 2 > Position.Y - 2) wanted.add(part);
		}
	}
	for (const part of wanted) if (!faded.has(part)) faded.set(part, 0);
	for (const [part, share] of faded) {
		const shown = math.clamp(share + (wanted.has(part) ? dt : -dt) * FADES, 0, SEE_THROUGH);
		if (part.Parent === undefined || (shown <= 0 && !wanted.has(part))) {
			part.LocalTransparencyModifier = 0;
			faded.delete(part);
			continue;
		}
		part.LocalTransparencyModifier = shown;
		faded.set(part, shown);
	}
}

const dust = new Instance("Attachment");

/** Dust from under the wheels, and a thump that can be heard. */
function puff(root: BasePart, hard: number): void {
	playAt(hard > 8 ? "thump" : "block metal", root.Position, math.clamp(hard / 12, 0.3, 1), 0.7);
	if (dust.FindFirstChildOfClass("ParticleEmitter") === undefined) {
		const cloud = new Instance("ParticleEmitter");
		cloud.Enabled = false;
		cloud.Color = new ColorSequence(Color3.fromRGB(150, 140, 126));
		cloud.Lifetime = new NumberRange(0.35, 0.7);
		cloud.Speed = new NumberRange(6, 14);
		cloud.SpreadAngle = new Vector2(180, 20);
		cloud.Size = new NumberSequence(1.2, 4);
		cloud.Transparency = new NumberSequence(0.45, 1);
		cloud.Parent = dust;
		dust.Parent = Workspace.Terrain;
	}
	dust.WorldPosition = root.Position.sub(new Vector3(0, 2.6, 0));
	dust.FindFirstChildOfClass("ParticleEmitter")?.Emit(math.floor(8 + hard * 1.5));
}

const LIT = Color3.fromRGB(255, 46, 34);
const UNLIT = Color3.fromRGB(104, 26, 24);

/** Brake lights answer the pedal, on every car. */
function lightBrakes(player: Player, root: BasePart): void {
	const on = isHeld(player, "Brake") || isHeld(player, "Hand");
	for (const model of root.Parent?.GetChildren() ?? []) {
		if (!model.IsA("Model")) continue;
		for (const part of model.GetChildren()) {
			if (part.Name !== "CarBrakes" || !part.IsA("BasePart")) continue;
			part.Color = on ? LIT : UNLIT;
			part.Material = on ? Enum.Material.Neon : Enum.Material.SmoothPlastic;
		}
	}
}

/** Looks from behind and above, wherever the driver turns the camera, and never comes closer because of a wall. */
class ChaseView {
	private back = BACK;
	private height: number | undefined;
	private pace = 0;
	/** What the camera had before. */
	private field: number | undefined;
	/** Kept here, because the fighting view puts its own back every frame. */
	private wide: number | undefined;

	public stop(camera: Camera | undefined, dt: number): void {
		if (camera !== undefined && this.field !== undefined) camera.FieldOfView = this.field;
		this.field = undefined;
		this.wide = undefined;
		this.height = undefined;
		this.back = BACK;
		if (camera !== undefined && faded.size() > 0) clearView(camera, camera.CFrame.Position, undefined, dt);
	}

	public step(camera: Camera, root: BasePart, dt: number): void {
		const number = (name: string) => (root.GetAttribute(name) as number | undefined) ?? 0;
		const share = math.clamp(number(DRIVE_SPEED) / math.max(1, number(DRIVE_TOP)), 0, 1);
		const calm = isCalm();
		const ease = (speed: number) => 1 - math.exp(-speed * dt);
		this.back += (BACK + (calm ? 0 : BACK_FAST * share) - this.back) * ease(3);
		if (root.GetAttribute(DRIVE_FEEL) !== undefined && !calm) {
			this.field ??= camera.FieldOfView;
			this.wide ??= this.field;
			const wanted = this.field + WIDER * share * share + WIDER_SLIDING * math.abs(number(DRIVE_SLIDE));
			this.wide += (wanted - this.wide) * ease(4);
			camera.FieldOfView = this.wide;
		}
		// It follows a jump a little late, so the car is seen to rise and to land.
		this.height =
			this.height === undefined ? root.Position.Y : this.height + (root.Position.Y - this.height) * ease(9);
		const pace = number(DRIVE_PACE);
		if (pace - this.pace > 3) puff(root, pace - this.pace);
		this.pace = pace;
		const shake = calm ? 0 : number(DRIVE_SAG) * 0.6;
		const focus = new Vector3(root.Position.X, this.height + 2.4 - shake, root.Position.Z);
		const look = camera.CFrame.LookVector;
		const eye = focus.sub(look.mul(this.back));
		const clear = new Vector3(eye.X, math.max(eye.Y, root.Position.Y - 1), eye.Z);
		camera.CFrame = CFrame.lookAt(clear, focus);
		camera.Focus = new CFrame(focus);
		clearView(camera, clear, root, dt);
	}
}

export function startDriveCamera(): void {
	startDriving();
	const hud = new DriveHud();
	const player = Players.LocalPlayer;
	const view = new ChaseView();
	RunService.RenderStepped.Connect((dt) => {
		drawTowed();
		soundCars(dt);
	});
	/** Missing while nobody sits in a car here. */
	const seat = () => {
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		return root?.GetAttribute(DRIVE_TOP) !== undefined ? root : undefined;
	};
	let near: number | undefined;
	let lookedAt = 0;
	let backs = 0;
	UserInputService.InputChanged.Connect((input, taken) => {
		const looking = UserInputService.MouseBehavior !== Enum.MouseBehavior.Default;
		if (input.UserInputType === Enum.UserInputType.MouseMovement && looking) lookedAt = os.clock();
		if (input.UserInputType === Enum.UserInputType.Touch && !taken) lookedAt = os.clock();
	});
	RunService.BindToRenderStep("DriveCamera", Enum.RenderPriority.Camera.Value - 1, (dt) => {
		const root = seat();
		if (root === undefined) {
			hud.show(undefined);
			if (near !== undefined) player.CameraMinZoomDistance = near;
			near = undefined;
			return;
		}
		if (near === undefined) {
			near = player.CameraMinZoomDistance;
			player.CameraMinZoomDistance = BACK;
		}
		const speed = (root.GetAttribute(DRIVE_SPEED) as number | undefined) ?? 0;
		const flags = (root.GetAttribute(DRIVE_FLAGS) as number | undefined) ?? 0;
		const rolls = root.GetAttribute(DRIVE_SLOPE) !== undefined;
		// What the road says, not the wheels: leaning on a wall is standing still.
		const real = root.AssemblyLinearVelocity.mul(new Vector3(1, 0, 1)).Magnitude;
		hud.show({
			speed: math.sign(speed) * math.min(math.abs(speed), real),
			backing: speed < -0.5,
			parked: bit32.btest(flags, PARKED),
			rolls,
			stuck: root.GetAttribute(DRIVE_STUCK) === true,
			gear: gearOf(root),
		});
		// Look where it goes once it is really backing up, not at every tap of the brake.
		backs = speed < -3 ? backs + dt : 0;
		const camera = Workspace.CurrentCamera;
		if (camera === undefined || os.clock() - lookedAt < HANDS_OFF) return;
		// The turntable turns a car that stands still, and the view comes along.
		if ((!rolls && math.abs(speed) < 3) || (speed < 0 && backs < 0.6)) return;
		const [, yaw] = root.CFrame.ToOrientation();
		// In a slide it looks where the car goes, so you see its flank and the way out.
		const slide =
			root.GetAttribute(DRIVE_FEEL) !== undefined
				? ((root.GetAttribute(DRIVE_SLIDE) as number | undefined) ?? 0)
				: 0;
		const flat = headingOf(yaw + slide * LOOKS_ALONG)
			.mul(speed < -3 ? -1 : 1)
			.mul(math.cos(LOOKS_DOWN));
		const wanted = flat.sub(new Vector3(0, math.sin(LOOKS_DOWN), 0));
		const look = camera.CFrame.LookVector.Lerp(wanted, 1 - math.exp(-SWINGS * dt));
		if (look.Magnitude < 0.1) return;
		camera.CFrame = CFrame.lookAt(camera.CFrame.Position, camera.CFrame.Position.add(look));
	});
	RunService.BindToRenderStep("DriveView", Enum.RenderPriority.Camera.Value + 1, (dt) => {
		const [root, camera] = [seat(), Workspace.CurrentCamera];
		if (root === undefined || camera === undefined) view.stop(camera, dt);
		else view.step(camera, root, dt);
	});
}
