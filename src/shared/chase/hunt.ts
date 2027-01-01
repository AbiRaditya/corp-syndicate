/**
 * Two cars after one. This decides where each of them wants to be and when one
 * may come at you, and nothing else: how they get there is up to their pedals.
 * Plain numbers all the way, so a whole chase can be played without Roblox.
 */

import { distance } from "shared/carry/carryRules";
import { ahead, carBox, isOpen, overlap, seenFrom, yawOf } from "shared/chase/boxes";
import { cornerAhead, exitsOf, lengthOf, nearestStreet, StreetMap, wayTo } from "shared/chase/streets";
import { Errand, Hazard, Manner } from "shared/chase/wheelman";
import { Motion, wrapAngle } from "shared/sim/carMotion";
import { Shove } from "shared/sim/shove";
import { Rng } from "shared/rng";
import { Rect, Spot } from "shared/world/districtLayout";

/** One bumps you, the other knows the streets and comes at you from the front. */
export type Role = "rammer" | "cutter";
export type Mood =
	| "chase"
	/** Lights, horn, engine: this is when to swerve. */
	| "winds up"
	| "charge"
	/** In front of you, and slow. */
	| "block"
	| "dazed"
	/** You stand, so they stand round you. */
	| "box"
	| "search"
	| "lost";

export interface You {
	readonly at: Spot;
	readonly yaw: number;
	/** How fast it really goes. */
	readonly speed: number;
	readonly slide: number;
}

export interface Hunter {
	readonly at: Spot;
	readonly motion: Motion;
	readonly real: number;
	/** How hard it hit something since the last look. */
	readonly impact: number;
}

/** What you did that shakes them. */
export type Deed = "jump" | "gate" | "dropped" | "slide" | "shunt";

export type HuntEvent =
	| { readonly kind: "winds up" | "missed" | "dazed" | "lost" | "sees" | "blocks"; readonly car: number }
	| { readonly kind: "ram"; readonly car: number; readonly shove: Shove }
	| { readonly kind: "shunt"; readonly car: number; readonly shove: Shove }
	| { readonly kind: "shaken"; readonly car: number; readonly left: number }
	| { readonly kind: "deed"; readonly deed: Deed }
	/** You have stood boxed in for too long: everybody gets out. */
	| { readonly kind: "out"; readonly cars: ReadonlyArray<number> };

export interface Order {
	readonly mood: Mood;
	readonly errand: Errand;
	readonly hazards: ReadonlyArray<Hazard>;
	/** What its engine gives right now. */
	readonly top: number;
}

interface Mind {
	readonly role: Role;
	mood: Mood;
	since: number;
	nerve: number;
	wornAt: number;
	/** When somebody last told him where you went. */
	toldAt: number;
	/** May not come at you again before this. */
	restUntil: number;
	easyUntil: number;
	seenAt: number;
	lastSeen: You;
	/** Where the cutter means to meet you. */
	meets: string | undefined;
	/** Where somebody who has lost you looks next. */
	looksAt: string | undefined;
}

export interface Ground {
	readonly map: StreetMap;
	readonly walls: ReadonlyArray<Rect>;
	/** Closed to them, right now. */
	shut: ReadonlySet<string>;
	/** What lies or drives about, and people. */
	hazards: ReadonlyArray<Hazard>;
	/** For somebody behind a door that has just dropped: the end that is still open. */
	readonly wayOut?: (at: Spot) => Spot | undefined;
}

export const MANNERS: Record<Role, Manner> = {
	rammer: { corners: 27, brakes: 1.25, side: 1.5, patience: 0.7 },
	cutter: { corners: 31, brakes: 0.95, side: -3, patience: 1.15 },
};

/** They drive by what they saw this long ago. That is what a late turn of yours is worth. */
export const REACTS = 0.28;
const TRAIL_EVERY = 0.05;
/** As fast as yours, and a little more while they are far behind. */
const YOUR_TOP = 38;
const SEES = 150;
const HEARS = 48;
/** Out of sight this long, they have lost the trail. */
const LOSES_TRAIL = 1.4;
/** Neither of them has seen you for this long. What one sees, he shouts to the other. */
const GIVES_UP = 9;
const SEARCHES = 50;
/** Somebody in this town always saw you go by, and points. */
const POINTED = 1.6;
/**
 * How much they take before they have had enough. Every trick of yours that
 * works on one costs him a piece of it, and so does time.
 */
