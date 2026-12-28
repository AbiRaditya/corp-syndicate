import { describe, expect, it } from "../framework";
import { CITY_DRESSING, DECK_CLEARANCE } from "shared/world/cityLayout";
import {
	ATTACK_START,
	Block,
	CRATE_SPOTS,
	DISTRICT_BLOCKS,
	DISTRICT_BOUNDS,
	HOME,
	HOME_RESCUE,
	LOOKOUT_FOOT,
	LOOKOUT_POST,
	PASSAGES,
	POOL_HALL_POST,
	Rect,
	SAFE_SPOTS,
	Spot,
	STANDBY,
	TILL_SPOTS,
	VAN_DROP,
	WAREHOUSE_POST,
} from "shared/world/districtLayout";
import {
	DISTRICT_DRESSING,
	FLOOR_DRESSING,
	HIDDEN,
	LOOKOUT_DRESSING,
	Piece,
	ROOF_SIGN,
} from "shared/world/dressingLayout";
import { PLACEMENTS, STRIP, stripBlocks, worldBounds } from "shared/world/worldMap";

const MAX_DISTRICT_PARTS = 350;
const MAX_CITY_PARTS = 500;
const MAX_LIGHTS = 10;
/** Paint on the floor: too flat to hide anything. */
const FLAT = 0.4;
const HEAD_HEIGHT = 6;
/** How far a loose prop may stand out from the wall behind it. */
const PROP_DEPTH = 3.5;
const SLENDER = 1.3;

