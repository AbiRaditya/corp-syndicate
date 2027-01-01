/**
 * How the big things move. The server asks where something is to see whom it
 * meets, and every screen asks the same to draw it, so nothing has to be sent
 * while it moves. Time comes in as seconds since somebody set it off.
 */

import { BIG, BigId } from "shared/props/kinds";

// ── A barrel ───────────────────────────────────────────────────────────────

/** Studs a second when it gets going, and how quickly the floor takes that away. */
export const ROLL_SPEED = 25;
const ROLL_DRAG = 0.5;
/** Slower than this it lies still. */
const ROLL_STOPS = 4;
/** As far as it gets with nothing in the way. */
export const ROLL_FAR = (ROLL_SPEED - ROLL_STOPS) / ROLL_DRAG;

/** Studs it has come, this long after it started to roll. */
export function rolled(seconds: number, far = ROLL_FAR): number {
	if (seconds <= 0) return 0;
	return math.min(far, (ROLL_SPEED / ROLL_DRAG) * (1 - math.exp(-ROLL_DRAG * seconds)));
}

/** Seconds it takes to come this far. */
export function rollSeconds(far: number): number {
	return -math.log(1 - (math.min(far, ROLL_FAR) * ROLL_DRAG) / ROLL_SPEED) / ROLL_DRAG;
}

export function rollSpeed(far: number): number {
	return ROLL_SPEED - far * ROLL_DRAG;
}

// ── Tables, crates, shelves ────────────────────────────────────────────────

export const FLIP_SECONDS = 0.34;
export const TIP_SECONDS = 0.62;
const SETTLES = 0.28;

/** Degrees it has turned over its far edge, counted from when it starts to go. */
export function flipped(seconds: number): number {
	const share = math.clamp(seconds / FLIP_SECONDS, 0, 1);
	if (share < 1) return 90 * share * (2 - share);
	// It rocks once on its edge.
	const after = math.clamp((seconds - FLIP_SECONDS) / SETTLES, 0, 1);
	return 90 - math.sin(after * math.pi) * 7;
}

/** The same for what falls by its own weight: slowly at first. `warns` is how long it teeters. */
export function tipped(seconds: number, warns: number): number {
	if (seconds < warns) return math.sin(seconds * 15) * 3.2 * (0.35 + seconds / warns);
	const share = (seconds - warns) / TIP_SECONDS;
	if (share < 1) return 90 * share ** 2.2;
	return 90;
}

// ── What hangs, and what is hinged ─────────────────────────────────────────

const SWING_WIDE = 46;
const SWING_CALMS = 0.2;
export const SWING_SECONDS = 9;
/** Studs a second a second, a little less than for everything that falls, so that one can follow it. */
const PULLS = 62;

/** Degrees from straight down, for something that hangs this low. Every swing is a little smaller. */
export function swung(seconds: number, hangs: number): number {
	if (seconds <= 0) return 0;
	const calmer = math.exp(-SWING_CALMS * seconds) * math.clamp((SWING_SECONDS - seconds) / 2, 0, 1);
	return math.sin(seconds * math.sqrt(PULLS / hangs)) * SWING_WIDE * calmer;
}

const SLAM_SECONDS = 0.13;
const SLAM_STAYS = 0.75;
const SLAM_CLOSES = 0.7;
const SLAM_WIDE = 104;
export const SLAM_OVER = SLAM_SECONDS + SLAM_STAYS + SLAM_CLOSES;

export function slammed(seconds: number): number {
	if (seconds <= 0) return 0;
	if (seconds < SLAM_SECONDS) return (SLAM_WIDE * seconds) / SLAM_SECONDS;
	const open = seconds - SLAM_SECONDS;
	if (open < SLAM_STAYS) return SLAM_WIDE - math.exp(-7 * open) * math.sin(open * 24) * 22;
	return SLAM_WIDE * (1 - math.clamp((open - SLAM_STAYS) / SLAM_CLOSES, 0, 1) ** 2);
}

// ── Whom it meets ──────────────────────────────────────────────────────────

/** A box on the floor, seen from the thing: `ahead` is the way it goes, `aside` is across. */
export interface Zone {
	readonly from: number;
	readonly to: number;
	readonly half: number;
	/** Seconds after somebody set it off. */
	readonly at: number;
}

/** Half of somebody. */
const BODY = 1;
export const SPRAY_FAR = 17;
export const SPRAY_SECONDS = 2.6;

/** Where not to stand, and from when on. Nothing for what does not go off in one place. */
export function zoneOf(id: BigId): Zone | undefined {
	const { act, size, warns } = BIG[id];
	const [wide, high, deep] = size;
	if (act === "flip")
		return { from: 0, to: deep / 2 + high + BODY, half: wide / 2 + BODY * 0.6, at: warns + FLIP_SECONDS * 0.5 };
	if (act === "tip")
		return { from: deep / 2, to: deep / 2 + high, half: wide / 2 + BODY * 0.6, at: warns + TIP_SECONDS * 0.86 };
	if (act === "slam") return { from: 0, to: wide + BODY, half: wide * 0.55 + BODY, at: warns + SLAM_SECONDS };
	if (act === "spray") return { from: 0, to: SPRAY_FAR, half: 2.6, at: warns };
	return undefined;
}