export const NERVE = 4;
const WEARS_OFF = 22;
/** A trick only counts for whoever is near enough to fall for it. */
const FALLS_FOR: Readonly<Record<Deed, number>> = { jump: 75, gate: 75, dropped: 0, slide: 42, shunt: 0 };
/** The gap they like, from middle to middle: behind the camera, so the mirror is where you see them until one comes. */
const HANGS_BACK = 28;
const SPENT_BACK = 36;

const FIRST_CHARGE = 7;
const WINDS_UP = 0.55;
const CHARGES = 2;
const CHARGE_GAIN = 16;
const CHARGE_TOP = 55;
const CHARGE_FROM: readonly [number, number] = [9, 38];
const CHARGE_REST = 5;
/** Every hit taken, and every wall met, buys a little more peace. */
const MERCY = 1.4;
const MOST_MERCY = 4;
/** Contact is foretold by this much, so your own screen can play along. */
export const FORETOLD = 0.1;

const BLOCKS = 2.8;
const DAZED = 1.5;
const DAZES = 13;
const EASY = 2.6;
const EASY_TOP = 8;
/** One good deed at a time. */
const DEED_EVERY = 3.5;
const SLIDES = 0.35;
const SLIDE_TURNS = math.rad(62);
const SLIDE_WITHIN = 1.3;

const STANDS = 3.5;
const BOX_NEAR = 26;
const BOXED_SECONDS = 2.6;
/** After this long they tire, a stud a second for every so many seconds. */
const TIRES_AFTER = 55;
const TIRES_EVERY = 9;
const MOST_TIRED = 9;

export class Hunt {
	private readonly minds: Array<Mind>;
	private readonly trail = new Array<{ readonly at: number; readonly you: You }>();
	private events = new Array<HuntEvent>();
	private readonly startedAt: number;
	private mercy = 0;
	private crashedAt = -math.huge;
	private stoodSince: number | undefined;
	/** How far each of them is from you. */
	private readonly gaps = new Array<number>();
	private deedAt = -math.huge;
	/** Recent headings, to notice a turn on the handbrake. */
	private slidFrom: { readonly yaw: number; readonly at: number } | undefined;
	/** Who sat in the cars is on foot now. */
	public onFoot = false;

	constructor(
		private readonly ground: Ground,
		roles: ReadonlyArray<Role>,
		you: You,
		now: number,
		private readonly rng: Rng,
	) {
		this.startedAt = now;
		this.minds = roles.map((role) => ({
			role,
			mood: "chase" as Mood,
			since: now,
			nerve: NERVE,
			wornAt: now,
			toldAt: now,
			restUntil: now + FIRST_CHARGE,
			easyUntil: 0,
			seenAt: now,
			lastSeen: you,
			meets: undefined,
			looksAt: undefined,
		}));
	}

	public moodOf(car: number): Mood {
		return this.minds[car].mood;
	}

	/** How much he still takes, out of NERVE. */
	public nerveOf(car: number): number {
		return this.minds[car].nerve;
	}

	private shake(car: number, now: number): void {
		const mind = this.minds[car];
		if (mind.mood === "lost") return;
		mind.nerve -= 1;
		mind.wornAt = now;
		this.events.push({ kind: "shaken", car, left: mind.nerve });
		if (mind.nerve > 0) return;
		this.turn(car, "lost", now);
		this.events.push({ kind: "lost", car });
	}

	/** Every one of them has given up. */
	public isOver(): boolean {
		return this.minds.every(({ mood }) => mood === "lost");
	}

	/** Out of it for good, because nobody sits in it any more. */
	public retire(car: number): void {
		this.turn(car, "lost", this.startedAt);
	}

	/** Something you did that deserves a few lengths. */
	public impress(deed: Deed, now: number): void {
		if (now - this.deedAt < DEED_EVERY || this.isOver()) return;
		this.deedAt = now;
		this.events.push({ kind: "deed", deed });
		this.minds.forEach((mind, car) => {
			if (mind.mood === "lost") return;
			mind.easyUntil = now + EASY;
			mind.restUntil = math.max(mind.restUntil, now + EASY + 1.5);
			if (this.gaps[car] < FALLS_FOR[deed]) this.shake(car, now);
		});
	}

	/** You drove into something by yourself. Nobody jumps on somebody who is already down. */
	public youCrashed(now: number): void {
		this.crashedAt = now;
		for (const mind of this.minds) mind.restUntil = math.max(mind.restUntil, now + 3.2);
	}

