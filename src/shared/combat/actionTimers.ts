/**
 * Things that take a moment: picking up, loading, recovering, helping someone
 * up. One at a time each, and anything that interrupts starts it over.
 */

interface Running {
	/** What is being done, and to what. */
	readonly key: string;
	readonly since: number;
}

export class ActionTimers {
	private readonly timers = new Map<string, Running>();

	/** Keep doing this. Switching to something else starts from nothing. */
	public hold(fighterId: string, key: string, now: number): void {
		if (this.timers.get(fighterId)?.key !== key) this.timers.set(fighterId, { key, since: now });
	}

	public stop(fighterId: string): void {
		this.timers.delete(fighterId);
	}

	public running(fighterId: string): Running | undefined {
		return this.timers.get(fighterId);
	}

	/** Everything that is done, as [fighter, key]. Each is reported once. */
	public finished(
		now: number,
		secondsFor: (fighterId: string, key: string) => number,
	): Array<readonly [string, string]> {
		const out = new Array<readonly [string, string]>();
		for (const [fighterId, { key, since }] of this.timers) {
			// A whisker of slack, so half a second is not missed by rounding.
			if (now - since >= secondsFor(fighterId, key) - 1e-6) out.push([fighterId, key]);
		}
		for (const [fighterId] of out) this.timers.delete(fighterId);
		return out;
	}
}
