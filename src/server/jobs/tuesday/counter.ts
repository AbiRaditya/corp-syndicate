/**
 * Twice on Tuesday, "Behind the counter": the Boss serves. See which of two
 * men stamps every receipt twice, slide a marked bill down his counter, turn
 * it at the corner and let him stamp the proof himself. The wrong man pushes
 * it back, and then the right one moves.
 */

import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildPieces, clearAway } from "server/jobs/setDressing";
import { Actor, Look } from "server/jobs/tuesday/actor";
import {
	buildBill,
	buildPlate,
	buildStamp,
	COUNTER_SURFACE,
	moveStamp,
	pointPlate,
	showCopies,
	Stamp,
	stampBill,
} from "server/jobs/tuesday/counterProps";
import { BodyPose, HANDS_UP, UPRIGHT } from "server/jobs/tuesday/poses";
import { buildDiner } from "server/jobs/tuesday/props";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildBlock } from "server/world/WorldBuilder";
import {
	CLEARED,
	CORNER_REACH,
	CORNER_SPOTS,
	cornerOf,
	COUNTER_BLOCKS,
	COUNTER_TRIM,
	endOf,
	FRONT_DOOR,
	handover,
	manSpot,
	MIDDLE,
	moveUp,
	RETURN_SPEED,
	SAL_WAITS,
	salWalks,
	SIGN,
	SLIDE_REACH,
	SLIDE_SPEED,
	SLIDE_SPOTS,
	TAKE_REACH,
} from "shared/jobs/counterLayout";
import {
	CounterGame,
	countStamps,
	Stop,
	Gesture,
	gestureOf,
	HEAD_START,
	OPENING,
	planCounter,
	ROUND,
	SECOND_STAMP,
	slideLabel,
	soundsOf,
	taskFor,
	turnLabel,
} from "shared/jobs/counterRules";
import { DINER_FACING, DINER_START } from "shared/jobs/dinerLayout";
import { clearTrack } from "shared/jobs/moving";
import { COATS, otherSeat, Seat, SEATS } from "shared/jobs/sting";
import { Spot } from "shared/world/districtLayout";

const NORTH: Spot = { x: 0, z: -1 };
const LOOKS: Record<Seat, Look> = {
	west: {
		name: COATS.west,
		jacket: Color3.fromRGB(92, 96, 108),
		hat: Color3.fromRGB(70, 74, 84),
		pockets: false,
	},
	east: {
		name: COATS.east,
		jacket: Color3.fromRGB(224, 206, 160),
		hat: Color3.fromRGB(198, 176, 128),
		pockets: false,
	},
};
const SAL: Look = {
	name: "Sal",
	jacket: Color3.fromRGB(120, 168, 160),
	hat: Color3.fromRGB(240, 236, 224),
	pockets: false,
};
/** Right arms do the work. Positive swings forward. */
const POSES: Record<Gesture, BodyPose> = {
	rest: { RightUpperArm: [70, 0, 0], RightLowerArm: [20, 0, 0], LeftUpperArm: [35, 0, 0], LeftLowerArm: [40, 0, 0] },
	stamp: { RightUpperArm: [40, 0, 0], RightLowerArm: [15, 0, 0], LeftUpperArm: [35, 0, 0], LeftLowerArm: [40, 0, 0] },
	sip: { RightUpperArm: [60, 0, -15], RightLowerArm: [105, 0, -20], Head: [12, 0, 0] },
	wave: { RightUpperArm: [0, 0, 160], RightLowerArm: [0, 0, 15] },
	pocket: { RightUpperArm: [70, 0, -60], RightLowerArm: [0, 0, -15] },
};
const WALKING = 7;
const POINT_REACH = 9;
/** Nobody has to catch the first round, but the captions don't go on for ever. */
const ROUNDS_TOLD = 2;

function onFloor(spots: ReadonlyArray<Spot>): Array<Vector3> {
	return spots.map(({ x, z }) => new Vector3(x, 0, z));
}

