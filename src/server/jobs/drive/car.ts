/**
 * A car the Boss can get into. Parked it is scenery with a solid middle. At the
 * wheel the Boss wears it: hidden inside, and moved by shared/sim/driving. It
 * remembers where it had room, so it can be put back there when it is stuck.
 */

import { makeRoom } from "server/jobs/room";
import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { drawCar } from "server/world/Dressing";
import { box } from "server/world/JobProps";
import { wrapAngle, yawTowards } from "shared/sim/carMotion";
import {
	DRIVE_FLAGS,
	DRIVE_KNOCK,
	DRIVE_KNOCK_AT,
	DRIVE_MARKS,
	DRIVE_SLIDE,
	DRIVE_SLOPE,
	DRIVE_SPEED,
	DRIVE_STUCK,
	DRIVE_TOP,
	DRIVE_YAW,
	isHeld,
	PARKED,
	Pedal,
	STALE_GAS,
} from "shared/sim/driving";
import { FORETOLD } from "shared/chase/hunt";
import { Shove } from "shared/sim/shove";
import { distance } from "shared/carry/carryRules";
import { Spot } from "shared/world/districtLayout";

/** A Boss's middle above the ground. */
const MIDDLE = 3;
const CAR_LENGTH = 11.4;
const CAR_WIDTH = 5.4;
/** Clear of the ground, so it can climb a bank. */
const BUMPER = 1.9;
const DOOR_SIDE = 5;
export const CAR_REACH = 8;
/** A place to be put back to is noted this often, and this many are kept. */
const NOTES_SECONDS = 0.4;
const KEPT_NOTES = 12;
/** Far enough back to have room to try again. */
const BACK_FAR = 9;
const STUCK_SECONDS = 1.3;
const RECOVER_SECONDS = 0.9;
/** Pushing against something it shivers, but it does not get this far. */
const HARDLY = 2;
/** Leaning further than this it is not coming back by itself. */
const TIPPED = 0.45;
/** Falls no deeper than a loading dock below where it was. */
const DROP = 40;

const Players = game.GetService("Players");
const Workspace = game.GetService("Workspace");

