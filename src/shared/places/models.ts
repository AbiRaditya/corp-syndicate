/** Finished models of a place. They were drawn in its own studs, so they need no bounds: only where they stand, for what is there more than once. */

export interface Standing<Id extends string = string> {
	/** Its name in the kit. */
	readonly id: Id;
	/** The middle of it, from the point it was drawn around. */
	readonly mid: readonly [number, number, number];
	/** x, y, z and degrees about the upright axis. Missing for something drawn right where it belongs. */
	readonly at?: ReadonlyArray<readonly [number, number, number, number]>;
}

export interface Finish<Id extends string = string> {
	readonly models: ReadonlyArray<Standing<Id>>;
	readonly lamps: ReadonlyArray<PlaceLamp>;
	/** Solid parts that are not drawn any more, by name. */
	readonly seenThrough: ReadonlySet<string>;
}

export interface PlaceLamp {
	readonly at: readonly [number, number, number];
	/** What a beam looks at, and how wide it is. Light goes all ways without. */
	readonly to?: readonly [number, number, number];
	readonly angle?: number;
	readonly range: number;
	readonly color: readonly [number, number, number];
	readonly brightness: number;
}