	private turn(car: number, mood: Mood, now: number): void {
		const mind = this.minds[car];
		if (mind.mood === mood) return;
		mind.mood = mood;
		mind.since = now;
	}

	private remember(you: You, now: number): You {
		const { trail } = this;
		const last = trail[trail.size() - 1];
		if (last === undefined || now - last.at >= TRAIL_EVERY) trail.push({ at: now, you });
		while (trail.size() > 1 && trail[1].at <= now - REACTS) trail.remove(0);
		return trail[0].you;
	}

	private noticeSlide({ yaw, slide, speed }: You, now: number): void {
		const sideways = math.abs(slide) > SLIDES && speed > 12;
		if (sideways) this.slidFrom ??= { yaw, at: now };
		const from = this.slidFrom;
		if (from === undefined) return;
		if (now - from.at > SLIDE_WITHIN) this.slidFrom = undefined;
		else if (math.abs(wrapAngle(yaw - from.yaw)) > SLIDE_TURNS) {
			this.slidFrom = undefined;
			this.impress("slide", now);
		}
	}

	/** What one of them sees, both know. */
	private share(you: You, now: number): void {
		const active = this.minds.filter(({ mood }) => mood !== "lost");
		for (const mind of active) {
			for (const other of active) {
				if (other.seenAt <= mind.seenAt) continue;
				mind.seenAt = other.seenAt;
				mind.lastSeen = other.lastSeen;
				mind.looksAt = undefined;
			}
		}
		for (const mind of active) {
			const index = this.minds.indexOf(mind);
			if (now - mind.seenAt > GIVES_UP) {
				this.shake(index, now);
				mind.seenAt = now - LOSES_TRAIL;
			} else if (now - mind.seenAt > LOSES_TRAIL && mind.mood !== "dazed") this.turn(index, "search", now);
			else if (mind.mood === "search" && now - mind.seenAt < LOSES_TRAIL) this.turn(index, "chase", now);
			if (mind.mood !== "search" || now - mind.toldAt < POINTED) continue;
			mind.toldAt = now;
			mind.lastSeen = you;
			mind.looksAt = undefined;
		}
	}

	public step(
		now: number,
		you: You,
		cars: ReadonlyArray<Hunter>,
	): { orders: Array<Order>; events: Array<HuntEvent> } {
		const seen = this.remember(you, now);
		this.noticeSlide(you, now);
		cars.forEach((car, index) => this.look(index, car, you, seen, now));
		this.share(you, now);
		this.standing(you, cars, now);
		const orders = cars.map((car, index) => this.orderFor(index, car, you, seen, cars, now));
		const { events } = this;
		this.events = [];
		return { orders, events };
	}

	// ── What they know ─────────────────────────────────────────────────────

	private look(index: number, car: Hunter, you: You, seen: You, now: number): void {
		const mind = this.minds[index];
		if (mind.mood === "lost") return;
		const gap = distance(car.at, you.at);
		this.gaps[index] = gap;
		if (now - mind.wornAt > WEARS_OFF) this.shake(index, now);
		if (gap < HEARS || (gap < SEES && isOpen(car.at, seen.at, this.ground.walls))) {
			if (mind.mood === "search") {
				this.turn(index, "chase", now);
				mind.restUntil = math.max(mind.restUntil, now + 3);
				this.events.push({ kind: "sees", car: index });
			}
			mind.seenAt = now;
			mind.lastSeen = seen;
			mind.looksAt = undefined;
		}
		if (car.impact > DAZES) {
			this.turn(index, "dazed", now);
			mind.since = now;
			mind.restUntil = math.max(mind.restUntil, now + DAZED + 2);
			this.shake(index, now);
			this.events.push({ kind: "dazed", car: index });
		} else if (mind.mood === "dazed" && now - mind.since > DAZED) this.turn(index, "chase", now);
	}

	/** Stopped with one of them close: they stop as well, and after a moment everybody gets out. */
	private standing(you: You, cars: ReadonlyArray<Hunter>, now: number): void {
		const near = new Array<number>();
		cars.forEach((car, index) => {
			const { mood } = this.minds[index];
			if (mood !== "lost" && mood !== "search" && distance(car.at, you.at) < BOX_NEAR) near.push(index);
		});
		const stands = math.abs(you.speed) < STANDS;
		if (!stands || near.size() === 0) {
			this.stoodSince = undefined;
			for (let i = 0; i < cars.size(); i++) if (this.minds[i].mood === "box") this.turn(i, "chase", now);
			return;
		}
		this.stoodSince ??= now;
		for (const index of near) if (this.minds[index].mood !== "dazed") this.turn(index, "box", now);
		if (now - this.stoodSince < BOXED_SECONDS || this.onFoot) return;
		this.onFoot = true;
		this.events.push({ kind: "out", cars: near });
	}

