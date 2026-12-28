/**
 * A car the Boss can get into. Parked it is scenery with a solid middle. At the
 * wheel the Boss wears it: hidden inside, and moved by shared/sim/driving.
 */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { drawCar } from "server/world/Dressing";
import { box } from "server/world/JobProps";
import { yawTowards } from "shared/sim/carMotion";
import { DRIVE_SPEED, DRIVE_TOP, DRIVE_YAW } from "shared/sim/driving";
import { Spot } from "shared/world/districtLayout";

/** A Boss's middle above the ground. */
const MIDDLE = 3;
const CAR_LENGTH = 11.4;
const CAR_WIDTH = 5.4;
/** Clear of the ground, so it can climb a bank. */
const BUMPER = 1.9;
const DOOR_SIDE = 5;
export const CAR_REACH = 8;

interface Hidden {
	readonly item: BasePart | Decal;
	readonly transparency: number;
}

export type Shape = (at: CFrame) => Model;

export class DriveCar {
	private model: Model | undefined;
	private solid: BasePart | undefined;
	private driver: Body | undefined;
	/** The body part the car hangs on. A respawn gives the same Boss a new one. */
	private seat: BasePart | undefined;
	private readonly hidden = new Array<Hidden>();
	private at: Spot = { x: 0, z: 0 };
	private way: Spot = { x: 0, z: -1 };

	constructor(
		private readonly scene: Scene,
		private readonly level: Instance,
		private readonly top: number,
		private readonly shape: Shape,
	) {}

	/** Someone at the wheel who is still in the game. */
	public isDriven(): boolean {
		return this.driver !== undefined && this.driver.root === this.seat && this.seat.Parent !== undefined;
	}

	/** Where it is, and which way its nose points. */
	public where(): Spot {
		return this.driver !== undefined ? this.scene.spotOf(this.driver) : this.at;
	}

	public ahead(): Spot {
		if (this.driver === undefined) return this.way;
		const { LookVector } = this.driver.root.CFrame;
		return { x: LookVector.X, z: LookVector.Z };
	}

	public speed(): number {
		return (this.driver?.root.GetAttribute(DRIVE_SPEED) as number | undefined) ?? 0;
	}

	public driverIs(boss: Body): boolean {
		return this.driver === boss;
	}

	/** The same, when anybody may drive. */
	public checkDriver(): void {
		const { driver } = this;
		if (driver !== undefined) this.check(this.scene.on.fighters.get(driver.setup.id));
	}

	/** Someone who dropped out comes back with a new body, and the car waits where it was. */
	public check(boss: Body | undefined): void {
		const { driver } = this;
		if (driver === undefined) return;
		if (driver === boss && this.isDriven()) {
			this.at = this.where();
			this.way = this.ahead();
			return;
		}
		this.driver = undefined;
		this.hidden.clear();
		// The new body has never sat in the car, so it may walk again.
		this.scene.on.fighters.root(driver.setup.id, false);
		this.park(this.at, this.way);
	}

	/** Leave it standing here. */
	public park(at: Spot, way: Spot): void {
		this.clear();
		this.at = at;
		this.way = way;
		const place = this.scene.place(at);
		const facing = CFrame.lookAt(place, place.add(new Vector3(way.x, 0, way.z)));
		const model = this.shape(facing);
		model.Parent = this.level;
		this.model = model;
		const size = new Vector3(CAR_WIDTH, 4, CAR_LENGTH);
		this.solid = box("CarSolid", size, facing.mul(new CFrame(0, 2, 0)), { color: new Color3() }, this.level);
		this.solid.Transparency = 1;
		this.solid.CanCollide = true;
	}

