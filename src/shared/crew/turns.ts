/**
 * Whose turn it is. Everybody around one target shares a few turns, so that
 * whoever is there sees one attack coming at a time and the rest wait where
 * they can be seen. No engine calls, and time always comes in as an argument.
 */

/** Somebody who wants to get at the target. */
export interface Foe {
	readonly id: string;
	readonly gap: number;
	/** Not held up, knocked open or reeling. */
	readonly able: boolean;
	/** In the middle of an attack, or of the next one in the same run. */
	readonly attacks: boolean;
	/** That attack is a heavy one, and enough to deal with by itself. */
	readonly heavy: boolean;
	/** The target could see them. */
	readonly seen: boolean;
}

interface Turn {
	readonly since: number;
	attacked: boolean;
	/** Since when they have been held up. */
	heldAt: number | undefined;
}

/** From one turn to the next, and between two that go on at once. */
const BETWEEN_SECONDS = 0.4;
/** Nobody new steps in this soon after the target has been hit: time to get their guard back up. */
const BREATHER_SECONDS = 1.1;
/** Whoever is hit during their turn keeps it this long, so nobody else jumps in on whoever hit them. */
const REWARD_SECONDS = 1.1;
/** Somebody who does nothing with it hands it on. */
const WAITS_SECONDS = 3.2;
/** With this many around one target, two of them come at once. */
const MANY = 4;
const LONGEST_WAIT = 8;
const FAR = 14;

/** How many may attack one target at the same time. `tough` is for places that are meant to be hard. */
export function turnsFor(foes: number, tough: boolean): number {
	return foes >= MANY || (tough && foes >= MANY - 1) ? 2 : 1;
}

export class Turns {
	private readonly turns = new Map<string, Turn>();
	private readonly lastAt = new Map<string, number>();
	private freeAt = -math.huge;

	/** Look again at who has a turn. Call it several times a second. */
	public update(now: number, foes: ReadonlyArray<Foe>, most: number, struckAgo = math.huge): void {
		for (const [id, turn] of this.turns) {
			const foe = foes.find((each) => each.id === id);
			if (foe === undefined || this.isOver(turn, foe, now)) this.end(id, now);
		}
		// With nobody else about there is nobody to wait for.
		if (foes.size() === 1 && foes[0].able && !this.turns.has(foes[0].id)) {
			this.begin(foes[0].id, now);
			return;
		}
		const heavy = foes.some((each) => each.heavy && this.turns.has(each.id));
		if (now < this.freeAt || struckAgo < BREATHER_SECONDS || this.turns.size() >= (heavy ? 1 : most)) return;
		let best: Foe | undefined;
		let highest = -math.huge;
		for (const foe of foes) {
			if (!foe.able || this.turns.has(foe.id)) continue;
			const waited = math.min(LONGEST_WAIT, now - (this.lastAt.get(foe.id) ?? -math.huge));
			// Whoever has waited longest, but rather somebody close by who can be seen.
			const score = waited - math.min(FAR, foe.gap) * 0.5 + (foe.seen ? 4 : 0);
			if (score > highest) [best, highest] = [foe, score];
		}
		if (best !== undefined) this.begin(best.id, now);
	}

	public has(id: string): boolean {
		return this.turns.has(id);
	}

	/** Whoever has had theirs the longest. */
	public first(): string | undefined {
		let found: string | undefined;
		let since = math.huge;
		for (const [id, turn] of this.turns) if (turn.since < since) [found, since] = [id, turn.since];
		return found;
	}

	private isOver(turn: Turn, foe: Foe, now: number): boolean {
		if (!foe.able) {
			turn.heldAt ??= now;
			return now - turn.heldAt >= REWARD_SECONDS;
		}
		// Back on their feet after being hit: that was it for this time.
		if (turn.heldAt !== undefined) return now - turn.heldAt >= REWARD_SECONDS;
		if (foe.attacks) {
			turn.attacked = true;
			return false;
		}
		return turn.attacked || now - turn.since >= WAITS_SECONDS;
	}

	private begin(id: string, now: number): void {
		this.turns.set(id, { since: now, attacked: false, heldAt: undefined });
		this.freeAt = now + BETWEEN_SECONDS;
	}

	private end(id: string, now: number): void {
		this.turns.delete(id);
		this.lastAt.set(id, now);
		this.freeAt = math.max(this.freeAt, now + BETWEEN_SECONDS);
	}
}
