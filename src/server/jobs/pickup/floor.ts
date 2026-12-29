/**
 * Last Pickup, "Split floor": one case half a storey up, one half a storey
 * down, and a single lift that brings either floor level with the car. The
 * other case takes the stairs, and so does anyone who can't wait.
 */

import { Cargo } from "server/jobs/pickup/cargo";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { applyFinish, buildPieces, finishOf } from "server/jobs/setDressing";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { drawCar } from "server/world/Dressing";
import { box, group } from "server/world/JobProps";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import {
	CAR,
	DOCK_GUARD,
	FLOOR_BLOCKS,
	FLOOR_EXIT,
	FLOOR_FACING,
	FLOOR_SIGNS,
	FLOOR_START,
	FLOOR_TAKE_OUT,
	FLOOR_TRIM,
	floorAt,
	GATES,
	HALL_CASES,
	HALL_GUARDS,
	Level,
	levelAt,
	LIFT,
	LIFT_MIDDLE,
	onLift,
	SEE_THROUGH,
	WAIT_AT,
	WAIT_REACH,
} from "shared/jobs/floorLayout";
import { floorTask, Lift, PATIENCE, rideLabel } from "shared/jobs/floorRules";
import { LootAttribute } from "shared/tags";
import { Paint } from "shared/world/dressingLayout";
import { Spot } from "shared/world/districtLayout";

const Workspace = game.GetService("Workspace");
const PAINTS: Partial<Record<string, Paint>> = {
	StreetFloor: "asphalt",
	UpperFloor: "concrete",
	LowerFloor: "concreteDark",
	WallWest: "brickSoot",
	WallEast: "brickWine",
	WallSouth: "brickSoot",
	WallNorth: "brickSoot",
	CoolingPlant: "tealDark",
	UpperRack: "steel",
	LowerBoiler: "toolRed",
	UpperCrates: "crate",
	LowerCrates: "crate",
	StreetCrates: "crate",
	Rail: "hazard",
	Mesh: "iron",
};
const PLATFORM = 0.8;
/** From somebody's feet to the middle of their body, near enough to tell one floor from another. */
const FEET = 3;
const SUNK = 2;

/** Somebody on the platform, and the spot where they stood when it set off. */
interface Rider {
	readonly body: Body;
	readonly at: Spot;
}

export class FloorJob implements Scenario {
	public readonly crewFetches = true;
	public readonly start = FLOOR_START;
	public readonly facing = FLOOR_FACING;
	public readonly leave = "Drive off";
	private readonly cargo: Cargo;
	private readonly lift = new Lift();
	private readonly cases = new Array<number>();
	private level: Folder | undefined;
	private platform!: Model;
	private readonly gates = new Map<Level, Part>();
	/** Everyone on the platform when it set off. The server carries them, so nobody falls through. */
	private riders = new Array<Rider>();
	/** Since when the Boss has been waiting at a gate, or standing on the lift with full hands. */
	private waitingSince: number | undefined;
	private waitingFor: Level | undefined;
	/** They rode here and have not stepped off yet. */
	private justRode = false;
	private told = false;

