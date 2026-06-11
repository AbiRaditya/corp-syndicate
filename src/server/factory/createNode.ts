/** Factory function mapping a persisted schema to a live node object. */

import { NodeKind, PlacedNodeSchema } from "shared/types";
import { Assembler } from "./nodes/Assembler";
import { Conveyor } from "./nodes/Conveyor";
import { DeliveryTerminal } from "./nodes/DeliveryTerminal";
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
		default:
			error(`Unknown node kind: ${schema.kind}`);
	}
}
