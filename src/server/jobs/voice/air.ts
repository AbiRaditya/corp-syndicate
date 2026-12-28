/**
 * A Familiar Voice, a return call: ring the dispatcher from a cab with a false
 * address, read along on the booking card, and cut him off when he says what
 * nobody told him.
 */

import { Goal } from "server/jobs/scene";
import { DepotJob, VEGA } from "server/jobs/voice/depot";
import { AMBER, RED, TEAL } from "server/jobs/voice/wall";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	AirCall,
	airTask,
	Call,
	CALL_IDS,
	cardReader,
	DESTINATIONS,
	Fact,
	FACTS,
	MIC_REACH,
	MIC_SPOTS,
	PATIENCE,
	planAir,
} from "shared/jobs/airRules";
import { CAB_Z, SIDE_X, WALL_Z } from "shared/jobs/depotLayout";
import { Spot } from "shared/world/districtLayout";

const NEON = Enum.Material.Neon;
const HIM = "Dispatcher, on the radio";
const DARK = Color3.fromRGB(70, 66, 66);
const IVORY = Color3.fromRGB(232, 224, 204);
const BLACK = Color3.fromRGB(26, 25, 28);
const FACT_NAMES: Record<Fact, string> = { time: "TIME", people: "WHO", pay: "FARE" };
const METER_BARS = 9;
const VEGA_SPEED = 11;

/** What hangs on the wall behind one cab. */
interface CallWall {
	readonly rows: Map<Fact, Part>;
	readonly says: TextLabel;
	readonly patience: ReadonlyArray<Part>;
	readonly meter: ReadonlyArray<Part>;
}

export class AirJob extends DepotJob {
	public readonly leave = "Take the tape and go";
	protected readonly vegaAt: Spot = { x: 9, z: -42 };
	protected readonly vegaFaces: Spot = { x: -0.8, z: 1 };
	private readonly call = new AirCall(planAir(this.scene.rng));
	private readonly walls = new Map<Call, CallWall>();

	protected furnish(level: Instance): void {
		for (const id of CALL_IDS) this.walls.set(id, this.buildWall(id, level));
		const poster = (x: number, y: number) => this.scene.place({ x, z: WALL_Z + 0.6 }, y);
		const south = new Vector3(0, 0, 1);
		buildSign("WHERE DO WE SAY HE'S GOING?", poster(0, 14), south, 46, level);
		buildSign(`< ${DESTINATIONS.west.place}`, poster(-14, 9), south, 24, level).TextColor3 = AMBER;
		buildSign(`${DESTINATIONS.east.place} >`, poster(14, 9), south, 24, level).TextColor3 = TEAL;
	}

	private buildWall(id: Call, level: Instance): CallWall {
		const { scene } = this;
		const side = id === "west" ? -1 : 1;
		const facing = new Vector3(-side, 0, 0);
		const { place, mood } = DESTINATIONS[id];
		// Along the wall as the reader sees it, up, and out from the wall.
		const at = (along: number, y: number, out: number) =>
			scene.place({ x: side * (SIDE_X - out), z: CAB_Z + along * side }, y);
		box("CallBoard", new Vector3(0.4, 15, 31), at(0, 12.6, 0.2), { color: BLACK }, level);
		buildSign(place, at(-7.4, 18, 0.8), facing, 14, level).TextColor3 = id === "west" ? AMBER : TEAL;
		buildSign(mood, at(7.4, 18, 0.8), facing, 14, level);
		const rows = new Map<Fact, Part>();
		FACTS.forEach((fact, i) => {
			const [along, y] = [i % 2 === 0 ? -7.4 : 7.4, i < 2 ? 14.2 : 10.4];
			// The lamp is a frame of light round the line of the card.
			const frame = new Vector3(0.2, 3.7, 14.6);
			rows.set(fact, box("FactLamp", frame, at(along, y, 0.5), { color: DARK, material: NEON }, level));
			buildSign(`${FACT_NAMES[fact]}: ${this.call.plan.card[fact]}`, at(along, y, 0.8), facing, 13.6, level);
		});
		const meter = new Array<Part>();
		for (let i = 0; i < METER_BARS; i++) {
			const spot = at(7.4 + (i - (METER_BARS - 1) / 2) * 1.5, 10.4, 0.6);
			meter.push(box("Meter", new Vector3(0.3, 0.6, 0.9), spot, { color: DARK, material: NEON }, level));
		}
		const says = buildSign("OFF THE AIR", at(0, 6.9, 0.8), facing, 29, level);
		says.TextWrapped = true;

		const { z } = MIC_SPOTS[id];
		const beside = (x: number, y: number, along = 0) => scene.place({ x: side * x, z: z + along }, y);
		const patience = new Array<Part>();
		for (let i = 0; i < PATIENCE; i++) {
			const lamp = new Vector3(0.7, 0.5, 1.4);
			patience.push(
				box("PatienceLamp", lamp, beside(33, 6, (i - 1) * 2), { color: DARK, material: NEON }, level),
			);
		}
		box("Radio", new Vector3(1.4, 2, 2.4), beside(31.4, 4), { color: BLACK }, level);
		box("RadioDial", new Vector3(0.2, 0.8, 1.6), beside(30.6, 4.4), { color: AMBER, material: NEON }, level);
		return { rows, says, patience, meter };
	}

