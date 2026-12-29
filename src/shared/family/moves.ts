/** What the family gains and gives up when somebody changes posts, said before it happens. */

import { assignedTo, dollars, LIMITS, rateOf } from "shared/family/familyRules";
import { firstName, listNames, tryMove } from "shared/family/familyText";
import { Assignment, FamilyState, Recruit } from "shared/family/familyTypes";

export interface MovePreview {
	/** Why they cannot go there. */
	readonly blocked?: string;
	readonly gains: string;
	/** Nothing is given up when somebody comes out of reserve. */
	readonly givesUp?: string;
	/** Who has to make room, and goes to reserve. */
	readonly replaces?: string;
}

const PLACES: Partial<Record<Assignment, string>> = { "pool hall": "the pool hall", garage: "the garage" };

function gainOf(recruit: Recruit, to: Assignment): string {
	const name = firstName(recruit.name);
	if (to === "field") return `${name} comes along on jobs and raids`;
	if (to === "guard") return `${name} defends the district while you're out`;
	if (to === "training") return "A Veteran teaches an Associate during the next paid job";
	if (to === "lead") return "One more work on a project at the next win. They stay home for it";
	const place = PLACES[to];
	return place !== undefined
		? `${name} earns ${dollars(rateOf(recruit))} every two minutes of paid work`
		: `${name} is free for whatever comes up`;
}

function lossOf(state: FamilyState, recruit: Recruit): string | undefined {
	const { assignment } = recruit;
	const place = PLACES[assignment];
	if (place !== undefined) {
		return `${place.sub(1, 1).upper()}${place.sub(2)} earns ${dollars(rateOf(recruit))} less every two minutes`;
	}
	const others = assignedTo(state, assignment).filter((each) => each !== recruit);
	if (assignment === "guard") {
		return others.size() > 0
			? `Only ${listNames(others.map((each) => each.name))} is left on guard`
			: "Nobody is left on guard";
	}
	if (assignment === "field") {
		return others.size() > 0
			? `Only ${listNames(others.map((each) => each.name))} comes along`
			: "You go out alone";
	}
	if (assignment === "training") return "The lesson is called off";
	if (assignment === "lead") return "The project loses its lead";
	return undefined;
}

export function previewMove(state: FamilyState, recruit: Recruit, to: Assignment): MovePreview {
	const { blocked, replaces } = tryMove(state, recruit.id, to);
	return {
		blocked,
		gains: gainOf(recruit, to),
		givesUp: recruit.assignment === to ? undefined : lossOf(state, recruit),
		replaces: replaces !== undefined ? `${firstName(replaces)} goes to reserve` : undefined,
	};
}

/** "2 of 2", or how many are there when there is no limit. */
export function seatsAt(state: FamilyState, post: Assignment): string {
	const there = state.recruits.filter((each) => each.assignment === post && each.fellAt === undefined).size();
	return post === "reserve" ? `${there}` : `${there} of ${LIMITS[post]}`;
}

/** Who holds the block while the Boss is away, in one line. */
export function coverText(state: FamilyState): string {
	const guards = assignedTo(state, "guard");
	if (guards.size() === 0) return "Nobody is left on guard at home.";
	const names = listNames(guards.map((each) => each.name));
	return guards.size() === LIMITS.guard ? `${names} keep the block.` : `${names} keeps the block alone.`;
}
