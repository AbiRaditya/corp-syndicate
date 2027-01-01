/** What every screen hears about the things in a room. Where the big ones are going stands on them as attributes. */

import { HeldId } from "shared/props/held";
import { ThingId } from "shared/props/kinds";

/** On every thing in a place. */
export const THING_TAG = "RoomThing";
/** In ReplicatedStorage: one of everything, to be copied for whatever flies or falls apart. */
export const THINGS_FOLDER = "Things";

export const enum ThingAttribute {
	Id = "ThingId",
	/** Whether a hand could use it right now. */
	Ready = "Ready",
	/** What the action button says for it. */
	Label = "Label",
	/** What the big ones do: from where, which way, how far, and since when. `Since` is written last. */
	From = "From",
	Way = "Way",
	Far = "Far",
	Hangs = "Hangs",
	Since = "Since",
	/** Where it lies. */
	Rest = "Rest",
}

export type ThingEvent =
	/** Somebody has something in their hands now. */
	| { readonly kind: "grab"; readonly by: string; readonly thing: HeldId; readonly at: Vector3 }
	/** They draw back, and it leaves their hand after `windup`. */
	| { readonly kind: "hurl"; readonly by: string; readonly thing: HeldId; readonly windup: number }
	| {
			readonly kind: "flies";
			readonly flight: number;
			readonly by: string;
			readonly thing: HeldId;
			readonly from: Vector3;
			readonly to: Vector3;
			readonly seconds: number;
	  }
	/** It is over with that flight, here. In pieces, on the floor, on somebody's head or in somebody's hands. */
	| {
			readonly kind: "ends";
			readonly flight: number;
			readonly thing: HeldId;
			readonly at: Vector3;
			readonly way: Vector3;
			readonly how: "breaks" | "falls" | "caps" | "caught";
			readonly on?: string;
	  }
	/** Something comes apart where it stands, or in somebody's hands. */
	| { readonly kind: "breaks"; readonly thing: ThingId; readonly at: CFrame; readonly way: Vector3 }
	/** Hit, and still whole. */
	| { readonly kind: "knock"; readonly thing: ThingId; readonly at: Vector3; readonly way: Vector3 }
	/** Somebody was thrown against something that gives nothing away. */
	| { readonly kind: "slam"; readonly id: string; readonly at: Vector3; readonly way: Vector3 }
	/** A barrel meets a wall. */
	| { readonly kind: "bump"; readonly thing: ThingId; readonly at: Vector3; readonly way: Vector3 }
	/** Lamps go out here, and come back after so many seconds. */
	| { readonly kind: "dark"; readonly at: Vector3; readonly reach: number; readonly seconds: number };