	// ── What they do about it ──────────────────────────────────────────────

	private tired(now: number): number {
		return math.clamp((now - this.startedAt - TIRES_AFTER) / TIRES_EVERY, 0, MOST_TIRED);
	}

	/** Faster while far behind, and no faster than you once they are close. */
	private pursues(mind: Mind, gap: number, you: You, now: number): number {
		const back = now < mind.restUntil - 1 ? SPENT_BACK : HANGS_BACK;
		const close = math.max(9, you.speed + (gap - back) * 0.8);
		const far = YOUR_TOP + math.clamp((gap - 22) * 0.16, 0, 15);
		const eased = now < mind.easyUntil ? EASY_TOP : 0;
		return math.max(12, math.min(close, far) - eased - this.tired(now));
	}

	private othersFor(index: number, cars: ReadonlyArray<Hunter>): Array<Hazard> {
		const { yaw } = cars[index].motion;
		const way = ahead(yaw);
		const out = [...this.ground.hazards];
		cars.forEach((other, at) => {
			if (at === index) return;
			const theirs = ahead(other.motion.yaw);
			out.push({ at: other.at, wide: 2.9, pace: other.real * (theirs.x * way.x + theirs.z * way.z) });
		});
		return out;
	}

	private orderFor(index: number, car: Hunter, you: You, seen: You, cars: ReadonlyArray<Hunter>, now: number): Order {
		const mind = this.minds[index];
		const { map, shut } = this.ground;
		const heading = ahead(car.motion.yaw);
		const hazards = this.othersFor(index, cars);
		const order = (way: ReadonlyArray<Spot>, most: number, stops = false, top = 54): Order => ({
			mood: mind.mood,
			errand: { way, most, stops },
			hazards,
			top,
		});
		const out = this.ground.wayOut?.(car.at);
		if (out !== undefined) return order([car.at, out], 32);
		if (mind.mood === "lost") return order(this.wanders(mind, car, heading), 20);
		if (mind.mood === "search") {
			const { lastSeen } = mind;
			const meets = mind.role === "cutter" ? this.cutsOff(mind, car, lastSeen, math.huge) : undefined;
			if (meets === undefined) return order(this.wanders(mind, car, heading), SEARCHES);
			return order(wayTo(map, car.at, map.corners[meets], shut, heading), SEARCHES);
		}
		if (mind.mood === "dazed") return order([car.at, seen.at], 0, true);
		const gap = distance(car.at, seen.at);
		const mine = seenFrom(you.at, you.yaw, car.at);
		const apart = math.abs(wrapAngle(car.motion.yaw - you.yaw));
		if (mind.mood === "box" || (this.onFoot && gap < BOX_NEAR * 1.5)) return this.boxes(index, car, you, order);
		this.mayCharge(index, car, you, seen, now);
		if (mind.mood === "winds up" || mind.mood === "charge") return this.charge(index, car, you, now, order);
		if (mind.role === "cutter") {
			const before = mine.front > 9 && mine.front < 48 && math.abs(mine.right) < 14 && apart < 0.9;
			if (mind.mood === "block" && (!before || now - mind.since > BLOCKS)) {
				this.turn(index, "chase", now);
				mind.restUntil = math.max(mind.restUntil, now + 3);
			} else if (mind.mood === "chase" && before && you.speed > 14 && now > mind.restUntil) {
				this.turn(index, "block", now);
				this.events.push({ kind: "blocks", car: index });
			}
			if (before) {
				// Across your bows while it lasts, and then out of the way again.
				const blocks = mind.mood === "block";
				const way = ahead(seen.yaw);
				const from = blocks ? seen.at : nearestStreet(map, car.at, shut).at;
				const on = mine.front + 26;
				const to = { x: from.x + way.x * on, z: from.z + way.z * on };
				return order([car.at, to], math.max(12, you.speed * (blocks ? 0.72 : 0.8)));
			}
			const meets = this.cutsOff(mind, car, seen, gap);
			if (meets !== undefined) {
				const at = map.corners[meets];
				const way = wayTo(map, car.at, at, shut, heading);
				// There first? Then he rolls up to the corner and no further, until you come past.
				const left = lengthOf(way);
				const yours = distance(seen.at, at) / math.max(10, seen.speed);
				return order(way, math.clamp(left / math.max(0.4, yours - 0.2), 12, 42 - this.tired(now)));
			}
		}
		const on = math.min(0.6, gap / 70);
		const way = ahead(seen.yaw + seen.slide);
		const lead = { x: seen.at.x + way.x * seen.speed * on, z: seen.at.z + way.z * seen.speed * on };
		const straight = isOpen(car.at, seen.at, this.ground.walls, 3.4);
		const open = straight && isOpen(seen.at, lead, this.ground.walls, 3);
		const to = open ? [car.at, lead] : straight ? [car.at, seen.at] : wayTo(map, car.at, seen.at, shut, heading);
		return order(to, this.pursues(mind, distance(car.at, you.at), you, now));
	}

