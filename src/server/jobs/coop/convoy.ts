/** Convoy: one drives the flatbed with both cases, the other clears the road with a tug. They may swap at any time. */

import { CASE_COLORS, CASE_NAMES } from "server/jobs/coop/basin";
import { PairScenario, PairScene } from "server/jobs/coop/pair";
import { CAR_REACH, DriveCar } from "server/jobs/drive/car";
import { Goal } from "server/jobs/scene";
import { buildPlace, buildSolid, PlaceMap } from "server/jobs/scenery";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { distance } from "shared/carry/carryRules";
import {
	across,
	CONVOY_GIVE_UP,
	CONVOY_START,
	Dock,
	DOCKS,
	EXIT,
	EXIT_REACH,
	FLATBED_AT,
	Lane,
	LANES,
	openingOf,
	plugOf,
	ROAD_BLOCKS,
	ROAD_PAINTS,
	ROAD_TRIM,
	ROWS,
	TUG_AT,
} from "shared/jobs/basinLayout";
import { CaseId, planConvoy, PUSH_NEAR, PUSH_SPEED } from "shared/jobs/pairRules";
import { Spot } from "shared/world/districtLayout";

const Debris = game.GetService("Debris");
const RunService = game.GetService("RunService");
const M = Enum.Material;
const TOP_SPEED = 30;
const STANDING = 3;
const IRON = Color3.fromRGB(48, 48, 54);
const NORTH: Spot = { x: 0, z: -1 };
const MAP: PlaceMap = {
	name: "ConvoyRoad",
	blocks: ROAD_BLOCKS,
	paints: ROAD_PAINTS,
	unseen: ["Junk"],
	pieces: ROAD_TRIM,
};
type Machine = "flatbed" | "tug";
const MACHINES: ReadonlyArray<Machine> = ["flatbed", "tug"];

/** A cab in front and an open back, or a wide blade in front. Drawn nose first. */
function machine(which: Machine): (at: CFrame) => Model {
	return (at) => {
		const model = new Instance("Model");
		model.Name = which;
		const color = which === "flatbed" ? Color3.fromRGB(70, 96, 150) : Color3.fromRGB(232, 168, 46);
		const put = (
			name: string,
			size: Vector3,
			x: number,
			y: number,
			z: number,
			paint: Color3,
			material: Enum.Material = M.SmoothPlastic,
		) => box(name, size, at.mul(new CFrame(x, y, z)), { color: paint, material }, model);
		put("Frame", new Vector3(5, 1, 11.4), 0, 1.7, 0, IRON, M.Metal);
		put("Cab", new Vector3(5.2, 3.6, 3.4), 0, 4, -3.2, color);
		put("CabGlass", new Vector3(5.3, 1.4, 2.6), 0, 4.9, -3.5, Color3.fromRGB(34, 42, 54));
		for (const x of [-1.8, 1.8])
			put("Headlamp", new Vector3(0.9, 0.7, 0.2), x, 2.9, -5, Color3.fromRGB(255, 236, 200), M.Neon);
		if (which === "flatbed") {
			put("Bed", new Vector3(5.4, 0.5, 7), 0, 2.4, 2.2, Color3.fromRGB(134, 88, 54), M.WoodPlanks);
			for (const x of [-2.6, 2.6]) put("BedRail", new Vector3(0.2, 0.9, 7), x, 3, 2.2, IRON);
		} else {
			put("Engine", new Vector3(4.4, 2.2, 5.4), 0, 3.3, 2.6, color);
			put("Beacon", new Vector3(1, 0.7, 1), 0, 6.1, -3.2, Color3.fromRGB(255, 160, 60), M.Neon);
			put("Blade", new Vector3(7, 3, 0.8), 0, 2.2, -6.3, Color3.fromRGB(150, 156, 164), M.Metal);
		}
		for (const x of [-2.5, 2.5]) {
			for (const z of [-3.6, 3.4]) {
				const wheel = put("Wheel", new Vector3(0.9, 2.6, 2.6), x, 1.3, z, Color3.fromRGB(30, 30, 34));
				wheel.Shape = Enum.PartType.Cylinder;
			}
		}
		return model;
	};
}

interface Plug {
	readonly row: number;
	readonly lane: Lane;
	readonly solid: Part;
	readonly junk: ReadonlyArray<BasePart>;
}

export class ConvoyJob implements PairScenario {
	public readonly starts = CONVOY_START;
	public readonly facing: Spot = NORTH;
	public readonly giveUps = CONVOY_GIVE_UP;
	private readonly plan: ReadonlyArray<Lane>;
	private level!: Folder;
	private readonly machines = new Map<Machine, DriveCar>();
	private readonly plugs = new Array<Plug>();
	/** Still on the flatbed. */
	private readonly aboard = new Set<CaseId>(DOCKS);
	private readonly loads = new Map<CaseId, Part>();
	private readonly items = new Map<CaseId, number>();
	private readonly secured = new Set<CaseId>();
	private beat: RBXScriptConnection | undefined;

