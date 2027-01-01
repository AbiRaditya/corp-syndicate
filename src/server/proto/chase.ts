/** Try-out: two cars after the Boss, through plain gray streets. Nobody gets here in the real game. */

import { DriveCar, saloon } from "server/jobs/drive/car";
import { Pursuit } from "server/jobs/drive/pursuit";
import { RoadCar } from "server/jobs/drive/roadCar";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildPlace } from "server/jobs/scenery";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { distance } from "shared/carry/carryRules";
import { ahead, carBox } from "shared/chase/boxes";
import { Ground, HuntEvent } from "shared/chase/hunt";
import { cornerAhead, wayTo } from "shared/chase/streets";
import { clips, doorHeight, FALLS_SECONDS, LIES_SECONDS, TOPPLES_AT } from "shared/chase/traps";
import { takeWheel, Trouble } from "shared/chase/wheelman";
import { Glide } from "shared/glide";
import {
	AHEAD,
	BANK,
	BANK_SLOPES,
	CAR_AT,
	CHASE_BLOCKS,
	CHASE_PAINTS,
	CHASE_TRIM,
	CHASE_WALLS,
	DEPOT,
	Door,
	DOOR_DROPS,
	DOOR_HEIGHT,
	DOOR_RISES,
	DOOR_STAYS,
	DOORS,
	HOME,
	HUNTERS,
	LOT,
	MILK_ROUND,
	SCRAP,
	START,
	STREETS,
	Topple,
	TOPPLES,
	WAY_OUT,
} from "shared/proto/chaseLayout";
import { RemoteName } from "shared/remotes";
import { DECOR } from "shared/sim/sight";
import { Rect, Spot } from "shared/world/districtLayout";

const RunService = game.GetService("RunService");
const TOP_SPEED = 38;
const REACH = 8;
const DOOR = { full: DOOR_HEIGHT, drops: DOOR_DROPS, stays: DOOR_STAYS, rises: DOOR_RISES };
const DIRT = Color3.fromRGB(116, 86, 60);
const LOOKS = {
	barrels: Color3.fromRGB(70, 92, 120),
	planks: Color3.fromRGB(150, 112, 70),
	crates: Color3.fromRGB(166, 122, 76),
};
/** Where people wait who are not to be seen: in the car, for all anybody knows. */
const PEN: Spot = { x: -172, z: -40 };
const THUGS = [
	{ name: "Knuckles", jacket: Color3.fromRGB(70, 74, 84) },
	{ name: "Stretch", jacket: Color3.fromRGB(96, 70, 58) },
] as const;
const WINS = 2;

function inside({ x0, x1, z0, z1 }: Rect, { x, z }: Spot): boolean {
	return x > x0 && x < x1 && z > z0 && z < z1;
}

export class ChaseTryOut implements Scenario {
	public readonly start = START;
	public readonly facing = AHEAD;
	public readonly leave = "Bring the car home";
	private level!: Folder;
	private car!: DriveCar;
	private milk!: RoadCar;
	private milkTrouble: Trouble = {};
	private milkTo = 1;
	public pursuit: Pursuit | undefined;
	private beat: RBXScriptConnection | undefined;
	private readonly doors = new Map<Door, { readonly solid: Part; droppedAt?: number }>();
	private readonly stacks = new Map<string, ReadonlyArray<Part>>();
	private inDepot = false;
	private flew = false;
	private fight: ReadonlyArray<number> | undefined;
	private done = false;
	/** What happened, for whoever measures. */
	public readonly log = new Array<string>();
	private readonly ground: Ground = {
		map: STREETS,
		walls: CHASE_WALLS,
		shut: new Set<string>(["lot"]),
		hazards: [],
		wayOut: (at) => {
			if (!inside(DEPOT, at)) return undefined;
			for (const [door, { droppedAt }] of this.doors) if (droppedAt !== undefined) return WAY_OUT[door];
			return undefined;
		},
	};

	constructor(private readonly scene: Scene) {}

	// ── Setting up ─────────────────────────────────────────────────────────

