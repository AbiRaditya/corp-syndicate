import { OUTER } from "shared/family/pool/physics";
import { describe, expect, it } from "../framework";
import { contains, grow, overlaps } from "../floorplan";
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
	POOL_TABLES,
} from "shared/world/dressingLayout";

const MAX_DISTRICT_PARTS = 350;
const MAX_LIGHTS = 10;
/** The finished street has posts, lit doors and a lit hall. Measured on a phone screen in Studio. */
const MAX_LIGHTS_WITH_MODELS = 17;
/** Paint on the floor: too flat to hide anything. */
const FLAT = 0.4;
const HEAD_HEIGHT = 6;
/** How far a loose prop may stand out from the wall behind it. */
const PROP_DEPTH = 3.5;
const SLENDER = 1.3;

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
		const finished = DISTRICT_DRESSING.filter((piece) => piece.unless === undefined);
		const plain = DISTRICT_DRESSING.filter((piece) => piece.modelOnly !== true && piece.within === undefined);
		const withModels = finished.size();
		const without = plain.size();
		if (withModels > MAX_DISTRICT_PARTS) throw `${withModels} parts with every model`;
		const most = without + LOOKOUT_DRESSING.size() + math.max(ROOF_SIGN.size(), floors);
		if (most > MAX_DISTRICT_PARTS + 60) throw `${most} parts in a finished district`;
		if (without > MAX_DISTRICT_PARTS) throw `${without} parts in a district`;
		if (lampCount(plain) > MAX_LIGHTS) throw `${lampCount(plain)} lights in a district`;
		if (lampCount(finished) > MAX_LIGHTS_WITH_MODELS) throw `${lampCount(finished)} lights with every model`;
	});

	it("has no inside-out or paper-thin parts", () => {
		for (const piece of DISTRICT_DRESSING) {
			const size = [piece.x1 - piece.x0, piece.y1 - piece.y0, piece.z1 - piece.z0];
			for (const length of size) if (length < 0.035 || length > 2048) throw describePiece(piece);
		}
	});
});

describe("Dressing and cover", () => {
	it("never looks like cover where nothing is solid", () => {
		for (const piece of DISTRICT_DRESSING) {
			if (!looksSolid(piece, 0) || piece.skin === true) continue;
			const slender = piece.x1 - piece.x0 <= SLENDER && piece.z1 - piece.z0 <= SLENDER;
			const onSolid = solids.some((block) => block.y0 < HEAD_HEIGHT && contains(grow(block, 1), piece));
			// Loose props lean on a wall that is taller than they are.
			const byWall = solids.some(
				(block) => block.y0 === 0 && block.y1 >= piece.y1 - 1 && contains(grow(block, PROP_DEPTH), piece),
			);
			if (!slender && !onSolid && !byWall) throw `${describePiece(piece)} looks solid but is not`;
		}
	});

	it("leaves out of this only finished buildings, which are checked where they are made", () => {
		for (const piece of DISTRICT_DRESSING) {
			if (piece.skin === true && piece.modelOnly !== true) throw `${describePiece(piece)} is no building`;
		}
		expect(true).toBe(true);
	});

	it("keeps the lookout's view clear", () => {
		// Starts past the edge of the garage roof, which hangs over the closed side.
		const post: Rect = { x0: -22.4, x1: 24, z0: -93, z1: -85 };
		for (const piece of [...DISTRICT_DRESSING, ...LOOKOUT_DRESSING]) {
			if (overlaps(piece, post) && looksSolid(piece, LOOKOUT_POST.y)) throw describePiece(piece);
		}
	});

	it("draws every hidden block again within a stud of where it is solid", () => {
		for (const { x, z } of POOL_TABLES) {
			// Cut out of shapes instead of put together from pieces, and just as large as they are solid.
			const slate = DISTRICT_BLOCKS.find(
				(each) => each.name.sub(1, 9) === "PoolTable" && each.x0 < x && each.x1 > x,
			)!;
			expect(slate.x0).toBe(x - OUTER.x);
			expect(slate.x1).toBe(x + OUTER.x);
			expect(slate.z0).toBe(z - OUTER.z);
			expect(slate.z1).toBe(z + OUTER.z);
		}
		for (const name of HIDDEN) {
			if (name.sub(1, 9) === "PoolTable") continue;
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
				if (piece.skin !== true && looksSolid(piece, 0) && overlaps(room, piece))
					throw `${describePiece(piece)} crowds a spot`;
			}
		}
	});

	it("leaves the garden's middle open for headstones", () => {
		const plot: Rect = { x0: 100, x1: 130, z0: -126, z1: -96 };
		for (const piece of DISTRICT_DRESSING) {
			if (piece.skin !== true && piece.y0 < 12 && overlaps(plot, piece))
				throw `${describePiece(piece)} is on the headstone plot`;
		}
	});

	it("stays inside its own block", () => {
		for (const piece of DISTRICT_DRESSING) {
			if (!contains(grow(DISTRICT_BOUNDS, 1), piece)) throw `${describePiece(piece)} leaves the district`;
		}
	});
});
