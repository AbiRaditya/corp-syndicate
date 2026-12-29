/**
 * What a crew may fetch without being told. The Boss opens the way: one thing
 * they do themselves is worth one trip by somebody else, and no more.
 */

export class Permits {
	/** In a raid: trips still open, by where the loot lies. */
	private readonly trips = new Map<string, number>();
	private lastTouch = "";
	/** On a job: what has been fetched, or was put down on purpose. */
	private readonly done = new Set<number>();
	private acted = false;

	/** The Boss begins to take something here. The same grab never counts twice. */
	public touch(source: string, grab: string): void {
		if (grab === this.lastTouch) return;
		this.lastTouch = grab;
		this.trips.set(source, 1);
	}

	public mayFetchFrom(source: string): boolean {
		return (this.trips.get(source) ?? 0) > 0;
	}

	/** Somebody has it in their hands, on their own initiative. */
	public spend(source: string): void {
		this.trips.set(source, 0);
	}

	/** On a job, the Boss has done something, or has gone there. Before that nobody runs ahead. */
	public begin(): void {
		this.acted = true;
	}

	public mayFetch(item: number): boolean {
		return this.acted && !this.done.has(item);
	}

	/** Fetched once, or left somewhere by the Boss: it takes an order from now on. */
	public close(item: number): void {
		this.done.add(item);
	}
}
