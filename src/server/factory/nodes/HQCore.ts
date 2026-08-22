/**
 * HQCore: the objective node. Holds the vault conceptually; raids end when
 * it falls. Accepts no items; its HP is tracked by the defense service.
 */

import { MachineState, PortSide } from "shared/types";
import { FactoryNode } from "./NodeBase";

const NO_SIDES: ReadonlyArray<PortSide> = [];

export class HQCore extends FactoryNode {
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

	/** Internal state for hashing. */
	public debugBuffers(): string {
		return "hq";
	}
}
