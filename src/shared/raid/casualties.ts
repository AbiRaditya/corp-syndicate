/**
 * Who is down in a raid, how long they have, and what becomes of them. Being
 * knocked out is never the end by itself: only a rescue that comes too late is.
 */

import { RESCUE_SECONDS } from "shared/config/balance";

export type RaidSide = "attacker" | "defender";
/** Rescued means missing one operation, hurt means two. Fallen starts the six hours. */
export type Fate = "fine" | "rescued" | "hurt" | "fallen";

interface Casualty {
	readonly id: string;
	readonly side: RaidSide;
	readonly slot: number;
	readonly deadline: number;
	fate: "waiting" | "rescued" | "hurt" | "fallen";
}

export class RescueBoard {
	private readonly casualties = new Array<Casualty>();
	/** Families that have already lost someone. One is the most a raid can take. */
	private readonly bereaved = new Set<RaidSide>();

	/** Returns the moment by which they must be carried to safety. */
	public down(id: string, side: RaidSide, slot: number, now: number): number {
		const deadline = now + RESCUE_SECONDS;
		this.casualties.push({ id, side, slot, deadline, fate: "waiting" });
		return deadline;
	}

	/** Returns false when it was already too late. */
	public rescue(id: string): boolean {
		const person = this.casualties.find((each) => each.id === id);
		if (person === undefined || person.fate !== "waiting") return false;
		person.fate = "rescued";
		return true;
	}

	/**
	 * Decide for everyone whose time has run out, in the order of their places.
	 * Call this only while the fight is on: a tie with the end is an injury.
	 */
	public expire(now: number, deadly: (side: RaidSide) => boolean): Array<string> {
		const late = this.casualties.filter((each) => each.fate === "waiting" && now >= each.deadline);
		late.sort((a, b) => (a.deadline === b.deadline ? a.slot < b.slot : a.deadline < b.deadline));
		for (const person of late) {
			const dies = deadly(person.side) && !this.bereaved.has(person.side);
			person.fate = dies ? "fallen" : "hurt";
			if (dies) this.bereaved.add(person.side);
		}
		return late.map((each) => each.id);
	}

	public waiting(side: RaidSide): Array<string> {
		return this.casualties.filter((each) => each.side === side && each.fate === "waiting").map((each) => each.id);
	}

	/** How it ended for someone. Anyone still waiting when the raid ends is badly hurt. */
	public fateOf(id: string): Fate {
		const person = this.casualties.find((each) => each.id === id);
		if (person === undefined) return "fine";
		return person.fate === "waiting" ? "hurt" : person.fate;
	}

	/** Whether they were ever knocked down, rescued or not. */
	public wasDown(id: string): boolean {
		return this.casualties.some((each) => each.id === id);
	}
}
