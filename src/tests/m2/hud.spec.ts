/**
 * Headless coverage for the HUD's pure helpers: credit formatting,
 * tech-row affordability classification and failure-reason humanizing.
 * The controller module itself must also require cleanly outside Roblox.
 */

import { classifyTech, formatCredits, humanizeReason } from "shared/hudFormat";
import { TECH_TREE, techById } from "shared/tech";
import { describe, expect, it } from "../framework";

describe("HUD formatCredits", () => {
	it("leaves small amounts untouched and suffixes k/M", () => {
		expect(formatCredits(0)).toBe("0");
		expect(formatCredits(999)).toBe("999");
		expect(formatCredits(1000)).toBe("1k");
		expect(formatCredits(1500)).toBe("1.5k");
		expect(formatCredits(250000)).toBe("250k");
		expect(formatCredits(1234567)).toBe("1.2M");
	});

	it("handles negatives symmetrically", () => {
		expect(formatCredits(-1500)).toBe("-1.5k");
	});
});

describe("HUD classifyTech", () => {
	it("marks owned entries OWNED and unclickable", () => {
		const logistics = techById("logistics_1")!;
		const verdict = classifyTech(logistics, new Set<string>(["logistics_1"]), 0);
		expect(verdict.state).toBe("OWNED");
		expect(verdict.clickable).toBe(false);
	});

	it("gates locked entries on named prerequisites regardless of balance", () => {
		const neuro = techById("neurotech")!;
		const verdict = classifyTech(neuro, new Set<string>(["logistics_1"]), 100000);
		expect(verdict.state).toBe("LOCKED");
		expect(verdict.label).toContain("Automated Assembly");
		expect(verdict.clickable).toBe(false);
	});

	it("splits AFFORDABLE from TOO EXPENSIVE by banked credits", () => {
		const assembly = techById("assembly_1")!;
		const owned = new Set<string>(["logistics_1"]);
		expect(classifyTech(assembly, owned, assembly.cost - 1).state).toBe("TOO EXPENSIVE");
		const affordable = classifyTech(assembly, owned, assembly.cost);
		expect(affordable.state).toBe("AFFORDABLE");
		expect(affordable.clickable).toBe(true);
	});

	it("classifies every TECH_TREE entry without crashing", () => {
		const allOwned = new Set<string>(TECH_TREE.map((def) => def.id));
		for (const def of TECH_TREE) {
			expect(classifyTech(def, allOwned, 0).state).toBe("OWNED");
			expect(classifyTech(def, new Set<string>(), 0).clickable).toBe(false);
		}
	});
});

describe("HUD humanizeReason", () => {
	it("humanizes known failure reasons", () => {
		expect(humanizeReason("insufficient_credits")).toContain("credit");
		expect(humanizeReason("locked_tech")).toContain("locked");
		expect(humanizeReason("rate")).toContain("Slow");
	});

	it("falls back for unknown or missing reasons", () => {
		expect(humanizeReason(undefined)).toContain("failed");
		expect(humanizeReason("mystery_code")).toContain("mystery_code");
	});
});
