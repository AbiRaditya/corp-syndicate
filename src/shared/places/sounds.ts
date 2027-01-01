/**
 * What a place sounds like. A bed lies under everything in its part of the
 * place, a spot hums where it stands, and now and then something is heard from
 * somewhere. All of it comes from Roblox's free library (ProSoundEffects).
 */

import { High } from "shared/places/place";
import { Rect } from "shared/world/districtLayout";

export interface Bed {
	readonly id: number;
	readonly volume: number;
	readonly speed?: number;
	/** Full inside these borders, and only this share of it anywhere else. */
	readonly inside?: Rect;
	readonly outside?: number;
}
export interface SpotSound {
	readonly id: number;
	readonly at: High;
	readonly volume: number;
	readonly speed?: number;
	readonly reach: number;
}
export interface Happening extends Omit<SpotSound, "id"> {
	readonly ids: ReadonlyArray<number>;
	/** Seconds from one to the next: at least, and at most. */
	readonly every: readonly [number, number];
	/** Seconds after which it is faded out. */
	readonly cut?: number;
}

/** Heard once when the place gets this attribute, by everybody in it. */
export interface Call {
	readonly attribute: string;
	readonly ids: ReadonlyArray<number>;
	readonly volume: number;
	readonly speed?: number;
	readonly cut: number;
	readonly at?: High;
}

export interface Soundscape {
	readonly beds: ReadonlyArray<Bed>;
	readonly spots: ReadonlyArray<SpotSound>;
	readonly happenings: ReadonlyArray<Happening>;
	readonly calls: ReadonlyArray<Call>;
}

const HALL: Rect = { x0: -72, x1: 54, z0: -200, z1: -78 };
const CANTEEN: Rect = { x0: -90, x1: -46, z0: -80, z1: -46 };

export const STEEL_SOUNDS: Soundscape = {
	beds: [
		{ id: 9112770701, volume: 0.1 },
		{ id: 9112838943, volume: 0.34, inside: HALL, outside: 0.22 },
		{ id: 9112890497, volume: 0.16, inside: HALL, outside: 0.1 },
		{ id: 9112746283, volume: 0.3, inside: CANTEEN, outside: 0 },
	],
	spots: [
		// The furnace draws one steady breath under everything else.
		{ id: 9112840253, at: { x: -5, y: 8, z: -180 }, volume: 0.5, speed: 0.6, reach: 90 },
		{ id: 9120500345, at: { x: -100, y: 4, z: -170 }, volume: 0.35, speed: 0.7, reach: 40 },
	],
	happenings: [
		// One heavy report from the press, and then room enough to hear a pail put down.
		{
			ids: [9119577718],
			at: { x: 36, y: 6, z: -148 },
			volume: 0.6,
			speed: 0.8,
			reach: 110,
			every: [7, 11],
			cut: 2.5,
		},
		{
			ids: [9116652038, 9116652012, 9116651251],
			at: { x: -35, y: 4, z: -145 },
			volume: 0.3,
			speed: 0.9,
			reach: 70,
			every: [3, 9],
			cut: 2,
		},
		{
			ids: [9113760343, 9113760226, 9116793372],
			at: { x: 10, y: 28, z: -130 },
			volume: 0.3,
			speed: 0.85,
			reach: 90,
			every: [9, 18],
			cut: 4,
		},
		{ ids: [9125720211, 9117656556], at: { x: -82, y: 4, z: -62 }, volume: 0.3, reach: 45, every: [5, 12], cut: 3 },
		{
			ids: [9112772474, 9112772426],
			at: { x: 60, y: 20, z: -240 },
			volume: 0.25,
			reach: 400,
			every: [45, 80],
			cut: 20,
		},
	],
	calls: [
		{ attribute: "Bell", ids: [9114369474, 9114369423], volume: 0.5, cut: 5 },
		{ attribute: "Alarm", ids: [9113073796, 9113073742], volume: 0.35, cut: 12 },
		{ attribute: "Feast", ids: [9120973904], volume: 0.5, cut: 7, at: { x: -66, y: 4, z: -62 } },
		{ attribute: "Lever", ids: [9120100153, 9120094991], volume: 0.8, cut: 2, at: { x: -49, y: 19, z: -138 } },
	],
};

export const SOUNDSCAPES: Readonly<Record<string, Soundscape>> = { steelworks: STEEL_SOUNDS };
