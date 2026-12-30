/**
 * One game of pool, between two of the family or between the Boss and one of
 * them. Whoever it is, the balls really roll. What makes it a game with this
 * person and nobody else is in minds.ts.
 */

import { isLoud, PoolTable } from "server/world/PoolTable";
import { TraitId } from "shared/family/familyTypes";
import { REACTIONS } from "shared/family/home/reactions";
import { Act } from "shared/family/home/solo";
import { calm, cheatOf, MINDS, Moment, Plan, planOf, Temper } from "shared/family/pool/minds";
import { besideTable, standFor, STRIKES_AFTER } from "shared/family/pool/stance";
import { Move, moveAfter, movesBefore, Style, styleOf } from "shared/family/pool/style";
import { Ball, EIGHT, FASTEST, Flat, long, Result, Stroke, unit, WHITE } from "shared/family/pool/physics";
import { Frame, hasRoomFor, judge, lateFrame, ownBalls, rack, Turn, Verdict } from "shared/family/pool/rules";
import { HARDEST, PoolShot, PoolView } from "shared/family/pool/view";
import { Rng } from "shared/rng";

export interface Seat {
	/** Missing for the Boss. */
	readonly recruit?: { readonly id: number; readonly trait: TraitId };
	readonly name: string;
}

export interface Aimed {
	readonly white: Flat;
	readonly way: Flat;
	readonly style: Style;
}

/** What the hall does for a game. Places are measured from the middle of the table. */
export interface Floor {
	readonly act: (who: Seat, act: Act) => void;
	readonly walk: (who: Seat, to: Flat, looks: Flat) => void;
	/** Bent over the table for this shot, or upright again. */
	readonly aims: (who: Seat, shot: Aimed | undefined) => void;
	/** A hand on this ball, or off the table again. */
	readonly touches: (who: Seat, ball: Model | undefined) => void;
	readonly bodyOf: (who: Seat) => Model | undefined;
	readonly isThere: (who: Seat) => boolean;
	/** Whether somebody could stand there without getting in anybody else's way. */
	readonly isFree: (who: Seat, at: Flat) => boolean;
	readonly tell?: (view: PoolView) => void;
	readonly won: (who: Seat, against: Seat) => void;
	/** Somebody who only happens to be there has seen something worth a word. */
	readonly remark: (good: boolean) => void;
}

type Phase = "sneaks" | "plans" | "walks" | "asleep" | "thinks" | "strikes" | "rolls" | "takes it in" | "boss" | "over";

/** What the player's screen makes of it. */
const SHOWN: Record<Phase, PoolView["phase"]> = {
	...{ sneaks: "theirs", plans: "theirs", walks: "theirs", asleep: "theirs", thinks: "theirs", strikes: "theirs" },
	...{ rolls: "rolling", "takes it in": "after", boss: "yours", over: "over" },
};

/** They stay down for a moment after they have hit it. */
const STAYS_DOWN = 0.9;
/** A ball under somebody's hand. */
const SLIDES = 0.9;
/** The other one reacts a moment later, as people do. */
const NOTICES = 0.7;
const TAKES_IN = 1.9;
/** What they do beforehand is most of the thinking already, and somebody is waiting. */
const PAUSE = 0.35;
const SLEEPS = 7;
const WALKS_AT_MOST = 7;
/** The Boss hears about it when it takes this long. */
const PATIENCE = 14;
const MOST_SHOTS_AMONG_THEMSELVES = 8;
/** Nobody pictures a shot for longer than this. */
const PLANS_AT_MOST = 4;
const POCKET_NAMES = ["far left", "far right", "near left", "near right", "left middle", "right middle"];
const AFTERWARDS = 14;

export class PoolGame {
	private frame: Frame;
	private readonly tempers: readonly [Temper, Temper] = [calm(), calm()];
	private phase: Phase = "walks";
	private until = 0;
	private plan: Plan | undefined;
	private result: Result | undefined;
	private called: number | undefined;
	private launched = false;
	private shots = 0;
	private note = "";
	private asleep = false;
	/** Cautious ones look at it from the other side first. */
	private lookedTwice = false;
	private sneaksTo: { readonly from: Ball; readonly to: Ball } | undefined;
	private lastLine = "";
	private readonly later = new Array<{ readonly at: number; readonly run: () => void }>();
	public over = false;

