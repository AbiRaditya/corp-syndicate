/**
 * Every painted part of the interface, and what stands in for it until it is there. Fill in an asset id, and the
 * painting takes the place of the drawing everywhere at once. Nothing else has to change.
 */

/** Painted sheets, as "rbxassetid://...". Empty means drawn from plain shapes. */
export const SHEETS = {
	/** The city from above, 1024 x 1024, edge to edge. */
	map: "rbxassetid://73612557978252",
	/** Nine places lit up, three by three, in the order of LANDMARKS. */
	landmarks: "rbxassetid://110167969842237",
	/** Flat ivory signs, six by six, in the order of ICONS. */
	icons: "rbxassetid://91931495469501",
	/** Fins, sun, rim, scale, pointer, corner, spotlight and slip, four by two. */
	ornaments: "rbxassetid://85342685834818",
	/** The pool hall at night, without anybody in it. */
	hall: "rbxassetid://72957193355698",
	/** A lamp, its light and a round stage, for whoever stands in front of it. */
	dressing: "rbxassetid://76369686069317",
	/** The picture in the Ledger. */
	cutting: "rbxassetid://97304514054959",
	/** Roofs and chimneys along the bottom of a page, on nothing. */
	skyline: "rbxassetid://70706287345988",
};

export const ICONS = [
	...(["cash", "crate", "time", "shield", "lock", "tick"] as const),
	...(["cross", "gear", "quiet", "loud", "question", "alarm"] as const),
	...(["regroup", "bat", "crowbar", "pistol", "shotgun", "revolver"] as const),
	...(["knuckles", "fists", "car", "fixer", "driver", "lookout"] as const),
	...(["enforcer", "bandage", "calendar", "news", "phone", "house"] as const),
	...(["people", "map", "raid", "shop", "arrow", "star"] as const),
] as const;
export type IconName = (typeof ICONS)[number];
/** Signs that are on no sheet yet, and always drawn. */
type DrawnName = "paw" | "rain" | "moon" | "key" | "truck" | "overalls" | "cutters";
export type AnyIcon = IconName | DrawnName;

export const ORNAMENTS = ["fins", "sun", "rim", "scale", "pointer", "corner", "spotlight", "slip"] as const;

interface Grid {
	readonly across: number;
	/** The side of one cell, in pixels. */
	readonly side: number;
}
export const ICON_GRID: Grid = { across: 6, side: 170 };
export const LANDMARK_GRID: Grid = { across: 3, side: 340 };
export const ORNAMENT_GRID: Grid = { across: 4, side: 256 };

/** Where a picture is on its sheet. */
export function cellOf(index: number, { across, side }: Grid): { readonly offset: Vector2; readonly size: Vector2 } {
	return {
		offset: new Vector2((index % across) * side, math.floor(index / across) * side),
		size: new Vector2(side, side),
	};
}

/** One plain shape of a drawn sign, on a field of 24 by 24. */
export interface Piece {
	readonly at: readonly [x: number, y: number, wide: number, tall: number];
	/** Rounded at the top and at the bottom. */
	readonly round?: readonly [number, number];
	readonly turn?: number;
	/** Only its outline, this thick. */
	readonly line?: number;
	/** In the color of whatever is behind, as if cut out. */
	readonly cut?: boolean;
}

const full = 12;
const box = (...at: Piece["at"]): Piece => ({ at });
const bar = (turn: number, ...at: Piece["at"]): Piece => ({ at, turn });
const ring = (x: number, y: number, size: number, line = 2): Piece => ({
	at: [x, y, size, size],
	round: [full, full],
	line,
});
const disc = (x: number, y: number, size: number, cut = false): Piece => ({
	at: [x, y, size, size],
	round: [full, full],
	cut,
});
const SMALL_TICK: ReadonlyArray<Piece> = [bar(45, 7.5, 11.5, 5, 2), bar(-48, 9.8, 10, 8, 2)];

