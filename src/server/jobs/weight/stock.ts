/**
 * Short Weight, a return call: loads go round on dollies, and the weighbridge
 * reads each one. Drive the forklift up to the light one, take it off the
 * line and carry it across the lanes. A bump drops it between them.
 */

import { Agenda } from "server/jobs/later";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildFrame, buildSlip, buildYard, lightFrame } from "server/jobs/weight/props";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { drawModel, drawPieces } from "server/world/Scenery";
import { buildSign } from "server/world/WorldBuilder";
import { SHUTTER_SECONDS } from "shared/config/balance";
import { FREIGHT_FACING, FREIGHT_GIVE_UP, FREIGHT_START } from "shared/jobs/freightLayout";
import {
	CRATE_HALF,
	cratePieces,
	DOLLY_TOP,
	dollyPieces,
	forkliftPieces,
	RIDE,
	STOCK_BOARDS,
	STOCK_SCENERY,
} from "shared/jobs/freightScenery";
import { Way } from "shared/jobs/route";
import {
	BRIDGE_X,
	bumps,
	DOLLIES,
	DOLLY_SPEED,
	FORKLIFT,
	inTheOpen,
	LANE_Z,
	LOOP,
	MARKED_SCALE,
	planStock,
	SCALE_SPOT,
	setAside,
	STEADY_SECONDS,
	Stock,
	STOCK_BLOCKS,
	STOCK_EXIT,
	STOCK_UNSEEN,
	STRIP_Z,
	StockMove,
	wayFrom,
} from "shared/jobs/stockRules";
import { Spot } from "shared/world/districtLayout";

const ROSA = "Rosa, on the radio";
const FIXER_WAITS = 8;
/** From the middle of the driver to the middle of the forks, just off the ground. */
const ON_FORKS = new CFrame(0, -2.2, -6.4);
/** From the middle of a standing body to its soles. */
const FEET = 3;

export class StockJob implements Scenario {
	public readonly start = FREIGHT_START;
	public readonly facing = FREIGHT_FACING;
	public readonly leave = "Take Rosa the slip";
	public readonly peaceful = true;

	private readonly stock: Stock;
	private readonly agenda: Agenda;
	private readonly dollies = new Array<Model>();
	/** Where each one was a moment ago, to notice it crossing the bridge. */
	private readonly before = new Array<number>();
	private readonly crates = new Map<number, Model>();
	private level!: Folder;
	private parked: Model | undefined;
	private worn: Model | undefined;
	private wornBy: BasePart | undefined;
	private frame: ReadonlyArray<Part> = [];
	private readName!: TextLabel;
	private readPounds!: TextLabel;
	private steadyUntil = 0;

	constructor(private readonly scene: Scene) {
		this.stock = new Stock(planStock(scene.rng));
		this.agenda = new Agenda(scene);
	}

	public build(): Instance {
		const { scene } = this;
		const level = buildYard(scene.placement, STOCK_BLOCKS, STOCK_SCENERY, STOCK_BOARDS, STOCK_UNSEEN);
		this.level = level;
		const south = new Vector3(0, 0, 1);
		this.readName = buildSign("...", scene.place({ x: BRIDGE_X, z: -81.6 }, 17.8), south, 16, level);
		this.readPounds = buildSign("...", scene.place({ x: BRIDGE_X, z: -81.6 }, 14.2), south, 16, level);
		this.frame = buildFrame(scene.place(MARKED_SCALE), 5.2, 1.4, level);
		const parked = new CFrame(scene.place(FORKLIFT, FEET + 0.1));
		this.parked = drawModel("Forklift", forkliftPieces(), parked, level);
		for (let dolly = 0; dolly < DOLLIES; dolly++) {
			const [at] = wayFrom(dolly);
			const frame = new CFrame(scene.place({ x: at.X, z: at.Z }));
			const model = drawModel("Dolly", dollyPieces(), frame, level);
			this.dollies.push(model);
			this.before.push(at.X);
			this.putOnDolly(dolly, model);
		}
		return level;
	}

	private putOnDolly(load: number, dolly: Model): void {
		const height = load === this.stock.plan.light ? RIDE.short : RIDE.full;
		this.setCrate(load, dolly.GetPivot().mul(new CFrame(0, height, 0)), dolly, height - DOLLY_TOP);
	}