	constructor(
		private readonly seats: readonly [Seat, Seat],
		private readonly slate: PoolTable,
		private readonly floor: Floor,
		private readonly rng: Rng,
		private begins: Turn = 0,
		/** Halfway between the two tables. */
		private readonly aisle = slate.middle.X + 7,
	) {
		this.frame = this.fresh();
		slate.show(this.frame.balls);
		if (!this.withBoss()) return;
		this.note = `${seats.find((each) => each.recruit !== undefined)?.name} is coming over.`;
		this.tell();
	}

	public middle(): Vector3 {
		return this.slate.middle;
	}

	/** The side of the table the camera does not hang over: 1 or -1, along x. */
	public away(): number {
		return this.slate.middle.X < this.aisle ? -1 : 1;
	}

	private withBoss(): boolean {
		return this.seats.some((each) => each.recruit === undefined);
	}

	private fresh(): Frame {
		return this.withBoss() ? rack(this.rng, this.begins) : lateFrame(this.rng, this.begins);
	}

	/** Everybody has a cue, and the first one may begin. */
	public start(now: number): void {
		this.note = this.withBoss() ? "Your break." : "";
		this.next(now);
	}

	// ── Whose turn it is ───────────────────────────────────────────────────

	private player(): Seat {
		return this.seats[this.frame.turn];
	}
	private other(): Seat {
		return this.seats[1 - this.frame.turn];
	}
	public white(): Ball {
		return this.frame.balls.find(({ id }) => id === WHITE)!;
	}

	private next(now: number): void {
		const { frame, rng } = this;
		const player = this.player();
		const { recruit } = player;
		this.lookedTwice = false;
		this.asleep = false;
		if (recruit === undefined) {
			this.go("boss", now + PATIENCE);
			this.floor.act(this.other(), { seconds: 5, eyes: "boss" });
			return;
		}
		const temper = this.tempers[frame.turn];
		if (recruit.trait === "sleepyhead" && rng.nextNumber() < 0.55) {
			this.asleep = true;
			this.note = this.withBoss() ? `${player.name} is asleep. Wake them up.` : "";
			this.floor.act(player, { seconds: SLEEPS, gesture: "dozing", line: "Zzz..." });
			this.go("asleep", now + (this.withBoss() ? SLEEPS : 2.6));
			return;
		}
		if (recruit.trait === "prankster" && !temper.cheated && this.shots > 2 && this.cheat(now)) return;
		this.think(recruit.trait);
	}

	/** Some of them picture a few shots first. That takes real work, so it is spread out. */
	private think(trait: TraitId): void {
		const { frame } = this;
		this.go("plans", os.clock() + PLANS_AT_MOST);
		task.spawn(() => {
			const plan = planOf(trait, frame, this.tempers[frame.turn], this.rng, () => task.wait());
			if (this.over || this.frame !== frame || this.phase !== "plans") return;
			this.plan = plan;
			// In hand: they put it where they want it, and everybody can see that.
			if (plan.from !== undefined) this.putWhite(plan.from);
			this.walkUp(os.clock(), plan.stroke);
		});
	}

	private putWhite({ x, z }: Flat): void {
		const balls = this.frame.balls.map((each) => (each.id === WHITE ? { ...each, x, z } : each));
		this.frame = { ...this.frame, balls };
		this.slate.show(balls);
	}

	/** To where they can play it from. */
	private walkUp(now: number, { x, z }: Flat): void {
		const way = unit({ x, z });
		const white = this.white();
		const player = this.player();
		const at = standFor(white, way, (spot) => this.floor.isFree(player, spot));
		this.floor.walk(player, at, white);
		this.go("walks", now + WALKS_AT_MOST);
	}

