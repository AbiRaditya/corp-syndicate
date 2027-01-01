/** What the server tells a Boss's screen about a place that is watched. */

import { Alert } from "shared/watch/attention";

/** Written on a guard, for the eye over their head. "asleep" is somebody who was put to sleep. */
export type WatchState = Alert | "asleep";

export type WatchEvent =
	/** Something small flies through the air and lands. */
	| { readonly kind: "toss"; readonly from: Vector3; readonly to: Vector3; readonly seconds: number }
	/** Something rings or hisses here. */
	| { readonly kind: "gadget"; readonly at: Vector3; readonly noise: string; readonly seconds: number }
	/** From now on it is loud, and this is who and why. */
	| { readonly kind: "loud"; readonly who?: string; readonly why: string; readonly bell: boolean };

/** On the Boss's player: "quiet" while nobody has raised the alarm, "loud" after that, missing anywhere else. */
export type WatchMood = "quiet" | "loud";
