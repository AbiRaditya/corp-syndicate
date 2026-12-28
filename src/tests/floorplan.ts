/** Walking about on paper: what can be reached on a one-stud floor plan. */

import { Block, Rect, Spot } from "shared/world/districtLayout";

/** Half the width a loaded carrier needs. */
export const CARRIER_RADIUS = 2;

export function overlaps(a: Rect, b: Rect): boolean {
	return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
}

export function grow(rect: Rect, by: number): Rect {
	return { x0: rect.x0 - by, x1: rect.x1 + by, z0: rect.z0 - by, z1: rect.z1 + by };
}

export function contains(outer: Rect, inner: Rect): boolean {
	const slack = 1e-3;
	return (
		inner.x0 >= outer.x0 - slack &&
		inner.x1 <= outer.x1 + slack &&
		inner.z0 >= outer.z0 - slack &&
		inner.z1 <= outer.z1 + slack
	);
}

/** Flood fill over the floor plan. Anything between knee and head height blocks. */
export function reachable(
	bounds: Rect,
	blocks: ReadonlyArray<Block>,
	from: Spot,
	closed: ReadonlyArray<Rect> = [],
): (spot: Spot) => boolean {
	const b = bounds;
	const columns = b.x1 - b.x0;
	const rows = b.z1 - b.z0;
	const blocked = new Array<boolean>(columns * rows, false);
	const fill = (rect: Rect) => {
		const c0 = math.max(0, math.floor(rect.x0 - b.x0));
		const c1 = math.min(columns, math.ceil(rect.x1 - b.x0));
		const r0 = math.max(0, math.floor(rect.z0 - b.z0));
		const r1 = math.min(rows, math.ceil(rect.z1 - b.z0));
		for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) blocked[r * columns + c] = true;
	};
	for (const block of blocks) if (block.y0 < 5 && block.y1 > 1.5) fill(grow(block, CARRIER_RADIUS));
	for (const rect of closed) fill(rect);

	const indexOf = (spot: Spot) => math.floor(spot.z - b.z0) * columns + math.floor(spot.x - b.x0);
	const seen = new Array<boolean>(columns * rows, false);
	const queue = [indexOf(from)];
	if (blocked[queue[0]]) throw "start is inside a wall";
	seen[queue[0]] = true;
	// A while loop on purpose: roblox-ts reads a for loop's limit once, but this queue grows.
	let head = 0;
	while (head < queue.size()) {
		const at = queue[head];
		head++;
		const c = at % columns;
		const visit = (cell: number, ok: boolean) => {
			if (!ok || blocked[cell] || seen[cell]) return;
			seen[cell] = true;
			queue.push(cell);
		};
		visit(at - 1, c > 0);
		visit(at + 1, c < columns - 1);
		visit(at - columns, at >= columns);
		visit(at + columns, at < columns * (rows - 1));
	}
	return (spot) => seen[indexOf(spot)];
}

/** Two solid things with a gap that looks open but nobody fits through. */
export function findTrap(blocks: ReadonlyArray<Block>): string | undefined {
	const solid = blocks.filter((block) => block.y0 < 3 && block.y1 > 1.5);
	const isTrap = (gap: number) => gap > 0.1 && gap < 5;
	const isOpen = (x: number, z: number) =>
		solid.every((block) => x < block.x0 || x > block.x1 || z < block.z0 || z > block.z1);
	for (const a of solid) {
		for (const b of solid) {
			const z = [math.max(a.z0, b.z0), math.min(a.z1, b.z1)];
			const x = [math.max(a.x0, b.x0), math.min(a.x1, b.x1)];
			const beside = z[1] - z[0] > 0.5 && isTrap(b.x0 - a.x1) && isOpen((a.x1 + b.x0) / 2, (z[0] + z[1]) / 2);
			const behind = x[1] - x[0] > 0.5 && isTrap(b.z0 - a.z1) && isOpen((x[0] + x[1]) / 2, (a.z1 + b.z0) / 2);
			if (beside || behind) return `${a.name} and ${b.name} leave a gap people get stuck in`;
		}
	}
	return undefined;
}