	/** Somebody is about to help one of their own balls along. First they have to get to it. */
	private cheat(now: number): boolean {
		const move = cheatOf(this.frame);
		if (move === undefined || this.rng.nextNumber() > 0.75) return false;
		this.tempers[this.frame.turn].cheated = true;
		this.sneaksTo = move;
		const { from } = move;
		const beside = besideTable(from, (spot) => this.floor.isFree(this.player(), spot));
		this.floor.walk(this.player(), beside, from);
		this.go("sneaks", now + WALKS_AT_MOST);
		return true;
	}

	/** Look over there. And while everybody does, a hand on the ball, and a little push. */
	private slideOne(now: number): void {
		const { from, to } = this.sneaksTo!;
		const [other, player] = [this.other(), this.player()];
		this.floor.act(player, {
			seconds: 1.2,
			gesture: "point",
			line: "What's that behind you?",
			eyes: this.eyesOf(player),
		});
		if (other.recruit !== undefined) this.floor.act(other, { seconds: 2.4, gesture: "look round" });
		this.after(now + 1.2, () => this.floor.touches(player, this.slate.ballOf(from.id)));
		this.after(now + 1.8, () => {
			this.slate.slide(to, SLIDES);
			this.frame = { ...this.frame, balls: this.frame.balls.map((each) => (each.id === to.id ? to : each)) };
		});
		this.after(now + 1.9 + SLIDES, () => {
			this.floor.touches(player, undefined);
			this.note = this.withBoss() ? "Wait. Wasn't that ball somewhere else?" : "";
			this.tell();
		});
		this.after(now + 2.4 + SLIDES, () =>
			this.floor.act(player, { seconds: 1.2, gesture: "snicker", eyes: this.eyesOf(player) }),
		);
		this.after(now + 3.6 + SLIDES, () => this.think("prankster"));
		this.go("takes it in", now + 60);
	}

	private go(phase: Phase, when: number): void {
		this.phase = phase;
		this.until = when;
		this.tell();
	}

	private after(at: number, run: () => void): void {
		this.later.push({ at, run });
	}

	// ── Every moment ───────────────────────────────────────────────────────

	public step(now: number): void {
		if (this.over) return;
		for (let i = this.later.size() - 1; i >= 0; i--) {
			const each = this.later[i];
			if (now < each.at) continue;
			this.later.remove(i);
			each.run();
		}
		const { phase } = this;
		const player = this.player();
		if (phase === "walks" && (this.floor.isThere(player) || now >= this.until)) this.getReady(now);
		else if (phase === "sneaks" && (this.floor.isThere(player) || now >= this.until)) this.slideOne(now);
		else if (now < this.until) return;
		else if (phase === "asleep") this.wake(now);
		else if (phase === "plans") this.think("quick");
		else if (phase === "thinks") this.lineUp(now);
		else if (phase === "strikes") this.strike(now);
		else if (phase === "rolls") this.takeIn(now);
		else if (phase === "takes it in") this.next(now);
		else if (phase === "boss") {
			this.speak(this.other(), "wait", 1);
			this.until = now + PATIENCE;
		} else if (phase === "over") this.stop();
	}

	private getReady(now: number): void {
		const { trait } = this.player().recruit!;
		const { says, thinks } = MINDS[trait];
		const moves = movesBefore(trait, this.tempers[this.frame.turn]);
		if (trait === "cautious" && !this.lookedTwice && this.rng.nextNumber() < 0.6) {
			// Once around the table, to be sure.
			this.lookedTwice = true;
			const { stroke } = this.plan!;
			const way = unit(stroke);
			this.floor.act(this.player(), { seconds: 1.4, gesture: "peer", line: this.fresher(says.before) });
			this.after(now + 1.4, () => {
				const far = standFor(this.white(), { x: -way.x, z: -way.z }, (spot) =>
					this.floor.isFree(this.player(), spot),
				);
				this.floor.walk(this.player(), far, this.white());
			});
			this.after(now + 4.6, () => this.walkUp(os.clock(), stroke));
			this.go("takes it in", now + 60);
			return;
		}
		const talks = this.rng.nextNumber() < (trait === "chatterbox" ? 0.9 : 0.5);
		const player = this.player();
		const line = talks ? this.fresher(says.before) : undefined;
		if (moves.size() === 0 && line !== undefined) this.floor.act(player, { seconds: 0.4, line });
		let from = 0;
		moves.forEach((move, index) => {
			this.after(now + from, () => this.moves(player, move, index === 0 ? line : undefined));
			from += move.act.seconds;
		});
		const [least, most] = thinks;
		const pause = (least + (most - least) * this.rng.nextNumber()) * PAUSE;
		this.go("thinks", now + from + pause);
	}

