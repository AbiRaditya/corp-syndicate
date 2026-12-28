/**
 * The House Cut, a return call: Bell Street already has the box. Send the
 * crowd into one of the two aisles, either to make the runner go the other way
 * or right on top of him, and bring the box out by the aisle that is left.
 */

import { BenefitJob } from "server/jobs/benefit/night";
import {
	buildCall,
	buildChute,
	buildCrush,
	buildFans,
	buildPedestal,
	closeAisle,
	useCall,
} from "server/jobs/benefit/props";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import {
	CALL_REACH,
	CORNER_CHAMP,
	CORNER_START,
	CROWD_CALLS,
	crush,
	CUTMAN_POST,
	inCrush,
	PEDESTAL,
	squeezedOut,
	TOWARDS,
	Way,
	WAYS,
} from "shared/jobs/benefitLayout";
import {
	callLabel,
	CASHIER_NAME,
	cornerTask,
	planCorner,
	RUNNER_HEALTH,
	RUNNER_WAITS,
	runnerWay,
} from "shared/jobs/benefitRules";
import { clearTrack } from "shared/jobs/moving";
import { Spot } from "shared/world/districtLayout";

const BELL_STREET = Color3.fromRGB(52, 88, 150);
const CHAMP_ROBE = Color3.fromRGB(150, 110, 40);
const RUNNER = "Quick Eddie";
/** Close enough to scare him into running. */
const TOO_CLOSE = 15;
const CROWD_SPEED = 26;
/** Long enough to get out of a crowd that wants your autograph. */
const STUCK_SECONDS = 4;

export class CornerJob extends BenefitJob {
	public readonly start = CORNER_START;
	protected readonly call = "corner" as const;
	private readonly plan = planCorner(this.scene.rng);
	private readonly calls = new Map<Way, Model>();
	private readonly paint = new Map<Way, Part>();
	private closed: Way | undefined;
	private handed = false;
	private started = false;

	protected furnish(level: Folder, origin: Vector3): void {
		buildPedestal(this.scene.place(PEDESTAL), level);
		buildChute(origin, false, level);
		for (const way of WAYS) {
			this.calls.set(way, buildCall(way, origin, level));
			this.paint.set(way, buildCrush(way, origin, level));
		}
	}

	public begin(): void {
		const { scene, plan } = this;
		this.runners.gateFor = () => runnerWay(plan, this.closed);
		this.box.put(PEDESTAL);
		scene.keepCalm();
		scene.hire([
			{
				name: RUNNER,
				weapon: "fists",
				at: { x: PEDESTAL.x, y: 0, z: PEDESTAL.z - 2.6 },
				jacket: BELL_STREET,
				health: RUNNER_HEALTH,
			},
			{
				name: "Lefty",
				weapon: "fists",
				at: { ...CUTMAN_POST, y: 0 },
				jacket: BELL_STREET,
				health: RUNNER_HEALTH,
			},
			{ name: "The champ", weapon: "fists", at: { ...CORNER_CHAMP[plan.champ], y: 0 }, jacket: CHAMP_ROBE },
		]);
		scene.say(
			CASHIER_NAME,
			`He has our box! The champ is holding the ${plan.champ} aisle for him. The crowd will fill one aisle for you.`,
		);
		this.later(RUNNER_WAITS, () => this.setOff());
	}

	private setOff(): void {
		if (this.started) return;
		this.started = true;
		const { scene } = this;
		scene.wakeUp();
		const now = os.clock();
		this.runners.release(0, now);
		this.runners.release(1, now + (scene.easy ? 2 : 0));
		scene.say(RUNNER, `Out of my way! I'm going ${runnerWay(this.plan, this.closed)}!`);
	}

	public step(): void {
		super.step();
		const { scene } = this;
		const runner = scene.on.fighters.get(scene.rivals[0]);
		if (runner === undefined) return;
		// He has it in his hands from the start, as soon as he has hands.
		if (!this.handed) this.handed = this.box.give(runner);
		const boss = scene.boss();
		if (this.started || boss === undefined) return;
		if (scene.near(scene.spotOf(boss), scene.spotOf(runner), TOO_CLOSE)) this.setOff();
	}

	protected canGrab(): boolean {
		return this.handed;
	}

	// ── The crowd ──────────────────────────────────────────────────────────

	protected special(_boss: Body, here: Spot, holding: boolean): Chore | undefined {
		if (this.closed !== undefined || holding || this.units() > 0) return undefined;
		const way = WAYS.find((each) => this.scene.near(here, CROWD_CALLS[each], CALL_REACH));
		if (way === undefined) return undefined;
		return { key: `crowd ${way}`, label: callLabel(way), seconds: 0, done: () => this.fill(way) };
	}

	private fill(way: Way): void {
		const { scene, level } = this;
		if (this.closed !== undefined || level === undefined) return;
		this.closed = way;
		for (const [, call] of this.calls) useCall(call);
		for (const [each, paint] of this.paint) if (each !== way) paint.Destroy();
		// He sees them coming and stops, which is the last thing he should do.
		const caught = this.isInside(0, way);
		if (caught) this.runners.hold(0, STUCK_SECONDS);
		const { x0, x1, z0, z1 } = crush(way);
		const middle = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
		const from = new Vector3(middle.x + TOWARDS[way] * 14, 0, middle.z);
		const fans = buildFans("aisle", scene.place({ x: from.X, z: from.Z }), level);
		scene.send(fans, [from, new Vector3(middle.x, 0, middle.z)], CROWD_SPEED, {
			arrived: () => {
				clearTrack(fans);
				fans.PivotTo(new CFrame(scene.place(middle)));
				this.crowdIn(way, caught);
			},
		});
		scene.say("The crowd", `Everybody into the ${way} aisle!`);
	}

	private isInside(index: number, way: Way): boolean {
		const body = this.scene.on.fighters.get(this.scene.rivals[index]);
		return body !== undefined && inCrush(way, this.scene.spotOf(body));
	}

	/** They stand shoulder to shoulder now. Whoever was in the way is out of it. */
	private crowdIn(way: Way, stopped: boolean): void {
		const { scene, level, box } = this;
		if (level === undefined) return;
		const runner = scene.on.fighters.get(scene.rivals[0]);
		const caught = runner !== undefined && box.carrier() === runner && (stopped || this.isInside(0, way));
		if (caught) {
			scene.on.carry.loseHold(runner);
			scene.say("You see", "The crowd has him! Somebody puts the box back in the ring.");
			this.cheer(2);
		}
		closeAisle(way, scene.placement, level);
		const inside = [...scene.rivals, ...scene.crew().map((body) => body.setup.id)];
		const boss = scene.boss();
		if (boss !== undefined) inside.push(boss.setup.id);
		for (const id of inside) {
			const body = scene.on.fighters.get(id);
			if (body === undefined || !inCrush(way, scene.spotOf(body))) continue;
			scene.on.fighters.place(id, scene.world(squeezedOut(way)));
		}
		if (caught) this.runners.hold(0, STUCK_SECONDS);
		else this.runners.reroute();
		this.setOff();
	}

	// ── What the screen says ───────────────────────────────────────────────

	public task(): string {
		return cornerTask(this.shownHolder(), this.closed, this.plan.champ, this.started, this.onSameSide());
	}

	/** Before the runner has it in his hands, it is as good as his. */
	private shownHolder() {
		return this.handed ? this.holder() : "them";
	}

	public goal(): Goal | undefined {
		if (this.closed === undefined && this.shownHolder() === "them" && !this.started) {
			return { at: CROWD_CALLS[this.plan.champ], label: "Call the crowd" };
		}
		return super.goal();
	}
}
