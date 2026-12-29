/** Keeps the camera behind the car, and whatever hangs on its hook behind that. Shows the pedals, and lets everybody hear the engine. */

import { TOWED_BY, TOWED_TAG } from "shared/jobs/towing";
import { follow, hookOf } from "shared/jobs/towRules";
import { isCalm } from "client/combat/comfort";
import { DriveHud } from "client/ui/DriveHud";
import { headingOf } from "shared/sim/carMotion";
import {
	DRIVE_FLAGS,
	DRIVE_SLIDE,
	DRIVE_SLOPE,
	DRIVE_SPEED,
	DRIVE_STUCK,
	DRIVE_TOP,
	isHeld,
	PARKED,
	startDriving,
} from "shared/sim/driving";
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
	};
	voice.horn.Volume = 0.7;
	voices.set(root, voice);
	return voice;
}

/** Every car somebody sits in, heard from where it is. */
function soundCars(): void {
	for (const [root, { engine, tires, horn }] of voices) {
		if (root.Parent !== undefined && root.GetAttribute(DRIVE_TOP) !== undefined) continue;
		for (const each of [engine, tires, horn]) each.Destroy();
		voices.delete(root);
	}
	for (const player of Players.GetPlayers()) {
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const top = root?.GetAttribute(DRIVE_TOP) as number | undefined;
		if (root === undefined || top === undefined) continue;
		const voice = voiceOf(root);
		const share = math.clamp(math.abs((root.GetAttribute(DRIVE_SPEED) as number | undefined) ?? 0) / top, 0, 1);
		const slide = math.abs((root.GetAttribute(DRIVE_SLIDE) as number | undefined) ?? 0);
		const stopping = share > 0.35 && (isHeld(player, "Brake") || isHeld(player, "Hand"));
		// Without an engine only the tires are left.
		voice.engine.Volume = root.GetAttribute(DRIVE_SLOPE) !== undefined ? 0 : 0.22 + 0.2 * share;
		voice.engine.PlaybackSpeed = 0.8 + 1.2 * share + (isHeld(player, "Gas") ? 0.15 : 0);
		voice.tires.Volume = math.clamp((slide - SQUEALS) * 1.4 + (stopping ? 0.18 : 0), 0, 0.5);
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

export function startDriveCamera(): void {
	startDriving();
	const hud = new DriveHud();
	RunService.RenderStepped.Connect(() => {
		drawTowed();
		soundCars();
	});
	const player = Players.LocalPlayer;
	let near: number | undefined;
	let lookedAt = 0;
	let backs = 0;
	UserInputService.InputChanged.Connect((input, taken) => {
		const looking = UserInputService.MouseBehavior !== Enum.MouseBehavior.Default;
		if (input.UserInputType === Enum.UserInputType.MouseMovement && looking) lookedAt = os.clock();
		if (input.UserInputType === Enum.UserInputType.Touch && !taken) lookedAt = os.clock();
	});
	RunService.BindToRenderStep("DriveCamera", Enum.RenderPriority.Camera.Value - 1, (dt) => {
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const driving = root?.GetAttribute(DRIVE_TOP) !== undefined;
		if (!driving || root === undefined) {
			if (near !== undefined) {
				player.CameraMinZoomDistance = near;
				player.DevCameraOcclusionMode = Enum.DevCameraOcclusionMode.Zoom;
			}
			near = undefined;
			hud.show(undefined);
			return;
		}
		if (near === undefined) {
			near = player.CameraMinZoomDistance;
			// This close to walls and shutters the camera cannot come nearer, so they turn see-through.
			player.DevCameraOcclusionMode = Enum.DevCameraOcclusionMode.Invisicam;
			player.CameraMinZoomDistance = BACK;
		}
		const speed = (root.GetAttribute(DRIVE_SPEED) as number | undefined) ?? 0;
		const flags = (root.GetAttribute(DRIVE_FLAGS) as number | undefined) ?? 0;
		hud.show({
			speed,
			backing: speed < -0.5,
			parked: bit32.btest(flags, PARKED),
			rolls: root.GetAttribute(DRIVE_SLOPE) !== undefined,
			stuck: root.GetAttribute(DRIVE_STUCK) === true,
		});
		const top = (root.GetAttribute(DRIVE_TOP) as number | undefined) ?? 1;
		player.CameraMinZoomDistance = BACK + (isCalm() ? 0 : BACK_FAST * math.clamp(speed / top, 0, 1));
		// Look where it goes once it is really backing up, not at every tap of the brake.
		backs = speed < -3 ? backs + dt : 0;
		const camera = Workspace.CurrentCamera;
		if (
			camera === undefined ||
			math.abs(speed) < 3 ||
			(speed < 0 && backs < 0.6) ||
			os.clock() - lookedAt < HANDS_OFF
		)
			return;
		const [, yaw] = root.CFrame.ToOrientation();
		const flat = headingOf(yaw)
			.mul(speed < 0 ? -1 : 1)
			.mul(math.cos(LOOKS_DOWN));
		const wanted = flat.sub(new Vector3(0, math.sin(LOOKS_DOWN), 0));
		const look = camera.CFrame.LookVector.Lerp(wanted, 1 - math.exp(-SWINGS * dt));
		if (look.Magnitude < 0.1) return;
		camera.CFrame = CFrame.lookAt(camera.CFrame.Position, camera.CFrame.Position.add(look));
	});
}
