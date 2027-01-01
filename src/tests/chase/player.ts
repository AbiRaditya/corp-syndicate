/**
 * Two people at the wheel. Both look at the same road and press keys. The
 * beginner sees things late, steers in jerks and runs wide. The other one
 * knows the streets, and uses them.
 */

import { ahead, seenFrom } from "shared/chase/boxes";
import { cornerAhead, exitsOf, nearestStreet } from "shared/chase/streets";
import { Manner, takeWheel, Trouble } from "shared/chase/wheelman";
import { distance } from "shared/carry/carryRules";
import { CHASE_WALLS, DEPOT, LOT, STREETS, TOPPLES } from "shared/proto/chaseLayout";
import { Motion, Pedals } from "shared/sim/carMotion";
import { Rng } from "shared/rng";
import { Rect, Spot } from "shared/world/districtLayout";

export type Skill = "beginner" | "good";

export interface PlayerView {
	readonly now: number;
	readonly at: Spot;
	readonly motion: Motion;
	readonly real: number;
	/** When somebody began to wind up for a charge, if they do. */
	readonly warnedAt: number | undefined;
	/** Cars in the way. */
	readonly others: ReadonlyArray<Spot>;
}

const MANNER: Record<Skill, Manner> = {
	beginner: { corners: 33, brakes: 2.2, side: 0, patience: 0.9 },
	good: { corners: 31, brakes: 1.05, side: 0, patience: 0.6 },
};
export class PlayerBot {
	private going: string;
	private from: string;
	private trouble: Trouble = {};
	private held: Pedals = { steer: 0, gas: true, brake: false, hand: false };
	private nextLook = 0;
	private lapseAt: number;
	private readonly rng: Rng;

	constructor(
		private readonly skill: Skill,
		seed: number,
	) {
		this.rng = new Rng(seed);
		this.from = "SW";
		this.going = "S";
		this.lapseAt = 9 + this.rng.nextNumber() * 8;
	}

	private choose(view: PlayerView): void {
		const { at, motion } = view;
		const corner = STREETS.corners[this.going];
		if (distance(at, corner) > 16) return;
		const { street } = nearestStreet(STREETS, at);
		const way = ahead(motion.yaw);
		const late = this.skill === "beginner";
		const exits = exitsOf(STREETS, this.going, street.id).filter((each) => {
			if (each.dare === true && (late || this.going === "NL")) return false;
			if (late && (each.id === "depot" || each.id === "alley")) return false;
			const other = STREETS.corners[each.from === this.going ? each.to : each.from];
			return (other.x - corner.x) * way.x + (other.z - corner.z) * way.z > -40;
		});
		// Whoever knows the town takes its tricks more often than not.
		const tricks = exits.filter(({ id }) => id === "lot" || id === "depot" || id === "alley");
		const from = tricks.size() > 0 && this.rng.nextNumber() < 0.7 ? tricks : exits;
		const exit = from[this.rng.nextInteger(0, math.max(0, from.size() - 1))];
		if (exit === undefined) return;
		[this.from, this.going] = [this.going, exit.from === this.going ? exit.to : exit.from];
	}

	private way(at: Spot): Array<Spot> {
		return [at, STREETS.corners[this.going]];
	}

	public pedals(view: PlayerView): Pedals {
		const { now, at, motion, warnedAt } = view;
		if (now < this.nextLook) return this.held;
		const late = this.skill === "beginner";
		this.nextLook = now + (late ? 0.16 + this.rng.nextNumber() * 0.12 : 0.05);
		// Spun round or pushed somewhere else: on from whatever corner lies ahead.
		const aimed = STREETS.corners[this.going];
		if (seenFrom(at, motion.yaw, aimed).front < -12 && distance(at, aimed) > 20) {
			this.going = cornerAhead(STREETS, at, ahead(motion.yaw));
		}
		this.choose(view);
		const way = this.way(at);
		const inLot = at.x > LOT.x0 - 4 && at.x < LOT.x1 + 4 && at.z < LOT.z1 && at.z > LOT.z0;
		// Past things worth clipping, close to them.
		let manner = MANNER[this.skill];
		if (!late) {
			for (const { post } of TOPPLES) {
				const seen = seenFrom(at, motion.yaw, post);
				if (seen.front > -2 && seen.front < 42 && math.abs(seen.right) < 14)
					manner = { ...manner, side: math.clamp(this.sideOf(way, post), -6, 6) };
			}
		}
		const walls: ReadonlyArray<Rect> = inLot ? [] : CHASE_WALLS;
		const { pedals, trouble } = takeWheel(
			{ now, at, motion, real: view.real, hazards: [], walls },
			{ way, most: 60 },
			manner,
			this.trouble,
		);
		this.trouble = trouble;
		const { brake } = pedals;
		let { steer, gas, hand } = pedals;
		if (late) {
			steer = math.abs(steer) < 0.28 ? 0 : math.sign(steer);
			// Now and then they look at something else.
			if (now > this.lapseAt) {
				gas = false;
				if (now > this.lapseAt + 1.1) this.lapseAt = now + 8 + this.rng.nextNumber() * 10;
			}
		} else {
			const corner = distance(at, aimed);
			// Round the corner on the handbrake when somebody is close.
			const tail = view.others.some((spot) => distance(spot, at) < 40);
			if (!inLot && tail && math.abs(steer) > 0.75 && motion.speed > 20 && corner < 20) hand = true;
			if (warnedAt !== undefined && now - warnedAt > 0.45 && now - warnedAt < 1) {
				const { at: middle } = nearestStreet(STREETS, at);
				steer = seenFrom(at, motion.yaw, middle).right >= 0 ? 1 : -1;
				if (now - warnedAt > 0.72) steer = -steer;
			}
		}
		this.held = { steer, gas, brake, hand };
		return this.held;
	}

	private sideOf(way: ReadonlyArray<Spot>, post: Spot): number {
		const [a, b] = [way[0], way[1]];
		const { at } = nearestStreet(STREETS, post);
		const long = math.max(0.1, distance(a, b));
		const [rx, rz] = [-(b.z - a.z) / long, (b.x - a.x) / long];
		return (post.x - at.x) * rx + (post.z - at.z) * rz;
	}
}

export function isInside({ x0, x1, z0, z1 }: Rect, { x, z }: Spot): boolean {
	return x > x0 && x < x1 && z > z0 && z < z1;
}
export const INSIDE_DEPOT = (at: Spot) => isInside(DEPOT, at);
