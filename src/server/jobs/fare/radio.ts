/**
 * Last Fare, "Radio dispatch": the Boss runs the cabs from the depot roof.
 * Look out on both sides to find the nearer cab, send it to spoil a false
 * pickup, then be at the right window when the passenger gets out and call
 * out his address.
 */

import { buildCar, CAR_MIDDLE } from "server/jobs/fare/cars";
import { BODY_HEIGHT, buildMarket, createFigure } from "server/jobs/fare/props";
import { Goal, Scenario, Scene } from "server/jobs/scene";
import { buildPieces, clearAway, finishOf } from "server/jobs/setDressing";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildBlock, buildSign } from "server/world/WorldBuilder";
import { StopId } from "shared/jobs/fareLayout";
import {
	addressAcross,
	addressesOf,
	Cab,
	CABS,
	CLEARED,
	DEPOT_FACING,
	DEPOT_FLOOR,
	DEPOT_START,
	FARE_WAITS,
	FIRE_LADDER,
	GREY_WAITS,
	micSpot,
	PARKED,
	postOf,
	RADIO_BLOCKS,
	RADIO_SIGNS,
	RADIO_TRIM,
	RoadSign,
	SIDE_OF,
	UNSEEN,
	walkToAddress,
	windowAt,
} from "shared/jobs/radioLayout";
import {
	AT_DOOR_SECONDS,
	callLabel,
	GETS_OUT,
	HURRIES,
	nearerCab,
	openingLine,
	planRadio,
	RadioGame,
	reportLine,
	reportSign,
	sendLabel,
	taskFor,
	Trip,
	tripsFor,
	WALKS,
	YARD_NAMES,
} from "shared/jobs/radioRules";
import { studsOf } from "shared/jobs/roads";
import { Spot } from "shared/world/districtLayout";

const VEGA = "Mrs. Vega";
const YELLOW = Color3.fromRGB(236, 176, 40);
const BLUE = Color3.fromRGB(58, 112, 206);
const COLORS: Record<NonNullable<RoadSign["paint"]>, Color3> = {
	red: Color3.fromRGB(255, 104, 96),
	teal: Color3.fromRGB(96, 224, 210),
	amber: Color3.fromRGB(255, 196, 92),
	"cab 1": Color3.fromRGB(255, 208, 84),
	"cab 2": Color3.fromRGB(126, 176, 255),
};
const COLLECTOR_COAT = Color3.fromRGB(186, 48, 42);
/** Below this somebody is not on the roof, whatever brought them down. */
const FELL_BELOW = DEPOT_FLOOR - 4;
const LEAVE_REACH = 5;

export class RadioJob implements Scenario {
	public readonly start = DEPOT_START;
	public readonly facing = DEPOT_FACING;
	public readonly leave = "Sign off";
	public readonly peaceful = true;
	private readonly play: RadioGame;
	private level: Folder | undefined;
	private readonly cabs = new Map<Cab, Model>();
	private readonly cabSigns = new Map<Cab, TextLabel>();
	private readonly heard = new Set<Cab>();
	private readonly posts = new Map<string, Cab>();
	private grey!: Model;
	private black!: Model;
	private fare: Model | undefined;
	private at: Cab | undefined;
	private way: Spot = FIRE_LADDER;

	constructor(private readonly scene: Scene) {
		this.play = new RadioGame(planRadio(scene.rng));
	}

	// ── Setting up ─────────────────────────────────────────────────────────

	public build(): Instance {
		const { scene } = this;
		const { placement } = scene;
		const { plan } = this.play;
		const level = buildMarket(placement);
		this.level = level;
		clearAway(level, CLEARED);
		for (const block of RADIO_BLOCKS) {
			const part = buildBlock(block, placement, level);
			if (block.name !== UNSEEN) continue;
			part.Transparency = 1;
			part.CastShadow = false;
		}
		buildPieces(RADIO_TRIM, placement, level);
		for (const { text, at, facing, width, paint } of RADIO_SIGNS) {
			const label = buildSign(text, scene.place({ x: at.X, z: at.Z }, at.Y), facing, width, level);
			if (paint !== undefined) label.TextColor3 = COLORS[paint];
			for (const cab of CABS) if (paint === `cab ${cab}`) this.cabSigns.set(cab, label);
		}
		const park = (name: string, color: Color3, at: Spot, ahead: Spot, trim: Parameters<typeof buildCar>[4]) =>
			buildCar(name, color, scene.place(at, CAR_MIDDLE), ahead, trim, level);
		const lamp = Color3.fromRGB(255, 226, 150);
		const west: Spot = { x: -1, z: 0 };
		const north: Spot = { x: 0, z: -1 };
		const black = finishOf("black").color;
		this.cabs.set(1, park("CabOne", YELLOW, PARKED[plan.parked[1]], { x: 1, z: 0 }, { lamp, stripe: black }));
		this.cabs.set(
			2,
			park("CabTwo", BLUE, PARKED[plan.parked[2]], plan.parked[2] === "down" ? north : west, {
				lamp,
				stripe: black,
			}),
		);
		this.grey = park("GreyCar", Color3.fromRGB(128, 132, 140), GREY_WAITS, west, { lights: true });
		this.black = park("BlackCar", Color3.fromRGB(30, 30, 36), FARE_WAITS, north, {
			lights: true,
			stripe: COLLECTOR_COAT,
		});
		return level;
	}

