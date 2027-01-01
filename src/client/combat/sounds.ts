/** Everything a fight sounds like. Free sounds from Roblox's own library, by ProSoundEffects unless noted. */

const ContentProvider = game.GetService("ContentProvider");
const Debris = game.GetService("Debris");
const TweenService = game.GetService("TweenService");
const Workspace = game.GetService("Workspace");

const FADES = 0.35;

interface Noise {
	/** One is picked at random, so nothing repeats exactly. */
	readonly ids: ReadonlyArray<number>;
	readonly volume: number;
	readonly speed: number;
	/** Seconds after which it is faded out. */
	readonly cut?: number;
}

export const NOISES = {
	"swing light": { ids: [9119738189, 9119740790], volume: 0.35, speed: 1 },
	"swing long": { ids: [9114164480, 9116903486], volume: 0.4, speed: 0.9 },
	"swing heavy": { ids: [9120728815, 9120728883, 9120729007], volume: 0.55, speed: 0.95 },
	punch: { ids: [9117969687, 9117969717, 9117969584], volume: 0.7, speed: 1.05 },
	"punch heavy": { ids: [9117969878, 9117970227], volume: 0.95, speed: 0.85 },
	thump: { ids: [9113575294, 9113573987, 9113572282], volume: 0.75, speed: 0.9 },
	"wood crack": { ids: [9113302973, 9113303123, 9113303305], volume: 0.55, speed: 0.95 },
	"block hands": { ids: [9113520613, 9113520892], volume: 0.6, speed: 0.9 },
	"block wood": { ids: [9113321150, 9113321143, 9113321153], volume: 0.5, speed: 0.9 },
	"block metal": { ids: [9116524438, 9116524452], volume: 0.5, speed: 1.05 },
	parry: { ids: [9119072660, 9119072674], volume: 0.55, speed: 1.25 },
	break: { ids: [9113225986, 9113225979, 9113225985], volume: 0.75, speed: 1.05 },
	fall: { ids: [9113480915, 9113480917, 9113481839], volume: 0.75, speed: 1 },
	pistol: { ids: [9117399569, 9117402631], volume: 0.8, speed: 1 },
	// The library has no clean shotgun blast, so this one is from another free pack.
	shotgun: { ids: [96109655199855], volume: 0.9, speed: 1 },
	"reload pistol": { ids: [9113104176], volume: 0.5, speed: 1 },
	"reload shotgun": { ids: [9114702107], volume: 0.5, speed: 0.95 },
	shells: { ids: [9113105142, 9113105344, 9113105443], volume: 0.22, speed: 1.1 },
	"bullet wall": { ids: [9118597462, 9118597103], volume: 0.35, speed: 1.2 },
	step: { ids: [9118683884], volume: 0.3, speed: 1.1 },
	alarm: { ids: [12221990], volume: 0.9, speed: 0.8 },
	// Sneaking: a bolt on a stone floor, a receiver, and how worried somebody is.
	bolt: { ids: [9113105142, 9113105344], volume: 0.7, speed: 0.8 },
	steam: { ids: [9125579343, 9125579780, 9125580555], volume: 0.6, speed: 1.1, cut: 1.6 },
	chain: { ids: [9113760343, 9116791182], volume: 0.8, speed: 1.1 },
	phone: { ids: [9117304268], volume: 0.8, speed: 1 },
	hiss: { ids: [4772620521], volume: 0.5, speed: 1 },
	wonders: { ids: [9119978223, 9119979594], volume: 0.7, speed: 1 },
	searches: { ids: [9119978222, 9119981671], volume: 1, speed: 0.72 },
	knows: { ids: [9119072660], volume: 0.9, speed: 0.6 },
	// Things in a room.
	grab: { ids: [9118683884], volume: 0.4, speed: 0.8 },
	smash: { ids: [9126242477, 9126242455, 9126242748], volume: 0.8, speed: 1.1, cut: 1.6 },
	crash: { ids: [9126242263, 9126241488, 9126241726], volume: 1, speed: 0.85, cut: 2.4 },
	pan: { ids: [9125782644, 9125781216, 9125782020], volume: 0.9, speed: 0.95, cut: 1.4 },
	tin: { ids: [9117197556, 9117197553, 9117197322], volume: 0.6, speed: 1.1, cut: 1.2 },
	lid: { ids: [9116630454, 9116630455, 9116630729], volume: 0.7, speed: 1.1, cut: 1.6 },
	iron: { ids: [9120187277, 9120187059, 9120187693], volume: 0.7, speed: 1, cut: 1.4 },
	sack: { ids: [9113470802, 9113470969], volume: 0.8, speed: 0.9 },
	paper: { ids: [9120647258, 9120648102, 9120647263], volume: 0.7, speed: 1.15 },
	glass: { ids: [9114590297, 9114590265, 9114592245], volume: 0.8, speed: 1.05, cut: 2 },
	roll: { ids: [9117621949], volume: 0.9, speed: 0.6 },
	bump: { ids: [9116887596, 9116889970, 9116889113], volume: 0.8, speed: 1, cut: 1.4 },
	wood: { ids: [9113481220, 9113481839, 9113481976], volume: 0.9, speed: 0.85 },
	creak: { ids: [9114493757, 9114495280, 9114496277], volume: 0.9, speed: 0.75 },
	slam: { ids: [9120371080, 9120370628, 9120370865], volume: 1, speed: 1, cut: 1.2 },
	water: { ids: [9126201048, 9126200837, 9126201111], volume: 0.9, speed: 1, cut: 2.6 },
	clunk: { ids: [9119717286, 9119717074, 9119717089], volume: 0.9, speed: 0.85 },
} satisfies Record<string, Noise>;
export type NoiseName = keyof typeof NOISES;

