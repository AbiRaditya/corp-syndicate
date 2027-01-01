/** Every cinematic there is. The server only sends the name of one, so both sides know what is in it. */

import { cinematic } from "shared/cinematic/cinematic";

export const CINEMATICS = {
	/** The night shift gets off the bus, and Dee has a word with the Boss. */
	"payroll arrival": cinematic({
		roles: ["boss", "dee"],
		/** The main gate, looking at the street, and the switch cabin, looking into the hall. */
		places: ["gate", "cabin"],
		words: [],
		shots: [
			{ on: "gate", eye: [27, 6, 19], aim: [-7, 13, -12], to: { eye: [20, 7.5, 17] }, seconds: 2.8, view: 62 },
			{ on: "dee", eye: [1.2, 1.5, 3.9], view: 46, seconds: 3.2 },
			{ on: "cabin", eye: [1, 7, 1], aim: [3, -4, 40], to: { eye: [4, 7, 4] }, seconds: 2.6, view: 66 },
		],
		cues: [
			{ kind: "fade", at: 0, to: "black", seconds: 0 },
			{ kind: "fade", at: 0.1, to: "clear", seconds: 0.5 },
			{ kind: "title", at: 0.5, text: "Ironvale Steel", under: "The night shift starts", seconds: 2.2 },
			{ kind: "face", at: 2.8, who: "dee", feels: "smirk", looks: "boss" },
			{
				kind: "line",
				at: 2.9,
				who: "Dee",
				by: "dee",
				text: "Crane pays himself twice. The second one flies.",
				seconds: 3,
			},
			{ kind: "line", at: 6, who: "Dee", by: "dee", text: "Over our heads.", seconds: 2.4 },
			{ kind: "fade", at: 8.2, to: "black", seconds: 0.35 },
		],
	}),
	/** In the car, with the works behind them. */
	"payroll getaway": cinematic({
		/** The car is somebody here, so that it does not make way for the camera. */
		roles: ["boss", "car"],
		/** The middle of the street, looking the way the car drives. */
		places: ["street"],
		words: ["last"],
		shots: [
			{ on: "street", eye: [-9, 4, -5], aim: [-1, 4, -34], to: { eye: [-9, 4.4, -3] }, seconds: 1.9, view: 60 },
			{ on: "street", eye: [5, 5, -24], aim: [0, 7, 30], to: { eye: [3, 6, -18] }, seconds: 2.7, view: 58 },
		],
		cues: [
			{ kind: "line", at: 0.5, who: "Dee", text: "{last}", seconds: 3.4 },
			{ kind: "fade", at: 4.1, to: "black", seconds: 0.5 },
		],
	}),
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