	/** Loads are built anew wherever they go, so nothing is left hanging on somebody who has gone. */
	private setCrate(load: number, at: CFrame, parent: Instance, springs = 0): Model {
		this.crates.get(load)?.Destroy();
		const crate = drawModel("LoadCrate", cratePieces(springs), at, parent);
		// Numbers on the two sides that face the lanes.
		for (const side of [1, -1]) {
			const face = at.mul(new CFrame(side * (CRATE_HALF + 0.1), 3, 0)).Position;
			buildSign(`${this.stock.plan.numbers[load]}`, face, at.RightVector.mul(side), 3.4, crate);
		}
		this.crates.set(load, crate);
		return crate;
	}

	public begin(): void {
		const { scene, stock } = this;
		for (let dolly = 0; dolly < DOLLIES; dolly++) this.roll(dolly, wayFrom(dolly));
		scene.say(ROSA, "One of those loads is short. The bridge on the left reads each one. Take the forklift.");
		this.agenda.after(FIXER_WAITS, () => {
			const fixer = scene.crew().find((body) => body.stats.shutterSeconds < SHUTTER_SECONDS);
			if (fixer === undefined || stock.isDone()) return;
			const name = stock.nameOf(stock.plan.light);
			scene.say(fixer.setup.name, `See how high ${name} rides? There's not enough in it.`);
		});
	}

	private roll(dolly: number, way: Way): void {
		this.scene.send(this.dollies[dolly], way, DOLLY_SPEED, { arrived: () => this.roll(dolly, LOOP) });
	}

	// ── The forklift ───────────────────────────────────────────────────────

	/** Dress whoever is the Boss now in the forklift, and in whatever is on its forks. */
	private mount(boss: Body): void {
		this.dismount();
		this.parked?.Destroy();
		this.parked = undefined;
		const model = new Instance("Model");
		model.Name = "Forklift";
		for (const part of drawPieces(forkliftPieces(), boss.root.CFrame)) part.Parent = model;
		this.hang(model, boss.root);
		model.Parent = this.level;
		this.worn = model;
		this.wornBy = boss.root;
		this.stock.driving = true;
		this.fillForks();
	}

	private hang(model: Model, root: BasePart): void {
		for (const part of model.GetDescendants()) {
			if (!part.IsA("BasePart")) continue;
			const weld = new Instance("WeldConstraint");
			weld.Part0 = root;
			weld.Part1 = part;
			weld.Parent = part;
			part.Massless = true;
			part.Anchored = false;
		}
	}

	private dismount(): void {
		this.worn?.Destroy();
		this.worn = undefined;
		this.wornBy = undefined;
	}

	private fillForks(): void {
		const load = this.stock.carried();
		const { worn, wornBy } = this;
		if (load === undefined || worn === undefined || wornBy === undefined) return;
		this.hang(this.setCrate(load, wornBy.CFrame.mul(ON_FORKS), worn), wornBy);
		this.steadyUntil = this.scene.now() + STEADY_SECONDS;
	}

	// ── What the button does ───────────────────────────────────────────────

	private spots(): ReadonlyArray<Spot | false> {
		return this.dollies.map((dolly) => {
			const at = this.scene.whereIs(dolly);
			return at !== undefined && inTheOpen(at) ? at : false;
		});
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const move = this.stock.offer(here, this.spots());
		if (move === undefined) return undefined;
		return { key: move.label, label: move.label, seconds: 0, done: () => this.make(boss, move) };
	}

	private make(boss: Body, move: StockMove): void {
		const { stock } = this;
		if (move.kind === "climb on") this.mount(boss);
		else if (move.kind === "pick up") {
			stock.pickUp(move.load);
			this.fillForks();
		} else if (move.kind === "fork") this.fork(move.dolly);
		else this.weigh();
	}

	private fork(dolly: number): void {
		const { stock, scene } = this;
		stock.fork(dolly);
		this.fillForks();
		const returned = stock.riding[dolly];
		const model = this.dollies[dolly];
		if (returned !== -1) {
			this.putOnDolly(returned, model);
		}
		const load = stock.carried()!;
		if (load === stock.plan.light) scene.say("The forks", "They come up easily. This one is light.");
		else scene.say("The forks", "They creak. This one is heavy.");
	}