function overlaps(a: Rect, b: Rect): boolean {
	return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

function grow(rect: Rect, by: number): Rect {
	return { x0: rect.x0 - by, x1: rect.x1 + by, z0: rect.z0 - by, z1: rect.z1 + by };
}

function contains(outer: Rect, inner: Rect): boolean {
	const slack = 1e-3;
	return (
		inner.x0 >= outer.x0 - slack &&
		inner.x1 <= outer.x1 + slack &&
		inner.z0 >= outer.z0 - slack &&
		inner.z1 <= outer.z1 + slack
	);
}

function describePiece(piece: Piece): string {
	return `${piece.name} at (${piece.x0}, ${piece.y0}, ${piece.z0})`;
}

/** Would someone standing on a floor at this height take the piece for something solid? */
function looksSolid(piece: Piece, floor: number): boolean {
	return piece.y1 > floor + FLAT && piece.y0 < floor + HEAD_HEIGHT;
}

const solids: ReadonlyArray<Block> = DISTRICT_BLOCKS.filter((block) => block.y1 > 1);

function lampCount(pieces: ReadonlyArray<Piece>): number {
	return pieces.filter((piece) => piece.light !== undefined).size();
}

describe("Dressing budget", () => {
	it("stays small enough for phones", () => {
		let floors = 0;
		for (const floor of FLOOR_DRESSING) floors += floor.size();
		const most = DISTRICT_DRESSING.size() + LOOKOUT_DRESSING.size() + math.max(ROOF_SIGN.size(), floors);
		if (most > MAX_DISTRICT_PARTS + 50) throw `${most} parts in a finished district`;
		if (DISTRICT_DRESSING.size() > MAX_DISTRICT_PARTS) throw `${DISTRICT_DRESSING.size()} parts in a district`;
		if (CITY_DRESSING.size() > MAX_CITY_PARTS) throw `${CITY_DRESSING.size()} parts in the city`;
		if (lampCount(DISTRICT_DRESSING) > MAX_LIGHTS) throw `${lampCount(DISTRICT_DRESSING)} lights in a district`;
		expect(lampCount(CITY_DRESSING)).toBeLessThanOrEqual(MAX_LIGHTS);
	});

	it("has no inside-out or paper-thin parts", () => {
		for (const piece of [...DISTRICT_DRESSING, ...CITY_DRESSING]) {
			const size = [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0];
			for (const length of size) if (length < 0.035 || length > 2048) throw describePiece(piece);
		}
	});
});

describe("Dressing and cover", () => {
	it("never looks like cover where nothing is solid", () => {
		for (const piece of DISTRICT_DRESSING) {
			if (!looksSolid(piece, 0)) continue;
			const slender = piece.x1 - piece.x0 <= SLENDER && piece.z1 - piece.z0 <= SLENDER;
			const onSolid = solids.some((block) => block.y0 < HEAD_HEIGHT && contains(grow(block, 1), piece));
			// Loose props lean on a wall that is taller than they are.
			const byWall = solids.some(
				(block) => block.y0 === 0 && block.y1 >= piece.y1 - 1 && contains(grow(block, PROP_DEPTH), piece),
			);
			if (!slender && !onSolid && !byWall) throw `${describePiece(piece)} looks solid but is not`;
		}
	});

	it("keeps the lookout's view clear", () => {
		const post: Rect = { x0: -23, x1: 24, z0: -93, z1: -85 };
		for (const piece of [...DISTRICT_DRESSING, ...LOOKOUT_DRESSING]) {
			if (overlaps(piece, post) && looksSolid(piece, LOOKOUT_POST.y)) throw describePiece(piece);
		}
	});

	it("draws every hidden block again within a stud of where it is solid", () => {
		for (const name of HIDDEN) {
			const block = DISTRICT_BLOCKS.find((each) => each.name === name)!;
			const drawn = DISTRICT_DRESSING.filter((piece) => piece.y1 > FLAT && contains(grow(block, 1), piece));
			const reach = (pick: (piece: Piece) => number) => drawn.map(pick);
			expect(math.min(...reach((p) => p.x0))).toBeLessThanOrEqual(block.x0 + 0.5);
			expect(math.max(...reach((p) => p.x1))).toBeGreaterThanOrEqual(block.x1 - 0.5);
			expect(math.min(...reach((p) => p.z0))).toBeLessThanOrEqual(block.z0 + 0.5);
			expect(math.max(...reach((p) => p.z1))).toBeGreaterThanOrEqual(block.z1 - 0.5);
			const top = math.max(...drawn.filter((p) => p.y0 < block.y1).map((p) => p.y1));
			expect(math.abs(top - block.y1)).toBeLessThanOrEqual(1);
		}
	});
});

describe("Dressing and routes", () => {
	it("leaves every doorway empty", () => {
		for (const passage of PASSAGES) {
			for (const piece of DISTRICT_DRESSING) {
				if (piece.y1 <= FLAT || piece.y0 >= passage.height) continue;
				if (overlaps(grow(passage, -0.1), piece)) throw `${describePiece(piece)} is in the ${passage.name}`;
			}
		}
	});

	it("keeps clear of loot, posts and starting places", () => {
		const spots: ReadonlyArray<Spot> = [
			...SAFE_SPOTS,
			...CRATE_SPOTS,
			...STANDBY,
			TILL_SPOTS.garage,
			TILL_SPOTS["pool hall"],
			VAN_DROP,
			ATTACK_START,
			HOME,
			HOME_RESCUE,
			LOOKOUT_FOOT,
			WAREHOUSE_POST,
			POOL_HALL_POST,
		];
		for (const spot of spots) {
			const room = grow({ x0: spot.x, x1: spot.x, z0: spot.z, z1: spot.z }, 2);
			for (const piece of DISTRICT_DRESSING) {
				if (looksSolid(piece, 0) && overlaps(room, piece)) throw `${describePiece(piece)} crowds a spot`;
			}
		}
	});

	it("leaves the garden's middle open for headstones", () => {
		const plot: Rect = { x0: 100, x1: 130, z0: -126, z1: -96 };
		for (const piece of DISTRICT_DRESSING) {
			if (piece.y0 < 12 && overlaps(plot, piece)) throw `${describePiece(piece)} is on the headstone plot`;
		}
	});

	it("stays inside its own block", () => {
		for (const piece of DISTRICT_DRESSING) {
			if (!contains(grow(DISTRICT_BOUNDS, 1), piece)) throw `${describePiece(piece)} leaves the district`;
		}
	});
});

describe("City scenery", () => {
	const walls = stripBlocks().filter((block) => block.y1 > 1.5);

	it("puts nothing on the Strip that looks like cover", () => {
		for (const piece of CITY_DRESSING) {
			if (!overlaps(piece, STRIP) || piece.y1 <= FLAT || piece.y0 >= DECK_CLEARANCE) continue;
			if (!walls.some((wall) => contains(grow(wall, 1), piece)))
				throw `${describePiece(piece)} stands in the road`;
		}
	});

	it("keeps out of every district", () => {
		for (const placement of PLACEMENTS) {
			const bounds = worldBounds(placement);
			for (const piece of CITY_DRESSING) {
				if (piece.y1 <= FLAT || !overlaps(bounds, piece)) continue;
				// Only roof edges that hang over the wall from next door.
				if (piece.y0 < 14) throw `${describePiece(piece)} is inside a district`;
			}
		}
	});
});
