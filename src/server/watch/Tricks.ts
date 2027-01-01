/** What a Boss can do to get past people on watch: hide, distract them, borrow clothes, and put somebody to sleep. */

import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { Coat } from "server/watch/Coat";
import { behind } from "server/watch/Errands";
import { Ground } from "server/watch/Ground";
import { Guard } from "server/watch/Guard";
import { apart, footing, sameFloor, upright, WatchTools } from "server/watch/tools";
import { isUp } from "shared/combat/combatRules";
import { FighterAttribute } from "shared/tags";
import { Cause, Hint } from "shared/watch/attention";
import { NODS_OFF } from "shared/watch/lines";
import { Gadget, HidingPlace } from "shared/watch/plan";
import { At, NoiseKind } from "shared/watch/senses";
import { arcAt, flightSeconds, TOSS_AGAIN, within } from "shared/watch/toss";

const Workspace = game.GetService("Workspace");

const FLAT = new Vector3(1, 0, 1);
/** Putting somebody to sleep: this near, and behind them. */
const LULL_REACH = 4.6;
const LULL_SECONDS = 1.2;
const LULL = "lull:";
const STANDS_BEHIND = 1.9;
/** Behind them starts a good way past their shoulder: what is in the corner of their eye does not count. */
const NOT_IN_FRONT = math.cos(math.rad(100));
/** Seen this short a time before hiding, hiding does not help. */
const SEEN_SECONDS = 0.7;
const LEAVES_HIDING = 1.6;
const DRESS_SECONDS = 1;
const CREW_DRESSES_WITHIN = 40;

/** Something that can be heard. */
export interface Sound {
	readonly kind: NoiseKind;
	readonly at: At;
	readonly cause: Cause;
	/** Only the nearest goes and sees to it, and says this. */
	readonly says?: ReadonlyArray<string>;
}

/** What comes of it. */
interface Does {
	readonly hears: (sound: Sound) => void;
	readonly feels: (guard: Guard, hint: Hint) => void;
	readonly sleeps: (guard: Guard) => void;
}

export class Tricks {
	/** Where the Boss hides, and whether somebody saw them go in. */
	public hiding: { readonly place: HidingPlace; readonly at: At; known: boolean } | undefined;
	public lulling: Guard | undefined;
	public tossedAt = -math.huge;
	/** When somebody last had their eyes on the Boss. */
	public seenAt = -math.huge;
	private readonly busy = new Map<Gadget, { till: number; again: number }>();

	constructor(
		private readonly on: WatchTools,
		private readonly ground: Ground,
		private readonly guards: ReadonlyArray<Guard>,
		public readonly coat: Coat | undefined,
		private readonly does: Does,
	) {}

	public isHidden(): boolean {
		return this.hiding !== undefined && !this.hiding.known;
	}

	public isDark(at: At): boolean {
		const { ground } = this;
		if (ground.plan.dark?.some((corner) => ground.isIn(at, corner)) === true) return true;
		for (const [{ dark }, { till }] of this.busy)
			if (till > 0 && dark !== undefined && ground.isIn(at, dark)) return true;
		return this.ground.scene.isUnlit(at) || this.on.combat.isDark(upright(at));
	}

	/** Nothing of it goes home with anybody. */
	public end(): void {
		this.letGo();
		this.comeOut();
		this.coat?.takeAllOff();
		for (const [gadget, { till }] of this.busy) if (till > 0) gadget.stopped?.();
		this.busy.clear();
	}

	public choreFor(boss: Body): Chore | undefined {
		const at = footing(boss);
		const lull = this.lullChore(boss, at);
		if (lull !== undefined) return lull;
		if (this.hiding !== undefined)
			return { key: "come out", label: "Come out", seconds: 0, done: () => this.comeOut() };
		return this.gadgetChore(at) ?? this.hideChore(boss, at) ?? this.coatChore(boss, at);
	}

	private lullChore(boss: Body, at: At): Chore | undefined {
		const guard = this.lulling ?? this.guards.find((each) => this.isBehind(each, at));
		const body = guard?.body();
		if (guard === undefined || body === undefined || guard.asleep || guard.mind.alert === "alarmed")
			return undefined;
		if (apart(at, footing(body)) > LULL_REACH + 1.5) return undefined;
		return {
			key: `${LULL}${guard.id}`,
			label: `Put ${guard.plan.name} to sleep`,
			seconds: LULL_SECONDS,
			done: () => {
				this.letGo();
				this.does.sleeps(guard);
				this.gesture(boss, "brush off", 1.2);
			},
		};
	}

