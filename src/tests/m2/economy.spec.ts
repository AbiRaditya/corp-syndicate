/**
 * M2 gates: ledger invariants and tech gating.
 */

import { NodeKind } from "shared/types";
import { describe, expect, it } from "../framework";
import { EconomyService } from "server/services/EconomyService";
import { TechService } from "server/services/TechService";

describe("EconomyService ledger", () => {
	it("starts accounts at the onboarding grant and reads unopened as zero", () => {
		const econ = new EconomyService();
		econ.openAccount(1);
		expect(econ.balanceOf(1).banked).toBeGreaterThan(0);
		expect(econ.balanceOf(99).banked).toBe(0);
	});

	it("never allows banked to go negative", () => {
		const econ = new EconomyService();
		econ.openAccount(1);
		const start = econ.balanceOf(1).banked;
		expect(econ.charge(1, start + 1, "construct")).toBe(false);
		expect(econ.balanceOf(1).banked).toBe(start);
		expect(econ.charge(1, start, "construct")).toBe(true);
		expect(econ.balanceOf(1).banked).toBe(0);
	});

	it("rejects malformed charges without state change", () => {
		const econ = new EconomyService();
		econ.openAccount(2);
		const before = econ.balanceOf(2);
		for (const bad of [0, -5, 1.5] as Array<number>) {
			expect(econ.charge(2, bad, "construct")).toBe(false);
		}
		// NaN / non-number via hostile casts.
		expect(econ.charge(2, (0 / 0) as number, "construct")).toBe(false);
		expect(econ.charge(2, "10" as unknown as number, "construct")).toBe(false);
		expect(econ.balanceOf(2).banked).toBe(before.banked);
		expect(econ.balanceOf(2).vault).toBe(before.vault);
	});

	it("caps the vault and conserves credits through collect", () => {
		const econ = new EconomyService();
		econ.openAccount(3);
		econ.credit(3, 999_999_999, "contract");
		const capped = econ.balanceOf(3).vault;
		expect(capped).toBeLessThanOrEqual(250000);
		const bankedBefore = econ.balanceOf(3).banked;
		const collected = econ.collect(3);
		expect(collected).toBe(capped);
		expect(econ.balanceOf(3).vault).toBe(0);
		expect(econ.balanceOf(3).banked).toBe(bankedBefore + collected);

		// Conservation: audit sums to zero net drift for this account beyond grants.
		let net = 0;
		for (const entry of econ.auditTrail()) {
			if (entry.userId === 3) net += entry.amount;
		}
		expect(net).toBe(collected);
	});
});

describe("TechService gating", () => {
	function harness(): { econ: EconomyService; tech: TechService } {
		const econ = new EconomyService();
		const tech = new TechService(econ);
		tech.ensurePlayer(7);
		return { econ, tech };
	}

	it("base kinds placeable; locked kinds refused until purchased", () => {
		const { tech } = harness();
		expect(tech.canPlaceKind(NodeKind.Conveyor, 7)).toBe(true);
		expect(tech.canPlaceKind(NodeKind.Assembler, 7)).toBe("locked_tech");
	});

	it("enforces the DAG: cannot skip prerequisites", () => {
		const { econ, tech } = harness();
		econ.credit(7, 100000, "onboarding", true);
		expect(tech.purchase(7, "neurotech").reason).toBe("requirements");
		expect(tech.purchase(7, "logistics_1").ok).toBe(true);
		expect(tech.purchase(7, "assembly_1").ok).toBe(true);
		expect(tech.canPlaceKind(NodeKind.Assembler, 7)).toBe(true);
		expect(tech.purchase(7, "neurotech").ok).toBe(true);
		expect(tech.canUseRecipe(7, 1)).toBe(true);
		expect(tech.canUseRecipe(7, 0)).toBe(true); // assembly_1 owned
		expect(tech.canUseRecipe(7, 99)).toBe(false); // unknown recipe id
	});

	it("charges the ledger exactly once per purchase", () => {
		const { econ, tech } = harness();
		econ.credit(7, 5000, "onboarding", true);
		const before = econ.balanceOf(7).banked;
		expect(tech.purchase(7, "logistics_1").ok).toBe(true);
		expect(econ.balanceOf(7).banked).toBe(before - 150);
		expect(tech.purchase(7, "logistics_1").reason).toBe("already_owned");
		expect(econ.balanceOf(7).banked).toBe(before - 150);
	});
});
