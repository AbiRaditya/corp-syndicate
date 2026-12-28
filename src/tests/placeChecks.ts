/** What every private place has to get right, whatever happens in it. */

import { CARRIER_RADIUS, contains, findTrap, grow, overlaps, reachable } from "./floorplan";
import { Board, unknownPaint } from "shared/jobs/yardPaints";
import { Piece } from "shared/world/dressingLayout";
import { Block, Rect, Spot } from "shared/world/districtLayout";

const MOST_PARTS = 350;
const MOST_LAMPS = 10;

/** Everyone can get to every spot, nobody can get out, and there is nowhere to get stuck. */
export function checkGround(
	bounds: Rect,
	blocks: ReadonlyArray<Block>,
	from: Spot,
	spots: ReadonlyArray<Spot>,
	closed: ReadonlyArray<Rect> = [],
): void {
	for (const block of blocks) if (!contains(bounds, block)) throw `${block.name} sticks out`;
	const canReach = reachable(bounds, blocks, from, closed);
	for (const spot of spots) if (!canReach(spot)) throw `(${spot.x}, ${spot.z}) cannot be reached`;
	const trap = findTrap(blocks);
	if (trap !== undefined) throw trap;
	const wide = grow(bounds, 30);
	const outside = reachable(wide, blocks, from);
	for (let x = wide.x0 + 1; x < wide.x1; x += 3) {
		for (const z of [wide.z0 + 1, wide.z1 - 2]) if (outside({ x, z })) throw `there is a way out to (${x}, ${z})`;
	}
	for (let z = wide.z0 + 1; z < wide.z1; z += 3) {
		for (const x of [wide.x0 + 1, wide.x1 - 2]) if (outside({ x, z })) throw `there is a way out to (${x}, ${z})`;
	}
}

/** Small enough for a phone, painted in known colors, and nothing that looks solid where people walk. */
export function checkScenery(
	walked: Rect,
	blocks: ReadonlyArray<Block>,
	pieces: ReadonlyArray<Piece>,
	boards: ReadonlyArray<Board>,
	drawnByHand: number,
	/** Low things people may walk through or over, by name. */
	open: ReadonlyArray<string> = [],
): void {
	const parts = blocks.size() + pieces.size() + boards.size() + drawnByHand;
	if (parts > MOST_PARTS) throw `${parts} parts`;
	const lamps = pieces.filter((piece) => piece.light !== undefined).size();
	if (lamps > MOST_LAMPS) throw `${lamps} lamps`;
	const odd = unknownPaint(pieces);
	if (odd !== undefined) throw `${odd.name} is painted ${odd.paint}`;
	for (const piece of pieces) {
		const { name, x0, x1, y0, y1, z0, z1 } = piece;
		for (const length of [x1 - x0, y1 - y0, z1 - z0]) if (length < 0.05) throw `${name} is ${length} thin`;
		if (y1 < 0.75 || y0 > 5.6 || open.includes(name) || !overlaps(piece, walked)) continue;
		const backed = blocks.some((block) => block.y1 > 1 && contains(grow(block, CARRIER_RADIUS / 2), piece));
		if (!backed) throw `${name} at (${x0}, ${y0}, ${z0}) stands where people walk`;
	}
}

/** Nothing solid stands where something this wide and tall rolls. */
export function checkWay(name: string, way: ReadonlyArray<Vector3>, half: number, blocks: ReadonlyArray<Block>): void {
	for (let i = 1; i < way.size(); i++) {
		const leg = way[i].sub(way[i - 1]);
		const steps = math.ceil(leg.Magnitude);
		for (let step = 0; step <= steps; step++) {
			const { X, Y, Z } = way[i - 1].add(leg.mul(step / math.max(1, steps)));
			const hit = blocks.find(
				(block) =>
					block.y1 > Y + 1 &&
					block.y0 < Y + 10 &&
					X > block.x0 - half &&
					X < block.x1 + half &&
					Z > block.z0 - half &&
					Z < block.z1 + half,
			);
			if (hit !== undefined) throw `${name} runs into ${hit.name} at (${X}, ${Y}, ${Z})`;
		}
	}
}

/** Bends turn a little at a time, and never back on themselves. */
export function checkBends(name: string, way: ReadonlyArray<Vector3>): void {
	for (let i = 2; i < way.size(); i++) {
		const [a, b] = [way[i - 1].sub(way[i - 2]), way[i].sub(way[i - 1])];
		if (a.Unit.Dot(b.Unit) < 0.9) throw `${name} turns too sharply at (${way[i - 1].X}, ${way[i - 1].Z})`;
	}
}