	public build(): Instance {
		const { scene } = this;
		this.level = buildPlace(
			{ name: "ChaseTryOut", blocks: CHASE_BLOCKS, paints: CHASE_PAINTS, unseen: [], pieces: CHASE_TRIM },
			scene.placement,
		);
		this.buildBank();
		for (const door of ["west", "east"] as const) this.buildDoor(door);
		for (const topple of TOPPLES) this.stacks.set(topple.id, this.stack(topple));
		const pen = box("Pen", new Vector3(24, 2, 24), scene.place(PEN, -1), { color: DIRT, solid: true }, this.level);
		pen.Transparency = 1;
		this.car = new DriveCar(scene, this.level, TOP_SPEED, saloon(Color3.fromRGB(150, 46, 40)));
		this.car.park(CAR_AT, AHEAD);
		const from = STREETS.corners[MILK_ROUND[1]];
		this.milk = new RoadCar(
			scene,
			this.level,
			saloon(Color3.fromRGB(232, 224, 204)),
			{ x: from.x + 5, z: -200 },
			{ x: 0, z: -1 },
			true,
		);
		this.milk.sign = "traffic";
		this.milkTo = 2;
		this.beat = RunService.Heartbeat.Connect((seconds) => this.frame(seconds));
		return this.level;
	}

	private buildBank(): void {
		const { scene, level } = this;
		const [width, x] = [LOT.x1 - LOT.x0, (LOT.x0 + LOT.x1) / 2];
		let [z, y] = [BANK.from as number, 0];
		for (const { run, rise } of BANK_SLOPES) {
			const dirt = new Instance("WedgePart");
			dirt.Size = new Vector3(width, rise, run);
			dirt.CFrame = new CFrame(scene.place({ x, z: z - run / 2 }, y + rise / 2)).mul(
				CFrame.Angles(0, math.pi, 0),
			);
			const under = new Instance("Part");
			under.Size = new Vector3(width, math.max(y, 0.05), run);
			under.CFrame = new CFrame(scene.place({ x, z: z - run / 2 }, y / 2));
			for (const part of [dirt, under]) {
				part.Name = "Bank";
				part.Anchored = true;
				part.Color = DIRT;
				part.Material = Enum.Material.Ground;
				part.Parent = level;
			}
			z -= run;
			y += rise;
		}
	}

