/**
 * Combat pathfinding: A* over the plot grid with destructible-cost cells.
 *
 * Cost model (GDD §3.3): entering an occupied cell costs base + nodeHP /
 * attackerDPS — attackers chew through the cheapest path, so walls shape
 * routes without being absolute. Pure functions; determinism via binary-heap
 * priority queue with stable tie-breaking on (f, then insertion counter).
 */

import { cellKey, neighbor } from "shared/grid";
import { GridCell } from "shared/types";
import { nodeHpFor } from "shared/combat-defs";

export interface PathCellInfo {
	/** Node kind occupying the cell, or -1 for empty floor. */
	kind: number;
	/** Current HP of whatever occupies it (0 when empty). */
	hp: number;
}

export type GridScan = (cell: GridCell) => PathCellInfo;

interface OpenEntry {
	cell: GridCell;
	g: number;
	f: number;
	seq: number;
}

/** Minimal binary min-heap ordered by (f, seq) — stable and deterministic. */
class MinHeap {
	private readonly items = new Array<OpenEntry>();

	public size(): number {
		return this.items.size();
	}

	public push(entry: OpenEntry): void {
		this.items.push(entry);
		let i = this.items.size() - 1;
		while (i > 0) {
			const parent = (i - 1) >> 1;
			if (this.less(this.items[i], this.items[parent])) {
				const tmp = this.items[parent];
				this.items[parent] = this.items[i];
				this.items[i] = tmp;
				i = parent;
			} else break;
		}
	}

	public pop(): OpenEntry | undefined {
		const top = this.items[0];
		const last = this.items.pop();
		if (this.items.size() > 0 && last !== undefined) {
			this.items[0] = last;
			let i = 0;
			for (;;) {
				const l = i * 2 + 1;
				const r = l + 1;
				let smallest = i;
				if (l < this.items.size() && this.less(this.items[l], this.items[smallest])) smallest = l;
				if (r < this.items.size() && this.less(this.items[r], this.items[smallest])) smallest = r;
				if (smallest === i) break;
				const tmp = this.items[smallest];
				this.items[smallest] = this.items[i];
				this.items[i] = tmp;
				i = smallest;
			}
		}
		return top;
	}

	private less(a: OpenEntry, b: OpenEntry): boolean {
		if (a.f !== b.f) return a.f < b.f;
		return a.seq < b.seq;
	}
}

function heuristic(a: GridCell, b: GridCell): number {
	return math.abs(a.x - b.x) + math.abs(a.z - b.z);
}

/**
 * A* from start to goal. `dps` of the walking unit scales destructible cost.
 * Returns the path INCLUDING both endpoints, or undefined when unreachable.
 */
export function findPath(
	scan: GridScan,
	bounds: { minX: number; minZ: number; maxX: number; maxZ: number },
	start: GridCell,
	goal: GridCell,
	dps: number,
): Array<GridCell> | undefined {
	const safeDps = math.max(1, dps);
	const open = new MinHeap();
	const gScore = new Map<string, number>();
	const cameFrom = new Map<string, string>();
	let seq = 0;

	const startKey = cellKey(start);
	gScore.set(startKey, 0);
	open.push({ cell: start, g: 0, f: heuristic(start, goal), seq: seq++ });

	while (open.size() > 0) {
		const current = open.pop()!;
		const cKey = cellKey(current.cell);
		if ((gScore.get(cKey) ?? math.huge) < current.g) continue; // stale entry
		if (current.cell.x === goal.x && current.cell.z === goal.z) {
			// Reconstruct.
			const path = new Array<GridCell>();
			let key: string | undefined = cKey;
			while (key !== undefined) {
				const [xStr, zStr] = string.split(key, ",");
				path.push({ x: tonumber(xStr)!, z: tonumber(zStr)! });
				key = cameFrom.get(key);
			}
			// Reverse in place (rbxts Array has no .reverse).
			const reversed: Array<GridCell> = [];
			for (let i = path.size() - 1; i >= 0; i--) reversed.push(path[i]);
			return reversed;
		}
		for (let dir = 0 as number; dir < 4; dir++) {
			const nextCell = neighbor(current.cell, dir as 0 | 1 | 2 | 3);
			if (
				nextCell.x < bounds.minX ||
				nextCell.x > bounds.maxX ||
				nextCell.z < bounds.minZ ||
				nextCell.z > bounds.maxZ
			) {
				continue;
			}
			const info = scan(nextCell);
			let stepCost = 1;
			if (info.kind >= 0) {
				// Destructible obstacle: pay its remaining toughness in time-units.
				stepCost += math.max(info.hp, nodeHpFor(info.kind)) / safeDps;
			}
			const tentative = current.g + stepCost;
			const nKey = cellKey(nextCell);
			const known = gScore.get(nKey);
			if (known === undefined || tentative < known - 1e-9) {
				gScore.set(nKey, tentative);
				cameFrom.set(nKey, cKey);
				open.push({ cell: nextCell, g: tentative, f: tentative + heuristic(nextCell, goal), seq: seq++ });
			}
		}
	}
	return undefined;
}

