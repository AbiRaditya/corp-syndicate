/**
 * The Double Cross, a return call: both cases are upstairs. Each gets its own
 * car lift. You ride one down and turn the other round when it meets the
 * light, so that both land together. If not, the second one rolls out at the
 * back, on the wrong side of the wall.
 */

import { AMBER, Goods, TEAL } from "server/jobs/cross/case";
import { CrossJob } from "server/jobs/cross/garage";
import { Man } from "server/jobs/cross/gang";
import { buildCarLift, buildCaseProp, buildMastLight, buildShaftDoor, CASE_HEIGHT } from "server/jobs/cross/props";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	BACK_DOOR,
	DOWN_FACING,
	DOWN_START,
	FRONT_DOOR,
	LIFT_SPEED,
	NICO_WAITS,
	OFF_THE_GROUND,
	ON_PAD,
	PAD,
	ROLL_REACH,
	ROLLS_OFF,
	SHAFT_MIDDLE,
	UP_HERE,
	UP_THERE,
	UPSTAIRS,
} from "shared/jobs/crossLayout";
import {
	BROKER,
	CLIMB_SPEED,
	downTask,
	Landing,
	NICO,
	planLifts,
	RIDE_SECONDS,
	ROOF,
	toleranceFor,
	TwoLifts,
	VINCE,
} from "shared/jobs/crossRules";
import { clearTrack } from "shared/jobs/moving";
import { Post, Spot } from "shared/world/districtLayout";

const ROLL_SPEED = 14;

export class DownJob extends CrossJob {
	public readonly start = DOWN_START;
	public readonly facing = DOWN_FACING;
	protected readonly farewell = "Smooth as butter. Both of them, and nobody upstairs heard a thing.";
	private readonly lifts: TwoLifts;
	private readonly props = new Map<Goods, Part>();
	/** Pushed towards a lift. */
	private readonly loadedUp = new Set<Goods>();
	/** How many of them are on it by now. */
	private aboard = 0;
	private carLift!: Model;
	private light!: Model;
	private front!: Part;
	private back!: Part;
	private landed: Landing | undefined;
	private rode = false;
	private warned = false;

	constructor(scene: CrossJob["scene"]) {
		super(scene, { amber: "the first case", teal: "the second case" });
		this.lifts = new TwoLifts(planLifts(scene.rng), toleranceFor(scene.easy));
	}

	protected furnish(level: Folder): void {
		const { scene } = this;
		const place = (spot: Spot, y?: number) => scene.place(spot, y);
		const high = CASE_HEIGHT / 2;
		this.props.set(this.amber, buildCaseProp(place(UP_HERE, UPSTAIRS + high), AMBER, level));
		this.props.set(this.teal, buildCaseProp(place(UP_THERE, UPSTAIRS + high), TEAL, level));
		this.carLift = buildCarLift(place(SHAFT_MIDDLE, UPSTAIRS), level);
		this.light = buildMastLight(place(SHAFT_MIDDLE, this.lifts.light(0)), level);
		this.light.PivotTo(new CFrame(place(SHAFT_MIDDLE, ROOF)));
		this.front = buildShaftDoor(true, place, level);
		this.back = buildShaftDoor(false, place, level);
		this.lift.startAt(1);
		this.lift.downSpeed = UPSTAIRS / RIDE_SECONDS;
		this.lift.mayGo = (up) => up || this.rode || this.aboard === 2;
		this.lift.left = (up) => {
			if (!up && !this.rode) this.setOff();
		};
		this.lift.arrived = (up) => {
			if (!up) this.touchDown();
			if (this.rode) this.lift.downSpeed = LIFT_SPEED;
		};
	}

	public begin(): void {
		const { scene } = this;
		const boss = scene.boss();
		if (boss !== undefined) {
			const facing = new Vector3(DOWN_FACING.x, 0, DOWN_FACING.z);
			scene.on.fighters.place(boss.setup.id, scene.world(DOWN_START), UPSTAIRS, facing);
		}
		this.gang.hire(NICO_WAITS);
		scene.say(BROKER, "Two cases, two car lifts. The doors to your deck only open when both lifts land together.");
		scene.say(BROKER, "Somebody on the roof keeps calling the far one. Turn it round while you ride down.");
	}

