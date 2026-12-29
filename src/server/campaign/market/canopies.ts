/** Before the Rain: up on the roofs of the market, one canopy at a time. */

import { ChapterScene } from "server/campaign/chapterScene";
import { Rider } from "server/jobs/fare/ride";
import { buildPlace } from "server/jobs/scenery";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildLowLever, group, lightSwitch } from "server/world/JobProps";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import {
	ANCHOR,
	CANOPIES,
	CRANKS,
	GUST,
	GUST_SPEED,
	MARKET_BLOCKS,
	PLATFORM,
	PLATFORM_SPEED,
	RAIN_START,
	RIDE_FROM,
	RIDE_TO,
	ROOF,
	STEP_ON,
} from "shared/campaign/beforeRain";
import { Spot } from "shared/world/districtLayout";

const CANVAS = Color3.fromRGB(196, 62, 56);
const STEEL = Color3.fromRGB(112, 118, 126);
const CRANK_SECONDS = 1.2;
const VENDOR = "Vendor";
const UP = ROOF - 2;

export class CanopyScene extends ChapterScene {
	public readonly start = RAIN_START;
	public readonly facing: Spot = { x: 0, z: -1 };
	private readonly cranks = new Array<Model>();
	private readonly rider = new Rider(this.scene);
	private stretched = 0;
	private platform: Model | undefined;
	private loose: Model | undefined;
	private caught = false;

	public build(): Instance {
		const { scene } = this;
		const map = { name: "MarketRoofs", blocks: MARKET_BLOCKS, paints: {}, unseen: [], pieces: [] };
		const level = buildPlace(map, scene.placement);
		this.level = level;
		CRANKS.forEach((at) => this.cranks.push(buildLowLever("CANOPY", scene.place(at, ROOF), level)));
		const deck = box("PlatformDeck", new Vector3(6, 0.6, 7), scene.place(PLATFORM[0], ROOF - 0.3), {
			color: STEEL,
			material: Enum.Material.DiamondPlate,
		});
		this.platform = group("Platform", [deck], level);
		buildSign("DELIVERIES", scene.place({ x: 20, z: -44 }, ROOF + 6), new Vector3(0, 0, 1), 12, level);
		buildLowLever("ANCHOR", scene.place(ANCHOR), level);
		return level;
	}

	public begin(): void {
		const [from, to] = PLATFORM;
		const y = ROOF - 0.3;
		if (this.platform !== undefined) {
			const points = [new Vector3(from.x, y, from.z), new Vector3(to.x, y, to.z)];
			this.scene.send(this.platform, points, PLATFORM_SPEED, { shuttle: true });
		}
		this.scene.say(VENDOR, "Clouds over the viaduct! The cranks are up on the roofs. Start with the near one.");
	}

	private stretch(): void {
		const { scene, level, stretched } = this;
		if (level === undefined) return;
		lightSwitch(this.cranks[stretched], true);
		this.stretched += 1;
		if (this.stretched < CANOPIES.size()) {
			this.hang(stretched);
			scene.say(
				VENDOR,
				stretched === 0 ? "Tight as a drum. You can walk on that one!" : "Everybody under! One more to go.",
			);
			return;
		}
		scene.say(VENDOR, "The wind's got it! Don't let it get away!");
		const cloth = box("LooseCanopy", new Vector3(9, 0.4, 7), scene.place(GUST[0], ROOF), {
			color: CANVAS,
			material: Enum.Material.Fabric,
		});
		this.loose = group("Loose", [cloth], level);
		this.blow(GUST, ROOF);
	}

	/** It drifts down over the street, and round again until somebody has it. */
	private blow(route: ReadonlyArray<Spot>, height: number): void {
		const { loose, scene } = this;
		if (loose === undefined || this.caught || this.level?.Parent === undefined) return;
		const points = route.map(({ x, z }, i) => new Vector3(x, math.max(3.4, height - i * 2.4), z));
		scene.send(loose, points, GUST_SPEED, {
			arrived: () => this.blow([route[route.size() - 1], ...GUST.filter((_, i) => i > 0)], 3.4),
		});
	}

	private hang(index: number): void {
		const { level } = this;
		if (level === undefined) return;
		const cloth = buildBlock(CANOPIES[index], this.scene.placement, level);
		cloth.Color = CANVAS;
		cloth.Material = Enum.Material.Fabric;
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		if (this.isDone() || this.rider.busy()) return undefined;
		const above = boss.root.Position.Y - 3 > UP;
		const { scene, stretched } = this;
		if (above && stretched < CRANKS.size() && this.near(here, CRANKS[stretched])) {
			const done = () => this.stretch();
			return { key: `crank ${stretched}`, label: "Stretch the canopy", seconds: CRANK_SECONDS, done };
		}
		const at = this.platform !== undefined ? scene.whereIs(this.platform) : undefined;
		if (above && at !== undefined) {
			for (const [from, to] of [
				[RIDE_FROM, RIDE_TO],
				[RIDE_TO, RIDE_FROM],
			]) {
				if (!this.near(here, from, 5)) continue;
				const beside = math.abs(at.x - from.x) <= STEP_ON + 5.6;
				if (!beside) return undefined;
				const ride = {
					key: "platform",
					label: "Ride across",
					from: { ...from, y: ROOF },
					to: { ...to, y: ROOF },
					arc: 0.4,
					seconds: 2.6,
				};
				return { key: ride.key, label: ride.label, seconds: 0, done: () => this.rider.start(boss, ride) };
			}
		}
		const drifting = this.loose !== undefined && !this.caught ? scene.whereIs(this.loose) : undefined;
		if (!above && drifting !== undefined && this.near(here, drifting, 8)) {
			return { key: "catch", label: "Catch the canopy", seconds: 0, done: () => this.grab() };
		}
		if (this.caught && !above && this.near(here, ANCHOR)) {
			return { key: "anchor", label: "Tie it down", seconds: CRANK_SECONDS, done: () => this.tieDown() };
		}
		return undefined;
	}

	private grab(): void {
		this.caught = true;
		this.loose?.Destroy();
		this.loose = undefined;
		this.scene.say(VENDOR, "Got it! Now tie it down before it takes you along.");
	}

	private tieDown(): void {
		this.hang(CANOPIES.size() - 1);
		this.scene.say(VENDOR, "And there's the rain. Listen to that! Not a drop on the apples.");
		this.finish();
	}

	public close(): void {
		this.rider.stop();
	}

	public goal(): Goal | undefined {
		if (this.caught) return { at: ANCHOR, label: "Anchor" };
		if (this.loose !== undefined) return { at: this.scene.whereIs(this.loose) ?? ANCHOR, label: "Canopy" };
		return { at: CRANKS[math.min(this.stretched, CRANKS.size() - 1)], label: "Crank" };
	}

	public task(): string {
		if (this.isDone()) return "Everyone's dry";
		if (this.caught) return "Tie the last canopy down";
		if (this.loose !== undefined) return "Catch the loose canopy in the street";
		if (this.stretched === 0) return "Climb the steps and stretch the first canopy";
		return this.stretched === 1
			? "Walk over the canopy to the next crank"
			: "Ride the platform, or take the balcony";
	}
}