	/** On to the corner you were heading for, and from there wherever they please. */
	private wanders(mind: Mind, car: Hunter, heading: Spot): ReadonlyArray<Spot> {
		const { map, shut } = this.ground;
		const { lastSeen } = mind;
		mind.looksAt ??= cornerAhead(map, lastSeen.at, ahead(lastSeen.yaw), shut);
		if (distance(car.at, map.corners[mind.looksAt]) < 15) {
			const { street } = nearestStreet(map, car.at, shut);
			const exits = exitsOf(map, mind.looksAt, street.id, shut);
			const exit = exits[this.rng.nextInteger(0, math.max(0, exits.size() - 1))];
			if (exit !== undefined) mind.looksAt = exit.from === mind.looksAt ? exit.to : exit.from;
		}
		return wayTo(map, car.at, map.corners[mind.looksAt], shut, heading);
	}

	/** Round you, a length away, and never touching. */
	private boxes(
		index: number,
		car: Hunter,
		you: You,
		order: (way: ReadonlyArray<Spot>, most: number, stops?: boolean) => Order,
	): Order {
		const way = ahead(you.yaw);
		const mine = seenFrom(you.at, you.yaw, car.at);
		const on = mine.front >= 0 ? 15 : -15;
		const at = { x: you.at.x + way.x * on, z: you.at.z + way.z * on };
		const near = distance(car.at, you.at);
		return order([car.at, at], math.clamp((near - 13) * 1.6, 0, 20), true);
	}

	/** The corner where he can be before you. Kept until you are past it. */
	private cutsOff(mind: Mind, car: Hunter, seen: You, gap: number): string | undefined {
		const { map, shut } = this.ground;
		const heading = ahead(seen.yaw);
		const corner = cornerAhead(map, seen.at, heading, shut);
		const studs = (to: string) => lengthOf(wayTo(map, car.at, map.corners[to], shut, ahead(car.motion.yaw)));
		const yours = distance(seen.at, map.corners[corner]);
		const behind = seenFrom(seen.at, seen.yaw, car.at).front < 0;
		// Close behind, the same way round: then he is simply one of two.
		if (gap < 42 && behind) {
			mind.meets = undefined;
			return undefined;
		}
		if (mind.meets === corner || mind.meets === undefined) {
			if (studs(corner) < yours + 12) {
				mind.meets = corner;
				return yours < 12 ? undefined : corner;
			}
		}
		const { street } = nearestStreet(map, seen.at, shut);
		let best: string | undefined;
		let least = math.huge;
		for (const exit of exitsOf(map, corner, street.id, shut)) {
			const beyond = exit.from === corner ? exit.to : exit.from;
			const mine = studs(beyond);
			const theirs = yours + distance(map.corners[corner], map.corners[beyond]);
			if (mine < theirs + 20 && mine < least) [best, least] = [beyond, mine];
		}
		mind.meets = best;
		return best;
	}

	// ── Coming at you ──────────────────────────────────────────────────────

