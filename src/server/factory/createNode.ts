/** Factory function mapping a persisted schema to a live node object. */

import { NodeKind, PlacedNodeSchema } from "shared/types";
import { Assembler } from "./nodes/Assembler";
import { Conveyor } from "./nodes/Conveyor";
import { BarrierWall } from "./nodes/BarrierWall";
import { DeliveryTerminal } from "./nodes/DeliveryTerminal";
import { HQCore } from "./nodes/HQCore";
import { StorageSilo } from "./nodes/StorageSilo";
import { Extractor } from "./nodes/Extractor";
import { LoadBalancer } from "./nodes/LoadBalancer";
import { FactoryNode } from "./nodes/NodeBase";
import { OverflowValve } from "./nodes/OverflowValve";
import { Processor } from "./nodes/Processor";
import { SmartSplitter } from "./nodes/SmartSplitter";

export function createNode(schema: PlacedNodeSchema): FactoryNode {
	switch (schema.kind) {
		case NodeKind.Extractor:
			return new Extractor(schema);
		case NodeKind.Conveyor:
			return new Conveyor(schema);
		case NodeKind.Processor:
			return new Processor(schema);
		case NodeKind.Assembler:
			return new Assembler(schema);
		case NodeKind.SmartSplitter:
			return new SmartSplitter(schema);
		case NodeKind.OverflowValve:
			return new OverflowValve(schema);
		case NodeKind.LoadBalancer:
			return new LoadBalancer(schema);
		case NodeKind.DeliveryTerminal:
			return new DeliveryTerminal(schema);
		case NodeKind.HQCore:
			return new HQCore(schema);
		case NodeKind.BarrierWall:
			return new BarrierWall(schema);
		case NodeKind.StorageSilo:
			return new StorageSilo(schema);
		case NodeKind.GunTurret:
		case NodeKind.Mortar:
		case NodeKind.ArcPylon:
			// Turret classes arrive with the munitions integration; until then
			// they exist as inert obstacles (placeable, destructible).
			return new BarrierWall(schema);
		default:
			error(`Unknown node kind: ${schema.kind}`);
	}
}
