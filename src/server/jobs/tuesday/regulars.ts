/**
 * Twice on Tuesday, "The regulars": nobody runs here. Two regulars saw half
 * an exchange each. Pin both halves on Sal's map, follow the threads to the
 * one seat with a view of both, and see the whole thing in the pie cabinet.
 */

import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildPieces, clearAway } from "server/jobs/setDressing";
import { Actor, Look } from "server/jobs/tuesday/actor";
import { BodyPose, REACH_OUT, SHOUT, UPRIGHT } from "server/jobs/tuesday/poses";
import { buildDiner } from "server/jobs/tuesday/props";
import {
	buildEnvelope,
	buildMap,
	buildNumbers,
	buildPin,
	buildReflection,
	buildThreads,
	ENVELOPE_ROUTE,
	GlassHalf,
} from "server/jobs/tuesday/regularsProps";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildBlock } from "server/world/WorldBuilder";
import { distance } from "shared/carry/carryRules";
import {
	CLEARED,
	LANDMARKS,
	Landmark,
	LOOK_FROM,
	PIN_REACH,
	PIN_SPOTS,
	QUIET_CORNER,
	REGULARS_FACING,
	REGULARS_START,
	REGULARS_TRIM,
	ROOMS,
	SAL_STANDS,
	SEAT_NUMBERS,
	SEAT_REACH,
	SeatNumber,
	SEATS_AT,
	sees,
	TABLE,
	WITNESS_REACH,
	WITNESS_SPOTS,
} from "shared/jobs/regularsLayout";
import {
	askLabel,
	Look as Seen,
	lookLine,
	memoryLine,
	NAMES,
	OPENING,
	pinLabel,
	planRegulars,
	RegularsGame,
	taskFor,
	viewFrom,
	Witness,
	WITNESSES,
} from "shared/jobs/regularsRules";
import { Spot } from "shared/world/districtLayout";

const NORTH: Spot = { x: 0, z: -1 };
const LOOKS: Record<Witness, Look> = {
	dot: {
		name: "Dot",
		jacket: Color3.fromRGB(226, 112, 44),
		hat: Color3.fromRGB(150, 62, 30),
		pockets: false,
	},
	walt: {
		name: "Walt",
		jacket: Color3.fromRGB(134, 84, 176),
		hat: Color3.fromRGB(74, 48, 104),
		pockets: false,
	},
};
const SAL: Look = {
	name: "Sal",
	jacket: Color3.fromRGB(120, 168, 160),
	hat: Color3.fromRGB(240, 236, 224),
	pockets: false,
};
const THINKING: BodyPose = { RightUpperArm: [60, 0, -20], RightLowerArm: [100, 0, -20], Head: [10, 0, 0] };
const ENVELOPE_SPEED = 2.4;
const POINT_REACH = 6;

/** The nearest of these spots within reach. */
function nearest<T extends defined>(
	here: Spot,
	from: ReadonlyArray<T>,
	at: (each: T) => Spot,
	reach: number,
): T | undefined {
	let best: T | undefined;
	let gap = reach;
	for (const each of from) {
		const away = distance(here, at(each));
		if (away > gap) continue;
		best = each;
		gap = away;
	}
	return best;
}

export class RegularsJob implements Scenario {
	public readonly start = REGULARS_START;
	public readonly facing = REGULARS_FACING;
	public readonly leave = "Call Sal over";
	public readonly peaceful = true;
	private readonly play: RegularsGame;
	private level!: Folder;
	private readonly people = new Map<Witness, Actor>();
	private sal!: Actor;
	private readonly pins = new Map<Witness, Model>();
	private readonly threads = new Map<Witness, Model>();
	private reflection: Model | undefined;
	private way: Spot = QUIET_CORNER;

	constructor(private readonly scene: Scene) {
		this.play = new RegularsGame(planRegulars(scene.rng));
	}

	public build(): Instance {
		const { scene } = this;
		const { placement } = scene;
		const { room } = this.play.plan;
		this.level = buildDiner(placement);
		clearAway(this.level, CLEARED);
		for (const screen of ROOMS[room]) buildBlock(screen, placement, this.level);
		buildPieces(REGULARS_TRIM, placement, this.level);
		buildMap(placement, room, this.level);
		buildNumbers(placement, this.level);
		for (const who of WITNESSES) {
			this.people.set(who, new Actor(scene, LOOKS[who], this.level, WITNESS_SPOTS[who], NORTH));
		}
		this.sal = new Actor(scene, SAL, this.level, SAL_STANDS, { x: 0, z: 1 });
		return this.level;
	}