	constructor(private readonly scene: Scene) {
		this.cargo = new Cargo(scene, () => FLOOR_TAKE_OUT);
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	public build(): Instance {
		const { scene } = this;
		const { placement } = scene;
		const level = new Instance("Folder");
		level.Name = "ColdStore";
		this.level = level;
		for (const block of FLOOR_BLOCKS) {
			const part = buildBlock(block, placement, level);
			const paint = PAINTS[block.name];
			if (paint !== undefined) applyFinish(part, finishOf(paint));
			if (block.name === SEE_THROUGH) part.Transparency = 0.72;
			// The car is drawn below. This only stops people.
			if (block === CAR || block.name === CAR.name) part.Transparency = 1;
		}
		buildPieces(FLOOR_TRIM, placement, level);
		for (const { text, at, facing, width } of FLOOR_SIGNS) {
			buildSign(text, scene.place({ x: at.X, z: at.Z }, at.Y), facing, width, level);
		}
		const parked = scene.place({ x: (CAR.x0 + CAR.x1) / 2, z: (CAR.z0 + CAR.z1) / 2 }, 0.05);
		drawCar(new CFrame(parked), Color3.fromRGB(44, 42, 50)).Parent = level;
		for (const { level: floor, block } of GATES) {
			const gate = buildBlock(block, placement, level);
			gate.Transparency = 0.35;
			this.gates.set(floor, gate);
		}
		this.platform = this.buildPlatform(level);
		this.moveGates();
		level.Parent = Workspace;
		return level;
	}

	private buildPlatform(parent: Instance): Model {
		const { scene } = this;
		const at = scene.place(LIFT_MIDDLE, -PLATFORM / 2);
		const [width, depth] = [LIFT.x1 - LIFT.x0 - 0.2, LIFT.z1 - LIFT.z0 - 0.2];
		const plate = box("LiftPlate", new Vector3(width, PLATFORM, depth), at, { ...finishOf("steel"), solid: true });
		const parts = [plate];
		const lay = (name: string, paint: Paint, x: number, wide: number, z: number, deep: number) =>
			parts.push(
				box(
					name,
					new Vector3(wide, 0.1, deep),
					at.add(new Vector3(x, PLATFORM / 2 + 0.05, z)),
					finishOf(paint),
				),
			);
		// Stand on the amber half to go up and on the teal half to go down.
		lay("LiftUp", "neonAmber", -4, 5.4, 0, 1);
		lay("LiftUp", "neonAmber", -4, 1, 0, 8);
		lay("LiftDown", "neonTeal", 4, 5.4, 0, 1);
		lay("LiftDown", "neonTeal", 4, 1, 0, 8);
		return group("Lift", parts, parent);
	}

	public begin(): void {
		const { scene } = this;
		this.cases.push(scene.putCase(HALL_CASES.up, FLOOR_EXIT, "the cold case"));
		this.cases.push(scene.putCase(HALL_CASES.down, FLOOR_EXIT, "the warm case"));
		const [up, down] = [HALL_GUARDS.up, HALL_GUARDS.down];
		scene.hire([
			{ name: "Ice man", weapon: "bat", at: up.from, walksTo: up.to },
			{ name: "Stoker", weapon: "crowbar", at: down.from, walksTo: down.to },
		]);
		if (!scene.easy)
			scene.hire([{ name: "Watchman", weapon: "fists", at: DOCK_GUARD.from, walksTo: DOCK_GUARD.to }]);
		scene.say("Dee, night foreman", "One case up in the cold, one down by the boilers. There's only the one lift.");
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { lift } = this;
		if (lift.ride !== undefined) return undefined;
		if (onLift(here)) {
			const to: Level = lift.level !== "street" ? "street" : here.x < 0 ? "up" : "down";
			return { key: `ride ${to}`, label: rideLabel(to), seconds: 0.3, done: () => this.send(to) };
		}
		return this.cargo.choreFor(here);
	}

	// ── The lift ───────────────────────────────────────────────────────────

	private send(to: Level): void {
		const { scene, lift } = this;
		const now = scene.now();
		const height = lift.heightAt(now);
		if (!lift.go(to, now)) return;
		const boss = scene.boss();
		const everyone = boss !== undefined ? scene.on.fighters.inFightWith(boss) : [];
		this.riders = [];
		for (const body of everyone) {
			if (body.fighter.downSince !== undefined) continue;
			const near = math.abs(body.root.Position.Y - FEET - height) < SUNK;
			const at = scene.spotOf(body);
			if (!near || !onLift(at)) continue;
			body.root.Anchored = true;
			scene.on.fighters.root(body.setup.id, true);
			this.riders.push({ body, at });
		}
		this.moveGates();
	}

	/** Closed wherever the lift isn't, so nobody walks into the shaft or under the platform. */
	private moveGates(): void {
		for (const [level, gate] of this.gates) {
			const open = this.lift.isOpen(level);
			gate.CanCollide = !open;
			gate.CanQuery = !open;
			gate.Transparency = open ? 1 : 0.35;
		}
	}

	private carryRiders(height: number): void {
		const { scene } = this;
		for (const { body, at } of this.riders) {
			if (body.root.Parent === undefined) continue;
			const look = body.root.CFrame.LookVector;
			const facing = new Vector3(look.X, 0, look.Z);
			scene.on.fighters.place(body.setup.id, scene.world(at), height, facing);
		}
	}

	private letGo(): void {
		for (const { body } of this.riders) {
			body.root.Anchored = false;
			this.scene.on.fighters.root(body.setup.id, false);
		}
		this.riders = [];
	}

	private runLift(boss: Body | undefined): void {
		const { scene, lift } = this;
		const now = scene.now();
		if (lift.ride !== undefined) {
			const arrived = lift.arrive(now);
			const height = lift.heightAt(now);
			this.platform.PivotTo(new CFrame(scene.place(LIFT_MIDDLE, height - PLATFORM / 2)));
			this.carryRiders(height);
			if (!arrived) return;
			this.justRode = boss !== undefined && this.riders.some((each) => each.body === boss);
			this.letGo();
			this.moveGates();
			return;
		}
		if (boss === undefined || boss.fighter.downSince !== undefined) return;
		const wanted = this.wantedBy(boss);
		if (wanted !== this.waitingFor) {
			this.waitingFor = wanted;
			this.waitingSince = now;
		}
		if (wanted === undefined || now - (this.waitingSince ?? now) < PATIENCE) return;
		this.waitingFor = undefined;
		this.send(wanted);
	}

	/** Full hands can't press a button, so the lift watches where the Boss stands. */
	private wantedBy(boss: Body): Level | undefined {
		const { scene, lift } = this;
		const here = scene.spotOf(boss);
		if (onLift(here)) {
			if (this.justRode || lift.level === "street") return undefined;
			return scene.on.fighters.isHolding(boss.setup.id) ? "street" : undefined;
		}
		this.justRode = false;
		const level = levelAt(here);
		if (lift.level === level || !scene.near(here, WAIT_AT[level], WAIT_REACH)) return undefined;
		if (!this.told) {
			this.told = true;
			scene.say(
				"You hear",
				"The gate rattles, and the lift starts to move. It comes to whoever waits at a gate.",
			);
		}
		return level;
	}

	// ── Things on the floor ────────────────────────────────────────────────

	/** Loot and the wounded are always put down at street height. Here the floor may be higher or lower. */
	private settle(): void {
		const { scene } = this;
		const { carry, fighters } = scene.on;
		const lift = this.lift.heightAt(scene.now());
		for (const part of carry.folder.GetChildren()) {
			const id = part.GetAttribute(LootAttribute.Id);
			if (!part.IsA("BasePart") || !typeIs(id, "number") || !this.cases.includes(id)) continue;
			const item = carry.board.get(id);
			if (item === undefined || (item.state !== "home" && item.state !== "dropped")) continue;
			const { originX, originZ } = scene.placement;
			const floor = floorAt({ x: item.position.x - originX, z: item.position.z - originZ }, lift);
			const y = floor + part.Size.Y / 2;
			if (math.abs(part.Position.Y - y) > 0.05) part.CFrame = new CFrame(item.position.x, y, item.position.z);
		}
		for (const id of scene.on.families.fieldCrew(scene.family)) {
			const item = carry.personItem(id);
			const body = fighters.get(id);
			if (item === undefined || body === undefined || item.state !== "dropped") continue;
			const at = scene.spotOf(body);
			const floor = floorAt(at, lift);
			if (body.root.Position.Y < floor - 0.5) fighters.place(id, scene.world(at), floor);
		}
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		if (this.level?.Parent === undefined) return;
		this.runLift(this.scene.boss());
		this.settle();
	}

	public delivered(itemId: number): void {
		this.cargo.add(itemId);
	}

	public hasRoom(person: boolean): boolean {
		return this.cargo.hasRoom(person);
	}

	public exit(): Spot {
		return FLOOR_EXIT;
	}

	public units(): number {
		return this.cargo.cases();
	}

	public task(): string {
		const { scene, lift } = this;
		const boss = scene.boss();
		const inCar = this.cargo.task();
		if (boss === undefined) return inCar ?? "Get a case to the car";
		const on = levelAt(scene.spotOf(boss));
		if (inCar !== undefined && on === "street") return inCar;
		return floorTask(on, scene.on.fighters.isHolding(boss.setup.id), lift.level);
	}

	public goal(): Goal | undefined {
		const boss = this.scene.boss();
		if (boss === undefined || this.cargo.cases() > 0) return undefined;
		const on = levelAt(this.scene.spotOf(boss));
		const holding = this.scene.on.fighters.isHolding(boss.setup.id);
		if (on === "street") return holding ? undefined : { at: LIFT_MIDDLE, label: "The lift" };
		return holding ? { at: WAIT_AT[on], label: "The lift" } : undefined;
	}

	public close(): void {
		this.letGo();
	}
}
