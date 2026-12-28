/**
 * The Night Whistle, a return call: from the signal cabin over the yard, one
 * green light for three trains. Clear the two crossings in front of the clerk
 * and bring him in under the window.
 */

import { Agenda } from "server/jobs/later";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { addSpot, buildBook, buildRolling, buildStation, CLERK_COAT, putAboard } from "server/jobs/whistle/props";
import { bringCrew, FEET } from "server/jobs/whistle/seat";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildLowLever, lightSwitch } from "server/world/JobProps";
import { FINISHES } from "server/world/Scenery";
import { distance } from "shared/carry/carryRules";
import { SHUTTER_SECONDS } from "shared/config/balance";
import {
	CABIN_CREW,
	CABIN_FLOOR,
	CABIN_SPOT,
	PLATFORM_TOP,
	RAIL_CAR,
	RAIL_GIVE_UP,
	SIGNAL_BLOCKS,
	SIGNAL_EXIT,
	SIGNAL_LEVERS,
	SIGNAL_REACH,
	SIGNAL_START,
} from "shared/jobs/railLayout";
import {
	enginePieces,
	railcarPieces,
	SIGNAL_BOARDS,
	SIGNAL_SCENERY,
	TRAIN_PAINT,
	wagonPieces,
} from "shared/jobs/railScenery";
import { pointAt } from "shared/jobs/route";
import {
	CROSSINGS,
	planSignals,
	SignalYard,
	Stretch,
	stretchOf,
	TRAIN_IDS,
	TrainId,
	TRAINS,
} from "shared/jobs/signalRules";
import { Spot } from "shared/world/districtLayout";

const CLERK = "The freight clerk";
const NORTH = new Vector3(0, 0, -1);
const CLERK_SPOT = new CFrame(-0.8, 2.9 + FEET, -2.4);
const LEVER_SIGNS: Record<TrainId, string> = { clerk: "CLERK", express: "EXPRESS", freight: "FREIGHT" };
/** At the end of its line a train waits a moment before it comes back. */
const TURN_SECONDS = 0.8;
/** The feet of somebody up in the cabin are at least this high. */
const UPSTAIRS = CABIN_FLOOR - 2;
const FLASH_SECONDS = 1.2;
const FREE = Color3.fromRGB(96, 232, 120);
const TAKEN = Color3.fromRGB(255, 52, 48);
const ALARM = Color3.fromRGB(255, 176, 60);

export class SignalJob implements Scenario {
	public readonly start = SIGNAL_START;
	public readonly facing: Spot = { x: -1, z: -0.4 };
	public readonly leave = "Take the freight book";
	public readonly peaceful = true;

	private readonly yard: SignalYard;
	private readonly agenda: Agenda;
	private level!: Folder;
	private readonly cars = new Map<TrainId, ReadonlyArray<Model>>();
	private readonly switches = new Map<TrainId, Model>();
	private readonly lamps = new Array<Part>();
	private clerkSpot!: Part;
	/** The stretch the green train is on, and since when. */
	private stretch: Stretch | undefined;
	private leftAt = 0;
	/** Each lever and each stop ends what was going on before. */
	private turn = 0;
	private flashUntil = 0;

	constructor(private readonly scene: Scene) {
		this.yard = planSignals(scene.rng);
		this.agenda = new Agenda(scene);
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	public build(): Instance {
		const { scene } = this;
		const level = buildStation(scene.placement, SIGNAL_BLOCKS, SIGNAL_SCENERY, SIGNAL_BOARDS, RAIL_CAR);
		this.level = level;
		const origin = scene.place({ x: 0, z: 0 });
		for (const id of TRAIN_IDS) {
			this.cars.set(id, this.buildTrain(id, origin));
			const { x, z } = SIGNAL_LEVERS[id];
			this.switches.set(id, buildLowLever(LEVER_SIGNS[id], scene.place({ x, z: z - 2.4 }, CABIN_FLOOR), level));
		}
		this.clerkSpot = addSpot(this.cars.get("clerk")![0], "ClerkSpot", CLERK_SPOT);
		for (const { spot } of CROSSINGS) {
			const at = scene.place(spot, 0.8);
			const look = { color: FREE, material: Enum.Material.Neon };
			this.lamps.push(box("CrossingLamp", new Vector3(5, 0.2, 5), at, look, level));
		}
		this.showLights();
		return level;
	}

	private buildTrain(id: TrainId, origin: Vector3): ReadonlyArray<Model> {
		const { cars, way } = TRAINS[id];
		const state = this.yard.trains[id];
		return cars.map((car, index) => {
			const at = pointAt(way, state.at + car);
			const ahead = pointAt(way, state.at + car + 1).sub(at);
			const ends = index === 0 || index === cars.size() - 1;
			const pieces =
				id === "clerk"
					? railcarPieces()
					: ends
						? enginePieces(id === "express" ? "brickWine" : "tealDark", TRAIN_PAINT[id])
						: wagonPieces(id === "express" ? "toolRed" : "teal");
			return buildRolling("TrainCar", pieces, origin.add(at), ahead, this.level);
		});
	}

	public begin(): void {
		const { scene, yard } = this;
		const boss = scene.boss();
		if (boss !== undefined) scene.on.fighters.place(boss.setup.id, scene.world(CABIN_SPOT), CABIN_FLOOR, NORTH);
		bringCrew(scene, CABIN_CREW, CABIN_FLOOR, NORTH);
		scene.say(
			CLERK,
			"I'm at the far end. One green light, three trains. Clear the crossings and bring me in under your window.",
		);
		task.spawn(() => putAboard(this.cars.get("clerk")![0], this.clerkSpot, "Freight clerk", CLERK_COAT));
		// The express has the green to begin with, so the first thing to decide is when to take it away.
		this.grant("express");
		yard.pulls = 0;
		this.agenda.after(6, () => this.advise());
	}

	/** Whoever knows signals names the first train to move. */
	private advise(): void {
		const { scene, yard } = this;
		const fixer = scene.crew().find((body) => body.stats.shutterSeconds < SHUTTER_SECONDS);
		const first = yard.inTheWay();
		if (fixer === undefined || first === undefined || yard.pulls > 0) return;
		scene.say(fixer.setup.name, `Start with the ${TRAINS[first].name}. That's the first one in his way.`);
	}

	// ── One green light ────────────────────────────────────────────────────

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		const { yard } = this;
		if (yard.docked || boss.root.Position.Y - FEET < UPSTAIRS) return undefined;
		let lever: TrainId | undefined;
		let gap = SIGNAL_REACH;
		for (const id of TRAIN_IDS) {
			const away = distance(here, SIGNAL_LEVERS[id]);
			if (away > gap) continue;
			lever = id;
			gap = away;
		}
		if (lever === undefined || lever === yard.green) return undefined;
		const id = lever;
		return {
			key: `green ${id}`,
			label: `Green for the ${TRAINS[id].name}`,
			seconds: 0,
			done: () => this.grant(id),
		};
	}

