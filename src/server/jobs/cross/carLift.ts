/** The car lift. Whoever stands on it goes along, and so does a case. The server holds people to it, so nobody falls through. */

import { isCarried, makeRoom } from "server/jobs/room";
import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { box } from "server/world/JobProps";
import { wear } from "server/world/Kit";
import { LIFT_SPEED } from "shared/jobs/cross";
import { Chore } from "server/services/HandsService";
import { isAt } from "server/jobs/errands";
import { DECK, LIFT, LIFT_MIDDLE, LIFT_SWITCH_DOWN, LIFT_SWITCH_UP } from "shared/places/garage";
import { isUp } from "shared/combat/combatRules";

const HAZARD = Color3.fromRGB(224, 166, 44);
const PLATE = Color3.fromRGB(104, 108, 116);
const THICK = 0.6;
const REACH = 6;
const WIDE = LIFT.x1 - LIFT.x0 - 0.6;
const LONG = LIFT.z1 - LIFT.z0 - 0.6;
/** Coming down, this is as low as it gets over somebody's head. */
const HEADS = 6.6;
/** From the floor to the middle of a body. */
const MIDDLE = 3.2;

export class CarLift {
	private readonly plate: Part;
	private height = DECK;
	private goal = DECK;
	private riders = new Map<string, { readonly body: Body; readonly offset: Vector3 }>();
	/** Whoever lies on it. They are put down where it stops. */
	private lying = new Set<Body>();
	private arrived: (() => void) | undefined;

	constructor(
		private readonly scene: Scene,
		level: Instance,
	) {
		this.plate = box(
			"LiftPlate",
			new Vector3(WIDE, THICK, LONG),
			scene.place(LIFT_MIDDLE, DECK - THICK / 2),
			{ color: PLATE, material: Enum.Material.DiamondPlate, solid: true },
			level,
		);
		if (wear("crown/lift plate", this.plate.Size, this.plate) !== undefined) {
			this.plate.Transparency = 1;
			return;
		}
		for (const z of [-1, 1]) {
			const edge = box(
				"LiftEdge",
				new Vector3(WIDE, 0.1, 0.8),
				this.plate.Position.add(new Vector3(0, THICK / 2, (z * (LONG - 0.8)) / 2)),
				{ color: HAZARD },
				this.plate,
			);
			edge.Anchored = false;
			const weld = new Instance("WeldConstraint");
			weld.Part0 = this.plate;
			weld.Part1 = edge;
			weld.Parent = edge;
		}
	}

	public isMoving(): boolean {
		return this.height !== this.goal;
	}

	public isUp(): boolean {
		return this.height === DECK;
	}

	/** How high the plate is now. */
	public floor(): number {
		return this.height;
	}

	/** They stand on it. */
	public carries(boss: Body): boolean {
		const { x, z } = this.scene.spotOf(boss);
		const floor = this.scene.on.fighters.standingAt(boss).y ?? 0;
		return math.abs(floor - this.height) < 3 && x > LIFT.x0 && x < LIFT.x1 && z > LIFT.z0 && z < LIFT.z1;
	}

	/** From the plate, or by one of the two switches. */
	public choreFor(boss: Body): Chore | undefined {
		if (this.isMoving()) return undefined;
		const { scene } = this;
		const onPlate = this.carries(boss);
		if (!onPlate && !isAt(scene, boss, LIFT_SWITCH_UP, REACH) && !isAt(scene, boss, LIFT_SWITCH_DOWN, REACH))
			return undefined;
		const label = onPlate ? (this.isUp() ? "Ride down" : "Ride up") : "Call the lift";
		return { key: "lift", label, seconds: 0.3, done: () => this.send() };
	}

	/** To the other floor. Everybody on the plate comes along. */
	public send(arrived?: () => void): void {
		if (this.isMoving()) return;
		this.goal = this.height === DECK ? 0 : DECK;
		this.arrived = arrived;
		const { scene } = this;
		const middle = this.plate.Position;
		for (const id of scene.stage.people) {
			const body = scene.on.fighters.get(id);
			if (body === undefined || isCarried(body)) continue;
			const offset = body.root.Position.sub(middle);
			const over = offset.Y > 0 && offset.Y < MIDDLE + 3;
			if (!over || math.abs(offset.X) > WIDE / 2 || math.abs(offset.Z) > LONG / 2) continue;
			if (!isUp(body.fighter)) {
				this.lying.add(body);
				continue;
			}
			this.riders.set(id, { body, offset });
			body.root.Anchored = true;
		}
	}

	/** Every frame. */
	public frame(seconds: number): void {
		if (!this.isMoving()) return;
		const way = math.sign(this.goal - this.height);
		const before = this.height;
		this.height += way * LIFT_SPEED * seconds;
		if ((this.goal - this.height) * way <= 0) this.height = this.goal;
		if (before > HEADS && this.height <= HEADS) this.clearBelow();
		this.plate.CFrame = new CFrame(
			this.scene.place(LIFT_MIDDLE, this.height - THICK / 2 + (this.height === 0 ? 0.3 : 0)),
		);
		for (const [, { body, offset }] of this.riders) {
			if (body.root.Parent === undefined) continue;
			const at = this.plate.Position.add(new Vector3(offset.X, MIDDLE + THICK / 2, offset.Z));
			body.root.CFrame = body.root.CFrame.Rotation.add(at);
		}
		if (this.isMoving()) return;
		this.letGo();
		const { arrived } = this;
		this.arrived = undefined;
		arrived?.();
	}

	/** Nobody stays where it is about to come down. */
	private clearBelow(): void {
		const size = new Vector3(WIDE, HEADS, LONG);
		const at = new CFrame(this.scene.place(LIFT_MIDDLE, HEADS / 2));
		const rides = (body: Body) => this.riders.has(body.setup.id) || this.lying.has(body);
		makeRoom(this.scene.on.fighters, at, size, [this.plate], rides);
	}

	public letGo(): void {
		const { fighters } = this.scene.on;
		for (const body of this.lying)
			if (!isUp(body.fighter) && !isCarried(body))
				fighters.place(body.setup.id, fighters.pointOf(body), this.height);
		this.lying.clear();
		for (const [, { body }] of this.riders) body.root.Anchored = false;
		this.riders.clear();
	}
}
