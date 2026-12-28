/**
 * The Night Whistle, "Loose caboose": a runaway on a long grade. The slope
 * pulls it, one brake holds it, and past the platform the lower siding climbs
 * until it rolls back for another try.
 */

import { DOCK_X, GRADE } from "shared/jobs/railLayout";
import { Way } from "shared/jobs/route";
import { lengthOf } from "shared/jobs/track";

/** The low point of the way is the platform, so look for where it gets there. */
function alongX(way: Way, x: number): number {
	let total = 0;
	for (let i = 1; i < way.size(); i++) {
		if (way[i].X === x && way[i].Y === 0) return total + way[i].sub(way[i - 1]).Magnitude;
		total += way[i].sub(way[i - 1]).Magnitude;
	}
	return total;
}

export const GRADE_LENGTH = lengthOf(GRADE);
/** Studs along the grade to the middle of the platform. */
export const DOCK_AT = alongX(GRADE, DOCK_X);
/** Stop with the middle of the caboose this near the middle of the platform. */
export const ZONE_HALF = 12;

/** How much the slope pulls, per stud of fall for each stud of way. */
const PULL = 60;
const ROLLING_DRAG = 0.6;
const BRAKE = 9;
export const TOP_SPEED = 28;
export const FIRST_PUSH = 7;
/** Slower than this with the brake on, it stands still. */
const STILL = 0.5;

/** Fall for each stud forward. Below 0 it climbs. */
export function slopeAt(along: number): number {
	let left = math.clamp(along, 0, GRADE_LENGTH);
	for (let i = 1; i < GRADE.size(); i++) {
		const leg = GRADE[i].sub(GRADE[i - 1]);
		if (left <= leg.Magnitude) return -leg.Y / leg.Magnitude;
		left -= leg.Magnitude;
	}
	return 0;
}

export class Runaway {
	/** Studs along the grade, and studs per second. Below 0 it rolls back. */
	public along = 6;
	public speed = FIRST_PUSH;
	public braking = false;
	/** How often it has gone past without stopping. */
	public missed = 0;
	public docked = false;
	private wasBefore = true;

	/** `along` is where it really is by now, which whoever draws it knows best. */
	public step(seconds: number, along: number): void {
		if (this.docked) return;
		this.along = math.clamp(along, 0, GRADE_LENGTH);
		const pull = slopeAt(this.along) * PULL;
		const rolling = math.abs(this.speed) > STILL;
		const drag = ROLLING_DRAG + (this.braking ? BRAKE : 0);
		if (!rolling && drag >= math.abs(pull)) this.speed = 0;
		else {
			const way = rolling ? math.sign(this.speed) : math.sign(pull);
			const faster = this.speed + (pull - way * drag) * seconds;
			// The brake stops it. It never throws it into reverse.
			this.speed = rolling && math.sign(faster) !== way && drag >= math.abs(pull) ? 0 : faster;
			this.speed = math.clamp(this.speed, -TOP_SPEED, TOP_SPEED);
		}
		if (this.along >= GRADE_LENGTH - 1 && this.speed > 0) this.speed = 0;
		if (this.along <= 1 && this.speed < 0) this.speed = 0;
		const gap = this.along - DOCK_AT;
		// With no hill left on either side it comes to rest by itself.
		if (math.abs(gap) < 3 && math.abs(this.speed) < 1.5) this.speed = 0;
		if (this.speed === 0 && math.abs(gap) <= ZONE_HALF) this.docked = true;
		if (math.abs(gap) <= ZONE_HALF) return;
		const before = gap < 0;
		if (before !== this.wasBefore) this.missed += 1;
		this.wasBefore = before;
	}

	/** Where it would come to rest with the brake on from here. */
	public restsAt(): number {
		const trial = new Runaway();
		trial.speed = this.speed;
		trial.braking = true;
		let at = this.along;
		for (let i = 0; i < 200 && trial.speed !== 0; i++) {
			at += trial.speed * 0.1;
			trial.docked = false;
			trial.step(0.1, at);
		}
		return at;
	}

	public inZone(): boolean {
		return math.abs(this.along - DOCK_AT) <= ZONE_HALF;
	}

	public label(): string {
		return this.braking ? "Let the brake off" : "Brake!";
	}

	public task(): string {
		if (this.docked) return "Take the freight book from the clerk";
		if (this.speed === 0) return "Too soon. Let the brake off and roll on";
		const gap = math.floor(math.abs(this.along - DOCK_AT) / 3);
		const speed = math.floor(math.abs(this.speed));
		if (this.inZone()) return this.braking ? "In the zone. Hold that brake" : "In the zone. Brake now!";
		return `Speed ${speed}, platform in ${gap} m`;
	}
}