	public begin(): void {
		this.scene.say("Sal", OPENING);
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { play } = this;
		if (play.done) return undefined;
		const { held } = play;
		if (held !== undefined) {
			const place = nearest(here, LANDMARKS, (each) => PIN_SPOTS[each], PIN_REACH);
			if (place !== undefined) {
				const label = pinLabel(held, place);
				return { key: `pin ${place}`, label, seconds: 0, done: () => this.placePin(place) };
			}
		}
		const who = nearest(here, WITNESSES, (each) => WITNESS_SPOTS[each], WITNESS_REACH);
		const seat = play.canLook() ? nearest(here, SEAT_NUMBERS, (each) => LOOK_FROM[each], SEAT_REACH) : undefined;
		const closer =
			seat !== undefined &&
			(who === undefined || distance(here, LOOK_FROM[seat]) < distance(here, WITNESS_SPOTS[who]));
		if (seat !== undefined && closer) {
			return { key: `seat ${seat}`, label: `Look from seat ${seat}`, seconds: 0.4, done: () => this.look(seat) };
		}
		if (who === undefined || who === held) return undefined;
		return { key: `ask ${who}`, label: askLabel(who, play.pins.has(who)), seconds: 0, done: () => this.ask(who) };
	}

	private ask(who: Witness): void {
		const { play, scene } = this;
		const before = play.held;
		if (play.ask(who) === undefined) return;
		if (before !== undefined) this.showPin(before, undefined);
		this.showPin(who, undefined);
		this.pins.set(who, buildPin(who, scene.placement, undefined, this.level));
		this.clearGlass();
		this.people.get(who)?.act(REACH_OUT);
		scene.say(NAMES[who], memoryLine(play.plan, who));
	}

	private placePin(place: Landmark): void {
		const who = this.play.place(place);
		if (who === undefined) return;
		this.showPin(who, place);
		this.people.get(who)?.act(UPRIGHT);
	}

	/** Its threads go wherever the pin goes. */
	private showPin(who: Witness, place: Landmark | undefined): void {
		const { placement } = this.scene;
		this.pins.get(who)?.Destroy();
		this.threads.get(who)?.Destroy();
		this.pins.delete(who);
		this.threads.delete(who);
		if (place === undefined) return;
		this.pins.set(who, buildPin(who, placement, place, this.level));
		this.threads.set(who, buildThreads(who, placement, this.play.plan.room, place, this.level));
	}

	// ── The pie cabinet ────────────────────────────────────────────────────

	private clearGlass(): void {
		this.reflection?.Destroy();
		this.reflection = undefined;
	}

	private look(seat: SeatNumber): void {
		const { play, scene } = this;
		const seen = play.look(seat);
		if (seen === undefined) return;
		this.showGlass(seat, seen);
		scene.say(seen.kind === "seen" ? "In the pie cabinet" : "You see", lookLine(play.plan, seen));
		if (seen.kind !== "seen") return;
		this.way = LOOK_FROM[seat];
		const envelope = buildEnvelope(scene.placement, this.reflection!);
		scene.send(envelope, ENVELOPE_ROUTE, ENVELOPE_SPEED);
		for (const [, person] of this.people) person.act(THINKING);
		this.sal.act(SHOUT);
	}

	private showGlass(seat: SeatNumber, seen: Seen): void {
		const { plan, pins } = this.play;
		this.clearGlass();
		const halves = WITNESSES.map((who): GlassHalf => {
			const place = plan.places[who];
			const coat = who === "dot" ? "giver" : plan.taker === "west" ? "grey" : "cream";
			return { place, coat, lit: pins.get(who) === place && sees(plan.room, seat, place) };
		});
		this.reflection = buildReflection(this.scene.placement, halves, this.level);
		if (seen.kind === "wrong pin") this.people.get(seen.whose)?.act(THINKING);
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		for (const [, person] of this.people) person.step();
		this.sal.step();
	}

	/** Sent to a seat, a recruit says what can be seen from there. */
	public pointed(recruit: Body, at: Spot): string | undefined {
		const { scene, play } = this;
		if (play.done) return undefined;
		const seat = nearest(at, SEAT_NUMBERS, (each) => SEATS_AT[each], POINT_REACH);
		if (seat === undefined) return undefined;
		scene.on.crew.goHold(recruit.setup.id, scene.world(LOOK_FROM[seat]));
		return viewFrom(play, seat, LANDMARKS, recruit.stats.markSeconds > 0);
	}

	public exit(): Spot {
		return this.way;
	}

	public units(): number {
		return this.play.done ? 1 : 0;
	}

	public task(): string {
		return taskFor(this.play);
	}

	public goal(): Goal {
		const { play } = this;
		if (play.done) return { at: this.way, label: "Sal" };
		if (play.held === undefined) {
			const who = WITNESSES.find((each) => !play.pins.has(each));
			if (who !== undefined) return { at: WITNESS_SPOTS[who], label: NAMES[who] };
		}
		return { at: { x: (TABLE.x0 + TABLE.x1) / 2, z: (TABLE.z0 + TABLE.z1) / 2 }, label: "Sal's map" };
	}
}
