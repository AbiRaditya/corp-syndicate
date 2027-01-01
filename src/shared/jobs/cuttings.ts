/** The last few things the Ironvale Ledger has written because of this family. Kept with the save, newest last. */

import { Clipping, plainClipping } from "shared/jobs/deeds";

export const CUTTINGS_KEPT = 5;

export function keepCutting(cuttings: Array<Clipping>, { headline, text }: Clipping): void {
	// The same story twice in a row is old news.
	if (cuttings[cuttings.size() - 1]?.headline === headline) return;
	cuttings.push({ headline, text });
	while (cuttings.size() > CUTTINGS_KEPT) cuttings.remove(0);
}

/** What had been in the paper before anybody kept it. */
export function oldCuttings(opened: boolean): Array<Clipping> {
	return opened ? [plainClipping(true, false)] : [];
}

/** The box on the corner is never empty. This is what the town talks about when nobody has done anything. */
const TOWN_NEWS: ReadonlyArray<Clipping> = [
	{
		headline: "PIGEON RETURNS",
		text: "The bird missing from the town hall roof since Sunday is back. It declined to comment.",
	},
	{
		headline: "BRIDGE STILL THERE",
		text: "Inspectors looked at the viaduct for an hour on Thursday. They report that it is large.",
	},
	{
		headline: "SOUP WEEK EXTENDED",
		text: "The lunch counter on Market Square made too much on Monday and asks for understanding.",
	},
	{
		headline: "MAYOR FINDS HAT",
		text: "It was on his head. The reward of two dollars will go to the library.",
	},
	{
		headline: "LOST: ONE LEFT GLOVE",
		text: "Brown, warm, loyal. Last seen near the freight yard. Its brother is not taking it well.",
	},
	{
		headline: "CAT ELECTED TO NOTHING",
		text: "Rumors about number four Canal Street were false. She continues to run the whole street.",
	},
];

/** Today's paper: what this family is in it for, the newest first, and one thing that has nothing to do with them. */
export function paperOf(cuttings: ReadonlyArray<Clipping>, day: number): Array<Clipping> {
	const out = new Array<Clipping>();
	for (let i = cuttings.size() - 1; i >= 0 && out.size() < 3; i--) out.push(cuttings[i]);
	const first = math.floor(math.abs(day)) % TOWN_NEWS.size();
	out.push(TOWN_NEWS[first]);
	if (out.size() === 1) out.push(TOWN_NEWS[(first + 1) % TOWN_NEWS.size()]);
	return out;
}