	constructor(private readonly scene: PairScene) {
		this.plan = planConvoy(scene.rng);
	}

	public build(): Instance {
		const { scene, plan } = this;
		this.level = buildPlace(MAP, scene.placement);
		for (const which of MACHINES) {
			const car = new DriveCar(scene, this.level, TOP_SPEED, machine(which));
			car.park(which === "flatbed" ? FLATBED_AT : TUG_AT, NORTH);
			this.machines.set(which, car);
		}
		ROWS.forEach((_, row) => {
			for (const lane of LANES) {
				const stuck = plan[row] !== lane;
				const solid = buildSolid(plugOf(row, lane, stuck), MAP, scene.placement, this.level);
				if (!stuck) this.plugs.push({ row, lane, solid, junk: this.buildJunk(row, lane) });
			}
		});
		for (const id of DOCKS) {
			const load = box(
				"LoadedCase",
				new Vector3(2.4, 1.8, 1.6),
				new Vector3(),
				{ color: CASE_COLORS[id], material: M.Neon },
				this.level,
			);
			this.loads.set(id, load);
		}
		this.showLoads();
		this.beat = RunService.Heartbeat.Connect(() => this.frame());
		return this.level;
	}

	private buildJunk(row: number, lane: Lane): ReadonlyArray<BasePart> {
		const { x0, x1, z0 } = openingOf(row, lane);
		const colors = [
			Color3.fromRGB(150, 84, 56),
			Color3.fromRGB(74, 128, 122),
			Color3.fromRGB(120, 122, 128),
			Color3.fromRGB(160, 48, 44),
		];
		const parts = new Array<BasePart>();
		for (let i = 0; i < 12; i++) {
			const x = x0 + 1.6 + (i % 6) * ((x1 - x0 - 3.2) / 5);
			const y = 1.2 + math.floor(i / 6) * 2.3;
			const at = new CFrame(this.scene.place({ x, z: z0 + 1.5 + ((i * 7) % 3) * 0.6 }, y)).mul(
				CFrame.Angles(0, i * 0.7, (i % 3) * 0.2),
			);
			parts.push(
				box(
					"JunkPiece",
					new Vector3(3.2, 2.2, 2.6),
					at,
					{ color: colors[i % colors.size()], material: M.CorrodedMetal },
					this.level,
				),
			);
		}
		return parts;
	}

	public begin(): void {
		const { scene } = this;
		scene.say(
			"The dispatcher",
			"Both cases are on the flatbed. The yard's full of junk, but the tug has a blade in front.",
		);
		scene.say("The dispatcher", "Junk moves. Concrete doesn't. Swap seats whenever you like.");
	}

	private beds(): DriveCar {
		return this.machines.get("flatbed")!;
	}

	/** The cases ride along on the back. */
	private showLoads(): void {
		const bed = this.beds();
		const [at, way] = [bed.where(), bed.ahead()];
		const place = this.scene.place(at, 3.6);
		const frame = CFrame.lookAt(place, place.add(new Vector3(way.x, 0, way.z)));
		for (const id of DOCKS) {
			const load = this.loads.get(id);
			if (load === undefined) continue;
			load.Transparency = this.aboard.has(id) ? 0 : 1;
			load.CFrame = frame.mul(new CFrame(id === "west" ? -1.4 : 1.4, 0, 2.4));
		}
	}

	private frame(): void {
		if (this.level.Parent === undefined) return;
		this.showLoads();
		const tug = this.machines.get("tug")!;
		if (!tug.isDriven() || math.abs(tug.speed()) < PUSH_SPEED) return;
		const at = tug.where();
		const way = tug.ahead();
		const blade = { x: at.x + way.x * 6, z: at.z + way.z * 6 };
		for (const plug of [...this.plugs]) {
			const { x0, x1, z0, z1 } = openingOf(plug.row, plug.lane);
			const nearest = { x: math.clamp(blade.x, x0, x1), z: math.clamp(blade.z, z0, z1) };
			if (distance(blade, nearest) < PUSH_NEAR - 4) this.clear(plug, way);
		}
	}

	private clear(plug: Plug, way: Spot): void {
		this.plugs.remove(this.plugs.indexOf(plug));
		plug.solid.Destroy();
		plug.junk.forEach((part, index) => {
			part.Anchored = false;
			const aside = index % 2 === 0 ? 1 : -1;
			part.AssemblyLinearVelocity = new Vector3(
				way.x * 30 + aside * (14 + (index % 4) * 5),
				22 + (index % 5) * 4,
				way.z * 34,
			);
			part.AssemblyAngularVelocity = new Vector3(5, aside * 6, 3);
			Debris.AddItem(part, 3);
		});
		this.scene.say("The junk", "CRUNCH. Clang. Clatter-clatter.");
	}