	private grant(id: TrainId): void {
		this.freeze();
		if (!this.yard.grant(id)) return;
		this.launch();
		this.showLights();
	}

	/** Whoever is moving stops where they are. */
	private freeze(): void {
		const { yard, scene, stretch } = this;
		this.turn += 1;
		const { green } = yard;
		if (green === undefined || stretch === undefined) return;
		for (const car of this.cars.get(green)!) scene.halt(car);
		yard.moved(math.min(stretch.studs, (scene.now() - this.leftAt) * TRAINS[green].speed));
		this.stretch = undefined;
	}

	/** Everyone else stands still, so how far it gets is known before it leaves. */
	private launch(): void {
		const { yard, scene } = this;
		const { green } = yard;
		if (green === undefined) return;
		const stretch = yard.ahead(green);
		const { cars, speed } = TRAINS[green];
		this.stretch = stretch;
		this.leftAt = scene.now();
		if (stretch.studs > 0.05) {
			this.cars.get(green)!.forEach((model, index) => {
				scene.send(model, stretchOf(green, cars[index], yard.trains[green], stretch.studs), speed);
			});
		}
		const { turn } = this;
		this.agenda.after(stretch.studs / speed, () => {
			if (turn === this.turn) this.arrive(green, stretch);
		});
	}

	private arrive(id: TrainId, { studs, why, by }: Stretch): void {
		const { yard, scene } = this;
		this.stretch = undefined;
		yard.moved(studs);
		yard.stopped(why);
		if (why === "blocked" && by !== undefined) {
			this.flashUntil = scene.now() + FLASH_SECONDS;
			scene.say("The brakes", `That was close! The ${TRAINS[id].name} stops short of the ${TRAINS[by].name}.`);
		} else if (yard.docked) this.dock();
		else {
			const { turn } = this;
			this.agenda.after(TURN_SECONDS, () => {
				if (turn === this.turn) this.launch();
			});
		}
		this.showLights();
	}

	private dock(): void {
		const { scene, level } = this;
		buildBook(scene.place({ x: SIGNAL_EXIT.x, z: SIGNAL_EXIT.z - 4 }, CABIN_FLOOR + 5), level);
		scene.say(CLERK, "Neatly done! I'll pass the book up. Look who has been signing for your freight.");
		const step = { color: FINISHES.neonAmber.color, material: Enum.Material.Neon };
		box("LitStrip", new Vector3(33, 0.12, 2), scene.place({ x: 13, z: -19 }, PLATFORM_TOP + 0.1), step, level);
	}

	private showLights(): void {
		const { yard } = this;
		for (const [id, model] of this.switches) lightSwitch(model, yard.green === id);
		const flashing = this.scene.now() < this.flashUntil;
		CROSSINGS.forEach((crossing, index) => {
			const taken = TRAIN_IDS.some((id) => yard.occupies(id, crossing));
			this.lamps[index].Color = flashing ? ALARM : taken ? TAKEN : FREE;
		});
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		this.agenda.step();
		const { yard, stretch, scene } = this;
		// Where the moving train is by now decides the lamps and what to do next.
		if (yard.green !== undefined && stretch !== undefined) {
			const gone = math.min(stretch.studs, (scene.now() - this.leftAt) * TRAINS[yard.green].speed);
			yard.moved(gone);
			this.stretch = { ...stretch, studs: stretch.studs - gone };
			this.leftAt = scene.now();
		}
		this.showLights();
	}

	public exit(): Spot {
		return this.yard.docked ? SIGNAL_EXIT : RAIL_GIVE_UP;
	}

	public units(): number {
		return this.yard.docked ? 1 : 0;
	}

	public task(): string {
		return this.yard.task();
	}

	public goal(): Goal {
		const { yard } = this;
		if (yard.docked) return { at: SIGNAL_EXIT, label: "Freight book" };
		const by = yard.inTheWay();
		if (by === undefined) {
			const { X, Z } = pointAt(TRAINS.clerk.way, yard.trains.clerk.at);
			return { at: { x: X, z: Z }, label: "The clerk" };
		}
		const { spot } = CROSSINGS.find((each) => each.on.clerk !== undefined && yard.occupies(by, each))!;
		return { at: spot, label: "Blocked" };
	}
}
