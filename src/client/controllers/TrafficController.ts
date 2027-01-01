/** Draws every car somebody else drives, lets it be heard, and keeps whoever is after you in the mirror. */

import { playAt } from "client/combat/sounds";
import { isCalm } from "client/combat/comfort";
import { MirrorHud } from "client/ui/MirrorHud";
import { carBox, overlap, seenFrom } from "shared/chase/boxes";
import { Ghost } from "shared/chase/ghost";
import { CarState, ROAD_CAR_ID, ROAD_CAR_TAG, unpackCars } from "shared/chase/wire";
import { waitForTraffic } from "shared/remotes";
import { DRIVE_KNOCKED, DRIVE_TOP, DRIVE_YAW } from "shared/sim/driving";

const CollectionService = game.GetService("CollectionService");
const Players = game.GetService("Players");
const RunService = game.GetService("RunService");
const Workspace = game.GetService("Workspace");

const ENGINE = "rbxassetid://138474360849146";
const TIRES = "rbxassetid://9113661517";
const HORN = "rbxassetid://110523809903348";
/** Silence this long, and the car is not there any more. */
const FORGOTTEN = 3;
const LEANS = 0.087;
const DIPS = 0.045;
const TOP = 38;
/** Two cars never stand in each other on a screen, whatever the guess says. */
const MOST_APART = 4;

interface Shown {
	readonly ghost: Ghost;
	readonly model: Model;
	readonly middle: BasePart;
	readonly engine: Sound;
	readonly tires: Sound;
	readonly horn: Sound;
	readonly smoke: ParticleEmitter;
	readonly lamp: SpotLight;
	readonly color: Color3;
	honks: boolean;
	heardAt: number;
}

const walls = new RaycastParams();
walls.FilterType = Enum.RaycastFilterType.Exclude;

/** A guess ends at the first wall. */
function clip(from: Vector3, to: Vector3): Vector3 {
	const way = to.sub(from);
	if (way.Magnitude < 1) return to;
	const hit = Workspace.Raycast(from, way.add(way.Unit.mul(5)), walls);
	if (hit === undefined || hit.Normal.Y > 0.6) return to;
	return from.add(way.Unit.mul(math.min(way.Magnitude, math.max(0, hit.Distance - 5.2))));
}

function sound(name: string, id: string, looped: boolean, parent: Instance): Sound {
	const made = new Instance("Sound");
	made.Name = name;
	made.SoundId = id;
	made.Looped = looped;
	made.Volume = 0;
	made.RollOffMinDistance = 14;
	made.RollOffMaxDistance = 150;
	made.Parent = parent;
	if (looped) made.Play();
	return made;
}

function show(model: Model, state: CarState, seenAt: number, now: number): Shown | undefined {
	const middle = model.PrimaryPart;
	if (middle === undefined) return undefined;
	const smoke = new Instance("ParticleEmitter");
	smoke.Enabled = false;
	smoke.Rate = 26;
	smoke.Color = new ColorSequence(Color3.fromRGB(206, 204, 200));
	smoke.Lifetime = new NumberRange(0.7, 1.3);
	smoke.Speed = new NumberRange(4, 8);
	smoke.SpreadAngle = new Vector2(24, 24);
	smoke.Size = new NumberSequence(1.4, 5);
	smoke.Transparency = new NumberSequence(0.35, 1);
	const hood = new Instance("Attachment");
	hood.Position = new Vector3(0, 1, -4);
	hood.Parent = middle;
	smoke.Parent = hood;
	const lamp = new Instance("SpotLight");
	lamp.Face = Enum.NormalId.Front;
	lamp.Range = 46;
	lamp.Angle = 60;
	lamp.Brightness = 1.2;
	lamp.Color = Color3.fromRGB(255, 238, 200);
	lamp.Parent = middle;
	const paint = model.FindFirstChild("CarBody", true);
	return {
		ghost: new Ghost(state, seenAt, now),
		model,
		middle,
		engine: sound("Engine", ENGINE, true, middle),
		tires: sound("Tires", TIRES, true, middle),
		horn: sound("Horn", HORN, false, middle),
		smoke,
		lamp,
		color: paint?.IsA("BasePart") === true ? paint.Color : Color3.fromRGB(40, 42, 48),
		honks: false,
		heardAt: now,
	};
}

