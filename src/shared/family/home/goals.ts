/**
 * What somebody wants out of life, worked towards by playing the game as
 * usual. It pays nothing. It leaves something behind.
 */

import { JOB_ORDER, JobId } from "shared/jobs/catalog";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { holdsDistrict, VETERAN_LEVEL } from "shared/family/familyRules";
import { GoalKind, storyOf } from "shared/family/people/stories";

/** What a person has done that a goal may ask for. */
export interface Deeds {
	/** Different paid contracts they were part of, in the field or behind a counter. */
	contracts: Array<string>;
	/** Paid jobs in charge of a business, and how many of those at the garage. */
	shifts: number;
	garageShifts: number;
	/** Successful jobs and takeovers in the field. */
	won: number;
	/** The last person they trained, by id. */
	taught?: number;
	/** Contracts they drove to and from with everyone on their feet the whole time. */
	clean?: Array<string>;
}

export const PIN_JOBS = 3;
/** The gold wheel pin: a Driver who brings everyone back without a scratch. */
export function hasPin({ deeds, specialty }: Recruit): boolean {
	return specialty === "driver" && (deeds.clean?.size() ?? 0) >= PIN_JOBS;
}

export function newDeeds(): Deeds {
	return { contracts: [], shifts: 0, garageShifts: 0, won: 0 };
}

export interface Need {
	readonly text: string;
	readonly done: boolean;
}

/** Everything a goal takes, and what is already true. */
export function needsOf(state: FamilyState, recruit: Recruit): Array<Need> {
	const { deeds } = recruit;
	const needs: Record<GoalKind, () => Array<Need>> = {
		"pass it on": () => [
			{ text: "Reach Veteran, level 4", done: recruit.level >= VETERAN_LEVEL },
			{ text: "Train a rookie at the gym", done: deeds.taught !== undefined },
		],
		"whole map": () => [
			{ text: "Go on a successful job", done: deeds.won > 0 },
			{ text: "Hold the whole district", done: holdsDistrict(state) },
		],
		"name on the door": () => [
			{ text: "Open the garage's roll-up door", done: state.built.garage === true },
			{ text: "Run the garage for one paid job", done: deeds.garageShifts > 0 },
		],
		reunion: () => [
			{
				text: `Be part of three different paid contracts (${math.min(3, deeds.contracts.size())} of 3)`,
				done: deeds.contracts.size() >= 3,
			},
		],
		"one night": () => [
			{ text: "Hold Market Square", done: state.areas["market square"] === true },
			{ text: "Run a business for one paid job", done: deeds.shifts > 0 },
		],
	};
	return needs[storyOf(recruit.story).goal]();
}

/** Ready to ask the Boss something. */
export function isReady(state: FamilyState, recruit: Recruit): boolean {
	return recruit.goalDone === undefined && needsOf(state, recruit).every((need) => need.done);
}

/** Everyone who has something to show the Boss, and is well enough to. */
export function waitingGoals(state: FamilyState): Array<Recruit> {
	return state.recruits.filter((each) => each.fellAt === undefined && each.injury === 0 && isReady(state, each));
}

export interface GoalOffer {
	readonly line: string;
	readonly choices: readonly [string, string, string];
	/** What is said after each. */
	readonly replies: readonly [string, string, string];
}

/** The moment itself. All three answers are worth the same. */
export function offerOf(state: FamilyState, recruit: Recruit): GoalOffer {
	const { mark, goal } = storyOf(recruit.story);
	const name = recruit.name.split(" ")[0];
	const pupil = state.recruits.find((each) => each.id === recruit.deeds.taught)?.name.split(" ")[0] ?? "the rookie";
	const offers: Record<GoalKind, GoalOffer> = {
		"pass it on": {
			line: `${pupil} doesn't need me out there any more. I'd like to leave something: ${mark}. Would you do it with me?`,
			choices: ["You hand it over", "We'll do it together", "Leave it where they'll find it"],
			replies: [
				`Right. Before I think of a speech.`,
				`Together, then. You do the talking.`,
				`On the hook by the door. ${pupil} will pretend not to notice.`,
			],
		},
		"whole map": {
			line: `It's done. Every street, every door. I made something out of it: ${mark}. Where does it go?`,
			choices: ["Over the map table", "By the front door", "You decide"],
			replies: [
				"Where we plan. Good. Then nobody can say they didn't know.",
				"So people see it on the way out. I like that.",
				"Then it's going at eye level. My eye level.",
			],
		},
		"name on the door": {
			line: `I've painted it three times and sanded it off twice. It's ${mark}. Whose name goes on?`,
			choices: ["Yours", "Everyone who rebuilt it", `Let ${name} decide`],
			replies: [
				"Mine. In full? In full.",
				"All of us. I'll need a bigger brush.",
				"Then it's getting a little picture of that first day. You'll see.",
			],
		},
		reunion: {
			line: `They came. All of them. Somebody took a picture before anyone could leave. I've got ${mark}. Where do we hang it?`,
			choices: ["Over the counter", "By the pool tables", "In the back room"],
			replies: [
				"Where everybody can see who blinked. Everybody blinked.",
				"Next to the scores. Fair.",
				"Just for us, then. Even better.",
			],
		},
		"one night": {
			line: `The square said yes. One night, lights and all. I kept you ${mark}. When do we do it?`,
			choices: ["This Saturday", "After the next job", `Let ${name} pick`],
			replies: [
				"Saturday. I'll tell the pigeons to make room.",
				"After the next one, then. Something to come home for.",
				"Then it's tonight. I've been ready since Tuesday.",
			],
		},
	};
	return offers[goal];
}

