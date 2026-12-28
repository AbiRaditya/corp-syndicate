/** Tracers, flashes and sounds. Nothing here changes the game. */

import { allFighters } from "client/world";
import { EffectName, RemoteName, waitForRemote } from "shared/remotes";

const Debris = game.GetService("Debris");
const Players = game.GetService("Players");
const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");

/** Sounds that ship with Roblox, until there are real ones: [file, speed, volume]. */
const SOUNDS: Record<EffectName, readonly [string, number, number]> = {
	shot: ["paintball.wav", 1.5, 0.5],
	swing: ["snap.mp3", 0.6, 0.25],
	hit: ["snap.mp3", 1.3, 0.5],
	down: ["splat.wav", 0.7, 0.5],
	shove: ["bass.wav", 1.6, 0.6],
	reload: ["switch.wav", 0.9, 0.5],
	alarm: ["electronicpingshort.wav", 0.8, 0.9],
};

function visual(name: string, size: Vector3, color: Color3, seconds: number): Part {
	const part = new Instance("Part");
	part.Name = name;
	part.Size = size;
	part.Color = color;
	part.Material = Enum.Material.Neon;
	part.Anchored = true;
	part.CanCollide = false;
	part.CanQuery = false;
	part.CanTouch = false;
	part.CastShadow = false;
	part.Parent = Workspace;
	TweenService.Create(part, new TweenInfo(seconds), { Transparency: 1 }).Play();
	Debris.AddItem(part, seconds + 0.05);
	return part;
}

function playAt(effect: EffectName, position: Vector3): void {
	const [file, speed, volume] = SOUNDS[effect];
	const holder = new Instance("Attachment");
	holder.WorldPosition = position;
	holder.Parent = Workspace.Terrain;
	const sound = new Instance("Sound");
	sound.SoundId = `rbxasset://sounds/${file}`;
	sound.PlaybackSpeed = speed;
	sound.Volume = volume;
	sound.RollOffMaxDistance = 160;
	sound.Parent = holder;
	sound.Play();
	Debris.AddItem(holder, 2);
}

/** Three rings, heard wherever the player is. */
function ringAlarm(): void {
	const [file, speed, volume] = SOUNDS.alarm;
	for (let i = 0; i < 3; i++) {
		task.delay(i * 0.8, () => {
			const sound = new Instance("Sound");
			sound.SoundId = `rbxasset://sounds/${file}`;
			sound.PlaybackSpeed = speed;
			sound.Volume = volume;
			sound.Parent = Workspace;
			sound.Play();
			Debris.AddItem(sound, 2);
		});
	}
}

function drawShot(from: Vector3, ends: ReadonlyArray<Vector3>): void {
	visual("Flash", new Vector3(0.7, 0.7, 0.7), Color3.fromRGB(255, 214, 130), 0.07).Position = from;
	for (const to of ends) {
		const along = to.sub(from);
		if (along.Magnitude < 1) continue;
		const tracer = visual("Tracer", new Vector3(0.07, 0.07, along.Magnitude), Color3.fromRGB(255, 226, 170), 0.1);
		tracer.CFrame = CFrame.lookAt(from.add(along.div(2)), to);
	}
}

function flashBody(id: string): void {
	const model = allFighters().find((each) => each.id === id)?.model;
	if (model === undefined) return;
	const glow = new Instance("Highlight");
	glow.FillColor = Color3.fromRGB(255, 255, 255);
	glow.FillTransparency = 0.45;
	glow.OutlineTransparency = 1;
	glow.DepthMode = Enum.HighlightDepthMode.Occluded;
	glow.Adornee = model;
	glow.Parent = Players.LocalPlayer.FindFirstChild("PlayerGui");
	Debris.AddItem(glow, 0.12);
}

export function startEffects(): void {
	waitForRemote(RemoteName.Effect).OnClientEvent.Connect((name, position, extra, id) => {
		const effect = name as EffectName;
		if (effect === "alarm") {
			ringAlarm();
			return;
		}
		playAt(effect, position as Vector3);
		if (effect === "shot") drawShot(position as Vector3, extra as ReadonlyArray<Vector3>);
		if (effect === "hit" || effect === "down") flashBody(id as string);
	});
}