function make(name: NoiseName, loudness: number, pitch: number): Sound {
	const noise: Noise = NOISES[name];
	const sound = new Instance("Sound");
	sound.SoundId = `rbxassetid://${noise.ids[math.random(0, noise.ids.size() - 1)]}`;
	sound.Volume = noise.volume * loudness;
	sound.PlaybackSpeed = noise.speed * pitch * (0.94 + math.random() * 0.12);
	return sound;
}

/** Recordings that go on for longer than what they are for. */
function fadeOut(name: NoiseName, sound: Sound): void {
	const noise: Noise = NOISES[name];
	if (noise.cut === undefined) return;
	const fade = new TweenInfo(FADES, Enum.EasingStyle.Linear);
	task.delay(math.max(0, noise.cut - FADES), () => TweenService.Create(sound, fade, { Volume: 0 }).Play());
}

export function playAt(name: NoiseName, position: Vector3, loudness = 1, pitch = 1): void {
	const holder = new Instance("Attachment");
	holder.WorldPosition = position;
	holder.Parent = Workspace.Terrain;
	const sound = make(name, loudness, pitch);
	sound.RollOffMinDistance = 14;
	sound.RollOffMaxDistance = 160;
	sound.Parent = holder;
	sound.Play();
	fadeOut(name, sound);
	Debris.AddItem(holder, 3);
}

/** Heard from something that moves, for as long as it exists. */
export function playOn(name: NoiseName, holder: BasePart, seconds: number): void {
	const sound = make(name, 1, 1);
	sound.RollOffMinDistance = 14;
	sound.RollOffMaxDistance = 130;
	sound.Parent = holder;
	sound.Play();
	Debris.AddItem(sound, seconds);
}

/** Heard wherever the player is. */
export function playEverywhere(name: NoiseName): void {
	const sound = make(name, 1, 1);
	sound.Parent = Workspace;
	sound.Play();
	Debris.AddItem(sound, 3);
}

/** Fetched before the first fight, so the first punch is not silent. */
export function loadSounds(): void {
	const sounds = new Array<Instance>();
	for (const [, noise] of pairs(NOISES)) {
		for (const id of noise.ids) {
			const sound = new Instance("Sound");
			sound.SoundId = `rbxassetid://${id}`;
			sounds.push(sound);
		}
	}
	task.spawn(() => pcall(() => ContentProvider.PreloadAsync(sounds)));
}
