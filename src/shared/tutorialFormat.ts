/**
 * Pure formatting helpers for the tutorial UI (GDD §2.8).
 *
 * Kept free of any Roblox API so specs (and the Lune runner) can require
 * them headlessly — rbxts isolation forbids specs importing client files,
 * so TutorialController imports and re-exports these.
 */

/** "STEP 3/19" — 1-based step counter for the tutorial title bar. */
export function progressLabel(index: number, total: number): string {
	return `STEP ${index + 1}/${total}`;
}

/** Footer hint line for the current objective type; falls back for unknowns. */
export function objectiveHint(objectiveType: string, nodeKind?: number): string {
	switch (objectiveType) {
		case "next":
			return "Continue when ready";
		case "place_kind":
			return nodeKind !== undefined
				? `Place the highlighted machine (hotbar ${nodeKind + 1})`
				: "Place the highlighted machine";
		case "remove_any":
			return "Delete any node (X)";
		case "rotate":
			return "Press R while placing";
		case "collect":
			return "Click COLLECT in the top bar";
		case "tech_buy":
			return "Buy any tech in the T panel";
		case "contract_complete":
			return "Complete any contract";
		default:
			return "Complete the objective";
	}
}

/** One entry per beat: true when the dot is filled (beat index ≤ currentIndex). */
export function dotStates(index: number, total: number): Array<boolean> {
	const states = new Array<boolean>();
	for (let i = 0; i < total; i++) {
		states.push(i <= index);
	}
	return states;
}