	private mayCharge(index: number, car: Hunter, you: You, seen: You, now: number): void {
		const mind = this.minds[index];
		if (mind.mood !== "chase" || now < mind.restUntil || you.speed < 15) return;
		// One at a time, like everybody in this town.
		if (this.minds.some(({ mood }) => mood === "winds up" || mood === "charge" || mood === "block")) return;
		const { front, right } = seenFrom(you.at, you.yaw, car.at);
		if (-front < CHARGE_FROM[0] || -front > CHARGE_FROM[1] || math.abs(right) > 8) return;
		if (math.abs(wrapAngle(car.motion.yaw - you.yaw)) > 0.5 || math.abs(you.slide) > 0.15) return;
		const { map, shut, walls } = this.ground;
		if (!isOpen(car.at, seen.at, walls, 2.6)) return;
		const corner = map.corners[cornerAhead(map, you.at, ahead(you.yaw), shut)];
		if (distance(you.at, corner) < 34) return;
		this.turn(index, "winds up", now);
		this.events.push({ kind: "winds up", car: index });
	}

	private charge(
		index: number,
		car: Hunter,
		you: You,
		now: number,
		order: (way: ReadonlyArray<Spot>, most: number, stops?: boolean, top?: number) => Order,
	): Order {
		const mind = this.minds[index];
		const seen = this.trail[0].you;
		if (mind.mood === "winds up") {
			if (now - mind.since >= WINDS_UP) this.turn(index, "charge", now);
			return { ...order([car.at, seen.at], you.speed + 1), mood: mind.mood };
		}
		const contact = this.contact(car, you);
		const { front } = seenFrom(you.at, you.yaw, car.at);
		if (contact !== undefined) {
			this.events.push({ kind: "ram", car: index, shove: contact });
			this.mercy = math.min(MOST_MERCY, this.mercy + 1);
			this.rests(index, now);
		} else if (front > 2 || now - mind.since > CHARGES || you.speed < 8) {
			this.events.push({ kind: "missed", car: index });
			this.rests(index, now);
			this.shake(index, now);
		}
		const way = ahead(seen.yaw + seen.slide);
		const on = math.clamp(distance(car.at, seen.at) / math.max(8, CHARGE_GAIN), 0, 1) * 0.5 + REACTS * 0.6;
		const to = { x: seen.at.x + way.x * seen.speed * on, z: seen.at.z + way.z * seen.speed * on };
		const past = { x: to.x + way.x * 12, z: to.z + way.z * 12 };
		return order([car.at, to, past], math.min(CHARGE_TOP, you.speed + CHARGE_GAIN), false, CHARGE_TOP);
	}

	private rests(index: number, now: number): void {
		this.turn(index, "chase", now);
		const pause = CHARGE_REST + this.mercy * MERCY + this.rng.nextNumber() * 2;
		for (const mind of this.minds) mind.restUntil = math.max(mind.restUntil, now + pause * 0.55);
		this.minds[index].restUntil = now + pause;
	}

	/** Whether they touch a moment from now, and what that does to you. */
	private contact(car: Hunter, you: You): Shove | undefined {
		const on = (at: Spot, yaw: number, speed: number) => {
			const way = ahead(yaw);
			return { x: at.x + way.x * speed * FORETOLD, z: at.z + way.z * speed * FORETOLD };
		};
		const his = on(car.at, car.motion.yaw + car.motion.slide, car.real);
		const yours = on(you.at, you.yaw + you.slide, you.speed);
		if (overlap(carBox(his, car.motion.yaw), carBox(yours, you.yaw)) === undefined) return undefined;
		const { front, right } = seenFrom(you.at, you.yaw, car.at);
		const closing = math.max(0, car.real - you.speed);
		// Square from behind it only pushes. At a corner of the car it pushes aside as well.
		const square = -front > 9.5 ? 0.45 : 1;
		const side = math.abs(right) < 0.4 ? 0 : -math.sign(right) * square;
		return { side, takes: math.clamp(0.1 + closing * 0.012, 0.1, 0.26) };
	}

	/** You drove into one of them. Returns what it costs you. */
	public shunted(index: number, closing: number, now: number): Shove {
		const mind = this.minds[index];
		if (closing > 9 && mind.mood !== "lost") {
			this.turn(index, "dazed", now);
			mind.since = now - DAZED * 0.4;
			mind.restUntil = now + 4;
			this.impress("shunt", now);
			this.shake(index, now);
		}
		return { side: 0, takes: math.clamp(closing * 0.012, 0.04, 0.2) };
	}

	/** How long ago you last drove into something. */
	public sinceCrash(now: number): number {
		return now - this.crashedAt;
	}
}

/** From who looks to what they look at. */
export function yawBetween(from: Spot, to: Spot): number {
	return yawOf({ x: to.x - from.x, z: to.z - from.z });
}
