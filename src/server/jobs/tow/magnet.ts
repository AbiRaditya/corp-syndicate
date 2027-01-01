/** The magnet crane. It lifts the wreck off Rosa's car, and somebody has to decide where that goes. */

import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { drawCar } from "server/world/Dressing";
import { CRANE, CRANE_TOP, SOFTLY, YARD_TRUCK } from "shared/places/towyard";
import { Spot } from "shared/world/districtLayout";

const M = Enum.Material;
const IRON = Color3.fromRGB(58, 60, 66);
const HAZARD = Color3.fromRGB(224, 166, 44);
const WRECK = Color3.fromRGB(120, 76, 52);
const RESTS = 17;
const CARRIES = 15;
const SPEED = 15;
/** On a car's roof, and how far its own floor is below the magnet. */
const ROOF = 5;
const UNDER = 5.4;

export type Where = "softly" | "truck";
export const WHERE: Record<Where, Spot> = { softly: SOFTLY, truck: YARD_TRUCK };

export class Magnet {
	private readonly head = new Instance("Model");
	private readonly boom: Part;
	private readonly cable: Part;
	private readonly wreck: Model;
	private busy = false;
	public lifted = false;

	constructor(
		private readonly scene: Scene,
		level: Instance,
		private readonly over: Spot,
		way: Spot,
	) {
		const tower = box(
			"CraneTower",
			new Vector3(3, CRANE_TOP - 8, 3),
			scene.place(CRANE, 8 + (CRANE_TOP - 8) / 2),
			{ color: HAZARD, material: M.Metal },
			level,
		);
		tower.CanCollide = true;
		this.boom = box(
			"CraneBoom",
			Vector3.one,
			scene.place(CRANE, CRANE_TOP),
			{ color: HAZARD, material: M.Metal },
			level,
		);
		this.cable = box(
			"CraneCable",
			Vector3.one,
			scene.place(CRANE, CRANE_TOP),
			{ color: IRON, material: M.Metal },
			level,
		);
		const disc = box(
			"CraneMagnet",
			new Vector3(1.6, 6, 6),
			new CFrame().mul(CFrame.Angles(0, 0, math.pi / 2)),
			{ color: IRON, material: M.Metal },
			this.head,
		);
		disc.Shape = Enum.PartType.Cylinder;
		this.head.Name = "Magnet";
		this.head.WorldPivot = new CFrame();
		this.head.PivotTo(new CFrame(scene.place({ x: CRANE.x, z: CRANE.z - 16 }, RESTS)));
		this.head.Parent = level;
		const at = scene.place(over, ROOF);
		this.wreck = drawCar(
			CFrame.lookAt(at, at.add(new Vector3(way.x, 0, way.z))).mul(CFrame.Angles(0, 0.35, 0.05)),
			WRECK,
		);
		this.wreck.Name = "Wreck";
		this.wreck.WorldPivot = new CFrame(at);
		this.wreck.Parent = level;
		this.reach();
	}

	public isBusy(): boolean {
		return this.busy;
	}

	/** The boom and the cable follow the magnet, wherever that is. */
	public reach(): void {
		const head = this.head.GetPivot().Position;
		const top = this.scene.place(CRANE, CRANE_TOP);
		const tip = new Vector3(head.X, CRANE_TOP, head.Z);
		const long = math.max(1, tip.sub(top).Magnitude);
		this.boom.Size = new Vector3(1.6, 1.6, long);
		this.boom.CFrame = CFrame.lookAt(top.add(tip).div(2), tip.add(new Vector3(0, 0, 0.01)));
		this.cable.Size = new Vector3(0.3, CRANE_TOP - head.Y, 0.3);
		this.cable.Position = new Vector3(head.X, (CRANE_TOP + head.Y) / 2, head.Z);
	}

	/** Over there, down, up again with the wreck, and off to where it goes. */
	public lift(where: Where, grabbed: () => void, landed: () => void): void {
		if (this.busy || this.lifted) return;
		this.busy = true;
		const { scene, over, head, wreck } = this;
		const { originX, originZ } = scene.placement;
		const here = head.GetPivot().Position.sub(new Vector3(originX, 0, originZ));
		const to = WHERE[where];
		const high = (spot: Spot) => new Vector3(spot.x, CARRIES + 2, spot.z);
		const grips = new Vector3(over.x, ROOF + UNDER, over.z);
		// Let go from high up, it comes down all by itself.
		const down = where === "softly" ? UNDER + 0.2 : CARRIES;
		scene.send(head, [here, high(over), grips], SPEED, {
			arrived: () => {
				this.lifted = true;
				grabbed();
				const way = [grips, high(over), high(to), new Vector3(to.x, down, to.z)];
				const below = way.map((point) => point.sub(new Vector3(0, UNDER, 0)));
				scene.send(head, way, SPEED);
				scene.send(wreck, below, SPEED, {
					arrived: () => {
						const falls = where === "truck" ? down - UNDER : 0;
						if (falls < 1) this.rest(landed);
						else {
							const from = below[below.size() - 1];
							scene.send(wreck, [from, new Vector3(to.x, ROOF + 1, to.z)], 42, {
								arrived: () => this.rest(landed),
							});
						}
					},
				});
			},
		});
	}

	private rest(landed: () => void): void {
		this.busy = false;
		for (const part of this.wreck.GetDescendants()) if (part.IsA("BasePart")) part.CanCollide = true;
		landed();
	}
}
