/**
 * BarrierWall: cheap high-HP obstacle. No inputs/outputs; exists to shape
 * attacker pathing (destructible cost in A*).
 */

import { MachineState, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const NO_SIDES: ReadonlyArray<PortSide> = [];

export class BarrierWall extends FactoryNode {
	public getInputSides(): ReadonlyArray<PortSide> {
		return NO_SIDES;
	}

	public getOutputSides(): ReadonlyArray<PortSide> {
		return NO_SIDES;
	}

	public canAccept(): boolean {
		return false;
	}

	public accept(): void {}

	public tick(): void {
		this.state = MachineState.Idle;
	}
}
