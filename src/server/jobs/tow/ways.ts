/** The two ways out of the yard for a car: a gate that breaks, and a shutter somebody has to wind up. */

import { DriveCar } from "server/jobs/drive/car";
import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { drawnSize, hasModel, wear } from "server/world/Kit";
import { Glide } from "shared/glide";
import { BREAKS_GATE, GIVES_AFTER } from "shared/jobs/tow";
import { GATE, SHUTTER, SHUTTER_TOP, WINCH } from "shared/places/towyard";
import { RemoteName } from "shared/remotes";

const M = Enum.Material;
const PLANK = Color3.fromRGB(122, 88, 56);
const STEEL = Color3.fromRGB(150, 156, 164);
const HAZARD = Color3.fromRGB(224, 166, 44);
const GATE_HIGH = 12;
const RISES = 9;
/** It gives before the bumper is there, so that nobody bounces off. */
const GIVES = 9;
const PLANKS = 5;
/** From the post to the middle. The other leaf is the same one, turned round. */
const PLANK_IDS = [
	"tow/gate plank 1",
	"tow/gate plank 2",
	"tow/gate plank 3",
	"tow/gate plank 4",
	"tow/gate plank 5",
] as const;

export class WaysOut {
	public broken = false;
	public wound = false;
	private readonly leaves = new Array<Part>();
	private readonly shutter: Part;
	private height = 0;
	/** Seconds somebody has stood with their bumper against the gate. */
	private leaned = 0;

	constructor(
		private readonly scene: Scene,
		level: Instance,
		private readonly car: DriveCar,
		private readonly crashed: () => void,
	) {
		const wide = (GATE.x1 - GATE.x0) / (PLANKS * 2);
		for (let i = 0; i < PLANKS * 2; i++) {
			const at = scene.place({ x: GATE.x0 + (i + 0.5) * wide, z: (GATE.z0 + GATE.z1) / 2 }, GATE_HIGH / 2);
			const size = new Vector3(wide - 0.15, GATE_HIGH, 0.7);
			const leaf = box("YardGate", size, at, { color: PLANK, material: M.WoodPlanks, solid: true }, level);
			const plank = PLANK_IDS[i < PLANKS ? i : PLANKS * 2 - 1 - i];
			const turn = CFrame.Angles(0, i < PLANKS ? 0 : math.pi, 0);
			if (wear(plank, drawnSize(plank) ?? size, leaf, turn) !== undefined) leaf.Transparency = 1;
			this.leaves.push(leaf);
		}
		this.shutter = box(
			"YardShutter",
			new Vector3(0.8, SHUTTER_TOP, SHUTTER.z1 - SHUTTER.z0),
			scene.place({ x: (SHUTTER.x0 + SHUTTER.x1) / 2, z: (SHUTTER.z0 + SHUTTER.z1) / 2 }, SHUTTER_TOP / 2),
			{ color: STEEL, material: M.CorrodedMetal, solid: true },
			level,
		);
		const made = wear("tow/shutter", this.shutter.Size, this.shutter);
		if (made !== undefined) this.shutter.Transparency = 1;
		if (hasModel("tow/winch")) return;
		box(
			"Winch",
			new Vector3(1.6, 3.4, 2.4),
			scene.place({ x: WINCH.x + 3, z: WINCH.z }, 1.7),
			{ color: HAZARD },
			level,
		);
	}

	public wind(): void {
		this.wound = true;
	}

	public frame(seconds: number): void {
		if (this.wound && this.height < SHUTTER_TOP) {
			this.height = math.min(SHUTTER_TOP, this.height + RISES * seconds);
			const middle = { x: (SHUTTER.x0 + SHUTTER.x1) / 2, z: (SHUTTER.z0 + SHUTTER.z1) / 2 };
			// By its frame: what is welded to it only comes along that way.
			this.shutter.CFrame = new CFrame(this.scene.place(middle, this.height + SHUTTER_TOP / 2));
			this.shutter.CanCollide = this.height < 7;
		}
		const { car } = this;
		if (this.broken || !car.isDriven()) return;
		const { x, z } = car.where();
		if (x < GATE.x0 || x > GATE.x1 || z > GATE.z1 || z < GATE.z0 - GIVES) {
			this.leaned = 0;
			return;
		}
		this.leaned += seconds;
		if (math.abs(car.speed()) >= BREAKS_GATE || this.leaned > GIVES_AFTER) this.smash();
	}

	/** Every plank flies its own way. Worked out once, and drawn by the driver's own screen. */
	private smash(): void {
		this.broken = true;
		const { scene } = this;
		const glides = this.leaves.map((thing, index): Glide => {
			const from = thing.CFrame;
			const out = ((index * 7) % 10) - 4.5;
			const rest = scene.place(
				{ x: GATE.x0 + index * 2.4 + out * 0.6, z: GATE.z1 + 4 + ((index * 3) % 7) * 1.6 },
				0.4,
			);
			const to = new CFrame(rest).mul(CFrame.Angles(math.pi / 2, 0, index * 1.1));
			const middle = from
				.Lerp(to, 0.45)
				.add(new Vector3(0, 5 + (index % 3) * 2, 0))
				.mul(CFrame.Angles(1.2, index, 0.7));
			thing.CanCollide = false;
			thing.CanQuery = false;
			thing.CFrame = to;
			return { thing, after: 0, seconds: 0.7 + (index % 4) * 0.12, way: [from, middle, to], slows: false };
		});
		scene.on.remotes.get(RemoteName.Glide)!.FireClient(scene.family.player, glides);
		this.crashed();
	}
}
