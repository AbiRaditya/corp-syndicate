/**
 * Nico and Vince. They want cases: they fetch what lies about, carry it to
 * their car and go after whoever took it from them. They stay on the ground,
 * so the gallery is always a safe way home. Fighting is the usual crew brain.
 */

import { Goods } from "server/jobs/cross/case";
import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { distance } from "shared/carry/carryRules";
import { isUp } from "shared/combat/combatRules";
import {
	BELOW_LIFT,
	besideCase,
	NICO_START,
	OFF_THE_GROUND,
	RAMP_FOOT,
	sideOf,
	VINCE_START,
	wayTo,
} from "shared/jobs/crossLayout";
import {
	GRAB_SECONDS,
	NICO,
	Pace,
	RIVAL_HEALTH,
	RIVAL_LOAD_SECONDS,
	STUNNED_SECONDS,
	VINCE,
} from "shared/jobs/crossRules";
import { Spot } from "shared/world/districtLayout";

const THEIR_JACKET = Color3.fromRGB(40, 112, 112);
const HANDS_REACH = 4.4;
const CORNER_REACH = 5;
/** Someone on the run doesn't change their mind every frame. */
const THINK_SECONDS = 0.35;
/** From further away than this they don't know who has it. */
const NOTICES = 60;

export interface Man {
	readonly id: string;
	readonly name: string;
	/** 0 is Nico, 1 is Vince. */
	readonly index: number;
	/** Since when his hands have been on something. */
	busySince: number | undefined;
	stunnedUntil: number;
	thinkAt: number;
	heading: Spot | undefined;
	/** On his way to a case, or with one. */
	busy: boolean;
	/** He has been told that he isn't here to guard a post. */
	settled: boolean;
}

/** What differs from one call to the next. */
export interface Orders {
	readonly cases: ReadonlyArray<Goods>;
	/** Something particular he does now, instead of the usual. Returns whether he did. */
	lead(man: Man, body: Body, holding: Goods | undefined): boolean;
	/** Whether he would go and pick this up. */
	wants(goods: Goods, man: Man): boolean;
	/** Where he stands about. */
	idle(man: Man): Spot;
	/** Where he takes what he has. */
	brings(): Spot;
	/** He got it there. */
	loaded(goods: Goods, man: Man): void;
}

export class Gang {
	public readonly men: ReadonlyArray<Man>;
	private home = false;

	constructor(
		private readonly scene: Scene,
		private readonly orders: Orders,
		private readonly pace: Pace,
	) {
		this.men = [NICO, VINCE].map((name, index) => ({
			id: `job:${scene.family.id}:${index}`,
			name,
			index,
			busySince: undefined,
			stunnedUntil: 0,
			thinkAt: 0,
			heading: undefined,
			busy: false,
			settled: false,
		}));
	}

	public hire(nicoAt: Spot = NICO_START, vinceAt: Spot = VINCE_START): void {
		this.scene.hire(
			[nicoAt, vinceAt].map((at, i) => ({
				name: this.men[i].name,
				weapon: "fists" as const,
				at: { ...at, y: 0 },
				jacket: THEIR_JACKET,
				health: RIVAL_HEALTH,
			})),
		);
	}

	/** Standing, or undefined when he is down or not here yet. */
	public bodyOf(man: Man): Body | undefined {
		const body = this.scene.on.fighters.get(man.id);
		return body !== undefined && isUp(body.fighter) ? body : undefined;
	}

	public holding(body: Body): Goods | undefined {
		return this.orders.cases.find((each) => each.carrier() === body);
	}

	/** One of them is still seeing to a case. */
	public isBusy(): boolean {
		return this.men.some((man) => man.busy && this.bodyOf(man) !== undefined);
	}

	/** Somebody took it from under his nose. */
	public stun(man: Man): void {
		man.stunnedUntil = this.scene.now() + STUNNED_SECONDS;
		man.busySince = undefined;
	}

	/** It's over, so nobody hits anybody any more. */
	public standDown(): void {
		if (this.home) return;
		this.home = true;
		for (const man of this.men) {
			this.scene.on.fighters.setEncounter(man.id, 0);
			const body = this.bodyOf(man);
			if (body === undefined) continue;
			this.scene.on.carry.forceDrop(body);
			this.scene.on.crew.goHold(man.id, this.scene.on.fighters.pointOf(body));
		}
	}