interface Note {
	readonly at: Spot;
	readonly way: Spot;
}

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
	private notes = new Array<Note>();
	private notedAt = 0;
	private stuckSince: number | undefined;
	private stuckAt: Spot = { x: 0, z: 0 };
	private recoverSince: number | undefined;
	private readonly down = new Set<Pedal>();
	private lamps: SpotLight | undefined;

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

	/** How fast it really goes. Leaning on a wall the wheels turn, and it stands still. */
	public speed(): number {
		if (this.driver === undefined) return 0;
		const { root } = this.driver;
		const wheels = (root.GetAttribute(DRIVE_SPEED) as number | undefined) ?? 0;
		const real = root.AssemblyLinearVelocity.mul(new Vector3(1, 0, 1)).Magnitude;
		return math.sign(wheels) * math.min(math.abs(wheels), real);
	}

	/** Which way its nose points, and how far it slides away from that. */
	public heading(): { readonly yaw: number; readonly slide: number } {
		const read = (name: string) => this.driver?.root.GetAttribute(name) as number | undefined;
		return {
			yaw: read(DRIVE_YAW) ?? yawTowards(new Vector3(this.way.x, 0, this.way.z)),
			slide: read(DRIVE_SLIDE) ?? 0,
		};
	}

	/** Another car hits it, a moment from now: soon enough for the driver's own screen to feel it on time. */
	public knock({ side, takes }: Shove): void {
		const root = this.driver?.root;
		root?.SetAttribute(DRIVE_KNOCK, new Vector3(side, takes, 0));
		root?.SetAttribute(DRIVE_KNOCK_AT, time() + FORETOLD);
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
			this.tend(driver);
			return;
		}
		this.driver = undefined;
		this.hidden.clear();
		// The new body has never sat in the car, so it may walk again.
		this.scene.on.fighters.root(driver.setup.id, false);
		this.park(this.at, this.way);
	}

	// ── While somebody drives ──────────────────────────────────────────────

	private pressed(player: Player, pedal: Pedal): boolean {
		const held = isHeld(player, pedal);
		const fresh = held && !this.down.has(pedal);
		if (held) this.down.add(pedal);
		else this.down.delete(pedal);
		return fresh;
	}

	private tend(driver: Body): void {
		const player = Players.GetPlayerFromCharacter(driver.model);
		if (player === undefined) return;
		if (this.pressed(player, "Horn")) this.solid?.SetAttribute("Horn", os.clock());
		if (this.pressed(player, "Lights")) this.setLights(this.lamps === undefined);
		const now = os.clock();
		const stuck = this.isStuck(driver, player, now);
		if ((driver.root.GetAttribute(DRIVE_STUCK) === true) !== stuck) driver.root.SetAttribute(DRIVE_STUCK, stuck);
		if (!stuck) {
			this.recoverSince = undefined;
			this.note(now);
			return;
		}
		if (!isHeld(player, "Recover")) this.recoverSince = undefined;
		else if (this.recoverSince === undefined) this.recoverSince = now;
		else if (now - this.recoverSince >= RECOVER_SECONDS) this.recover();
	}

	/** Pushing without moving, or lying on its side. It stays offered until the car moves again. */
	private isStuck({ root }: Body, player: Player, now: number): boolean {
		const here = this.where();
		const gone = distance(here, this.stuckAt) > HARDLY;
		if (gone) this.stuckAt = here;
		const pushing = isHeld(player, "Gas") || isHeld(player, "Brake") || root.GetAttribute(DRIVE_STUCK) === true;
		const slope = root.GetAttribute(DRIVE_SLOPE) !== undefined;
		const lost = root.CFrame.UpVector.Y < TIPPED || root.Position.Y < this.scene.place(this.at).Y - DROP;
		const resting = isHeld(player, "Brake") && math.abs(this.speed()) < 0.1;
		if (!lost && (gone || root.Anchored || (!pushing && !slope) || resting || this.isParked())) {
			this.stuckSince = undefined;
			return false;
		}
		if (this.stuckSince === undefined) this.stuckSince = now;
		return now - this.stuckSince >= STUCK_SECONDS;
	}

	/** Nothing moves it until the brake has been pressed and let go. */
	public isParked(): boolean {
		const flags = (this.driver?.root.GetAttribute(DRIVE_FLAGS) as number | undefined) ?? 0;
		return bit32.btest(flags, PARKED);
	}

	private note(now: number): void {
		if (now - this.notedAt < NOTES_SECONDS || math.abs(this.speed()) < 4) return;
		this.notedAt = now;
		const last = this.notes[this.notes.size() - 1] as Note | undefined;
		if (last !== undefined && distance(last.at, this.at) < 4) return;
		if (!this.hasRoom(this.at, this.way)) return;
		this.notes.push({ at: this.at, way: this.way });
		if (this.notes.size() > KEPT_NOTES) this.notes.remove(0);
	}

	/** Nothing solid where the car would stand. */
	private hasRoom(at: Spot, way: Spot): boolean {
		const middle = this.scene.place(at, 3);
		const facing = CFrame.lookAt(middle, middle.add(new Vector3(way.x, 0, way.z)));
		return this.isFree(facing, new Vector3(CAR_WIDTH, 2.4, CAR_LENGTH));
	}

	private isFree(at: CFrame, size: Vector3): boolean {
		const params = new OverlapParams();
		params.FilterType = Enum.RaycastFilterType.Exclude;
		params.FilterDescendantsInstances = this.driver !== undefined ? [this.driver.model] : [];
		return Workspace.GetPartBoundsInBox(at, size, params).every((part) => !part.CanCollide);
	}

	/** Back to the last place with room, at rest. Always somewhere it has already been, so nothing is skipped. */
	private recover(): void {
		const { driver } = this;
		if (driver === undefined) return;
		const here = this.where();
		let found: Note = { at: this.at, way: this.way };
		while (this.notes.size() > 0) {
			found = this.notes.pop()!;
			if (distance(found.at, here) >= BACK_FAR && this.hasRoom(found.at, found.way)) break;
		}
		this.recoverSince = undefined;
		this.stuckSince = undefined;
		this.standAt(found.at, found.way);
		driver.root.SetAttribute(DRIVE_STUCK, false);
	}

	/** The whole car, driver and all, at rest here. */
	public standAt(at: Spot, way: Spot, parked = false): void {
		const { driver } = this;
		if (driver === undefined) return;
		const { root, model } = driver;
		const middle = this.scene.place(at, MIDDLE + 0.2);
		root.AssemblyLinearVelocity = new Vector3();
		root.AssemblyAngularVelocity = new Vector3();
		model.PivotTo(CFrame.lookAt(middle, middle.add(new Vector3(way.x, 0, way.z))));
		this.settle(way, parked);
	}

	private settle(way: Spot, parked: boolean): void {
		const root = this.driver!.root;
		root.SetAttribute(DRIVE_YAW, yawTowards(new Vector3(way.x, 0, way.z)));
		root.SetAttribute(DRIVE_SPEED, 0);
		root.SetAttribute(DRIVE_SLIDE, 0);
		root.SetAttribute(DRIVE_FLAGS, STALE_GAS + (parked ? PARKED : 0));
	}

	/** Turned on the spot by whatever it stands on, driver and all. `each` hears the angle on the way. */
	public spin(way: Spot, seconds: number, each: (yaw: number) => void, turned: () => void): void {
		const { driver } = this;
		if (driver === undefined) return;
		const { root, model } = driver;
		const at = root.Position;
		const [, from] = root.CFrame.ToOrientation();
		const by = wrapAngle(yawTowards(new Vector3(way.x, 0, way.z)) - from);
		root.Anchored = true;
		task.spawn(() => {
			const began = os.clock();
			let share = 0;
			while (share < 1) {
				task.wait();
				if (this.driver !== driver || !this.isDriven()) return;
				share = math.min(1, (os.clock() - began) / seconds);
				const yaw = from + by * share * share * (3 - 2 * share);
				model.PivotTo(new CFrame(at).mul(CFrame.Angles(0, yaw, 0)));
				each(yaw);
			}
			root.Anchored = false;
			turned();
		});
	}

	/** Drawn along by a cable, driver and all. */
	public pull(to: Spot, speed: number, arrived: () => void): void {
		const { driver, scene } = this;
		if (driver === undefined) return;
		const { root, model } = driver;
		const from = root.CFrame;
		const goal = from.Rotation.add(scene.place(to, from.Position.Y));
		const seconds = goal.Position.sub(from.Position).Magnitude / speed;
		root.Anchored = true;
		task.spawn(() => {
			const began = os.clock();
			let share = 0;
			while (share < 1) {
				task.wait();
				// They dropped out on the way. The car waits where it was.
				if (this.driver !== driver || !this.isDriven()) return;
				share = math.min(1, (os.clock() - began) / math.max(seconds, 0.1));
				model.PivotTo(from.Lerp(goal, share));
			}
			root.Anchored = false;
			arrived();
		});
	}

	/** Without an engine the floor does the work. Undefined gives the engine back. */
	public setSlope(falls: Vector3 | undefined): void {
		this.driver?.root.SetAttribute(DRIVE_SLOPE, falls);
	}

	private setLights(on: boolean): void {
		this.lamps?.Destroy();
		this.lamps = undefined;
		if (!on || this.solid === undefined) return;
		const light = new Instance("SpotLight");
		light.Face = Enum.NormalId.Front;
		light.Range = 60;
		light.Brightness = 4;
		light.Angle = 70;
		light.Color = Color3.fromRGB(255, 240, 210);
		light.Parent = this.solid;
		this.lamps = light;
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

	/** Whoever got out stands beside it. Not for the one at the wheel. */
	public clearOut(): void {
		const { model, solid } = this;
		if (solid !== undefined && model !== undefined)
			makeRoom(this.scene.on.fighters, solid.CFrame, solid.Size, [solid, model]);
	}

	public enter(boss: Body, parked = false): void {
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
		this.settle(this.way, parked);
		root.SetAttribute(DRIVE_TOP, this.top);
		this.notes = [{ at: this.at, way: this.way }];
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

	/** Beside the car with room to stand, on the driver's side if possible. Undefined when both sides are blocked. */
	public door(): Spot | undefined {
		const [at, way] = [this.where(), this.ahead()];
		for (const side of [1, -1]) {
			const beside = { x: at.x + way.z * DOOR_SIDE * side, z: at.z - way.x * DOOR_SIDE * side };
			if (this.isFree(new CFrame(this.scene.place(beside, 3.2)), new Vector3(2, 4.4, 2))) return beside;
		}
		return undefined;
	}

	/** Step out and leave it standing. Nothing happens while both sides are blocked. */
	public leave(): void {
		const { driver, scene } = this;
		const door = this.door();
		if (driver === undefined || door === undefined) return;
		const [at, way] = [this.where(), this.ahead()];
		this.release();
		this.park(at, way);
		scene.on.fighters.place(driver.setup.id, scene.world(door), 0, new Vector3(way.x, 0, way.z));
	}

	/** The Boss is themself again, wherever they are. */
	public release(): void {
		const { driver } = this;
		if (driver === undefined) return;
		this.driver = undefined;
		const { root, humanoid, setup } = driver;
		root.Anchored = false;
		for (const name of [...DRIVE_MARKS, DRIVE_STUCK]) root.SetAttribute(name, undefined);
		this.down.clear();
		this.stuckSince = undefined;
		this.recoverSince = undefined;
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
		this.lamps = undefined;
	}
}

/** An everyday saloon in this color. */
export function saloon(color: Color3): Shape {
	// The saloon is drawn with its nose the other way round.
	return (at) => drawCar(at.mul(CFrame.Angles(0, math.pi, 0)), color);
}