	public begin(): void {
		this.scene.say(VEGA, openingLine(this.play.plan));
		this.keepUpstairs();
		task.spawn(() => this.callFare());
	}

	/** Yields while his body loads. */
	private callFare(): void {
		const fare = createFigure("Collector", COLLECTOR_COAT);
		if (this.open()) this.fare = fare;
		else fare.Destroy();
	}

	private open(): boolean {
		return this.level?.Parent !== undefined;
	}

	private later(seconds: number, what: () => void): void {
		task.delay(seconds, () => {
			if (this.open()) what();
		});
	}

	/** Everyone arrives on the ground, and the depot is on the roof. The same goes for a Boss who comes back. */
	private keepUpstairs(): void {
		const { scene } = this;
		const { fighters, crew } = scene.on;
		const boss = scene.boss();
		if (boss !== undefined && boss.root.Position.Y < FELL_BELOW) {
			const { x, z } = DEPOT_FACING;
			fighters.place(boss.setup.id, scene.world(DEPOT_START), DEPOT_FLOOR, new Vector3(x, 0, z));
		}
		scene.crew().forEach((body, index) => {
			const cab = CABS[index] ?? 1;
			this.posts.set(body.setup.id, cab);
			if (body.root.Position.Y >= FELL_BELOW) return;
			const at = scene.world(postOf(cab));
			crew.station(body.setup.id, at, { ...at, floor: DEPOT_FLOOR }, false);
		});
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { play } = this;
		const at = windowAt(here);
		if (at === undefined) return undefined;
		if (play.phase === "send") {
			return { key: `send ${at}`, label: sendLabel(play.plan, at), seconds: 0.3, done: () => this.send(at) };
		}
		const yard = play.yard();
		if (play.phase !== "call" || at !== play.view() || yard === undefined) return undefined;
		if (play.canAsk()) {
			return { key: "ask", label: "Ask the driver what he saw", seconds: 0, done: () => this.ask() };
		}
		const address = addressAcross(yard, here, play.tried);
		if (address === undefined) return undefined;
		const { name } = address;
		return { key: `call ${name}`, label: callLabel(name), seconds: 0.4, done: () => this.call(name) };
	}

	// ── The traffic ────────────────────────────────────────────────────────

	private drive(car: Model, { route, seconds }: Trip, arrived?: () => void): void {
		const points = route.map(({ x, z }) => new Vector3(x, CAR_MIDDLE, z));
		this.scene.send(car, points, studsOf(route) / seconds, { arrived });
	}

	private send(cab: Cab): void {
		const { play, scene } = this;
		if (!play.send(cab)) return;
		const { plan } = play;
		const other: Cab = cab === 1 ? 2 : 1;
		const trips = tripsFor(plan, cab);
		const right = cab === nearerCab(plan);
		this.drive(this.cabs.get(cab)!, trips.sent, () => {
			if (right) scene.say(`Cab ${cab}`, "I'm across the gate. He can honk all he likes!");
		});
		this.drive(this.grey, trips.grey, () => {
			if (!right) scene.say(`Cab ${cab}`, "Too far! The grey car has the gate, and he's waving our fare in.");
		});
		this.drive(this.black, trips.fare, () => this.stopInYard());
		this.drive(this.cabs.get(other)!, trips.other);
		scene.say(`Cab ${other}`, `Then I'll stay on the black car. It's heading for the ${YARD_NAMES[trips.yard]}.`);
	}

	private stopInYard(): void {
		const { play, scene } = this;
		play.stopInYard();
		const yard = play.yard()!;
		scene.say(VEGA, `He's in the ${YARD_NAMES[yard]}. Eyes on that door!`);
		this.later(GETS_OUT, () => this.walkToDoor(yard));
	}

