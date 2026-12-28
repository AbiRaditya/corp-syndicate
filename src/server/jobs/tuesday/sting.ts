/**
 * Twice on Tuesday, first run: two collectors, one false receipt. Scare them
 * from behind the counter, see who reaches for the pocket that matches Sal's
 * stub, and call him out. Name the wrong one and the right one runs for it.
 */

import { Goal, Scenario, Scene } from "server/jobs/scene";
import { Actor, Look } from "server/jobs/tuesday/actor";
import { HANDS_UP, REACH_OUT, reaction, SEATED, SHOUT, UPRIGHT } from "server/jobs/tuesday/poses";
import {
	buildBell,
	buildDiner,
	buildOwnCar,
	buildReceipt,
	buildTill,
	pullBell,
	ringTill,
} from "server/jobs/tuesday/props";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { toColor } from "server/world/StripDisplay";
import { distance } from "shared/carry/carryRules";
import { PRIMER, worn } from "shared/family/style";
import {
	CALL_REACH,
	CAR_ROUTE,
	CAR_ROUTE_SPEED,
	COUNTER_END,
	COUNTER_FRONT,
	DINER_FACING,
	DINER_START,
	DOOR_SPOTS,
	DRIFT_SPEED,
	DROP,
	DROP_REACH,
	EASY_HATCH_SECONDS,
	FLIGHT_SPEED,
	flightToCounter,
	flightToHatch,
	GUARD_REACH,
	HATCH,
	HATCH_REACH,
	HATCH_SECONDS,
	KITCHEN_DOOR,
	OVER_THE_FENCE,
	RUN_SPEED,
	RUN_TO_ALLEY,
	RUN_TO_HATCH,
	runToKitchen,
	RUSE_REACH,
	RUSE_SPOTS,
	SAL_SPOTS,
	SEAT_SPOTS,
	SIT_SECONDS,
	STUB_AT,
	walkToDoor,
} from "shared/jobs/dinerLayout";
import { clearTrack } from "shared/jobs/moving";
import {
	COATS,
	isShowing,
	openingLine,
	otherSeat,
	planSting,
	reactionLine,
	Ruse,
	RUSE_LABELS,
	RUSES,
	Seat,
	SEATS,
	secondLook,
	Sting,
	taskFor,
	tellOf,
} from "shared/jobs/sting";
import { lengthOf } from "shared/jobs/track";
import { Spot } from "shared/world/districtLayout";

/** Towards the counter, and towards the room. */
const NORTH: Spot = { x: 0, z: -1 };
const SOUTH: Spot = { x: 0, z: 1 };
const LOOKS: Record<Seat, Look> = {
	west: {
		name: COATS.west,
		jacket: Color3.fromRGB(92, 96, 108),
		hat: Color3.fromRGB(70, 74, 84),
		pockets: true,
	},
	east: {
		name: COATS.east,
		jacket: Color3.fromRGB(224, 206, 160),
		hat: Color3.fromRGB(198, 176, 128),
		pockets: true,
	},
};
const SAL: Look = {
	name: "Sal",
	jacket: Color3.fromRGB(120, 168, 160),
	hat: Color3.fromRGB(240, 236, 224),
	pockets: false,
};
const POINT_REACH = 9;
const SAL_SPEED = 9;
const STUB_HEIGHT = 4;
const RECEIPT_HEIGHT = 2.4;

function onFloor(spots: ReadonlyArray<Spot>): Array<Vector3> {
	return spots.map(({ x, z }) => new Vector3(x, 0, z));
}

export class StingJob implements Scenario {
	public readonly start = DINER_START;
	public readonly facing = DINER_FACING;
	public readonly leave = "Hand Sal the receipt";
	public readonly peaceful = true;
	private readonly sting: Sting;
	private level!: Folder;
	private readonly men = new Map<Seat, Actor>();
	private sal!: Actor;
	private till!: Model;
	private bell!: Model;
	private car!: Model;
	private receipt: Model | undefined;
	/** The receipt lies still, where someone can pick it up. */
	private loose = false;
	private scaredAt = 0;
	private showing = false;
	/** Nobody stopped them, so they stand at the door. */
	private leaving = false;
	/** What happens later, by server time. */
	private due = new Array<{ readonly at: number; readonly run: () => void }>();

