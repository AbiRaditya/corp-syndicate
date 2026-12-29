/** Keep the Lights On: answer the calls, then light the way home for the repair cart. */

import { ChapterScene } from "server/campaign/chapterScene";
import { buildPlace } from "server/jobs/scenery";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildLowLever, buildLunchCart, lightSwitch } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	CART_FROM,
	CART_HOME,
	CART_SPEED,
	CLUES,
	LIGHTS_START,
	planLights,
	Shop,
	SHOPS,
	socketOf,
	STREET_BLOCKS,
	Switchboard,
	TURNS,
	windowOf,
} from "shared/campaign/lightsOn";
import { Spot } from "shared/world/districtLayout";

const DARK = Color3.fromRGB(38, 40, 48);
const WARM = Color3.fromRGB(255, 206, 130);
const CALLER = "Somebody in the dark";
const DRIVER = "Repair cart";
const DETOUR = 11;
const flat = ({ x, z }: Spot) => new Vector3(x, 0, z);

export class LightsScene extends ChapterScene {
	public readonly start = LIGHTS_START;
	public readonly facing: Spot = { x: 0, z: -1 };
	private readonly plan = planLights(this.scene.rng);
	private readonly rules = new Switchboard(this.plan);
	private readonly windows = new Map<Shop, Part>();
	private readonly sockets = new Map<Shop, Model>();
	private cart: Model | undefined;
	private moving = false;

	public build(): Instance {
		const { scene } = this;
		const map = { name: "BellStreet", blocks: STREET_BLOCKS, paints: {}, unseen: [], pieces: [] };
		const level = buildPlace(map, scene.placement);
		this.level = level;
		for (const shop of SHOPS) {
			const at = windowOf(shop);
			this.windows.set(
				shop,
				box(
					"ShopWindow",
					new Vector3(12, 7, 0.6),
					scene.place({ x: at.x, z: -79.6 }, 5),
					{ color: DARK },
					level,
				),
			);
			buildSign(CLUES[shop].sign, scene.place({ x: at.x, z: -79.4 }, 11), new Vector3(0, 0, 1), 12, level);
			this.sockets.set(shop, buildLowLever(CLUES[shop].sign, scene.place(socketOf(shop)), level));
		}
		this.cart = buildLunchCart(scene.place(CART_FROM), true, level);
		return level;
	}

	public begin(): void {
		this.scene.say(
			"Operator",
			"The whole street's dark and everybody's calling at once. Listen, then connect the right shop.",
		);
		task.delay(3.4, () => this.ring());
	}

	/** Read out whatever has to be answered now. */
	private ring(): void {
		const { rules, scene } = this;
		const shop = rules.wanted();
		if (shop === undefined || this.level?.Parent === undefined) return;
		if (rules.calling()) scene.say(CALLER, CLUES[shop].heard);
		else scene.say(DRIVER, CLUES[shop].seen);
	}

	private light(shop: Shop, on: boolean): void {
		const window = this.windows.get(shop);
		const socket = this.sockets.get(shop);
		if (socket !== undefined) lightSwitch(socket, on);
		if (window === undefined) return;
		window.Color = on ? WARM : DARK;
		window.Material = on ? Enum.Material.Neon : Enum.Material.SmoothPlastic;
	}

	private lightOnly(shop: Shop | undefined): void {
		for (const each of SHOPS) this.light(each, each === shop);
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.isDone() || this.moving) return undefined;
		const shop = SHOPS.find((each) => this.near(here, socketOf(each), 4));
		if (shop === undefined) return undefined;
		const label = this.rules.calling() ? "Connect" : "Light";
		return {
			key: `${label} ${shop}`,
			label: `${label} ${CLUES[shop].sign.lower()}`,
			seconds: 0.4,
			done: () => this.connect(shop),
		};
	}

	private connect(shop: Shop): void {
		const { rules, scene } = this;
		const wasCalling = rules.calling();
		const turn = rules.turn();
		const answer = rules.connect(shop);
		if (wasCalling) {
			if (answer === "wrong") {
				scene.say(CLUES[shop].sign, "Wrong shop, love. Listen again.");
				task.delay(2.6, () => this.ring());
				return;
			}
			this.light(shop, true);
			if (rules.calling()) {
				scene.say(CLUES[shop].sign, "Light! Bless you!");
				task.delay(2, () => this.ring());
				return;
			}
			scene.say(
				"Operator",
				"That's everyone. There's power for one sign at a time now. Guide the repair cart home.",
			);
			this.lightOnly(undefined);
			this.drive([CART_FROM, TURNS[0]], () => this.ring());
			return;
		}
		this.lightOnly(shop);
		const at = TURNS[turn];
		if (answer === "wrong") {
			const away = { x: at.x, z: at.z - DETOUR };
			this.drive([at, away], () => {
				scene.say(DRIVER, `${CLUES[shop].missing} Coming back.`);
				this.drive([away, at], () => this.ring());
			});
			return;
		}
		const to = answer === "done" ? CART_HOME : TURNS[turn + 1];
		this.drive([at, to], () => {
			if (answer !== "done") {
				this.ring();
				return;
			}
			for (const each of SHOPS) this.light(each, true);
			scene.say(DRIVER, "There's the fuse box! Give it a second... and there was light!");
			this.finish();
		});
	}

	private drive(route: ReadonlyArray<Spot>, arrived: () => void): void {
		if (this.cart === undefined) return;
		this.moving = true;
		this.scene.send(this.cart, route.map(flat), CART_SPEED, {
			arrived: () => {
				this.moving = false;
				arrived();
			},
		});
	}

	public goal(): Goal | undefined {
		// After two mistakes somebody points at the right one.
		const shop = this.rules.mistakes >= 2 ? this.rules.wanted() : undefined;
		return { at: shop !== undefined ? socketOf(shop) : { x: 0, z: -20 }, label: "Switchboard" };
	}

	public task(): string {
		if (this.isDone()) return "Bell Street has its lights back";
		return this.rules.calling() ? "Which shop is calling? Connect it" : "Light the sign the driver is looking for";
	}
}
