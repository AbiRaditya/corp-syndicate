/**
 * Everything in and around the pool hall that answers when somebody touches
 * it. A new one is a few lines in TOYS: where it is, what the button says, and
 * what people see, hear and think of it. Only what does something of its own
 * needs a play in server/services/home/toys. None of it pays, and none of it
 * is ever needed. It stands at home and nowhere else: raids and jobs run on
 * other copies of the street, without any of this.
 */

import { distance, Point } from "shared/carry/carryRules";
import { TraitId } from "shared/family/familyTypes";
import { GestureId } from "shared/family/home/gestures";
import { Prop } from "shared/family/home/spots";
import { NoiseId } from "shared/family/home/toyNoises";

/** What somebody nearby does about it. */
export interface Reply {
	readonly gesture?: GestureId;
	readonly line?: string;
	readonly hops?: boolean;
}

/** The people around it. Whoever has nothing of their own to say looks up, and that is all. */
export interface Audience {
	readonly within: number;
	/** No more than this many, the nearest first. */
	readonly most: number;
	readonly says?: Partial<Record<TraitId, Reply>>;
}

export interface Toy {
	readonly id: string;
	/** In the studs of the block, as everywhere else. */
	readonly at: Point;
	/** How near somebody has to be. An arm's length when missing. */
	readonly reach?: number;
	/** Carried by whoever uses it, so it is always at hand. */
	readonly carried?: boolean;
	/** On the button. A play may say something else from one moment to the next. */
	readonly label: string;
	/** Held down for this long. At once when missing. */
	readonly seconds?: number;
	/** How many people at the same time. One when missing. */
	readonly room?: number;
	/** How long somebody has it to themselves: seconds, or until they let go. Over at once when missing. */
	readonly lasts?: number;
	/** Seconds before anybody can have another go. */
	readonly rests?: number;
	/** What their hands do. */
	readonly hands?: { readonly gesture: GestureId; readonly seconds: number; readonly prop?: Prop };
	readonly noise?: NoiseId;
	readonly audience?: Audience;
}

/** Reaching for something takes this much room. */
export const AT_HAND = 3.4;
/** Nobody touches more than two things a second, however fast they press. */
export const BETWEEN_TOUCHES = 0.45;
export const UNTIL_THEY_LEAVE = math.huge;

interface Turn {
	readonly who: string;
	readonly until: number;
}

/** Who has what, and since when. The same rules for everything, so that nothing can be spammed or taken from somebody. */
export class Turns {
	private readonly holders = new Map<string, Array<Turn>>();
	private readonly rested = new Map<string, number>();
	private readonly touched = new Map<string, number>();

	public mayTouch(toy: Toy, who: string, now: number): boolean {
		if (now - (this.touched.get(who) ?? -math.huge) < BETWEEN_TOUCHES) return false;
		if (now < (this.rested.get(toy.id) ?? -math.huge)) return false;
		const holders = this.holders.get(toy.id) ?? [];
		return holders.size() < (toy.room ?? 1) && !holders.some((each) => each.who === who);
	}

	/** Whoever takes something up has let go of everything else. */
	public touch(toy: Toy, who: string, now: number): void {
		this.touched.set(who, now);
		this.rested.set(toy.id, now + (toy.rests ?? 0));
		if (toy.lasts === undefined) return;
		const holders = this.holders.get(toy.id) ?? [];
		holders.push({ who, until: now + toy.lasts });
		this.holders.set(toy.id, holders);
	}

	/** Everything somebody has hold of. */
	public heldBy(who: string): Array<string> {
		const out = new Array<string>();
		for (const [toy, holders] of this.holders) if (holders.some((each) => each.who === who)) out.push(toy);
		return out;
	}

	public holdersOf(toy: string): Array<string> {
		return (this.holders.get(toy) ?? []).map(({ who }) => who);
	}

	/** Returns whether they had it. */
	public letGo(toy: string, who: string): boolean {
		const holders = this.holders.get(toy);
		if (holders === undefined || !holders.some((each) => each.who === who)) return false;
		this.holders.set(
			toy,
			holders.filter((each) => each.who !== who),
		);
		return true;
	}

	/** Whose time is up. They have let go of it after this. */
	public over(now: number): Array<readonly [string, string]> {
		const out = new Array<readonly [string, string]>();
		for (const [toy, holders] of this.holders)
			for (const each of holders) if (now >= each.until) out.push([toy, each.who]);
		for (const [toy, who] of out) this.letGo(toy, who);
		return out;
	}
}

/** The one somebody means: the nearest they can reach, and never one behind another person who is nearer. */
export function nearestToy<T extends { readonly toy: Toy }>(
	all: ReadonlyArray<T>,
	here: Point,
	gap: number,
	suits: (each: T) => boolean,
): T | undefined {
	let best: T | undefined;
	let least = gap;
	for (const each of all) {
		const far = each.toy.carried === true ? 0 : distance(each.toy.at, here);
		if (far > (each.toy.reach ?? AT_HAND) || far >= least || !suits(each)) continue;
		[best, least] = [each, far];
	}
	return best;
}
