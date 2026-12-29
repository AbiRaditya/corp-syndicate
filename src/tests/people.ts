/** People with plain numbers, so tests can say exactly what they expect. */

import { newFamily, Pay } from "shared/family/familyRules";
import { Building, Candidate, FamilyState, Recruit } from "shared/family/familyTypes";
import { ATTRIBUTES, Scores } from "shared/family/people/attributes";
import { settleWork, startProject } from "shared/family/projects";
import { drawOutfit, newWardrobe } from "shared/family/wardrobe/outfit";
import { Rng } from "shared/rng";

export function evenScores(score = 50): Scores {
	const scores = {} as Scores;
	for (const id of ATTRIBUTES) scores[id] = score;
	return scores;
}

export function plainFace(over: Partial<Candidate> = {}): Candidate {
	return {
		name: "Frankie Marino",
		age: 40,
		complexion: 0,
		look: 0,
		specialty: "driver",
		trait: "steady",
		story: "last cab",
		scores: evenScores(),
		talents: [],
		wardrobe: newWardrobe(drawOutfit(40, new Rng(3))),
		...over,
	};
}

/** Frankie, a Driver with Quick Hands, and Lou, a Steady Enforcer. Everything else about them is average. */
export function knownFamily(name: string, now: number): FamilyState {
	const state = newFamily(name, now, new Rng(7));
	const [frankie, lou] = state.recruits;
	const become = (recruit: Recruit, face: Partial<Candidate>, weapon: Recruit["weapon"]) => {
		const target = recruit as unknown as Record<string, unknown>;
		for (const [key, value] of pairs(plainFace(face) as unknown as Record<string, unknown>))
			target[key as string] = value;
		recruit.weapon = weapon;
	};
	become(frankie, { trait: "quick" }, "crowbar");
	become(lou, { name: "Lou Kowal", specialty: "enforcer", story: "boxing door", look: 1 }, "bat");
	state.founders = state.recruits.map(({ id, name: called, specialty, look, complexion, wardrobe }) => ({
		id,
		name: called,
		specialty,
		look,
		complexion,
		outfit: wardrobe.strip,
	}));
	return state;
}

/** Start a building and put all the work in at once. Returns why it could not start. */
export function build(state: FamilyState, what: Building, pay: Pay): string | undefined {
	const refusal = startProject(state, what, pay);
	while (refusal === undefined && state.works.construction !== undefined) settleWork(state, false, false);
	return refusal;
}
