/**
 * The passenger lift. Step on and it goes, so it works with a case in your
 * hands. The platform is only for show: the server holds the Boss still and
 * moves them along with it, so nobody can fall through or off.
 */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { distance } from "shared/carry/carryRules";
import { atGate, LANDING, LIFT_SPEED, OFF_THE_GROUND, onPad, PAD, UPSTAIRS } from "shared/jobs/crossLayout";
import { Post, Spot } from "shared/world/districtLayout";

/** Long enough to walk across it without meaning anything by that. */
const DWELL = 0.35;
const STEP_OFF = 0.35;
/** The lift comes to whoever gets this close. */
const COMES = 16;

type Level = 0 | 1;

export class Lift {
	/** Whether it may take the Boss there now. */
	public mayGo: (up: boolean) => boolean = () => true;
	/** The platform starts to move with the Boss on it. */
	public left: (up: boolean) => void = () => {};
	/** The Boss has just been let off. */
	public arrived: (up: boolean) => void = () => {};
	/** Studs a second on the way down. */
	public downSpeed = LIFT_SPEED;
	private at: Level = 0;
	private busy = false;
	/** They have been off it since the last ride. */
	private armed = true;
	private standingSince: number | undefined;
	private held: BasePart | undefined;

	constructor(
		private readonly scene: Scene,
		public readonly platform: Model,
	) {}

	public isRiding(): boolean {
		return this.held !== undefined;
	}

	/** Without anyone on it. */
	public startAt(level: Level): void {
		this.at = level;
		this.platform.PivotTo(new CFrame(this.scene.place(PAD, level * UPSTAIRS)));
	}

	private send(to: Level, speed: number): void {
		this.busy = true;
		const [from, up] = [this.at * UPSTAIRS, to * UPSTAIRS];
		this.scene.send(this.platform, [new Vector3(PAD.x, from, PAD.z), new Vector3(PAD.x, up, PAD.z)], speed, {
			arrived: () => {
				this.at = to;
				this.busy = false;
			},
		});
	}

	public step(): void {
		const boss = this.scene.boss();
		if (boss === undefined || this.held !== undefined || boss.fighter.downSince !== undefined) return;
		const here = this.scene.spotOf(boss);
		const feet = boss.root.Position.Y - 3;
		const upstairs = feet > UPSTAIRS - 3;
		const ground = feet < OFF_THE_GROUND;
		if (!(ground && onPad(here, 1.5)) && !(upstairs && atGate(here, 1.2))) this.armed = true;
		const level: Level | undefined = ground ? 0 : upstairs ? 1 : undefined;
		if (level === undefined || this.busy) {
			this.standingSince = undefined;
			return;
		}
		if (level !== this.at) {
			if (distance(here, level === 0 ? PAD : LANDING) < COMES) this.send(level, LIFT_SPEED * 1.5);
			return;
		}
		const on = level === 0 ? onPad(here) : atGate(here);
		if (!on || !this.armed || !this.mayGo(level === 0)) {
			this.standingSince = undefined;
			return;
		}
		this.standingSince ??= os.clock();
		if (os.clock() - this.standingSince >= DWELL) this.ride(boss, here, level === 0);
	}

	private ride(boss: Body, here: Spot, up: boolean): void {
		const speed = up ? LIFT_SPEED : this.downSpeed;
		const { root } = boss;
		this.held = root;
		this.armed = false;
		this.standingSince = undefined;
		root.Anchored = true;
		const seconds = UPSTAIRS / speed;
		const facing = up ? new Vector3(1, 0, -0.4) : new Vector3(0, 0, -1);
		// Going down starts with a step onto the platform, going up ends with one off it.
		const on = up ? here : PAD;
		const legs: ReadonlyArray<{ from: Post; to: Post; seconds: number }> = up
			? [
					{ from: { ...on, y: 0 }, to: { ...on, y: UPSTAIRS }, seconds },
					{ from: { ...on, y: UPSTAIRS }, to: { ...LANDING, y: UPSTAIRS }, seconds: STEP_OFF },
				]
			: [
					{ from: { ...here, y: UPSTAIRS }, to: { ...on, y: UPSTAIRS }, seconds: STEP_OFF },
					{ from: { ...on, y: UPSTAIRS }, to: { ...on, y: 0 }, seconds },
				];
		if (up) {
			this.send(1, speed);
			this.left(true);
		} else this.busy = true;
		task.spawn(() => {
			for (const leg of legs) {
				if (!up && leg === legs[1]) {
					this.send(0, speed);
					this.left(false);
				}
				const since = os.clock();
				let share = 0;
				// Someone who drops out and returns has a new body, and this one is left alone.
				while (share < 1 && this.held === root && boss.root === root) {
					share = math.min(1, (os.clock() - since) / leg.seconds);
					const { from, to } = leg;
					const at = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
					this.scene.on.fighters.place(
						boss.setup.id,
						this.scene.world(at),
						from.y + (to.y - from.y) * share,
						facing,
					);
					task.wait();
				}
			}
			if (this.held !== root) return;
			this.stop();
			this.arrived(up);
		});
	}

	public stop(): void {
		if (this.held !== undefined) this.held.Anchored = false;
		this.held = undefined;
	}
}