	private isBehind(guard: Guard, at: At): boolean {
		const body = guard.body();
		if (body === undefined || !guard.isAwake() || guard.held || guard.mind.alert === "alarmed") return false;
		const there = footing(body);
		if (apart(at, there) > LULL_REACH || !sameFloor(at, there)) return false;
		const { LookVector } = body.root.CFrame;
		const way = new Vector3(at.x - there.x, 0, at.z - there.z);
		return way.Magnitude > 0.1 && way.Unit.Dot(LookVector) < NOT_IN_FRONT;
	}

	/** The button went down, or up too soon. */
	public watchHands(boss: Body | undefined): void {
		const doing = boss !== undefined ? this.on.hands.doing(boss.setup.id) : undefined;
		const id = doing?.sub(1, LULL.size()) === LULL ? doing.sub(LULL.size() + 1) : undefined;
		if (this.lulling?.id === id) return;
		const before = this.lulling;
		this.letGo();
		if (before !== undefined && boss !== undefined && before.isAwake()) {
			// Wide awake again, and not amused.
			this.does.feels(before, { adds: 0.7, at: footing(boss), cause: "steps", sure: true });
		}
		const guard = this.guards.find((each) => each.id === id);
		const body = guard?.body();
		if (guard === undefined || body === undefined || boss === undefined) return;
		this.lulling = guard;
		guard.hold(true);
		guard.say(NODS_OFF);
		this.comeOut();
		const { x, y, z } = behind(body, STANDS_BEHIND);
		const back = new Vector3(x, body.root.Position.Y, z);
		// Somebody with their back to a wall is held from where the Boss stands.
		const room = this.on.combat.clearLine(body.root.Position, back.add(back.sub(body.root.Position).Unit));
		if (room) this.on.fighters.place(boss.setup.id, { x, z }, y, body.root.CFrame.LookVector.mul(FLAT));
		else this.on.combat.face(boss, body.root.Position.sub(boss.root.Position));
		boss.record.SetAttribute(FighterAttribute.Mood, "lull");
		// Nobody walks off in the middle of a lullaby.
		this.on.fighters.root(boss.setup.id, true);
	}

	public letGo(): void {
		const guard = this.lulling;
		if (guard === undefined) return;
		this.lulling = undefined;
		guard.hold(false);
		const boss = this.ground.scene.boss();
		if (boss === undefined) return;
		boss.record.SetAttribute(FighterAttribute.Mood, undefined);
		this.on.fighters.root(boss.setup.id, false);
	}

	private gadgetChore(at: At): Chore | undefined {
		const gadget = this.ground.plan.gadgets?.find((each) => !this.busy.has(each) && this.ground.isNear(at, each));
		if (gadget === undefined) return undefined;
		const { id, label, seconds } = gadget;
		return { key: `gadget:${id}`, label, seconds: seconds ?? 0.5, done: () => this.touch(gadget) };
	}

	private touch(gadget: Gadget): void {
		const now = os.clock();
		this.busy.set(gadget, { till: now + gadget.lasts, again: now + gadget.lasts + gadget.again });
		gadget.started?.();
		const at = this.ground.world(gadget);
		if (gadget.noise === undefined) return;
		this.ground.tell({ kind: "gadget", at: upright(at), noise: gadget.noise, seconds: gadget.lasts });
		this.does.hears({ kind: gadget.noise, at, cause: "noise", says: gadget.says ?? [] });
	}

	public runGadgets(now: number): void {
		for (const [gadget, each] of this.busy) {
			if (each.till > 0 && now >= each.till) {
				each.till = 0;
				gadget.stopped?.();
			}
			if (now >= each.again) this.busy.delete(gadget);
		}
	}

	private hideChore(boss: Body, at: At): Chore | undefined {
		const place = this.ground.plan.hiding?.find((each) => this.ground.isNear(at, each));
		if (place === undefined) return undefined;
		return { key: "hide", label: `Hide ${place.where}`, seconds: 0, done: () => this.hide(boss, place) };
	}

