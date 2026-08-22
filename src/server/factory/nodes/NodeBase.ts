/**
 * Base class for every factory node.
 *
 * Nodes are pure logic objects — they own no Instances and run no physics.
 * They communicate exclusively through the push protocol:
 *
 *   producer.tryPush(side, item)  →  consumer.canAccept(item, travelDir)  →  consumer.accept(item, travelDir)
 *
 * `travelDir` is the world direction the item is moving when it crosses the
 * cell boundary; consumers map it back to one of their local input ports.
 * Output links are resolved by FactoryGrid whenever topology changes, so a
 * node never searches the grid at tick time.
 */

import { worldDirToPort } from "shared/grid";
import { Direction, GridCell, ItemType, MachineState, NodeKind, PlacedNodeSchema, PortSide } from "shared/types";

export interface OutputLink {
	readonly target: FactoryNode;
	/** World direction items travel along this link (from this node into target). */
	readonly travelDir: Direction;
}

export abstract class FactoryNode {
	public readonly id: number;
	public readonly kind: NodeKind;
	public readonly cell: GridCell;
	public readonly rotation: Direction;
	/** The persistent schema this node was built from; the unit of save/replication data. */
	public readonly schema: PlacedNodeSchema;
	/** Replicated to clients for bottleneck visualization. */
	public state: MachineState = MachineState.Idle;

	private readonly outputLinks = new Map<PortSide, OutputLink>();

	constructor(schema: PlacedNodeSchema) {
		this.schema = schema;
		this.id = schema.id;
		this.kind = schema.kind;
		this.cell = schema.cell;
		this.rotation = schema.rotation;
	}

	/** Local sides that may receive items. */
	public abstract getInputSides(): ReadonlyArray<PortSide>;
	/** Local sides that may emit items. */
	public abstract getOutputSides(): ReadonlyArray<PortSide>;

	/** Whether this node can take `itemType` entering with world travel direction `travelDir` right now. */
	public abstract canAccept(itemType: ItemType, travelDir: Direction): boolean;
	/** Take ownership of the item. Only valid immediately after canAccept returned true. */
	public abstract accept(itemType: ItemType, travelDir: Direction): void;

	/** One fixed-timestep simulation step. dt is always TICK_DT. */
	public abstract tick(dt: number): void;

	/**
	 * Canonical text of all internal (non-schema) state — timers, buffers,
	 * latches. Used by state hashing in tests and raid verification; never
	 * called on the hot tick path.
	 */
	public debugBuffers(): string {
		return "0";
	}

	/** Called by FactoryGrid when neighbours change. `link` is undefined when the side is disconnected. */
	public setOutputLink(side: PortSide, link: OutputLink | undefined): void {
		if (link === undefined) {
			this.outputLinks.delete(side);
		} else {
			this.outputLinks.set(side, link);
		}
	}

	public getOutputLink(side: PortSide): OutputLink | undefined {
		return this.outputLinks.get(side);
	}

	/** Offer one item to the node connected at `side`. Returns true if it was taken. */
	protected tryPush(side: PortSide, itemType: ItemType): boolean {
		const link = this.outputLinks.get(side);
		if (link === undefined) return false;
		if (!link.target.canAccept(itemType, link.travelDir)) return false;
		link.target.accept(itemType, link.travelDir);
		return true;
	}

	/** Map an incoming world travel direction to the local side it enters through. */
	protected entrySide(travelDir: Direction): PortSide {
		// An item travelling east enters through the node's west-facing side.
		return worldDirToPort(((travelDir + 2) % 4) as Direction, this.rotation);
	}

	/** True when `travelDir` enters through one of this node's input sides. */
	protected isInputDir(travelDir: Direction): boolean {
		const side = this.entrySide(travelDir);
		for (const s of this.getInputSides()) {
			if (s === side) return true;
		}
		return false;
	}
}