	private buildDoor(door: Door): void {
		const { x0, x1, z0, z1 } = DOORS[door];
		const size = new Vector3(x1 - x0, DOOR_HEIGHT, z1 - z0);
		const at = this.scene.place({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, DOOR_HEIGHT * 1.5);
		const solid = box(
			"Shutter",
			size,
			at,
			{ color: Color3.fromRGB(150, 156, 164), material: Enum.Material.CorrodedMetal },
			this.level,
		);
		this.doors.set(door, { solid });
	}

	/** What stands there until somebody clips it. */
	private stack({ post, spill, what }: Topple): ReadonlyArray<Part> {
		const parts = new Array<Part>();
		for (let i = 0; i < 9; i++) {
			const [row, height] = [i % 3, math.floor(i / 3)];
			const along = spill.x1 - spill.x0 > 15 && math.abs(post.z - spill.z0) < 4;
			const size =
				what === "planks"
					? new Vector3(0.8, 0.5, 13)
					: what === "barrels"
						? new Vector3(3, 2.4, 2.4)
						: Vector3.one.mul(2.2);
			const at = along ? { x: post.x + (row - 1) * 2.6, z: post.z } : { x: post.x, z: post.z + (row - 1) * 2.6 };
			const frame =
				what === "planks"
					? new CFrame(this.scene.place({ x: at.x, z: post.z }, 6.5)).mul(CFrame.Angles(math.pi / 2, 0, 0))
					: new CFrame(this.scene.place(at, 1.25 + height * 2.5)).mul(
							CFrame.Angles(0, 0, what === "barrels" ? math.pi / 2 : 0),
						);
			const part = box(
				"Stack",
				size,
				frame,
				{ color: LOOKS[what], material: Enum.Material.WoodPlanks },
				this.level,
			);
			part.RemoveTag(DECOR);
			if (what === "barrels") part.Shape = Enum.PartType.Cylinder;
			parts.push(part);
		}
		return parts;
	}

	public begin(): void {
		this.scene.say("Frankie", "That's the car. Get in, Boss. We're not the only ones who know about it.");
		this.scene.hire(THUGS.map((each) => ({ ...each, weapon: "fists" as const, at: { ...PEN, y: 0 } })));
		this.scene.keepCalm();
		task.delay(2.5, () => {
			for (const id of this.scene.rivals) this.tuck(id);
		});
	}

	// ── In and out of the cars ─────────────────────────────────────────────

	private tuck(id: string): void {
		const { fighters, crew } = this.scene.on;
		crew.station(id, this.scene.world(PEN), undefined, false);
		fighters.setEncounter(id, 0);
		fighters.root(id, true);
	}

	private enter(boss: Body): void {
		const { scene, car } = this;
		car.enter(boss);
		scene.on.fighters.draw(boss.setup.id, false);
		scene.on.fighters.setEncounter(boss.setup.id, 0);
		for (const body of scene.crew()) this.tuck(body.setup.id);
		if (this.pursuit !== undefined) return;
		this.pursuit = new Pursuit(
			scene,
			this.level,
			this.ground,
			car,
			HUNTERS.map((each, index) => ({
				...each,
				role: index === 0 ? ("rammer" as const) : ("cutter" as const),
				color: index === 0 ? Color3.fromRGB(38, 40, 46) : Color3.fromRGB(44, 62, 92),
			})),
			[this.milk],
			(event) => this.heard(event),
		);
		scene.say("Lou", "Here they come! Drive, Boss, DRIVE!");
	}

	/** Boxed in. Everybody gets out, and it is settled on foot. */
	private allOut(near: ReadonlyArray<number>): void {
		const { scene, car, pursuit } = this;
		const boss = scene.boss();
		if (pursuit === undefined || boss === undefined) return;
		this.fight = near;
		const { fighters, crew } = scene.on;
		const { encounter } = scene.stage;
		const at = car.where();
		car.leave();
		// Wedged in on both sides: over the hood, then.
		if (car.isDriven()) {
			const way = car.ahead();
			car.release();
			car.park(at, way);
			fighters.place(boss.setup.id, scene.world({ x: at.x + way.x * 9, z: at.z + way.z * 9 }));
		}
		const out = (id: string, spot: Spot, ours: boolean) => {
			const world = scene.world(spot);
			crew.station(id, world, ours ? undefined : { ...world, floor: 0 }, !ours);
			fighters.root(id, false);
			fighters.draw(id, true);
			fighters.setEncounter(id, encounter);
		};
		fighters.draw(boss.setup.id, true);
		fighters.setEncounter(boss.setup.id, encounter);
		const way = car.ahead();
		scene.crew().forEach((body, index) => {
			const side = index === 0 ? 5 : -5;
			out(body.setup.id, { x: at.x + way.z * side - way.x * 3, z: at.z - way.x * side - way.z * 3 }, true);
		});
		for (const index of near) {
			const theirs = pursuit.cars[index];
			theirs.leave();
			pursuit.hunt.retire(index);
			const id = scene.rivals[index];
			if (id === undefined) continue;
			const [a, b] = [theirs.door(1), theirs.door(-1)];
			out(id, distance(a, { x: 0, z: a.z }) < 1 ? b : this.roomier(a, b), false);
		}
		scene.wakeUp();
		crew.alert(scene.rivals, scene.world(at));
		scene.say("Knuckles", "End of the road. Out!");
	}

	/** The side of the car that is further from a wall. */
	private roomier(a: Spot, b: Spot): Spot {
		const room = (spot: Spot) => {
			let least = math.huge;
			for (const { x0, x1, z0, z1 } of CHASE_WALLS) {
				if (x1 - x0 > 290 && z1 - z0 > 280) continue;
				const [dx, dz] = [math.max(x0 - spot.x, 0, spot.x - x1), math.max(z0 - spot.z, 0, spot.z - z1)];
				least = math.min(least, math.sqrt(dx * dx + dz * dz));
			}
			return least;
		};
		return room(a) >= room(b) ? a : b;
	}

	private settleFight(): void {
		const { fight, scene } = this;
		if (fight === undefined) return;
		const standing = fight.some((index) => {
			const fighter = scene.on.fighters.get(scene.rivals[index])?.fighter;
			return fighter !== undefined && fighter.downSince === undefined && !fighter.sittingOut;
		});
		if (standing) return;
		this.fight = undefined;
		scene.say("Lou", "They'll walk home. Back in the car!");
	}

	// ── While it lasts ─────────────────────────────────────────────────────

	private note(text: string): void {
		this.log.push(string.format("%.1f %s", time(), text));
	}

	private heard(event: HuntEvent): void {
		const { scene } = this;
		const who = "car" in event ? THUGS[event.car].name : "";
		this.note(`${event.kind} ${who}${event.kind === "deed" ? event.deed : ""}`);
		if (event.kind === "out") this.allOut(event.cars);
		else if (event.kind === "lost")
			scene.say("Lou", event.car === 0 ? "The gray one's had enough!" : "The blue one's gone!");
		else if (event.kind === "blocks") scene.say("Frankie", "He's in front! Go round him!");
		if (this.pursuit?.hunt.isOver() === true && !this.done && event.kind === "lost") {
			this.done = true;
			scene.say("Frankie", "Lost them. Both of them! Nice and slow now, Boss.");
		}
	}

	private frame(seconds: number): void {
		const now = time();
		this.car.checkDriver();
		this.driveMilk(now);
		this.hangDoors(now);
		const { pursuit } = this;
		if (pursuit === undefined) return;
		if (this.car.isDriven()) this.tricks(pursuit, now);
		this.ground.hazards = this.peopleAbout();
		pursuit.step(seconds);
		this.settleFight();
	}

	/** Everybody on foot, and the milk. */
	private peopleAbout(): Ground["hazards"] {
		const { scene, milk } = this;
		const out = [{ at: milk.where(), wide: 3, pace: milk.real() }];
		if (this.car.isDriven()) return out;
		// Lying down or standing, ours or theirs: nobody is ever run over.
		for (const id of scene.stage.people) {
			const body = scene.on.fighters.get(id);
			if (body !== undefined) out.push({ at: scene.spotOf(body), wide: 4, pace: 0 });
		}
		return out;
	}

	private tricks(pursuit: Pursuit, now: number): void {
		const { car, scene } = this;
		const at = car.where();
		const box_ = carBox(at, car.heading().yaw);
		const quick = math.abs(car.speed());
		for (const topple of TOPPLES) {
			const old = pursuit.spills.get(topple.id);
			if (old !== undefined || quick < TOPPLES_AT || !clips(box_, topple.post)) continue;
			pursuit.spills.set(topple.id, { rect: topple.spill, knockedAt: now, met: new Set<number>() });
			pursuit.hunt.impress("dropped", now);
			this.note(`topples ${topple.id}`);
			this.tumble(topple);
		}
		for (const [id, { knockedAt }] of pursuit.spills) {
			if (now - knockedAt < LIES_SECONDS) continue;
			for (const part of this.stacks.get(id) ?? []) part.Parent = undefined;
		}
		const was = this.inDepot;
		this.inDepot = inside(DEPOT, at);
		if (this.inDepot && !was) {
			const door = this.doors.get(at.x < -70 ? "west" : "east")!;
			if (door.droppedAt === undefined) {
				door.droppedAt = now + 0.25;
				pursuit.hunt.impress("gate", now);
				this.note("door drops");
			}
		}
		const over = inside({ ...SCRAP, z1: BANK.lip + 3 }, at) && quick > 27;
		if (over && !this.flew) {
			pursuit.hunt.impress("jump", now);
			this.note("jumps");
			scene.say("Lou", "We're FLYING!");
		}
		this.flew = over;
	}

	/** All of it into the road. Worked out once, drawn by every screen. */
	private tumble({ id, spill, what }: Topple): void {
		const { scene } = this;
		const parts = this.stacks.get(id) ?? [];
		const glides = new Array<Glide>();
		parts.forEach((part, index) => {
			const from = part.CFrame;
			const x = spill.x0 + 2 + ((index * 7) % 9) * ((spill.x1 - spill.x0 - 4) / 8);
			const z = spill.z0 + 2 + ((index * 5) % 9) * ((spill.z1 - spill.z0 - 4) / 8);
			const low = what === "planks" ? 0.3 : 1.2;
			const turned = CFrame.Angles(0, index * 1.3, what === "barrels" ? math.pi / 2 : 0);
			const to = new CFrame(scene.place({ x, z }, low)).mul(turned);
			const middle = from
				.Lerp(to, 0.5)
				.add(new Vector3(0, 2.5, 0))
				.mul(CFrame.Angles(1.4, index, 0.8));
			glides.push({
				thing: part,
				after: index * 0.03,
				seconds: FALLS_SECONDS + index * 0.05,
				way: [from, middle, to],
				slows: false,
			});
			part.CFrame = to;
		});
		scene.on.remotes.get(RemoteName.Glide)!.FireClient(scene.family.player, glides);
	}

	private hangDoors(now: number): void {
		let shut = false;
		for (const [door, hung] of this.doors) {
			const { solid, droppedAt } = hung;
			if (droppedAt === undefined) continue;
			const { x0, x1, z0, z1 } = DOORS[door];
			const since = now - droppedAt;
			// It waits for whatever stands under it.
			const under = [this.car.where(), ...(this.pursuit?.cars ?? []).map((car) => car.where())].some(
				({ x, z }) => z > z0 && z < z1 && x > x0 - 7 && x < x1 + 7,
			);
			if (since > 0 && since < DOOR_DROPS && under) {
				hung.droppedAt = now;
				continue;
			}
			const height = since < 0 ? DOOR_HEIGHT : doorHeight(since, DOOR);
			solid.Position = this.scene.place({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, height + DOOR_HEIGHT / 2);
			solid.CanCollide = height < 5.5;
			if (since > DOOR_DROPS + DOOR_STAYS + DOOR_RISES) hung.droppedAt = undefined;
			else shut = true;
		}
		if (shut !== this.ground.shut.has("depot")) {
			this.ground.shut = new Set<string>(shut ? ["lot", "depot"] : ["lot"]);
		}
	}

	private driveMilk(now: number): void {
		const { milk } = this;
		const at = milk.where();
		const corner = STREETS.corners[MILK_ROUND[this.milkTo]];
		if (distance(at, corner) < 14) this.milkTo = (this.milkTo + 1) % MILK_ROUND.size();
		const way = wayTo(STREETS, at, STREETS.corners[MILK_ROUND[this.milkTo]], new Set(["lot", "alley", "depot"]));
		const beyond = STREETS.corners[MILK_ROUND[(this.milkTo + 1) % MILK_ROUND.size()]];
		const hazards = [this.car.where(), ...(this.pursuit?.cars ?? []).map((car) => car.where())].map((spot) => ({
			at: spot,
			wide: 2.8,
		}));
		const { pedals, trouble } = takeWheel(
			{ now, at, motion: milk.motion(), real: milk.real(), hazards, walls: CHASE_WALLS },
			{ way: [...way, beyond], most: 14 },
			{ corners: 12, brakes: 1, side: 5, patience: 6 },
			this.milkTrouble,
		);
		this.milkTrouble = trouble;
		milk.pedals = pedals;
		milk.top = 14;
	}

	// ── What the job service asks ──────────────────────────────────────────

	public exit(): Spot {
		return this.done ? HOME : { x: -60, z: -26 };
	}
	public exitReach(): number | undefined {
		return this.done ? 12 : undefined;
	}
	public task(): string {
		if (this.fight !== undefined) return "Boxed in! Settle it, then drive on";
		if (this.pursuit === undefined) return "Get in the car";
		if (!this.car.isDriven()) return "Back in the car";
		if (this.done) return "You lost them. Bring the car home";
		return "Lose them!";
	}
	public units(): number {
		return this.done ? WINS : 0;
	}
	public goal(): Goal | undefined {
		if (this.fight !== undefined) return undefined;
		if (!this.car.isDriven()) return { at: this.car.where(), label: "The car" };
		return this.done ? { at: HOME, label: "Home" } : undefined;
	}
	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const { car } = this;
		if (car.isDriven() || this.fight !== undefined) return undefined;
		if (!this.scene.near(here, car.where(), REACH)) return undefined;
		return { key: "get in", label: "Get in", seconds: 0, done: () => this.enter(boss) };
	}
	public close(): void {
		this.beat?.Disconnect();
		this.car.release();
		this.pursuit?.close();
		this.milk.close();
	}
	/** For whoever measures. */
	public drives(): { readonly corner: string } {
		return { corner: cornerAhead(STREETS, this.car.where(), ahead(this.car.heading().yaw)) };
	}
}