	private moves(who: Seat, { act, at }: Move, line?: string): void {
		this.floor.act(who, { ...act, line: line ?? act.line, eyes: at === "other" ? this.eyesOf(who) : act.eyes });
	}

	private lineUp(now: number): void {
		const player = this.player();
		const { trait } = player.recruit!;
		const style = styleOf(trait, this.tempers[this.frame.turn]);
		const { seconds } = style;
		this.floor.act(player, { seconds, gesture: "line up", prop: "cue" });
		this.floor.aims(player, { white: this.white(), way: unit(this.plan!.stroke), style });
		// Even with one eye on the ball.
		if (trait === "chatterbox")
			this.after(now + seconds * 0.45, () =>
				this.floor.act(player, {
					seconds: seconds * 0.5,
					gesture: "line up",
					line: this.fresher(MINDS.chatterbox.says.wait),
				}),
			);
		this.go("strikes", now + seconds);
		this.after(now + seconds + STRIKES_AFTER + STAYS_DOWN, () => this.floor.aims(player, undefined));
	}

	private strike(now: number): void {
		const { banks, flies, pocket, stroke } = this.plan!;
		this.launched = flies;
		this.called = pocket;
		this.floor.act(this.player(), { seconds: 1, gesture: "shoot" });
		this.result = flies ? this.slate.launch(stroke) : this.slate.roll(stroke, this.floor.bodyOf(this.player()));
		this.note = banks && this.withBoss() ? "Off the cushion..." : "";
		this.shots += 1;
		this.go("rolls", now + STRIKES_AFTER + this.result.seconds + 0.2);
	}

	// ── The Boss ───────────────────────────────────────────────────────────

	/** Where the Boss has to stand for it, or nothing when this is not a shot they may play now. */
	public standsFor({ from, stroke }: PoolShot): Flat | undefined {
		const { frame } = this;
		if (this.phase !== "boss") return undefined;
		if (from !== undefined && !hasRoomFor(from, frame.balls, frame.inHand)) return undefined;
		return standFor(from ?? this.white(), unit(stroke), (spot) => this.floor.isFree(this.player(), spot));
	}

	/** What the Boss played. It counts when they are on, and only once. */
	public shoot(shot: PoolShot): void {
		if (this.standsFor(shot) === undefined) return;
		const { from, pocket, stroke } = shot;
		if (from !== undefined) this.putWhite(from);
		const now = os.clock();
		// Only a break is hit with everything they have.
		const most = this.frame.breaks ? FASTEST : HARDEST;
		const kept = math.min(1, most / long(stroke));
		const push: Stroke = { ...stroke, x: stroke.x * kept, z: stroke.z * kept };
		this.launched = false;
		this.called = pocket;
		this.note = "";
		this.shots += 1;
		const temper = this.tempers[1 - this.frame.turn];
		temper.lastForce = math.min(1, long(push) / HARDEST);
		this.result = this.slate.roll(push, this.floor.bodyOf(this.player()));
		this.go("rolls", now + STRIKES_AFTER + this.result.seconds + 0.2);
		const other = this.other();
		if (other.recruit?.trait !== "scaredy" || !isLoud(push)) return;
		this.after(now + STRIKES_AFTER, () => {
			temper.startled = true;
			this.floor.act(other, { seconds: 1.4, gesture: "startled", hops: true, line: "AAH! ...Sorry." });
		});
	}

	/** Somebody has had enough of the snoring. */
	public wakeUp(): void {
		if (this.phase === "asleep") this.until = 0;
	}

	public again(now: number): void {
		if (this.phase !== "over" || this.over) return;
		this.begins = this.begins === 0 ? 1 : 0;
		this.frame = this.fresh();
		this.slate.show(this.frame.balls);
		this.shots = 0;
		this.note = "One more, then.";
		this.next(now);
	}