	private hide(boss: Body, place: HidingPlace): void {
		if (this.hiding !== undefined) return;
		const at = this.ground.world(place);
		const known = os.clock() - this.seenAt < SEEN_SECONDS;
		this.hiding = { place, at, known };
		this.on.fighters.place(boss.setup.id, at, at.y, boss.root.CFrame.LookVector.mul(FLAT));
		boss.record.SetAttribute(FighterAttribute.Mood, "hide");
		boss.record.SetAttribute(FighterAttribute.Hidden, !known);
	}

	public comeOut(): void {
		if (this.hiding === undefined) return;
		this.hiding = undefined;
		const record = this.ground.scene.boss()?.record;
		record?.SetAttribute(FighterAttribute.Mood, undefined);
		record?.SetAttribute(FighterAttribute.Hidden, undefined);
	}

	/** Moving gets them out. Once nobody is looking for them any more, a place is as good as new. */
	public watchHiding(boss: Body | undefined): void {
		const { hiding } = this;
		if (hiding === undefined) return;
		if (boss === undefined || !isUp(boss.fighter) || apart(footing(boss), hiding.at) > LEAVES_HIDING) {
			this.comeOut();
			return;
		}
		if (!hiding.known || this.guards.some((guard) => guard.mind.alert !== "calm" || guard.mind.level > 0)) return;
		hiding.known = false;
		boss.record.SetAttribute(FighterAttribute.Hidden, true);
	}

	private coatChore(boss: Body, at: At): Chore | undefined {
		const { clothes } = this.ground.plan;
		const { coat } = this;
		if (clothes === undefined || coat === undefined || !this.ground.isNear(at, clothes.at)) return undefined;
		const on = coat.isOn(boss);
		return {
			key: `coat:${on}`,
			label: on ? "Change back" : `Put on ${clothes.title}`,
			seconds: DRESS_SECONDS,
			done: () => {
				for (const body of [boss, ...this.ground.scene.crew()]) {
					if (apart(at, footing(body)) > CREW_DRESSES_WITHIN) continue;
					if (on) coat.takeOff(body);
					else coat.putOn(body);
				}
			},
		};
	}

	/** Something small, thrown to where the Boss looks. What is in the way stops it. */
	public toss(boss: Body, aim: Vector3): void {
		const now = os.clock();
		if (now - this.tossedAt < TOSS_AGAIN) return;
		if (!isUp(boss.fighter) || this.on.fighters.isHolding(boss.setup.id)) return;
		this.tossedAt = now;
		const hand = boss.root.Position.add(new Vector3(0, 1, 0));
		const params = this.on.combat.sceneryOnly();
		const to = within(hand, aim);
		let [at, last] = [to, hand];
		for (let share = 0.1; share <= 1.01; share += 0.1) {
			const ahead = arcAt(hand, to, math.min(1, share));
			const hit = Workspace.Raycast(last, ahead.sub(last), params);
			if (hit !== undefined) {
				// Off the wall and down to the floor in front of it.
				at = hit.Position.add(hit.Normal.mul(0.6));
				break;
			}
			last = ahead;
		}
		const floor = Workspace.Raycast(at.add(new Vector3(0, 0.5, 0)), new Vector3(0, -60, 0), params);
		if (floor !== undefined) at = floor.Position;
		const seconds = flightSeconds(hand, at);
		this.on.combat.face(boss, at.sub(hand));
		this.gesture(boss, "throw", 0.7);
		this.ground.tell({ kind: "toss", from: hand, to: at, seconds });
		task.delay(seconds, () => this.does.hears({ kind: "toss", at: { x: at.X, y: at.Y, z: at.Z }, cause: "toss" }));
	}

	private gesture({ record }: Body, mood: string, seconds: number): void {
		record.SetAttribute(FighterAttribute.Mood, `${mood}#${math.floor(os.clock() * 10) % 100}`);
		const mine = record.GetAttribute(FighterAttribute.Mood);
		task.delay(seconds, () => {
			if (record.GetAttribute(FighterAttribute.Mood) !== mine) return;
			record.SetAttribute(FighterAttribute.Mood, this.hiding !== undefined ? "hide" : undefined);
		});
	}
}
