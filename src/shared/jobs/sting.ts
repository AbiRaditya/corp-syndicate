/**
 * Twice on Tuesday, "The diner sting": who carries the second receipt, what a
 * scare makes both men do, and what follows from naming one of them. Every
 * way through ends with the receipt in the Boss's hand.
 */

import { Rng } from "shared/rng";

export type Ruse = "till" | "boss";
/** Which booth, seen from the counter: west is on the left. */
export type Seat = "west" | "east";
/** Both men have one of each. Told apart by shape as well as color: orange is round, blue is square. */
export type Pocket = "orange" | "blue";
/** What a hand goes to. "none" is plainly something else. */
export type Tell = Pocket | "none";

export const RUSES: ReadonlyArray<Ruse> = ["till", "boss"];
export const SEATS: ReadonlyArray<Seat> = ["west", "east"];
export const COATS: Record<Seat, string> = { west: "Grey coat", east: "Cream coat" };

export interface StingPlan {
	readonly guilty: Seat;
	/** The color on Sal's half, and so the pocket the other half is in. */
	readonly stub: Pocket;
	/** The scare that makes the wrong man reach for his other pocket. */
	readonly decoy: Ruse;
}

export function planSting(rng: Rng): StingPlan {
	return {
		guilty: SEATS[rng.nextInteger(0, 1)],
		stub: rng.nextInteger(0, 1) === 0 ? "orange" : "blue",
		decoy: RUSES[rng.nextInteger(0, 1)],
	};
}

export function otherSeat(seat: Seat): Seat {
	return seat === "west" ? "east" : "west";
}

/** What this man does with his hands. The guilty one gives himself away every time. */
export function tellOf(plan: StingPlan, ruse: Ruse, seat: Seat): Tell {
	if (seat === plan.guilty) return plan.stub;
	if (ruse !== plan.decoy) return "none";
	return plan.stub === "orange" ? "blue" : "orange";
}

/** Long enough to look from one booth to the other. */
const FIRST_LOOK = 6;
const REST = 1.8;
const AGAIN = 4;

/** Nobody has to catch it the first time: they stay nervous and keep doing it. */
export function isShowing(sinceScare: number): boolean {
	if (sinceScare < FIRST_LOOK) return true;
	return (sinceScare - FIRST_LOOK) % (REST + AGAIN) >= REST;
}

// ── How it goes ────────────────────────────────────────────────────────────

/**
 * "scare": nothing has happened yet. "read": both men are nervous.
 * "scramble": the receipt is on the hatch and its owner is on the way to it.
 * "chase": he got there first, and loses it in the alley. "done": we have it.
 */
export type Phase = "scare" | "read" | "scramble" | "chase" | "done";
export type Finish = "called out" | "hatch" | "alley";

export class Sting {
	public phase: Phase = "scare";
	/** The scare they are reacting to. */
	public last: Ruse | undefined;
	public finish: Finish | undefined;
	private readonly used = new Set<Ruse>();

	constructor(public readonly plan: StingPlan) {}

	public canScare(ruse: Ruse): boolean {
		return (this.phase === "scare" || this.phase === "read") && !this.used.has(ruse);
	}

	public scare(ruse: Ruse): boolean {
		if (!this.canScare(ruse)) return false;
		this.used.add(ruse);
		this.last = ruse;
		this.phase = "read";
		return true;
	}

	public isOutOfScares(): boolean {
		return this.used.size() === RUSES.size();
	}

	/** Right ends the job. Wrong starts the scramble. */
	public callOut(seat: Seat): boolean {
		if (this.phase !== "read") return false;
		if (seat === this.plan.guilty) this.win("called out");
		else this.phase = "scramble";
		return true;
	}

	/** The receipt is picked up, wherever it lies. */
	public grab(): boolean {
		if (this.phase !== "scramble" && this.phase !== "chase") return false;
		this.win(this.phase === "scramble" ? "hatch" : "alley");
		return true;
	}

	/** The collector reached the hatch. False when there was nothing left to take. */
	public snatch(): boolean {
		if (this.phase !== "scramble") return false;
		this.phase = "chase";
		return true;
	}

	private win(finish: Finish): void {
		this.finish = finish;
		this.phase = "done";
	}
}

// ── What is said ───────────────────────────────────────────────────────────

export const RUSE_LABELS: Record<Ruse, string> = {
	till: "Ring the till",
	boss: "Have Sal shout that the Boss is outside",
};

export function taskFor({ phase, plan }: Sting): string {
	if (phase === "scare") return "Scare them: ring the till or pull the bell";
	if (phase === "read") return `Who touches his ${plan.stub} pocket? Call him out`;
	if (phase === "scramble") return "Grab the receipt at the kitchen hatch";
	return phase === "chase" ? "He lost it in the alley. Out the back door" : "Hand Sal the receipt at the counter";
}

export function openingLine({ stub }: StingPlan): string {
	return `Two collectors, one receipt too many. My half is ${stub}, so watch their ${stub} pockets.`;
}

/** What anyone can see, without saying what it means. */
function seen(ruse: Ruse, tell: Tell, coat: string): string {
	if (ruse === "till") {
		return tell === "none" ? `${coat} waves for the bill.` : `${coat} feels for his ${tell} pocket.`;
	}
	return tell === "none" ? `${coat} jumps up and hides his face.` : `${coat} jumps up, hand on his ${tell} pocket.`;
}

export function reactionLine(plan: StingPlan, ruse: Ruse): string {
	const first = ruse === "till" ? "Ka-ching!" : "Headlights outside!";
	return [first, ...SEATS.map((seat) => seen(ruse, tellOf(plan, ruse, seat), COATS[seat]))].join(" ");
}

/** What a recruit says when pointed at one of them. A Lookout also compares it with the stub. */
export function secondLook({ plan, last }: Sting, seat: Seat, sharp: boolean): string {
	if (last === undefined) return "I'm watching him. Now scare them";
	if (sharp)
		return seat === plan.guilty ? "That's our man. It matches the stub" : "Not him. Nothing matches the stub";
	const tell = tellOf(plan, last, seat);
	if (tell !== "none") return `He keeps touching his ${tell} pocket`;
	return last === "till" ? "He only wants his bill" : "He's hiding his face, not a receipt";
}
