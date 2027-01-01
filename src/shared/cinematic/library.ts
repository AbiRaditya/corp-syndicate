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
	/** In front of the fence, with Rosa, who would rather do it herself. */
	"tow arrival": cinematic({
		roles: ["boss", "rosa"],
		/** The sign over the fence, looking at the street, and the crane, looking at the gate. */
		places: ["sign", "crane"],
		words: [],
		shots: [
			{ on: "sign", eye: [20, 7, 17], aim: [-4, 9, 0], to: { eye: [13, 7.5, 15] }, seconds: 2.7, view: 62 },
			{ on: "rosa", eye: [1.3, 1.5, 3.8], view: 46, seconds: 3.1 },
			{ on: "crane", eye: [20, 24, 30], aim: [-4, 6, -14], to: { eye: [14, 22, 27] }, seconds: 2.7, view: 64 },
		],
		cues: [
			{ kind: "fade", at: 0, to: "black", seconds: 0 },
			{ kind: "fade", at: 0.1, to: "clear", seconds: 0.5 },
			{ kind: "title", at: 0.5, text: "Hale & Sons Towing", under: "Closed since six", seconds: 2.1 },
			{ kind: "face", at: 2.7, who: "rosa", feels: "worried", looks: "boss" },
			{
				kind: "line",
				at: 2.8,
				who: "Rosa",
				by: "rosa",
				text: "They towed her with me standing there.",
				seconds: 2.9,
			},
			{ kind: "line", at: 5.9, who: "Rosa", by: "rosa", text: "And mind the dog.", seconds: 2.4 },
			{ kind: "fade", at: 8.2, to: "black", seconds: 0.3 },
		],
	}),
	/** Home, with one more scratch than before. */
	"tow home": cinematic({
		roles: ["rosa"],
		/** In front of her garage, looking at the street. */
		places: ["garage"],
		words: ["last"],
		shots: [
			{ on: "garage", eye: [-14, 6, 13], aim: [2, 3, 0], to: { eye: [-10, 5, 12] }, seconds: 1.8, view: 58 },
			{ on: "rosa", eye: [-1.3, 1.5, 3.8], view: 46, seconds: 2.8 },
		],
		cues: [
			{ kind: "line", at: 0.5, who: "Rosa", by: "rosa", text: "{last}", seconds: 3.7 },
			{ kind: "face", at: 1.6, who: "rosa", feels: "smirk" },
			{ kind: "fade", at: 4.2, to: "black", seconds: 0.4 },
		],
	}),
	/** Two phones, one ledger, and a crown made of light. */
	"cross arrival": cinematic({
		roles: ["boss", "nico"],
		/** The front of the garage, looking at the street, and the two marks of chalk, looking at the crown. */
		places: ["front", "marks"],
		words: [],
		shots: [
			{ on: "front", eye: [34, 8, 21], aim: [6, 20, -6], to: { eye: [28, 9, 19] }, seconds: 2.8, view: 66 },
			{ on: "nico", eye: [1.2, 1.5, 3.9], view: 46, seconds: 3 },
			{ on: "marks", eye: [-16, 8, -18], aim: [2, 3, 4], to: { eye: [-12, 7, -17] }, seconds: 2.6, view: 62 },
		],
		cues: [
			{ kind: "fade", at: 0, to: "black", seconds: 0 },
			{ kind: "fade", at: 0.1, to: "clear", seconds: 0.5 },
			{ kind: "title", at: 0.5, text: "The Crown Garage", under: "Top deck, a quarter to one", seconds: 2.2 },
			{ kind: "line", at: 2.9, who: "Nico", by: "nico", text: "He's late. I like him already.", seconds: 2.7 },
			{
				kind: "line",
				at: 5.9,
				who: "The broker",
				text: "You're my only buyer.",
				seconds: 2.4,
			},
			{ kind: "fade", at: 8.1, to: "black", seconds: 0.3 },
		],
	}),
	/** Any place on a night, for somebody who has been there before: where it is, and what is different tonight. */
	"night arrival": cinematic({
		roles: [],
		/** Where they stand, looking the way they are going. */
		places: ["start"],
		words: ["place", "tonight"],
		shots: [{ on: "start", eye: [-9, 9, -15], aim: [3, 7, 30], to: { eye: [-4, 7.5, -11] }, seconds: 3, view: 62 }],
		cues: [
			{ kind: "fade", at: 0, to: "black", seconds: 0 },
			{ kind: "fade", at: 0.1, to: "clear", seconds: 0.4 },
			{ kind: "title", at: 0.2, text: "{place}", under: "{tonight}", seconds: 2.5 },
		],
	}),
	/** Everybody is in the car, and it is a short way home. */
	"night leaving": cinematic({
		roles: ["car"],
		/** Beside the car, looking the way it drives. */
		places: ["street"],
		words: ["who", "last"],
		shots: [
			{ on: "street", eye: [-8, 4.5, -7], aim: [0, 3, 34], to: { eye: [-8, 5, -5] }, seconds: 2.4, view: 60 },
		],
		cues: [
			{ kind: "line", at: 0.1, who: "{who}", text: "{last}", seconds: 2.2 },
			{ kind: "fade", at: 2, to: "black", seconds: 0.4 },
		],
	}),
	"cross getaway": cinematic({
		roles: ["car"],
		/** The middle of the street, looking the way the car drives. */
		places: ["street"],
		words: ["who", "last"],
		shots: [
			{ on: "street", eye: [-8, 4, -7], aim: [0, 4, -34], to: { eye: [-8, 4.4, -5] }, seconds: 1.9, view: 60 },
			{ on: "street", eye: [4, 6, -28], aim: [0, 12, 30], to: { eye: [3, 7, -21] }, seconds: 2.2, view: 60 },
		],
		cues: [
			{ kind: "line", at: 0.3, who: "{who}", text: "{last}", seconds: 3.4 },
			{ kind: "fade", at: 3.6, to: "black", seconds: 0.4 },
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
			{ on: "street", eye: [5, 5, -24], aim: [0, 7, 30], to: { eye: [3, 6, -18] }, seconds: 2, view: 58 },
		],
		cues: [
			{ kind: "line", at: 0.3, who: "Dee", text: "{last}", seconds: 3.3 },
			{ kind: "fade", at: 3.4, to: "black", seconds: 0.4 },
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
