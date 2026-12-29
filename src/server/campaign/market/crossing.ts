/** Scout the crossing: the clinic's van sets out again and again, and always ends up behind the same carts. */

import { CELIA, CELIA_JACKET, buildClinicVan } from "server/campaign/market/celia";
import { WatchScene } from "server/campaign/watch";
import { paintLine } from "server/campaign/chapterScene";
import { group } from "server/world/JobProps";
import { buildLunchCart } from "server/world/JobProps";
import { SCOUT_LOOKOUTS, SCOUT_SPOT, STUCK_AT, VAN_ROUND } from "shared/campaign/marketSquare";
import { Spot } from "shared/world/districtLayout";

const TRACKS = Color3.fromRGB(236, 182, 44);
const CART_SPEED = 9;
/** Ahead of the van at each stop: where the cart comes from, stands and leaves to. */
const CROSSING: ReadonlyArray<readonly [Spot, Spot, Spot]> = [
	[
		{ x: -56, z: -146 },
		{ x: -56, z: -138 },
		{ x: -56, z: -130 },
	],
	[
		{ x: -95, z: -124 },
		{ x: -87, z: -124 },
		{ x: -80, z: -124 },
	],
	[
		{ x: -95, z: -84 },
		{ x: -88, z: -84 },
		{ x: -80, z: -84 },
	],
];

export class CrossingScene extends WatchScene {
	public readonly start = SCOUT_SPOT;
	public readonly facing: Spot = { x: 0, z: -1 };
	protected readonly lookouts = SCOUT_LOOKOUTS;
	protected readonly route = VAN_ROUND;
	protected readonly telling = STUCK_AT;
	protected readonly speed = 14;
	protected readonly pause = 4.6;
	protected readonly mark = "Mark this crossing";

	public build(): Instance {
		return this.buildStreets([]);
	}

	protected buildMover(level: Instance): PVInstance {
		const van = buildClinicVan(this.scene, level);
		// The route runs along the ground, and the van's middle is higher up.
		const model = group("ScoutVan", [van], level);
		model.PrimaryPart = undefined;
		model.WorldPivot = van.CFrame.mul(new CFrame(0, -van.Size.Y / 2, 0));
		return model;
	}

	public begin(): void {
		super.begin();
		this.scene.keepCalm();
		this.scene.hire([{ name: CELIA, weapon: "fists", at: { x: -80, y: 0, z: -92 }, jacket: CELIA_JACKET }]);
		this.scene.say(
			"Clinic driver",
			"Three corners, and one of them always stops me. Tell me which, and I'll owe you.",
		);
	}

	protected show(stop: number): void {
		const { scene, level } = this;
		if (level === undefined) return;
		const [from, stands, away] = CROSSING[stop];
		const stuck = stop === this.telling;
		const flat = ({ x, z }: Spot) => new Vector3(x, 0, z);
		scene.say(CELIA, "Fweeet! Carts first!");
		for (const back of stuck ? [0, 4.6] : [0]) {
			const cart = buildLunchCart(scene.place(from), false, level);
			scene.send(cart, [flat(from), flat({ x: stands.x + back, z: stands.z })], CART_SPEED, {
				arrived: () => {
					if (stuck) {
						task.delay(this.pause, () => cart.Destroy());
						return;
					}
					task.delay(0.8, () =>
						scene.send(cart, [flat(stands), flat(away)], CART_SPEED, { arrived: () => cart.Destroy() }),
					);
				},
			});
		}
		if (stuck) task.delay(1.4, () => scene.say("Clinic driver", "Honk, honk! And here I sit. Every single time."));
	}

	protected wrong(): void {
		const { level, scene, route } = this;
		scene.say("Flower seller", "No, that one clears up. Follow the wheel tracks, dear.");
		if (level !== undefined && level.FindFirstChild("GroundLine") === undefined) {
			paintLine(
				scene,
				route.filter((_, i) => i >= 1 && i <= STUCK_AT + 1),
				TRACKS,
				level,
				1,
			);
		}
	}

	protected right(): void {
		this.scene.say("Clinic driver", "That's the one! If somebody turned a second paddle there, I'd be through.");
	}

	public task(): string {
		return this.isDone() ? "You know where it gets stuck" : "Watch the van, then mark where it gets stuck";
	}
}
