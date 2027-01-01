/** The streets around the yard while somebody is after you: the bank, the depot's doors, the milk round, and everything that can be knocked over. */

import { DriveCar, saloon } from "server/jobs/drive/car";
import { Chaser, Pursuit } from "server/jobs/drive/pursuit";
import { RoadCar } from "server/jobs/drive/roadCar";
import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { hasModel, wear } from "server/world/Kit";
import { distance } from "shared/carry/carryRules";
import { carBox } from "shared/chase/boxes";
import { Ground, HuntEvent } from "shared/chase/hunt";
import { wayTo } from "shared/chase/streets";
import { clips, doorHeight, FALLS_SECONDS, LIES_SECONDS, TOPPLES_AT } from "shared/chase/traps";
import { takeWheel, Trouble } from "shared/chase/wheelman";
import { Glide } from "shared/glide";
import {
	BANK,
	BANK_SLOPES,
	CHASE_WALLS,
	DEPOT,
	Door,
	DOOR_DROPS,
	DOOR_HEIGHT,
	DOOR_RISES,
	DOOR_STAYS,
	DOORS,
	LOT,
	MILK_ROUND,
	SCRAP,
	STREETS,
	Topple,
	TOPPLES,
	WAY_OUT,
} from "shared/places/towyard";
import { RemoteName } from "shared/remotes";
import { DECOR } from "shared/sim/sight";
import { Rect, Spot } from "shared/world/districtLayout";

/** Where people wait who are not to be seen: in a car, for all anybody knows. Too far off for any camera in the streets. */
export const PEN: Spot = { x: -345, z: -150 };
const DOOR = { full: DOOR_HEIGHT, drops: DOOR_DROPS, stays: DOOR_STAYS, rises: DOOR_RISES };
const NIGHT = Color3.fromRGB(34, 31, 40);
const DIRT = Color3.fromRGB(116, 86, 60);
const LOOKS = {
	barrels: Color3.fromRGB(70, 92, 120),
	planks: Color3.fromRGB(150, 112, 70),
	crates: Color3.fromRGB(166, 122, 76),
};
const MILK = Color3.fromRGB(232, 224, 204);

/** The finished one over the plain one, which still does the falling. */
function dressed(part: Part, what: Topple["what"]): boolean {
	const { X, Y, Z } = part.Size;
	if (what === "planks") return wear("tow/plank", part.Size, part) !== undefined;
	if (what === "crates") return wear("tow/crate", part.Size, part) !== undefined;
	// A cylinder lies along its x, and the barrel was drawn standing.
	return wear("tow/barrel", new Vector3(Y, X, Z), part, CFrame.Angles(0, 0, math.pi / 2)) !== undefined;
}

export function inside({ x0, x1, z0, z1 }: Rect, { x, z }: Spot): boolean {
	return x > x0 && x < x1 && z > z0 && z < z1;
}

export class Streets {
	public pursuit: Pursuit | undefined;
	private readonly milk: RoadCar;
	private milkTrouble: Trouble = {};
	private milkTo = 2;
	private readonly doors = new Map<Door, { readonly solid: Part; droppedAt?: number }>();
	private readonly stacks = new Map<string, ReadonlyArray<Part>>();
	private inDepot = false;
	private flew = false;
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

	constructor(
		private readonly scene: Scene,
		private readonly level: Instance,
		private readonly car: DriveCar,
		/** Over the dirt bank, all four wheels off the ground. */
		private readonly jumped: () => void,
	) {
		const pen = box("Pen", new Vector3(24, 2, 24), scene.place(PEN, -1), { color: DIRT, solid: true }, level);
		pen.Transparency = 1;
		// The camera often hangs outside the last wall. There has to be a town under it.
		const far = scene.place({ x: 0, z: -150 }, -2.7);
		box("Beyond", new Vector3(560, 1, 520), far, { color: NIGHT, material: Enum.Material.Asphalt }, level);
		this.buildBank();
		for (const door of ["west", "east"] as const) this.buildDoor(door);
		for (const topple of TOPPLES) this.stacks.set(topple.id, this.stack(topple));
		const from = STREETS.corners[MILK_ROUND[1]];
		this.milk = new RoadCar(scene, level, saloon(MILK), { x: from.x + 5, z: -200 }, { x: 0, z: -1 }, true);
		this.milk.sign = "traffic";
	}

	public hunt(chasers: ReadonlyArray<Chaser>, heard: (event: HuntEvent) => void): Pursuit {
		const pursuit = new Pursuit(this.scene, this.level, this.ground, this.car, chasers, [this.milk], heard);
		this.pursuit = pursuit;
		return pursuit;
	}

	/** Every frame. */
	public frame(seconds: number): void {
		const now = time();
		this.driveMilk(now);
		this.hangDoors(now);
		const { pursuit } = this;
		if (pursuit === undefined) return;
		if (this.car.isDriven()) this.tricks(pursuit, now);
		this.ground.hazards = this.peopleAbout();
		pursuit.step(seconds);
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
				if (hasModel("tow/bank")) part.Transparency = 1;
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
		// Its lettering looks out into the street.
		const turn = CFrame.Angles(0, door === "west" ? 0 : math.pi, 0);
		if (wear("tow/depot door", solid.Size, solid, turn) !== undefined) solid.Transparency = 1;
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
			if (dressed(part, what)) part.Transparency = 1;
			parts.push(part);
		}
		return parts;
	}

	private tricks(pursuit: Pursuit, now: number): void {
		const { car } = this;
		const at = car.where();
		const box_ = carBox(at, car.heading().yaw);
		const quick = math.abs(car.speed());
		for (const topple of TOPPLES) {
			const old = pursuit.spills.get(topple.id);
			if (old !== undefined || quick < TOPPLES_AT || !clips(box_, topple.post)) continue;
			pursuit.spills.set(topple.id, { rect: topple.spill, knockedAt: now, met: new Set<number>() });
			pursuit.hunt.impress("dropped", now);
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
			}
		}
		const over = inside({ ...SCRAP, z1: BANK.lip + 3 }, at) && quick > 27;
		if (over && !this.flew) {
			pursuit.hunt.impress("jump", now);
			this.flew = true;
			this.jumped();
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
			solid.CFrame = new CFrame(
				this.scene.place({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, height + DOOR_HEIGHT / 2),
			);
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

	public close(): void {
		this.pursuit?.close();
		this.milk.close();
	}
}
