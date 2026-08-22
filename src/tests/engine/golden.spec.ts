/**
 * Golden determinism tests: the contract that makes replays, raid
 * verification, and offline defense possible. A fixed layout + fixed tick
 * count must always produce the identical state hash.
 *
 * Baselines live in tools/golden/ and are (re)written with:
 *   pnpm test:update-goldens
 * Review golden diffs like production code — they are the sim's fingerprint.
 */

import { NodeKind, ItemType } from "shared/types";
import { expect, describe, it } from "../framework";
import { tickGrid } from "../helpers/engine";
import { hashGrid } from "../helpers/stateHash";
import { FactoryGrid } from "server/factory/FactoryGrid";
import { buildDemoFactory } from "server/DemoFactory";
import { DeliveryTerminal } from "server/factory/nodes/DeliveryTerminal";

interface GoldenIO {
	readFile: (name: string) => string | undefined;
	writeFile: (name: string, content: string) => void;
	updateGoldens: boolean;
}

function goldenIO(): GoldenIO {
	return (_G as unknown as Record<string, GoldenIO>).__DSH_TEST_IO;
}

function freshDemo(): FactoryGrid {
	const grid = new FactoryGrid();
	buildDemoFactory(grid);
	// Wire delivery counting so throughput sanity checks run against real sinks.
	for (const node of grid.getNodes()) {
		if (node.kind === NodeKind.DeliveryTerminal) {
			(node as DeliveryTerminal).setDeliveryHandler((itemType) => {
				deliveries.set(itemType, (deliveries.get(itemType) ?? 0) + 1);
			});
		}
	}
	return grid;
}

const deliveries = new Map<ItemType, number>();

describe("Golden determinism", () => {
	it("produces identical state hashes for identical layouts and tick counts", () => {
		const a = freshDemo();
		const b = freshDemo();
		tickGrid(a, 300);
		tickGrid(b, 300);
		expect(hashGrid(a)).toBe(hashGrid(b));
	});

	it("matches the committed golden hash at 600 ticks", () => {
		const io = goldenIO();
		const grid = freshDemo();
		tickGrid(grid, 600);
		const actual = hashGrid(grid);
		const expected = io.readFile("demo_factory_600");
		if (expected === undefined || io.updateGoldens) {
			io.writeFile("demo_factory_600", actual);
			print(`[golden] wrote demo_factory_600 = ${actual}`);
			return;
		}
		expect(actual).toBe(expected);
	});

	it("matches the committed golden hash at 3600 ticks (6 sim-minutes)", () => {
		const io = goldenIO();
		const grid = freshDemo();
		tickGrid(grid, 3600);
		const actual = hashGrid(grid);
		const expected = io.readFile("demo_factory_3600");
		if (expected === undefined || io.updateGoldens) {
			io.writeFile("demo_factory_3600", actual);
			print(`[golden] wrote demo_factory_3600 = ${actual}`);
			return;
		}
		expect(actual).toBe(expected);
	});

	it("delivers product end-to-end within 6 sim-minutes of the demo layout", () => {
		deliveries.clear();
		const grid = freshDemo();
		tickGrid(grid, 3600);
		const neural = deliveries.get(ItemType.NeuralProcessor) ?? 0;
		const soldIngots = deliveries.get(ItemType.FerriteIngot) ?? 0;
		print("[golden] deliveries in 6 sim-min: neural=" + tostring(neural) + " soldIngots=" + tostring(soldIngots));
		// Regression floors: the contract line produces AND surplus drains to the sink.
		expect(neural).toBeGreaterThanOrEqual(15);
		expect(soldIngots).toBeGreaterThanOrEqual(5);
	});
});
