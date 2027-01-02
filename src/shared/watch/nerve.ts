/**
 * Word gets around. The later in the night, and the more there is to guard, the better the people who stand there.
 * Nobody hears or sees more because of it: it only counts once it comes to blows.
 */

import { Skills } from "shared/family/crewTraits";
import { GuardPlan, WatchPlan } from "shared/watch/plan";

export interface Evening {
	/** How seriously this place takes it on the quietest night there is. */
	readonly base: number;
	/** Stops already made tonight, whether they paid or not. */
	readonly done: number;
	/** How many things make it harder. */
	readonly dangers: number;
	/** The first thing a new family ever does. */
	readonly first: boolean;
	/** A Boss without any crew. */
	readonly alone: boolean;
}

/** From this many dangers on somebody has told them to expect trouble. */
const WARNED_FROM = 2;
const MOST_ALONE = 1;
export const MOST_NERVE = 3;

export function nerveOf({ alone, base, dangers, done, first }: Evening): number {
	if (first) return 0;
	const nerve = base + done + (dangers >= WARNED_FROM ? 1 : 0);
	return math.min(nerve, alone ? MOST_ALONE : MOST_NERVE);
}

/** How good they are by then. Without any nerve they are whoever the place has written down. */
const LEVELS: ReadonlyArray<number> = [0, 2, 3, 4];
/** From here on nobody is tired any more, and they have been told to dress for it. */
const READY_FROM = 2;

/** What somebody is like when it comes to blows. */
export type Nature = Pick<Skills, "trait" | "specialty">;
const ANYBODY: Nature = { trait: "steady", specialty: "enforcer" };

/** As much of somebody as counts here. */
export interface Person {
	readonly harmless?: boolean;
	readonly health?: number;
	readonly nature?: Nature;
	readonly skills?: Skills;
}

/** The same person on a night like this. Clerks stay clerks, and whoever has a file already is as good as it says. */
export function steeled<T extends Person>(person: T, nerve: number): T {
	if (nerve <= 0 || person.harmless === true || person.skills !== undefined) return person;
	const level = LEVELS[math.min(nerve, MOST_NERVE)];
	const ready = nerve >= READY_FROM;
	const skills: Skills = { ...(person.nature ?? ANYBODY), level, garment: ready ? "padded" : undefined };
	return { ...person, skills, health: ready ? undefined : person.health };
}

export function withNerve(plan: WatchPlan, nerve: number): WatchPlan {
	if (nerve <= 0) return plan;
	return { ...plan, guards: plan.guards.map((each: GuardPlan) => steeled(each, nerve)) };
}

/** What somebody in the crew says about it on the way in. Nobody is told a number. */
const WORDS: ReadonlyArray<string> = [
	"Word gets around. They've put their good people on tonight.",
	"Word's out. They're standing up straight in there.",
	"They know about us by now. Every one of them is awake, and dressed for it.",
];
/** Only where there has been something to hear about: nothing at the first stop. */
export function wordOf(nerve: number, done: number): string | undefined {
	return nerve > 0 && done > 0 ? WORDS[math.min(nerve, WORDS.size()) - 1] : undefined;
}
