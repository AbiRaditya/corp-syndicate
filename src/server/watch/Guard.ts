/**
 * One person on watch: their round, their legs, and what they do when something
 * is not right. How sure they are is worked out in shared/watch/attention.ts.
 * Everything they do is a short list of steps, one after the other.
 */

import { Body } from "server/services/FighterService";
import { apart, floored, footing, sameFloor, WatchTools } from "server/watch/tools";
import { speak } from "server/world/Speech";
import { isUp } from "shared/combat/combatRules";
import { GestureId, writeGesture } from "shared/family/home/gestures";
import { Rng } from "shared/rng";
import { FighterAttribute } from "shared/tags";
import { Attention } from "shared/watch/attention";
import { WatchState } from "shared/watch/events";
import {
	GIVES_UP,
	GREETS,
	ON_THE_PHONE,
	pick,
	SEARCHES,
	SEARCHES_ANYWAY,
	SHRUGS,
	TURNS,
	WOKEN,
} from "shared/watch/lines";
import { GuardPlan, Stop } from "shared/watch/plan";
import { At, Eyes } from "shared/watch/senses";

const STROLL = 7;
const GOES_TO_LOOK = 8.5;
const SEARCHES_AT = 11;
const RUNS = 17;
const USUALLY_STAYS = 4;
const THERE = 2.4;
/** Time to turn round and say so, before they come over. This is when somebody can still step back. */
const TURNS_SECONDS = 1.1;
/** What they look at is somewhere else now. */
const MOVED_ON = 6;
/** Longer than this for anything, and they go on with the next. */
const MOST_WALK_SECONDS = 14;
/** Radians a second. Nobody spins round. */
const TURNS_AT = 4.2;
const SHOWS_STEPS = 50;
/** How often somebody with something on their mind says so at a stop. */
const MUTTERS = 0.45;
const IDLES: ReadonlyArray<GestureId> = ["yawn", "stretch", "check watch", "hum", "tap foot"];

/** One thing they do. */
export interface Step {
	readonly to?: At;
	readonly pace?: number;
	/** What they turn to, and how far off that, in degrees. */
	readonly faces?: { readonly x: number; readonly z: number };
	readonly aside?: number;
	readonly act?: GestureId;
	readonly says?: string;
	/** How long they stay with it, once they are there. */
	readonly seconds?: number;
	readonly done?: () => void;
}

export class Guard {
	public readonly mind = new Attention();
	public asleep = false;
	/** Somebody has an arm round them. */
	public held = false;
	/** They have seen through somebody's borrowed clothes. */
	public sawThrough = false;
	/** This time it has already been counted that they noticed. */
	public counted = false;
	/** Colleagues they have found already. */
	public readonly found = new Set<string>();
	/** When they may have another chat, and say hello again. */
	public chatsFrom = 0;
	public greetsFrom = 0;
	/** What to do when they get to what they heard, such as answering a phone. */
	public answers: ReadonlyArray<string> | undefined;
	private steps: ReadonlyArray<Step> = [];
	private index = 0;
	private stepSince = 0;
	private arrivedAt: number | undefined;
	private stop = -1;
	private turns = 0;
	private lastLine: string | undefined;
	private goal: At | undefined;
	private align: AlignOrientation | undefined;

	constructor(
		public readonly id: string,
		public readonly plan: GuardPlan,
		private readonly round: ReadonlyArray<Stop>,
		private readonly on: WatchTools,
		private readonly rng: Rng,
	) {
		this.chatsFrom = os.clock() + 6 + rng.nextNumber() * 10;
	}

	public body(): Body | undefined {
		return this.on.fighters.get(this.id);
	}

	/** On their feet and with their eyes open. */
	public isAwake(): boolean {
		const body = this.body();
		return body !== undefined && !this.asleep && isUp(body.fighter);
	}

	public isFree(): boolean {
		return this.isAwake() && this.mind.alert === "calm" && !this.held;
	}

	public eyes(body: Body): Eyes {
		const { X, Z } = body.root.CFrame.LookVector;
		return { at: footing(body), facing: { x: X, z: Z }, searching: this.mind.alert !== "calm" };
	}

	/** One line, and not the same as last time. */
	public say(lines: ReadonlyArray<string>): string {
		const line = pick(lines, this.rng.nextNumber(), this.lastLine);
		this.lastLine = line;
		const body = this.body();
		if (body !== undefined) speak(body.model, line);
		return line;
	}

	public show(state: WatchState): void {
		const record = this.body()?.record;
		if (record === undefined) return;
		const level = math.floor(this.mind.level * SHOWS_STEPS + 0.5) / SHOWS_STEPS;
		if (record.GetAttribute(FighterAttribute.Alert) !== state) record.SetAttribute(FighterAttribute.Alert, state);
		if (record.GetAttribute(FighterAttribute.Notice) !== level) record.SetAttribute(FighterAttribute.Notice, level);
	}

