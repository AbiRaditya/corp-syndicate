/** What the desk sounds like: switches, a brush, one plucked bass and a muted horn. Few, quiet, and never alone in saying something. */

const ContentProvider = game.GetService("ContentProvider");
const SoundService = game.GetService("SoundService");

interface Tune {
	readonly id: number;
	readonly volume: number;
	readonly speed?: number;
	/** Where in the recording it begins, in seconds. */
	readonly from?: number;
	/** And where it is cut off. */
	readonly until?: number;
}

/**
 * Free sounds from Roblox's own library, by Pro Sound Effects and APM. Each begins exactly where its first sound is, or
 * a press would be answered a fifth of a second late.
 */
const TUNES = {
	/** A light switch in an old hotel, and the same one, slower and heavier. */
	click: { id: 9125609743, volume: 0.5, speed: 1.25, from: 0.18 },
	latch: { id: 9125609743, volume: 0.8, speed: 0.72, from: 0.18 },
	brush: { id: 9120647258, volume: 0.25, speed: 1.3 },
	/** The first plucked note of a walking bass, and not the second. */
	bass: { id: 1844216723, volume: 0.4, from: 0.02, until: 0.42 },
	/** Four seconds of a small band in a good mood. Only for the morning after. */
	horn: { id: 9040357558, volume: 0.35, from: 0.13 },
	/** Only its first beat, and lower: somebody has seen you. */
	stab: { id: 9040357558, volume: 0.55, speed: 0.8, from: 0.13, until: 0.52 },
} satisfies Record<string, Tune>;
export type TuneName = keyof typeof TUNES;

const made = new Map<TuneName, Sound>();
/** How often each has been played, so that an old end never cuts off a new beginning. */
const runs = new Map<TuneName, number>();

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
	const { from = 0, until: ends, speed = 1 }: Tune = TUNES[name];
	sound.TimePosition = from;
	sound.Play();
	if (ends === undefined) return;
	const run = (runs.get(name) ?? 0) + 1;
	runs.set(name, run);
	// Unless it was struck again meanwhile.
	task.delay((ends - from) / speed, () => {
		if (runs.get(name) === run) sound.Stop();
	});
}

/** Fetched before anybody presses anything. */
export function loadTunes(): void {
	const all = new Array<Instance>();
	for (const [name] of pairs(TUNES)) all.push(soundOf(name));
	task.spawn(() => pcall(() => ContentProvider.PreloadAsync(all)));
}
