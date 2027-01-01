/**
 * Whatever lies about and fits into two hands. In a fight each of these is a
 * weapon like any other, with the same strikes, guards and parries, only not
 * for long: a blow or two, or one throw, and it is spent.
 */

export type HeldId =
	| "chair"
	| "crate"
	| "toolbox"
	| "wrench"
	| "bucket"
	| "lunch tin"
	| "flour"
	| "pan"
	| "newspaper"
	| "lid";

/** What it is made of decides how it sounds and how it comes apart. */
export type Stuff = "wood" | "iron" | "tin" | "cloth" | "paper" | "glass";

export interface Held {
	/** On the screen, and after "Grab the". */
	readonly label: string;
	readonly stuff: Stuff;
	/** Damage, reach and pace, as for every weapon. */
	readonly light: number;
	readonly heavy: number;
	readonly reach: number;
	readonly windup: number;
	readonly interval: number;
	/** Blows that touch somebody until it is done for. For a lid, blows it stops. */
	readonly blows: number;
	/** Two hands, and everybody can see it. */
	readonly big: boolean;
	/** Share of their usual speed that is left while they carry it. */
	readonly pace: number;
	readonly shove: number;
	/** A heavy blow with it takes along everybody in front. */
	readonly wide: boolean;
	/** How fast it sends somebody it knocks down, in studs a second, and how far at most. */
	readonly fall: readonly [number, number];
	readonly thrown: Thrown;
}

export interface Thrown {
	readonly hurts: number;
	/** Seconds it holds somebody up. */
	readonly holds: number;
	/** How far, and how fast, in studs. */
	readonly far: number;
	readonly speed: number;
	readonly shoves: number;
	/** In pieces once it has hit something. Anything else lies there, to be used again. */
	readonly breaks: boolean;
	/** A cloud of it gets everybody this near. */
	readonly cloud?: number;
	/** It ends up on their head. */
	readonly capped?: boolean;
	/** Whole turns in the air for every ten studs. Flat like a plate, or head over heels. */
	readonly spins: number;
	readonly flat?: boolean;
}

/** Nothing in here hurts as much as a bat in good hands. What these are worth is room, and fun. */
export const HELD: Record<HeldId, Held> = {
	chair: {
		label: "Chair",
		stuff: "wood",
		light: 18,
		heavy: 32,
		reach: 6.5,
		windup: 0.3,
		interval: 0.7,
		blows: 2,
		big: true,
		pace: 0.85,
		shove: 5,
		wide: true,
		fall: [18, 5.5],
		thrown: { hurts: 24, holds: 0.65, far: 26, speed: 42, shoves: 4, breaks: true, spins: 0.55 },
	},
	crate: {
		label: "Crate",
		stuff: "wood",
		light: 19,
		heavy: 33,
		reach: 5,
		windup: 0.34,
		interval: 0.8,
		blows: 1,
		big: true,
		pace: 0.68,
		shove: 5,
		wide: true,
		fall: [18, 5.5],
		thrown: { hurts: 28, holds: 0.75, far: 20, speed: 36, shoves: 5, breaks: true, spins: 0.3 },
	},
	toolbox: {
		label: "Toolbox",
		stuff: "iron",
		light: 17,
		heavy: 31,
		reach: 4.8,
		windup: 0.3,
		interval: 0.7,
		blows: 2,
		big: false,
		pace: 0.82,
		shove: 3.5,
		wide: true,
		fall: [16, 5],
		thrown: { hurts: 26, holds: 0.65, far: 22, speed: 38, shoves: 4, breaks: false, spins: 0.4 },
	},
	wrench: {
		label: "Wrench",
		stuff: "iron",
		light: 17,
		heavy: 28,
		reach: 4.8,
		windup: 0.19,
		interval: 0.48,
		blows: 2,
		big: false,
		pace: 1,
		shove: 2.5,
		wide: false,
		fall: [14, 4.5],
		thrown: { hurts: 18, holds: 0.4, far: 40, speed: 54, shoves: 1.5, breaks: false, spins: 1.4 },
	},
	bucket: {
		label: "Bucket",
		stuff: "tin",
		light: 12,
		heavy: 22,
		reach: 4.8,
		windup: 0.22,
		interval: 0.5,
		blows: 2,
		big: false,
		pace: 1,
		shove: 2.5,
		wide: false,
		fall: [12, 4],
		thrown: { hurts: 12, holds: 0.9, far: 30, speed: 44, shoves: 1, breaks: false, capped: true, spins: 0.5 },
	},
	"lunch tin": {
		label: "Lunch tin",
		stuff: "tin",
		light: 12,
		heavy: 20,
		reach: 4.3,
		windup: 0.16,
		interval: 0.42,
		blows: 2,
		big: false,
		pace: 1,
		shove: 2,
		wide: false,
		fall: [12, 4],
		thrown: { hurts: 14, holds: 0.4, far: 40, speed: 54, shoves: 1, breaks: false, spins: 1 },
	},
	flour: {
		label: "Sack of flour",
		stuff: "cloth",
		light: 8,
		heavy: 16,
		reach: 4.6,
		windup: 0.26,
		interval: 0.6,
		blows: 1,
		big: true,
		pace: 0.85,
		shove: 4,
		wide: true,
		fall: [12, 4],
		thrown: { hurts: 8, holds: 0.9, far: 26, speed: 38, shoves: 1, breaks: true, cloud: 5, spins: 0.25 },
	},
	pan: {
		label: "Frying pan",
		stuff: "tin",
		light: 15,
		heavy: 29,
		reach: 5,
		windup: 0.2,
		interval: 0.5,
		blows: 2,
		big: false,
		pace: 1,
		shove: 3,
		wide: false,
		fall: [16, 5],
		thrown: { hurts: 18, holds: 0.55, far: 36, speed: 50, shoves: 2, breaks: false, spins: 1 },
	},
	newspaper: {
		label: "Newspaper",
		stuff: "paper",
		light: 3,
		heavy: 6,
		reach: 4.4,
		windup: 0.12,
		interval: 0.3,
		blows: 2,
		big: false,
		pace: 1,
		shove: 0.5,
		wide: false,
		fall: [6, 2],
		thrown: { hurts: 1, holds: 0.25, far: 18, speed: 30, shoves: 0, breaks: true, spins: 1 },
	},
	lid: {
		label: "Bin lid",
		stuff: "tin",
		light: 12,
		heavy: 20,
		reach: 4.3,
		windup: 0.2,
		interval: 0.5,
		blows: 3,
		big: false,
		pace: 1,
		shove: 3,
		wide: false,
		fall: [14, 4.5],
		thrown: { hurts: 15, holds: 0.5, far: 38, speed: 48, shoves: 2, breaks: false, spins: 1.2, flat: true },
	},
};

export const HELD_IDS: ReadonlyArray<HeldId> = [
	"chair",
	"crate",
	"toolbox",
	"wrench",
	"bucket",
	"lunch tin",
	"flour",
	"pan",
	"newspaper",
	"lid",
];

export function isHeld(what: string): what is HeldId {
	return what in HELD;
}

/** One column of every row, for the tables that list all weapons. */
export function heldTable<T>(of: (held: Held, id: HeldId) => T): Record<HeldId, T> {
	const out = {} as Record<HeldId, T>;
	for (const id of HELD_IDS) out[id] = of(HELD[id], id);
	return out;
}
