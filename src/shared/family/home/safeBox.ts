/** What is to be seen in the big safe. It shows what there is, and changes nothing about it. */

import { dollars } from "shared/family/familyRules";

export const MOST_BUNDLES = 15;

/** More money, more bundles, but never one for every dollar. */
export function bundlesFor(cash: number): number {
	if (cash <= 0) return 0;
	return math.clamp(math.floor((math.sqrt(cash) * MOST_BUNDLES) / 130) + 1, 1, MOST_BUNDLES);
}

const ALSO: ReadonlyArray<string> = [
	"And somebody's sandwich.",
	"And a note: “Gone for milk. 1947.”",
	"And one sock. Clean.",
	"And the spare key to the safe.",
	"And a drawing of the safe, by a child. Good likeness.",
];

export function inventory(cash: number, visit: number): string {
	const also = ALSO[visit % ALSO.size()];
	if (cash <= 0) return `A moth. It looks sorry for you. ${also}`;
	return `${dollars(cash)}, all of it there. ${also}`;
}
