/**
 * Bell Street's people on benefit night. The runners want the box: they grab
 * it, make for their car and get in the way of whoever beat them to it. The
 * champion only minds his own corner. Fighting itself is the usual crew brain.
 */

import { CashBox } from "server/jobs/benefit/box";
import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { distance } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import { besideBox, CASHIER, insideRing, RING, RIVAL_LOAD, Way, wayToCar } from "shared/jobs/benefitLayout";
import { FOOLED_SECONDS, GRAB_SECONDS, RIVAL_LOAD_SECONDS } from "shared/jobs/benefitRules";
import { Spot } from "shared/world/districtLayout";

const GRAB_REACH = 3.8;
const LOAD_REACH = 5;
const CORNER_REACH = 4;
/** Someone on the run doesn't change their mind every frame. */
const THINK_SECONDS = 0.4;
/** Between the ring and the cashier: where the second runner cuts people off. */
const CUT_OFF: Spot = { x: 26, z: -43 };

/** Somewhere to look first, before the scramble starts for him. */
export interface Errand {
	readonly at: Spot;
	/** The box is really there. */
	readonly real: boolean;
	/** What he does when it isn't. */
	readonly fooled: () => void;
}

interface Runner {
	readonly id: string;
	readonly name: string;
	/** When he may start. */
	from: number;
	errand: Errand | undefined;
	/** Since when his hands have been on something. */
	busySince: number | undefined;
	/** Corners still to go on the way to the car. */
	route: ReadonlyArray<Spot> | undefined;
	corner: number;
	thinkAt: number;
}

export class Runners {
	private readonly runners = new Array<Runner>();
	private home = false;
	/** Which gate a runner leaves by when he picks the box up in the ring. */
	public gateFor: () => Way = () => "west";

	constructor(
		private readonly scene: Scene,
		private readonly box: CashBox,
		private readonly delivered: () => void,
	) {}

	/** Number `index` of everyone hired is a runner, from this moment (os.clock) on. */
	public release(index: number, from: number, errand?: Errand): void {
		const id = this.scene.rivals[index];
		if (id === undefined || this.runners.some((each) => each.id === id)) return;
		const name = this.scene.on.fighters.get(id)?.setup.name ?? "Bell Street runner";
		this.runners.push({
			id,
			name,
			from,
			errand,
			busySince: undefined,
			route: undefined,
			corner: 0,
			thinkAt: 0,
		});
	}

	/** Whoever is on the way to the car looks for a way out again. */
	public reroute(): void {
		for (const runner of this.runners) runner.route = undefined;
	}

	/** Stop where he is, and do nothing for a while. */
	public hold(index: number, seconds: number): void {
		const id = this.scene.rivals[index];
		const runner = this.runners.find((each) => each.id === id);
		const body = this.scene.on.fighters.get(id);
		if (runner === undefined || body === undefined) return;
		runner.from = os.clock() + seconds;
		runner.route = undefined;
		this.scene.on.crew.goHold(id, this.scene.on.fighters.pointOf(body));
	}

	/** It's over, so nobody hits anybody any more. */
	public standDown(): void {
		if (this.home) return;
		this.home = true;
		for (const id of this.scene.rivals) {
			this.scene.on.fighters.setEncounter(id, 0);
			const body = this.scene.on.fighters.get(id);
			if (body !== undefined && isUp(body.fighter)) this.scene.on.crew.goHold(id, this.scene.world(RIVAL_LOAD));
		}
	}

	public step(): void {
		if (this.home) return;
		const now = os.clock();
		const holder = this.box.holder();
		let chasing = 0;
		for (const runner of this.runners) {
			const body = this.scene.on.fighters.get(runner.id);
			if (body === undefined || !isUp(body.fighter) || now < runner.from) continue;
			if (this.box.carrier() === body) {
				this.carry(runner, body, now);
				continue;
			}
			runner.route = undefined;
			// He was on his way to the right one, and can see it leave.
			if (runner.errand?.real === true && holder !== "nobody") runner.errand = undefined;
			if (runner.errand !== undefined) this.lookThere(runner, body, runner.errand, now);
			else if (holder === "nobody") this.fetch(runner, body, now);
			else {
				runner.busySince = undefined;
				if (holder === "us") this.chase(runner, chasing++, now);
				else if (holder === "them") this.go(runner, this.escortSpot(), now);
			}
		}
	}

