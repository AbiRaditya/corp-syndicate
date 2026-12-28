/** Getting better by doing: Melee and Firearms, from Novice to Master. Nothing buys it. */

export type Skill = "melee" | "firearms";

export const RANKS: ReadonlyArray<{ readonly title: string; readonly credits: number }> = [
	{ title: "Novice", credits: 0 },
	{ title: "Trained", credits: 1 },
	{ title: "Skilled", credits: 3 },
	{ title: "Expert", credits: 6 },
	{ title: "Master", credits: 10 },
];
export const SKILL_TITLES: Record<Skill, string> = { melee: "Melee", firearms: "Firearms" };

/** 0 for a Novice up to 4 for a Master. */
export function rankAt(credits: number): number {
	let rank = 0;
	RANKS.forEach((step, index) => {
		if (credits >= step.credits) rank = index;
	});
	return rank;
}

/** "Skilled · 5 of 6 toward Expert" */
export function describePractice(credits: number): string {
	const rank = rankAt(credits);
	const following = RANKS[rank + 1];
	if (following === undefined) return RANKS[rank].title;
	return `${RANKS[rank].title} · ${credits} of ${following.credits} toward ${following.title}`;
}

/** What the next rank brings, in plain words. */
export function nextBenefit(skill: Skill, credits: number): string | undefined {
	const rank = rankAt(credits);
	if (rank >= RANKS.size() - 1) return undefined;
	if (skill === "melee") {
		const [now, later] = [1 - 0.05 * rank, 1 - 0.05 * (rank + 1)];
		return "%s: guard reset from %.2f to %.2f seconds".format(RANKS[rank + 1].title, now, later);
	}
	const [now, later] = [1.5 - 0.05 * rank, 1.5 - 0.05 * (rank + 1)];
	return "%s: pistol reload from %.2f to %.2f seconds".format(RANKS[rank + 1].title, now, later);
}
