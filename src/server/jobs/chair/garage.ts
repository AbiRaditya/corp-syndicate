/** What every pickup in the roof garage shares: the place, the bookkeeper, and the way out. */

import { saloon } from "server/jobs/drive/car";
import { Course, DriveJob } from "server/jobs/drive/job";
import { Goal, Scene } from "server/jobs/scene";
import { Actor } from "server/jobs/tuesday/actor";
import { REACH_OUT, UPRIGHT } from "server/jobs/tuesday/poses";
import { box } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	AHEAD,
	CAR_AT,
	curbOf,
	DeckId,
	DECKS,
	GIVE_UP,
	hidesAt,
	isOutside,
	MEET,
	Ramp,
	RAMP_GAP,
	ROOF_BLOCKS,
	ROOF_PAINTS,
	ROOF_SEE_THROUGH,
	ROOF_TRIM,
	ROOF_UNSEEN,
	START,
	VEGA_AT,
	WALL_Z,
} from "shared/jobs/chairLayout";
import { Landmark } from "shared/jobs/chairRules";
import { Block, Spot } from "shared/world/districtLayout";

export const BOOKKEEPER = "The bookkeeper";
export const VEGA = "Mrs. Vega";
const OUR_BLUE = Color3.fromRGB(54, 78, 128);
const WALKS = 11;
const SIGN_COLORS: Record<Landmark, Color3> = {
	CLOCK: Color3.fromRGB(255, 206, 120),
	ANCHOR: Color3.fromRGB(120, 214, 206),
	ROSE: Color3.fromRGB(255, 120, 132),
};
const GREEN_LAMP = Color3.fromRGB(120, 230, 210);
const RED_LAMP = Color3.fromRGB(255, 70, 60);

function roof(extra: ReadonlyArray<Block>): Course {
	return {
		map: {
			name: "RoofGarage",
			blocks: [...ROOF_BLOCKS, ...extra],
			paints: ROOF_PAINTS,
			unseen: ROOF_UNSEEN,
			seeThrough: ROOF_SEE_THROUGH,
			pieces: ROOF_TRIM,
		},
		start: START,
		carAt: CAR_AT,
		ahead: AHEAD,
		meet: MEET,
		giveUp: GIVE_UP,
		host: { name: VEGA, at: VEGA_AT, jacket: Color3.fromRGB(150, 60, 74), hat: Color3.fromRGB(232, 224, 204) },
	};
}

export abstract class GarageJob extends DriveJob {
	public readonly leave = "Let him tell his story";
	protected readonly finalTask = "Pull up beside Mrs. Vega";
	protected man!: Actor;
	protected aboard = false;
	private readonly rampLamps = new Map<Ramp, Part>();

	constructor(scene: Scene, extra: ReadonlyArray<Block> = []) {
		super(scene, roof(extra), saloon(OUR_BLUE));
	}

	/** Somebody in a long coat, behind the hut of this deck. */
	protected hide(deck: DeckId): void {
		const look = {
			name: "Bookkeeper",
			jacket: Color3.fromRGB(96, 84, 70),
			hat: Color3.fromRGB(74, 62, 52),
			pockets: false,
		};
		this.man = new Actor(this.scene, look, this.level, hidesAt(deck), { x: 0, z: -1 });
	}

	/** Lamps over each curb, and a sign on each hut. */
	protected landmarks(lamps: ReadonlyArray<number>, signs: ReadonlyArray<Landmark>): void {
		const { scene, level } = this;
		for (const deck of DECKS) {
			const { x, z } = curbOf(deck);
			for (let i = 0; i < 3; i++) {
				const lit = i < lamps[deck];
				const color = lit ? Color3.fromRGB(255, 214, 140) : Color3.fromRGB(46, 44, 50);
				const lamp = box(
					"CurbLamp",
					new Vector3(1.6, 1.6, 1.6),
					scene.place({ x: x - 9 + i * 3, z: z + 2.2 }, 11.4),
					{
						color,
						material: lit ? Enum.Material.Neon : Enum.Material.SmoothPlastic,
					},
					level,
				);
				lamp.Shape = Enum.PartType.Ball;
				if (i !== 0) continue;
				const light = new Instance("PointLight");
				light.Color = color;
				light.Range = 26;
				light.Parent = lamp;
			}
			const label = buildSign(
				signs[deck],
				scene.place({ x: 0, z: z + 2.2 }, 8.6),
				new Vector3(0, 0, -1),
				9,
				level,
			);
			label.TextColor3 = SIGN_COLORS[signs[deck]];
		}
	}

	/** Over each way out: green is open. */
	protected showRamp(ramp: Ramp, open: boolean): void {
		let lamp = this.rampLamps.get(ramp);
		if (lamp === undefined) {
			const { x0, x1 } = RAMP_GAP[ramp];
			const at = this.scene.place({ x: (x0 + x1) / 2, z: WALL_Z + 0.6 }, 13.4);
			lamp = box(
				"RampLamp",
				new Vector3(8, 1.2, 0.6),
				at,
				{ color: GREEN_LAMP, material: Enum.Material.Neon },
				this.level,
			);
			this.rampLamps.set(ramp, lamp);
		}
		lamp.Color = open ? GREEN_LAMP : RED_LAMP;
	}

	protected comesOut(deck: DeckId): void {
		this.move(hidesAt(deck), curbOf(deck), () => this.man.act(REACH_OUT));
	}

	protected goesBack(deck: DeckId): void {
		this.man.act(UPRIGHT);
		this.move(this.man.where(), hidesAt(deck));
	}

	private move(from: Spot, to: Spot, arrived?: () => void): void {
		this.man.walk([new Vector3(from.x, 0, from.z), new Vector3(to.x, 0, to.z)], WALKS, arrived);
	}

	protected board(): void {
		if (this.aboard) return;
		this.aboard = true;
		this.man.vanish();
		this.scene.say("The back door", "Thump.");
	}

	public step(): void {
		super.step();
		this.man.step();
	}

	protected isClear(): boolean {
		return this.aboard && this.car.isDriven() && isOutside(this.car.where());
	}

	protected cheer(): void {
		this.scene.say(BOOKKEEPER, "I kept the first ledger. The real one. It's been in my hat since Thursday.");
		this.scene.say(VEGA, "Then the chair in their office stays empty. Stop by me, dear.");
	}

	protected wayOut(): Goal {
		const { x, z } = this.car.where();
		if (z < -150 && math.abs(x - 57) < 24) return { at: { x: 57, z: WALL_Z }, label: "Service exit" };
		return { at: { x: x > 0 ? 57 : -74, z: WALL_Z }, label: x > 0 ? "Service exit" : "Wide loop" };
	}
}