	private wake(now: number): void {
		const [other, player] = [this.other(), this.player()];
		if (other.recruit !== undefined)
			this.floor.act(other, { seconds: 1, gesture: "nudge", line: this.fresher(["Your turn. Hey. HEY."]) });
		const { gesture, lines } = REACTIONS.sleepyhead.woken;
		this.after(now + 0.6, () => this.floor.act(player, { seconds: 1.4, gesture, line: this.fresher(lines) }));
		this.asleep = false;
		this.note = "";
		this.after(now + 2, () => this.think("sleepyhead"));
		this.go("takes it in", now + 60);
	}

	// ── What came of it ────────────────────────────────────────────────────

	private takeIn(now: number): void {
		const before = this.frame;
		const [player, other] = [this.player(), this.other()];
		const verdict = judge(before, this.result!, this.called, this.launched);
		this.frame = verdict.rerack === true ? rack(this.rng, verdict.frame.turn) : verdict.frame;
		// Whatever has come back is on the table again.
		const comesBack = verdict.foul !== undefined || this.result!.potted.includes(EIGHT);
		if (verdict.rerack === true || comesBack) this.slate.show(this.frame.balls);
		this.remember(before.turn, verdict);
		const { winner } = verdict.frame;
		if (winner !== undefined) {
			this.finish(winner, now);
			return;
		}
		const fouled = verdict.foul !== undefined;
		const good = verdict.own > 0 && !fouled;
		this.note = this.withBoss() ? this.describe(player, verdict) : "";
		const temper = this.tempers[before.turn];
		this.answer(player, fouled ? "foul" : good ? "pot" : "miss", good, 0.75);
		this.after(now + NOTICES, () => {
			this.answer(other, good ? "theirPot" : "theirMiss", good, 0.6);
			if (this.rng.nextNumber() < 0.3) this.floor.remark(good);
		});
		temper.startled = false;
		if (!this.withBoss() && this.shots >= MOST_SHOTS_AMONG_THEMSELVES) {
			const [a, b] = [ownBalls(this.frame, 0).size(), ownBalls(this.frame, 1).size()];
			this.finish(a <= b ? 0 : 1, now);
			return;
		}
		this.go("takes it in", now + (good && player.recruit?.trait === "quick" ? 0.6 : TAKES_IN));
	}

	private remember(turn: Turn, { own }: Verdict): void {
		const [mine, theirs] = [this.tempers[turn], this.tempers[1 - turn]];
		mine.misses = own > 0 ? 0 : mine.misses + 1;
		theirs.suffered += own;
		theirs.seen += 1;
		if (own > 0) theirs.seenIn += 1;
	}

	private describe(player: Seat, { chosen, foul, gift, own, rerack }: Verdict): string {
		const { name } = player;
		const you = player.recruit === undefined;
		// Whoever is on may have changed by now, so not other().
		const opponent = this.seats.find((each) => each !== player)!.name;
		const [who, on] = you ? ["You", `${opponent} has`] : [name, "You have"];
		if (rerack === true) return `${who} broke too softly. Four balls have to reach a cushion. Racked again.`;
		const hand = `${on} the white ball in hand.`;
		if (foul === "table") return `${who} put the white ball on the floor. ${hand}`;
		if (foul === "white") return `${who} potted the white ball. ${hand}`;
		if (foul === "nothing") return `${who} hit nothing at all. ${hand}`;
		if (foul === "wrong") return `${who} hit the wrong ball first. ${hand}`;
		if (foul === "cushion") return `Nothing reached a cushion after that. ${hand}`;
		if (chosen !== undefined)
			return you ? `You have ${chosen} from now on.` : `${name} takes ${chosen}. The rest are yours.`;
		if (this.result!.potted.includes(EIGHT)) return "The 8 on the break! It comes back, and nobody minds.";
		if (own > 1) return you ? `${own} at once!` : `${name} pots ${own} at once.`;
		if (own > 0) return you ? "In. Go on." : `${name} pots one, and goes on.`;
		if (gift > 0) return you ? `That one was ${opponent}'s. They say thank you.` : "They potted one of yours.";
		return you ? "" : `${name} misses. You're on.`;
	}

