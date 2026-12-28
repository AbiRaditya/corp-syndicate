/** Last Pickup, "Split floor": where the one lift stands, who it takes along and when it goes. */

import { HEIGHTS, Level, rideSeconds } from "shared/jobs/floorLayout";

export interface Ride {
	readonly from: Level;
	readonly to: Level;
	readonly since: number;
	readonly seconds: number;
}

/** Standing by a closed gate, or on the lift with full hands, does it without a button. */
export const PATIENCE = 0.5;

export class Lift {
	public level: Level = "street";
	public ride: Ride | undefined;

	/** How high the platform is. */
	public heightAt(now: number): number {
		const { ride } = this;
		if (ride === undefined) return HEIGHTS[this.level];
		const share = math.clamp((now - ride.since) / ride.seconds, 0, 1);
		return HEIGHTS[ride.from] + (HEIGHTS[ride.to] - HEIGHTS[ride.from]) * share;
	}

	public go(to: Level, now: number): boolean {
		if (this.ride !== undefined || to === this.level) return false;
		const from = this.level;
		this.ride = { from, to, since: now, seconds: rideSeconds(HEIGHTS[from], HEIGHTS[to]) };
		return true;
	}

	/** True once, when it gets there. */
	public arrive(now: number): boolean {
		const { ride } = this;
		if (ride === undefined || now - ride.since < ride.seconds) return false;
		this.level = ride.to;
		this.ride = undefined;
		return true;
	}

	public isOpen(level: Level): boolean {
		return this.ride === undefined && this.level === level;
	}
}

export function rideLabel(to: Level): string {
	if (to === "street") return "Take the lift back to the car";
	return to === "up" ? "Take the lift up" : "Take the lift down";
}

/** What to do about the lift, for somebody with nothing in the car yet. */
export function floorTask(on: Level, carrying: boolean, liftAt: Level): string {
	if (on === "street") return carrying ? "Get it to the car" : "One case up, one down. Pick a floor for the lift";
	if (!carrying) return on === "up" ? "The case is at the back of the cold store" : "The case is behind the boilers";
	return liftAt === on ? "The lift's here. Step on with the case" : "Call the lift at its gate, or take the stairs";
}
