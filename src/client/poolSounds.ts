/** What a pool table sounds like. Real recordings from Roblox's own library, cut short and turned down. */

import { Noise } from "shared/family/pool/physics";

const Debris = game.GetService("Debris");
const Workspace = game.GetService("Workspace");

type Kind = Noise["kind"] | "cue";
interface Clip {
	readonly id: string;
	/** Which part of the recording, in seconds. */
	readonly from: number;
	readonly to: number;
	readonly volume: number;
	readonly pitch: number;
}
const CLIPS: Record<Kind, Clip> = {
	ball: { id: "rbxassetid://9113439770", from: 0, to: 0.22, volume: 0.9, pitch: 1.1 },
	cushion: { id: "rbxassetid://9113440622", from: 0, to: 0.3, volume: 0.5, pitch: 0.9 },
	pocket: { id: "rbxassetid://9113440622", from: 0, to: 0.7, volume: 0.9, pitch: 0.66 },
	cue: { id: "rbxassetid://9113441111", from: 0, to: 0.25, volume: 0.8, pitch: 1 },
};
/** Softer than this is not worth a sound. */
const HUSH = 0.03;
/** A break is one crack and a rattle, not a hundred sounds. */
const MOST_AT_ONCE = 5;
let playing = 0;

export function playPool(kind: Kind, at: Vector3, loud: number): void {
	if (loud < HUSH || playing >= MOST_AT_ONCE) return;
	const { from, id, pitch, to, volume } = CLIPS[kind];
	const spot = new Instance("Attachment");
	spot.Position = at;
	spot.Parent = Workspace.Terrain;
	const sound = new Instance("Sound");
	sound.SoundId = id;
	sound.Volume = volume * math.sqrt(loud);
	sound.PlaybackSpeed = pitch * (0.95 + math.random() * 0.1);
	sound.PlaybackRegionsEnabled = true;
	sound.PlaybackRegion = new NumberRange(from, to);
	sound.RollOffMaxDistance = 60;
	sound.RollOffMinDistance = 8;
	sound.Parent = spot;
	sound.Play();
	playing += 1;
	task.delay(0.12, () => {
		playing -= 1;
	});
	Debris.AddItem(spot, 2);
}