	private answer(who: Seat, moment: Moment, good: boolean, often: number): void {
		const { recruit } = who;
		if (recruit === undefined) return;
		const { trait } = recruit;
		const line = this.rng.nextNumber() < often ? this.fresher(MINDS[trait].says[moment]) : undefined;
		if (moment === "pot" || moment === "miss" || moment === "foul") {
			const turn = who === this.seats[0] ? 0 : 1;
			this.moves(who, moveAfter(trait, moment, this.tempers[turn]), line);
			return;
		}
		const { gesture, hops } = REACTIONS[trait].applause;
		const cheers = moment === "theirPot";
		const eyes = this.eyesOf(who);
		this.floor.act(who, {
			seconds: 1.8,
			gesture: cheers ? gesture : "slow clap",
			hops: cheers ? hops : undefined,
			line,
			eyes,
		});
	}

	private eyesOf(who: Seat): Act["eyes"] {
		const opposite = who === this.seats[0] ? this.seats[1] : this.seats[0];
		return opposite.recruit?.id ?? "boss";
	}

	private speak(who: Seat, moment: Moment, often: number): void {
		if (who.recruit === undefined || this.rng.nextNumber() >= often) return;
		const { trait } = who.recruit;
		const { says } = MINDS[trait];
		const [first] = movesBefore(trait, calm());
		this.floor.act(who, {
			...((first as Move | undefined)?.act ?? { seconds: 1 }),
			line: this.fresher(says[moment]),
			eyes: this.eyesOf(who),
		});
	}

	/** Not what was said last, when there is anything else. */
	private fresher(lines: ReadonlyArray<string>): string | undefined {
		const others = lines.filter((each) => each !== this.lastLine);
		if (others.size() === 0) return undefined;
		this.lastLine = others[this.rng.nextInteger(0, others.size() - 1)];
		return this.lastLine;
	}

	private finish(winner: Turn, now: number): void {
		const [best, rest] = [this.seats[winner], this.seats[1 - winner]];
		const react = (who: Seat, how: "win" | "lose") => {
			if (who.recruit === undefined) return;
			const { gesture, hops, lines } = REACTIONS[who.recruit.trait][how];
			this.floor.act(who, { seconds: 3, gesture, hops, line: this.fresher(lines), eyes: this.eyesOf(who) });
		};
		react(best, "win");
		this.after(now + 1.6, () => react(rest, "lose"));
		this.floor.won(best, rest);
		this.note = this.withBoss() ? this.farewell(best) : "";
		this.go("over", now + (this.withBoss() ? AFTERWARDS : 3.6));
	}

	private farewell({ name, recruit }: Seat): string {
		const { ends } = this.frame;
		const won = recruit === undefined;
		const loser = won ? this.seats.find((each) => each.recruit !== undefined)!.name : "You";
		if (ends === "early") return `${loser} sank the 8 too early. ${won ? "The rack is yours." : `${name} wins.`}`;
		if (ends === "foul") return `${loser} fouled on the 8. ${won ? "The rack is yours." : `${name} wins.`}`;
		if (ends === "wrong pocket") {
			const said = this.called !== undefined ? ` The call was ${POCKET_NAMES[this.called]}.` : "";
			return `${loser} sank the 8 in the wrong pocket.${said}`;
		}
		return won ? "The 8, where you said. The rack is yours." : `${name} sinks the 8, and wins this one.`;
	}

	/** Puts everything back the way it was. */
	public stop(): void {
		this.over = true;
		this.later.clear();
	}

	// ── For the screen ─────────────────────────────────────────────────────

	private tell(): void {
		const { asleep, frame, note, phase, seats } = this;
		const them = seats.find((each) => each.recruit !== undefined);
		if (this.floor.tell === undefined || them?.recruit === undefined) return;
		this.floor.tell({
			kind: "view",
			phase: SHOWN[phase],
			middle: this.slate.middle,
			aisle: this.aisle,
			frame,
			name: them.name,
			plays: MINDS[them.recruit.trait].plays,
			note,
			asleep,
			body: this.floor.bodyOf(them),
		});
	}
}
