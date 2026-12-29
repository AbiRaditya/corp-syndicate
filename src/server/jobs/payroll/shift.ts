/**
 * Payroll Run, a return call: the case hides in one of many lunch carts. Push
 * it from lane to lane so no checker ever looks at it. If one does, grab the
 * case and run.
 */

import { FactoryJob } from "server/jobs/factory";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildGantry, buildLunchCart, buildTent, lightLamp } from "server/world/JobProps";
import { Spot } from "shared/world/districtLayout";
import {
	CART_GAP,
	CART_SPEED,
	CARTS_FROM,
	CARTS_TO,
	CHECKERS,
	CHECKPOINTS,
	inView,
	LANE_Z,
	lookPattern,
	nextLane,
	pushedLane,
	SHIFT_START,
	SLIP,
	STAGGER,
	TENT,
	watchedLane,
} from "shared/jobs/shiftLayout";

const PUSH_REACH = 9;
const PUSH_SECONDS = 0.4;
/** Ours joins this far back in the middle lane. */
const OUR_LANE = 1;

export class ShiftJob extends FactoryJob {
	public readonly crewFetches = true;
	public readonly start = SHIFT_START;
	public readonly facing: Spot = { x: -1, z: -1 };
	private readonly patterns = CHECKPOINTS.map(() => lookPattern(this.scene.rng));
	private readonly lamps = new Array<ReadonlyArray<Part>>();
	private readonly carts = new Array<Model>();
	private ours: Model | undefined;
	private lane = OUR_LANE;
	private startedAt = 0;
	private out = false;
	private spotted = false;

	protected shutterStuck(): boolean {
		return false;
	}

	protected furnish(level: Instance): void {
		const { scene } = this;
		for (const x of CHECKPOINTS) {
			this.lamps.push(
				buildGantry(
					LANE_Z.map((z) => scene.place({ x, z })),
					level,
				),
			);
		}
		buildTent(scene.place(TENT), LANE_Z[2] - LANE_Z[0] + 9, level);
	}

	public begin(): void {
		const { scene } = this;
		// They only check carts, until they find ours.
		scene.keepCalm();
		scene.hire(
			CHECKERS.map((at, i) => ({
				name: i === 0 ? "Checker" : "Foreman",
				weapon: i === 0 ? "fists" : "bat",
				at,
			})),
		);
		this.startedAt = scene.now();
		LANE_Z.forEach((_, lane) => {
			for (let x = CARTS_FROM + STAGGER[lane]; x < CARTS_TO; x += CART_GAP) {
				const ours = lane === OUR_LANE && this.ours === undefined;
				const cart = buildLunchCart(scene.place({ x, z: LANE_Z[lane] }), ours, this.level!);
				if (ours) this.ours = cart;
				else this.carts.push(cart);
				this.roll(cart, x, lane);
			}
		});
		scene.say(
			"Dee, night foreman",
			"Ours has the red flag. A red lamp means that lane is being checked, amber is next.",
		);
	}

	private roll(cart: Model, x: number, lane: number, slip = 0): void {
		const points = [new Vector3(x + slip, 0, LANE_Z[lane]), new Vector3(CARTS_TO, 0, LANE_Z[lane])];
		if (slip > 0) {
			const at = this.scene.whereIs(cart)!;
			points.unshift(new Vector3(at.x, 0, at.z));
		}
		this.scene.send(cart, points, CART_SPEED, {
			arrived: () => {
				if (cart === this.ours) this.letOut();
				else this.roll(cart, CARTS_FROM, lane);
			},
		});
	}

	public step(): void {
		super.step();
		const { scene, ours } = this;
		const seconds = scene.now() - this.startedAt;
		this.patterns.forEach((pattern, index) => {
			const [watched, soon] = [watchedLane(pattern, seconds), nextLane(pattern, seconds)];
			this.lamps[index].forEach((lamp, lane) =>
				lightLamp(lamp, this.spotted ? "off" : lane === watched ? "red" : lane === soon ? "amber" : "off"),
			);
			const at = ours !== undefined && !this.out ? scene.whereIs(ours) : undefined;
			if (at === undefined || !inView(at.x, CHECKPOINTS[index]) || watched !== this.lane) return;
			this.spotted = true;
			this.letOut();
			scene.say("Checker", "That's no lunch! Stop that cart!");
			scene.alert(at);
		});
	}

	/** The case comes out, at the tent or wherever the cart was caught. */
	private letOut(): void {
		const { scene, ours } = this;
		if (ours === undefined || this.out) return;
		this.out = true;
		const at = scene.whereIs(ours) ?? { x: CARTS_TO, z: LANE_Z[this.lane] };
		scene.halt(ours);
		scene.putCase({ x: at.x + 5, z: at.z }, this.exit());
		if (!this.spotted) scene.say("Dee, night foreman", "Clean through. Grab it and go.");
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const at = this.ours !== undefined && !this.out ? this.scene.whereIs(this.ours) : undefined;
		if (at !== undefined && this.scene.near(here, at, PUSH_REACH)) {
			// Judged by the lane it is heading for, so a cart that is still sliding over can be sent back.
			const to = pushedLane(this.lane, LANE_Z[this.lane], here.z);
			if (to !== undefined) {
				const label = to < this.lane ? "Push it to the far lane" : "Push it to the near lane";
				return { key: `push ${this.lane}`, label, seconds: PUSH_SECONDS, done: () => this.push(to) };
			}
		}
		return super.choreFor(boss, here);
	}

	private push(to: number): void {
		const at = this.ours !== undefined && !this.out ? this.scene.whereIs(this.ours) : undefined;
		if (at === undefined || at.x + SLIP >= CARTS_TO) return;
		this.lane = to;
		this.roll(this.ours!, at.x, to, SLIP);
	}

	public goal(): Goal | undefined {
		const at = this.ours !== undefined && !this.out ? this.scene.whereIs(this.ours) : undefined;
		return at && { at, label: "Our cart" };
	}

	public units(): number {
		return this.loaded.size() > 0 ? 1 : 0;
	}

	public task(): string {
		if (this.loaded.size() > 0) return "Get to the car and drive off";
		if (this.out) return this.spotted ? "They saw it! Run for the car" : "Get the case to the car";
		return "Push our cart out of the checked lane";
	}
}
