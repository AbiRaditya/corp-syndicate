/**
 * A car with somebody else at the wheel. It has a body like the Boss's car and
 * moves by the very same step, so it bumps, scrapes and slides like one. The
 * body is never seen: every screen draws the car from what trafficNews sends.
 */

import { Shape } from "server/jobs/drive/car";
import { Scene } from "server/jobs/scene";
import { BOSS_GROUP, CREW_GROUP } from "server/world/CrewModels";
import { box } from "server/world/JobProps";
import { ahead, Box, carBox, overlap } from "shared/chase/boxes";
import { CarState, ROAD_CAR_ID, ROAD_CAR_TAG, Sign } from "shared/chase/wire";
import { Feel, Pedals, PLAIN, STANDING_CAR, yawTowards } from "shared/sim/carMotion";
import { Ride, stepCar } from "shared/sim/driving";
import { DECOR } from "shared/sim/sight";
import { Spot } from "shared/world/districtLayout";

const PhysicsService = game.GetService("PhysicsService");
const RunService = game.GetService("RunService");

/** Passes through people and the Boss's car, because a touch between them is worked out by rule. */
const ROAD_CARS = "RoadCars";
const MIDDLE = 3;
const SHELL = new Vector3(5.4, 2, 11.4);
const NOTHING: Pedals = { steer: 0, gas: false, brake: false, hand: false };
/** Slower than this it is as solid as a wall. */
const STANDS = 1.5;
/** How fast it gives way to the Boss's car. */
const GIVES = 14;
const MOST_GIVEN = 26;

const moving = new Set<RoadCar>();
/** Their bodies cannot be stood on, so there is nothing to leave out. */
const NOBODY = new Array<Instance>();
let started = false;

function start(): void {
	if (started) return;
	started = true;
	PhysicsService.RegisterCollisionGroup(ROAD_CARS);
	for (const group of [BOSS_GROUP, CREW_GROUP]) PhysicsService.CollisionGroupSetCollidable(ROAD_CARS, group, false);
	RunService.BindToSimulation(() => {
		for (const car of moving) car.step();
	}, Enum.StepFrequency.Hz60);
}

let lastId = 0;

export class RoadCar {
	public readonly id: number;
	public pedals = NOTHING;
	public top = 0;
	public sign: Sign = "drives";
	public nerve = 0;
	/** The Boss's car, which it never goes through. */
	public yields: Box | undefined;
	private readonly model: Model;
	private readonly shell: Part;
	private ride: Ride = { motion: { ...STANDING_CAR, yaw: 0 }, sag: 0, pace: 0, fall: 0 };
	private hardest = 0;
	private grounded = true;

	constructor(
		private readonly scene: Scene,
		level: Instance,
		shape: Shape,
		at: Spot,
		way: Spot,
		private readonly heavy = false,
		private readonly feel: Feel = PLAIN,
	) {
		start();
		lastId = (lastId % 250) + 1;
		this.id = lastId;
		const place = scene.place(at);
		this.model = shape(CFrame.lookAt(place, place.add(new Vector3(0, 0, -1))));
		// Never glass: whoever is after you should be seen, in front of your own car as well.
		this.model.RemoveTag(DECOR);
		for (const part of this.model.GetDescendants()) {
			part.RemoveTag(DECOR);
			if (!part.IsA("BasePart")) continue;
			part.Anchored = true;
			part.CanCollide = false;
			part.CanQuery = false;
			part.CanTouch = false;
		}
		// Moved by its middle, where the body is, nose first.
		const middle = box("Middle", Vector3.one, scene.place(at, MIDDLE), { color: new Color3() }, this.model);
		middle.Transparency = 1;
		middle.CanQuery = false;
		this.model.PrimaryPart = middle;
		this.model.SetAttribute(ROAD_CAR_ID, this.id);
		this.model.AddTag(ROAD_CAR_TAG);
		this.model.Parent = level;
		const shell = box("RoadCarShell", SHELL, new CFrame(), { color: new Color3() }, undefined);
		shell.Transparency = 1;
		shell.CanCollide = true;
		shell.CanQuery = false;
		shell.CanTouch = false;
		shell.CustomPhysicalProperties = new PhysicalProperties(0.2, 0, 0, 100, 1);
		shell.CollisionGroup = heavy ? "Default" : ROAD_CARS;
		shell.Parent = level;
		this.shell = shell;
		this.put(at, way);
		shell.Anchored = false;
		moving.add(this);
	}