/**
 * Cached flow field per ingress gate: distance-to-goal map recomputed only
 * when topology changes. Units descend the field instead of pathing solo.
 */
export class FlowField {
	private readonly dist = new Map<string, number>();
	private readonly goal: GridCell;
	private readonly bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
	private readonly scan: GridScan;

	constructor(goal: GridCell, bounds: { minX: number; minZ: number; maxX: number; maxZ: number }, scan: GridScan) {
		this.goal = goal;
		this.bounds = bounds;
		this.scan = scan;
		this.rebuild();
	}

	public rebuild(): void {
		this.dist.clear();
		// Dijkstra flood from the goal (uniform retreat costs; destructible
		// cells add their toughness so units route around strong walls).
		const heap = new MinHeap();
		this.dist.set(cellKey(this.goal), 0);
		heap.push({ cell: this.goal, g: 0, f: 0, seq: 0 });
		let seq = 1;
		while (heap.size() > 0) {
			const cur = heap.pop()!;
			const ck = cellKey(cur.cell);
			const known = this.dist.get(ck);
			if (known !== undefined && cur.g > known + 1e-9) continue;
			for (let dir = 0 as number; dir < 4; dir++) {
				const nc = neighbor(cur.cell, dir as 0 | 1 | 2 | 3);
				if (
					nc.x < this.bounds.minX ||
					nc.x > this.bounds.maxX ||
					nc.z < this.bounds.minZ ||
					nc.z > this.bounds.maxZ
				)
					continue;
				const info = this.scan(nc);
				let step = 1;
				if (info.kind >= 0) step += math.max(info.hp, nodeHpFor(info.kind)) / 20; // reference dps
				const nd = cur.g + step;
				const nk = cellKey(nc);
				const knownD = this.dist.get(nk);
				if (knownD === undefined || nd < knownD - 1e-9) {
					this.dist.set(nk, nd);
					heap.push({ cell: nc, g: nd, f: nd, seq: seq++ });
				}
			}
		}
	}

	/** Next step descending the field from `cell` (undefined when none). */
	public descend(cell: GridCell): GridCell | undefined {
		let best: GridCell | undefined;
		let bestD = this.dist.get(cellKey(cell)) ?? math.huge;
		for (let dir = 0 as number; dir < 4; dir++) {
			const nc = neighbor(cell, dir as 0 | 1 | 2 | 3);
			if (
				nc.x < this.bounds.minX ||
				nc.x > this.bounds.maxX ||
				nc.z < this.bounds.minZ ||
				nc.z > this.bounds.maxZ
			)
				continue;
			const d = this.dist.get(cellKey(nc));
			if (d !== undefined && d < bestD - 1e-9) {
				bestD = d;
				best = nc;
			}
		}
		return best;
	}
}
