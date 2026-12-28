/**
 * What two people in the family are to each other. Only things that really
 * happened are written down, and each of the two sees them their own way.
 */

import { FamilyState, Recruit, Specialty } from "shared/family/familyTypes";

/** Everything the two have been through. Kept by both ids, the smaller one first. */
export interface Bond {
	/** Knew each other before the family. */
	readonly old?: boolean;
	/** Different contracts they came through together. */
	contracts: Array<string>;
	/** Operations they came through together. */
	together: number;
	/** How often each carried the other out, by the id of the one who did. */
	saves: Record<string, number>;
	/** Where the last of those was. */
	savedAt?: string;
	/** Who taught the other, by id. */
	mentor?: number;
	/** Something small they do not agree about. */
	quarrel?: string;
	/** Quarrels that are over, so none comes back. */
	settled?: boolean;
}

export type Closeness = "strangers" | "acquainted" | "partners";

export function bondKey(a: number, b: number): string {
	return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function bondOf(state: FamilyState, a: number, b: number): Bond | undefined {
	return state.bonds[bondKey(a, b)];
}

/** The record to write in, made when it is first needed. */
export function bondFor(state: FamilyState, a: number, b: number): Bond {
	const key = bondKey(a, b);
	let bond = state.bonds[key];
	if (bond === undefined) {
		bond = { contracts: [], together: 0, saves: {} };
		state.bonds[key] = bond;
	}
	return bond;
}

function saved(bond: Bond): boolean {
	return next(bond.saves)[0] !== undefined;
}

export function closenessOf(bond: Bond | undefined): Closeness {
	if (bond === undefined) return "strangers";
	if (saved(bond) || bond.mentor !== undefined || bond.contracts.size() >= 2 || bond.old === true) return "partners";
	return bond.together > 0 ? "acquainted" : "strangers";
}

/** Both of them in the field at once, and home again. */
export function noteShared(state: FamilyState, a: number, b: number, contract: string, won: boolean): void {
	const bond = bondFor(state, a, b);
	bond.together += 1;
	if (!bond.contracts.includes(contract)) bond.contracts.push(contract);
	// Nothing ends an argument like a job that went well.
	if (won && bond.quarrel !== undefined) {
		bond.quarrel = undefined;
		bond.settled = true;
	}
}

export function noteSave(state: FamilyState, rescuer: number, carried: number, place: string): void {
	const bond = bondFor(state, rescuer, carried);
	bond.saves[tostring(rescuer)] = (bond.saves[tostring(rescuer)] ?? 0) + 1;
	bond.savedAt = place;
}

export function noteLesson(state: FamilyState, mentor: number, rookie: number): void {
	bondFor(state, mentor, rookie).mentor = mentor;
}

/** Small things people in the same family argue about, by what the two of them do. {a} is the first of the two. */
const QUARRELS: ReadonlyArray<{ readonly who: readonly [Specialty, Specialty]; readonly text: string }> = [
	{
		who: ["driver", "fixer"],
		text: "{a} says the car pulls left because of the road. {b} has put a marble on the dashboard.",
	},
	{ who: ["driver", "driver"], text: "{a} and {b} each have a shortcut. Both are longer." },
	{ who: ["lookout", "lookout"], text: "{a} and {b} both saw it first. Whatever it was." },
	{ who: ["enforcer", "enforcer"], text: "{a} and {b} want the same corner of the couch, and neither will say so." },
	{ who: ["lookout", "enforcer"], text: "{a} said to wait. {b} did not wait. It worked, and that is the problem." },
	{ who: ["fixer", "enforcer"], text: "{a} wants a locker door paid for. {b} says it was like that." },
	{ who: ["lookout", "driver"], text: "{a} called the turn. {b} says it was the other left." },
	{ who: ["fixer", "lookout"], text: "{a} fixed {b}'s radio. It now only gets the weather." },
	{ who: ["driver", "enforcer"], text: "{a} left without {b} once. By four meters. For a joke." },
	{ who: ["fixer", "fixer"], text: "{a} and {b} repaired the same lamp twice. It has never been this broken." },
];

function named(text: string, a: string, b: string): string {
	return text.gsub("{a}", a)[0].gsub("{b}", b)[0];
}

/** Two people who have worked together may find something to argue about. Once, and never about anything that matters. */
export function startQuarrel(state: FamilyState, one: Recruit, other: Recruit): boolean {
	const bond = bondOf(state, one.id, other.id);
	if (bond === undefined || bond.settled === true || bond.quarrel !== undefined) return false;
	for (const { who, text } of QUARRELS) {
		const [first, second] = who;
		const straight = one.specialty === first && other.specialty === second;
		const crossed = other.specialty === first && one.specialty === second;
		if (!straight && !crossed) continue;
		const [a, b] = straight ? [one, other] : [other, one];
		bond.quarrel = named(text, a.name.split(" ")[0], b.name.split(" ")[0]);
		return true;
	}
	return false;
}

/** How one of them would put it. */
export function bondLine(state: FamilyState, me: Recruit, other: Recruit): string | undefined {
	const bond = bondOf(state, me.id, other.id);
	const name = other.name.split(" ")[0];
	if (bond === undefined) return undefined;
	const [mine, theirs] = [bond.saves[tostring(me.id)] ?? 0, bond.saves[tostring(other.id)] ?? 0];
	const lines = new Array<string>();
	if (theirs > 0 && mine > 0) lines.push(`${name} came back for me, and I came back for ${name}. We're even.`);
	else if (theirs > 0)
		lines.push(`${name} carried me out${bond.savedAt !== undefined ? ` of ${bond.savedAt}` : ""}. I owe them one.`);
	else if (mine > 0) lines.push(`I went back for ${name}. Anyone would have. I did, though.`);
	if (bond.mentor === other.id) lines.push(`${name} taught me everything. Well, the first part of everything.`);
	else if (bond.mentor === me.id) lines.push(`I showed ${name} how it's done. Now I get shown.`);
	if (bond.quarrel !== undefined) lines.push(bond.quarrel);
	if (lines.size() === 0 && bond.old === true) lines.push(`${name} and I go back a long way.`);
	if (lines.size() === 0 && bond.contracts.size() >= 2) lines.push(`${name} and I work well together.`);
	if (lines.size() === 0 && bond.together > 0) lines.push(`I've been out with ${name} once. So far, so good.`);
	return lines.size() > 0 ? lines.join(" ") : undefined;
}

/** The strongest tie somebody has to anyone in this group. */
export function closestTo<T extends { readonly id: number }>(
	state: FamilyState,
	id: number,
	group: ReadonlyArray<T>,
): T | undefined {
	let best: T | undefined;
	let most = 0;
	for (const each of group) {
		const bond = each.id !== id ? bondOf(state, id, each.id) : undefined;
		if (bond === undefined) continue;
		let score = bond.together + bond.contracts.size();
		for (const [, times] of pairs(bond.saves)) score += times * 10;
		if (bond.mentor !== undefined) score += 8;
		if (bond.old === true) score += 5;
		if (score > most) {
			best = each;
			most = score;
		}
	}
	return best;
}

/** Two people worth sending together, who could both go now and are not both going already. */
export function pairIdea(state: FamilyState): readonly [Recruit, Recruit] | undefined {
	const able = state.recruits.filter((each) => each.fellAt === undefined && each.injury === 0);
	let best: readonly [Recruit, Recruit] | undefined;
	let most = 0;
	for (let i = 0; i < able.size(); i++) {
		for (let j = i + 1; j < able.size(); j++) {
			const [a, b] = [able[i], able[j]];
			if (a.assignment === "field" && b.assignment === "field") continue;
			const bond = bondOf(state, a.id, b.id);
			if (bond === undefined || closenessOf(bond) !== "partners") continue;
			let score = bond.together + 1;
			for (const [, times] of pairs(bond.saves)) score += times * 5;
			if (bond.mentor !== undefined) score += 4;
			if (score <= most) continue;
			best = [a, b];
			most = score;
		}
	}
	return best;
}
