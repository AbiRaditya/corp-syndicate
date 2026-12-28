/**
 * Paid in Full, a return call: the paper is printed and has to reach the
 * shops. Push the cart, line it up with a window and throw. Bell Street's man
 * is on his way to close them.
 */

import { DARK, IRON, IVORY, PaperJob, RED } from "server/jobs/paid/paper";
import { Goal } from "server/jobs/scene";
import { Actor } from "server/jobs/tuesday/actor";
import { REACH_OUT, UPRIGHT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { HATCH } from "shared/jobs/paperLayout";
import {
	AWNING_REACH,
	awningOf,
	BLOCK_REACH,
	canThrow,
	CART_AHEAD,
	CART_REACH,
	CART_SPOT,
	crankSpot,
	Edition,
	EXTRA_START,
	extraTask,
	flight,
	FLIGHT_SPEED,
	FURTHEST_THROW,
	goesIn,
	GOES_IN,
	outOf,
	planExtra,
	Shop,
	SHOPS,
	SHUTTER_MAN_SPEED,
	SHUTTER_MAN_START,
	SOLD_LINES,
	STARTS_ANYWAY,
	walkTo,
	WIND_SECONDS,
	WINDOW_WIDTH,
	WINDOW_Y,
	windowOf,
} from "shared/jobs/extraRules";
import { Side, SIDES, SIGN } from "shared/jobs/pressRules";
import { Spot } from "shared/world/districtLayout";

const NEON = Enum.Material.Neon;
const SHUTTER_MAN = "Bell Street's man";
const SHOP_COLORS: Record<Side, Color3> = {
	west: Color3.fromRGB(236, 158, 52),
	east: Color3.fromRGB(60, 190, 178),
};
const LIT = Color3.fromRGB(255, 214, 150);
const STEEL = Color3.fromRGB(118, 124, 132);
const PAPER = Color3.fromRGB(246, 238, 214);
/** From the middle of a body to the ground. */
const BODY = 3;
/** Before he turns away from a window that somebody guards. */
const SULKS = 1.5;

/** What changes about one shop that ordered papers. */
interface Front {
	readonly glass: Part;
	readonly shutter: Part;
	readonly flap: Part;
	readonly strip: Part;
	readonly sign: TextLabel;
}

export class ExtraJob extends PaperJob {
	public readonly start = EXTRA_START;
	public readonly leave = "Hand Sal the last copy";
	public readonly peaceful = true;
	private readonly run = new Edition(planExtra(this.scene.rng));
	private readonly fronts = new Map<Side, Front>();
	private readonly cart = new Array<{ readonly part: Part; readonly offset: CFrame }>();
	/** Who pushes the cart. */
	private pusher: BasePart | undefined;
	private parkedAt: Spot = CART_SPOT;
	private lastAt: Spot = CART_SPOT;
	private man!: Actor;
	private manAt: Spot = SHUTTER_MAN_START;
	private started = false;
	private throwing = false;

	// ── Setting up ─────────────────────────────────────────────────────────

	protected furnish(level: Instance): void {
		for (const shop of SHOPS) this.furnishShop(shop, level);
		this.park(CART_SPOT);
		this.man = this.add(
			{
				name: SHUTTER_MAN,
				jacket: Color3.fromRGB(150, 44, 40),
				hat: Color3.fromRGB(48, 44, 50),
				pockets: false,
			},
			SHUTTER_MAN_START,
			{ x: 0, z: 1 },
		);
	}

	private furnishShop(shop: Shop, level: Instance): void {
		const { scene } = this;
		const { side } = shop;
		const { x, z } = windowOf(shop);
		const out = outOf(shop);
		const facing = new Vector3(0, 0, out);
		const at = (dx: number, y: number, proud: number) => scene.place({ x: x + dx, z: z + out * proud }, y);
		const ordered = this.run.plan.orders[side] === shop;
		const color = SHOP_COLORS[side];
		const [low, high] = WINDOW_Y;
		const middle = (low + high) / 2;
		const height = high - low;
		const frame = { color: ordered ? color : IRON, material: ordered ? NEON : undefined };
		box("ShopFrame", new Vector3(WINDOW_WIDTH + 1.4, height + 1.4, 0.4), at(0, middle, 0.2), frame, level);
		const sign = buildSign(shop.name, at(0, 12.4, 0.4), facing, 12, level);
		if (!ordered) {
			box("ShopShutter", new Vector3(WINDOW_WIDTH, height, 0.3), at(0, middle, 0.5), { color: STEEL }, level);
			return;
		}
		sign.TextColor3 = color;
		const size = new Vector3(WINDOW_WIDTH, height, 0.3);
		const glass = box("ShopWindow", size, at(0, middle, 0.45), { color: LIT, material: NEON }, level);
		const shutter = box(
			"ShopShutter",
			new Vector3(WINDOW_WIDTH, 0.8, 0.5),
			at(0, high - 0.4, 0.7),
			{ color: STEEL },
			level,
		);
		// Painted on the road: from anywhere on it, a bundle goes in.
		const depth = FURTHEST_THROW - 8;
		const stripAt = at(0, 0.16, 4 + depth / 2);
		const strip = box(
			"ThrowHere",
			new Vector3(GOES_IN * 2, 0.06, depth),
			stripAt,
			{ color, material: NEON },
			level,
		);
		strip.Transparency = 0.6;
		const awning = SIGN[side] * 12;
		const canopy = at(awning, 8.4, 1.8);
		box("SideAwning", new Vector3(8, 0.4, 3.6), canopy, { color }, level);
		const flap = box(
			"SideFlap",
			new Vector3(4, 3, 0.4),
			at(awning, 4, 0.3),
			{ color: DARK, material: NEON },
			level,
		);
		this.fronts.set(side, { glass, shutter, flap, strip, sign });
	}

	/** Stand a full cart on its own wheels here. One that somebody left behind is gone with him. */
	private park(at: Spot): void {
		for (const { part } of this.cart) part.Destroy();
		this.cart.clear();
		this.pusher = undefined;
		this.parkedAt = at;
		const middle = new CFrame(this.scene.place({ x: at.x, z: at.z + CART_AHEAD }, BODY));
		const put = (name: string, size: Vector3, x: number, y: number, z: number, color: Color3, neon = false) => {
			// Heights are from the ground. The cart is held from the middle of a body.
			const offset = new CFrame(x, y - BODY, z - CART_AHEAD);
			const look = { color, material: neon ? NEON : undefined };
			this.cart.push({ part: box(name, size, middle.mul(offset), look, this.level), offset });
		};
		put("CartBox", new Vector3(4.6, 2, 3.6), 0, 2.2, 0, Color3.fromRGB(176, 50, 46));
		put("CartBand", new Vector3(4.7, 0.5, 3.7), 0, 2.6, 0, IVORY);
		put("CartWheels", new Vector3(5, 1.4, 1.4), 0, 0.7, 0.6, IRON);
		put("CartHandle", new Vector3(3.8, 0.3, 0.3), 0, 3.4, 2.5, IRON);
		for (const x of [-1.2, 1.2]) {
			for (const z of [-0.8, 0.8]) put("CartBundle", new Vector3(2, 0.9, 1.4), x, 3.6, z, PAPER);
		}
		put("CartFlagPole", new Vector3(0.2, 3, 0.2), 2.1, 4.6, 1.6, IRON);
		put("CartFlag", new Vector3(0.2, 1.2, 2), 2.1, 5.6, 0.6, SHOP_COLORS.west, true);
	}

	private takeCart(boss: Body): void {
		if (this.pusher !== undefined) return;
		const { root } = boss;
		this.pusher = root;
		for (const { part, offset } of this.cart) {
			part.CFrame = root.CFrame.mul(offset);
			const weld = new Instance("WeldConstraint");
			weld.Part0 = root;
			weld.Part1 = part;
			weld.Parent = part;
			part.Massless = true;
			part.Anchored = false;
		}
		if (this.started) return;
		this.scene.say("Sal", "There he goes with his crank! Get a bundle through each window before he does.");
		this.setOff();
	}

	public begin(): void {
		this.scene.say(
			"Sal",
			"They want nobody to read it. Two shops ordered: one left, one right. Fill their windows!",
		);
		this.later(STARTS_ANYWAY, () => this.setOff());
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const { scene, run } = this;
		if (this.pusher === undefined) {
			if (!scene.near(here, this.parkedAt, CART_REACH)) return undefined;
			return { key: "cart", label: "Push the newspaper cart", seconds: 0, done: () => this.takeCart(boss) };
		}
		for (const side of SIDES) {
			const shop = run.plan.orders[side];
			const state = run.stateOf(side);
			if (state === "open" && !this.throwing && canThrow(shop, here)) {
				const label = `Throw a bundle at the ${shop.name.lower()}`;
				return { key: `throw ${side}`, label, seconds: 0, done: () => this.throwBundle(side) };
			}
			if (state === "shut" && scene.near(here, awningOf(shop), AWNING_REACH)) {
				const label = "Hand a bundle in under the awning";
				return { key: `awning ${side}`, label, seconds: 1, done: () => this.handIn(side) };
			}
		}
		return undefined;
	}

	private throwBundle(side: Side): void {
		const { scene, run } = this;
		const boss = scene.boss();
		if (boss === undefined || this.throwing || run.stateOf(side) !== "open") return;
		const shop = run.plan.orders[side];
		const here = scene.spotOf(boss);
		if (!canThrow(shop, here)) return;
		const good = goesIn(shop, here);
		// Judged the moment it leaves the hand, so a shutter never closes on a good throw.
		if (good) run.throwIn(side);
		this.throwing = true;
		const route = flight(shop, here);
		const from = scene.place({ x: route[0].X, z: route[0].Z }, route[0].Y);
		const bundle = box("Bundle", new Vector3(1.6, 1, 2.2), from, { color: PAPER, material: NEON }, this.level);
		scene.send(bundle, route, FLIGHT_SPEED, {
			arrived: () => {
				this.throwing = false;
				if (good) {
					bundle.Destroy();
					this.served(side);
				} else scene.say("You see", "It bounces off the wall. Line up with the painted strip and try again.");
			},
		});
	}

	private handIn(side: Side): void {
		if (this.run.handIn(side)) this.served(side);
	}

	private served(side: Side): void {
		const { scene, run } = this;
		const { glass, flap, strip, sign } = this.fronts.get(side)!;
		glass.Color = PAPER;
		strip.Transparency = 1;
		flap.Color = DARK;
		sign.Text = "EXTRA!";
		scene.say(`The ${run.plan.orders[side].name.lower()}`, SOLD_LINES[side]);
		this.hangUp(side === "west" ? "left" : "right");
		if (!run.isSoldOut()) return;
		scene.say("Sal", "Both windows! One copy left, and that one is mine.");
	}

	// ── The man with the crank ─────────────────────────────────────────────

	private setOff(): void {
		if (this.started) return;
		this.started = true;
		this.nextWindow();
	}

	/** Anywhere but the window he was just sent away from, as long as there is another. */
	private nextWindow(guarded?: Side): void {
		const { run, man } = this;
		const open = run.stillOpen();
		const side = open.find((each) => each !== guarded) ?? open[0];
		if (side === undefined) {
			man.act(UPRIGHT);
			return;
		}
		const shop = run.plan.orders[side];
		const way = walkTo(this.manAt, shop).map(({ x, z }) => new Vector3(x, 0, z));
		man.walk(way, SHUTTER_MAN_SPEED, () => {
			this.manAt = crankSpot(shop);
			man.face({ x: 0, z: -outOf(shop) });
			this.wind(side);
		});
	}

	private wind(side: Side): void {
		const { scene, run, man } = this;
		const shop = run.plan.orders[side];
		if (run.stateOf(side) !== "open") {
			this.nextWindow();
			return;
		}
		const guard = scene.crew().find((each) => scene.near(scene.spotOf(each), crankSpot(shop), BLOCK_REACH));
		if (guard !== undefined) {
			scene.say(guard.setup.name, "This one stays open, friend.");
			this.later(SULKS, () => this.nextWindow(side));
			return;
		}
		man.act(REACH_OUT);
		this.later(WIND_SECONDS, () => {
			man.act(UPRIGHT);
			if (run.shut(side)) this.rollDown(side);
			this.nextWindow();
		});
	}

	private rollDown(side: Side): void {
		const { scene } = this;
		const { shutter, strip, flap, sign } = this.fronts.get(side)!;
		const [low, high] = WINDOW_Y;
		const top = shutter.Position.Y + shutter.Size.Y / 2;
		// Three pulls on the crank.
		for (const pull of [1, 2, 3]) {
			this.later((pull - 1) * 0.25, () => {
				const height = ((high - low) * pull) / 3;
				shutter.Size = new Vector3(WINDOW_WIDTH, height, 0.5);
				shutter.Position = new Vector3(shutter.Position.X, top - height / 2, shutter.Position.Z);
			});
		}
		strip.Transparency = 1;
		flap.Color = SHOP_COLORS[side];
		sign.Text = "SHUT";
		sign.TextColor3 = RED;
		scene.say(SHUTTER_MAN, "Closed for the night!");
		scene.say(`The ${this.run.plan.orders[side].name.lower()}`, "Psst! Under the awning, there's a flap.");
	}

	/** Sent to a window that is still open, a recruit stands in the man's way. */
	public pointed(recruit: Body, at: Spot): string | undefined {
		const { scene, run } = this;
		const side = SIDES.find((each) => scene.near(at, windowOf(run.plan.orders[each]), 16));
		if (side === undefined || run.stateOf(side) !== "open") return undefined;
		scene.on.crew.goHold(recruit.setup.id, scene.world(crankSpot(run.plan.orders[side])));
		return "Nobody shuts that one";
	}

	// ── Where it stands ────────────────────────────────────────────────────

	protected tick(): void {
		if (this.pusher === undefined) return;
		const boss = this.scene.boss();
		// Someone who dropped out and came back has a new body, and the cart is where he left it.
		if (boss === undefined || boss.root !== this.pusher) this.park(this.lastAt);
		else this.lastAt = this.scene.spotOf(boss);
	}

	public units(): number {
		return this.run.isSoldOut() ? 1 : 0;
	}

	public task(): string {
		return extraTask(this.run, this.pusher !== undefined);
	}

	public goal(): Goal {
		const { run } = this;
		if (this.pusher === undefined) return { at: this.parkedAt, label: "Cart" };
		if (run.isSoldOut()) return { at: HATCH, label: "Sal" };
		const [open] = run.stillOpen();
		if (open !== undefined) return { at: windowOf(run.plan.orders[open]), label: run.plan.orders[open].name };
		const [side] = run.left();
		return { at: awningOf(run.plan.orders[side]), label: "Side flap" };
	}
}