	constructor(private readonly scene: Scene) {
		this.sting = new Sting(planSting(scene.rng));
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	public build(): Instance {
		const { scene } = this;
		this.level = buildDiner(scene.placement);
		for (const seat of SEATS) {
			const man = new Actor(scene, LOOKS[seat], this.level, SEAT_SPOTS[seat], NORTH);
			man.act(SEATED, true);
			this.men.set(seat, man);
		}
		this.sal = new Actor(scene, SAL, this.level, SAL_SPOTS.start, SOUTH);
		this.till = buildTill(scene.place({ x: RUSE_SPOTS.till.x, z: -60.5 }), this.level);
		this.bell = buildBell(scene.place({ x: RUSE_SPOTS.boss.x, z: -60.5 }), this.level);
		const { stub } = this.sting.plan;
		const stubAt = scene.place({ x: STUB_AT.X, z: STUB_AT.Z }, STUB_AT.Y);
		buildReceipt(stub, STUB_HEIGHT, stubAt, false, this.level);
		const paint = toColor(worn(scene.family.state, "paint")?.color ?? PRIMER);
		this.car = buildOwnCar(scene.place(CAR_ROUTE[0], 0.1), paint, this.level);
		return this.level;
	}

	public begin(): void {
		this.scene.say("Sal", openingLine(this.sting.plan));
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { scene, sting } = this;
		for (const ruse of RUSES) {
			if (!sting.canScare(ruse) || !scene.near(here, RUSE_SPOTS[ruse], RUSE_REACH)) continue;
			return { key: `scare ${ruse}`, label: RUSE_LABELS[ruse], seconds: 0, done: () => this.scare(ruse) };
		}
		if (sting.phase === "read") {
			const seat = this.nearest(here, CALL_REACH);
			if (seat === undefined) return undefined;
			const label = `Call out the ${COATS[seat].lower()}`;
			return { key: `call ${seat}`, label, seconds: 0.5, done: () => this.callOut(seat) };
		}
		if (!this.loose || sting.phase === "done") return undefined;
		const [at, reach] = sting.phase === "scramble" ? [HATCH, HATCH_REACH] : [DROP, DROP_REACH];
		if (!scene.near(here, at, reach)) return undefined;
		return { key: "receipt", label: "Grab the receipt", seconds: 0, done: () => this.grab() };
	}

	private nearest(here: Spot, reach: number): Seat | undefined {
		let best: Seat | undefined;
		let gap = reach;
		for (const [seat, man] of this.men) {
			const away = distance(here, man.where());
			if (away > gap) continue;
			best = seat;
			gap = away;
		}
		return best;
	}

	// ── Scaring them ───────────────────────────────────────────────────────

	private scare(ruse: Ruse): void {
		const { scene, sting, sal } = this;
		if (!sting.scare(ruse)) return;
		if (ruse === "till") {
			ringTill(this.till);
			sal.act(REACH_OUT);
		} else {
			pullBell(this.bell);
			sal.act(SHOUT);
			const route = CAR_ROUTE.map(({ x, z }) => new Vector3(x, 0.1, z));
			scene.send(this.car, route, CAR_ROUTE_SPEED);
		}
		this.later(2, () => sal.act(UPRIGHT));
		scene.say("You see", reactionLine(sting.plan, ruse));
		this.scaredAt = scene.now();
		this.show(true);
		if (sting.isOutOfScares()) this.later(SIT_SECONDS, () => this.headForDoor());
	}

	/** Both men give themselves away, or sit back and pretend nothing happened. */
	private show(on: boolean): void {
		const { plan, last } = this.sting;
		this.showing = on;
		for (const [seat, man] of this.men) {
			if (last === undefined || man.isWalking()) continue;
			const tell = tellOf(plan, last, seat);
			const seated = !this.leaving && (last === "till" || !on);
			if (on) man.act(reaction(last, tell, seat, seated), seated);
			else man.act(seated ? SEATED : UPRIGHT, seated);
			man.touch(on && tell !== "none" ? tell : undefined);
		}
	}

	/** Slowly, and not through it: they can still be called out there. */
	private headForDoor(): void {
		if (this.sting.phase !== "read") return;
		this.leaving = true;
		this.scene.say("Sal", "Leaving, gentlemen? That door sticks. Take your time.");
		for (const [seat, man] of this.men) {
			man.touch(undefined);
			man.walk(onFloor(walkToDoor(seat)), DRIFT_SPEED, () => {
				man.face(NORTH);
				this.scaredAt = this.scene.now();
				this.show(true);
			});
		}
	}

	// ── Naming one ─────────────────────────────────────────────────────────

	private callOut(seat: Seat): void {
		const { scene, sting, sal } = this;
		if (!sting.callOut(seat)) return;
		const named = this.men.get(seat)!;
		const from = named.where();
		named.touch(undefined);
		this.halt(named);
		if (sting.phase === "done") {
			scene.say(COATS[seat], "All right, all right! It's yours.");
			this.throwReceipt(flightToCounter(from));
			sal.walk(onFloor([SAL_SPOTS.start, SAL_SPOTS.front]), SAL_SPEED, () => sal.face(SOUTH));
			return;
		}
		const guilty = this.men.get(otherSeat(seat))!;
		const start = guilty.where();
		guilty.touch(undefined);
		this.halt(guilty, UPRIGHT);
		scene.tell("Wrong man! Grab the receipt at the kitchen hatch");
		scene.say(COATS[seat], "Me? I never saw a receipt!");
		scene.say("Sal", "The other one! He's going for the hatch!");
		this.throwReceipt(flightToHatch(start));
		sal.walk(onFloor([SAL_SPOTS.start, SAL_SPOTS.end]), SAL_SPEED, () => sal.face(NORTH));
		const toKitchen = onFloor(runToKitchen(start));
		const seconds = (lengthOf(toKitchen) + lengthOf(onFloor(RUN_TO_HATCH))) / RUN_SPEED;
		const allowed = scene.easy ? EASY_HATCH_SECONDS : HATCH_SECONDS;
		this.later(math.max(0, allowed - seconds), () => {
			guilty.walk(toKitchen, RUN_SPEED, () => this.atKitchenDoor(guilty));
		});
	}

	/** Stop where he is. */
	private halt(man: Actor, pose = HANDS_UP): void {
		if (man.isWalking()) {
			const { x, z } = man.where();
			man.walk([new Vector3(x, 0, z)], RUN_SPEED, () => {
				man.face(NORTH);
				man.act(pose);
			});
		} else man.act(pose);
	}

	private throwReceipt(route: ReadonlyArray<Vector3>): void {
		this.placeReceipt(route[0]);
		const receipt = this.receipt!;
		this.scene.send(receipt, route, FLIGHT_SPEED, {
			arrived: () => {
				this.placeReceipt(route[route.size() - 1]);
				this.loose = true;
			},
		});
	}

	/** Standing up, so it can be seen from both sides. */
	private placeReceipt(at: Vector3): void {
		const { scene } = this;
		const spot = scene.place({ x: at.X, z: at.Z }, at.Y);
		this.receipt ??= buildReceipt(this.sting.plan.stub, RECEIPT_HEIGHT, spot, true, this.level);
		clearTrack(this.receipt);
		this.receipt.PivotTo(new CFrame(spot));
	}

	// ── The scramble ───────────────────────────────────────────────────────

	private atKitchenDoor(man: Actor): void {
		const { scene } = this;
		const guard = scene.crew().find((each) => scene.near(scene.spotOf(each), KITCHEN_DOOR, GUARD_REACH));
		if (guard !== undefined) {
			man.act(HANDS_UP);
			scene.say(guard.setup.name, "Kitchen's closed, friend.");
			return;
		}
		man.walk(onFloor(RUN_TO_HATCH), RUN_SPEED, () => this.atHatch(man));
	}

	private atHatch(man: Actor): void {
		const took = this.sting.snatch();
		if (took) {
			this.dropReceipt();
			this.scene.say("Sal", "He's got it! Out the back, into the alley!");
		}
		man.walk(onFloor(RUN_TO_ALLEY), RUN_SPEED, () => {
			if (took) {
				this.placeReceipt(new Vector3(DROP.x, RECEIPT_HEIGHT / 2 + 0.6, DROP.z));
				this.loose = true;
				this.scene.say("You see", "He's over the fence, but the receipt fell out of his coat.");
			}
			man.walk(OVER_THE_FENCE, RUN_SPEED, () => man.vanish());
		});
	}

	private grab(): void {
		if (!this.loose || !this.sting.grab()) return;
		this.dropReceipt();
		this.scene.say("Sal", "That's the one! Bring it here, I'm at the end of the counter.");
	}

	private dropReceipt(): void {
		this.loose = false;
		this.receipt?.Destroy();
		this.receipt = undefined;
	}

	// ── While it runs ──────────────────────────────────────────────────────

	private later(seconds: number, run: () => void): void {
		this.due.push({ at: this.scene.now() + seconds, run });
	}

	public step(): void {
		const now = this.scene.now();
		const ready = this.due.filter((each) => each.at <= now);
		if (ready.size() > 0) {
			this.due = this.due.filter((each) => each.at > now);
			for (const each of ready) each.run();
		}
		if (this.sting.phase === "read") {
			const on = isShowing(now - this.scaredAt);
			if (on !== this.showing) this.show(on);
		}
		for (const [, man] of this.men) man.step();
		this.sal.step();
	}

	/** A recruit is a second pair of eyes at a booth, or a cork in the kitchen door. */
	public pointed(recruit: Body, at: Spot): string | undefined {
		const { scene, sting } = this;
		if (sting.phase === "chase" || sting.phase === "done") return undefined;
		const seat = sting.phase !== "scramble" ? this.nearest(at, POINT_REACH) : undefined;
		if (seat !== undefined) return secondLook(sting, seat, recruit.stats.markSeconds > 0);
		// Anywhere in the back means the same: there is only one way in.
		if (at.z > HATCH.z && !scene.near(at, KITCHEN_DOOR, POINT_REACH)) return undefined;
		scene.on.crew.goHold(recruit.setup.id, scene.world(KITCHEN_DOOR));
		return "Nobody gets into that kitchen";
	}

	// ── Where it stands ────────────────────────────────────────────────────

	/** In front of the counter, or at its end when everyone ran to the back. */
	public exit(): Spot {
		const { finish } = this.sting;
		return finish === "hatch" || finish === "alley" ? COUNTER_END : COUNTER_FRONT;
	}

	public units(): number {
		return this.sting.phase === "done" ? 1 : 0;
	}

	public task(): string {
		return taskFor(this.sting);
	}

	public goal(): Goal {
		const { phase } = this.sting;
		if (phase === "scare") return { at: RUSE_SPOTS.till, label: "The till" };
		if (phase === "scramble") return { at: HATCH, label: "Receipt" };
		if (phase === "chase") return { at: DROP, label: "Receipt" };
		if (phase === "done") return { at: this.exit(), label: "Sal" };
		const { z } = this.leaving ? DOOR_SPOTS.west : SEAT_SPOTS.west;
		return { at: { x: 0, z }, label: this.leaving ? "The front door" : "The booths" };
	}
}
