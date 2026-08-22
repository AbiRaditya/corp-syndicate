/**
 * SmartSplitter: routes items by metadata using player-defined rules.
 * Rules are evaluated top-down; the first rule whose itemType matches decides
 * the exit side (e.g. IF SyntheticTissue THEN Left). Unmatched items use the
 * default side. Routing is strict: if the chosen side is blocked the item
 * waits in the latch — it never falls through to another exit.
 *
 * The splitter holds at most one item (a single-item latch), so its transfer
 * rate equals the belt rate and it adds exactly one tick of latency.
 */

import { Direction, ItemType, MachineState, PlacedNodeSchema, PortSide, SplitterRule } from "shared/types";
import { FactoryNode } from "./NodeBase";

const INPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Back];
const OUTPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Forward, PortSide.Left, PortSide.Right];

export class SmartSplitter extends FactoryNode {
	private rules: ReadonlyArray<SplitterRule>;
	private defaultSide: PortSide;
	private latched: ItemType | undefined;

	constructor(schema: PlacedNodeSchema) {
		super(schema);
		this.rules = schema.config?.rules ?? [];
		this.defaultSide = schema.config?.defaultSide ?? PortSide.Forward;
	}

	/** Player-facing API: replace the conditional routing program. */
	public setRules(rules: ReadonlyArray<SplitterRule>, defaultSide: PortSide): void {
		this.rules = rules;
		this.defaultSide = defaultSide;
	}

	public getInputSides(): ReadonlyArray<PortSide> {
		return INPUT_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return OUTPUT_SIDES;
	}

	public canAccept(itemType: ItemType, travelDir: Direction): boolean {
		return this.isInputDir(travelDir) && this.latched === undefined;
	}

	public accept(itemType: ItemType): void {
		this.latched = itemType;
	}

	private routeFor(itemType: ItemType): PortSide {
		for (const rule of this.rules) {
			if (rule.itemType === itemType) return rule.side;
		}
		return this.defaultSide;
	}

	public tick(): void {
		if (this.latched === undefined) {
			this.state = MachineState.Idle;
			return;
		}
		const side = this.routeFor(this.latched);
		if (this.tryPush(side, this.latched)) {
			this.latched = undefined;
			this.state = MachineState.Processing;
		} else {
			this.state = MachineState.Blocked;
		}
	}

	/** Internal state for hashing. */
	public debugBuffers(): string {
		return `l${this.latched === undefined ? -1 : this.latched}`;
	}
}
