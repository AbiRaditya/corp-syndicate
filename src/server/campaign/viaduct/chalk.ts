/** Spoil the rehearsal: be at the spotter's last chalk mark before he is, then pick a signal. */

import { ChapterScene, paintLine, paintRing } from "server/campaign/chapterScene";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildLowLever } from "server/world/JobProps";
import { Approach, BLIND_CORNERS } from "shared/campaign/lastStand";
import { Spot } from "shared/world/districtLayout";

const CHALK = Color3.fromRGB(236, 236, 226);
const GOLD = Color3.fromRGB(246, 178, 50);
const OFF = Color3.fromRGB(90, 84, 76);
const SPOTTER = "Spotter";
/** Where he starts, and the marks everyone can find. */
const FIRST_MARKS: ReadonlyArray<Spot> = [
	{ x: 0, z: -40 },
	{ x: 0, z: -66 },
];
const BELL: Spot = { x: 26, z: -96 };
const LIGHT: Spot = { x: -50, z: -71 };

export class ChalkScene extends ChapterScene {
	public readonly start: Spot = { x: 0, z: -24 };
	public readonly facing: Spot = { x: 0, z: -1 };
	private readonly gap: Approach =
		this.scene.family.state.chapters["viaduct crossing"]?.gap === "road" ? "road" : "lane";
	private caught = false;
	private hinted = false;
	private readonly tried = new Set<string>();
	private light: Part | undefined;

	public build(): Instance {
		const level = this.buildStreets([]);
		const { scene } = this;
		for (const at of FIRST_MARKS) this.cross(at, level);
		for (const way of ["road", "lane"] as const) paintRing(scene, BLIND_CORNERS[way], CHALK, level);
		buildLowLever("SHOP BELL", scene.place(BELL), level);
		buildLowLever("GARAGE LIGHT", scene.place(LIGHT), level);
		this.light = this.prop("GarageLight", new Vector3(5, 1.2, 0.6), { x: -50, z: -74.6 }, 13, { color: OFF });
		return level;
	}

	private cross({ x, z }: Spot, level: Instance): void {
		paintLine(
			this.scene,
			[
				{ x: x - 2, z: z - 2 },
				{ x: x + 2, z: z + 2 },
			],
			CHALK,
			level,
			0.5,
		);
		paintLine(
			this.scene,
			[
				{ x: x - 2, z: z + 2 },
				{ x: x + 2, z: z - 2 },
			],
			CHALK,
			level,
			0.5,
		);
	}

	public begin(): void {
		const { scene } = this;
		scene.keepCalm();
		const at = BLIND_CORNERS[this.gap];
		scene.hire([{ name: SPOTTER, weapon: "fists", at: { x: at.x, y: 0, z: at.z - 5 } }]);
		scene.say("Rosa", "Silas has a spotter chalking your corners. You know the gap he'll use. Go straight there.");
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.isDone()) return undefined;
		if (!this.caught) {
			for (const way of ["road", "lane"] as const) {
				if (!this.near(here, BLIND_CORNERS[way], 7)) continue;
				return {
					key: `wipe ${way}`,
					label: "Look for the last mark",
					seconds: 0.6,
					done: () => this.search(way),
				};
			}
			return undefined;
		}
		if (this.near(here, BELL)) return this.signal("bell", "Try the bell", "Use the bell");
		if (this.near(here, LIGHT)) return this.signal("light", "Try the light", "Use the light");
		return undefined;
	}

	private search(way: Approach): void {
		const { scene, level } = this;
		if (way === this.gap) {
			this.caught = true;
			scene.say(SPOTTER, "How did you... nobody was supposed to be here! I'm off!");
			for (const id of scene.rivals) scene.on.crew.goHold(id, scene.world({ x: 4, z: -20 }));
			task.delay(2.4, () =>
				scene.say("Rosa", "Bell Street wants to help. Try the shop bell and the garage light, and pick one."),
			);
			return;
		}
		scene.say("Rosa", "Nothing here. Look at his first marks, they point the way he turned.");
		if (this.hinted || level === undefined) return;
		this.hinted = true;
		const last = BLIND_CORNERS[this.gap];
		const bend =
			this.gap === "lane"
				? [
						{ x: -30, z: -66 },
						{ x: -87, z: -66 },
					]
				: [];
		paintLine(scene, [...FIRST_MARKS, ...bend, last], CHALK, level, 0.6);
	}

	private signal(tactic: string, tryLabel: string, keepLabel: string): Chore {
		if (this.tried.has(tactic)) {
			return { key: `keep ${tactic}`, label: keepLabel, seconds: 0.5, done: () => this.finish({ tactic }) };
		}
		return { key: `try ${tactic}`, label: tryLabel, seconds: 0.5, done: () => this.show(tactic) };
	}

	private show(tactic: string): void {
		const { scene, light, level } = this;
		this.tried.add(tactic);
		if (tactic === "bell") {
			scene.say("Shop bell", "Ding ding ding! It rings when the ledger is picked up, and shows you where.");
			if (level === undefined) return;
			const mark = box(
				"LedgerMark",
				new Vector3(3, 3, 3),
				scene.place({ x: 54, z: -107 }, 24),
				{ color: GOLD, material: Enum.Material.Neon },
				level,
			);
			task.delay(3, () => mark.Destroy());
			return;
		}
		scene.say("Garage light", "It flashes five seconds before the second pair comes up the lane.");
		for (let i = 0; i < 6; i++) {
			task.delay(i * 0.5, () => {
				if (light === undefined) return;
				const on = i % 2 === 0;
				light.Color = on ? GOLD : OFF;
				light.Material = on ? Enum.Material.Neon : Enum.Material.SmoothPlastic;
			});
		}
	}

	public goal(): Goal | undefined {
		if (!this.caught) {
			if (this.hinted) return { at: BLIND_CORNERS[this.gap], label: "Last mark" };
			return { at: FIRST_MARKS[1], label: "Chalk mark" };
		}
		return this.tried.has("bell") && !this.tried.has("light")
			? { at: LIGHT, label: "Light" }
			: { at: BELL, label: "Bell" };
	}

	public task(): string {
		if (this.isDone()) return "Bell Street will signal you";
		if (!this.caught) return "Find the spotter's last chalk mark";
		return this.tried.size() === 0
			? "Try the shop bell or the garage light"
			: "Try the other one, or keep the one you like";
	}
}
