/**
 * What anyone may see of a family by tapping its car or the recruit beside it.
 * Only things a family shows off. Never its money, its guards, its plan or who
 * is hurt.
 */

import { SPECIALTIES } from "shared/family/crewTraits";
import { dollars, rankOf } from "shared/family/familyRules";
import { FamilyState, Recruit, Specialty } from "shared/family/familyTypes";
import { portraitOf } from "shared/family/portrait";
import { featured, Rgb, STYLE_PRICES, StyleItem, styleItem, StyleKind } from "shared/family/style";
import { isUntouchable, UNTOUCHABLE_RIVALS } from "shared/raid/settlement";

/** Reputation needed for each reward. */
export const SHOP_SIGN_AT = 3;
export const BLOCK_CAPTAIN_AT = 10;
export const ROOFTOP_SIGN_AT = 25;

export type Trophy = "shop sign" | "rooftop sign" | "gold portrait" | "untouchable";

export interface FamilyCard {
	readonly id: number;
	readonly name: string;
	readonly title: string;
	/** Style item ids. */
	readonly paint?: string;
	readonly suit?: string;
	readonly pose?: string;
	readonly friend?: {
		readonly name: string;
		readonly look: number;
		readonly specialty: Specialty;
		readonly level: number;
	};
	/** The best story the recruit beside the car can tell. */
	readonly story?: string;
	readonly trophies: ReadonlyArray<Trophy>;
}

export function titleOf(reputation: number): string {
	return reputation >= BLOCK_CAPTAIN_AT ? "Block Captain" : "Boss";
}

/** Getting hurt is nobody else's business. */
const HURT = " the hard way";

/** A rescue makes the best story, then the latest job or raid they came through. */
export function storyOf(recruit: Recruit): string | undefined {
	const { memories } = recruit;
	for (const opening of ["Carried", "Came through"]) {
		for (let i = memories.size() - 1; i >= 0; i--) {
			const memory = memories[i];
			if (memory.sub(1, opening.size()) !== opening) continue;
			return memory.sub(-HURT.size()) === HURT ? memory.sub(1, -HURT.size() - 1) : memory;
		}
	}
	return undefined;
}

export function familyCard(id: number, name: string, state: FamilyState): FamilyCard {
	const { reputation, style } = state;
	const friend = featured(state);
	const trophies = new Array<Trophy>();
	if (isUntouchable(state)) trophies.push("untouchable");
	if (portraitOf(state)?.gold === true) trophies.push("gold portrait");
	if (reputation >= SHOP_SIGN_AT) trophies.push("shop sign");
	if (reputation >= ROOFTOP_SIGN_AT) trophies.push("rooftop sign");
	return {
		id,
		name,
		title: titleOf(reputation),
		paint: style.paint,
		suit: style.suit,
		pose: style.pose,
		friend: friend && {
			name: friend.name,
			look: friend.look,
			specialty: friend.specialty,
			level: friend.level,
		},
		story: friend && storyOf(friend),
		trophies,
	};
}

// ── What the card says ─────────────────────────────────────────────────────

/** One thing on the card. Tapping it says how to get the same. */
export interface CardItem {
	readonly label: string;
	readonly value: string;
	readonly how: string;
	readonly color?: Rgb;
}

const REPUTATION = "It comes from paid jobs, from winning raids and from holding on to something when you're raided.";

const TROPHIES: Record<Trophy, { readonly value: string; readonly how: string }> = {
	untouchable: {
		value: "Untouchable sign",
		how: `Lose nothing while defending against ${UNTOUCHABLE_RIVALS} different rivals. It hangs above the pool hall door.`,
	},
	"gold portrait": { value: "First Four in gold", how: "Get all four founders to Capo, level 7." },
	"shop sign": { value: "Painted shop sign", how: `Earn ${SHOP_SIGN_AT} reputation. ${REPUTATION}` },
	"rooftop sign": { value: "Rooftop family sign", how: `Earn ${ROOFTOP_SIGN_AT} reputation. ${REPUTATION}` },
};

function howToBuy(kind: StyleKind): string {
	return `Any ${kind} costs ${dollars(STYLE_PRICES[kind])} of personal cash at the garage on the Strip. The first one is free after your first job.`;
}

function styled(label: string, kind: StyleKind, item: StyleItem | undefined, none: string): CardItem {
	return { label, value: item?.title ?? none, how: howToBuy(kind), color: item?.color };
}

export function cardItems(card: FamilyCard): Array<CardItem> {
	const { title, friend, story, trophies } = card;
	const items = [
		{
			label: "Title",
			value: title,
			how: `Block Captain takes ${BLOCK_CAPTAIN_AT} reputation. ${REPUTATION}`,
		},
		styled("Signature car", "paint", styleItem(card.paint), "Still in primer"),
		styled("Suit", "suit", styleItem(card.suit), "No suit yet"),
	] as Array<CardItem>;
	items.push({
		label: "Beside the car",
		value:
			friend !== undefined
				? `${friend.name}, ${rankOf(friend.level)} ${SPECIALTIES[friend.specialty].title.lower()}`
				: "Nobody yet",
		how: "Any living recruit can stand here for free, whatever else they do. Pick yours at the garage on the Strip.",
	});
	if (friend !== undefined) {
		items.push(styled("Pose", "pose", styleItem(card.pose), "Standing easy"));
		items.push({
			label: "Best story",
			value: story ?? "Nothing to tell yet",
			how: "Recruits remember the jobs and raids they come through. Carrying a teammate to safety makes the best story.",
		});
	}
	for (const trophy of trophies) items.push({ label: "Trophy", ...TROPHIES[trophy] });
	return items;
}
