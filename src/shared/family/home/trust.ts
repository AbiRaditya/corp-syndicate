/** What somebody thinks of the Boss, and the moment behind it. It never costs anything and never has to be kept up. */

import { Recruit } from "shared/family/familyTypes";

export type Answer = "listen" | "explain" | "space";

export interface Concern {
	/** Who was left behind. */
	readonly about: string;
	/** True when it was this person. */
	readonly mine: boolean;
	readonly at: number;
	answer?: Answer;
	closed?: boolean;
}

export interface Trust {
	/** First paid work for the family. */
	worked?: boolean;
	/** The Boss carried them out, and from where. */
	carriedFrom?: string;
	/** The Boss paid to bring them back. */
	broughtBack?: boolean;
	concern?: Concern;
}

export function feelingOf({ trust, goalDone }: Recruit): string {
	const { carriedFrom, broughtBack, concern, worked } = trust;
	if (concern !== undefined && concern.closed !== true) return "Has something to talk about";
	if (carriedFrom !== undefined) return `Remembers that you came back for them at ${carriedFrom}`;
	if (broughtBack === true) return "Knows you didn't give up on them";
	if (goalDone !== undefined) return "Trusts you with the things that matter";
	return worked === true ? "Likes working with you" : "Still getting to know you";
}

export function openConcern(recruit: Recruit): Concern | undefined {
	const { concern } = recruit.trust;
	return concern !== undefined && concern.closed !== true && concern.answer === undefined ? concern : undefined;
}

export function answerConcern(recruit: Recruit, answer: Answer): string | undefined {
	const concern = openConcern(recruit);
	if (concern === undefined) return undefined;
	const who = concern.mine ? "me" : concern.about;
	if (answer === "space") return "Later, then. It'll keep.";
	concern.answer = answer;
	return answer === "listen"
		? `Thanks for hearing it. I just needed someone to say ${who === "me" ? "it was a long way back" : `${who}'s name out loud`}.`
		: "I see it now. I don't like it. But I see it.";
}

/** The next good job together brings them round, once they have been heard. */
export function mend(recruit: Recruit): void {
	const { concern } = recruit.trust;
	if (concern?.answer !== undefined) concern.closed = true;
}
