/**
 * What a cinematic is: a row of camera shots, and what is said, shown and done
 * meanwhile. It is plain data and only ever something to look at, so nothing
 * in the game may depend on whether anybody saw it.
 */

import { ExpressionId } from "shared/face/expressions";
import { GestureId } from "shared/family/home/gestures";

/** Studs to the right, up and ahead of whoever or whatever it is measured from. Somebody faces a camera that is ahead of them. */
export type Offset = readonly [right: number, up: number, ahead: number];

export type Ease = "linear" | "in" | "out" | "in out";

/** Where the camera is, and what is in the middle of the picture. */
export interface Framing<Subject extends string = string> {
	/** The role or place the camera is measured from. It goes along with a role that walks, but does not swing round with them. */
	readonly on: Subject;
	readonly eye: Offset;
	/** The role or place it looks at. Missing for the one it is measured from. */
	readonly look?: Subject;
	/** What exactly it looks at, measured from there. Missing for a face, or about that high in a place. */
	readonly aim?: Offset;
	/** Field of view in degrees. */
	readonly view?: number;
}

/** The camera stands still, unless `to` or `orbit` says otherwise. */
export interface Shot<Subject extends string = string> extends Framing<Subject> {
	readonly seconds: number;
	/** Where the camera ends up. Whatever is left out stays as it was. */
	readonly to?: Partial<Framing<Subject>>;
	/** Degrees the camera goes round what it is measured from, starting towards their right. */
	readonly orbit?: number;
	/** "in out" when it is missing. */
	readonly ease?: Ease;
	/** Seconds to glide over from the shot before. A cut when it is missing. */
	readonly glide?: number;
}

/** Everything a cue has: when it starts, in seconds from the beginning. */
interface Timed {
	readonly at: number;
}

/** Somebody speaks. `{word}` stands for one of the words that are handed in. */
export interface LineCue<Role extends string = string> extends Timed {
	readonly kind: "line";
	/** The name over the words. Nobody, for what is only written. */
	readonly who?: string;
	/** Whose mouth moves. Everybody else in it looks at them, unless a cue says otherwise. */
	readonly by?: Role;
	readonly text: string;
	/** As long as it takes to read when it is missing. */
	readonly seconds?: number;
}

export interface TitleCue extends Timed {
	readonly kind: "title";
	readonly text: string;
	readonly under?: string;
	readonly seconds: number;
}

/** It stays dark until another fade clears it, or the cinematic is over. */
export interface FadeCue extends Timed {
	readonly kind: "fade";
	readonly to: "black" | "clear";
	readonly seconds: number;
}

/** Drawn on this screen only, and only for the Boss, their crew, rivals and whoever is about at home. */
export interface GestureCue<Role extends string = string> extends Timed {
	readonly kind: "gesture";
	readonly who: Role;
	readonly gesture: GestureId;
	/** Until their next one when it is missing. */
	readonly seconds?: number;
}

/** What somebody's face does. Only what it names changes, so a look and a mood can come one after the other. */
export interface FaceCue<Role extends string = string, Subject extends string = string> extends Timed {
	readonly kind: "face";
	readonly who: Role;
	/** One of src/shared/face/expressions.ts. Without one they look the way their body feels. */
	readonly feels?: ExpressionId;
	/** The role or place they have their eyes on. */
	readonly looks?: Subject;
	/** Until their next one when it is missing. */
	readonly seconds?: number;
}

export interface SoundCue extends Timed {
	readonly kind: "sound";
	/** "rbxassetid://" and a number, or empty for one that is still to be found. */
	readonly id: string;
	readonly volume?: number;
}

/** Something of its own happens on this screen, such as a lamp that goes on. See CinematicPlayer.when. */
export interface EventCue extends Timed {
	readonly kind: "event";
	readonly name: string;
}

export type Cue<Role extends string = string, Subject extends string = string> =
	| LineCue<Role>
	| TitleCue
	| FadeCue
	| GestureCue<Role>
	| FaceCue<Role, Subject>
	| SoundCue
	| EventCue;

export interface Cinematic<Role extends string = string, Place extends string = string, Word extends string = string> {
	/** Who is in it. Whoever plays it says which bodies, or cars, they are. */
	readonly roles: ReadonlyArray<Role>;
	/** Where it is. Each is a spot on the ground and a way to face. */
	readonly places: ReadonlyArray<Place>;
	/** What differs each time, such as a name. */
	readonly words: ReadonlyArray<Word>;
	readonly shots: ReadonlyArray<Shot<Role | Place>>;
	/** In the order they start. */
	readonly cues: ReadonlyArray<Cue<Role, Role | Place>>;
}

/** Only there so that a role or a place that is not in the lists is caught while typing. */
export function cinematic<const Role extends string, const Place extends string, const Word extends string>(
	plot: Pick<Cinematic<Role, Place, Word>, "roles" | "places" | "words"> &
		Pick<Cinematic<NoInfer<Role>, NoInfer<Place>>, "shots" | "cues">,
): Cinematic<Role, Place, Word> {
	return plot;
}
