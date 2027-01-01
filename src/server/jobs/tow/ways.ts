/** The two ways out of the yard for a car: a gate that breaks, and a shutter somebody has to wind up. */

import { DriveCar } from "server/jobs/drive/car";
import { Scene } from "server/jobs/scene";
import { YardGate, YardShutter } from "server/jobs/tow/doors";
import { BREAKS_GATE, GIVES_AFTER } from "shared/jobs/tow";
import { GATE } from "shared/places/towyard";

/** It gives before the bumper is there, so that nobody bounces off. */
const GIVES = 9;

export class WaysOut {
	private readonly gate: YardGate;
	private readonly shutter: YardShutter;
	/** Seconds somebody has stood with their bumper against the gate. */
	private leaned = 0;

	constructor(
		scene: Scene,
		level: Instance,
		private readonly car: DriveCar,
		private readonly crashed: () => void,
	) {
		this.gate = new YardGate(scene, level);
		this.shutter = new YardShutter(scene, level);
	}

	public isBroken(): boolean {
		return this.gate.broken;
	}

	public isWound(): boolean {
		return this.shutter.wound;
	}

	public wind(): void {
		this.shutter.wind();
	}

	public frame(seconds: number): void {
		this.shutter.frame(seconds);
		const { car } = this;
		if (this.gate.broken || !car.isDriven()) return;
		const { x, z } = car.where();
		if (x < GATE.x0 || x > GATE.x1 || z > GATE.z1 || z < GATE.z0 - GIVES) {
			this.leaned = 0;
			return;
		}
		this.leaned += seconds;
		if (math.abs(car.speed()) < BREAKS_GATE && this.leaned <= GIVES_AFTER) return;
		this.gate.smash();
		this.crashed();
	}
}
