/** Writes down what an operation meant to the people in it, right after the money is counted. */

import { FamilyState, Recruit } from "shared/family/familyTypes";
import { noteLesson, noteSave, noteShared, startQuarrel } from "shared/family/home/bonds";
import { hasPin, isReady } from "shared/family/home/goals";
import { remember } from "shared/family/home/memories";
import { mend } from "shared/family/home/trust";
import { Rng } from "shared/rng";

/** Somebody carried somebody else to safety. 0 is the Boss. */
export interface Rescue {
	readonly by: number;
	readonly who: number;
}

export interface Happened {
	/** The result's own id, so nothing is written twice. */
	readonly id: string;
	readonly title: string;
	readonly kind: "job" | "takeover" | "raid";
	/** Which contract, for goals that ask for different ones. */
	readonly contract?: string;
	/** It went the family's way. */
	readonly won: boolean;
	readonly paid: boolean;
	readonly crew: ReadonlyArray<number>;
	readonly managers: ReadonlyArray<number>;
	readonly rescues: ReadonlyArray<Rescue>;
	readonly hurt: ReadonlyArray<number>;
	/** Left behind on purpose, by someone who could have gone back. */
	readonly abandoned: ReadonlyArray<number>;
	/** The Boss and both recruits came back, and nobody went down. */
	readonly clean?: boolean;
	readonly now: number;
}

const QUARREL_CHANCE = 0.18;

/** Returns the names of people who now have something to show the Boss. */
export function settleLives(state: FamilyState, happened: Happened, rng: Rng): Array<string> {
	const { id, title, kind, contract, won, paid, crew, managers, rescues, hurt, abandoned, now } = happened;
	const find = (who: number) => state.recruits.find((each) => each.id === who);
	const readyBefore = new Set<number>();
	for (const each of state.recruits) if (isReady(state, each)) readyBefore.add(each.id);

	const people = crew.mapFiltered((who) => find(who));
	for (const { by, who } of rescues) {
		const carried = find(who);
		const rescuer = by !== 0 ? find(by) : undefined;
		if (carried === undefined) continue;
		if (by === 0) {
			// The first time is the one they tell.
			if (carried.trust.carriedFrom === undefined) carried.trust.carriedFrom = title;
			remember(carried, { kind: "carried", text: `The Boss came back for them at ${title}`, at: now, from: id });
		} else if (rescuer !== undefined) {
			noteSave(state, by, who, title);
			remember(rescuer, { kind: "rescue", text: `Carried ${carried.name} out of ${title}`, at: now, from: id });
			remember(carried, {
				kind: "carried",
				text: `Carried out of ${title} by ${rescuer.name}`,
				at: now,
				from: id,
			});
		}
	}
	const upright = people.filter((each) => each.fellAt === undefined);
	for (const recruit of upright) {
		if (!won) continue;
		recruit.trust.worked = true;
		mend(recruit);
		if (kind !== "raid") recruit.deeds.won += 1;
		remember(recruit, { kind, text: `Came through ${title}`, at: now, from: id, hurt: hurt.includes(recruit.id) });
	}
	if (happened.clean === true && won && contract !== undefined && people.size() === 2) {
		for (const recruit of people) {
			if (recruit.specialty !== "driver") continue;
			const had = hasPin(recruit);
			recruit.deeds.clean = recruit.deeds.clean ?? [];
			if (!recruit.deeds.clean.includes(contract)) recruit.deeds.clean.push(contract);
			if (!had && hasPin(recruit)) {
				remember(recruit, { kind: "rescue", text: "Earned the gold wheel pin", at: now, from: id });
			}
		}
	}
	for (let i = 0; i < upright.size(); i++) {
		for (let j = i + 1; j < upright.size(); j++) {
			noteShared(state, upright[i].id, upright[j].id, contract ?? kind, won);
			if (won && rng.nextNumber() < QUARREL_CHANCE) startQuarrel(state, upright[i], upright[j]);
		}
	}
	if (paid) {
		const workers = managers.mapFiltered((who) => find(who));
		for (const each of workers) {
			each.trust.worked = true;
			each.deeds.shifts += 1;
			if (each.assignment === "garage") each.deeds.garageShifts += 1;
		}
		for (const each of [...upright, ...workers]) {
			if (contract !== undefined && !each.deeds.contracts.includes(contract)) each.deeds.contracts.push(contract);
		}
	}
	noteAbandoned(state, people, abandoned, now);
	return state.recruits
		.filter((each) => each.fellAt === undefined && isReady(state, each) && !readyBefore.has(each.id))
		.map((each) => each.name);
}

/** Whoever was there may want to ask about it. So may the one who comes back. */
function noteAbandoned(
	state: FamilyState,
	people: ReadonlyArray<Recruit>,
	abandoned: ReadonlyArray<number>,
	now: number,
): void {
	for (const who of abandoned) {
		const left = state.recruits.find((each) => each.id === who);
		if (left === undefined) continue;
		const about = left.name.split(" ")[0];
		left.trust.concern = { about, mine: true, at: now };
		for (const witness of people) {
			if (witness.id === who || abandoned.includes(witness.id)) continue;
			witness.trust.concern = { about, mine: false, at: now };
		}
	}
}

/** A lesson at the gym ties two people together for good. */
export function settleLesson(state: FamilyState, mentor: Recruit, rookie: Recruit, now: number, id: string): void {
	noteLesson(state, mentor.id, rookie.id);
	mentor.deeds.taught = rookie.id;
	remember(rookie, { kind: "lesson", text: `Trained by ${mentor.name}`, at: now, from: id });
	remember(mentor, { kind: "lesson", text: `Trained ${rookie.name}`, at: now, from: id });
}