	public begin(): void {
		this.scene.say(
			VEGA,
			"This one sends my drivers to empty streets. Call him from a cab and give him a wrong address. He'll correct you.",
		);
		this.scene.say(VEGA, "Read along on the card. When he says something that isn't on it, cut in!");
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { call, scene } = this;
		if (call.caught !== undefined) return undefined;
		const id = CALL_IDS.find((each) => scene.near(here, MIC_SPOTS[each], MIC_REACH));
		if (id === undefined) return undefined;
		if (call.on === id)
			return { key: "cut in", label: "Cut in! That's not on the card", seconds: 0, done: () => this.cutIn() };
		if (!call.canCall(id)) return undefined;
		const label = `Say he's going to ${id === "west" ? "Pier Nine" : "Foundry Gate"}`;
		return { key: `call ${id}`, label, seconds: 0, done: () => this.ring(id) };
	}

	private ring(id: Call): void {
		const { scene, call } = this;
		const before = call.on;
		// He finishes saying hello before he gets going.
		if (!call.call(id, scene.now() + 1.6)) return;
		if (before !== undefined) this.goQuiet(before);
		scene.say("You", DESTINATIONS[id].lie);
		this.later(1.6, () => {
			if (call.on === id) this.speak();
		});
	}

	/** Said aloud, written on the sign over the cab. */
	private speak(): void {
		const remark = this.call.remark();
		const wall = this.call.on !== undefined ? this.walls.get(this.call.on) : undefined;
		if (remark === undefined || wall === undefined) return;
		this.scene.say(HIM, remark.says);
		wall.says.Text = remark.says;
		wall.says.TextColor3 = IVORY;
	}

	private goQuiet(id: Call): void {
		const wall = this.walls.get(id)!;
		wall.says.Text = this.call.busy === id ? "HE HUNG UP" : "OFF THE AIR";
		wall.says.TextColor3 = this.call.busy === id ? RED : IVORY;
		for (const lamp of [...wall.patience, ...wall.meter]) lamp.Color = DARK;
		for (const [, lamp] of wall.rows) lamp.Color = DARK;
	}

	private cutIn(): void {
		const { scene, call } = this;
		const { on } = call;
		const said = call.remark()?.fact;
		const result = call.interrupt(scene.now());
		if (result === undefined || on === undefined) return;
		if (result === "caught") {
			this.win(on);
			return;
		}
		scene.say(
			HIM,
			said !== undefined ? `What? The ${FACT_NAMES[said].lower()} is on your card. Read it!` : "What?",
		);
		if (result === "wrong") return;
		scene.say(HIM, "I've had enough of you. Click!");
		scene.say(VEGA, "He won't pick up for that car now. Try the other cab. He'll fall for it.");
		this.goQuiet(on);
	}

	private win(on: Call): void {
		const { scene, call, vega } = this;
		const spot = MIC_SPOTS[on];
		const wall = this.walls.get(on)!;
		this.finishAt = spot;
		wall.says.Text = "THAT'S NOT ON THE CARD!";
		wall.says.TextColor3 = RED;
		for (const lamp of wall.patience) lamp.Color = TEAL;
		for (const bar of wall.meter) bar.Color = DARK;
		scene.say("You", `I never told you that. "${call.caught!}" So how do you know?`);
		scene.say(HIM, "I... wrong number. Click!");
		scene.say(VEGA, "And all of it on tape. He's finished. Here, take it with you.");
		const side = on === "west" ? -1 : 1;
		const route = [this.vegaAt, { x: side * 21, z: this.vegaAt.z }, { x: side * 22, z: -53 }];
		vega.walk(
			route.map(({ x, z }) => new Vector3(x, 0, z)),
			VEGA_SPEED,
			() => vega.face({ x: side * 0.6, z: -1 }),
		);
	}

	protected tick(): void {
		const { call, scene } = this;
		const { on } = call;
		const wall = on !== undefined && call.caught === undefined ? this.walls.get(on) : undefined;
		if (wall === undefined) return;
		const now = scene.now();
		if (call.tick(now)) this.speak();
		const talking = call.into(now) >= 0;
		const lit = call.litFact(now);
		for (const [fact, lamp] of wall.rows) lamp.Color = fact === lit ? TEAL : DARK;
		wall.patience.forEach((lamp, i) => (lamp.Color = i < call.patience ? AMBER : DARK));
		wall.meter.forEach((bar, i) => {
			const loud = talking ? math.abs(math.sin(now * 5.3 + i * 1.7) * math.sin(now * 2.1 + i)) : 0;
			bar.Size = new Vector3(bar.Size.X, 0.4 + loud * 2, bar.Size.Z);
			bar.Color = loud > 0.1 ? AMBER : DARK;
		});
	}

	public pointed(recruit: Body, at: Spot): string | undefined {
		if (this.call.caught !== undefined || !this.isA(recruit, "lookout")) return undefined;
		const { on } = this.call;
		if (on === undefined || !this.scene.near(at, MIC_SPOTS[on], 16)) return undefined;
		return cardReader(this.call);
	}

	public units(): number {
		return this.call.caught !== undefined ? 1 : 0;
	}

	public task(): string {
		return airTask(this.call);
	}

	public goal(): Goal {
		const { on, busy, caught } = this.call;
		const other = busy === "west" ? "east" : "west";
		const id = on ?? (busy !== undefined ? other : undefined);
		if (caught !== undefined) return { at: this.exit(), label: VEGA };
		if (id !== undefined) return { at: MIC_SPOTS[id], label: "The radio" };
		return { at: { x: 0, z: MIC_SPOTS.west.z }, label: "Two cabs" };
	}
}
