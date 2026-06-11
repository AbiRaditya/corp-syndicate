/**
 * Pure grid math: cell keys, direction vectors, and port-rotation transforms.
 * Used identically by server validation and client rendering.
 */

import { Direction, GridCell, PortSide } from "shared/types";

/** Canonical string key for a cell, used as the occupancy map key. */
export function cellKey(cell: GridCell): string {
	return `${cell.x},${cell.z}`;
}

const DIR_OFFSETS: ReadonlyArray<GridCell> = [
	{ x: 0, z: -1 }, // North
	{ x: 1, z: 0 }, // East
	{ x: 0, z: 1 }, // South
	{ x: -1, z: 0 }, // West
];

/** Unit cell offset for a world direction. */
export function dirOffset(dir: Direction): GridCell {
	return DIR_OFFSETS[dir];
}

/** The neighbouring cell one step in `dir`. */
export function neighbor(cell: GridCell, dir: Direction): GridCell {
	const o = DIR_OFFSETS[dir];
	return { x: cell.x + o.x, z: cell.z + o.z };
}

export function oppositeDir(dir: Direction): Direction {
	return ((dir + 2) % 4) as Direction;
}

/**
 * Convert a port side in node-local space to a world direction, given the
 * node's rotation. With rotation = North, Forward faces North.
 */
export function portToWorldDir(side: PortSide, rotation: Direction): Direction {
	return ((side + rotation) % 4) as Direction;
}

/** Inverse of portToWorldDir: which local side faces world direction `dir`. */
export function worldDirToPort(dir: Direction, rotation: Direction): PortSide {
	return ((dir - rotation + 4) % 4) as PortSide;
}

/** World-space yaw (radians) for a direction, for orienting rendered parts. */
export function dirToYaw(dir: Direction): number {
	// North (-Z) is the model's forward, matching Roblox's -Z look vector.
	return -(dir as number) * (math.pi / 2);
}
