/**
 * What a promotion point would really change, worked out by the same rules
 * the fight uses. Rounding is shown, never hidden.
 */

import { MeleeId, strikeDamage } from "shared/combat/weapons";
import { ORDER_SECONDS } from "shared/config/balance";
import { CrewStats, Gear, statsOf } from "shared/family/crewTraits";
import { rateOf } from "shared/family/familyRules";
import { Recruit } from "shared/family/familyTypes";
import { ATTRIBUTE_INFO, AttributeId, MOST, orderDelayBeside, POINT, rallyOf } from "shared/family/people/attributes";

export interface Preview {
	/** What it does now, in numbers. */
	readonly now: string;
	/** The same with the points spent, or undefined when nothing would change. */
	readonly later: string | undefined;
	/** Where it counts. */
	readonly where: string;
	/** When these points would be rounded away: the score at which something happens. */
	readonly note?: string;
}

type Reader = (stats: CrewStats, recruit: Recruit) => string;

const heavy = (stats: CrewStats, weapon: MeleeId) => strikeDamage(weapon, "heavy", stats.strength);
const light = (stats: CrewStats, weapon: MeleeId) => strikeDamage(weapon, "light", stats.strength);
const round = (value: number, places: number) => `%.${places}f`.format(value);

const READERS: Record<AttributeId, { readonly read: Reader; readonly where: string }> = {
	strength: {
		read: (s, { weapon }) => `${light(s, weapon)} light, ${heavy(s, weapon)} heavy damage`,
		where: "With the weapon they carry now",
	},
	agility: { read: (s) => `${round(s.sprint, 1)} studs a second`, where: "Running with empty hands" },
	endurance: { read: (s) => `${s.health} health`, where: "In every fight" },
	accuracy: { read: (s) => `aims within ${round(s.aimDegrees, 1)}°`, where: "When they are issued a gun" },
	reflexes: { read: (s) => `reacts in ${round(s.reaction, 2)} seconds`, where: "After spotting a rival" },
	intelligence: {
		read: (s) => `new route after ${round(s.rerouteSeconds, 1)} s, shutter in ${round(s.shutterSeconds, 1)} s`,
		where: "When the way is blocked",
	},
	perception: { read: (s) => `notices rivals at ${s.sight} studs`, where: "In plain sight only" },
	composure: { read: (s) => `aim widens by ${round(s.flinchDegrees, 1)}° when hit`, where: "With a gun, under fire" },
	charisma: { read: (_, recruit) => `$${rateOf(recruit)} every two minutes`, where: "Running a business" },
	leadership: {
		read: (s) =>
			`partner acts in ${round(orderDelayBeside(s.leadership), 2)} s, rescues ${round(rallyOf(s.leadership), 1)} faster`,
		where: `Within 30 studs. Without a leader it takes ${round(ORDER_SECONDS, 2)} s`,
	},
};

function withPoints(recruit: Recruit, attribute: AttributeId, points: number): Recruit {
	const score = math.min(MOST, recruit.scores[attribute] + points * POINT);
	return { ...recruit, scores: { ...recruit.scores, [attribute]: score } };
}

function readingOf(recruit: Recruit, attribute: AttributeId, gear: Gear): string {
	return READERS[attribute].read(statsOf(recruit, gear), recruit);
}

export function previewOf(recruit: Recruit, attribute: AttributeId, points: number, gear: Gear = "gloves"): Preview {
	const { where } = READERS[attribute];
	const now = readingOf(recruit, attribute, gear);
	const trained = withPoints(recruit, attribute, points);
	const later = readingOf(trained, attribute, gear);
	if (points === 0 || later !== now) {
		// Only one of two numbers may have moved, and a heavy strike is what most people wait for.
		const stuck = points > 0 && attribute === "strength" ? heavyNote(recruit, points, gear) : undefined;
		return { now, later: later !== now ? later : undefined, where, note: stuck };
	}
	const score = scoreThatHelps(trained, attribute, gear, now);
	return { now, later: undefined, where, note: score !== undefined ? noteFor(attribute, score) : undefined };
}

function noteFor(attribute: AttributeId, score: number): string {
	const { title } = ATTRIBUTE_INFO[attribute];
	return attribute === "strength" ? `Next damage increase at ${score} ${title}` : `Next change at ${score} ${title}`;
}

function heavyNote(recruit: Recruit, points: number, gear: Gear): string | undefined {
	const { weapon } = recruit;
	const before = heavy(statsOf(recruit, gear), weapon);
	for (let more = points; recruit.scores.strength + more * POINT <= MOST; more++) {
		if (heavy(statsOf(withPoints(recruit, "strength", more), gear), weapon) === before) continue;
		return more === points ? undefined : `Next heavy damage increase at ${recruit.scores.strength + more * POINT}`;
	}
	return undefined;
}

function scoreThatHelps(recruit: Recruit, attribute: AttributeId, gear: Gear, now: string): number | undefined {
	for (let score = recruit.scores[attribute] + POINT; score <= MOST; score += POINT) {
		const points = (score - recruit.scores[attribute]) / POINT;
		if (readingOf(withPoints(recruit, attribute, points), attribute, gear) !== now) return score;
	}
	return undefined;
}
