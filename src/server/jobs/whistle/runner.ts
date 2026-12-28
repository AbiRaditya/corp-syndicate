/** Something that follows one way at changing speeds, and can be sent back along it. */

import { Scene } from "server/jobs/scene";
import { restOf, reversed, Way } from "shared/jobs/route";
import { lengthOf } from "shared/jobs/track";

export class Runner {
	private length: number;
	/** Where it was when it was last sent, and when that was. */
	private from: number;
	private since = 0;
	private speed = 0;
	private backwards = false;

	constructor(
		private readonly scene: Scene,
		private readonly mover: Model,
		private way: Way,
		start: number,
	) {
		this.length = lengthOf(way);
		this.from = start;
	}

	/** Studs along the way, this very moment. */
	public along(): number {
		if (this.speed === 0) return this.from;
		return math.clamp(this.from + (this.scene.now() - this.since) * this.speed, 0, this.length);
	}

	public going(): number {
		return this.speed;
	}

	/** Below 0 it backs up, still facing the way it did. */
	public go(speed: number): void {
		this.from = this.along();
		this.since = this.scene.now();
		this.speed = speed;
		if (speed === 0) {
			this.scene.halt(this.mover);
			return;
		}
		const back = speed < 0;
		if (back !== this.backwards) this.turnRound(back);
		const rest = back ? restOf(reversed(this.way), this.length - this.from) : restOf(this.way, this.from);
		this.scene.send(this.mover, rest, math.abs(speed));
	}

	/**
	 * Things on a route face the way they go. Turning the pivot instead of the
	 * thing itself keeps its front where it was.
	 */
	private turnRound(back: boolean): void {
		this.backwards = back;
		const root = this.mover.PrimaryPart;
		if (root !== undefined) root.PivotOffset = back ? CFrame.Angles(0, math.pi, 0) : new CFrame();
	}

	/** Another way from here on. Both have to be the same up to this point. */
	public reroute(way: Way): void {
		this.from = this.along();
		this.since = this.scene.now();
		this.way = way;
		this.length = lengthOf(way);
		if (this.speed !== 0) this.go(this.speed);
	}
}