	public where(): Spot {
		const { X, Z } = this.shell.Position;
		const { originX, originZ } = this.scene.placement;
		return { x: X - originX, z: Z - originZ };
	}

	public box(): Box {
		return carBox(this.where(), this.ride.motion.yaw);
	}

	public motion() {
		return this.ride.motion;
	}

	public real(): number {
		const { X, Z } = this.shell.AssemblyLinearVelocity;
		return math.sqrt(X * X + Z * Z);
	}

	/** The hardest bump since somebody last asked. */
	public impact(): number {
		const { hardest } = this;
		this.hardest = 0;
		return hardest;
	}

	public put(at: Spot, way: Spot): void {
		const middle = this.scene.place(at, MIDDLE);
		const facing = CFrame.lookAt(middle, middle.add(new Vector3(way.x, 0, way.z)));
		this.shell.CFrame = facing;
		this.shell.AssemblyLinearVelocity = new Vector3();
		this.shell.AssemblyAngularVelocity = new Vector3();
		this.ride = {
			motion: { ...STANDING_CAR, yaw: yawTowards(new Vector3(way.x, 0, way.z)) },
			sag: 0,
			pace: 0,
			fall: 0,
		};
		this.follow();
	}

	/** Nobody sits in it any more. It stays where it is, solid. */
	public leave(): void {
		this.pedals = NOTHING;
		moving.delete(this);
		this.shell.Anchored = true;
		this.shell.CollisionGroup = "Default";
		this.ride = { ...this.ride, motion: { ...STANDING_CAR, yaw: this.ride.motion.yaw } };
		this.follow();
	}

	public close(): void {
		moving.delete(this);
		this.model.Destroy();
		this.shell.Destroy();
	}

	/** Beside either door, on this side of the car. */
	public door(side: 1 | -1): Spot {
		const [at, way] = [this.where(), ahead(this.ride.motion.yaw)];
		return { x: at.x - way.z * 5 * side, z: at.z + way.x * 5 * side };
	}

	/** Inside the simulation: sixty times a second, and nothing but motion. */
	public step(): void {
		const { shell, feel } = this;
		const after = stepCar(shell, NOBODY, this.ride, this.pedals, { top: this.top, feel, trusts: true });
		this.ride = after;
		this.grounded = after.grounded;
		this.hardest = math.max(this.hardest, after.impact);
		const { yields } = this;
		if (yields === undefined || this.heavy) return;
		const push = overlap(this.box(), yields);
		if (push === undefined) return;
		const by = math.min(MOST_GIVEN, push.depth * GIVES);
		shell.AssemblyLinearVelocity = shell.AssemblyLinearVelocity.add(new Vector3(push.x * by, 0, push.z * by));
	}

	/** Outside it, a few times a second. Standing, it is something to drive round. */
	public settle(): void {
		if (this.heavy || this.shell.Anchored) return;
		const solid = this.real() < STANDS && math.abs(this.ride.motion.speed) < STANDS;
		const clear = this.yields === undefined || overlap(this.box(), this.yields) === undefined;
		const group = solid && clear ? "Default" : ROAD_CARS;
		if (this.shell.CollisionGroup !== group) this.shell.CollisionGroup = group;
	}

	/** Where the drawn car really stands, for whoever comes near later. */
	public follow(): void {
		this.model.PivotTo(this.shell.CFrame);
	}

	public state(): CarState {
		const { shell, ride, pedals, grounded, sign, nerve, id } = this;
		return {
			id,
			at: shell.Position,
			motion: ride.motion,
			pedals,
			real: this.real(),
			pitch: math.asin(math.clamp(shell.CFrame.LookVector.Y, -1, 1)),
			grounded,
			sign,
			nerve,
		};
	}
}
