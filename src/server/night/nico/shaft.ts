/** The lift on the ground floor is behind a shutter that nobody has a key for. A tow truck does not need one. */

import { Scene } from "server/jobs/scene";
import { towTruck } from "server/jobs/tow/truck";
import { Ride } from "server/night/ride";
import { box } from "server/world/JobProps";
import { Glide } from "shared/glide";
import { SHAFT, SHAFT_TOP, TRUCK_COMES, TRUCK_GOES } from "shared/night/places/nico";
import { RemoteName } from "shared/remotes";

const M = Enum.Material;
const STEEL = Color3.fromRGB(126, 132, 140);
const CAGE = Color3.fromRGB(84, 88, 96);
const CHAIN = Color3.fromRGB(70, 72, 80);
const TRUCK = Color3.fromRGB(206, 158, 54);
const COMES_AT = 26;
const PULLS_AT = 20;
const HOOKS_SECONDS = 1.3;
/** From the middle of the truck to its bumper. */
const BUMPER = 7;

export class Shaft {
	public open = false;
	public coming = false;
	private readonly shutter: Part;

	constructor(
		private readonly scene: Scene,
		private readonly level: Instance,
	) {
		const { x0, x1, z0, z1 } = SHAFT;
		const middle = scene.place({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, SHAFT_TOP / 2);
		const look = { color: STEEL, material: M.CorrodedMetal, solid: true };
		this.shutter = box("ShaftShutter", new Vector3(x1 - x0, SHAFT_TOP, z1 - z0), middle, look, level);
		for (const part of level.GetChildren()) {
			if (!part.IsA("BasePart") || part.Name !== "ShaftCage") continue;
			part.Color = CAGE;
			part.Material = M.CorrodedMetal;
		}
	}

	/** In it comes, hooks on, and backs out with the shutter. `pulled` is when nobody can have missed it. */
	public whistle(pulled: () => void): void {
		if (this.coming) return;
		this.coming = true;
		const { level, scene } = this;
		const truck = new Ride(scene, level, TRUCK_COMES[0], { x: 1, z: 0 }, towTruck(TRUCK));
		truck.drive(TRUCK_COMES, COMES_AT, () => {
			const stop = TRUCK_COMES[TRUCK_COMES.size() - 1];
			const [from, to] = [
				scene.place({ x: stop.x, z: stop.z - BUMPER }, 2),
				scene.place({ x: 0, z: SHAFT.z1 }, 4),
			];
			const length = to.sub(from).Magnitude;
			const frame = CFrame.lookAt(from.add(to).div(2), to);
			const chain = box(
				"Chain",
				new Vector3(0.35, 0.35, length),
				frame,
				{ color: CHAIN, material: M.Metal },
				level,
			);
			task.delay(HOOKS_SECONDS, () => {
				if (scene.stage.closed) return;
				chain.Destroy();
				this.fly();
				pulled();
				truck.backOut(TRUCK_GOES, PULLS_AT, () => truck.stand());
			});
		});
	}

	/** Worked out once, and drawn by every screen. */
	private fly(): void {
		this.open = true;
		const { scene, shutter } = this;
		const from = shutter.CFrame;
		const to = new CFrame(scene.place({ x: 3, z: SHAFT.z1 + 10 }, 0.5)).mul(CFrame.Angles(math.pi / 2, 0, 0.3));
		const middle = from.Lerp(to, 0.5).add(new Vector3(0, 3, 0));
		shutter.CanCollide = false;
		shutter.CanQuery = false;
		shutter.CFrame = to;
		const glide: Glide = { thing: shutter, after: 0, seconds: 0.8, way: [from, middle, to], slows: false };
		scene.on.remotes.get(RemoteName.Glide)!.FireClient(scene.family.player, [glide]);
	}
}
