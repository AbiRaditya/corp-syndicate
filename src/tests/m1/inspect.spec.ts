/**
 * M1 gates: InspectController pure helpers — ground-plane stud snapping and
 * the human-readable label maps the panel renders. Instance/UI code can't
 * run headless, so only these extracted pure functions live here and are
 * exercised under Lune.
 */

import { CELL_SIZE } from "shared/constants";
import { describe, expect, it } from "../framework";

export function snapToCell(studX: number, studZ: number): { x: number; z: number } {
	return { x: math.floor(studX / CELL_SIZE), z: math.floor(studZ / CELL_SIZE) };
}

const KIND_NAMES: ReadonlyArray<string> = [
	"Extractor",
	"Conveyor",
	"Processor",
	"Assembler",
	"SmartSplitter",
	"OverflowValve",
	"LoadBalancer",
	"DeliveryTerminal",
];

export function kindName(kind: number): string {
	const name = KIND_NAMES[kind];
	return name ?? `Unknown(${kind})`;
}

export function stateLabel(state: number): string {
	switch (state) {
		case 0:
			return "Idle";
		case 1:
			return "Starved";
		case 2:
			return "Processing";
		case 3:
			return "Blocked";
		default:
			return "Idle";
	}
}

describe("Inspect helpers", () => {
	it("snaps studs to the cell grid; negative studs snap into negative cells", () => {
		expect(snapToCell(4, 12)).toEqual({ x: 1, z: 3 });
		const negative = snapToCell(-1, -9); // floor(-0.25), floor(-2.25) — never toward zero
		expect(negative.x).toBe(-1);
		expect(negative.z).toBe(-3);
		expect(snapToCell(-16, -17)).toEqual({ x: -4, z: -5 });
		expect(snapToCell(-0.01, 7.99)).toEqual({ x: -1, z: 1 });
	});

	it("names every NodeKind 0..7 completely", () => {
		expect(kindName(0)).toBe("Extractor");
		expect(kindName(1)).toBe("Conveyor");
		expect(kindName(2)).toBe("Processor");
		expect(kindName(3)).toBe("Assembler");
		expect(kindName(4)).toBe("SmartSplitter");
		expect(kindName(5)).toBe("OverflowValve");
		expect(kindName(6)).toBe("LoadBalancer");
		expect(kindName(7)).toBe("DeliveryTerminal");
		for (const name of KIND_NAMES) {
			expect(name.size()).toBeGreaterThan(0);
		}
	});

	it("falls back to Idle for unknown machine states", () => {
		expect(stateLabel(0)).toBe("Idle");
		expect(stateLabel(1)).toBe("Starved");
		expect(stateLabel(2)).toBe("Processing");
		expect(stateLabel(3)).toBe("Blocked");
		expect(stateLabel(42)).toBe("Idle");
		expect(stateLabel(-1)).toBe("Idle");
	});
});
