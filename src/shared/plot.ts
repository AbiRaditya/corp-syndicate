/**
 * Pure plot-region math.
 *
 * The world is a row of PLOT_COUNT square plots (PLOT_SIZE × PLOT_SIZE
 * cells each). All factory grids operate in LOCAL plot coordinates; this
 * module converts between world cells and plot-local cells and answers
 * ownership questions. Pure functions only — safe for sim and tests.
 */

import { cellKey } from "shared/grid";
import { GridCell } from "shared/types";

export const PLOT_SIZE = 32;
export const PLOT_GAP = 24; // walkable gap between plots (cells)
export const PLOT_COUNT = 8;

/** World-space x offset of plot i's local (0,0) corner, in cells. */
export function plotWorldOffsetX(plotIndex: number): number {
	return plotIndex * (PLOT_SIZE + PLOT_GAP);
}

export interface PlotRegion {
	readonly index: number;
	readonly minX: number;
	readonly maxX: number;
	readonly minZ: number;
	readonly maxZ: number;
}

/** Region of plot i in world-cell space. Deterministic ordering by index. */
export function plotRegion(plotIndex: number): PlotRegion {
	const ox = plotWorldOffsetX(plotIndex);
	return { index: plotIndex, minX: ox, maxX: ox + PLOT_SIZE - 1, minZ: 0, maxZ: PLOT_SIZE - 1 };
}

/** Which plot contains this world cell, or -1. */
export function plotIndexOf(cell: GridCell): number {
	if (cell.z < 0 || cell.z >= PLOT_SIZE) return -1;
	const stride = PLOT_SIZE + PLOT_GAP;
	const slot = math.floor(cell.x / stride);
	if (slot < 0 || slot >= PLOT_COUNT) return -1;
	if (cell.x - slot * stride < PLOT_SIZE) return slot;
	return -1;
}

/** Convert a world cell to plot-local coordinates. Caller must verify containment. */
export function worldToLocal(plotIndex: number, cell: GridCell): GridCell {
	return { x: cell.x - plotWorldOffsetX(plotIndex), z: cell.z };
}

/** Convert plot-local coordinates back to a world cell. */
export function localToWorld(plotIndex: number, localCell: GridCell): GridCell {
	return { x: localCell.x + plotWorldOffsetX(plotIndex), z: localCell.z };
}

/** True when the cell lies inside plot i's region. */
export function isInPlot(plotIndex: number, cell: GridCell): boolean {
	return plotIndexOf(cell) === plotIndex;
}

/** Canonical key for a world cell (distinct from local keys). */
export function worldCellKey(cell: GridCell): string {
	return cellKey(cell);
}
