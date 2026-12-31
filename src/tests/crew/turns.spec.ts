import { describe, expect, it } from "../framework";
import { Foe, Turns, turnsFor } from "shared/crew/turns";
import { Rng } from "shared/rng";

function foe(id: string, over: Partial<Foe> = {}): Foe {
	return { id, gap: 6, able: true, attacks: false, heavy: false, seen: true, ...over };
}

describe("Taking turns", () => {
	it("lets one at a time attack, and two when there are many", () => {
		expect(turnsFor(1, false)).toBe(1);
		expect(turnsFor(3, false)).toBe(1);
		expect(turnsFor(3, true)).toBe(2);
		expect(turnsFor(4, false)).toBe(2);
	});

	it("never makes somebody wait who is the only one there", () => {
		const turns = new Turns();
		for (let now = 0; now < 20; now += 0.1) {
			turns.update(now, [foe("a", { attacks: now % 2 < 0.6 })], 1);
			if (now > 0.1 && !turns.has("a")) turns.update(now, [foe("a")], 1);
			expect(turns.has("a")).toBe(true);
		}
	});

	it("goes round, so that everybody gets one", () => {
		const turns = new Turns();
		const had = new Map<string, number>();
		let since = 0;
		let last: string | undefined;
		for (let now = 0; now < 60; now += 0.1) {
			const who = turns.first();
			if (who !== last) [last, since] = [who, now];
			// Half a second to step in, then an attack that takes a second.
			const busy = (id: string) => id === who && now - since > 0.5 && now - since < 1.5;
			turns.update(
				now,
				["a", "b", "c"].map((id) => foe(id, { attacks: busy(id) })),
				1,
			);
			const holding = ["a", "b", "c"].filter((id) => turns.has(id));
			expect(holding.size()).toBeLessThan(2);
			const after = turns.first();
			if (after !== undefined && after !== who) had.set(after, (had.get(after) ?? 0) + 1);
		}
		for (const id of ["a", "b", "c"]) expect(had.get(id) ?? 0).toBeGreaterThan(7);
	});

	it("rather goes to somebody who can be seen", () => {
		for (const [gap, seen] of [
			[4, 9],
			[6, 6],
		]) {
			const turns = new Turns();
			turns.update(0, [foe("behind", { gap, seen: false }), foe("ahead", { gap: seen })], 1);
			expect(turns.first()).toBe("ahead");
		}
	});

	it("gives whoever is attacked a break for hitting back", () => {
		const turns = new Turns();
		turns.update(0, [foe("a", { gap: 3 }), foe("b")], 1);
		expect(turns.first()).toBe("a");
		turns.update(0.5, [foe("a", { gap: 3, able: false }), foe("b")], 1);
		for (let now = 0.6; now < 1.5; now += 0.1) {
			turns.update(now, [foe("a", { gap: 3, able: now > 0.9 }), foe("b")], 1);
			expect(turns.has("b")).toBe(false);
		}
		for (let now = 1.6; now < 2.4; now += 0.1) turns.update(now, [foe("a", { gap: 3 }), foe("b")], 1);
		expect(turns.has("b")).toBe(true);
	});

	it("waits a moment after the target has been hit", () => {
		const turns = new Turns();
		const foes = [foe("a"), foe("b")];
		turns.update(0, foes, 1, 0.3);
		expect(turns.first()).toBeUndefined();
		turns.update(1, foes, 1, 1.3);
		expect(turns.first()).toBeDefined();
	});

	it("leaves a heavy strike to be dealt with by itself", () => {
		const turns = new Turns();
		const others = ["b", "c", "d"].map((id) => foe(id));
		turns.update(0, [foe("a", { gap: 1 }), ...others], 2);
		for (let now = 0.1; now < 2; now += 0.1) {
			turns.update(now, [foe("a", { gap: 1, attacks: true, heavy: true }), ...others], 2);
			expect(["b", "c", "d"].some((id) => turns.has(id))).toBe(false);
		}
	});

	it("is not lost when somebody goes down or runs off", () => {
		const turns = new Turns();
		turns.update(0, [foe("a", { gap: 1 }), foe("b")], 1);
		expect(turns.first()).toBe("a");
		for (let now = 0.1; now < 1; now += 0.1) turns.update(now, [foe("b"), foe("c")], 1);
		expect(turns.has("a")).toBe(false);
		expect(turns.has("b") || turns.has("c")).toBe(true);
	});

	it("passes on from somebody who does nothing with it", () => {
		const rng = new Rng(4);
		const turns = new Turns();
		const seen = new Set<string>();
		for (let now = 0; now < 20; now += 0.1) {
			turns.update(
				now,
				["a", "b"].map((id) => foe(id, { gap: 5 + rng.nextNumber() })),
				1,
			);
			const who = turns.first();
			if (who !== undefined) seen.add(who);
		}
		expect(seen.size()).toBe(2);
	});
});
