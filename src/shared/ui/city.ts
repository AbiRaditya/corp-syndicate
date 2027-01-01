/**
 * Ironvale from above: where everything is, and how to get there from the pool hall. All of it in shares of one square
 * picture, from the upper left. The streets are a tree with its root at the pool hall, so any two places are connected
 * through the corner where their ways part.
 */

export const LANDMARKS = [
	"pool hall",
	"steelworks",
	"tow yard",
	"crown garage",
	"diner",
	"market square",
	"freight yard",
	"exchange",
	"harbor",
] as const;
export type Landmark = (typeof LANDMARKS)[number];

export interface Spot {
	readonly x: number;
	readonly y: number;
}

/** Every street corner a way goes past. */
const CORNERS: ReadonlyArray<readonly [x: number, y: number]> = [
	[0.222, 0.684],
	[0.297, 0.675],
	[0.28, 0.648],
	[0.207, 0.612],
	[0.221, 0.589],
	[0.321, 0.552],
	[0.274, 0.474],
	[0.286, 0.448],
	[0.389, 0.384],
	[0.414, 0.391],
	[0.703, 0.391],
	[0.758, 0.314],
	[0.784, 0.292],
	[0.822, 0.288],
	[0.867, 0.288],
	[0.261, 0.339],
	[0.218, 0.281],
	[0.425, 0.391],
	[0.439, 0.344],
	[0.49, 0.322],
	[0.516, 0.263],
	[0.447, 0.249],
	[0.156, 0.51],
	[0.444, 0.592],
	[0.627, 0.675],
	[0.692, 0.703],
	[0.649, 0.742],
	[0.624, 0.791],
	[0.75, 0.841],
	[0.644, 0.648],
	[0.693, 0.627],
	[0.71, 0.591],
	[0.891, 0.527],
	[0.488, 0.827],
];

interface Place {
	readonly name: string;
	/** The middle of the building, for whatever lights it up. */
	readonly art: Spot;
	/** Corners from the pool hall to the curb in front of it. */
	readonly way: ReadonlyArray<number>;
}

export const PLACES: Record<Landmark, Place> = {
	"pool hall": {
		name: "Pool hall",
		art: { x: 0.145, y: 0.752 },
		way: [0],
	},
	steelworks: {
		name: "Steelworks",
		art: { x: 0.856, y: 0.208 },
		way: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
	},
	"tow yard": {
		name: "Tow yard",
		art: { x: 0.195, y: 0.191 },
		way: [0, 1, 2, 3, 4, 5, 6, 7, 8, 15, 16],
	},
	"crown garage": {
		name: "Crown garage",
		art: { x: 0.472, y: 0.189 },
		way: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 17, 18, 19, 20, 21],
	},
	diner: {
		name: "Diner",
		art: { x: 0.139, y: 0.449 },
		way: [0, 1, 2, 3, 4, 5, 6, 22],
	},
	"market square": {
		name: "Market square",
		art: { x: 0.446, y: 0.522 },
		way: [0, 1, 2, 3, 4, 5, 23],
	},
	"freight yard": {
		name: "Freight yard",
		art: { x: 0.849, y: 0.77 },
		way: [0, 1, 24, 25, 26, 27, 28],
	},
	exchange: {
		name: "Telephone exchange",
		art: { x: 0.866, y: 0.429 },
		way: [0, 1, 24, 29, 30, 31, 32],
	},
	harbor: {
		name: "Harbor",
		art: { x: 0.495, y: 0.915 },
		way: [0, 1, 24, 25, 26, 27, 33],
	},
};

function cornerAt(index: number): Spot {
	const [x, y] = CORNERS[index];
	return { x, y };
}

/** Where a pin stands: on the street, in front of the place. */
export function curbOf(place: Landmark): Spot {
	const { way } = PLACES[place];
	return cornerAt(way[way.size() - 1]);
}

/** From one place to the next, back only as far as the corner where their ways part. */
function between(from: Landmark, to: Landmark): Array<number> {
	const [a, b] = [PLACES[from].way, PLACES[to].way];
	let shared = 0;
	while (shared < a.size() && shared < b.size() && a[shared] === b[shared]) shared++;
	const out = new Array<number>();
	for (let index = a.size() - 1; index >= shared - 1; index--) out.push(a[index]);
	for (let index = shared; index < b.size(); index++) out.push(b[index]);
	return out;
}

/** The way through any number of places, in their order. */
export function routeThrough(stops: ReadonlyArray<Landmark>): ReadonlyArray<Spot> {
	const corners = new Array<number>();
	for (let index = 1; index < stops.size(); index++) {
		for (const corner of between(stops[index - 1], stops[index])) {
			if (corners[corners.size() - 1] !== corner) corners.push(corner);
		}
	}
	return corners.map(cornerAt);
}

/** Dots at equal distances along a way, the last one at its end. */
export function dotsAlong(way: ReadonlyArray<Spot>, apart: number): ReadonlyArray<Spot> {
	const out = new Array<Spot>();
	let left = 0;
	for (let index = 1; index < way.size(); index++) {
		const [from, to] = [way[index - 1], way[index]];
		const long = math.sqrt((to.x - from.x) ** 2 + (to.y - from.y) ** 2);
		let at = left;
		while (at < long) {
			const share = at / long;
			out.push({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
			at += apart;
		}
		left = at - long;
	}
	const last = way[way.size() - 1] as Spot | undefined;
	if (last !== undefined) out.push(last);
	return out;
}
