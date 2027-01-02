/** A car or a truck that somebody else drives in a raid: along its way, parked, and off again. */

import { Shape } from "server/jobs/drive/car";
import { makeRoom } from "server/jobs/room";
import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { DRAWN_OVER } from "shared/sim/sight";
import { Spot } from "shared/world/districtLayout";

const SOLID = new Vector3(6, 6, 13);

export class Ride {
	private readonly model: Model;
	private solid: Part | undefined;

	constructor(
		private readonly scene: Scene,
		private readonly level: Instance,
		at: Spot,
		ahead: Spot,
		shape: Shape,
	) {
		const here = scene.place(at);
		const frame = CFrame.lookAt(here, here.add(new Vector3(ahead.x, 0, ahead.z)));
		this.model = shape(frame);
		// Whatever way it was drawn, from here on it goes where it points.
		this.model.WorldPivot = frame;
		this.model.Parent = level;
	}

	public drive(way: ReadonlyArray<Spot>, speed: number, arrived: () => void): void {
		this.solid?.Destroy();
		this.scene.send(
			this.model,
			way.map(({ x, z }) => new Vector3(x, 0, z)),
			speed,
			{ arrived },
		);
	}

	/** The same with its nose the other way. */
	public backOut(way: ReadonlyArray<Spot>, speed: number, arrived: () => void): void {
		this.model.WorldPivot = this.model.WorldPivot.mul(CFrame.Angles(0, math.pi, 0));
		this.drive(way, speed, arrived);
	}

	/** Parked: nobody walks through it. */
	public stand(): void {
		const middle = this.model.GetPivot().mul(new CFrame(0, SOLID.Y / 2, 0));
		makeRoom(this.scene.on.fighters, middle, SOLID, [this.model]);
		this.solid = box("RideSolid", SOLID, middle, { color: new Color3(), solid: true }, this.level);
		this.solid.Transparency = 1;
		this.solid.AddTag(DRAWN_OVER);
	}

	public whereIs(): Spot | undefined {
		return this.scene.whereIs(this.model);
	}

	public leave(): void {
		this.solid?.Destroy();
		this.model.Destroy();
	}
}