	private walkToDoor(yard: StopId): void {
		const { fare, scene, level, play } = this;
		const route = walkToAddress(yard, play.plan.door);
		const speed = play.sent === nearerCab(play.plan) ? WALKS : HURRIES;
		const points = route.map(({ x, z }) => new Vector3(x, BODY_HEIGHT, z));
		const inside = () => this.later(AT_DOOR_SECONDS, () => this.goIn());
		if (fare === undefined || level === undefined) {
			// No body, no show. The driver still saw him.
			this.later(studsOf(route) / speed, inside);
			return;
		}
		const from = scene.place(route[0], BODY_HEIGHT);
		fare.PivotTo(CFrame.lookAt(from, scene.place(route[1], BODY_HEIGHT)));
		fare.Parent = level;
		scene.send(fare, points, speed, { arrived: inside });
	}

	private goIn(): void {
		const { play, scene } = this;
		const shown = this.fare !== undefined;
		this.fare?.Destroy();
		this.fare = undefined;
		play.goIn();
		const witness = scene.crew().find((body) => this.posts.get(body.setup.id) === play.view());
		if (play.seen) scene.say(VEGA, "He's in. Which door was it? Say it on the air.");
		else if (witness !== undefined && shown) {
			play.asked = true;
			scene.say(witness.setup.name, this.colorLine());
		} else scene.say(VEGA, "He's gone in, and you weren't at that window. Ask the driver what he saw.");
	}

	private colorLine(): string {
		const { play } = this;
		const { paint } = addressesOf(play.yard()!)[play.plan.door];
		return `I couldn't read it from here, but the sign was ${paint}.`;
	}

	private ask(): void {
		const { play, scene } = this;
		if (!play.ask()) return;
		scene.say(`Cab ${play.sent === 1 ? 2 : 1}`, this.colorLine());
	}

	private call(name: string): void {
		const { play, scene } = this;
		const result = play.call(name);
		if (result === "wrong") scene.say(VEGA, `${name}? That one's locked, and dark. Try another.`);
		if (result !== "right") return;
		this.way = micSpot(play.view()!);
		const boss = scene.boss();
		// Wherever they stood when they called it, that is where they sign off.
		if (boss !== undefined && !scene.near(scene.spotOf(boss), this.way, LEAVE_REACH)) this.way = scene.spotOf(boss);
		scene.say(VEGA, `${name}! All cabs, that's the address. Booked by phone, paid in cash. Nice work, dispatch.`);
	}

	// ── While it runs ──────────────────────────────────────────────────────

	public step(): void {
		const { scene, play } = this;
		if (!this.open()) return;
		this.keepUpstairs();
		const boss = scene.boss();
		if (boss === undefined) return;
		this.at = windowAt(scene.spotOf(boss));
		if (play.phase === "dropping" && this.at === play.view() && this.fare?.Parent !== undefined) play.seen = true;
		if (play.phase !== "send") return;
		if (this.at !== undefined) this.report(this.at);
		// Recruits call out what they see from their own window.
		for (const [id, cab] of this.posts) if (scene.crew().some((body) => body.setup.id === id)) this.report(cab);
	}

	/** Each driver says once where he is, and it stays on the sign over his window. */
	private report(cab: Cab): void {
		if (this.heard.has(cab)) return;
		this.heard.add(cab);
		const { plan } = this.play;
		this.scene.say(`Cab ${cab}`, reportLine(plan, cab));
		const label = this.cabSigns.get(cab);
		if (label !== undefined) label.Text = reportSign(plan, cab);
	}

	/** They already have a window each, and there is nowhere else to go up here. */
	public pointed(recruit: Body): string | undefined {
		const cab = this.posts.get(recruit.setup.id);
		return cab !== undefined ? `I've got the ${SIDE_OF[cab] < 0 ? "left" : "right"} window` : undefined;
	}

	public exit(): Spot {
		return this.way;
	}

	public units(): number {
		return this.play.phase === "done" ? 1 : 0;
	}

	public task(): string {
		return taskFor(this.play, this.at);
	}

	public goal(): Goal {
		const { play } = this;
		if (play.phase === "done") return { at: this.way, label: "Microphone" };
		const view = play.view();
		if (view !== undefined) return { at: micSpot(view), label: `Cab ${view} view` };
		const cab = CABS.find((each) => !this.heard.has(each)) ?? this.at ?? 1;
		return { at: micSpot(cab), label: `Cab ${cab} view` };
	}

	public close(): void {
		this.fare?.Destroy();
	}
}
