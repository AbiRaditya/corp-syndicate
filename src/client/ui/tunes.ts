/** What the desk sounds like: switches, a brush, one plucked bass and a muted horn. Few, quiet, and never alone in saying something. */

const ContentProvider = game.GetService("ContentProvider");
const SoundService = game.GetService("SoundService");

interface Tune {
	readonly id: number;
	readonly volume: number;
	readonly speed?: number;
	/** Where in the recording it begins, in seconds. */
	readonly from?: number;
}

/** Free sounds from Roblox's own library. */
const TUNES = {
	click: { id: 9119717286, volume: 0.25, speed: 1.9 },
	latch: { id: 9119717089, volume: 0.5, speed: 1.2, from: 0.16 },
	brush: { id: 9120647258, volume: 0.25, speed: 1.3 },
	bass: { id: 9119978222, volume: 0.4, speed: 0.5 },
	horn: { id: 9119072660, volume: 0.45, speed: 0.6 },
} satisfies Record<string, Tune>;
export type TuneName = keyof typeof TUNES;

const made = new Map<TuneName, Sound>();

function soundOf(name: TuneName): Sound {
	const known = made.get(name);
	if (known !== undefined) return known;
	const { id, volume, speed = 1 }: Tune = TUNES[name];
	const sound = new Instance("Sound");
	sound.Name = `Desk ${name}`;
	sound.SoundId = `rbxassetid://${id}`;
	sound.Volume = volume;
	sound.PlaybackSpeed = speed;
	sound.Parent = SoundService;
	made.set(name, sound);
	return sound;
}

export function playTune(name: TuneName): void {
	const sound = soundOf(name);
	const { from = 0 }: Tune = TUNES[name];
	sound.TimePosition = from;
	sound.Play();
}

/** Fetched before anybody presses anything. */
export function loadTunes(): void {
	const all = new Array<Instance>();
	for (const [name] of pairs(TUNES)) all.push(soundOf(name));
	task.spawn(() => pcall(() => ContentProvider.PreloadAsync(all)));
}