function voice(shown: Shown, state: CarState): void {
	const share = math.clamp(math.abs(state.motion.speed) / TOP, 0, 1.3);
	const { engine, tires, horn, smoke, lamp } = shown;
	const coming = state.sign === "charges" || state.sign === "warns";
	engine.Volume = 0.2 + 0.25 * share + (coming ? 0.25 : 0);
	engine.PlaybackSpeed = 0.75 + 1.1 * share + (coming ? 0.3 : 0);
	tires.Volume = math.clamp(
		(math.abs(state.motion.slide) - 0.12) * 1.4 + (state.pedals.brake && share > 0.4 ? 0.2 : 0),
		0,
		0.5,
	);
	if (state.sign === "warns" && !shown.honks) {
		horn.Volume = 0.9;
		horn.Play();
	}
	shown.honks = state.sign === "warns";
	smoke.Enabled = state.sign === "dazed" || state.sign === "gone";
	lamp.Brightness = coming ? 3.4 : 1.2;
}

export function startTraffic(): void {
	const cars = new Map<number, Shown>();
	const mirror = new MirrorHud();
	const player = Players.LocalPlayer;
	/** How far ahead of the news this screen was, for whoever measures. */
	let ahead = 0;
	waitForTraffic().OnClientEvent.Connect((packed: unknown) => {
		const news = unpackCars(packed);
		if (news === undefined) return;
		const now = time();
		ahead = now - news.time;
		for (const state of news.cars) {
			const known = cars.get(state.id);
			if (known !== undefined) {
				known.heardAt = now;
				known.ghost.push(state, news.time, now, clip);
				continue;
			}
			const model = CollectionService.GetTagged(ROAD_CAR_TAG).find(
				(each) => each.GetAttribute(ROAD_CAR_ID) === state.id,
			);
			if (model === undefined || !model.IsA("Model")) continue;
			const shown = show(model, state, news.time, now);
			if (shown !== undefined) cars.set(state.id, shown);
		}
	});
	let knocked: unknown;
	let shakeUntil = 0;
	RunService.RenderStepped.Connect((dt) => {
		const now = time();
		const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
		const driving = root !== undefined && root.GetAttribute(DRIVE_TOP) !== undefined;
		const mine = driving ? { x: root.Position.X, z: root.Position.Z } : undefined;
		const yaw = (root?.GetAttribute(DRIVE_YAW) as number | undefined) ?? 0;
		for (const [id, shown] of cars) {
			if (shown.model.Parent !== undefined && now - shown.heardAt < FORGOTTEN) continue;
			for (const each of [shown.engine, shown.tires, shown.horn, shown.smoke, shown.lamp]) each.Destroy();
			cars.delete(id);
		}
		const followers = [];
		for (const [id, shown] of cars) {
			const { ghost, model } = shown;
			const state = ghost.sign();
			const pose = ghost.pose(now, clip);
			let { at } = pose;
			if (mine !== undefined) {
				const push = overlap(carBox({ x: at.X, z: at.Z }, pose.yaw), carBox(mine, yaw));
				if (push !== undefined) {
					const by = math.min(MOST_APART, push.depth);
					at = at.add(new Vector3(push.x * by, 0, push.z * by));
				}
			}
			const share = math.clamp(pose.motion.speed / TOP, -1, 1);
			const dips = state.pedals.brake && share > 0.1 ? -DIPS : 0;
			const sway = CFrame.Angles(pose.pitch + dips, 0, pose.motion.wheel * share * LEANS);
			model.PivotTo(new CFrame(at).mul(CFrame.Angles(0, pose.yaw, 0)).mul(sway));
			voice(shown, state);
			if (mine === undefined || state.sign === "traffic") continue;
			const { front, right } = seenFrom(mine, yaw, { x: at.X, z: at.Z });
			followers.push({ id, color: shown.color, front, right, sign: state.sign, nerve: state.nerve });
		}
		mirror.show(driving ? followers : undefined, dt);
		const felt = root?.GetAttribute(DRIVE_KNOCKED);
		if (felt !== undefined && felt !== knocked && root !== undefined) {
			playAt("thump", root.Position, 1, 0.8);
			playAt("block metal", root.Position, 0.8, 0.7);
			if (!isCalm()) shakeUntil = now + 0.3;
		}
		knocked = felt;
		(_G as { trafficAhead?: number }).trafficAhead = ahead;
	});
	RunService.BindToRenderStep("KnockShake", Enum.RenderPriority.Camera.Value + 3, () => {
		const camera = Workspace.CurrentCamera;
		const left = shakeUntil - time();
		if (left <= 0 || camera === undefined) return;
		const by = left * 2.2;
		const turn = CFrame.Angles(
			math.sin(left * 70) * by * 0.03,
			math.cos(left * 57) * by * 0.03,
			math.sin(left * 63) * by * 0.05,
		);
		camera.CFrame = camera.CFrame.mul(turn);
	});
	// Their bodies belong to the server. Guessing about them as well would only cost time.
	const leaveAlone = (each: Instance) => {
		if (each.Name === "RoadCarShell" && each.IsA("BasePart"))
			RunService.SetPredictionMode(each, Enum.PredictionMode.Off);
	};
	Workspace.DescendantAdded.Connect(leaveAlone);
}