/** Something that stays in the pool hall for good, whoever comes and goes. */
export interface Mark {
	readonly by: number;
	readonly name: string;
	readonly goal: GoalKind;
	readonly text: string;
	readonly choice: string;
	readonly at: number;
}

/** The merchants signed the corrected receipt. It is worth nothing, and everyone asks about it. */
export function hasReceipt(state: FamilyState): boolean {
	return state.cleared["paid in full"] === true;
}

/** By the front door, unless the Boss said where. */
export type Hangs = "door" | "counter" | "tables" | "back";

export interface Framed {
	readonly text: string;
	readonly name: string;
	readonly where?: Hangs;
}

/** What the Boss answered when somebody asked where to hang it. */
const ASKED: Readonly<Record<string, Hangs>> = {
	"Over the counter": "counter",
	"By the pool tables": "tables",
	"In the back room": "back",
};

/** Something to remember a job by, and by how it was done. */
const SOUVENIRS: Partial<Record<JobId, Readonly<Record<string, Framed>>>> = {
	payroll: {
		shared: { text: "A soup ladle with forty names scratched in", name: "from the night shift" },
		kept: { text: "One overhead hook, slightly used", name: "return to Foreman Crane" },
	},
	"tow yard": {
		hired: { text: "A broom with a bow on it", name: "Teddy's notice to Mr. Hale" },
		left: { text: "Half a gate, signed by nobody", name: "property of Hale & Sons" },
	},
	"double cross": {
		friend: { text: "Nico's second-best hat", name: "he says you've earned it" },
		enemy: { text: "A sports section with a boot print", name: "Nico's, size eleven" },
	},
};

/** Everything that hangs in the hall, newest last. The receipt keeps the best spot. */
export function wallOf(state: FamilyState): Array<Framed> {
	const out = state.marks.map(({ text, name, choice }): Framed => ({ text, name, where: ASKED[choice] }));
	for (const job of JOB_ORDER) {
		const souvenir = SOUVENIRS[job]?.[state.deeds[job] ?? ""];
		if (souvenir !== undefined) out.push(souvenir);
	}
	for (const { alliance } of state.social.photos.filter((_, index, all) => index >= all.size() - 2)) {
		out.push({ text: `${alliance}, all in one photo`, name: "three jobs in one week" });
	}
	const [card] = state.social.cards.filter((_, index, all) => index === all.size() - 1);
	if (card !== undefined) out.push({ text: `${card.rival}'s calling card`, name: card.score });
	if (hasReceipt(state)) out.push({ text: "PAID IN FULL", name: "signed by the merchants of Bell Street" });
	return out;
}

/** What the finished garage is called, once somebody has put a name over the door. */
export function garageNameOf(state: FamilyState): string | undefined {
	for (let i = state.marks.size() - 1; i >= 0; i--) {
		const { goal, choice, name } = state.marks[i];
		if (goal !== "name on the door") continue;
		if (choice === "Yours") return `${name.split(" ")[1] ?? name}'s`.upper();
		return choice === "Everyone who rebuilt it" ? "THE WHOLE CREW'S" : "THE OLD POOL TABLE";
	}
	return undefined;
}

/** Answer once. The object stays, even when the person does not. */
export function settleGoal(state: FamilyState, recruit: Recruit, choice: number, now: number): string | undefined {
	if (!isReady(state, recruit)) return undefined;
	const offer = offerOf(state, recruit);
	const picked = offer.choices[choice];
	if (picked === undefined) return undefined;
	recruit.goalDone = now;
	state.marks.push({
		by: recruit.id,
		name: recruit.name,
		goal: storyOf(recruit.story).goal,
		text: storyOf(recruit.story).mark,
		choice: picked,
		at: now,
	});
	return offer.replies[choice];
}
