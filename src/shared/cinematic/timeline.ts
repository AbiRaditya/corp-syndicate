/**
 * What a cinematic looks like after so many seconds. It follows from the time
 * alone, so everybody who watches sees the same, and whoever comes in late is
 * at the right moment at once.
 */

import {
	Cinematic,
	Cue,
	Ease,
	EventCue,
	FaceCue,
	Framing,
	GestureCue,
	LineCue,
	Offset,
	Shot,
	SoundCue,
	TitleCue,
} from "shared/cinematic/cinematic";

/** Narrower than the 70 of the street, so faces are not pulled wide. */
export const PLAIN_VIEW = 55;
/** The height of a face, from the middle of a body. */
const FACE: Offset = [0, 1.5, 0];
/** The same from the ground. */
const FACE_FROM_GROUND: Offset = [0, 4.5, 0];

/** Captions in the street use the same pace. */
const GLANCE_SECONDS = 1.2;
const SECONDS_PER_LETTER = 0.035;
const TITLE_FADES = 0.5;

/** Somewhere to measure from. `ahead` is level and one stud long. */
export interface Anchor {
	readonly at: Vector3;
	readonly ahead: Vector3;
}

/** Where a role or a place is during a shot. */
export type Find = (subject: string, shot: number) => Anchor;

export interface Picture {
	readonly eye: Vector3;
	readonly aim: Vector3;
	readonly view: number;
}

export function lengthOf({ shots }: Pick<Cinematic, "shots">): number {
	return shots.reduce((sum, shot) => sum + shot.seconds, 0);
}

/** Which shot it is, and for how long. After the end it is the last one. */
export function momentAt(
	shots: ReadonlyArray<Shot>,
	elapsed: number,
): { readonly shot: number; readonly since: number } {
	let left = math.max(0, elapsed);
	for (let i = 0; i < shots.size() - 1; i++) {
		if (left < shots[i].seconds) return { shot: i, since: left };
		left -= shots[i].seconds;
	}
	const last = shots.size() - 1;
	return { shot: last, since: math.min(left, shots[last].seconds) };
}

const EASES: Record<Ease, (share: number) => number> = {
	linear: (share) => share,
	in: (share) => share * share,
	out: (share) => 1 - (1 - share) * (1 - share),
	"in out": (share) => share * share * (3 - 2 * share),
};

export function eased(ease: Ease, share: number): number {
	return EASES[ease](math.clamp(share, 0, 1));
}

function placed({ at, ahead }: Anchor, [right, up, forward]: Offset, turn = 0): Vector3 {
	const [across, along] = [math.cos(turn), math.sin(turn)];
	const side = ahead.Cross(new Vector3(0, 1, 0));
	return at
		.add(side.mul(right * across + forward * along))
		.add(ahead.mul(forward * across - right * along))
		.add(new Vector3(0, up, 0));
}

function mix(from: Picture, to: Picture, share: number): Picture {
	return {
		eye: from.eye.Lerp(to.eye, share),
		aim: from.aim.Lerp(to.aim, share),
		view: from.view + (to.view - from.view) * share,
	};
}

export function cameraAt(plot: Cinematic, elapsed: number, find: Find, calm = false): Picture {
	const { shots, places } = plot;
	const framed = (framing: Framing, shot: number, turn: number): Picture => {
		const { on, eye, look = on, view = PLAIN_VIEW } = framing;
		const aim = framing.aim ?? (places.includes(look) ? FACE_FROM_GROUND : FACE);
		return { eye: placed(find(on, shot), eye, turn), aim: placed(find(look, shot), aim), view };
	};
	const pictured = (index: number, share: number): Picture => {
		const shot = shots[index];
		const turn = math.rad(shot.orbit ?? 0) * share;
		const from = framed(shot, index, turn);
		return shot.to === undefined ? from : mix(from, framed({ ...shot, ...shot.to }, index, turn), share);
	};
	const { shot: index, since } = momentAt(shots, elapsed);
	const { seconds, ease = "in out", glide = 0 } = shots[index];
	// Without moving, a shot shows what it would have ended on: that is what it is about.
	if (calm) return pictured(index, 1);
	const now = pictured(index, eased(ease, since / seconds));
	if (index === 0 || since >= glide) return now;
	return mix(pictured(index - 1, 1), now, eased("in out", since / glide));
}

