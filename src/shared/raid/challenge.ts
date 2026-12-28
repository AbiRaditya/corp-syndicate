/** Friendly practice between two Bosses: who may invite whom. Nothing is ever at stake. */

import { ALL_AREAS } from "shared/config/balance";

/** How long the other Boss has to answer. */
export const INVITE_SECONDS = 20;

export interface Challenger {
	readonly id: number;
	/** How many of the five areas they hold. */
	readonly areas: number;
	readonly busy: boolean;
	/** Has turned invitations off for now. */
	readonly muted: boolean;
	/** Has asked someone, or been asked, and it is not answered yet. */
	readonly waiting: boolean;
}

/** Why the two of them cannot agree on anything right now, or undefined when they can. */
export function meetingProblem(me: Challenger, them: Challenger): string | undefined {
	if (me.id === them.id) return "That's your own family";
	if (me.busy) return "You're busy";
	if (them.muted) return "They aren't taking invitations right now";
	if (them.busy) return "They're busy right now. Try again later";
	if (me.waiting) return "Finish your other invitation first";
	if (them.waiting) return "They have another invitation to answer first";
	return undefined;
}

/** Why this invitation cannot be sent, in words for the one who sends it, or undefined when it can. */
export function challengeProblem(me: Challenger, them: Challenger): string | undefined {
	if (me.id === them.id) return "That's your own family";
	if (me.areas < ALL_AREAS) return `You hold ${me.areas} of ${ALL_AREAS} areas. Take them all first`;
	if (them.areas < ALL_AREAS) return "They don't hold their whole district yet";
	return meetingProblem(me, them);
}