	public step(): void {
		if (this.home) return;
		for (const man of this.men) {
			const body = this.bodyOf(man);
			if (body === undefined) continue;
			if (!man.settled) {
				// Someone at his own post goes for anybody who comes near. These two have other things to do.
				man.settled = true;
				const { x, z } = this.scene.on.fighters.pointOf(body);
				this.scene.on.crew.goHold(man.id, { x, z: z - 1.6 });
			}
			man.busy = false;
			if (this.scene.now() < man.stunnedUntil) {
				this.scene.on.crew.goHold(man.id, this.scene.on.fighters.pointOf(body));
				continue;
			}
			const holding = this.holding(body);
			man.busy = holding !== undefined;
			if (this.orders.lead(man, body, holding)) continue;
			if (holding !== undefined) this.bring(man, body, holding);
			else this.lookAround(man, body);
		}
	}

	private lookAround(man: Man, body: Body): void {
		const here = this.scene.spotOf(body);
		let best: Goods | undefined;
		let gap = math.huge;
		for (const goods of this.orders.cases) {
			const at = goods.spot();
			if (at === undefined || !goods.isFree() || goods.locked || goods.isUpstairs()) continue;
			if (!this.orders.wants(goods, man) || distance(here, at) >= gap) continue;
			best = goods;
			gap = distance(here, at);
		}
		if (best !== undefined) {
			man.busy = true;
			this.fetch(man, body, best);
			return;
		}
		man.busySince = undefined;
		this.walk(man, body, this.prey(man, here) ?? this.orders.idle(man));
	}

	// ── Things either of them can do ───────────────────────────────────────

	/** One step on the way there. True once he has arrived. */
	public walk(man: Man, body: Body, to: Spot, reach = 2.2): boolean {
		const here = this.scene.spotOf(body);
		if (distance(here, to) <= reach) return true;
		const now = this.scene.now();
		if (man.heading === to && now < man.thinkAt) return false;
		man.heading = to;
		man.thinkAt = now + THINK_SECONDS;
		const way = wayTo(here, to);
		const corner = way.find((each, i) => i === way.size() - 1 || distance(here, each) > CORNER_REACH) ?? to;
		this.scene.on.crew.goHold(man.id, this.scene.world(corner));
		return false;
	}

	/** Hands on it, and left alone, for this long. A blow starts it over. */
	public works(man: Man, body: Body, seconds: number): boolean {
		man.busySince = math.max(man.busySince ?? os.clock(), body.struckAt);
		if (os.clock() - man.busySince < seconds) return false;
		man.busySince = undefined;
		return true;
	}

	/** Returns true when he has it. */
	public fetch(man: Man, body: Body, goods: Goods): boolean {
		const at = goods.spot();
		if (at === undefined) return false;
		const here = this.scene.spotOf(body);
		if (distance(here, at) > HANDS_REACH) {
			man.busySince = undefined;
			this.walk(man, body, besideCase(at, here), 1);
			return false;
		}
		return this.works(man, body, GRAB_SECONDS) && goods.give(body);
	}

	public bring(man: Man, body: Body, goods: Goods): void {
		if (!this.walk(man, body, this.orders.brings(), 3.5)) {
			man.busySince = undefined;
			return;
		}
		if (this.works(man, body, RIVAL_LOAD_SECONDS)) this.orders.loaded(goods, man);
	}

	/** Whoever walks off with something of theirs, if they can still get at him. */
	private prey(man: Man, here: Spot): Spot | undefined {
		for (const goods of this.orders.cases) {
			const carrier = goods.where() === "us" ? goods.carrier() : undefined;
			if (carrier === undefined || !goods.hot) continue;
			const at = this.scene.spotOf(carrier);
			const above = carrier.root.Position.Y - 3 > OFF_THE_GROUND;
			if (!this.pace.follows) {
				// Alone against two, a Boss who gets out of the north side is let go.
				if (!above && sideOf(at) === 2 && distance(here, at) < NOTICES) return at;
				continue;
			}
			if (!above) return at;
			// One goes round to meet the lift. The other keeps an eye on the ramp.
			return man.index === 0 || this.bodyOf(this.men[0]) === undefined ? BELOW_LIFT : RAMP_FOOT;
		}
		return undefined;
	}
}
