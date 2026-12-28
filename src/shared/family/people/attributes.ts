/**
 * Ten scores that make one person different from the next. Everybody starts
 * with the same total, dealt out differently, whatever they look like or do.
 */

import { CREW_SIGHT, ORDER_SECONDS, REROUTE_SECONDS } from "shared/config/balance";
import { Rng } from "shared/rng";

export type AttributeId =
	| "strength"
	| "agility"
	| "endurance"
	| "accuracy"
	| "reflexes"
	| "intelligence"
	| "perception"
	| "composure"
	| "charisma"
	| "leadership";
export type Scores = Record<AttributeId, number>;

export const ATTRIBUTES: ReadonlyArray<AttributeId> = [
	"strength",
	"agility",
	"endurance",
	"accuracy",
	"reflexes",
	"intelligence",
	"perception",
	"composure",
	"charisma",
	"leadership",
];

export const ATTRIBUTE_INFO: Record<AttributeId, { readonly title: string; readonly text: string }> = {
	strength: { title: "Strength", text: "Hits harder up close" },
	agility: { title: "Agility", text: "Runs faster with empty hands" },
	endurance: { title: "Endurance", text: "Takes more before going down" },
	accuracy: { title: "Accuracy", text: "Aims a gun more closely" },
	reflexes: { title: "Reflexes", text: "Reacts sooner to what they see" },
	intelligence: { title: "Intelligence", text: "Finds a way round sooner and clears shutters faster" },
	perception: { title: "Perception", text: "Notices rivals from farther away" },
	composure: { title: "Composure", text: "Keeps a steady aim after being hit" },
	charisma: { title: "Charisma", text: "Earns more running a business" },
	leadership: { title: "Leadership", text: "Partners follow orders sooner, and rescues go faster" },
};

/** The same ten for everybody, in a different order. 500 in all. */
export const STARTING_SCORES: ReadonlyArray<number> = [35, 40, 45, 45, 50, 50, 55, 55, 60, 65];
export const MIDDLE = 50;
export const MOST = 100;
export const POINT = 5;
export const TALENT = 10;
export const POINTS_PER_LEVEL = 2;
/** The levels at which something hidden comes to light. */
export const DISCOVERY_LEVELS = [3, 5] as const;

/** Points above the middle. Below it, a negative number. */
export function stepsOf(score: number): number {
	return (score - MIDDLE) / POINT;
}

function shuffled<T extends defined>(list: ReadonlyArray<T>, rng: Rng): Array<T> {
	const out = [...list];
	for (let i = out.size() - 1; i > 0; i--) {
		const j = math.min(i, math.floor(rng.nextNumber() * (i + 1)));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** To tell whether two people were dealt the same hand. */
export function handOf(scores: Scores): string {
	return ATTRIBUTES.map((id) => tostring(scores[id])).join(" ");
}

export function dealScores(rng: Rng, taken: ReadonlySet<string> = new Set<string>()): Scores {
	for (;;) {
		const dealt = shuffled(STARTING_SCORES, rng);
		const scores = {} as Scores;
		ATTRIBUTES.forEach((id, index) => (scores[id] = dealt[index]));
		if (!taken.has(handOf(scores))) return scores;
	}
}

/** First something they started out weak at, then something else that was not already their best. */
export function drawTalents(scores: Scores, rng: Rng): [AttributeId, AttributeId] {
	const weak = shuffled(
		ATTRIBUTES.filter((id) => scores[id] < 50),
		rng,
	);
	const first = weak[0];
	const others = shuffled(
		ATTRIBUTES.filter((id) => id !== first && scores[id] <= 60),
		rng,
	);
	return [first, others[0]];
}

/** Sound numbers for a person at these scores, before gear, traits and perks. */
export function sightAt(score: number): number {
	return CREW_SIGHT + stepsOf(score);
}

/** Seconds before they try another way when theirs is blocked. */
export function rerouteAt(score: number): number {
	return REROUTE_SECONDS - 0.1 * stepsOf(score);
}

/** Seconds a partner nearby takes to act on an order. Nobody ever slows them down. */
export function orderDelayBeside(leadership: number): number {
	return ORDER_SECONDS - 0.015 * math.max(0, stepsOf(leadership));
}

/** Studs per second a leader adds to someone running to the wounded. */
export function rallyOf(leadership: number): number {
	return leadership / 20;
}
