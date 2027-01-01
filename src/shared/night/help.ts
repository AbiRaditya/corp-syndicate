/** Once a raid is loud, more of them are on the way. Seconds come in from outside, and nothing here knows the engine. */

/** With the phone and the bell dead it takes somebody on foot to fetch them. */
const CUT_TAKES = 2;

export function helpEvery(seconds: number, cut: boolean): number {
	return cut ? seconds * CUT_TAKES : seconds;
}

export class HelpClock {
	private due: number | undefined;
	private came = 0;
	private blocked = false;

	constructor(
		private readonly every: number,
		/** How often they come, at most. */
		private readonly most: number,
	) {}

	/** Somebody has called them. */
	public start(now: number): void {
		if (this.due === undefined && this.came === 0 && this.most > 0) this.due = now + this.every;
	}

	/** True in the moment in which they get here. */
	public arrives(now: number): boolean {
		if (this.due === undefined || now < this.due) return false;
		this.came += 1;
		this.due = this.came < this.most ? now + this.every : undefined;
		return true;
	}

	/** Something is in their way. It buys the same time again, once. */
	public block(): boolean {
		if (this.blocked || this.due === undefined) return false;
		this.blocked = true;
		this.due += this.every;
		return true;
	}

	public secondsLeft(now: number): number | undefined {
		return this.due !== undefined ? math.max(0, math.ceil(this.due - now)) : undefined;
	}
}