export class CounterJob implements Scenario {
	public readonly start = DINER_START;
	public readonly facing = DINER_FACING;
	public readonly leave = "Show Sal the stamp";
	public readonly peaceful = true;
	private readonly play: CounterGame;
	private level!: Folder;
	private readonly men = new Map<Seat, Actor>();
	private readonly stamps = new Map<Seat, Stamp>();
	private readonly plates = new Map<Seat, Model>();
	private readonly shown = new Map<Seat, Gesture>();
	private readonly told = new Map<Seat, number>();
	/** When each man began the round he is in. */
	private readonly since = new Map<Seat, number>();
	private sal!: Actor;
	private bill!: Model;
	/** A recruit sent to stand at a corner. */
	private helper: { readonly id: string; readonly side: Seat } | undefined;
	private way: Spot = FRONT_DOOR;

	constructor(private readonly scene: Scene) {
		this.play = new CounterGame(planCounter(scene.rng));
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	public build(): Instance {
		const { scene } = this;
		this.level = buildDiner(scene.placement);
		clearAway(this.level, CLEARED);
		for (const block of COUNTER_BLOCKS) {
			const part = buildBlock(block, scene.placement, this.level);
			part.Color = Color3.fromRGB(74, 128, 122);
		}
		buildPieces(COUNTER_TRIM, scene.placement, this.level);
		for (const seat of SEATS) {
			this.men.set(seat, new Actor(scene, LOOKS[seat], this.level, manSpot(seat, "arm"), NORTH));
			this.stamps.set(seat, buildStamp(this.stampAt(seat, "arm"), this.level));
			const corner = cornerOf(seat);
			const plate = buildPlate(this.inWorld(new Vector3(corner.X, COUNTER_SURFACE + 0.06, corner.Z)), this.level);
			pointPlate(plate, new Vector3(SIGN[seat], 0, 0), false);
			this.plates.set(seat, plate);
		}
		this.sal = new Actor(scene, SAL, this.level, SAL_WAITS, NORTH);
		this.bill = buildBill(this.inWorld(MIDDLE), this.level);
		return this.level;
	}

	private inWorld({ X, Y, Z }: Vector3): Vector3 {
		return this.scene.place({ x: X, z: Z }, Y);
	}

	/** On the counter, beside the mat where the bill stops. */
	private stampAt(seat: Seat, stop: Stop): Vector3 {
		const { X, Z } = endOf(seat, stop);
		const [x, z] = stop === "arm" ? [X, Z - 3] : [X - SIGN[seat] * 3, Z];
		return this.inWorld(new Vector3(x, COUNTER_SURFACE, z));
	}

	public begin(): void {
		const now = this.scene.now();
		for (const seat of SEATS) this.since.set(seat, now + HEAD_START[seat]);
		this.scene.say("Sal", OPENING);
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { scene, play } = this;
		if ((play.phase === "lying" || play.phase === "stamped") && play.stop !== undefined) {
			const { X, Z } = endOf(play.side, play.stop);
			if (scene.near(here, { x: X, z: Z }, TAKE_REACH)) {
				const label = play.phase === "stamped" ? "Take the stamped bill" : "Pick the bill up again";
				return { key: "take", label, seconds: 0, done: () => this.pickUp() };
			}
		}
		for (const side of SEATS) {
			if (play.phase !== "sliding" || play.side !== side || !play.canTurn(side)) continue;
			if (scene.near(here, CORNER_SPOTS[side], CORNER_REACH)) return this.turnChore(side);
		}
		if (play.phase !== "ready") return undefined;
		for (const side of SEATS) {
			if (!scene.near(here, SLIDE_SPOTS[side], SLIDE_REACH) || !this.closest(here, side)) continue;
			return { key: `slide ${side}`, label: slideLabel(side), seconds: 0, done: () => this.slide(side) };
		}
		const corner = SEATS.find((side) => scene.near(here, CORNER_SPOTS[side], CORNER_REACH));
		return corner !== undefined ? this.turnChore(corner) : undefined;
	}

	/** Nearer to the middle he slides, nearer to the corner he turns the plate. */
	private closest(here: Spot, side: Seat): boolean {
		const toward = here.x * SIGN[side];
		return toward >= 0 && toward < math.abs(SLIDE_SPOTS[side].x + CORNER_SPOTS[side].x) / 2;
	}

	private turnChore(side: Seat): Chore {
		const now = this.play.plateOf(side);
		return { key: `turn ${side} ${now}`, label: turnLabel(now), seconds: 0, done: () => this.turn(side) };
	}

	private turn(side: Seat): void {
		if (!this.play.turn(side)) return;
		const arm = this.play.plateOf(side) === "arm";
		pointPlate(this.plates.get(side)!, arm ? new Vector3(0, 0, 1) : new Vector3(SIGN[side], 0, 0), arm);
	}

	// ── The bill on its way ────────────────────────────────────────────────

	private slide(side: Seat): void {
		if (!this.play.slide(side)) return;
		this.scene.send(this.bill, [MIDDLE, cornerOf(side)], SLIDE_SPEED, { arrived: () => this.atCorner(side) });
	}

	private atCorner(side: Seat): void {
		const stop = this.play.passCorner();
		this.scene.send(this.bill, [cornerOf(side), endOf(side, stop)], SLIDE_SPEED, {
			arrived: () => this.land(side, stop),
		});
	}

	private land(side: Seat, stop: Stop): void {
		const { scene, play } = this;
		const landing = play.land();
		const coat = COATS[side];
		if (landing === "caught") {
			// He starts on it at once: one stamp for the customer, one for himself.
			this.since.set(side, scene.now());
			scene.say(coat, "A bill? Fine. One for them, and one for...");
		} else if (landing === "missed") {
			scene.say("Sal", `Nobody's standing there. Pick it up off the mat and send it again.`);
		} else if (landing === "refused") {
			this.men.get(side)?.act(HANDS_UP);
			scene.say(coat, "Not mine, friend. I stamp once, and I've stamped.");
			scene.send(this.bill, [endOf(side, stop), cornerOf(side), MIDDLE], RETURN_SPEED, {
				arrived: () => play.comeBack(),
			});
			// A moment later: routes are never added while they are being walked.
			task.delay(0, () => this.frighten(otherSeat(side)));
		}
	}

	/** He has heard enough, takes his stamp and moves to the short end by the wall. */
	private frighten(guilty: Seat): void {
		if (this.level.Parent === undefined || !this.play.takeFright()) return;
		const { scene } = this;
		const man = this.men.get(guilty)!;
		scene.say("Sal", `The ${COATS[guilty].lower()} doesn't like that. He's moving up to the wall!`);
		// His stamp goes with him.
		const stamp = this.stamps.get(guilty)!;
		for (const part of [stamp.model, stamp.ring, ...stamp.copies]) part.Destroy();
		this.stamps.delete(guilty);
		man.walk(onFloor(moveUp(guilty)), WALKING, () => {
			man.face({ x: -SIGN[guilty], z: 0 });
			man.act(POSES.rest);
			this.stamps.set(guilty, buildStamp(this.stampAt(guilty, "tail"), this.level));
			this.since.set(guilty, scene.now());
		});
	}

	private pickUp(): void {
		const { play, scene } = this;
		const was = play.phase;
		if (!play.pickUp()) return;
		if (was === "lying") {
			// Otherwise every screen would go on holding it there.
			clearTrack(this.bill);
			this.bill.PivotTo(new CFrame(this.inWorld(MIDDLE)));
			return;
		}
		const { side, stop } = play;
		this.bill.Destroy();
		this.way = handover(side, stop!);
		this.men.get(side)?.act(HANDS_UP);
		scene.say(COATS[side], "That... that was a practice copy!");
		this.sal.walk(onFloor(salWalks(side, stop!)), WALKING * 1.8, () => {
			this.sal.face({ x: 0, z: -1 });
			this.sal.act(UPRIGHT);
		});
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const now = this.scene.now();
		for (const seat of SEATS) this.work(seat, now);
		for (const [, man] of this.men) man.step();
		this.sal.step();
		this.help();
	}

	/** One man's round of stamping. */
	private work(seat: Seat, now: number): void {
		const { play, scene } = this;
		const [since, stamp, man] = [this.since.get(seat), this.stamps.get(seat), this.men.get(seat)!];
		if (since === undefined || now < since || stamp === undefined || man.isWalking() || play.phase === "done")
			return;
		const gesture = gestureOf(play.plan, seat, now - since);
		const at = (now - since) % ROUND;
		if (gesture === this.shown.get(seat)) return;
		this.shown.set(seat, gesture);
		man.act(POSES[gesture]);
		const place = this.stampAt(seat, seat === play.plan.guilty ? play.guiltyAt : "arm");
		moveStamp(stamp, place, gesture === "stamp" ? "down" : gesture === "rest" ? "raised" : "rest");
		const second = at >= SECOND_STAMP;
		if (gesture === "stamp") {
			showCopies(stamp, second ? 2 : 1);
			if (second && play.stamp()) {
				stampBill(this.bill);
				scene.say("You see", "Thump. His own stamp, twice, on Sal's marked bill. There's the proof.");
			}
		} else if (gesture !== "rest") {
			const count = this.told.get(seat) ?? 0;
			if (count < ROUNDS_TOLD && play.phase === "ready") {
				this.told.set(seat, count + 1);
				scene.say("You hear", soundsOf(play.plan, seat));
			}
		} else if (second) showCopies(stamp, 0);
	}

	/** A recruit at the corner turns the plate towards whoever stands on this counter. */
	private help(): void {
		const { helper, play, scene } = this;
		if (helper === undefined || play.phase !== "sliding" || play.side !== helper.side) return;
		if (!play.canTurn(helper.side) || play.manAt(helper.side, play.plateOf(helper.side)) !== undefined) return;
		const body = scene.crew().find((each) => each.setup.id === helper.id);
		if (body === undefined || !scene.near(scene.spotOf(body), CORNER_SPOTS[helper.side], CORNER_REACH)) return;
		this.turn(helper.side);
		scene.say(body.setup.name, "Got the corner!");
	}

	public pointed(recruit: Body, at: Spot): string | undefined {
		const { scene, play } = this;
		if (play.phase === "stamped" || play.phase === "done") return undefined;
		const man = SEATS.find((seat) => scene.near(at, this.men.get(seat)!.where(), POINT_REACH));
		if (man !== undefined) return countStamps(play.plan, man, recruit.stats.markSeconds > 0);
		const side = SEATS.find((seat) => scene.near(at, cornerSpot(seat), POINT_REACH));
		if (side === undefined) return undefined;
		this.helper = { id: recruit.setup.id, side };
		scene.on.crew.goHold(recruit.setup.id, scene.world(CORNER_SPOTS[side]));
		return "I'll turn the plate when it comes";
	}

	// ── Where it stands ────────────────────────────────────────────────────

	public exit(): Spot {
		return this.way;
	}

	public units(): number {
		return this.play.phase === "done" ? 1 : 0;
	}

	public task(): string {
		return taskFor(this.play);
	}

	public goal(): Goal {
		const { phase, side, stop } = this.play;
		if (phase === "done") return { at: this.way, label: "Sal" };
		if ((phase === "lying" || phase === "stamped" || phase === "waiting") && stop !== undefined) {
			const { X, Z } = endOf(side, stop);
			return { at: { x: X, z: Z }, label: "The bill" };
		}
		if (phase === "sliding" && stop === undefined) return { at: CORNER_SPOTS[side], label: "The corner" };
		return { at: { x: MIDDLE.X, z: MIDDLE.Z }, label: "The marked bill" };
	}
}

function cornerSpot(seat: Seat): Spot {
	const { X, Z } = cornerOf(seat);
	return { x: X, z: Z };
}
