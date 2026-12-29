/** Swing Shift: get the platform swinging, catch a cart at the top, and set it down in the middle. */

import { ChapterScene } from "server/campaign/chapterScene";
import { buildPlace } from "server/jobs/scenery";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildLowLever, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	CONSOLE,
	HALL_BLOCKS,
	HANG,
	LEG_SECONDS,
	legOf,
	SwingCrane,
	SWING_START,
	SWING_Z,
} from "shared/campaign/swingShift";
import { Spot } from "shared/world/districtLayout";

const YELLOW = Color3.fromRGB(236, 182, 44);
const IRON = Color3.fromRGB(58, 60, 66);
const TOOLS = Color3.fromRGB(160, 48, 44);
const LEDGE_TOPS: ReadonlyArray<number> = [9, 11];
const OPERATOR = "Crane operator";
const CONSOLE_REACH = 8;

export class CraneScene extends ChapterScene {
	public readonly start = SWING_START;
	public readonly facing: Spot = { x: 0, z: -1 };
	private readonly rules = new SwingCrane();
	private readonly stuck = new Array<Model>();
	private platform: Model | undefined;
	private load: Part | undefined;
	private side = 1;
	private setDown = 0;

	public build(): Instance {
		const { scene } = this;
		const map = { name: "CraneHall", blocks: HALL_BLOCKS, paints: {}, unseen: [], pieces: [] };
		const level = buildPlace(map, scene.placement);
		this.level = level;
		this.prop("Girder", new Vector3(98, 2.4, 3), { x: 0, z: SWING_Z }, 28, { color: YELLOW });
		const at = scene.place({ x: 0, z: SWING_Z }, HANG);
		const deck = box("SwingDeck", new Vector3(8, 0.8, 9), at, {
			color: YELLOW,
			material: Enum.Material.DiamondPlate,
		});
		const parts = [deck];
		for (const x of [-3.4, 3.4]) {
			parts.push(box("SwingRope", new Vector3(0.3, 16, 0.3), at.add(new Vector3(x, 8, 0)), { color: IRON }));
		}
		this.load = box("SwingLoad", new Vector3(5, 3.4, 5), at.add(new Vector3(0, 2.1, 0)), { color: TOOLS });
		this.load.Transparency = 1;
		parts.push(this.load);
		this.platform = group("Swing", parts, level);
		this.rules.carts.forEach(({ x }, i) => {
			const spot = scene.place({ x: x + (x < 0 ? -5 : 5), z: SWING_Z }, LEDGE_TOPS[i] + 1.8);
			this.stuck.push(
				group("ToolCart", [box("ToolCart", new Vector3(4.6, 3.4, 5), spot, { color: TOOLS })], level),
			);
		});
		buildLowLever("CRANE", scene.place(CONSOLE), level);
		buildSign("REPAIR TRACK", scene.place({ x: 0, z: -77 }, 12), new Vector3(0, 0, 1), 16, level);
		return level;
	}

	public begin(): void {
		this.scene.say(
			OPERATOR,
			"Two tool carts, stuck up there. Push the swing as it comes through the middle, like for a kid.",
		);
		this.swing(-this.rules.reach);
	}

	/** To the other side, and back again, for as long as anyone is here. */
	private swing(from: number): void {
		const { platform, scene } = this;
		if (platform === undefined || this.level?.Parent === undefined) return;
		const to = this.side * this.rules.reach;
		const points = legOf(from, to);
		let length = 0;
		for (let i = 1; i < points.size(); i++) length += points[i].sub(points[i - 1]).Magnitude;
		this.side = -this.side;
		scene.send(platform, points, length / LEG_SECONDS, { arrived: () => this.swing(to) });
	}

	private where(): number {
		return this.platform !== undefined ? (this.scene.whereIs(this.platform)?.x ?? 0) : 0;
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.isDone() || !this.near(here, CONSOLE, CONSOLE_REACH)) return undefined;
		const { rules } = this;
		if (rules.holding !== undefined) {
			return { key: "down", label: "Set it down", seconds: 0, done: () => this.lower() };
		}
		if (rules.within(this.where()) !== undefined) {
			return { key: "catch", label: "Catch the cart!", seconds: 0, done: () => this.catchCart() };
		}
		return { key: "push", label: "Push the swing", seconds: 0, done: () => this.push() };
	}

	private push(): void {
		if (!this.rules.push(this.where())) this.scene.tell("Against the swing. Push as it comes through the middle");
	}

	private catchCart(): void {
		const { rules, scene } = this;
		if (!rules.catch(this.where())) {
			scene.say(OPERATOR, "Just missed. It'll come round again.");
			return;
		}
		const index = rules.carts.indexOf(rules.holding!);
		this.stuck[index].Destroy();
		if (this.load !== undefined) this.load.Transparency = 0;
		scene.say(OPERATOR, "She's on! Now set her down in the middle, over the track.");
	}

	private lower(): void {
		const { rules, scene, level } = this;
		if (!rules.setDown(this.where())) {
			scene.tell("Not here. Wait until it hangs over the track");
			return;
		}
		if (this.load !== undefined) this.load.Transparency = 1;
		if (level !== undefined) {
			const spot = scene.place({ x: 0, z: SWING_Z - 9 - this.setDown * 7 }, 2.7);
			box("RepairedCart", new Vector3(4.6, 3.4, 5), spot, { color: TOOLS }, level);
		}
		this.setDown += 1;
		if (rules.isDone()) {
			scene.say(OPERATOR, "Both of them! Here, this key fits every switch in the yard.");
			this.finish();
		} else scene.say(OPERATOR, "One down. The other one sits further out.");
	}

	public goal(): Goal | undefined {
		return { at: CONSOLE, label: "Crane" };
	}

	public task(): string {
		const { rules } = this;
		if (this.isDone()) return "Both carts are on the repair track";
		if (rules.holding !== undefined) return "Set the cart down over the track";
		return rules.carts.some((cart) => !cart.done && rules.canReach(cart))
			? "High enough! Catch the cart at the top"
			: "Push the swing as it comes through the middle";
	}
}
