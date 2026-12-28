/**
 * Paid in Full, a return call: read the proof out over two call boxes while
 * noise comes down the wires. Pick the wire that is empty, hold the button
 * until the half is out, then do the other one.
 */

import { DARK, HALF_COLORS, IRON, IVORY, PaperJob, RED, SOUTH } from "server/jobs/paid/paper";
import { Goal } from "server/jobs/scene";
import { REACH_OUT, UPRIGHT } from "server/jobs/tuesday/poses";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	ANSWERS,
	boxOf,
	Broadcast,
	LINE_NAMES,
	LIVE_START,
	liveTask,
	MIC_REACH,
	micSpot,
	planLive,
	PROOF_LINES,
	TALK_SECONDS,
	TRAVEL_SECONDS,
	wire,
	WIRE_Y,
} from "shared/jobs/liveRules";
import { HATCH } from "shared/jobs/paperLayout";
import { Side, SIDES, SIGN } from "shared/jobs/pressRules";
import { lengthOf } from "shared/jobs/track";
import { FighterAttribute } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const NEON = Enum.Material.Neon;
const TEAL = Color3.fromRGB(60, 190, 178);
const LAMP = Color3.fromRGB(255, 206, 120);

/** What changes on one call box. */
interface CallBox {
	readonly lamp: Part;
	readonly wires: ReadonlyArray<Part>;
	readonly sign: TextLabel;
}

export class LiveJob extends PaperJob {
	public readonly start = LIVE_START;
	public readonly leave = "Hang up and say goodnight";
	public readonly peaceful = true;
	private readonly live = new Broadcast(planLive(this.scene.rng));
	private readonly boxes = new Map<Side, CallBox>();
	/** The next burst to send down each wire. */
	private readonly upNext: Record<Side, number> = { west: 0, east: 0 };
	/** The last burst that has been felt at each box. */
	private readonly felt: Record<Side, number> = { west: -1, east: -1 };
	private readonly fixers = new Map<string, Side>();
	private startedAt = math.huge;
	private radioLamps = new Array<Part>();
	private dial!: Part;

	// ── Setting up ─────────────────────────────────────────────────────────

	protected furnish(level: Instance): void {
		const { scene } = this;
		for (const line of SIDES) this.boxes.set(line, this.buildBox(line, level));
		// Sal's radio, on the shelf of his hatch. A lamp for each half.
		const shelf = (x: number, y: number, out = 0) => scene.place({ x: x + 4, z: -131.6 + out }, y);
		box("SalRadio", new Vector3(4.4, 2.6, 1.4), shelf(0, 5), { color: Color3.fromRGB(134, 88, 54) }, level);
		this.dial = box(
			"RadioDial",
			new Vector3(2, 1.4, 0.2),
			shelf(-0.8, 5, 0.8),
			{ color: DARK, material: NEON },
			level,
		);
		for (const y of [4.5, 5.6]) {
			const lamp = box(
				"RadioLamp",
				new Vector3(0.8, 0.7, 0.2),
				shelf(1.4, y, 0.8),
				{ color: DARK, material: NEON },
				level,
			);
			this.radioLamps.push(lamp);
		}
	}

	private buildBox(line: Side, level: Instance): CallBox {
		const { scene } = this;
		const at = (y: number, out = 0) => scene.place({ x: boxOf(line).x, z: boxOf(line).z + out }, y);
		box("CallPost", new Vector3(0.8, 4, 0.8), at(2), { color: IRON }, level);
		box("CallBox", new Vector3(3.4, 3.6, 1.6), at(5), { color: Color3.fromRGB(38, 78, 78) }, level);
		box("CallMic", new Vector3(0.7, 1.6, 0.7), at(4.6, 1.1), { color: IVORY }, level);
		const lamp = box("CallLamp", new Vector3(3.4, 1.2, 1.6), at(7.6), { color: DARK, material: NEON }, level);
		const sign = buildSign(`${LINE_NAMES[line].upper()} LINE`, at(13.2, -1), SOUTH, 10, level);
		const points = wire(line);
		const wires = new Array<Part>();
		const [from, corner, foot] = points;
		const middle = from.add(corner).div(2);
		const across = scene.place({ x: middle.X, z: middle.Z }, WIRE_Y);
		const length = math.abs(from.X - corner.X);
		wires.push(box("Wire", new Vector3(length, 0.3, 0.3), across, { color: IVORY, material: NEON }, level));
		const down = scene.place({ x: foot.X, z: foot.Z }, (WIRE_Y + foot.Y) / 2);
		wires.push(box("Wire", new Vector3(0.3, WIRE_Y - foot.Y, 0.3), down, { color: IVORY, material: NEON }, level));
		return { lamp, wires, sign };
	}

	public begin(): void {
		this.startedAt = this.scene.now();
		this.scene.say(
			"Sal",
			"Bell Street's own call boxes! Read the proof out: half on the market line, half on the yard line.",
		);
		this.scene.say(
			"Sal",
			"The red bursts are them, making noise. Talk while a wire is empty, and hold the button down.",
		);
	}

	private clock(): number {
		return this.scene.now() - this.startedAt;
	}

