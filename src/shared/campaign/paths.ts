/** Life after the last stand: three things a Boss can care about, and the next step on each. */

import { NextStep } from "shared/campaign/next";
import { assignedTo, isHealthy, VETERAN_LEVEL } from "shared/family/familyRules";
import { FamilyState } from "shared/family/familyTypes";
import { AGREEMENT_LIST, BUILDING_LIST, isFinished, projectNeeds, projectTitle } from "shared/family/projects";

export type Path = "family" | "rivals" | "neighborhood";

export const PATHS: Record<Path, { readonly title: string; readonly text: string }> = {
	family: { title: "Build the family", text: "Train people, and see their own goals come true" },
	rivals: { title: "Outsmart the others", text: "Raid other families, and stop them at your door" },
	neighborhood: { title: "Own the neighborhood", text: "Finish every building and connect the switchboard" },
};
export const PATH_LIST: ReadonlyArray<Path> = ["family", "rivals", "neighborhood"];

export function goalOn(state: FamilyState, path: Path): NextStep {
	if (path === "rivals") {
		if (assignedTo(state, "guard").size() === 0) {
			const text = "Your block is open to raids, and nobody is watching it";
			return { title: "Post some guards", text, action: "Plan the defense", page: "district" };
		}
		const text = "Compare going alone with bringing help. Nothing is paid until you confirm";
		return { title: "Look at a rival's block", text, action: "Scout", page: "raid" };
	}
	return path === "family" ? familyGoal(state) : neighborhoodGoal(state);
}

function familyGoal(state: FamilyState): NextStep {
	const able = state.recruits.filter(isHealthy);
	const rookie = able.find((each) => each.level === 1 && each.mentorName === undefined);
	const veteran = able.some((each) => each.level >= VETERAN_LEVEL);
	if (rookie !== undefined && veteran && state.built.gym === true) {
		const text = "A Veteran can teach them in one job. Then take both of them out";
		return { title: `Train ${rookie.name}`, text, action: "Set up the lesson", page: "family" };
	}
	const dreamer = able.find((each) => each.goalDone === undefined);
	if (dreamer !== undefined) {
		const text = "Everybody has a goal of their own. Open their page to see it";
		return { title: `What does ${dreamer.name} want?`, text, action: "Open the family", page: "family" };
	}
	const text = "New faces come by every two operations";
	return { title: "Find someone new", text, action: "See who's here", page: "hire" };
}

function neighborhoodGoal(state: FamilyState): NextStep {
	const { construction, contacts, agreements, line } = state.works;
	if (construction === undefined) {
		const idea = BUILDING_LIST.find((each) => !isFinished(state, each) && projectNeeds(state, each).size() === 0);
		if (idea !== undefined) {
			const text = "Paid jobs do the work. Someone from the family can speed it up";
			return { title: `Start: ${projectTitle(state, idea)}`, text, action: "Open the board", page: "district" };
		}
	}
	if (contacts === undefined) {
		const idea = AGREEMENT_LIST.find((each) => !isFinished(state, each) && projectNeeds(state, each).size() === 0);
		if (idea !== undefined) {
			const text = "It costs nothing but work";
			return { title: projectTitle(state, idea), text, action: "Open the board", page: "district" };
		}
	}
	if (line === undefined && AGREEMENT_LIST.some((each) => each !== "introduction" && agreements[each] === true)) {
		const text = "One agreement at a time can help you";
		return { title: "Connect the switchboard", text, action: "Open the board", page: "district" };
	}
	return {
		title: "Take another job",
		text: "Every paid job moves your projects along",
		action: "See the calls",
		page: "jobs",
	};
}
