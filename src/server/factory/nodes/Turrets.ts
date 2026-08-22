/**
 * GunTurret / Mortar / ArcPylon — belt-fed defense turrets.
 *
 * Turrets starve exactly like assemblers (GDD §2.5): no ammo on the input
 * belt → yellow, silent. Firing decisions live in the combat sim; the node
 * only manages its ammo buffer and exposes `requestShot()` to the host.
 */

import { AMMO_ITEM_FOR } from "shared/economy";
import { ItemType, MachineState, PlacedNodeSchema, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const INPUT_SIDES: ReadonlyArray<PortSide> = [PortSide.Back, PortSide.Left, PortSide.Right];
const NO_SIDES: ReadonlyArray<PortSide> = [];

export abstract class TurretNode extends FactoryNode {
	public readonly ammoItem: ItemType;
	private ammo = 0;
	private readonly cap: number;

	constructor(schema: PlacedNodeSchema, cap: number) {
		super(schema);
		this.cap = cap;
		const mapped = AMMO_ITEM_FOR[schema.kind];
		this.ammoItem = (mapped ?? 19) as ItemType;
	}

	public getInputSides(): ReadonlyArray<PortSide> {
		return INPUT_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return NO_SIDES;
	}

	public canAccept(itemType: ItemType): boolean {
		return itemType === this.ammoItem && this.ammo < this.cap;
	}

	public accept(itemType: ItemType): void {
		if (itemType !== this.ammoItem) return;
		this.ammo = math.min(this.cap, this.ammo + 1);
	}

	public tick(): void {
		this.state = this.ammo > 0 ? MachineState.Processing : MachineState.Starved;
	}

	/** Combat host asks for one round; false when starved. */
	public requestShot(): boolean {
		if (this.ammo <= 0) return false;
		this.ammo--;
		return true;
	}

	public ammoCount(): number {
		return this.ammo;
	}

	public debugBuffers(): string {
		return `ammo${this.ammo}`;
	}
}

export class GunTurret extends TurretNode {
	constructor(schema: PlacedNodeSchema) {
		super(schema, 8);
	}
}

export class Mortar extends TurretNode {
	constructor(schema: PlacedNodeSchema) {
		super(schema, 4);
	}
}

export class ArcPylon extends TurretNode {
	constructor(schema: PlacedNodeSchema) {
		super(schema, 12);
	}
}
