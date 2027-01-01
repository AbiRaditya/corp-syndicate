/**
 * What anyone may see of a family by tapping its car or the recruit beside it.
 * Only things a family shows off. Never its money, its guards, its plan or who
 * is hurt.
 */

import { SPECIALTIES } from "shared/family/crewTraits";
import { dollars, rankOf } from "shared/family/familyRules";
import { BLOCK_CAPTAIN_AT, ROOFTOP_SIGN_AT, SHOP_SIGN_AT } from "shared/family/reputation";
import { FamilyState, Specialty } from "shared/family/familyTypes";
import { Outfit } from "shared/family/wardrobe/outfit";
import { bestStory } from "shared/family/home/memories";
import { familyTitle } from "shared/family/house";
import { CUP_PLACES, CUP_WEEKS } from "shared/family/community/cup";
import { bestKnownFor, NEIGHBORS } from "shared/family/community/ties";
import { hasPin, hasReceipt, PIN_JOBS } from "shared/family/home/goals";
import { portraitOf } from "shared/family/portrait";
import { featured, Rgb, STYLE_PRICES, StyleItem, styleItem, StyleKind } from "shared/family/style";
import { isUntouchable, UNTOUCHABLE_RIVALS } from "shared/raid/settlement";

export type Trophy =
	| "shop sign"
	| "rooftop sign"
	| "gold portrait"
	| "untouchable"
	| "signed receipt"
	| "good neighbor"
	| "ironvale cup";

export interface FamilyCard {
	readonly id: number;
	readonly name: string;
	/** The family's own name, once it has one. */
	readonly house?: string;
	readonly title: string;
	/** Style item ids. */
	readonly paint?: string;
	readonly suit?: string;
	readonly pose?: string;
	readonly friend?: {
		readonly name: string;
		readonly look: number;
		readonly complexion: number;
		readonly face?: string;
		readonly outfit: Outfit;
		readonly specialty: Specialty;
		readonly level: number;
		/** Wears the gold wheel pin. */
		readonly pin?: boolean;
	};
	/** The best story the recruit beside the car can tell. */
	readonly story?: string;
	/** What visitors say most often. */
	readonly knownFor?: string;
	readonly trophies: ReadonlyArray<Trophy>;
}

export function titleOf(reputation: number): string {
	return reputation >= BLOCK_CAPTAIN_AT ? "Block Captain" : "Boss";
}

export function familyCard(id: number, name: string, state: FamilyState): FamilyCard {
	const { reputation, style } = state;
	const friend = featured(state);
	const trophies = new Array<Trophy>();
	if (isUntouchable(state)) trophies.push("untouchable");
	if (portraitOf(state)?.gold === true) trophies.push("gold portrait");
	if (reputation >= SHOP_SIGN_AT) trophies.push("shop sign");
	if (reputation >= ROOFTOP_SIGN_AT) trophies.push("rooftop sign");
	if (hasReceipt(state)) trophies.push("signed receipt");
	if (state.social.neighborAt !== undefined) trophies.push("good neighbor");
	if (state.social.cups.size() > 0) trophies.push("ironvale cup");
	return {
		id,
		name,
		house: state.house !== undefined ? familyTitle(state) : undefined,
		title: titleOf(reputation),
		paint: style.paint,
		suit: style.suit,
		pose: style.pose,
		friend: friend && {
			name: friend.name,
			look: friend.look,
			complexion: friend.complexion,
			face: friend.face,
			outfit: friend.wardrobe.strip,
			specialty: friend.specialty,
			level: friend.level,
			pin: hasPin(friend) ? true : undefined,
		},
		story: friend && bestStory(friend),
		knownFor: bestKnownFor(state),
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
	"ironvale cup": {
		value: "Ironvale Cup",
		how: `Finish a ${CUP_WEEKS}-week season among the first ${CUP_PLACES}, by raids against other players.`,
	},
	"good neighbor": {
		value: "Good Neighbor plate",
		how: `Finish joint jobs with ${NEIGHBORS} different Bosses. It hangs on the back of the car.`,
	},
	"signed receipt": { value: "The merchants' signed receipt", how: "Clear Paid in Full for the first time" },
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
	if (friend?.pin === true) {
		items.push({
			label: "On the lapel",
			value: "Gold wheel pin",
			how: `A Driver earns it on ${PIN_JOBS} different jobs where the Boss and both recruits came home without one knockdown.`,
		});
	}
	if (card.knownFor !== undefined) {
		items.push({
			label: "Known for",
			value: card.knownFor,
			how: "Visitors leave a card at the pool hall. This one is there most often.",
		});
	}
	for (const trophy of trophies) items.push({ label: "Trophy", ...TROPHIES[trophy] });
	return items;
}