export function isInZone({ from, to, half }: Zone, ahead: number, aside: number): boolean {
	return ahead >= from && ahead <= to && math.abs(aside) <= half;
}

/** Everything is over and lies still after this. */
export function secondsOf(id: BigId, far = 0): number {
	const { act, warns } = BIG[id];
	if (act === "roll") return warns + rollSeconds(far);
	if (act === "flip") return warns + FLIP_SECONDS + SETTLES;
	if (act === "tip") return warns + TIP_SECONDS;
	if (act === "slam") return warns + SLAM_OVER;
	if (act === "spray") return warns + SPRAY_SECONDS;
	if (act === "swing") return warns + SWING_SECONDS;
	return warns;
}

// ── How it looks on the way ────────────────────────────────────────────────

export interface Moving {
	readonly id: BigId;
	/** Where its foot stood, and how it was turned. */
	readonly from: CFrame;
	/** The way it goes, flat and of length one. */
	readonly way: Vector3;
	/** A barrel: how far, and how high the floor is at every stud on the way. */
	readonly far: number;
	readonly floors?: ReadonlyArray<number>;
	readonly hangs?: number;
}

/** Standing here and looking this way, for anything that stays upright. */
function facing(at: Vector3, way: Vector3): CFrame {
	return CFrame.fromMatrix(at, way.Cross(Vector3.yAxis), Vector3.yAxis, way.mul(-1));
}

function floorAt({ floors, from }: Moving, far: number): number {
	if (floors === undefined || floors.size() === 0) return from.Position.Y;
	const low = math.clamp(math.floor(far), 0, floors.size() - 1);
	const high = math.min(low + 1, floors.size() - 1);
	return floors[low] + (floors[high] - floors[low]) * (far - math.floor(far));
}

/** Where the middle of a rolling barrel is. */
export function barrelAt(moving: Moving, seconds: number): Vector3 {
	const gone = rolled(seconds - BIG.barrel.warns, moving.far);
	const { X, Z } = moving.from.Position.add(moving.way.mul(gone));
	return new Vector3(X, floorAt(moving, gone) + BIG.barrel.size[0] / 2, Z);
}

function rolling(moving: Moving, seconds: number): CFrame {
	const [wide, tall] = BIG.barrel.size;
	const { warns } = BIG.barrel;
	const gone = rolled(seconds - warns, moving.far);
	const at = barrelAt(moving, seconds);
	const lying = facing(at, moving.way)
		.mul(CFrame.Angles(-gone / (wide / 2), 0, 0))
		.mul(CFrame.Angles(0, 0, math.pi / 2))
		.mul(new CFrame(0, -tall / 2, 0));
	if (seconds >= warns) return lying;
	// It teeters on its edge, and then goes over.
	const share = math.clamp(seconds / warns, 0, 1);
	const rock = CFrame.Angles(0, 0, math.rad(math.sin(seconds * 22) * 5 * (1 - share)));
	return moving.from.mul(rock).Lerp(lying, share ** 2.4);
}

/** Over its far edge, about the floor. */
function over(moving: Moving, degrees: number, deep: number): CFrame {
	const { from, way } = moving;
	const at = from.Position;
	const frame = facing(at, way).mul(new CFrame(0, 0, -deep / 2));
	return frame
		.mul(CFrame.Angles(-math.rad(degrees), 0, 0))
		.mul(frame.Inverse())
		.mul(from);
}

/** How far its own far edge is, when it may be pushed along either side. */
export function depthTowards(id: BigId, from: CFrame, way: Vector3): number {
	const [wide, , deep] = BIG[id].size;
	return math.abs(from.LookVector.Dot(way)) >= math.abs(from.RightVector.Dot(way)) ? deep : wide;
}

/** Where the foot of it is, this long after somebody set it off. */
export function frameAt(moving: Moving, seconds: number): CFrame {
	const { from, hangs = 1, id, way } = moving;
	const { act, warns } = BIG[id];
	if (act === "roll") return rolling(moving, seconds);
	if (act === "flip") {
		const since = seconds - warns;
		// A heave with both hands first, and then up it goes.
		const lift = since < 0 ? math.clamp(seconds / warns, 0, 1) * 9 : math.max(9, flipped(since));
		return over(moving, lift, depthTowards(id, from, way));
	}
	if (act === "tip") return over(moving, tipped(seconds, warns), depthTowards(id, from, way));
	if (act === "swing") {
		const at = from.Position;
		const frame = facing(at, way);
		const back = seconds < warns ? -math.sin((seconds / warns) * math.pi) * 5 : swung(seconds - warns, hangs);
		return frame
			.mul(CFrame.Angles(math.rad(back), 0, 0))
			.mul(frame.Inverse())
			.mul(from);
	}
	if (act === "slam") {
		const open = seconds < warns ? math.sin((seconds / warns) * math.pi) * 6 : slammed(seconds - warns);
		return from.mul(CFrame.Angles(0, math.rad(open), 0));
	}
	return from;
}

/** Where the lowest part of something that hangs is. */
export function bobAt(moving: Moving, seconds: number): Vector3 {
	return frameAt(moving, seconds).mul(new Vector3(0, -(moving.hangs ?? 1), 0));
}
