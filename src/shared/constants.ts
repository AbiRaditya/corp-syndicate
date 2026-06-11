/**
 * Global tuning constants shared by the server simulation and the client renderer.
 * All simulation math is derived from these values, so the client can reproduce
 * (interpolate) server state without any physics.
 */

/** Logic ticks per second. Every machine timer and conveyor advance is computed at this fixed rate. */
export const TICKS_PER_SECOND = 10;
export const TICK_DT = 1 / TICKS_PER_SECOND;

/** Maximum ticks simulated in a single frame when catching up after a hitch. */
export const MAX_CATCHUP_TICKS = 5;

/** Edge length of one grid cell, in studs. Purely visual — the simulation works in cell units. */
export const CELL_SIZE = 4;

/** Default conveyor speed, in cells per second. */
export const CONVEYOR_SPEED = 1.5;

/** Minimum gap between item centers on a conveyor, as a fraction of one cell. */
export const ITEM_SPACING = 0.34;

/** Items a single conveyor cell can hold: floor(1 / ITEM_SPACING). */
export const CONVEYOR_CELL_CAPACITY = math.floor(1 / ITEM_SPACING);

/** How often the server broadcasts conveyor/machine snapshots to clients, in seconds. */
export const SNAPSHOT_INTERVAL = 0.2;

/** Sliding window used for items-per-minute profiling, in seconds. */
export const IPM_WINDOW_SECONDS = 60;

/** Seconds between contract generation attempts. */
export const CONTRACT_INTERVAL = 75;

/** Maximum simultaneous active contracts. */
export const MAX_ACTIVE_CONTRACTS = 3;
