/**
 * One game of pool, between two of the family or between the Boss and one of
 * them. Whoever it is, the balls really roll. What makes it a game with this
 * person and nobody else is in minds.ts.
 */

import { isLoud, PoolTable } from "server/world/PoolTable";
import { TraitId } from "shared/family/familyTypes";
import { REACTIONS } from "shared/family/home/reactions";
import { Act } from "shared/family/home/solo";
import { calm, cheatOf, MINDS, Moment, Plan, planOf, standFor, Temper } from "shared/family/pool/minds";
import { Ball, BLACK, FASTEST, Flat, long, Result, WHITE } from "shared/family/pool/physics";
import { Frame, judge, newFrame, ownBalls, Turn, Verdict } from "shared/family/pool/rules";
import { PoolView } from "shared/family/pool/view";
import { Rng } from "shared/rng";

export interface Seat {
	/** Missing for the Boss. */
	readonly recruit?: { readonly id: number; readonly trait: TraitId };
	readonly name: string;
}

/** What the hall does for a game. Places are measured from the middle of the table. */
export interface Floor {
	readonly act: (who: Seat, act: Act) => void;
	readonly walk: (who: Seat, to: Flat, looks: Flat) => void;
	readonly isThere: (who: Seat) => boolean;
	/** Whether somebody could stand there without getting in anybody else's way. */
	readonly isFree: (who: Seat, at: Flat) => boolean;
	readonly tell?: (view: PoolView) => void;
	readonly won: (who: Seat, against: Seat) => void;
	/** Somebody who only happens to be there has seen something worth a word. */
	readonly remark: (good: boolean) => void;
}

type Phase = "walks" | "asleep" | "thinks" | "strikes" | "rolls" | "takes it in" | "boss" | "over";

/** The cue touches the ball this long after somebody begins to strike. */
const STRIKES_AFTER = 0.45;
const LINES_UP = 0.9;
/** The other one reacts a moment later, as people do. */
const NOTICES = 0.7;
const TAKES_IN = 1.9;
const SLEEPS = 7;
const WALKS_AT_MOST = 7;
/** The Boss hears about it when it takes this long. */
const PATIENCE = 14;
const MOST_SHOTS_AMONG_THEMSELVES = 12;
const AFTERWARDS = 14;

export class PoolGame {
	private frame: Frame;
	private readonly tempers: readonly [Temper, Temper] = [calm(), calm()];
	private phase: Phase = "walks";
	private until = 0;
	private plan: Plan | undefined;
	private result: Result | undefined;
	private launched = false;
	private shots = 0;
	private note = "";
	private asleep = false;
	/** Cautious ones look at it from the other side first. */
	private lookedTwice = false;
	private lastLine = "";
	private readonly later = new Array<{ readonly at: number; readonly run: () => void }>();
	public over = false;

