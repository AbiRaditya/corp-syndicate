/**
 * Paid in Full, "Stop the presses": the proof is two half pages. The big press
 * sends both over the street on a loud belt, and Bell Street sends a man after
 * them. The two quiet presses print one half each, and the Boss carries them.
 */

import { Rng } from "shared/rng";
import { Post, Spot } from "shared/world/districtLayout";
import { CATWALK_HEIGHT, TABLE_X, TABLE_Z } from "shared/jobs/paperLayout";

export type Half = "left" | "right";
export const HALVES: ReadonlyArray<Half> = ["left", "right"];
export type Side = "west" | "east";
export const SIDES: ReadonlyArray<Side> = ["west", "east"];
export const SIGN: Record<Side, -1 | 1> = { west: -1, east: 1 };
export type Plan = "loud" | "quiet";

export function otherHalf(half: Half): Half {
	return half === "left" ? "right" : "left";
}
export function otherSide(side: Side): Side {
	return side === "west" ? "east" : "west";
}

export interface PressPlan {
	/** Which half each quiet press is set to print. Often both the same. */
	readonly plates: Record<Side, Half>;
	/** Where the belt sends pages until somebody throws the lever. */
	readonly belt: Side;
	/** The half that comes off the big press first. */
	readonly first: Half;
}

export function planPress(rng: Rng): PressPlan {
	const half = () => HALVES[rng.nextInteger(0, 1)];
	return { plates: { west: half(), east: half() }, belt: SIDES[rng.nextInteger(0, 1)], first: half() };
}

/** What Sal has, what is on its way, and what somebody ran off with. */
export class Proof {
	public plan: Plan | undefined;
	public belt: Side;
	public readonly plates: Record<Side, Half>;
	public readonly secured = new Set<Half>();
	public stolen: Half | undefined;

	constructor(public readonly setup: PressPlan) {
		this.belt = setup.belt;
		this.plates = { ...setup.plates };
	}

	/** Only the first choice decides. */
	public choose(plan: Plan): boolean {
		if (this.plan !== undefined) return false;
		this.plan = plan;
		return true;
	}

	public flipBelt(): void {
		this.belt = otherSide(this.belt);
	}

	public turnPlate(side: Side): void {
		this.plates[side] = otherHalf(this.plates[side]);
	}

	/** A quiet press runs in the quiet plan, or to replace a page that was stolen. */
	public canPrint(): boolean {
		return !this.isDone() && (this.plan !== "loud" || this.stolen !== undefined);
	}

	public steal(half: Half): void {
		this.stolen = half;
	}

	/** Sal hangs a half up once. A second copy of it is worth nothing. */
	public deliver(half: Half): boolean {
		if (this.secured.has(half)) return false;
		this.secured.add(half);
		if (this.stolen === half) this.stolen = undefined;
		return true;
	}

	public isDone(): boolean {
		return this.secured.size() === HALVES.size();
	}

	public missing(): ReadonlyArray<Half> {
		return HALVES.filter((half) => !this.secured.has(half));
	}
}

// ── The loud belt ──────────────────────────────────────────────────────────
export const BELT_HEIGHT = 14.5;
const TABLE_HEIGHT = 5;
export const BELT_FROM = new Vector3(0, BELT_HEIGHT, -56);
export const FORK = new Vector3(0, BELT_HEIGHT, -98);
export const TO_FORK: ReadonlyArray<Vector3> = [BELT_FROM, FORK];
export const BELT_SPEED = 5.5;
export const BRANCH_SPEED = 13;

export function tableOf(side: Side): Spot {
	return { x: SIGN[side] * TABLE_X, z: TABLE_Z };
}
/** From the fork down to a table, within a man's reach. */
export function toTable(side: Side): ReadonlyArray<Vector3> {
	const { x, z } = tableOf(side);
	return [FORK, new Vector3(x, TABLE_HEIGHT, z)];
}
/** Up from the table into Sal's window. */
export function toWindow(side: Side): ReadonlyArray<Vector3> {
	const { x, z } = tableOf(side);
	return [new Vector3(x, TABLE_HEIGHT, z), new Vector3(SIGN[side] * 12, 7.4, -130.6)];
}

/** From throwing the switch to the first page, and between the two. */
export const FIRST_PAGE = 3;
export const PAGE_GAP = 9;
/** On the belt, this long before the fork, is a yellow band. After it, the runner can't cross in time. */
export const BAND_SECONDS = 1.5;
export const BAND_Z = FORK.Z + BAND_SECONDS * BELT_SPEED;

/** The runner goes where the lever points, but he takes a moment to look up. */
export const NOTICE_SECONDS = 2;
export const GRAB_REACH = 9.5;
/** Beside the table, on the side nearest to the other one. */
export function catchSpot(side: Side): Spot {
	return { x: SIGN[side] * (TABLE_X - 7), z: TABLE_Z };
}
export const RUNNER_POST: Post = { x: 0, y: 0, z: -114 };
/** The other one keeps an eye on the east door, where most people come out. */
export const HEAVY_POST: Post = { x: 50, y: 0, z: -96 };
/** Where he takes a page, and waits for his car. */
export function hideout(side: Side): Spot {
	return { x: SIGN[side] * 70, z: -106 };
}

// ── Where the Boss works ───────────────────────────────────────────────────
export const PRESS_START: Spot = { x: 0, z: -26 };
export const LOUD_SPOT: Spot = { x: 0, z: -38 };
export const LOUD_REACH = 6;
/** On the catwalk, beside the belt and the fork. */
export const LEVER: Post = { x: 9, y: CATWALK_HEIGHT, z: -92 };
export const LEVER_REACH = 8;
export function printSpot(side: Side): Spot {
	return { x: SIGN[side] * 27, z: -52 };
}
export function plateSpot(side: Side): Spot {
	return { x: SIGN[side] * 27, z: -42 };
}
export const PRINT_REACH = 5.5;

/** Out over the door, along the street and down into a tray near Sal's hatch. */
export function chute(side: Side): ReadonlyArray<Vector3> {
	const sign = SIGN[side];
	const tray = trayOf(side);
	return [
		new Vector3(sign * 36, 7.5, -56),
		new Vector3(sign * 38, 14, -80),
		new Vector3(sign * 44, 14, -112),
		new Vector3(tray.x, 2.4, tray.z),
	];
}
export const CHUTE_SPEED = 16;
export function trayOf(side: Side): Spot {
	return { x: SIGN[side] * 21, z: -126 };
}

// ── What is said ───────────────────────────────────────────────────────────
export interface PressView {
	readonly proof: Proof;
	/** The page still on the way to the fork, if any. */
	readonly onBelt: boolean;
	/** A half lies somewhere, waiting to be carried. */
	readonly loose: Half | undefined;
	readonly carrying: boolean;
}

export function pressTask({ proof, onBelt, loose, carrying }: PressView): string {
	if (proof.isDone()) return "Sal has the whole page. Shake his hand";
	if (carrying) return "Bring it to Sal's hatch";
	if (proof.plan === undefined) return "Loud press or quiet ones? Pick a plan";
	if (loose !== undefined) return `Pick up the ${loose} half and take it to Sal`;
	if (proof.plan === "loud") {
		if (onBelt) return "Catwalk: throw the lever at the last moment";
		if (proof.stolen !== undefined) return `Get the ${proof.stolen} half back, or print a new one`;
		return "The pages are on their way to Sal";
	}
	const [missing] = proof.missing();
	return proof.secured.size() === 0 ? "Print both halves, one on each press" : `Sal still needs the ${missing} half`;
}
