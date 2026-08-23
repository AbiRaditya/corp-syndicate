/**
 * M2 visuals gates: invariants of the pure per-kind visual spec table
 * (src/client/NodeVisualSpec.ts). Data-only — no rendering involved, so it
 * runs headless under Lune exactly like the other spec suites.
 */

import { NodeKind } from "shared/types";
import { NODE_VISUALS, SILHOUETTE_IDS } from "shared/NodeVisualSpec";
import { describe, expect, it } from "../framework";

const KIND_RANGE = 13;

describe("Node visual spec integrity", () => {
	it("covers every NodeKind 0..13 with exactly one entry", () => {
		expect(NODE_VISUALS.size()).toBe(KIND_RANGE + 1);
		for (let kind = 0; kind <= KIND_RANGE; kind++) {
			expect(NODE_VISUALS.has(kind as NodeKind)).toBe(true);
			const def = NODE_VISUALS.get(kind as NodeKind);
			expect(def).toBeDefined();
		}
	});

	it("gives every kind a unique display name", () => {
		const names = new Set<string>();
		for (const [, def] of NODE_VISUALS) {
			expect(def.name.size() > 0).toBe(true);
			expect(names.has(def.name)).toBe(false);
			names.add(def.name);
		}
		expect(names.size()).toBe(NODE_VISUALS.size());
	});

	it("keeps every base color a distinct RGB triple", () => {
		const seen = new Set<string>();
		for (const [, def] of NODE_VISUALS) {
			const key = `${def.color.r},${def.color.g},${def.color.b}`;
			expect(seen.has(key)).toBe(false);
			seen.add(key);
		}
		expect(seen.size()).toBe(NODE_VISUALS.size());
	});

	it("restricts every silhouette id to the allowed union", () => {
		const allowed = new Set<string>();
		for (const id of SILHOUETTE_IDS) allowed.add(id);
		expect(allowed.size()).toBe(NODE_VISUALS.size());
		for (const [, def] of NODE_VISUALS) {
			expect(allowed.has(def.silhouette)).toBe(true);
		}
	});
});