	// ── Upstairs ───────────────────────────────────────────────────────────

	protected special(_boss: Body, here: Spot, feet: number): Chore | undefined {
		if (this.rode || feet < OFF_THE_GROUND) return undefined;
		for (const [goods, at, label] of [
			[this.amber, UP_HERE, "Roll it onto your lift"],
			[this.teal, UP_THERE, "Roll it onto the far lift"],
		] as ReadonlyArray<readonly [Goods, Post, string]>) {
			if (this.loadedUp.has(goods) || !this.scene.near(here, at, ROLL_REACH)) continue;
			return { key: `roll ${goods.title}`, label, seconds: 0.3, done: () => this.roll(goods) };
		}
		return undefined;
	}

	/** Onto its platform, and from then on it goes where that goes. */
	private roll(goods: Goods): void {
		if (this.loadedUp.has(goods)) return;
		this.loadedUp.add(goods);
		const first = goods === this.amber;
		const [from, to] = first ? [UP_HERE, ON_PAD] : [UP_THERE, SHAFT_MIDDLE];
		// Straight across, through the gate or under the rail.
		const middle = first ? { x: from.x, z: to.z } : { x: from.x, z: to.z + 3 };
		this.push(goods, [from, middle, to], UPSTAIRS, () => {
			const prop = this.props.get(goods);
			if (prop !== undefined) prop.Parent = first ? this.lift.platform : this.carLift;
			this.aboard += 1;
		});
		if (this.loadedUp.size() === 2) this.scene.say("You see", "Both on. Your lift is at the south end. Step on.");
	}

	private push(goods: Goods, way: ReadonlyArray<Spot>, floor: number, arrived: () => void): void {
		const prop = this.props.get(goods);
		if (prop === undefined) return;
		const y = floor + CASE_HEIGHT / 2;
		this.scene.send(
			prop,
			way.map(({ x, z }) => new Vector3(x, y, z)),
			ROLL_SPEED,
			{
				arrived: () => {
					clearTrack(prop);
					arrived();
				},
			},
		);
	}

	// ── On the way down ────────────────────────────────────────────────────

	private setOff(): void {
		const { scene, lifts } = this;
		this.rode = true;
		lifts.start(scene.now());
		this.sendOther();
		scene.say(NICO, "Which door is it going to be, eh? I'll take the back one.");
		// The light only starts to move when there is room for it on the masts.
		const wait = math.max(0, RIDE_SECONDS - ROOF / lifts.plan.drop);
		this.later(wait, () => {
			const from = lifts.light(scene.now());
			this.light.PivotTo(new CFrame(scene.place(SHAFT_MIDDLE, from)));
			const way = [from, 0].map((y) => new Vector3(SHAFT_MIDDLE.x, y, SHAFT_MIDDLE.z));
			scene.send(this.light, way, lifts.plan.drop, { arrived: () => clearTrack(this.light) });
		});
	}

	/** The way it was last told to go, from where it is. */
	private sendOther(): void {
		const { scene, lifts } = this;
		const up = lifts.isGoingUp();
		const from = lifts.height(scene.now());
		const way = [from, up ? ROOF : 0].map((y) => new Vector3(SHAFT_MIDDLE.x, y, SHAFT_MIDDLE.z));
		scene.send(this.carLift, way, up ? CLIMB_SPEED : lifts.plan.drop);
	}

	protected onLift(): Chore | undefined {
		const { lifts, scene } = this;
		if (!lifts.canReverse(scene.now())) return undefined;
		const label = lifts.isGoingUp() ? "Send the far lift down" : "Send it up again";
		return { key: `reverse ${lifts.isGoingUp()}`, label, seconds: 0, done: () => this.reverse() };
	}

	private reverse(): void {
		if (this.lifts.reverse(this.scene.now())) this.sendOther();
	}

