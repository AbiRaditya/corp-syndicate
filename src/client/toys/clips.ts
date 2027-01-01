/** Plays the recordings of the things at home that cannot wait for the server: whatever this player's own hands do. */

const Debris = game.GetService("Debris");
const Workspace = game.GetService("Workspace");

interface Clip {
	readonly ids: ReadonlyArray<number>;
	readonly from: number;
	readonly to: number;
	readonly volume: number;
	readonly pitch: number;
	readonly far: number;
}

export const CLIPS = {
	/** One clean note. Every other one is this one, faster. */
	note: { ids: [9120217950], from: 0.04, to: 2.4, volume: 1.6, pitch: 0.62, far: 75 },
	bag: { ids: [9117969420, 9117968447, 9117967978], from: 0, to: 0.5, volume: 0.9, pitch: 0.92, far: 60 },
	board: { ids: [9117968447], from: 0, to: 0.16, volume: 0.9, pitch: 1.9, far: 50 },
	splash: { ids: [9117946658, 9117942768], from: 0, to: 0.5, volume: 1.1, pitch: 1, far: 60 },
	plunge: { ids: [9117948597], from: 0.05, to: 1.1, volume: 1.4, pitch: 1, far: 70 },
} satisfies Record<string, Clip>;
export type ClipId = keyof typeof CLIPS;

export function playClip(id: ClipId, at: Vector3, pitch = 1, loud = 1): void {
	const clip: Clip = CLIPS[id];
	const spot = new Instance("Attachment");
	spot.Position = at;
	spot.Parent = Workspace.Terrain;
	const sound = new Instance("Sound");
	sound.SoundId = `rbxassetid://${clip.ids[math.random(0, clip.ids.size() - 1)]}`;
	sound.Volume = clip.volume * loud;
	sound.PlaybackSpeed = clip.pitch * pitch;
	sound.PlaybackRegionsEnabled = true;
	sound.PlaybackRegion = new NumberRange(clip.from, clip.to);
	sound.RollOffMinDistance = 10;
	sound.RollOffMaxDistance = clip.far;
	sound.Parent = spot;
	sound.Play();
	Debris.AddItem(spot, (clip.to - clip.from) / (clip.pitch * pitch) + 0.3);
}
