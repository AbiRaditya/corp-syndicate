/** One line telling a Boss what is worth doing next. New families follow it through their first ten minutes. */

import { perkChoice } from "shared/family/crewTraits";
import { Area, FamilyState } from "shared/family/familyTypes";
import { JOBS } from "shared/jobs/catalog";
import { board, jobLocks } from "shared/jobs/unlocks";
import { assignedTo, BUILDINGS, INVESTMENTS, isHealthy, openAreas, REVIVE_COST } from "shared/family/familyRules";

/** What to do about each area once it can be fought for. */
const NEXT_AREA: Partial<Record<Area, string>> = {
	"garage row": "Take Garage Row: open Family, then District",
	"market square": "Take Market Square for a clinic and a gym",
	"freight yard": "Take the Freight Yard for the warehouse",
	"viaduct crossing": "One area left. Plan your defense, then make the last stand",
};

export function nextStep(state: FamilyState): string | undefined {
	const fallen = state.recruits.find((each) => each.fellAt !== undefined);
	if (fallen !== undefined) {
		return state.cash >= REVIVE_COST
			? `You can still bring ${fallen.name} back`
			: `Earn $${REVIVE_COST} to bring ${fallen.name} back in time`;
	}
	if (!state.opened) return "Open Family, then Jobs, and start a Payroll Run";
	const promoted = state.recruits.find((each) => isHealthy(each) && perkChoice(each) !== undefined);
	if (promoted !== undefined) return `${promoted.name} earned a promotion. Choose a perk`;
	if (state.freeHires > 0 && state.candidates.size() > 0) {
		const left = state.freeHires === 1 ? "one more person" : "two people";
		return `Open Family and hire ${left} for free`;
	}

	const managers = assignedTo(state, "pool hall");
	if (managers.size() === 0 && state.recruits.some((each) => isHealthy(each) && each.assignment === "reserve")) {
		return "Put someone in charge of the pool hall to earn on every job";
	}
	const manager = managers[0];
	if (manager !== undefined && manager.invested === 0 && state.cash >= INVESTMENTS[0].cost) {
		return `Improve ${manager.name}'s income for $${INVESTMENTS[0].cost}`;
	}
	const { cost } = BUILDINGS.garage;
	const canOpenGarage =
		state.areas["garage row"] === true && state.built.garage !== true && state.works.construction === undefined;
	if (canOpenGarage && state.cash >= cost.cash && state.crates >= cost.crates) {
		return "Start on the garage door: a second manager and a shortcut";
	}
	const [area] = openAreas(state);
	if (area === "garage row") return NEXT_AREA[area];
	const call = board(state.everything).find(
		(job) => state.cleared[job] !== true && jobLocks(state, job).size() === 0,
	);
	if (call !== undefined) return `${JOBS[call].caller.split(",")[0]} is on the phone: open Family, then Jobs`;
	if (area !== undefined) return NEXT_AREA[area];
	return assignedTo(state, "guard").size() === 0 ? "Your block is open to raids. Post some guards" : undefined;
}
