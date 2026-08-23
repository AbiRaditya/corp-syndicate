/**
 * Headless coverage for the tutorial UI's pure helpers plus a content
 * integrity gate over TUTORIAL_BEATS. rbxts isolation forbids specs
 * importing client files, so the helpers are reached via
 * shared/tutorialFormat (re-exported by TutorialController).
 */

import { dotStates, objectiveHint, progressLabel } from "shared/tutorialFormat";
import { TUTORIAL_BEATS, TUTORIAL_BEAT_COUNT } from "shared/tutorial";
import { describe, expect, it } from "../framework";

const KNOWN_OBJECTIVE_TYPES: ReadonlyArray<string> = [
	"next",
	"place_kind",
	"remove_any",
	"rotate",
	"collect",
	"tech_buy",
	"contract_complete",
];

describe("tutorial progressLabel", () => {
	it("formats 1-based single-digit steps", () => {
		expect(progressLabel(0, 19)).toBe("STEP 1/19");
		expect(progressLabel(2, 19)).toBe("STEP 3/19");
		expect(progressLabel(8, 19)).toBe("STEP 9/19");
	});

	it("formats double-digit steps without padding", () => {
		expect(progressLabel(9, 19)).toBe("STEP 10/19");
		expect(progressLabel(10, 19)).toBe("STEP 11/19");
		expect(progressLabel(18, 19)).toBe("STEP 19/19");
	});

	it("handles totals beyond ten on both sides", () => {
		expect(progressLabel(0, 100)).toBe("STEP 1/100");
		expect(progressLabel(99, 100)).toBe("STEP 100/100");
	});
});

describe("tutorial dotStates", () => {
	it("fills only the first dot at index 0", () => {
		const states = dotStates(0, 4);
		expect(states.size()).toBe(4);
		expect(states[0]).toBe(true);
		expect(states[1]).toBe(false);
		expect(states[2]).toBe(false);
		expect(states[3]).toBe(false);
	});

	it("fills the inclusive prefix up to a middle index", () => {
		const states = dotStates(2, 5);
		expect(states.size()).toBe(5);
		expect(states[0]).toBe(true);
		expect(states[1]).toBe(true);
		expect(states[2]).toBe(true);
		expect(states[3]).toBe(false);
		expect(states[4]).toBe(false);
	});

	it("fills every dot at the final index", () => {
		const states = dotStates(3, 3);
		expect(states.size()).toBe(3);
		for (const filled of states) {
			expect(filled).toBe(true);
		}
	});

	it("yields no dots for an empty beat table", () => {
		expect(dotStates(0, 0).size()).toBe(0);
		expect(dotStates(7, 0).size()).toBe(0);
	});
});

describe("tutorial objectiveHint", () => {
	it("maps the manual continue beat", () => {
		expect(objectiveHint("next")).toBe("Continue when ready");
	});

	it("maps place_kind onto the hotbar slot (kind+1)", () => {
		expect(objectiveHint("place_kind", 0)).toBe("Place the highlighted machine (hotbar 1)");
		expect(objectiveHint("place_kind", 3)).toBe("Place the highlighted machine (hotbar 4)");
		expect(objectiveHint("place_kind", 12)).toBe("Place the highlighted machine (hotbar 13)");
	});

	it("maps every action objective", () => {
		expect(objectiveHint("remove_any")).toBe("Delete any node (X)");
		expect(objectiveHint("rotate")).toBe("Press R while placing");
		expect(objectiveHint("collect")).toBe("Click COLLECT in the top bar");
		expect(objectiveHint("tech_buy")).toBe("Buy any tech in the T panel");
		expect(objectiveHint("contract_complete")).toBe("Complete any contract");
	});

	it("falls back for unknown or missing types", () => {
		expect(objectiveHint("teleport")).toBe("Complete the objective");
		expect(objectiveHint("")).toBe("Complete the objective");
		expect(objectiveHint("place_kind")).toBe("Place the highlighted machine");
	});
});

describe("TUTORIAL_BEATS integrity", () => {
	it("registers a non-empty beat table matching the exported count", () => {
		expect(TUTORIAL_BEATS.size()).toBe(TUTORIAL_BEAT_COUNT);
		expect(TUTORIAL_BEAT_COUNT).toBeGreaterThan(0);
	});

	it("gives every beat a non-empty unique id, title and lines", () => {
		const seenIds = new Set<string>();
		for (const beat of TUTORIAL_BEATS) {
			expect(beat.id === "").toBeFalsy();
			expect(seenIds.has(beat.id)).toBe(false);
			seenIds.add(beat.id);
			expect(beat.title === "").toBeFalsy();
			expect(beat.lines.size()).toBeGreaterThan(0);
			for (const line of beat.lines) {
				expect(line === "").toBeFalsy();
			}
		}
	});

	it("restricts every beat to the known objective-type union", () => {
		for (const beat of TUTORIAL_BEATS) {
			expect(KNOWN_OBJECTIVE_TYPES.includes(beat.objective.type)).toBe(true);
		}
	});

	it("carries a kind exactly on place_kind beats and never elsewhere", () => {
		for (const beat of TUTORIAL_BEATS) {
			const hasKind = beat.objective.kind !== undefined;
			expect(hasKind).toBe(beat.objective.type === "place_kind");
		}
	});

	it("derives a non-empty hint for every declared objective end-to-end", () => {
		for (const beat of TUTORIAL_BEATS) {
			const hint = objectiveHint(beat.objective.type, beat.objective.kind);
			expect(hint === "").toBeFalsy();
		}
	});
});