	private weigh(): void {
		const { stock, scene, level } = this;
		const load = stock.carried();
		if (load === undefined) return;
		const aside = stock.asideCount();
		if (!stock.weigh()) {
			const at = scene.place(setAside(aside), 0.1);
			this.setCrate(load, new CFrame(at).mul(CFrame.Angles(0, math.rad(-90), 0)), level);
			scene.say(ROSA, "3,600. That's a full one, so leave it by the wall. Watch the bridge for the light one.");
			return;
		}
		const at = scene.place(MARKED_SCALE, 1.3);
		this.setCrate(load, new CFrame(at).mul(CFrame.Angles(0, math.rad(-90), 0)), level);
		lightFrame(this.frame, true);
		buildSlip(scene.place({ x: STOCK_EXIT.x, z: -108 }, 3), level);
		scene.say(ROSA, "2,400 where it should be 3,600. The scale signed for it. That slip is all I need.");
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const { scene, stock } = this;
		this.agenda.step();
		this.watchBridge();
		const boss = scene.boss();
		if (boss === undefined || !stock.driving) return;
		// Somebody who dropped out and came back has a new body.
		if (this.wornBy !== boss.root) this.mount(boss);
		// Nobody jumps with a forklift.
		boss.humanoid.JumpHeight = 0;
		if (stock.carried() === undefined || scene.now() < this.steadyUntil) return;
		const here = scene.spotOf(boss);
		if (this.spots().some((at) => at !== false && bumps(at, here))) this.spill(here);
	}

	private spill(here: Spot): void {
		const { stock, scene, level } = this;
		const load = stock.carried();
		const x = stock.spill(here.x);
		if (load === undefined || x === undefined) return;
		const lying = new CFrame(scene.place({ x, z: STRIP_Z }, 0.4)).mul(CFrame.Angles(math.rad(6), math.rad(-70), 0));
		this.setCrate(load, lying, level);
		scene.say(ROSA, "A dolly caught you! It's lying between the lanes. Pick it up and wait for a gap.");
	}

	private watchBridge(): void {
		const { scene, stock } = this;
		this.dollies.forEach((dolly, index) => {
			const at = scene.whereIs(dolly);
			if (at === undefined) return;
			const last = this.before[index];
			this.before[index] = at.x;
			if (math.abs(at.z - LANE_Z) > 1 || last >= BRIDGE_X || at.x < BRIDGE_X) return;
			const load = stock.read(index);
			this.readName.Text = load === undefined ? "EMPTY" : stock.nameOf(load).upper();
			this.readPounds.Text = load === undefined ? "0 LB" : stock.poundsOf(load).upper();
			if (load === stock.plan.light && stock.sightings === 2 && !stock.isDone()) {
				scene.say(ROSA, `There, ${stock.nameOf(load)} again! That's the light one. Get in front of it.`);
			}
		});
	}

	public exit(): Spot {
		return this.stock.isDone() ? STOCK_EXIT : FREIGHT_GIVE_UP;
	}

	public units(): number {
		return this.stock.isDone() ? 1 : 0;
	}

	public task(): string {
		return this.stock.task();
	}

	public goal(): Goal {
		const { stock, scene } = this;
		if (stock.isDone()) return { at: STOCK_EXIT, label: "Rosa's slip" };
		if (!stock.driving) return { at: FORKLIFT, label: "Forklift" };
		if (stock.carried() !== undefined) return { at: SCALE_SPOT, label: "Marked scale" };
		const { light } = stock.plan;
		const fallen = stock.spilledAt.get(light);
		if (fallen !== undefined) return { at: { x: fallen, z: STRIP_Z }, label: "Fallen load" };
		const dolly = stock.riding.indexOf(light);
		const at = dolly !== -1 ? scene.whereIs(this.dollies[dolly]) : undefined;
		if (stock.sightings >= 2 && at !== undefined) return { at, label: "The light load" };
		return { at: { x: BRIDGE_X, z: LANE_Z }, label: "Weighbridge" };
	}

	public close(): void {
		this.dismount();
		const boss = this.scene.boss();
		if (boss !== undefined) this.scene.on.fighters.refresh(boss.setup.id);
	}
}
