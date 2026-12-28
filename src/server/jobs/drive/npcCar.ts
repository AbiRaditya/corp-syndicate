/** A car somebody else drives, or nobody. The server only says where it goes; every screen draws the way there. */

import { Shape } from "server/jobs/drive/car";
import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { distance } from "shared/carry/carryRules";
import { Spot } from "shared/world/districtLayout";

export class NpcCar {
	private readonly model: Model;
	private at: Spot;
	private block: BasePart | undefined;

	constructor(
		private readonly scene: Scene,
		level: Instance,
		shape: Shape,
		at: Spot,
		ahead: Spot,
		lamp?: Color3,
	) {
		const place = scene.place(at);
		this.at = at;
		this.model = shape(CFrame.lookAt(place, place.add(new Vector3(0, 0, -1))));
		if (lamp !== undefined) {
			const top = box(
				"CarLamp",
				new Vector3(2.6, 0.6, 0.8),
				place.add(new Vector3(0, 5.4, 0)),
				{ color: lamp, material: Enum.Material.Neon },
				this.model,
			);
			const light = new Instance("PointLight");
			light.Color = lamp;
			light.Range = 24;
			light.Parent = top;
		}
		// Moved by its middle on the ground, nose first.
		const middle = box("Middle", Vector3.one, new CFrame(place), { color: new Color3() }, this.model);
		middle.Transparency = 1;
		this.model.PrimaryPart = middle;
		this.model.Parent = level;
		this.put(at, ahead);
	}

	public where(): Spot {
		this.at = this.scene.whereIs(this.model) ?? this.at;
		return this.at;
	}

	/** While it stands still nobody drives through it. A long one also blocks what is beside it. */
	public stand(size = new Vector3(5.4, 5, 11)): void {
		this.block?.Destroy();
		const frame = this.model.GetPivot().mul(new CFrame(0, size.Y / 2, 0));
		this.block = box("CarBlock", size, frame, { color: new Color3() }, this.model.Parent);
		this.block.Transparency = 1;
		this.block.CanCollide = true;
	}

	public put(at: Spot, ahead: Spot): void {
		this.leave();
		this.at = at;
		const place = this.scene.place(at);
		this.model.PivotTo(CFrame.lookAt(place, place.add(new Vector3(ahead.x, 0, ahead.z))));
	}

	private leave(): void {
		this.scene.halt(this.model);
		this.block?.Destroy();
		this.block = undefined;
	}

	public go(spots: ReadonlyArray<Spot>, speed: number, arrived?: () => void): void {
		const last = spots[spots.size() - 1];
		// Two points on top of each other have no direction.
		const points = spots.filter((spot, index) => index === 0 || distance(spot, spots[index - 1]) > 0.5);
		if (points.size() < 2) {
			arrived?.();
			return;
		}
		this.leave();
		this.scene.send(
			this.model,
			points.map(({ x, z }) => new Vector3(x, 0, z)),
			speed,
			{
				arrived: () => {
					this.at = last;
					arrived?.();
				},
			},
		);
	}
}
