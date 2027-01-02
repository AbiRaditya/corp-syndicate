/** The car that Nico had parked where nobody would look: on the lift. It goes up and down with it. */

import { CarLift } from "server/jobs/cross/carLift";
import { makeRoom } from "server/jobs/room";
import { Scene } from "server/jobs/scene";
import { drawCar } from "server/world/Dressing";
import { box } from "server/world/JobProps";
import { High } from "shared/places/place";
import { LIFT_MIDDLE } from "shared/places/garage";

const PAINT = Color3.fromRGB(150, 128, 70);
const SOLID = new Vector3(11.4, 5, 5.4);

export class LiftCar {
	private readonly car: Model;
	private readonly solid: Part;
	private height: number;

	constructor(
		private readonly scene: Scene,
		level: Instance,
		private readonly lift: CarLift,
	) {
		this.height = lift.floor();
		const at = scene.place(LIFT_MIDDLE, this.height);
		this.car = drawCar(CFrame.lookAt(at, at.add(Vector3.xAxis)), PAINT);
		this.car.WorldPivot = new CFrame(at);
		this.car.Parent = level;
		this.solid = box(
			"LiftCar",
			SOLID,
			at.add(new Vector3(0, SOLID.Y / 2, 0)),
			{ color: PAINT, solid: true },
			level,
		);
		this.solid.Transparency = 1;
	}

	public where(): High {
		return { ...LIFT_MIDDLE, y: this.height };
	}

	/** Every frame. */
	public frame(): void {
		const height = this.lift.floor();
		if (height === this.height) return;
		this.height = height;
		const at = this.scene.place(LIFT_MIDDLE, height);
		const solid = new CFrame(at.add(new Vector3(0, SOLID.Y / 2, 0)));
		// Somebody may have run in below at the last moment.
		if (height === 0) makeRoom(this.scene.on.fighters, solid, SOLID, [this.solid, this.car]);
		this.car.PivotTo(new CFrame(at));
		this.solid.CFrame = solid;
	}
}
