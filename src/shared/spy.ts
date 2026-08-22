/**
 * Pure espionage math and state types (GDD §2.7).
 *
 * Everything here is side-effect-free so the server service, the client
 * scanner UI and the headless tests all agree on one set of numbers:
 * scan duration/range, sentence scaling, brig capacity, bail pricing,
 * Chebyshev proximity, grid line-of-sight and stud→cell conversion.
 */

import { CELL_SIZE } from "shared/constants";
import { GridCell } from "shared/types";

/** Seconds of CONTINUOUS proximity one scan takes. */
export const SCAN_DURATION_SECONDS = 10;
/** Chebyshev radius (cells) a subject stays scannable within. */
export const SCAN_RANGE_CELLS = 3;
/** Base jail sentence before per-scan scaling. */
export const BASE_SENTENCE_SECONDS = 600;
/** Sentence seconds added per completed scan at detain time. */
export const SENTENCE_PER_COMPLETED_SCAN = 300;
/** Prisoner cells in one plot's brig; detaining past this fails. */
export const BRIG_CAPACITY = 4;
/** Intel reports kept per spy; the oldest drops out (FIFO). */
export const MAX_INTEL_REPORTS = 3;
/** Bail credits per remaining sentence second, paid into the jailer's balance. */
export const BAIL_CREDITS_PER_SECOND = 2;

/** One finished scan, stored on the SPY's record. Goes stale when the target edits their layout. */
export interface IntelReport {
	readonly targetUserId: number;
	readonly capturedAtTick: number;
	readonly layoutDigest: string;
	readonly turretCount: number;
}

/** Server-side credit movement, wired to the economy by the integrator. */
export type CreditTransfer = (fromUserId: number, toUserId: number, amount: number) => boolean;

/** Chebyshev (king-move) distance between two cells. */
export function chebyshev(a: GridCell, b: GridCell): number {
	return math.max(math.abs(a.x - b.x), math.abs(a.z - b.z));
}

/**
 * True when the grid line from `from` to `to` crosses no blocked cell.
 * Endpoints never block (the scanner stands next to its subject); only
 * intermediate cells are tested. Integer Bresenham, all octants.
 */
export function lineClear(from: GridCell, to: GridCell, blocked: (cell: GridCell) => boolean): boolean {
	let x = from.x;
	let z = from.z;
	const dx = math.abs(to.x - x);
	const dz = math.abs(to.z - z);
	const stepX = x < to.x ? 1 : -1;
	const stepZ = z < to.z ? 1 : -1;
	let err = dx - dz;
	while (x !== to.x || z !== to.z) {
		const doubled = 2 * err;
		if (doubled > -dz) {
			err -= dz;
			x += stepX;
		}
		if (doubled < dx) {
			err += dx;
			z += stepZ;
		}
		if (x === to.x && z === to.z) break;
		if (blocked({ x, z })) return false;
	}
	return true;
}

/** Character position (studs) → world cell: floor(studs / CELL_SIZE). */
export function cellFromStuds(xStuds: number, zStuds: number): GridCell {
	return { x: math.floor(xStuds / CELL_SIZE), z: math.floor(zStuds / CELL_SIZE) };
}

/** Detain sentence: 10 min base + 5 min per completed scan. */
export function sentenceSeconds(scansCompleted: number): number {
	return BASE_SENTENCE_SECONDS + math.max(0, math.floor(scansCompleted)) * SENTENCE_PER_COMPLETED_SCAN;
}

/** Bail cost for `remainingSeconds` left on a sentence, in whole credits. */
export function bailPrice(remainingSeconds: number): number {
	if (!typeIs(remainingSeconds, "number") || !(remainingSeconds > 0)) return 0;
	return math.ceil(remainingSeconds) * BAIL_CREDITS_PER_SECOND;
}
