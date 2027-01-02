/** The family's car on Foundry Street. A driver can bring it into the dock yard, and in the end it takes everybody home. */

import { makeRoom } from "server/jobs/room";
import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { drawCar } from "server/world/Dressing";
import { isUp } from "shared/combat/combatRules";
import { DRIVES_IN, SECOND_BOOT } from "shared/jobs/payroll";
import { CAR_BOOT } from "shared/places/steelworks";
import { Spot } from "shared/world/districtLayout";

const PAINT = Color3.fromRGB(96, 34, 40);
const ON_THE_ROAD = 0.05;
const SPEED = 15;
/** Past the works and into the tunnel. */
const AWAY: ReadonlyArray<Vector3> = [new Vector3(30, ON_THE_ROAD, -16), new Vector3(140, ON_THE_ROAD, -16)];
const AWAY_SPEED = 24;
/** Nobody can be seen in the coal yard meanwhile. */
const INSIDE: Spot = { x: -104, z: -80 };
/** Halfway down the street, where they are filmed from. */
const FILMED: Spot = { x: 84, z: -16 };

export class Getaway {
	/** Where the case and the wounded go, and where the Boss gets in. */
	public boot = CAR_BOOT;
	public readonly model: Model;
	/** On its way to the dock, or there already. */
	private moves = false;

	constructor(
		private readonly scene: Scene,
		private readonly level: Instance,
	) {
		const at = scene.place(DRIVES_IN[0], ON_THE_ROAD);
		const car = drawCar(CFrame.lookAt(at, at.sub(Vector3.xAxis)), PAINT);
		// It is drawn with its nose behind it, and drives the other way.
		car.WorldPivot = CFrame.lookAt(at, at.add(Vector3.xAxis));
		car.Parent = level;
		this.model = car;
	}

	public hasMoved(): boolean {
		return this.moves;
	}

	/** Turns what counts as ahead, so that it goes the other way round. */
	private shift(): void {
		this.model.WorldPivot = this.model.WorldPivot.mul(CFrame.Angles(0, math.pi, 0));
	}

	/** In reverse through the dock gate. */
	public bringRound(arrived: () => void): void {
		if (this.moves) return;
		this.moves = true;
		const { scene } = this;
		const found = this.level.FindFirstChild("Car");
		const solid = found?.IsA("BasePart") === true ? found : undefined;
		if (solid !== undefined) solid.CanCollide = false;
		this.shift();
		const way = DRIVES_IN.map(({ x, z }) => new Vector3(x, ON_THE_ROAD, z));
		scene.send(this.model, way, SPEED, {
			arrived: () => {
				if (solid !== undefined) {
					const stop = scene.place(DRIVES_IN[DRIVES_IN.size() - 1], solid.Size.Y / 2);
					solid.CFrame = new CFrame(stop).mul(CFrame.Angles(0, math.pi / 2, 0));
					makeRoom(scene.on.fighters, solid.CFrame, solid.Size, [solid, this.model]);
					solid.CanCollide = true;
				}
				this.boot = SECOND_BOOT;
				arrived();
			},
		});
	}

	/** Everybody is in it, and out of sight. Returns where to film it from. */
	public leave(people: ReadonlyArray<Body>): CFrame {
		const { fighters } = this.scene.on;
		for (const { fighter, setup } of people) if (isUp(fighter)) fighters.place(setup.id, this.scene.world(INSIDE));
		if (this.moves) this.shift();
		this.scene.send(this.model, AWAY, AWAY_SPEED);
		const street = this.scene.place(FILMED);
		return CFrame.lookAt(street, street.add(Vector3.xAxis));
	}
}