	// ── Steps ──────────────────────────────────────────────────────────────

	/** Drop whatever they were doing and do this instead. */
	public run(steps: ReadonlyArray<Step>): void {
		this.steps = steps;
		this.index = -1;
		this.next();
	}

	/** Call it a few times a second. */
	public step(): void {
		const body = this.body();
		if (body === undefined || !isUp(body.fighter) || this.asleep || this.held) return;
		const now = os.clock();
		const step = this.steps[this.index] as Step | undefined;
		if (step === undefined) {
			this.goOn();
			return;
		}
		if (step.to !== undefined && this.arrivedAt === undefined) {
			const here = footing(body);
			const there = apart(here, step.to) < THERE && sameFloor(here, step.to);
			if (!there && now - this.stepSince < MOST_WALK_SECONDS) return;
			this.arrivedAt = now;
			this.settle(body, step);
		}
		if (now - (this.arrivedAt ?? this.stepSince) < (step.seconds ?? 0)) return;
		step.done?.();
		// Being done may have given them something else to do.
		if (this.steps[this.index] === step) this.next();
	}

	private next(): void {
		this.index += 1;
		this.stepSince = os.clock();
		this.arrivedAt = undefined;
		const step = this.steps[this.index] as Step | undefined;
		const body = this.body();
		if (step === undefined || body === undefined) return;
		if (step.to !== undefined) {
			this.goal = step.to;
			this.release();
			this.look(undefined);
			this.on.crew.guide(this.id, {
				at: step.to,
				floor: step.to.y,
				pace: step.pace ?? STROLL,
				sneaks: false,
			});
			return;
		}
		this.stand(body);
		this.settle(body, step);
	}

	private stand(body: Body): void {
		const { x, y, z } = footing(body);
		this.on.crew.guide(this.id, { at: { x, z }, floor: y, pace: STROLL, sneaks: false });
	}

	private settle(body: Body, { faces, aside, act, says }: Step): void {
		if (faces !== undefined) this.turnTo(body, faces, aside ?? 0);
		this.act(act);
		if (says !== undefined) speak(body.model, says);
	}

	public act(gesture: GestureId | undefined): void {
		this.turns += 1;
		const mood = gesture !== undefined ? writeGesture(gesture, this.turns) : undefined;
		this.on.crew.perform(this.id, mood);
	}

	/** Their whole body turns, because that is what everybody judges by. The engine does it, a little at a time. */
	private turnTo({ root }: Body, { x, z }: { readonly x: number; readonly z: number }, aside: number): void {
		const way = new Vector3(x - root.Position.X, 0, z - root.Position.Z);
		if (way.Magnitude < 0.5) return;
		let { align } = this;
		if (align === undefined || align.Parent !== root) {
			const middle = new Instance("Attachment");
			middle.Name = "WatchTurn";
			middle.Parent = root;
			align = new Instance("AlignOrientation");
			align.Mode = Enum.OrientationAlignmentMode.OneAttachment;
			align.Attachment0 = middle;
			align.MaxAngularVelocity = TURNS_AT;
			align.MaxTorque = 1e6;
			align.Responsiveness = 30;
			align.Parent = root;
			this.align = align;
		}
		align.CFrame = CFrame.lookAt(Vector3.zero, way).mul(CFrame.Angles(0, math.rad(aside), 0));
		align.Enabled = true;
	}

	/** Their feet take over again. */
	public release(): void {
		if (this.align !== undefined) this.align.Enabled = false;
	}

	/** Eyes and head, on top of where they face. */
	private look(at: At | undefined): void {
		const eyes = at !== undefined ? new Vector3(at.x, at.y + 3.5, at.z) : undefined;
		this.body()?.record.SetAttribute(FighterAttribute.Eyes, eyes);
	}

	// ── A quiet night ──────────────────────────────────────────────────────

	/** On to the next stop of the round. */
	private goOn(): void {
		if (this.mind.alert !== "calm") return;
		this.stop = (this.stop + 1) % this.round.size();
		const stop = this.round[this.stop];
		const at = floored(stop);
		const stays = stop.stays ?? USUALLY_STAYS;
		const ahead = stop.looksAt ?? { x: at.x, z: at.z - 20 };
		const idle = IDLES[this.rng.nextInteger(0, IDLES.size() - 1)];
		// Left, right and straight on again: whoever watches them knows when to go.
		const side = this.rng.nextNumber() < 0.5 ? 1 : -1;
		const share = math.max(0.8, stays / 4);
		const { mutters, pace } = this.plan;
		const says =
			mutters !== undefined && this.rng.nextNumber() < MUTTERS ? pick(mutters, this.rng.nextNumber()) : undefined;
		this.run([
			{ to: at, pace, faces: ahead, act: undefined, says, seconds: share },
			{ faces: ahead, aside: 48 * side, seconds: share },
			{ faces: ahead, aside: -48 * side, seconds: share },
			{ faces: ahead, act: idle, seconds: share },
		]);
	}

