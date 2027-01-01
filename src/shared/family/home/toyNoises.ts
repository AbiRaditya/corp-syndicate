/**
 * What the things at home sound like. Free recordings from Roblox's own
 * library by ProSoundEffects, cut to the part that is wanted. Every one was
 * listened to for where it begins.
 */

export interface Clip {
	readonly id: number;
	/** Which part of the recording, in seconds. All of it when missing. */
	readonly from?: number;
	readonly to?: number;
	readonly volume: number;
	readonly pitch?: number;
	/** Goes on until it is stopped. */
	readonly loops?: boolean;
	/** Studs until nobody hears it. */
	readonly far?: number;
}

export const TOY_NOISES = {
	sit: { id: 9113534108, from: 0.1, to: 0.6, volume: 0.35 },
	switch: { id: 9125609743, from: 0.12, to: 0.7, volume: 0.8 },
	"neon on": { id: 9117072474, from: 0.4, to: 2.2, volume: 0.7, far: 90 },
	flame: { id: 9120192302, from: 0, to: 2, volume: 0.6, pitch: 0.8 },
	boiling: { id: 9120500145, from: 0.4, to: 8, volume: 1.4, loops: true, far: 40 },
	pour: { id: 9117865590, from: 0.25, to: 2.1, volume: 1 },
	cup: { id: 9113846675, from: 0, to: 0.7, volume: 0.6 },
	page: { id: 9117230712, from: 0.15, to: 0.7, volume: 0.8 },
	crumple: { id: 9125723704, from: 0, to: 0.7, volume: 1.2 },
	"paper lands": { id: 9117085970, from: 0, to: 0.4, volume: 0.9 },
	shutter: { id: 9113692801, from: 1, to: 1.9, volume: 0.35, pitch: 1.5 },
	ring: { id: 9117304268, from: 0.1, to: 1.5, volume: 0.9, far: 110 },
	"hang up": { id: 9126096480, from: 0.04, to: 0.5, volume: 0.6 },
	valve: { id: 9114383649, from: 0.18, to: 0.9, volume: 0.5 },
	water: { id: 9112858837, from: 0.2, to: 12, volume: 0.5, pitch: 1.25, loops: true, far: 80 },
	dial: { id: 9118044089, from: 0.25, to: 1.5, volume: 0.45, pitch: 1.2 },
	bolt: { id: 9116870200, from: 0.8, to: 1.4, volume: 0.35, pitch: 0.7 },
	leather: { id: 9117968447, from: 0, to: 0.5, volume: 1 },
} satisfies Record<string, Clip>;
export type NoiseId = keyof typeof TOY_NOISES;
