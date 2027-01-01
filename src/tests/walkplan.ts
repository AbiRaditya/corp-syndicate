/** Walking about on paper, up and down stairs: what can be reached on all floors of a place, stud by stud. */

import { High, Solid } from "shared/places/place";
import { Rect } from "shared/world/districtLayout";

/** What a body steps up without jumping, and the room it needs. */
const STEP = 1.6;
const TALL = 5.5;
const SLIM = 1.4;
/** Nobody in a hurry minds a fall like this. */
const DROP = 6;

interface Floor {
	readonly y: number;
	seen: boolean;
}

export class Walk {
	private readonly columns: number;
	private readonly rows: number;
	private readonly floors: Array<Array<Floor>>;

	constructor(
		private readonly bounds: Rect,
		solids: ReadonlyArray<Solid>,
		closed: ReadonlyArray<Rect> = [],
	) {
		this.columns = bounds.x1 - bounds.x0;
		this.rows = bounds.z1 - bounds.z0;
		const tops = new Array<Array<number>>(this.columns * this.rows);
		const walls = new Array<Array<Solid>>(this.columns * this.rows);
		for (let i = 0; i < this.columns * this.rows; i++) {
			tops.push([]);
			walls.push([]);
		}
		for (const solid of solids) {
			this.each(solid, 0, (cell) => tops[cell].push(solid.y1));
			this.each(solid, SLIM, (cell) => walls[cell].push(solid));
		}
		this.floors = tops.map((heights, cell) => {
			const shut = closed.some((rect) => this.isIn(rect, cell));
			const out = new Array<Floor>();
			for (const y of heights) {
				if (shut || out.some((floor) => math.abs(floor.y - y) < 0.3)) continue;
				if (walls[cell].some((solid) => solid.y1 > y + STEP && solid.y0 < y + TALL)) continue;
				out.push({ y, seen: false });
			}
			return out;
		});
	}

	private isIn(rect: Rect, cell: number): boolean {
		const x = this.bounds.x0 + (cell % this.columns) + 0.5;
		const z = this.bounds.z0 + math.floor(cell / this.columns) + 0.5;
		return x > rect.x0 && x < rect.x1 && z > rect.z0 && z < rect.z1;
	}

	private each(rect: Rect, by: number, visit: (cell: number) => void): void {
		const { x0, z0 } = this.bounds;
		const [c0, c1] = [
			math.max(0, math.ceil(rect.x0 - by - x0 - 0.5)),
			math.min(this.columns - 1, math.floor(rect.x1 + by - x0 - 0.5)),
		];
		const [r0, r1] = [
			math.max(0, math.ceil(rect.z0 - by - z0 - 0.5)),
			math.min(this.rows - 1, math.floor(rect.z1 + by - z0 - 0.5)),
		];
		for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) visit(r * this.columns + c);
	}

	private floorAt({ x, y = 0, z }: High): Floor | undefined {
		const cell = math.floor(z - this.bounds.z0) * this.columns + math.floor(x - this.bounds.x0);
		return this.floors[cell]?.find((floor) => math.abs(floor.y - y) < 1.2);
	}

	/** Go everywhere one can from here. */
	public from(spot: High): this {
		const begin = this.floorAt(spot);
		if (begin === undefined) throw `nobody can stand at (${spot.x}, ${spot.y ?? 0}, ${spot.z})`;
		for (const cell of this.floors) for (const floor of cell) floor.seen = false;
		begin.seen = true;
		const start = math.floor(spot.z - this.bounds.z0) * this.columns + math.floor(spot.x - this.bounds.x0);
		const queue: Array<[number, number]> = [[start, begin.y]];
		let head = 0;
		while (head < queue.size()) {
			const [cell, y] = queue[head];
			head += 1;
			const c = cell % this.columns;
			const visit = (to: number, ok: boolean) => {
				if (!ok || to < 0 || to >= this.floors.size()) return;
				for (const floor of this.floors[to]) {
					if (floor.seen || floor.y > y + STEP || floor.y < y - DROP) continue;
					floor.seen = true;
					queue.push([to, floor.y]);
				}
			};
			visit(cell - 1, c > 0);
			visit(cell + 1, c < this.columns - 1);
			visit(cell - this.columns, true);
			visit(cell + this.columns, true);
		}
		return this;
	}

	public canReach(spot: High): boolean {
		return this.floorAt(spot)?.seen === true;
	}

	/** Whether anybody got to the edge of the map, which is a way out of it. */
	public wayOut(): string | undefined {
		for (let cell = 0; cell < this.floors.size(); cell++) {
			const [c, r] = [cell % this.columns, math.floor(cell / this.columns)];
			if (c > 0 && c < this.columns - 1 && r > 0 && r < this.rows - 1) continue;
			const open = this.floors[cell].find((floor) => floor.seen);
			if (open !== undefined) return `(${this.bounds.x0 + c}, ${open.y}, ${this.bounds.z0 + r})`;
		}
		return undefined;
	}

	/** One letter for every stud on one floor: reached, open but out of reach, or solid. */
	public draw(y: number, every = 2): ReadonlyArray<string> {
		const out = new Array<string>();
		for (let r = 0; r < this.rows; r += every) {
			let line = "";
			for (let c = 0; c < this.columns; c += every) {
				const floor = this.floors[r * this.columns + c].find((each) => math.abs(each.y - y) < 1.2);
				line += floor === undefined ? "#" : floor.seen ? "." : "o";
			}
			out.push(line);
		}
		return out;
	}
}
