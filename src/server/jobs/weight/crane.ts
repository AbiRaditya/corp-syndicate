/**
 * Short Weight, first run: two loads and a crane with a magnet. Lift one, read
 * the needle, and swing the short one across to the pad. Let go too soon and
 * the catch deck has it, where the magnet can pick it up again.
 */

import { Agenda } from "server/jobs/later";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Hook, HIGH } from "server/jobs/weight/hook";
import {
	buildFrame,
	buildLoad,
	buildSlip,
	buildSprings,
	buildYard,
	lightFrame,
	Needle,
	uncover,
} from "server/jobs/weight/props";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildLowLever, lightSwitch } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { distance } from "shared/carry/carryRules";
import { SHUTTER_SECONDS } from "shared/config/balance";
import { CraneTest, Lever, Offer, otherSide, PAPER, planCrane, swayOf } from "shared/jobs/craneRules";
import {
	CHECKED_Z,
	CRANE_BLOCKS,
	CRANE_Z,
	FREIGHT_FACING,
	FREIGHT_GIVE_UP,
	FREIGHT_START,
	LEVER_REACH,
	LEVERS,
	PAD_SNAP,
	PAD_X,
	Side,
	SIDES,
	SLIP_EXIT,
	STAND_X,
	SWING_FAR,
} from "shared/jobs/freightLayout";
import { CRANE_BOARDS, CRANE_SCENERY, DECK_TOP, DIAL, LOAD_HEIGHT, PAD_TOP, SPRING } from "shared/jobs/freightScenery";
import { Spot } from "shared/world/districtLayout";

const ROSA = "Rosa, on the radio";
const LEVER_SIGNS: Record<Lever, string> = { left: "LEFT", right: "RIGHT", pad: "PAD" };
/** A crane with three tons on it takes its time. */
const TRAVEL = 18;
const HOIST = 8;
/** Across in one motion. Whoever lets it pass gets it back more slowly, as often as they like. */
const SWING = 16;
const EASY_SWING = 10;
/** Long enough to look before a Fixer spoils it. */
const FIXER_WAITS = 7;
/** Between letting a load swing and letting it go, so a double tap does no harm. */
const HOLD_ON = 0.6;

export class CraneJob implements Scenario {
	public readonly start = FREIGHT_START;
	public readonly facing = FREIGHT_FACING;
	public readonly leave = "Take Rosa the slip";
	public readonly peaceful = true;

	private readonly test: CraneTest;
	private readonly agenda: Agenda;
	private readonly loads = new Map<Side, Model>();
	private readonly switches = new Map<Lever, Model>();
	private level!: Folder;
	private hook!: Hook;
	private needle!: Needle;
	private readout!: TextLabel;
	private frame: ReadonlyArray<Part> = [];
	private swungAt = 0;

	constructor(private readonly scene: Scene) {
		this.test = new CraneTest(planCrane(scene.rng));
		this.agenda = new Agenda(scene);
	}

	public build(): Instance {
		const { scene, test } = this;
		const level = buildYard(scene.placement, CRANE_BLOCKS, CRANE_SCENERY, CRANE_BOARDS);
		this.level = level;
		const origin = scene.place({ x: 0, z: 0 });
		for (const side of SIDES) {
			const height = this.springs(side);
			buildSprings(side, height, origin, level);
			const at = scene.place({ x: STAND_X[side], z: CRANE_Z }, height + LOAD_HEIGHT / 2);
			this.loads.set(side, buildLoad(side, side === test.light ? 2 : 3, at, level));
		}
		for (const lever of ["left", "right", "pad"] as const) {
			const { x, z } = LEVERS[lever];
			this.switches.set(lever, buildLowLever(LEVER_SIGNS[lever], scene.place({ x, z: z - 3 }), level));
		}
		this.needle = new Needle(origin, level);
		const south = new Vector3(0, 0, 1);
		this.readout = buildSign("0 LB", origin.add(DIAL).add(new Vector3(0, 7.7, 0.2)), south, 12, level);
		this.frame = buildFrame(scene.place({ x: PAD_X, z: CRANE_Z }), PAD_SNAP, PAD_TOP + 0.1, level);
		this.hook = new Hook(scene, (STAND_X.left + STAND_X.right) / 2, level);
		this.lightLevers();
		return level;
	}

	private springs(side: Side): number {
		return side === this.test.light ? SPRING.short : SPRING.full;
	}

	public begin(): void {
		const { scene, test } = this;
		scene.say(ROSA, "I paid for three engines in each crate. One crate is short. Lift one and watch the needle.");
		this.agenda.after(FIXER_WAITS, () => {
			const fixer = scene.crew().find((body) => body.stats.shutterSeconds < SHUTTER_SECONDS);
			if (fixer === undefined || test.weighed.size() > 0) return;
			scene.say(fixer.setup.name, `Look at the springs. The ${test.light} crate rides high. That's a light one.`);
		});
	}

	// ── The levers ─────────────────────────────────────────────────────────

	private offerAt(lever: Lever): Offer | undefined {
		const offer = this.test.offer(lever, this.hook.x());
		if (offer?.move === "let go" && this.scene.now() - this.swungAt < HOLD_ON) return undefined;
		return offer;
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		let lever: Lever | undefined;
		let gap = LEVER_REACH;
		for (const each of ["left", "right", "pad"] as const) {
			const away = distance(here, LEVERS[each]);
			if (away > gap) continue;
			lever = each;
			gap = away;
		}
		const offer = lever !== undefined ? this.offerAt(lever) : undefined;
		if (offer === undefined) return undefined;
		return { key: `${offer.move} ${offer.load}`, label: offer.label, seconds: 0, done: () => this.pull(lever!) };
	}

