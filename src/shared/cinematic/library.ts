/** Every cinematic there is. The server only sends the name of one, so both sides know what is in it. */

import { cinematic } from "shared/cinematic/cinematic";

export const CINEMATICS = {
	/**
	 * A short look at something that was just put in the pool hall, and an
	 * example with a little of everything. Nothing in the game plays it yet.
	 */
	"new in the hall": cinematic({
		roles: ["boss", "friend"],
		/** The new thing itself. Its front is where people stand to look at it. */
		places: ["thing"],
		words: ["thing", "friend"],
		shots: [
			// Slowly closer, from across the room.
			{ on: "thing", eye: [9, 6, 15], aim: [0, 3, 0], to: { eye: [5, 5, 10] }, seconds: 4 },
			// Whoever is showing it off, and then what the Boss makes of it.
			{ on: "friend", eye: [3, 2.5, 7], view: 45, seconds: 3.5 },
			{ on: "boss", eye: [-2.5, 2, 6], view: 45, to: { view: 40 }, seconds: 2.5 },
			// Round it, and then away.
			{ on: "thing", eye: [-6, 4, 8], aim: [0, 3, 0], orbit: 35, seconds: 5, glide: 1.2 },
		],
		cues: [
			{ kind: "fade", at: 0, to: "black", seconds: 0 },
			{ kind: "fade", at: 0.2, to: "clear", seconds: 1 },
			{ kind: "sound", at: 0.2, id: "" },
			{ kind: "event", at: 0.8, name: "lamp" },
			{ kind: "title", at: 1, text: "{thing}", under: "The pool hall, after closing", seconds: 2.8 },
			{ kind: "face", at: 4, who: "friend", feels: "determined", looks: "thing" },
			{ kind: "gesture", at: 4, who: "friend", gesture: "open arms" },
			{ kind: "line", at: 4.2, who: "{friend}", by: "friend", text: "Nobody touches it until it's level, Boss." },
			{ kind: "face", at: 7.5, who: "boss", feels: "suspicious", looks: "friend" },
			{ kind: "gesture", at: 7.6, who: "boss", gesture: "nod" },
			{ kind: "face", at: 9.6, who: "friend", feels: "smirk" },
			{ kind: "gesture", at: 9.8, who: "friend", gesture: "shrug" },
			{ kind: "line", at: 10, who: "{friend}", by: "friend", text: "I touched it. It's level." },
			{ kind: "fade", at: 14, to: "black", seconds: 1 },
		],
	}),
};

export type CinematicId = keyof typeof CINEMATICS;
type Plots = typeof CINEMATICS;

/** Everything one of them has to be told before it can be played. */
export interface Setting<Id extends CinematicId = CinematicId> {
	readonly places: Readonly<Record<Plots[Id]["places"][number], CFrame>>;
	readonly cast: Readonly<Record<Plots[Id]["roles"][number], PVInstance>>;
	/** Anything a player has typed has to be filtered before it gets here. */
	readonly words: Readonly<Record<Plots[Id]["words"][number], string>>;
}