// ── What is on screen ──────────────────────────────────────────────────────

export function secondsToRead(text: string): number {
	return GLANCE_SECONDS + text.size() * SECONDS_PER_LETTER;
}

export function secondsOfLine({ seconds, text }: LineCue): number {
	return seconds ?? secondsToRead(text);
}

export interface OnScreen {
	readonly line: LineCue | undefined;
	readonly title: TitleCue | undefined;
	/** How much of the title can be seen, 0 to 1. */
	readonly titleShows: number;
	/** 0 is clear and 1 is black. */
	readonly dark: number;
}

export function onScreenAt({ cues }: Pick<Cinematic, "cues">, elapsed: number): OnScreen {
	let line: LineCue | undefined;
	let title: TitleCue | undefined;
	let titleShows = 0;
	let dark = 0;
	for (const cue of cues) {
		const since = elapsed - cue.at;
		if (since < 0) continue;
		if (cue.kind === "line" && since < secondsOfLine(cue)) line = cue;
		else if (cue.kind === "title" && since < cue.seconds) {
			title = cue;
			titleShows = math.clamp(math.min(since, cue.seconds - since) / TITLE_FADES, 0, 1);
		} else if (cue.kind === "fade") {
			const share = cue.seconds > 0 ? math.min(1, since / cue.seconds) : 1;
			dark += ((cue.to === "black" ? 1 : 0) - dark) * share;
		}
	}
	return { line, title, titleShows, dark };
}

/** What everybody is doing, by role, and which cue said so. */
export function gesturesAt(
	{ cues }: Pick<Cinematic, "cues">,
	elapsed: number,
): Map<string, { readonly cue: GestureCue; readonly index: number }> {
	const out = new Map<string, { readonly cue: GestureCue; readonly index: number }>();
	cues.forEach((cue, index) => {
		if (cue.kind !== "gesture" || elapsed < cue.at) return;
		if (cue.seconds !== undefined && elapsed >= cue.at + cue.seconds) out.delete(cue.who);
		else out.set(cue.who, { cue, index });
	});
	return out;
}

/** What everybody's face was last told, by role. A later cue leaves alone what it does not name. */
export function facesAt(
	{ cues }: Pick<Cinematic, "cues">,
	elapsed: number,
): Map<string, Pick<FaceCue, "feels" | "looks">> {
	const out = new Map<string, Pick<FaceCue, "feels" | "looks">>();
	for (const cue of cues) {
		if (cue.kind !== "face" || elapsed < cue.at) continue;
		if (cue.seconds !== undefined && elapsed >= cue.at + cue.seconds) continue;
		const before = out.get(cue.who);
		out.set(cue.who, { feels: cue.feels ?? before?.feels, looks: cue.looks ?? before?.looks });
	}
	return out;
}

/** Sounds and events that came up after `before`, up to and including `now`. */
export function happened(
	{ cues }: Pick<Cinematic, "cues">,
	before: number,
	now: number,
): ReadonlyArray<SoundCue | EventCue> {
	return cues.filter(
		(cue: Cue): cue is SoundCue | EventCue =>
			(cue.kind === "sound" || cue.kind === "event") && cue.at > before && cue.at <= now,
	);
}

/** Puts the words that were handed in where they belong. */
export function filled(text: string, words: Readonly<Record<string, string>>): string {
	return text.gsub("{(%a+)}", (word) => (words[word as string] as string | undefined) ?? "")[0];
}