	// ── What one of them does ──────────────────────────────────────────────

	private go(runner: Runner, to: Spot, now: number, atOnce = false): void {
		if (!atOnce && now < runner.thinkAt) return;
		runner.thinkAt = now + THINK_SECONDS;
		this.scene.on.crew.goHold(runner.id, this.scene.world(to));
	}

	/** Hands on it, and left alone, for this long. A blow starts it over. */
	private works(runner: Runner, body: Body, seconds: number, now: number): boolean {
		runner.busySince = math.max(runner.busySince ?? now, body.struckAt);
		return now - runner.busySince >= seconds;
	}

	private lookThere(runner: Runner, body: Body, errand: Errand, now: number): void {
		const here = this.scene.spotOf(body);
		if (distance(here, errand.at) > GRAB_REACH) {
			runner.busySince = undefined;
			this.go(runner, besideBox(errand.at, here), now);
			return;
		}
		if (errand.real) {
			// It is the real one, or was until somebody quicker came along.
			runner.errand = undefined;
			return;
		}
		if (!this.works(runner, body, FOOLED_SECONDS, now)) return;
		runner.errand = undefined;
		runner.busySince = undefined;
		errand.fooled();
	}

	private fetch(runner: Runner, body: Body, now: number): void {
		const { box, scene } = this;
		const at = box.spot();
		if (at === undefined || !box.isFree()) return;
		const here = scene.spotOf(body);
		if (distance(here, at) > GRAB_REACH) {
			runner.busySince = undefined;
			this.go(runner, besideBox(at, here), now);
			return;
		}
		if (!this.works(runner, body, GRAB_SECONDS, now) || !box.give(body)) return;
		runner.busySince = undefined;
		scene.say(runner.name, "Got it! To the car!");
	}

	private carry(runner: Runner, body: Body, now: number): void {
		const here = this.scene.spotOf(body);
		if (runner.route === undefined) {
			// Someone who picked it up outside the ring has no use for a gate.
			runner.route = insideRing(here)
				? wayToCar(this.gateFor())
				: wayToCar(here.x > RING.x1 ? "east" : "west").filter((_, i) => i >= 2);
			runner.corner = 0;
			runner.busySince = undefined;
			this.go(runner, runner.route[0], now, true);
		}
		const { route } = runner;
		const last = route.size() - 1;
		if (runner.corner < last) {
			if (distance(here, route[runner.corner]) <= CORNER_REACH) runner.corner += 1;
			this.go(runner, route[runner.corner], now);
			return;
		}
		if (distance(here, route[last]) > LOAD_REACH) {
			runner.busySince = undefined;
			this.go(runner, route[last], now);
			return;
		}
		if (runner.busySince === undefined) this.scene.say("You see", "He's at the car, putting the box in the trunk!");
		if (this.works(runner, body, RIVAL_LOAD_SECONDS, now)) this.delivered();
	}

	/** One goes for whoever has the box. The other waits between them and the cashier, unless it's one against all. */
	private chase(runner: Runner, order: number, now: number): void {
		const at = this.box.spot();
		if (at === undefined) return;
		if (order === 0) this.go(runner, at, now);
		else if (this.scene.easy) this.go(runner, { x: at.x * 0.5, z: at.z - 16 }, now);
		else this.go(runner, distance(at, CASHIER) < 16 ? at : CUT_OFF, now);
	}

	private escortSpot(): Spot {
		return { x: RIVAL_LOAD.x + 8, z: RIVAL_LOAD.z + 6 };
	}
}