	// ── Talking ────────────────────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { live, scene } = this;
		const line = SIDES.find((each) => scene.near(here, micSpot(each), MIC_REACH));
		if (line === undefined || !live.canTalk(line)) return undefined;
		const now = this.clock();
		if (!live.isClear(line, now)) return undefined;
		const label = `Hold to talk on the ${LINE_NAMES[line]} line`;
		// Every burst makes it a new attempt, so nobody gets half a sentence across.
		const key = `talk ${line} ${live.lastBurst(line, now)}`;
		return { key, label, seconds: TALK_SECONDS, done: () => this.getThrough(line) };
	}

	private getThrough(line: Side): void {
		const { scene, live } = this;
		const half = live.send(line);
		if (half === undefined) return;
		const { lamp, wires, sign } = this.boxes.get(line)!;
		lamp.Color = HALF_COLORS[half];
		for (const each of wires) each.Color = HALF_COLORS[half];
		sign.TextColor3 = HALF_COLORS[half];
		this.sendWords(line, HALF_COLORS[half]);
		this.radioLamps[live.sent.size() - 1].Color = HALF_COLORS[half];
		this.hangUp(half);
		scene.say("You, on the air", PROOF_LINES[half]);
		scene.say(`On the ${LINE_NAMES[line]} line`, ANSWERS[line]);
		if (!live.isDone()) return;
		this.dial.Color = LAMP;
		const light = new Instance("PointLight");
		light.Color = LAMP;
		light.Range = 22;
		light.Brightness = 2;
		light.Shadows = false;
		light.Parent = this.dial;
		scene.say("Sal", "You're on my radio, Boss! And on everybody else's. Nobody pays twice again.");
	}

	/** The words run out along the wire, the other way from the noise. */
	private sendWords(line: Side, color: Color3): void {
		const [from, corner] = wire(line);
		const at = this.scene.place({ x: corner.X, z: corner.Z }, corner.Y);
		const words = box("Words", new Vector3(1.2, 1.2, 5), at, { color, material: NEON }, this.level);
		this.scene.send(words, [corner, from], 60, { arrived: () => words.Destroy() });
	}

	// ── Noise ──────────────────────────────────────────────────────────────

	protected tick(): void {
		const { live } = this;
		const now = this.clock();
		for (const line of SIDES) {
			this.launch(line, now);
			const last = live.lastBurst(line, now);
			if (last > this.felt[line]) {
				this.felt[line] = last;
				this.crash(line, now);
			}
			if (live.sent.has(line)) continue;
			this.boxes.get(line)!.lamp.Color = live.isClear(line, now) ? TEAL : RED;
		}
	}

	/** Every burst sets off in time to arrive when the rules say it does. */
	private launch(line: Side, now: number): void {
		const { live, scene, upNext } = this;
		const index = upNext[line];
		const leavesIn = live.burst(line, index).at - TRAVEL_SECONDS - now;
		if (leavesIn > 0) return;
		upNext[line] = index + 1;
		if (live.sent.has(line) || live.isDone() || !live.counts(line, index)) return;
		const points = wire(line);
		const [from] = points;
		const at = scene.place({ x: from.X, z: from.Z }, from.Y);
		const burst = box("Noise", new Vector3(2.4, 2.4, 3.4), at, { color: RED, material: NEON }, this.level);
		// A moment late in setting off is made up on the way.
		const speed = lengthOf(points) / math.max(1, TRAVEL_SECONDS + leavesIn);
		scene.send(burst, points, speed, { arrived: () => burst.Destroy() });
	}

	private crash(line: Side, now: number): void {
		const { live, scene } = this;
		if (live.sent.has(line)) return;
		const boss = scene.boss();
		const talking = boss !== undefined && boss.record.GetAttribute(FighterAttribute.WorkDoneAt) !== undefined;
		if (!talking || !scene.near(scene.spotOf(boss), micSpot(line), MIC_REACH)) return;
		live.talkedOver(line, now);
		scene.say(`On the ${LINE_NAMES[line]} line`, "Krrrzzz! Say that again? We only got half of it.");
		this.sal.act(REACH_OUT);
		this.later(1, () => this.sal.act(UPRIGHT));
	}

	/** A Fixer at a box takes out every burst that follows close on another. */
	public pointed(recruit: Body, at: Spot): string | undefined {
		const { live, scene } = this;
		const line = SIDES.find((each) => scene.near(at, micSpot(each), 9));
		if (line === undefined || !live.canTalk(line) || !this.isA(recruit, "fixer")) return undefined;
		if (live.isFiltered(line)) return "That line is as clean as it gets";
		const { x, z } = micSpot(line);
		// Beside the box, so there is room for the Boss at the microphone.
		scene.on.crew.goHold(recruit.setup.id, scene.world({ x: x + SIGN[line] * 5, z }));
		this.fixers.set(recruit.setup.id, line);
		return `I'll clean up the ${LINE_NAMES[line]} line`;
	}

	public step(): void {
		super.step();
		if (this.fixers.size() === 0) return;
		for (const body of this.scene.crew()) {
			const line = this.fixers.get(body.setup.id);
			if (line === undefined || !this.scene.near(this.scene.spotOf(body), micSpot(line), 8)) continue;
			this.fixers.delete(body.setup.id);
			this.live.filter(line);
			this.scene.say(body.setup.name, "Half of their noise is gone. You'll have longer now, Boss.");
		}
	}

	// ── Where it stands ────────────────────────────────────────────────────

	public units(): number {
		return this.live.isDone() ? 1 : 0;
	}

	public task(): string {
		return liveTask(this.live);
	}

	public goal(): Goal {
		const { live } = this;
		if (live.isDone()) return { at: HATCH, label: "Sal" };
		if (live.sent.size() === 0) return { at: HATCH, label: "Call boxes" };
		const line = SIDES.find((each) => live.canTalk(each))!;
		return { at: micSpot(line), label: `${LINE_NAMES[line].sub(1, 1).upper()}${LINE_NAMES[line].sub(2)} line` };
	}
}
