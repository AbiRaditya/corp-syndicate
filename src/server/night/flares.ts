/** Two signal flares. Fired from anywhere, they go up over the far end, and everybody who suspects nothing looks there. */

import { Scene } from "server/jobs/scene";
import { Chore } from "server/services/HandsService";
import { Watch } from "server/watch/Watch";
import { box } from "server/world/JobProps";
import { Spot } from "shared/world/districtLayout";

const BURNS = 11;
const HIGH = 46;
const RISES = 40;
const RED = Color3.fromRGB(255, 86, 60);
const LINES = ["Would you look at that.", "Is it somebody's birthday?", "Red sky at night. That's what Ma said."];

export class Flares {
	private left = 2;

	constructor(
		private readonly scene: Scene,
		private readonly level: Instance,
		private readonly watch: Watch,
		private readonly over: Spot,
	) {}

	public chore(): Chore | undefined {
		if (this.left === 0 || this.watch.isLoud()) return undefined;
		const label = this.left === 2 ? "Fire a flare (2)" : "Fire the last flare";
		return { key: "flare", label, seconds: 0.7, done: () => this.fire() };
	}

	private fire(): void {
		this.left -= 1;
		const { level, over, scene, watch } = this;
		const flare = new Instance("Model");
		const spark = box(
			"Flare",
			Vector3.one.mul(1.6),
			new CFrame(scene.place(over)),
			{ color: RED, material: Enum.Material.Neon },
			flare,
		);
		const light = new Instance("PointLight");
		light.Color = RED;
		light.Range = 60;
		light.Brightness = 6;
		light.Parent = spark;
		flare.PrimaryPart = spark;
		flare.Parent = level;
		const foot = new Vector3(over.x, 2, over.z);
		scene.send(flare, [foot, foot.add(new Vector3(0, HIGH, 0))], RISES);
		scene.say("The sky over there", "Fffffff... POP.");
		watch.dazzle({ ...over, y: 0 }, BURNS, LINES);
		task.delay(BURNS, () => flare.Destroy());
	}
}
