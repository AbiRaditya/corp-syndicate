/** What closes Hale's yard: a gate of planks that breaks once and for all, and a shutter that goes up once and stays there. */

import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { drawnSize, hasModel, wear } from "server/world/Kit";
import { Glide } from "shared/glide";
import { GATE, SHUTTER, SHUTTER_TOP, WINCH } from "shared/places/towyard";
import { RemoteName } from "shared/remotes";
import { DRAWN_OVER } from "shared/sim/sight";

const M = Enum.Material;
const PLANK = Color3.fromRGB(122, 88, 56);
const STEEL = Color3.fromRGB(150, 156, 164);
const HAZARD = Color3.fromRGB(224, 166, 44);
const GATE_HIGH = 12;
const RISES = 9;
const PLANKS = 5;
/** From the post to the middle. The other leaf is the same one, turned round. */
const PLANK_IDS = [
	"tow/gate plank 1",
	"tow/gate plank 2",
	"tow/gate plank 3",
	"tow/gate plank 4",
	"tow/gate plank 5",
] as const;

export class YardGate {
	public broken = false;
	private readonly leaves = new Array<Part>();

	constructor(
		private readonly scene: Scene,
		level: Instance,
	) {
		const wide = (GATE.x1 - GATE.x0) / (PLANKS * 2);
		for (let i = 0; i < PLANKS * 2; i++) {
			const at = scene.place({ x: GATE.x0 + (i + 0.5) * wide, z: (GATE.z0 + GATE.z1) / 2 }, GATE_HIGH / 2);
			const size = new Vector3(wide - 0.15, GATE_HIGH, 0.7);
			const leaf = box("YardGate", size, at, { color: PLANK, material: M.WoodPlanks, solid: true }, level);
			const plank = PLANK_IDS[i < PLANKS ? i : PLANKS * 2 - 1 - i];
			const turn = CFrame.Angles(0, i < PLANKS ? 0 : math.pi, 0);
			if (wear(plank, drawnSize(plank) ?? size, leaf, turn) !== undefined) {
				leaf.Transparency = 1;
				leaf.AddTag(DRAWN_OVER);
			}
			this.leaves.push(leaf);
		}
	}

	/** Every plank flies its own way, out into the street or `inwards`. Worked out once, and drawn by each screen. */
	public smash(inwards = false): void {
		if (this.broken) return;
		this.broken = true;
		const { scene } = this;
		const way = inwards ? -1 : 1;
		const from0 = inwards ? GATE.z0 : GATE.z1;
		const glides = this.leaves.map((thing, index): Glide => {
			const from = thing.CFrame;
			const out = ((index * 7) % 10) - 4.5;
			const rest = scene.place(
				{ x: GATE.x0 + index * 2.4 + out * 0.6, z: from0 + way * (4 + ((index * 3) % 7) * 1.6) },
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
	}
}

export class YardShutter {
	public wound = false;
	private readonly leaf: Part;
	private height = 0;

	constructor(
		private readonly scene: Scene,
		level: Instance,
	) {
		this.leaf = box(
			"YardShutter",
			new Vector3(0.8, SHUTTER_TOP, SHUTTER.z1 - SHUTTER.z0),
			scene.place({ x: (SHUTTER.x0 + SHUTTER.x1) / 2, z: (SHUTTER.z0 + SHUTTER.z1) / 2 }, SHUTTER_TOP / 2),
			{ color: STEEL, material: M.CorrodedMetal, solid: true },
			level,
		);
		const made = wear("tow/shutter", this.leaf.Size, this.leaf);
		if (made !== undefined) {
			this.leaf.Transparency = 1;
			this.leaf.AddTag(DRAWN_OVER);
		}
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
		if (!this.wound || this.height >= SHUTTER_TOP) return;
		this.height = math.min(SHUTTER_TOP, this.height + RISES * seconds);
		const middle = { x: (SHUTTER.x0 + SHUTTER.x1) / 2, z: (SHUTTER.z0 + SHUTTER.z1) / 2 };
		// By its frame: what is welded to it only comes along that way.
		this.leaf.CFrame = new CFrame(this.scene.place(middle, this.height + SHUTTER_TOP / 2));
		this.leaf.CanCollide = this.height < 7;
	}
}