	/** Back to their round, from wherever they are. */
	public resume(): void {
		this.look(undefined);
		this.answers = undefined;
		// The stop they were on their way to, or at.
		this.stop = (this.stop + this.round.size() - 1) % this.round.size();
		this.run([]);
	}

	public greet(at: At): void {
		this.look(at);
		this.say(GREETS);
		this.act("nod");
	}

	// ── Something is not right ─────────────────────────────────────────────

	/** They have just become curious, or started to search. */
	public worry(spots: ReadonlyArray<At>): void {
		const { about, alert, cause } = this.mind;
		const body = this.body();
		if (about === undefined || body === undefined) return;
		this.look(about);
		const searching = alert === "searching";
		const lines = searching ? (SEARCHES[cause] ?? SEARCHES_ANYWAY) : TURNS[cause];
		const says = pick(lines, this.rng.nextNumber(), this.lastLine);
		this.lastLine = says;
		const gives: Step = { act: searching ? "slump" : "shrug", seconds: 1, done: () => this.calmDown() };
		if (!searching) {
			this.run([{ faces: about, act: "peer", says, seconds: TURNS_SECONDS }, ...this.lookInto(about), gives]);
			return;
		}
		const beyond = spots.reduce<Array<Step>>((all, spot) => {
			for (const each of this.lookAround(spot, SEARCHES_AT)) all.push(each);
			return all;
		}, []);
		const first: Step = { faces: about, act: "point", says, seconds: TURNS_SECONDS * 0.7 };
		this.run([first, ...this.lookAround(about, SEARCHES_AT), ...beyond, gives]);
	}

	private lookInto(about: At): ReadonlyArray<Step> {
		const { answers } = this;
		if (answers === undefined) return this.lookAround(about, GOES_TO_LOOK);
		const says = pick(answers.size() > 0 ? answers : ON_THE_PHONE, this.rng.nextNumber());
		return [
			{ to: about, pace: GOES_TO_LOOK, faces: about, seconds: 0.3 },
			{ faces: about, act: "phone", says, seconds: 5 },
		];
	}

	/** Walk over, look left, look right. */
	private lookAround(at: At, pace: number): ReadonlyArray<Step> {
		const body = this.body();
		const from = body !== undefined ? footing(body) : at;
		const beyond = { x: at.x * 2 - from.x, z: at.z * 2 - from.z };
		return [
			{ to: at, pace, faces: beyond, seconds: 0.5 },
			{ faces: beyond, aside: 62, act: "peek", seconds: 0.9 },
			{ faces: beyond, aside: -62, seconds: 0.9 },
		];
	}

	/** What they are after is somewhere else than where they are going. */
	public follows(): boolean {
		const { about } = this.mind;
		return about !== undefined && (this.goal === undefined || apart(about, this.goal) > MOVED_ON);
	}

	public redirect(): void {
		const { about } = this.mind;
		if (about === undefined) return;
		this.look(about);
		const gives: Step = { act: "shrug", seconds: 1, done: () => this.calmDown() };
		const pace = this.mind.alert === "searching" ? SEARCHES_AT : GOES_TO_LOOK;
		this.run([...this.lookAround(about, pace), gives]);
	}

	private calmDown(): void {
		this.say(this.mind.alert === "searching" ? GIVES_UP : SHRUGS);
		this.mind.giveUp();
		this.counted = false;
		this.sawThrough = false;
		this.resume();
	}

	/** Off to a bell as fast as they can. */
	public runTo(at: At, says: string, last: Step): void {
		this.look(undefined);
		this.run([{ seconds: 0, says }, { to: at, pace: RUNS, faces: at, seconds: 0.1 }, last]);
	}

	// ── Sleep ──────────────────────────────────────────────────────────────

	/** Held from behind, or let go of again. */
	public hold(on: boolean): void {
		const body = this.body();
		if (body === undefined || this.held === on) return;
		if (on) {
			this.run([]);
			this.release();
			this.look(undefined);
			this.stand(body);
			this.act("nod off");
		}
		this.held = on;
	}

	/** Gently down to the floor. Nobody is hurt, and nobody is in any fight. */
	public sleep(): void {
		const body = this.body();
		if (body === undefined) return;
		this.release();
		this.look(undefined);
		this.held = false;
		this.asleep = true;
		this.mind.level = 0;
		body.fighter.sittingOut = true;
		this.on.fighters.refresh(this.id);
	}

	public wake(): void {
		if (!this.asleep) return;
		this.asleep = false;
		this.on.fighters.recover(this.id);
		this.mind.giveUp();
		this.mind.wary = 1;
		this.run([
			{ act: "startled", seconds: 0.7 },
			{ act: "stretch", says: pick(WOKEN, this.rng.nextNumber()), seconds: 1.6 },
		]);
	}
}
