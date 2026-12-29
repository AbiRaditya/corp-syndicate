/**
 * What the work leaves behind. Habits are learned by doing something twice, on
 * two different operations. Lasting injuries come from being left down: first a
 * healed scar and nothing else, then one limit for life, and never a second.
 */

import { HabitId } from "shared/crew/tasks";
import { CrewStats } from "shared/family/crewTraits";
import { FamilyState, Recruit } from "shared/family/familyTypes";
import { remember } from "shared/family/home/memories";

/** What somebody was doing the moment they were knocked down. */
export type Doing = "carrying" | "sprinting" | "other";
export type LimitId = "wrist" | "knee" | "shoulder";

/** Something somebody did that may become a habit. */
export interface Proof {
	readonly id: number;
	readonly habit: HabitId;
	/** Who it was for. */
	readonly partner?: string;
}

/** Left down in a fight that counts. */
export interface Heavy {
	readonly id: number;
	readonly doing: Doing;
}

/** One dated line in somebody's file. */
export interface Incident {
	readonly text: string;
	readonly at: number;
	/** The operation, so the same evening never counts twice. */
	readonly from: string;
}

export interface History {
	/** What they did the first time, by habit. */
	readonly first: Partial<Record<HabitId, Incident>>;
	readonly learned: Partial<Record<HabitId, Incident>>;
	/** The one they lead with. None is fine too. */
	active?: HabitId;
	/** Healed marks, oldest first. */
	readonly scars: Array<Incident>;
	limit?: Incident & { readonly kind: LimitId };
	/** Hides the marks, and changes nothing else. */
	hidden?: boolean;
}

export const HABITS: ReadonlyArray<HabitId> = ["watch", "courier", "responder"];

export const HABIT_INFO: Record<HabitId, { readonly title: string; readonly text: string; readonly how: string }> = {
	watch: {
		title: "Watch Their Back",
		text: "Takes the exposed side of whoever carries",
		how: "Protect a carrier from a rival until the case is delivered",
	},
	courier: {
		title: "Courier",
		text: "Goes for the case rather than along with it",
		how: "Deliver a case with a rival close to the route",
	},
	responder: {
		title: "First Responder",
		text: "Is the one who goes when somebody is down",
		how: "Bring somebody to safety, or help them up",
	},
};

/** Seconds and studs a limit costs. Never the chance to hit, never what they can carry. */
export const WRIST_SECONDS = 0.15;
export const KNEE_SPRINT = 0.5;
export const SHOULDER_SECONDS = 0.15;

export const LIMIT_INFO: Record<LimitId, { readonly title: string; readonly text: string }> = {
	wrist: { title: "Stiff wrist", text: "Picks up loose items 0.15 seconds slower" },
	knee: { title: "Old knee injury", text: "Runs half a stud a second slower with empty hands" },
	shoulder: { title: "Stiff shoulder", text: "Reloads 0.15 seconds slower" },
};

const LIMIT_FROM: Record<Doing, LimitId> = { carrying: "wrist", sprinting: "knee", other: "shoulder" };
/** Enough for a file. The first and the latest say the most. */
const MOST_SCARS = 6;

export function historyOf(recruit: Recruit): History {
	return recruit.history ?? { first: {}, learned: {}, scars: [] };
}

function open(recruit: Recruit): History {
	recruit.history = historyOf(recruit);
	return recruit.history;
}

export function isHabit(value: unknown): value is HabitId {
	return typeIs(value, "string") && HABITS.includes(value as HabitId);
}

/** Lead with this habit, or with none. Free, but only with one they have learned. */
export function equipHabit(recruit: Recruit, habit: HabitId | undefined): string | undefined {
	if (habit === undefined) {
		if (recruit.history !== undefined) recruit.history.active = undefined;
		return undefined;
	}
	if (historyOf(recruit).learned[habit] === undefined) return "They haven't learned that yet";
	open(recruit).active = habit;
	return undefined;
}

export function hideScars(recruit: Recruit, hidden: boolean): void {
	if (recruit.history !== undefined) recruit.history.hidden = hidden ? true : undefined;
}

/** The marks that can be seen on them. */
export function visibleScars({ history }: Pick<Recruit, "history">): number {
	return history === undefined || history.hidden === true ? 0 : history.scars.size();
}