	public enter(boss: Body): void {
		if (this.driver !== undefined) return;
		const { x, z } = this.way;
		const { fighters } = this.scene.on;
		const { root, humanoid, model: body, setup } = boss;
		this.solid?.Destroy();
		fighters.place(setup.id, this.scene.world(this.at), 0, new Vector3(x, 0, z));
		fighters.root(setup.id, true);
		this.driver = boss;
		this.seat = root;
		for (const item of body.GetDescendants()) {
			if (!item.IsA("BasePart") && !item.IsA("Decal")) continue;
			this.hidden.push({ item, transparency: item.Transparency });
			item.Transparency = 1;
		}
		const middle = root.CFrame;
		const size = new Vector3(CAR_WIDTH, 2, CAR_LENGTH);
		const shell = box(
			"CarShell",
			size,
			middle.mul(new CFrame(0, BUMPER + 1 - MIDDLE, 0)),
			{ color: new Color3() },
			body,
		);
		shell.Transparency = 1;
		shell.CanCollide = true;
		shell.CustomPhysicalProperties = new PhysicalProperties(0.1, 0, 0, 100, 1);
		shell.CollisionGroup = root.CollisionGroup;
		this.solid = shell;
		const parts = this.model?.GetDescendants().filter((each): each is BasePart => each.IsA("BasePart")) ?? [];
		for (const part of [...parts, shell]) {
			const weld = new Instance("WeldConstraint");
			weld.Part0 = root;
			weld.Part1 = part;
			weld.Parent = part;
			part.Massless = true;
			part.Anchored = false;
		}
		if (this.model !== undefined) this.model.Parent = body;
		// Legs only get in the way: walking would brake the car.
		humanoid.AutoRotate = false;
		humanoid.PlatformStand = true;
		root.SetAttribute(DRIVE_YAW, yawTowards(new Vector3(x, 0, z)));
		root.SetAttribute(DRIVE_SPEED, 0);
		root.SetAttribute(DRIVE_TOP, this.top);
	}

	/** Twice, quickly. */
	public flash(): void {
		const { model } = this;
		if (model === undefined) return;
		const light = new Instance("SpotLight");
		light.Face = Enum.NormalId.Front;
		light.Range = 60;
		light.Brightness = 6;
		light.Angle = 70;
		light.Color = Color3.fromRGB(255, 240, 210);
		light.Parent = this.solid;
		task.delay(0.15, () => (light.Enabled = false));
		task.delay(0.3, () => (light.Enabled = true));
		task.delay(0.5, () => light.Destroy());
	}

	/** Step out on the driver's side and leave it standing. */
	public leave(): void {
		const { driver, scene } = this;
		if (driver === undefined) return;
		const [at, way] = [this.where(), this.ahead()];
		this.release();
		this.park(at, way);
		const beside = { x: at.x + way.z * DOOR_SIDE, z: at.z - way.x * DOOR_SIDE };
		scene.on.fighters.place(driver.setup.id, scene.world(beside), 0, new Vector3(way.x, 0, way.z));
	}

	/** The Boss is themself again, wherever they are. */
	public release(): void {
		const { driver } = this;
		if (driver === undefined) return;
		this.driver = undefined;
		const { root, humanoid, setup } = driver;
		for (const name of [DRIVE_TOP, DRIVE_SPEED, DRIVE_YAW]) root.SetAttribute(name, undefined);
		root.AssemblyLinearVelocity = new Vector3();
		root.AssemblyAngularVelocity = new Vector3();
		humanoid.AutoRotate = true;
		humanoid.PlatformStand = false;
		for (const { item, transparency } of this.hidden) item.Transparency = transparency;
		this.hidden.clear();
		this.clear();
		this.scene.on.fighters.root(setup.id, false);
	}

	private clear(): void {
		this.model?.Destroy();
		this.solid?.Destroy();
		this.model = undefined;
		this.solid = undefined;
	}
}

/** An everyday saloon in this color. */
export function saloon(color: Color3): Shape {
	// The saloon is drawn with its nose the other way round.
	return (at) => drawCar(at.mul(CFrame.Angles(0, math.pi, 0)), color);
}