export const DRAWN: Record<AnyIcon, ReadonlyArray<Piece>> = {
	cash: [
		{ at: [2, 7, 20, 13], round: [2, 2], line: 2 },
		disc(9, 10.5, 6),
		box(4, 3, 16, 2),
		box(4.5, 12.5, 2, 2),
		box(17.5, 12.5, 2, 2),
	],
	crate: [
		...[
			{ at: [1, 2, 22, 5], round: [1, 1] } satisfies Piece,
			{ at: [1, 17, 22, 5], round: [1, 1] } satisfies Piece,
		],
		...[box(2, 8, 3.6, 8), box(18.4, 8, 3.6, 8), bar(-36, 5, 10.5, 14, 3)],
	],
	time: [ring(4, 6, 16), box(10, 1, 4, 3), box(11, 9, 2, 6), bar(0, 11, 13, 5, 2)],
	shield: [{ at: [4, 2, 16, 20], round: [2, 10], line: 2 }, ...SMALL_TICK],
	lock: [
		{ at: [7, 2, 10, 14], round: [5, 1], line: 2.4 },
		{ at: [4, 10, 16, 12], round: [2, 2] },
		{ at: [11, 14, 2, 4.5], cut: true },
	],
	tick: [bar(45, 2.5, 13, 9, 3), bar(-48, 6.6, 10.4, 16, 3)],
	cross: [bar(45, 2, 10.5, 20, 3), bar(-45, 2, 10.5, 20, 3)],
	gear: [...[0, 45, 90, 135].map((turn) => bar(turn, 10, 1, 4, 22)), disc(4, 4, 16), disc(8.5, 8.5, 7, true)],
	quiet: [box(2, 9, 4, 6), box(6, 7, 2.4, 10), box(8.2, 5, 2.4, 14), bar(45, 13, 11, 10, 2), bar(-45, 13, 11, 10, 2)],
	loud: [
		...[box(2, 9, 4, 6), box(6, 7, 2.4, 10), box(8.2, 5, 2.4, 14)],
		...[box(13, 9, 2, 6), box(16.5, 6.5, 2, 11), box(20, 4, 2, 16)],
	],
	question: [
		{ at: [6, 2, 12, 11], round: [6, 6], line: 3 },
		{ at: [4, 7, 7, 7], cut: true },
		box(10.5, 11, 3, 5),
		box(10.5, 18, 3, 3),
	],
	alarm: [{ at: [10, 2, 4, 14], round: [2, 1] }, disc(10, 18, 4)],
	regroup: [
		disc(9, 9, 6),
		...[0, 90].map((turn) => bar(turn, 10.8, 0, 2.4, 6)),
		box(10.8, 18, 2.4, 6),
		box(0, 10.8, 6, 2.4),
		box(18, 10.8, 6, 2.4),
	],
	bat: [bar(-45, 1, 11, 22, 2), { at: [9, 6.4, 14, 4.4], round: [2, 2], turn: -45 }, disc(1.8, 18.6, 3.6)],
	crowbar: [bar(-45, 1.5, 11, 21, 2.4), bar(0, 15.5, 2.6, 6.5, 2.4), bar(-90, 0.6, 18.4, 5, 2.4)],
	pistol: [
		{ at: [2, 5, 20, 5.4], round: [1, 1] },
		{ at: [3.4, 8, 5.6, 12], round: [1, 1], turn: 14 },
		{ at: [8, 9, 6, 5.6], round: [1, 3], line: 1.6 },
	],
	shotgun: [box(5, 8, 18, 2.4), box(12, 11.4, 7, 2.6), { at: [0.6, 9, 8, 4.6], round: [1, 1], turn: -14 }],
	revolver: [
		box(9, 6, 14, 3.2),
		{ at: [6.4, 5.4, 7, 6.4], round: [1, 1] },
		{ at: [3, 8.6, 5, 11.6], round: [2, 1], turn: 18 },
		{ at: [8, 10, 5, 5], round: [1, 3], line: 1.5 },
	],
	knuckles: [...[0, 1, 2, 3].map((each) => ring(1 + each * 5.2, 6, 6.4, 1.8)), { at: [3, 13, 18, 4], round: [1, 2] }],
	fists: [
		{ at: [4, 7, 16, 13], round: [3, 4] },
		...[8, 12, 16].map((x): Piece => ({ at: [x - 0.5, 7, 1, 6], cut: true })),
		{ at: [3, 13, 9, 1], cut: true },
	],
	car: [
		{ at: [5, 5, 14, 9], round: [4, 0], line: 2 },
		{ at: [1, 11, 22, 7], round: [3, 1] },
		disc(3.6, 15, 6),
		disc(14.4, 15, 6),
	],
	fixer: [bar(-45, 5, 11, 17, 3.4), ring(13.4, 1.6, 9, 3), { at: [17.6, 0.6, 5.4, 4.6], turn: -45, cut: true }],
	driver: [ring(2, 2, 20, 2.6), disc(9, 9, 6), box(3, 11, 18, 2), box(11, 12, 2, 9)],
	lookout: [{ at: [1, 6, 22, 12], round: [11, 11], line: 2 }, disc(8.4, 8.4, 7.2), disc(11, 10.4, 2.4, true)],
	enforcer: [
		ring(1, 1, 22, 2),
		{ at: [6.5, 8, 11, 9], round: [2, 3] },
		...[9.8, 12.6].map((x): Piece => ({ at: [x, 8, 0.9, 4.4], cut: true })),
	],
	bandage: [
		{ at: [1, 8.4, 22, 7.4], round: [4, 4], turn: -45 },
		...[9, 12].map((x): Piece => ({ at: [x, 11, 2, 2], cut: true })),
	],
	calendar: [
		{ at: [3, 5, 18, 16], round: [1, 1], line: 2 },
		box(3, 5, 18, 5),
		box(7, 2, 2, 4),
		box(15, 2, 2, 4),
		box(7, 13, 4, 4),
	],
	news: [
		{ at: [3, 3, 18, 18], line: 2 },
		box(6, 6.4, 12, 3),
		box(6, 11.4, 5, 6),
		box(13, 12, 5, 1.6),
		box(13, 15.4, 5, 1.6),
	],
	phone: [{ at: [2, 4, 20, 5], round: [3, 2] }, { at: [5, 9, 14, 11], round: [4, 1] }, disc(9, 11.6, 6, true)],
	house: [
		bar(-38, 1, 6, 13, 2.6),
		bar(38, 10, 6, 13, 2.6),
		{ at: [5, 9, 14, 12] },
		{ at: [10, 14, 4, 7], cut: true },
	],
	people: [
		disc(5, 4, 6),
		{ at: [3, 11, 10, 9], round: [5, 1] },
		disc(14, 5.4, 5),
		{ at: [14, 11.4, 8, 8.6], round: [4, 1] },
	],
	map: [{ at: [2, 4, 20, 16], line: 2 }, box(8.4, 4, 1.6, 16), box(14.6, 4, 1.6, 16), disc(16.6, 7, 3.6)],
	raid: [{ at: [1, 8, 22, 8], round: [3, 4] }, disc(5, 9.6, 4.4, true), disc(14.6, 9.6, 4.4, true)],
	shop: [
		box(2, 4, 20, 3),
		...[2, 9, 16].map((x): Piece => ({ at: [x, 7, 6, 4], round: [0, 3] })),
		{ at: [4, 12, 16, 9], line: 2 },
	],
	arrow: [box(2, 10.6, 16, 2.8), bar(45, 12, 7.2, 10, 2.8), bar(-45, 12, 14, 10, 2.8)],
	star: [0, 36, 72, 108, 144].map((turn) => bar(turn, 10.4, 1, 3.2, 22)),
	paw: [disc(2, 7, 5), disc(7, 2.4, 5.2), disc(12, 2.4, 5.2), disc(17, 7, 5), { at: [6, 11, 12, 10], round: [6, 4] }],
	rain: [
		...[disc(3, 6, 9), disc(8, 2.6, 11), { at: [4, 8, 17, 6.4], round: [3, 3] } satisfies Piece],
		...[bar(20, 6, 16, 2, 6), bar(20, 11, 16, 2, 6), bar(20, 16, 16, 2, 6)],
	],
	moon: [disc(3, 3, 18), disc(8.4, 0.4, 16, true)],
	key: [ring(1.6, 7, 10, 2.6), box(11, 10.8, 12, 2.6), box(17, 12, 2.4, 5), box(20.6, 12, 2.4, 4)],
	truck: [
		...[{ at: [14, 7, 8, 10], round: [3, 1] } satisfies Piece, box(1, 12, 14, 4), bar(-34, 2, 7.4, 13, 2.2)],
		...[{ at: [16.4, 9, 4, 3.4], cut: true } satisfies Piece, disc(3, 14, 6), disc(14.6, 14, 6)],
	],
	overalls: [
		...[box(6, 2, 2.4, 7), box(15.6, 2, 2.4, 7), { at: [6, 7.4, 12, 9], round: [1, 0] } satisfies Piece],
		...[box(5, 13, 6, 9), box(13, 13, 6, 9), { at: [9.4, 9.4, 5.2, 3.6], cut: true } satisfies Piece],
	],
	cutters: [
		...[bar(18, 9.4, 2.8, 2.8, 20), bar(-18, 11.8, 2.8, 2.8, 20), bar(18, 11.1, 1.4, 4.6, 6.4)],
		...[bar(-18, 8.3, 1.4, 4.6, 6.4), disc(10.7, 7.7, 2.6, true)],
		...[bar(18, 6.2, 16.6, 4.2, 7), bar(-18, 13.6, 16.6, 4.2, 7)],
	],
};

/** Fetched before the first page opens, so that nobody sees an empty room. */
export function loadPictures(): void {
	const all = new Array<string>();
	for (const [, id] of pairs(SHEETS)) if (id !== "") all.push(id);
	task.spawn(() => pcall(() => game.GetService("ContentProvider").PreloadAsync(all)));
}
