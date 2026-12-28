/**
 * Where people can walk, worked out from plain blocks on a grid. Used by the
 * tests, and by the server to refuse a defense that seals something off.
 */

import { Point } from "shared/carry/carryRules";
import { Block, DISTRICT_BOUNDS, Rect } from "shared/world/districtLayout";

const CELL = 2;
/** Half the width of someone carrying a crate. */
const SHOULDERS = 1.6;
const FLAT = 1;
const DIAGONAL = math.sqrt(2);

export class RouteMap {
	private readonly open = new Array<boolean>();
	private readonly columns: number;
	private readonly rows: number;

	constructor(
		blocks: ReadonlyArray<Block>,
		closed: ReadonlyArray<Rect> = [],
		private readonly bounds: Rect = DISTRICT_BOUNDS,
	) {
		this.columns = math.floor((bounds.x1 - bounds.x0) / CELL);
		this.rows = math.floor((bounds.z1 - bounds.z0) / CELL);
		for (let i = 0; i < this.columns * this.rows; i++) this.open.push(true);
		for (const block of blocks) if (block.y1 > FLAT && block.y0 < 5) this.fill(block);
		for (const rect of closed) this.fill(rect);
	}

	public connects(from: Point, to: Point): boolean {
		return this.length(from, to) !== undefined;
	}

	/** Studs walked by the shortest way, or undefined when there is none. */
	public length(from: Point, to: Point): number | undefined {
		return this.distancesFrom(from).get(this.nearestOpen(to));
	}

	/** Studs from one place to everywhere that can be reached. */
	public distancesFrom(from: Point): Map<number, number> {
		const start = this.nearestOpen(from);
		const far = new Map<number, number>([[start, 0]]);
		// Buckets by whole studs: close enough to shortest-first, and quick.
		const buckets = new Array<Array<number>>();
		buckets.push([start]);
		let level = 0;
		while (level < buckets.size()) {
			const bucket = buckets[level];
			let i = 0;
			while (bucket !== undefined && i < bucket.size()) {
				const cell = bucket[i];
				i += 1;
				const walked = far.get(cell)!;
				if (math.floor(walked) !== level) continue;
				this.eachNeighbour(cell, (beside, step) => {
					const total = walked + step;
					if ((far.get(beside) ?? math.huge) <= total) return;
					far.set(beside, total);
					const at = math.floor(total);
					while (buckets.size() <= at) buckets.push([]);
					buckets[at].push(beside);
				});
			}
			level += 1;
		}
		return far;
	}

	public cellAt(point: Point): number {
		return this.nearestOpen(point);
	}

	private eachNeighbour(cell: number, visit: (cell: number, step: number) => void): void {
		const column = cell % this.columns;
		const row = math.floor(cell / this.columns);
		for (let dx = -1; dx <= 1; dx++) {
			for (let dz = -1; dz <= 1; dz++) {
				if (dx === 0 && dz === 0) continue;
				if (!this.isOpen(column + dx, row + dz)) continue;
				// No squeezing diagonally past a corner.
				if (dx !== 0 && dz !== 0 && !(this.isOpen(column + dx, row) && this.isOpen(column, row + dz))) continue;
				visit((row + dz) * this.columns + column + dx, CELL * (dx !== 0 && dz !== 0 ? DIAGONAL : 1));
			}
		}
	}

	private isOpen(column: number, row: number): boolean {
		if (column < 0 || row < 0 || column >= this.columns || row >= this.rows) return false;
		return this.open[row * this.columns + column];
	}

	/** Loot can stand against a wall, so look a little around it. */
	private nearestOpen(point: Point): number {
		const column = math.floor((point.x - this.bounds.x0) / CELL);
		const row = math.floor((point.z - this.bounds.z0) / CELL);
		for (let ring = 0; ring <= 2; ring++) {
			for (let dx = -ring; dx <= ring; dx++) {
				for (let dz = -ring; dz <= ring; dz++) {
					if (this.isOpen(column + dx, row + dz)) return (row + dz) * this.columns + column + dx;
				}
			}
		}
		return -1;
	}

	private fill(rect: Rect): void {
		const cellOf = (value: number, low: number) => (value - low) / CELL - 0.5;
		const c0 = math.max(0, math.ceil(cellOf(rect.x0 - SHOULDERS, this.bounds.x0)));
		const c1 = math.min(this.columns - 1, math.floor(cellOf(rect.x1 + SHOULDERS, this.bounds.x0)));
		const r0 = math.max(0, math.ceil(cellOf(rect.z0 - SHOULDERS, this.bounds.z0)));
		const r1 = math.min(this.rows - 1, math.floor(cellOf(rect.z1 + SHOULDERS, this.bounds.z0)));
		for (let row = r0; row <= r1; row++) {
			for (let column = c0; column <= c1; column++) this.open[row * this.columns + column] = false;
		}
	}
}
