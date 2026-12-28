/** What every version of Paid in Full shares: Paper Row, Sal at his hatch, and the two frames in his window. */

import { buildPlace } from "server/jobs/bell/build";
import { StoryJob } from "server/jobs/bell/story";
import { Actor, Look } from "server/jobs/tuesday/actor";
import { REACH_OUT, UPRIGHT } from "server/jobs/tuesday/poses";
import { box } from "server/world/JobProps";
import {
	HATCH,
	INWARD,
	PAPER_BLOCKS,
	PAPER_GIVE_UP,
	PAPER_PAINTS,
	PAPER_TRIM,
	PAPER_UNSEEN,
	SAL_SPOT,
	SHOP_Z,
} from "shared/jobs/paperLayout";
import { Half, HALVES } from "shared/jobs/pressRules";
import { Spot } from "shared/world/districtLayout";

const NEON = Enum.Material.Neon;
export const HALF_COLORS: Record<Half, Color3> = {
	left: Color3.fromRGB(236, 158, 52),
	right: Color3.fromRGB(60, 190, 178),
};
export const DARK = Color3.fromRGB(62, 60, 66);
export const IVORY = Color3.fromRGB(232, 224, 204);
export const IRON = Color3.fromRGB(58, 60, 66);
export const RED = Color3.fromRGB(255, 62, 58);
export const SOUTH = new Vector3(0, 0, 1);
const PAPER = Color3.fromRGB(246, 238, 214);
const INK = Color3.fromRGB(96, 88, 80);
const SAL_LOOK: Look = {
	name: "Sal",
	jacket: Color3.fromRGB(120, 168, 160),
	hat: Color3.fromRGB(240, 236, 224),
	pockets: false,
};

export abstract class PaperJob extends StoryJob {
	public readonly facing: Spot = INWARD;
	protected sal!: Actor;
	private readonly frames = new Map<Half, Part>();

	protected abstract furnish(level: Instance): void;

	public build(): Instance {
		const { scene } = this;
		this.level = buildPlace(
			{ name: "PaperRow", blocks: PAPER_BLOCKS, trim: PAPER_TRIM, paints: PAPER_PAINTS, unseen: PAPER_UNSEEN },
			scene.placement,
		);
		this.sal = this.add(SAL_LOOK, SAL_SPOT, { x: 0, z: 1 });
		for (const half of HALVES) {
			const at = scene.place({ x: half === "left" ? -12 : 12, z: SHOP_Z + 0.4 }, 7.4);
			const color = HALF_COLORS[half];
			box("PageFrame", new Vector3(6.2, 7.2, 0.4), at, { color }, this.level);
			const inside = at.add(new Vector3(0, 0, 0.2));
			this.frames.set(half, box("PageSpace", new Vector3(5.4, 6.4, 0.2), inside, { color: DARK }, this.level));
		}
		this.furnish(this.level);
		return this.level;
	}

	/** Sal hangs it in his window, where everybody can read it. */
	protected hangUp(half: Half): void {
		const space = this.frames.get(half)!;
		space.Color = PAPER;
		space.Material = NEON;
		for (let i = 0; i < 4; i++) {
			const at = space.Position.add(new Vector3(0, 2.2 - i * 1.4, 0.15));
			box(
				"PageLine",
				new Vector3(i === 0 ? 4.4 : 3.6, i === 0 ? 0.8 : 0.35, 0.1),
				at,
				{ color: INK },
				this.level,
			);
		}
		this.sal.act(REACH_OUT);
		this.later(1.5, () => this.sal.act(UPRIGHT));
	}

	/** At the back door until the job is done, and then with Sal. */
	public exit(): Spot {
		return this.units() > 0 ? HATCH : PAPER_GIVE_UP;
	}
}