	/** Your own lift is down, and the first case rolls off beside the car. */
	private touchDown(): void {
		const prop = this.props.get(this.amber);
		if (prop === undefined || prop.Parent !== this.lift.platform) return;
		prop.Parent = this.level;
		this.push(this.amber, [ON_PAD, ROLLS_OFF], 0, () => this.becomes(this.amber, ROLLS_OFF));
	}

	/** From here on it is something to carry. */
	private becomes(goods: Goods, at: Post): void {
		this.props.get(goods)?.Destroy();
		this.props.delete(goods);
		goods.put(at);
	}

	protected tick(now: number): void {
		const { lifts, scene } = this;
		if (!this.rode || this.landed !== undefined) return;
		if (lifts.settle(now)) this.sendOther();
		const landed = lifts.landing(now);
		if (landed === undefined) return;
		this.landed = landed;
		const good = landed === "together";
		const door = good ? this.front : this.back;
		// Rolled up under its lintel.
		door.Size = new Vector3(10, 0.8, 0.6);
		door.Position = door.Position.add(new Vector3(0, 3.6, 0));
		const prop = this.props.get(this.teal);
		if (prop !== undefined) prop.Parent = this.level;
		const at = good ? FRONT_DOOR : BACK_DOOR;
		this.push(this.teal, [SHAFT_MIDDLE, at], 0, () => this.becomes(this.teal, at));
		this.light.Destroy();
		if (good) {
			scene.say("The lifts", "Ding ding! Both down, and the doors to your deck roll up.");
			scene.say(NICO, "They went out at the front! Of all the luck!");
		} else {
			const line = landed === "early" ? "It landed long before you" : "It landed long after you";
			scene.say("You see", `${line}, and went out at the back. Take the lift and the ramp!`);
		}
	}

	// ── The other crew ─────────────────────────────────────────────────────

	public lead(): boolean {
		return false;
	}

	public idle(man: Man): Spot {
		return man.index === 0 && !this.car.isStuck() ? { x: NICO_WAITS.x + 2, z: NICO_WAITS.z } : super.idle(man);
	}

	public wants(goods: Goods): boolean {
		if (!this.car.isParked() || !this.isTempting(goods)) return false;
		if (!this.warned) {
			this.warned = true;
			this.scene.say(goods === this.teal ? NICO : VINCE, "Look at that. Nobody's here. Come to me!");
		}
		return true;
	}

	// ── For the Boss ───────────────────────────────────────────────────────

	protected isDone(): boolean {
		return this.cases.every((each) => each.where() === "ours");
	}

	private isUpstairs(): boolean {
		const boss = this.scene.boss();
		return boss !== undefined && boss.root.Position.Y - 3 > OFF_THE_GROUND;
	}

	public task(): string {
		return downTask({
			toLoad: 2 - this.loadedUp.size(),
			riding: this.lift.isRiding() && this.landed === undefined,
			goingUp: this.lifts.isGoingUp(),
			landed: this.landed,
			below: !this.isUpstairs(),
			before: !this.rode,
			first: this.amber.where(),
			second: this.teal.where(),
			stuck: this.car.isStuck(),
		});
	}

	public goal(): Goal | undefined {
		if (!this.rode) {
			if (!this.isUpstairs()) return { at: PAD, label: "Lift" };
			if (!this.loadedUp.has(this.amber)) return { at: UP_HERE, label: "First case" };
			return this.loadedUp.has(this.teal)
				? { at: PAD, label: "Your lift" }
				: { at: UP_THERE, label: "Second case" };
		}
		if (this.landed === undefined) return { at: SHAFT_MIDDLE, label: "Second lift" };
		const [first, second] = [this.amber.where(), this.teal.where()];
		if (this.units() > 0 || first === "us" || second === "us") return this.homeward();
		if (first === "trunk" || second === "trunk") return this.afterThem();
		if (first !== "ours") return this.mark(this.amber, "First case");
		return this.mark(this.teal, "Second case");
	}
}
