/**
 * The House Cut, first run: one cashbox in the middle of the ring, a runner on
 * either side and a champion who wants a fight. Be quicker than all of them
 * by sliding under the ropes, then walk it out or bank it down the chute.
 */

import { BenefitJob } from "server/jobs/benefit/night";
import { buildBell, buildBoxProp, buildChute, buildPedestal, lightBell, setLid } from "server/jobs/benefit/props";
import {
	CASHIER,
	CHAMP_POST,
	CHUTE,
	CHUTE_END,
	CHUTE_MOUTH,
	CHUTE_REACH,
	MISSED,
	PEDESTAL,
	RUNNER_POSTS,
	WAYS,
} from "shared/jobs/benefitLayout";
import {
	BELL_AFTER,
	CASHIER_NAME,
	countsAsOpen,
	EASY_HEAD_START,
	HEAD_START,
	isLidOpen,
	planRing,
	ringTask,
	RUNNER_HEALTH,
	SECOND_STEP,
} from "shared/jobs/benefitRules";
import { Spot } from "shared/world/districtLayout";

const BELL_STREET = Color3.fromRGB(52, 88, 150);
const CHAMP_ROBE = Color3.fromRGB(150, 110, 40);
/** Moving this far from the start counts as going for it. */
const OFF_THE_MARK = 3;
const FLIGHT_SPEED = 30;
const BELL_AT: Spot = { x: 12, z: -36 };

export class RingJob extends BenefitJob {
	protected readonly call = "ring" as const;
	private readonly eager = planRing(this.scene.rng);
	private bell: Model | undefined;
	private chute: Model | undefined;
	private lidOpen = false;
	private started = false;
	private atChute = false;

	protected furnish(level: Folder, origin: Vector3): void {
		buildPedestal(this.scene.place(PEDESTAL), level);
		this.chute = buildChute(origin, true, level);
		this.bell = buildBell(this.scene.place(BELL_AT), level);
	}

	public begin(): void {
		const { scene } = this;
		this.box.put(PEDESTAL);
		scene.keepCalm();
		scene.hire([
			...WAYS.map((way) => ({
				name: way === "west" ? "Quick Eddie" : "Lefty",
				weapon: "fists" as const,
				at: { ...RUNNER_POSTS[way], y: 0 },
				jacket: BELL_STREET,
				health: RUNNER_HEALTH,
			})),
			{ name: "The champ", weapon: "fists", at: { ...CHAMP_POST, y: 0 }, jacket: CHAMP_ROBE },
		]);
		scene.say(CASHIER_NAME, "First box to a hatch or a car counts! Under the ropes, quick, before those two!");
		this.later(BELL_AFTER, () => this.ring());
	}

	/** They all go at once, except that nobody is quite as quick as a Boss who made up his mind. */
	private ring(): void {
		if (this.started) return;
		this.started = true;
		const { scene } = this;
		if (this.bell !== undefined) lightBell(this.bell, true);
		scene.say("The bell", "Ding!");
		this.cheer(2);
		scene.wakeUp();
		const start = os.clock() + (scene.easy ? EASY_HEAD_START : HEAD_START);
		WAYS.forEach((way, i) => this.runners.release(i, start + (way === this.eager ? 0 : SECOND_STEP)));
	}

	public step(): void {
		super.step();
		const { scene } = this;
		const boss = scene.boss();
		if (!this.started && boss !== undefined && !scene.near(scene.spotOf(boss), this.start, OFF_THE_MARK))
			this.ring();
		this.pointAtChute();
		const open = isLidOpen(scene.now());
		if (open === this.lidOpen || this.chute === undefined) return;
		this.lidOpen = open;
		setLid(this.chute, open);
	}

	protected special(): undefined {
		return undefined;
	}

	/** Whoever stands at the chute with the box can load it there instead of at the cashier's. */
	private pointAtChute(): void {
		const { scene, box } = this;
		const carrier = box.holder() === "us" ? box.carrier() : undefined;
		const near = carrier !== undefined && scene.near(scene.spotOf(carrier), CHUTE, CHUTE_REACH + 2);
		if (near === this.atChute) return;
		this.atChute = near;
		scene.on.carry.moveVan(scene.site, scene.world(near ? CHUTE : CASHIER));
	}

	public delivered(): void {
		if (this.atChute) this.bank();
		else super.delivered();
	}

	/** Through an open lid it is as good as paid in. Off a shut one it comes down beside the ring. */
	private bank(): void {
		const { scene, box, level } = this;
		if (level === undefined) return;
		this.atChute = false;
		scene.on.carry.moveVan(scene.site, scene.world(CASHIER));
		const goesIn = countsAsOpen(scene.now());
		box.launch();
		const mouth = CHUTE_MOUTH.add(new Vector3(0, 1.4, 0));
		const prop = buildBoxProp(scene.place(CHUTE, 4), level);
		const hand = new Vector3(CHUTE.x, 4, CHUTE.z);
		const route = goesIn
			? [hand, mouth, CHUTE_MOUTH.add(new Vector3(0, 0.8, 0)), CHUTE_END.add(new Vector3(0, 0.8, 0))]
			: [hand, mouth, new Vector3(23, 11, -47), new Vector3(MISSED.x, 0.9, MISSED.z)];
		scene.send(prop, route, FLIGHT_SPEED, {
			arrived: () => {
				prop.Destroy();
				if (goesIn) {
					this.win("Straight into my lap! Come round and collect your share.");
					return;
				}
				box.put(PEDESTAL, MISSED);
				scene.say(CASHIER_NAME, "It bounced off the lid! It's on the floor beside the ring!");
			},
		});
	}

	public task(): string {
		return ringTask(this.holder(), this.started, this.onSameSide());
	}
}
