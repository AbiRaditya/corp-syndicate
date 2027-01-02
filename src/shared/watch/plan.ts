/** What a job says about a place that is watched: who walks where, where it is dark, and what there is to use. */

import { WeaponId } from "shared/combat/weapons";
import { Outfit } from "shared/family/wardrobe/outfit";
import { Skills } from "shared/family/crewTraits";
import { NoiseKind } from "shared/watch/senses";
import { Rect, Spot } from "shared/world/districtLayout";

/** A spot, and how high the floor is there. On the ground when that is missing. */
export interface Place extends Spot {
	readonly y?: number;
}

/** One stop on somebody's round. */
export interface Stop extends Place {
	/** Seconds they stay. */
	readonly stays?: number;
	/** What they look at meanwhile. Straight on when missing. */
	readonly looksAt?: Spot;
}

export interface GuardPlan {
	readonly name: string;
	readonly weapon?: WeaponId;
	/** Red, green and blue. */
	readonly jacket?: readonly [number, number, number];
	/** One stop is a post. Several are a round, over and over. */
	readonly round: ReadonlyArray<Stop>;
	/** Studs a second on their round. */
	readonly pace?: number;
	/** Less than usual for somebody who is not at their best. */
	readonly health?: number;
	/** They know everybody who works here, so clothes only help at a distance. */
	readonly knowsAll?: boolean;
	/** A clerk, say. They run for help and then hide. */
	readonly harmless?: boolean;
	/** They run the place, and have a gun in the drawer for a bad night. */
	readonly chief?: boolean;
	/** While this is so they are waiting for the Boss, and nothing about them is strange. */
	readonly expects?: () => boolean;
	/** They belong to a family, and are as good as anybody in yours. Missing for the people who only work somewhere. */
	readonly skills?: Skills;
	/** What they are like in a fight, on a night when they have to be good at it. */
	readonly nature?: Pick<Skills, "trait" | "specialty">;
	/** What they mutter on their round. Whoever listens learns something. */
	readonly mutters?: ReadonlyArray<string>;
}

/** Too little light to see far. */
export interface DarkCorner extends Place {
	readonly reach: number;
}

export interface HidingPlace extends Place {
	/** Follows "Hide", as in "behind the crates". */
	readonly where: string;
}

/** Where somebody can call everybody at once. */
export interface AlarmPoint extends Place {
	readonly kind: "bell" | "phone" | "siren";
}

/** Something that makes a noise, or puts out a light, once the Boss has touched it. */
export interface Gadget extends Place {
	readonly id: string;
	/** On the button. */
	readonly label: string;
	readonly seconds?: number;
	readonly noise?: NoiseKind;
	/** Dark for as long as it goes on. */
	readonly dark?: DarkCorner;
	/** How long it goes on, and how long until it works again. */
	readonly lasts: number;
	readonly again: number;
	/** What whoever comes to look says into it, or to it. */
	readonly says?: ReadonlyArray<string>;
	readonly started?: () => void;
	readonly stopped?: () => void;
}

export interface WorkClothes {
	/** As in "the porter's coat". */
	readonly title: string;
	/** Where they hang. They go back there as well. */
	readonly at: Place;
	readonly outfit: Partial<Outfit>;
	/** Where nobody who wears them has any business. */
	readonly offLimits?: ReadonlyArray<Rect>;
}

/** An opening that boards fit over. */
export interface WayIn {
	readonly name: string;
	readonly over: Rect;
	/** How high the boards begin, when that is not on the ground, and how high they reach. */
	readonly from?: number;
	readonly top: number;
	/** What gives it away. */
	readonly says: string;
}

export interface WatchPlan {
	readonly guards: ReadonlyArray<GuardPlan>;
	readonly dark?: ReadonlyArray<DarkCorner>;
	readonly hiding?: ReadonlyArray<HidingPlace>;
	readonly alarms?: ReadonlyArray<AlarmPoint>;
	readonly gadgets?: ReadonlyArray<Gadget>;
	readonly clothes?: WorkClothes;
	/** Where people who mean no harm are right now. Somebody in work clothes disappears among them. */
	readonly crowd?: () => ReadonlyArray<Place>;
	/** More than one floor: everybody finds their way up and down. Only over steps that are solid, a slope alone is no way. */
	readonly storeys?: boolean;
	/** One of these may be shut tonight. Any of the others is enough. */
	readonly ways?: ReadonlyArray<WayIn>;
	/** Where another crew would come in, if one wants the same thing tonight. */
	readonly company?: ReadonlyArray<Place>;
	/** The moment it gets loud, once. */
	readonly onLoud?: (news: LoudNews) => void;
}

export interface LoudNews {
	/** Who raised the alarm, or nobody in particular. */
	readonly who?: string;
	/** What gave it away, in a few words. */
	readonly why: string;
}

/** How it went, for the end of a job. */
export interface Tally {
	readonly loud: boolean;
	readonly why?: string;
	/** Times somebody turned round because of you. What you meant them to hear does not count. */
	readonly noticed: number;
	/** Alarms that were stopped before anybody heard them. */
	readonly stopped: number;
	readonly asleep: number;
	readonly knockedOut: number;
	readonly shots: number;
}