	private pull(lever: Lever): void {
		const offer = this.offerAt(lever);
		if (offer === undefined) return;
		const { move, load } = offer;
		if (move === "lift") this.lift(load);
		else if (move === "set down") this.setDown(load);
		else if (move === "swap") this.setDown(otherSide(load), () => this.lift(load));
		else if (move === "swing") this.swing();
		else this.letGo();
		this.lightLevers();
	}

	private lift(side: Side): void {
		const { test, hook } = this;
		test.busy = true;
		const x = test.xOf(side);
		const floor = test.places[side] === "deck" ? DECK_TOP : this.springs(side);
		hook.run(x, HIGH, TRAVEL, () =>
			hook.run(x, Hook.over(floor), HOIST, () => {
				hook.hold(this.loads.get(side)!);
				this.weigh(test.weightOf(side));
				hook.run(x, HIGH, HOIST, () => {
					hook.sway(x, swayOf(test.weightOf(side)));
					const first = !test.weighed.has(side);
					test.hung(side);
					if (first) this.report(side);
				});
			}),
		);
	}

	private report(side: Side): void {
		const { scene, test } = this;
		if (side === test.light) scene.say("The scale", "2,400 lb. The paper says 3,600. This one is short!");
		else scene.say("The scale", "3,600 lb, right on the red mark. All three engines are in this one.");
	}

	private weigh(pounds: number): void {
		this.needle.show(pounds);
		this.readout.Text = pounds === 0 ? "0 LB" : pounds >= PAPER ? "3,600 LB" : "2,400 LB";
	}

	private setDown(side: Side, done?: () => void): void {
		const { test, hook } = this;
		test.busy = true;
		const x = STAND_X[side];
		const floor = this.springs(side);
		hook.run(x, HIGH, TRAVEL, () =>
			hook.run(x, Hook.over(floor), HOIST, () => {
				test.landed(side);
				this.weigh(0);
				hook.release(x, floor, () => undefined);
				hook.run(x, HIGH, HOIST, () => {
					test.busy = false;
					done?.();
				});
			}),
		);
	}

	private swing(): void {
		const { test, hook } = this;
		test.swinging = true;
		this.swungAt = this.scene.now();
		hook.run(SWING_FAR, HIGH, test.misses > 0 ? EASY_SWING : SWING, () => hook.patrol(EASY_SWING));
	}

	private letGo(): void {
		const { test, hook } = this;
		const load = test.hanging();
		if (load === undefined) return;
		const x = hook.x();
		const place = test.drop(x);
		test.busy = true;
		this.weigh(0);
		const [to, floor] = place === "deck" ? [test.deckX[load], DECK_TOP] : [PAD_X, PAD_TOP];
		hook.release(to, floor, () => this.land(load));
		// Stop at once, and get out of the way.
		hook.run(x, HIGH, HOIST);
	}

	private land(load: Side): void {
		const { scene, test, level } = this;
		const place = test.places[load];
		test.busy = false;
		if (place === "deck") {
			scene.say(ROSA, "The deck caught it. Lift it again, you're closer now.");
			return;
		}
		const model = this.loads.get(load)!;
		uncover(model);
		if (place === "pad") {
			buildSlip(scene.place({ x: 23.5, z: -58.8 }, 6.4), level);
			scene.say(ROSA, "Two engines and an empty place! The scale signed for it. Bring me that slip.");
			return;
		}
		scene.say(ROSA, "Three engines. That's what I paid for, so roll it away. It's the other one.");
		const at = new Vector3(PAD_X, PAD_TOP + LOAD_HEIGHT / 2, CRANE_Z);
		scene.send(model, [at, new Vector3(PAD_X, at.Y, CHECKED_Z)], 9);
	}

	// ── While it runs ──────────────────────────────────────────────────────

	private lightLevers(): void {
		for (const [lever, model] of this.switches) lightSwitch(model, this.offerAt(lever) !== undefined);
	}

	public step(): void {
		this.agenda.step();
		const over = math.abs(this.hook.x() - PAD_X) <= PAD_SNAP;
		lightFrame(this.frame, this.test.isDone() || (this.test.swinging && over));
		this.lightLevers();
	}

	/** Anyone sent to look at a load looks at its springs. */
	public pointed(_recruit: Body, at: Spot): string | undefined {
		if (at.z > -69) return undefined;
		const side = SIDES.find((each) => math.abs(at.x - STAND_X[each]) <= 9);
		if (side === undefined || this.test.places[side] !== "stand") return undefined;
		return side === this.test.light ? "Its springs stand tall. That's light" : "Its springs are flat. That's heavy";
	}

	// ── Where it stands ────────────────────────────────────────────────────

	public exit(): Spot {
		return this.test.isDone() ? SLIP_EXIT : FREIGHT_GIVE_UP;
	}

	public units(): number {
		return this.test.isDone() ? 1 : 0;
	}

	public task(): string {
		return this.test.task();
	}

	public goal(): Goal {
		const { test } = this;
		if (test.isDone()) return { at: SLIP_EXIT, label: "Rosa's slip" };
		const load = test.hanging();
		const short = load !== undefined && load === test.light;
		const fallen = SIDES.some((side) => test.places[side] === "deck");
		if (test.swinging || short || (load === undefined && fallen)) return { at: LEVERS.pad, label: "Pad lever" };
		const target = SIDES.find((side) => !test.weighed.has(side)) ?? test.light;
		return { at: LEVERS[target], label: `${target === "left" ? "Left" : "Right"} lever` };
	}
}