/** Applied last, after every minimum: gloves and training make it better, but never undo it. */
export function applyLimit(stats: CrewStats, { history }: Recruit): void {
	const kind = history?.limit?.kind;
	if (kind === "wrist") stats.pickupSeconds += WRIST_SECONDS;
	else if (kind === "knee") stats.sprint -= KNEE_SPRINT;
	else if (kind === "shoulder") stats.reloadSooner -= SHOULDER_SECONDS;
}

/** Said before they leave, when the next heavy injury could stay for good. */
export function limitWarning(recruit: Recruit): string | undefined {
	const { scars, limit } = historyOf(recruit);
	if (scars.size() === 0 || limit !== undefined) return undefined;
	return `Left down once more, ${recruit.name} could be left with a lasting injury`;
}

export interface Told {
	readonly text: string;
	readonly good: boolean;
}

export interface Evening {
	/** The operation's receipt. */
	readonly from: string;
	/** Where it was, as in "Payroll Run". */
	readonly title: string;
	readonly at: number;
}

const DEED: Record<HabitId, (partner: string) => string> = {
	watch: (partner) => `Watched ${partner}'s back all the way`,
	courier: () => "Brought the case home with a rival on the route",
	responder: (partner) => `Got ${partner} to safety`,
};

/** The first time is written down. The second, on another evening, makes it a habit. */
export function learn(state: FamilyState, proofs: ReadonlyArray<Proof>, evening: Evening): Array<Told> {
	const out = new Array<Told>();
	const seen = new Set<string>();
	for (const { id, habit, partner } of proofs) {
		const recruit = state.recruits.find((each) => each.id === id);
		const key = `${id} ${habit}`;
		if (recruit === undefined || recruit.fellAt !== undefined || seen.has(key)) continue;
		seen.add(key);
		const history = open(recruit);
		if (history.learned[habit] !== undefined || history.first[habit]?.from === evening.from) continue;
		const { title } = HABIT_INFO[habit];
		const incident = {
			text: `${DEED[habit](partner ?? "a friend")}, ${evening.title}`,
			at: evening.at,
			from: evening.from,
		};
		if (history.first[habit] === undefined) {
			history.first[habit] = incident;
			out.push({ text: `${recruit.name}: once more, and ${title} becomes a habit`, good: true });
		} else {
			history.learned[habit] = incident;
			out.push({ text: `${recruit.name} has learned ${title}. Choose it on their record`, good: true });
		}
	}
	return out;
}

/** What a limit changes for this one person, with the real numbers. */
function change(kind: LimitId, before: CrewStats, after: CrewStats): string {
	if (kind === "wrist") {
		return "a loose item takes %.2f seconds instead of %.2f".format(after.pickupSeconds, before.pickupSeconds);
	}
	if (kind === "knee") return "runs at %.1f instead of %.1f".format(after.sprint, before.sprint);
	return `reloads take ${SHOULDER_SECONDS} seconds longer`;
}

/** At most one for each person an evening. `statsNow` tells how somebody performs as they are. */
export function wound(
	state: FamilyState,
	heavy: ReadonlyArray<Heavy>,
	evening: Evening,
	statsNow: (recruit: Recruit) => CrewStats,
): Array<Told> {
	const out = new Array<Told>();
	for (const { id, doing } of heavy) {
		const recruit = state.recruits.find((each) => each.id === id);
		if (recruit === undefined || recruit.fellAt !== undefined) continue;
		const history = open(recruit);
		if (history.scars.some((each) => each.from === evening.from) || history.limit?.from === evening.from) continue;
		const { from, title, at } = evening;
		const text = `Left down, ${title}`;
		const isSecond = history.scars.size() > 0 && history.limit === undefined;
		const isFirst = history.scars.size() === 0;
		history.scars.push({ text, at, from });
		while (history.scars.size() > MOST_SCARS) history.scars.remove(1);
		remember(recruit, { kind: "scar", text: `Left down at ${title}, and came back from it`, at, from, hurt: true });
		if (isFirst) out.push({ text: `${recruit.name} will keep a scar from tonight`, good: false });
		if (!isSecond) continue;
		const kind = LIMIT_FROM[doing];
		const before = statsNow(recruit);
		history.limit = { kind, text, at, from };
		const after = statsNow(recruit);
		out.push({
			text: `${recruit.name}, ${LIMIT_INFO[kind].title.lower()}: ${change(kind, before, after)}`,
			good: false,
		});
	}
	return out;
}