	constructor(
		private readonly seats: readonly [Seat, Seat],
		private readonly slate: PoolTable,
		private readonly floor: Floor,
		private readonly rng: Rng,
		private begins: Turn = 0,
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

	private withBoss(): boolean {
		return this.seats.some((each) => each.recruit === undefined);
	}

	private fresh(): Frame {
		return this.withBoss() ? newFrame(this.rng, 3, true, this.begins) : newFrame(this.rng, 2, false, this.begins);
	}

	/** Everybody has a cue, and the first one may begin. */
	public start(now: number): void {
		this.note = this.withBoss() ? "You're red. Clear your three, then the black one." : "";
		this.next(now);
	}

	// ── Whose turn it is ───────────────────────────────────────────────────

	private player(): Seat {
		return this.seats[this.frame.turn];
	}
	private other(): Seat {
		return this.seats[1 - this.frame.turn];
	}
	private white(): Ball {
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
		this.plan = planOf(recruit.trait, frame, temper, rng);
		if (recruit.trait === "prankster" && !temper.cheated && this.shots > 2 && this.cheat(now)) return;
		this.walkUp(now, this.plan.way);
	}

	/** To where they can play it from. */
	private walkUp(now: number, way: Flat): void {
		const white = this.white();
		const player = this.player();
		const at = standFor(white, way, (spot) => this.floor.isFree(player, spot));
		this.floor.walk(player, at, white);
		this.go("walks", now + WALKS_AT_MOST);
	}

	/** One of their own balls is suddenly a lot closer to a pocket. */
	private cheat(now: number): boolean {
		const { frame } = this;
		const player = this.player();
		const move = cheatOf(frame);
		if (move === undefined || this.rng.nextNumber() > 0.6) return false;
		const temper = this.tempers[frame.turn];
		temper.cheated = true;
		this.floor.act(player, { seconds: 1.2, gesture: "point", line: "What's that behind you?" });
		if (this.other().recruit !== undefined) this.floor.act(this.other(), { seconds: 1.4, gesture: "look round" });
		this.after(now + 0.9, () => {
			const balls = this.frame.balls.map((each) => (each.id === move.from.id ? move.to : each));
			this.frame = { ...this.frame, balls };
			this.slate.show(balls);
			this.floor.act(player, { seconds: 1.2, gesture: "snicker" });
			this.note = this.withBoss() ? "Wait. Wasn't that ball somewhere else?" : "";
			this.tell();
		});
		this.after(now + 2.3, () => {
			this.plan = planOf("prankster", this.frame, temper, this.rng);
			this.walkUp(os.clock(), this.plan.way);
		});
		this.go("takes it in", now + 60);
		return true;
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
		if (phase === "walks" && (this.floor.isThere(player) || now >= this.until)) this.think(now);
		else if (now < this.until) return;
		else if (phase === "asleep") this.wake(now);
		else if (phase === "thinks") this.lineUp(now);
		else if (phase === "strikes") this.strike(now);
		else if (phase === "rolls") this.takeIn(now);
		else if (phase === "takes it in") this.next(now);
		else if (phase === "boss") {
			this.speak(this.other(), "wait", 1);
			this.until = now + PATIENCE;
		} else if (phase === "over") this.stop();
	}

	private think(now: number): void {
		const { trait } = this.player().recruit!;
		const { ritual, says, thinks } = MINDS[trait];
		if (trait === "cautious" && !this.lookedTwice && this.rng.nextNumber() < 0.6) {
			// Once around the table, to be sure.
			this.lookedTwice = true;
			const { way } = this.plan!;
			this.floor.act(this.player(), { ...ritual, line: this.fresher(says.before) });
			this.after(now + ritual.seconds, () => {
				const far = standFor(this.white(), { x: -way.x, z: -way.z }, (spot) =>
					this.floor.isFree(this.player(), spot),
				);
				this.floor.walk(this.player(), far, this.white());
			});
			this.after(now + ritual.seconds + 3.2, () => this.walkUp(os.clock(), way));
			this.go("takes it in", now + 60);
			return;
		}
		const talks = this.rng.nextNumber() < (trait === "chatterbox" ? 0.9 : 0.5);
		this.floor.act(this.player(), { ...ritual, line: talks ? this.fresher(says.before) : undefined });
		const [least, most] = thinks;
		this.go("thinks", now + ritual.seconds + least + (most - least) * this.rng.nextNumber());
	}

	private lineUp(now: number): void {
		this.floor.act(this.player(), { seconds: LINES_UP, gesture: "line up", prop: "cue" });
		this.go("strikes", now + LINES_UP);
		this.after(now + LINES_UP - 0.05, () => this.floor.act(this.player(), { seconds: 1, gesture: "shoot" }));
		this.until = now + LINES_UP + STRIKES_AFTER;
	}

	private strike(now: number): void {
		const { banks, flies, speed, way } = this.plan!;
		this.launched = flies;
		if (flies) this.result = this.slate.launch(way);
		else this.result = this.slate.roll({ x: way.x * speed, z: way.z * speed });
		this.note = banks && this.withBoss() ? "Off the cushion..." : "";
		this.shots += 1;
		this.go("rolls", now + this.result.seconds + 0.2);
	}

	// ── The Boss ───────────────────────────────────────────────────────────

	/** Where the Boss has to stand for it, or nothing when it is not their turn. */
	public standsFor(push: Flat): Flat | undefined {
		if (this.phase !== "boss") return undefined;
		const speed = long(push);
		return standFor(this.white(), { x: push.x / speed, z: push.z / speed }, (spot) =>
			this.floor.isFree(this.player(), spot),
		);
	}

	/** What the Boss played. It counts when they are on, and only once. */
	public shoot(push: Flat): void {
		if (this.phase !== "boss") return;
		const now = os.clock();
		this.launched = false;
		this.note = "";
		this.shots += 1;
		const temper = this.tempers[1 - this.frame.turn];
		temper.lastForce = long(push) / FASTEST;
		this.go("rolls", now + 60);
		this.after(now + STRIKES_AFTER, () => {
			this.result = this.slate.roll(push);
			this.until = os.clock() + this.result.seconds + 0.2;
			const { recruit } = this.other();
			if (recruit?.trait !== "scaredy" || !isLoud(push)) return;
			temper.startled = true;
			this.floor.act(this.other(), { seconds: 1.4, gesture: "startled", hops: true, line: "AAH! ...Sorry." });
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
		this.plan = planOf("sleepyhead", this.frame, this.tempers[this.frame.turn], this.rng);
		this.after(now + 2, () => this.walkUp(os.clock(), this.plan!.way));
		this.go("takes it in", now + 60);
	}

	// ── What came of it ────────────────────────────────────────────────────

	private takeIn(now: number): void {
		const before = this.frame;
		const [player, other] = [this.player(), this.other()];
		const verdict = judge(before, this.result!, this.launched);
		this.frame = verdict.frame;
		// Whatever has come back is on the table again.
		if (verdict.foul || this.result!.potted.includes(BLACK)) this.slate.show(verdict.frame.balls);
		this.remember(before.turn, verdict);
		const { winner } = verdict.frame;
		if (winner !== undefined) {
			this.finish(winner, now);
			return;
		}
		const good = verdict.own > 0 && !verdict.foul;
		this.note = this.withBoss() ? this.describe(player, verdict) : "";
		const temper = this.tempers[before.turn];
		this.answer(player, verdict.foul ? "foul" : good ? "pot" : "miss", good, 0.75);
		this.after(now + NOTICES, () => {
			this.answer(other, good ? "theirPot" : "theirMiss", good, 0.6);
			if (this.rng.nextNumber() < 0.3) this.floor.remark(good);
		});
		temper.startled = false;
		if (!this.withBoss() && this.shots >= MOST_SHOTS_AMONG_THEMSELVES) {
			const [a, b] = [ownBalls(0, this.frame.balls).size(), ownBalls(1, this.frame.balls).size()];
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

	private describe({ name, recruit }: Seat, { foul, gift, own }: Verdict): string {
		const you = recruit === undefined;
		if (this.launched) return `${name} put the white ball on the floor.`;
		if (foul) return you ? "The white ball. That's a foul." : `${name} fouls. Your table.`;
		if (this.result!.potted.includes(BLACK)) return "Too early for the black one. It comes back.";
		if (own > 1) return you ? `${own} at once!` : `${name} pots ${own} at once.`;
		if (own > 0) return you ? "In. Go again." : `${name} pots one, and goes again.`;
		if (gift > 0) return you ? `That one was ${name}'s. They say thank you.` : "They potted one of yours.";
		return you ? "Not this time." : `${name} misses. You're on.`;
	}

	private answer(who: Seat, moment: Moment, good: boolean, often: number): void {
		const { recruit } = who;
		if (recruit === undefined) return;
		const happy = moment === "pot" || (moment === "theirMiss" && recruit.trait !== "loyal");
		const kind = moment === "theirPot" ? "applause" : happy ? "win" : "lose";
		const { gesture, hops } = REACTIONS[recruit.trait][kind];
		// It is only a miss. The big gestures are for the end.
		const small = moment === "theirMiss" || (moment === "miss" && recruit.trait !== "hothead");
		const line = this.rng.nextNumber() < often ? this.fresher(MINDS[recruit.trait].says[moment]) : undefined;
		this.floor.act(who, {
			seconds: 1.8,
			gesture: small ? (good ? "slow clap" : "shrug") : gesture,
			hops: small ? undefined : hops,
			line,
			eyes: this.eyesOf(who),
		});
	}

	private eyesOf(who: Seat): Act["eyes"] {
		const opposite = who === this.seats[0] ? this.seats[1] : this.seats[0];
		return opposite.recruit?.id ?? "boss";
	}

	private speak(who: Seat, moment: Moment, often: number): void {
		if (who.recruit === undefined || this.rng.nextNumber() >= often) return;
		const { ritual, says } = MINDS[who.recruit.trait];
		this.floor.act(who, { ...ritual, line: this.fresher(says[moment]), eyes: this.eyesOf(who) });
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
		this.note = best.recruit === undefined ? "The table is yours." : `${best.name} wins this one.`;
		this.go("over", now + (this.withBoss() ? AFTERWARDS : 3.6));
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
		const boss: Turn = seats[0].recruit === undefined ? 0 : 1;
		const count = (who: Turn) => {
			const own = ownBalls(who, frame.balls).size();
			return own + (frame.balls.some(({ id }) => id === BLACK) ? 1 : 0);
		};
		this.floor.tell({
			kind: "view",
			phase: phase === "boss" ? "yours" : phase === "over" ? "over" : phase === "rolls" ? "rolling" : "theirs",
			middle: this.slate.middle,
			balls: frame.balls,
			name: them.name,
			plays: MINDS[them.recruit.trait].plays,
			left: [count(boss), count(boss === 0 ? 1 : 0)],
			note,
			asleep,
		});
	}
}
