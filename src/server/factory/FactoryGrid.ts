/**
 * FactoryGrid: the authoritative spatial registry.
 *
 * Responsibilities:
 *  - Occupancy: one node per cell, keyed by "x,z".
 *  - Connection resolution: whenever topology changes, every node's output
 *    ports are matched against neighbouring input ports (rotation-aware) and
 *    cached as direct object links — zero grid lookups at tick time.
 *  - Update ordering: nodes are topologically sorted so consumers tick before
 *    producers (downstream-first). A belt that frees one slot this tick can
 *    therefore be filled by its upstream belt in the same tick, giving fully
 *    compressed flow. Cycles (belt loops) are broken in stable id order, so
 *    iteration order — and thus the whole simulation — is deterministic.
 */

import { cellKey, neighbor, oppositeDir, portToWorldDir, worldDirToPort } from "shared/grid";
import { Direction, FactoryGridSchema, GridCell, NodeConfig, NodeKind, PlacedNodeSchema } from "shared/types";
import { createNode } from "./createNode";
import { FactoryNode } from "./nodes/NodeBase";

export class FactoryGrid {
	private readonly nodes = new Map<number, FactoryNode>();
	/** Insertion-ordered list; the deterministic basis for everything else. */
	private readonly nodeList = new Array<FactoryNode>();
	private readonly occupancy = new Map<string, FactoryNode>();
	private nextNodeId = 1;
	private updateOrder = new Array<FactoryNode>();
	private orderDirty = true;

	// ── Placement ───────────────────────────────────────────────────────────

	public canPlace(cell: GridCell): boolean {
		return !this.occupancy.has(cellKey(cell));
	}

	/** Validate and place a node. Returns the live node, or undefined if the cell is taken. */
	public place(kind: NodeKind, cell: GridCell, rotation: Direction, config?: NodeConfig): FactoryNode | undefined {
		if (!this.canPlace(cell)) return undefined;
		const schema: PlacedNodeSchema = { id: this.nextNodeId++, kind, cell, rotation, config };
		const node = createNode(schema);
		this.nodes.set(node.id, node);
		this.nodeList.push(node);
		this.occupancy.set(cellKey(cell), node);
		this.relinkAround(cell);
		this.orderDirty = true;
		return node;
	}

	public remove(id: number): boolean {
		const node = this.nodes.get(id);
		if (node === undefined) return false;
		this.nodes.delete(id);
		this.occupancy.delete(cellKey(node.cell));
		const index = this.nodeList.indexOf(node);
		if (index >= 0) this.nodeList.remove(index);
		this.relinkAround(node.cell);
		this.orderDirty = true;
		return true;
	}

	public getNodeAt(cell: GridCell): FactoryNode | undefined {
		return this.occupancy.get(cellKey(cell));
	}

	/**
	 * Swap a node's config in place, preserving its id and cell (used by the
	 * splitter rule editor). Neighbours are relinked; ordering recomputed.
	 */
	public replaceConfig(id: number, config: NodeConfig): boolean {
		const old = this.nodes.get(id);
		if (old === undefined) return false;
		const schema: PlacedNodeSchema = { id: old.id, kind: old.kind, cell: old.cell, rotation: old.rotation, config };
		const replacement = createNode(schema);
		this.nodes.set(id, replacement);
		const index = this.nodeList.indexOf(old);
		if (index >= 0) this.nodeList[index] = replacement;
		this.occupancy.set(cellKey(old.cell), replacement);
		this.relinkAround(old.cell);
		this.orderDirty = true;
		return true;
	}

	/** Current id counter — part of the serialized schema and of test state hashes. */
	public getSchemaNextId(): number {
		return this.nextNodeId;
	}

	public getNodes(): ReadonlyArray<FactoryNode> {
		return this.nodeList;
	}

	// ── Connection resolution ───────────────────────────────────────────────

	/**
	 * A link exists from node A's output port to neighbour B iff B occupies the
	 * adjacent cell in the port's world direction AND B exposes an input port
	 * on the facing side. Both checks are rotation-aware.
	 */
	private resolveLinks(node: FactoryNode): void {
		for (const side of node.getOutputSides()) {
			const travelDir = portToWorldDir(side, node.rotation);
			const target = this.getNodeAt(neighbor(node.cell, travelDir));
			if (target !== undefined && this.hasInputFacing(target, travelDir)) {
				node.setOutputLink(side, { target, travelDir });
			} else {
				node.setOutputLink(side, undefined);
			}
		}
	}

	private hasInputFacing(target: FactoryNode, travelDir: Direction): boolean {
		const entrySide = worldDirToPort(oppositeDir(travelDir), target.rotation);
		for (const s of target.getInputSides()) {
			if (s === entrySide) return true;
		}
		return false;
	}

	/** Re-resolve the changed cell's node (if any) and its four neighbours. */
	private relinkAround(cell: GridCell): void {
		const occupant = this.getNodeAt(cell);
		if (occupant !== undefined) this.resolveLinks(occupant);
		for (let dir = 0; dir < 4; dir++) {
			const adjacent = this.getNodeAt(neighbor(cell, dir as Direction));
			if (adjacent !== undefined) this.resolveLinks(adjacent);
		}
	}

	// ── Update ordering ─────────────────────────────────────────────────────

	/**
	 * Kahn's algorithm seeded with pure consumers (out-degree 0). Emitting a
	 * node "satisfies" its upstream producers; a producer is emitted once all
	 * of its outputs have been emitted. Nodes left over belong to cycles and
	 * are appended in id order — still deterministic, they merely compress one
	 * tick slower across the cycle's back-edge.
	 */
	private rebuildUpdateOrder(): void {
		const order = new Array<FactoryNode>();
		const outDegree = new Map<number, number>();
		const upstreamOf = new Map<number, Array<FactoryNode>>();
		const queue = new Array<FactoryNode>();

		for (const node of this.nodeList) {
			let degree = 0;
			for (const side of node.getOutputSides()) {
				const link = node.getOutputLink(side);
				if (link !== undefined) {
					degree++;
					let upstream = upstreamOf.get(link.target.id);
					if (upstream === undefined) {
						upstream = new Array<FactoryNode>();
						upstreamOf.set(link.target.id, upstream);
					}
					upstream.push(node);
				}
			}
			outDegree.set(node.id, degree);
			if (degree === 0) queue.push(node);
		}

		const emitted = new Set<number>();
		let head = 0;
		while (head < queue.size()) {
			const node = queue[head];
			head++;
			order.push(node);
			emitted.add(node.id);
			const upstream = upstreamOf.get(node.id);
			if (upstream !== undefined) {
				for (const producer of upstream) {
					const remaining = outDegree.get(producer.id)! - 1;
					outDegree.set(producer.id, remaining);
					if (remaining === 0) queue.push(producer);
				}
			}
		}

		// Cycle members, in stable insertion order.
		for (const node of this.nodeList) {
			if (!emitted.has(node.id)) order.push(node);
		}

		this.updateOrder = order;
		this.orderDirty = false;
	}

	public getUpdateOrder(): ReadonlyArray<FactoryNode> {
		if (this.orderDirty) this.rebuildUpdateOrder();
		return this.updateOrder;
	}

	// ── Persistence ─────────────────────────────────────────────────────────

	public serialize(): FactoryGridSchema {
		const out = new Array<PlacedNodeSchema>();
		for (const node of this.nodeList) {
			out.push(node.schema);
		}
		return { nodes: out, nextNodeId: this.nextNodeId };
	}
}
