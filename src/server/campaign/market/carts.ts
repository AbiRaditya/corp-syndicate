/** Turn the market around: push two carts through the aisles. Where they end up is the plan. */

import { ChapterScene, paintLine, paintRing } from "server/campaign/chapterScene";
import { CELIA, CELIA_JACKET } from "server/campaign/market/celia";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildLunchCart } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { CART_STARTS, Corner, CORNERS, MarketCarts, pushedTo } from "shared/campaign/marketCarts";
import { Spot } from "shared/world/districtLayout";

const GOLD = Color3.fromRGB(236, 182, 44);
const BLUE = Color3.fromRGB(66, 128, 220);
const PALE = Color3.fromRGB(150, 146, 140);
const SPEED = 15;
const REACH = 8;
const flat = ({ x, z }: Spot) => new Vector3(x, 0, z);

export class CartsScene extends ChapterScene {
	public readonly start: Spot = { x: -87, z: -140 };
	public readonly facing: Spot = { x: 0, z: 1 };
	private readonly rules = new MarketCarts();
	private readonly carts = new Array<Model>();
	private rolling = 0;

	public build(): Instance {
		const level = this.buildStreets([]);
		const { scene } = this;
		const at = (corner: Corner) => CORNERS[corner];
		paintLine(
			scene,
			[at("aisle end"), at("corner"), at("gate"), at("square near"), at("square far")],
			PALE,
			level,
			0.5,
		);
		paintLine(scene, [at("corner"), at("lane near"), at("lane far")], PALE, level, 0.5);
		for (const corner of ["square near", "square far"] as const) paintRing(scene, at(corner), GOLD, level);
		for (const corner of ["lane near", "lane far"] as const) paintRing(scene, at(corner), BLUE, level);
		buildSign("SQUARE", scene.place(at("square near"), 9), new Vector3(-1, 0, 0), 9, level);
		buildSign("LANE", scene.place({ x: -82, z: -47 }, 9), new Vector3(0, 0, -1), 7, level);
		for (const corner of CART_STARTS) this.carts.push(buildLunchCart(scene.place(at(corner)), true, level));
		return level;
	}

	public begin(): void {
		this.scene.keepCalm();
		this.scene.hire([{ name: CELIA, weapon: "fists", at: { x: -10, y: 0, z: -90 }, jacket: CELIA_JACKET }]);
		this.scene.say(
			"Vendor",
			"Take our handles. Fill the square and they'll all stare at it, or wall off the lane for the van.",
		);
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.isDone() || this.rolling > 0) return undefined;
		for (const cart of [0, 1] as const) {
			const corner = this.rules.at[cart];
			if (!this.near(here, CORNERS[corner], REACH)) continue;
			const to = pushedTo(corner, here);
			if (to === undefined || this.rules.at[1 - cart] === to) continue;
			return {
				key: `push ${cart} ${corner} ${to}`,
				label: "Push the cart",
				seconds: 0.3,
				done: () => this.push(cart, here),
			};
		}
		return undefined;
	}

	private push(cart: 0 | 1, here: Spot): void {
		const from = CORNERS[this.rules.at[cart]];
		const to = this.rules.push(cart, here);
		if (to === undefined) return;
		this.rolling += 1;
		this.scene.send(this.carts[cart], [flat(from), flat(CORNERS[to])], SPEED, {
			arrived: () => {
				this.rolling -= 1;
				const layout = this.rules.layout();
				if (layout !== undefined) this.settle(layout);
			},
		});
	}

	private settle(layout: string): void {
		const { scene } = this;
		if (layout === "square") {
			scene.say(CELIA, "Who fills MY square? You two, up front! Now!");
		} else scene.say("Clinic driver", "Ha! Behind those carts she won't even see me go by.");
		this.finish({ tactic: layout });
	}

	public goal(): Goal | undefined {
		const settled: ReadonlyArray<Corner> = ["square far", "lane far"];
		const first = settled.includes(this.rules.at[0]) ? 1 : 0;
		return { at: CORNERS[this.rules.at[first]], label: "Cart" };
	}

	public task(): string {
		return this.isDone() ? "That's the layout" : "Push both carts to the square, or both to the lane";
	}
}