	// ── What the button does ───────────────────────────────────────────────

	private drivenBy(boss: Body): DriveCar | undefined {
		for (const [, car] of this.machines) if (car.driverIs(boss)) return car;
		return undefined;
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const { scene } = this;
		const mine = this.drivenBy(boss);
		if (mine !== undefined) {
			if (math.abs(mine.speed()) > STANDING) return undefined;
			return { key: "get out", label: "Get out", seconds: 0, done: () => mine.leave() };
		}
		// Everything is in, so at the cars the only thing left is to go home together.
		if (this.isSecured() && distance(here, EXIT) <= EXIT_REACH) return undefined;
		if (scene.on.carry.board.carriedBy(boss.setup.id) !== undefined) return undefined;
		const bed = this.beds();
		const back = this.backOf(bed);
		const [id] = DOCKS.filter((each) => this.aboard.has(each));
		if (id !== undefined && math.abs(bed.speed()) < STANDING && scene.near(here, back, 4.5)) {
			return {
				key: `unload ${id}`,
				label: `Take ${CASE_NAMES[id]} off`,
				seconds: 0.6,
				done: () => this.unload(id, back),
			};
		}
		for (const which of MACHINES) {
			const car = this.machines.get(which)!;
			if (car.isDriven() || !scene.near(here, car.where(), CAR_REACH)) continue;
			return { key: `drive ${which}`, label: `Drive the ${which}`, seconds: 0, done: () => car.enter(boss) };
		}
		return undefined;
	}

	private backOf(bed: DriveCar): Spot {
		const [at, way] = [bed.where(), bed.ahead()];
		return { x: at.x - way.x * 9.5, z: at.z - way.z * 9.5 };
	}

	private unload(id: CaseId, at: Spot): void {
		if (!this.aboard.delete(id)) return;
		const { scene } = this;
		this.items.set(id, scene.putCase(at, EXIT, CASE_NAMES[id]));
		scene.on.carry.allow(scene.site, undefined);
	}

	private secure(id: CaseId): void {
		if (this.secured.has(id)) return;
		this.secured.add(id);
		this.scene.say(
			"The dispatcher",
			this.secured.size() === 2 ? "Both cases in. Now park it and look innocent." : "One case in.",
		);
	}

	public delivered(itemId: number): void {
		const id = DOCKS.find((each) => this.items.get(each) === itemId);
		if (id === undefined) return;
		this.items.delete(id);
		this.scene.takeBack(itemId);
		this.secure(id);
	}

	public step(): void {
		for (const [, car] of this.machines) car.checkDriver();
		if (distance(this.beds().where(), EXIT) > EXIT_REACH) return;
		for (const id of DOCKS) if (this.aboard.has(id)) this.secure(id);
	}

	public isSecured(): boolean {
		return this.secured.size() === 2;
	}

	/** The next wall that still has something in the way, seen from here. */
	private nextRow(z: number): number | undefined {
		const row = ROWS.findIndex((each) => each < z - 2);
		return row !== -1 ? row : undefined;
	}

	public task(dock: Dock): string {
		if (this.isSecured()) return "Meet at the cars";
		const boss = this.scene.bossOf(dock);
		const car = boss !== undefined ? this.drivenBy(boss) : undefined;
		if (car === undefined)
			return this.beds().isDriven() ? "Take the tug and clear the road" : "One takes the flatbed, one the tug";
		return car === this.beds() ? "Follow the tug through the gaps" : "Push the junk aside. Concrete won't move";
	}

	public goal(dock: Dock): Goal | undefined {
		const boss = this.scene.bossOf(dock);
		const car = boss !== undefined ? this.drivenBy(boss) : undefined;
		if (car === undefined && !this.isSecured()) {
			const which: Machine = this.beds().isDriven() ? "tug" : dock === "west" ? "flatbed" : "tug";
			const wanted = this.machines.get(which)!;
			if (!wanted.isDriven()) return { at: wanted.where(), label: which === "tug" ? "Tug" : "Flatbed" };
		}
		const { z } = car !== undefined ? car.where() : this.scene.spotOf(boss ?? this.scene.bossOf(across(dock))!);
		const row = this.nextRow(z);
		if (row === undefined) return { at: EXIT, label: "The cars" };
		const { x0, x1, z0, z1 } = openingOf(row, this.plan[row]);
		return { at: { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, label: "Way through" };
	}

	public close(): void {
		this.beat?.Disconnect();
		for (const [, car] of this.machines) car.release();
	}
}
