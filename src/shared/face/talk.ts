/**
 * Turns a written line into what a mouth does while saying it. Nobody hears a
 * voice, so it follows the letters: wide for an "ee", round for an "oo", shut
 * for an "m", and a rest at every comma.
 */

import { FacePose } from "shared/face/pose";

/** A sound, as far as a mouth can show it. */
export type Sound = "rest" | "shut" | "ah" | "eh" | "ee" | "oh" | "oo" | "bite" | "tongue" | "hiss";

/** Only the mouth. Brows and eyes stay with whatever they feel. */
export type Mouth = Pick<FacePose, "wide" | "open" | "lip" | "teeth" | "tongue">;
export const MOUTHS: Record<Sound, Mouth> = {
	rest: { wide: 0, open: 0, lip: 0, teeth: 0, tongue: 0 },
	shut: { wide: -0.1, open: 0, lip: 0, teeth: 0, tongue: 0 },
	ah: { wide: 0, open: 0.66, lip: 0.1, teeth: 0.22, tongue: 0.3 },
	eh: { wide: 0.25, open: 0.42, lip: 0.1, teeth: 0.34, tongue: 0.2 },
	ee: { wide: 0.5, open: 0.24, lip: 0.2, teeth: 0.7, tongue: 0 },
	oh: { wide: -0.5, open: 0.52, lip: 0, teeth: 0, tongue: 0.15 },
	oo: { wide: -0.8, open: 0.28, lip: 0, teeth: 0, tongue: 0 },
	bite: { wide: 0.05, open: 0.12, lip: 0.25, teeth: 1, tongue: 0 },
	tongue: { wide: 0.1, open: 0.32, lip: 0.1, teeth: 0.3, tongue: 0.5 },
	hiss: { wide: 0.3, open: 0.16, lip: 0.15, teeth: 1, tongue: 0 },
};

const SOUNDS: Record<string, Sound> = {
	...{ a: "ah", e: "eh", i: "ee", o: "oh", u: "oo", y: "ee", w: "oo" },
	...{ m: "shut", b: "shut", p: "shut", f: "bite", v: "bite", l: "tongue", t: "tongue", d: "tongue", n: "tongue" },
	...{ s: "hiss", z: "hiss", c: "hiss", x: "hiss", j: "hiss", g: "eh", k: "eh", q: "oo", r: "oh", h: "eh" },
};
/** Two letters that make one sound. */
const PAIRS: Record<string, Sound> = {
	...{ ee: "ee", ea: "ee", oo: "oo", ou: "oh", ow: "oh", th: "tongue", sh: "oo", ch: "hiss", ph: "bite" },
	...{ ck: "eh", ai: "eh", ay: "eh", ng: "eh" },
};

const SOUND_SECONDS = 0.085;
/** A word is over, a part of a sentence, and a sentence. */
const WORD_SECONDS = 0.045;
const COMMA_SECONDS = 0.2;
const STOP_SECONDS = 0.34;

export interface Spoken {
	readonly sound: Sound;
	readonly at: number;
	readonly seconds: number;
}
export interface Speech {
	readonly sounds: ReadonlyArray<Spoken>;
	readonly seconds: number;
	/** When something is asked or called out, the brows join in from here until here. */
	readonly lifts: ReadonlyArray<readonly [from: number, to: number]>;
}

/** `within` is how long the words can be read. Whoever has a lot to say talks faster. */
export function speechFor(text: string, within = math.huge): Speech {
	const sounds = new Array<{ sound: Sound; at: number; seconds: number }>();
	const lifts = new Array<readonly [number, number]>();
	const plain = text.lower();
	let now = 0;
	let wordFrom = 0;
	let sentenceFrom = 0;
	const add = (sound: Sound, seconds: number) => {
		const last = sounds[sounds.size() - 1];
		if (last !== undefined && last.sound === sound) last.seconds += sound === "rest" ? seconds : seconds * 0.4;
		else sounds.push({ sound, at: now, seconds });
		const said = sounds[sounds.size() - 1];
		now = said.at + said.seconds;
	};
	let i = 1;
	while (i <= plain.size()) {
		const letter = plain.sub(i, i);
		const pair = PAIRS[plain.sub(i, i + 1)] as Sound | undefined;
		if (pair !== undefined) {
			add(pair, SOUND_SECONDS * 1.2);
			i += 2;
			continue;
		}
		const sound = SOUNDS[letter] as Sound | undefined;
		if (sound !== undefined) add(sound, SOUND_SECONDS);
		else if (letter.match("%d")[0] !== undefined) {
			// A number takes as long to say as a short word.
			add("eh", SOUND_SECONDS);
			add("tongue", SOUND_SECONDS);
		} else if (letter === " ") {
			add("rest", WORD_SECONDS);
			wordFrom = now;
		} else if (letter === "," || letter === ";" || letter === ":") add("rest", COMMA_SECONDS);
		else if (letter === "." || letter === "!" || letter === "?") {
			if (letter === "?") lifts.push([wordFrom, now + STOP_SECONDS]);
			else if (letter === "!") lifts.push([sentenceFrom, now]);
			add("rest", STOP_SECONDS);
			sentenceFrom = now;
		}
		i += 1;
	}
	// Silence at the end is not talking.
	while (sounds.size() > 0 && sounds[sounds.size() - 1].sound === "rest") now = sounds.pop()!.at;
	const pace = now > within && now > 0 ? within / now : 1;
	return {
		sounds: sounds.map(({ sound, at, seconds }) => ({ sound, at: at * pace, seconds: seconds * pace })),
		seconds: now * pace,
		lifts: lifts.map(([from, to]) => [from * pace, to * pace] as const),
	};
}

/** What the mouth is on its way to. It looks a little ahead, as people do. */
export function soundAt({ sounds }: Speech, elapsed: number): Sound {
	for (const { sound, at, seconds } of sounds) if (elapsed < at + seconds) return elapsed >= at ? sound : "rest";
	return "rest";
}

export function isLifted({ lifts }: Speech, elapsed: number): boolean {
	return lifts.some(([from, to]) => elapsed >= from && elapsed < to);
}
