/**
 * Test-only helper: canonical serialization of live factory state, for
 * golden determinism tests. Mirrors the sim's own determinism rules —
 * arrays only, fixed field order, quantized numbers.
 */

import { stateDigest } from "shared/hash";
import { NodeKind } from "shared/types";
import type { FactoryGrid } from "server/factory/FactoryGrid";
import type { Conveyor } from "server/factory/nodes/Conveyor";
import type { FactoryNode } from "server/factory/nodes/NodeBase";

/** Canonical text of the full live state of a grid (layout + dynamic state). */
export function gridStateText(grid: FactoryGrid): string {
	const parts = new Array<string>();
	const nodes = grid.getNodes();
	// nodeList is insertion-ordered; sort by stable id so removals don't reorder hashes.
	const sorted: Array<FactoryNode> = [];
	for (const n of nodes) sorted.push(n);
	sorted.sort((a, b) => a.id < b.id);

	parts.push(`N${grid.getSchemaNextId()}`);
	for (const node of sorted) {
		const s = node.schema;
		let line = `${s.id}:${s.kind}:${s.cell.x},${s.cell.z}:r${s.rotation}`;
		const cfg = s.config;
		if (cfg !== undefined) {
			if (cfg.extractedItem !== undefined) line += `|x${cfg.extractedItem}@${cfg.extractInterval}`;
			if (cfg.speed !== undefined) line += `|v${cfg.speed}`;
			if (cfg.recipeId !== undefined) line += `|q${cfg.recipeId}`;
			if (cfg.defaultSide !== undefined) line += `|d${cfg.defaultSide}`;
			if (cfg.rules !== undefined) {
				for (const rule of cfg.rules) line += `|u${rule.itemType}>${rule.side}`;
			}
		}
		line += `#st${node.state}`;
		if (node.kind === NodeKind.Conveyor) {
			line += `#c[${(node as Conveyor)
				.packItems()
				.map((v) => "%.4f".format(v))
				.join(",")}]`;
		}
		line += `#b${node.debugBuffers()}`;
		parts.push(line);
	}
	return parts.join("\n");
}

/** Hex digest over gridStateText. */
export function hashGrid(grid: FactoryGrid): string {
	return stateDigest(gridStateText(grid));
}
