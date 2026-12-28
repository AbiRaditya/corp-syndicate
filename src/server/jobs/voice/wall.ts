/** The big board in the depot: three tracks of tape, drawn as bars of light that slide from notch to notch. */

import { Scene } from "server/jobs/scene";
import { box } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import { BENCH, BENCH_TOP, WALL_Z } from "shared/jobs/depotLayout";
import { clearTrack } from "shared/jobs/moving";
import { CALL_SPOTS, NOTCHES, Rhythm, TapeDeck, VOICE_FROM } from "shared/jobs/tapeRules";
import { Spot } from "shared/world/districtLayout";

const NEON = Enum.Material.Neon;
const PLAIN = Enum.Material.SmoothPlastic;
export const AMBER = Color3.fromRGB(226, 142, 48);
export const TEAL = Color3.fromRGB(60, 190, 178);
export const RED = Color3.fromRGB(255, 62, 58);
const GREY = Color3.fromRGB(96, 94, 104);
const IVORY = Color3.fromRGB(232, 224, 204);
const BLACK = Color3.fromRGB(26, 25, 28);
const SOUTH = new Vector3(0, 0, 1);

const NOTCH = 2;
const LEFT = -((NOTCHES - 1) * NOTCH) / 2;
const FRONT = WALL_Z + 0.8;
/** Middle of each track. */
const VOICE_Y = 14;
const ECHO_Y = 12.1;
const BELL_Y = 10;
const REPLY_Y = 7;
const SLIDE_SPEED = 9;
const DROP_SPEED = 12;

function xOf(notch: number): number {
	return LEFT + notch * NOTCH;
}

/** One stroke of light. It looks the same from both ends, so it can slide either way. */
class Stroke {
	private readonly part: Part;
	private x = 0;

	constructor(
		private readonly scene: Scene,
		name: string,
		private readonly y: number,
		width: number,
		height: number,
		color: Color3,
		parent: Instance,
	) {
		// Things on a route face along it, so its width lies along its own z.
		this.part = box(name, new Vector3(0.4, height, width), Vector3.zero, { color, material: NEON }, parent);
		this.hide();
	}

	public hide(): void {
		this.part.Transparency = 1;
	}

	public paint(color: Color3): void {
		this.part.Color = color;
	}

	public put(notch: number, height?: number): void {
		const { part, scene } = this;
		this.x = xOf(notch);
		clearTrack(part);
		if (height !== undefined) part.Size = new Vector3(part.Size.X, height, part.Size.Z);
		const at = scene.place({ x: this.x, z: FRONT }, this.y);
		part.PivotTo(CFrame.lookAt(at, at.add(new Vector3(1, 0, 0))));
		part.Transparency = 0;
	}

	public slideTo(notch: number): void {
		const from = this.scene.whereIs(this.part)?.x ?? this.x;
		this.x = xOf(notch);
		if (math.abs(from - this.x) < 0.05) return;
		const at = (x: number) => new Vector3(x, this.y, FRONT);
		this.scene.send(this.part, [at(from), at(this.x)], SLIDE_SPEED);
	}

	/** Down to the lowest track, a little to one side so it keeps facing the same way. */
	public dropTo(notch: number): void {
		const x = xOf(notch);
		this.scene.send(this.part, [new Vector3(this.x, this.y, FRONT), new Vector3(x, REPLY_Y, FRONT)], DROP_SPEED);
	}
}

export class TapeWall {
	private readonly voice = new Array<Stroke>();
	private readonly echoes = new Array<Stroke>();
	private readonly murmur = new Array<Stroke>();
	private readonly bell = new Array<Stroke>();
	private readonly links = new Array<Part>();
	private readonly lamps = new Array<Part>();
	private readonly count: TextLabel;
	private drawn: number | undefined;

	constructor(
		private readonly scene: Scene,
		private readonly deck: TapeDeck,
		level: Instance,
	) {
		const { plan } = deck;
		const wall = (x: number, y: number) => scene.place({ x, z: WALL_Z + 0.6 }, y);
		for (let i = 0; i < 5; i++) this.voice.push(new Stroke(scene, "VoiceBar", VOICE_Y, 1.3, 1, AMBER, level));
		for (let i = 0; i < 3; i++) {
			this.echoes.push(new Stroke(scene, "EchoTick", ECHO_Y, 0.7, 1, TEAL, level));
			this.murmur.push(new Stroke(scene, "Murmur", VOICE_Y, 1.3, 1.4 + (i % 2) * 0.7, GREY, level));
			this.bell.push(new Stroke(scene, "BellBar", BELL_Y, 0.7, 2.4, TEAL, level));
			const link = box("Link", new Vector3(1.3, 6.4, 0.3), Vector3.zero, { color: IVORY, material: NEON }, level);
			link.Transparency = 1;
			this.links.push(link);
		}
		for (const [y, color] of [
			[VOICE_Y - 1.2, GREY],
			[BELL_Y - 1.5, GREY],
			[REPLY_Y - 1.3, GREY],
		] as ReadonlyArray<readonly [number, Color3]>) {
			box("TrackLine", new Vector3(52, 0.15, 0.2), wall(0, y), { color, material: PLAIN }, level);
		}
		for (const [text, y] of [
			["SAL", VOICE_Y],
			["BELL", BELL_Y],
			["REPLY", REPLY_Y],
		] as ReadonlyArray<readonly [string, number]>) {
			const label = buildSign(text, wall(33.4, y), SOUTH, 8, level);
			label.TextColor3 = text === "SAL" ? AMBER : text === "BELL" ? TEAL : RED;
		}
		this.count = buildSign("", wall(21, 18.9), SOUTH, 13, level);
		this.buildCard(plan.voices[plan.sal], level);
		CALL_SPOTS.forEach((spot, call) => {
			this.lamps.push(this.buildCall(spot, call, plan.voices[call], plan.rhythms[call], level));
		});
		for (const [text, x] of [
			["< SLIDE", 3],
			["SLIDE >", 13],
			["CUT", 24],
		] as ReadonlyArray<readonly [string, number]>) {
			this.buildHandle(text, x, level);
		}
	}

	/** What Sal's voice looks like, from the last time he called. */
	private buildCard(shape: ReadonlyArray<number>, level: Instance): void {
		const at = (x: number, y: number, out: number) => this.scene.place({ x: -36 + x, z: WALL_Z + out }, y);
		box("SalCard", new Vector3(12, 9.4, 0.4), at(0, 11.2, 0.2), { color: IVORY }, level);
		buildSign("SAL SOUNDS LIKE", at(0, 14.2, 0.6), SOUTH, 11, level);
		shape.forEach((height, i) => {
			const bar = new Vector3(1.3, height * 1.3, 0.3);
			box("CardBar", bar, at((i - 2) * 2, 9.8, 0.6), { color: AMBER, material: NEON }, level);
		});
	}

	/** A cassette on the bench. Its label shows what is on it, for anyone who looks closely. */
	private buildCall(
		{ x }: Spot,
		call: number,
		shape: ReadonlyArray<number>,
		{ strokes }: Rhythm,
		level: Instance,
	): Part {
		const at = (dx: number, y: number, dz: number) => this.scene.place({ x: x + dx, z: -93 + dz }, BENCH_TOP + y);
		box("Cassette", new Vector3(8, 3.6, 1), at(0, 2, 0), { color: BLACK }, level);
		box("CassetteLabel", new Vector3(7.2, 3, 0.2), at(0, 2, 0.6), { color: IVORY }, level);
		shape.forEach((height, i) => {
			box(
				"LabelBar",
				new Vector3(0.8, height * 0.5, 0.2),
				at((i - 2) * 1.3, 2.6, 0.75),
				{ color: AMBER, material: NEON },
				level,
			);
		});
		for (const stroke of strokes) {
			box(
				"LabelTick",
				new Vector3(0.4, 0.8, 0.2),
				at(stroke * 0.7 - 2.8, 1.1, 0.75),
				{ color: TEAL, material: NEON },
				level,
			);
		}
		buildSign(`CALL ${call + 1}`, this.scene.place({ x, z: BENCH.z1 + 0.3 }, 1.6), SOUTH, 7, level);
		return box("CassetteLamp", new Vector3(7.2, 0.4, 0.8), at(0, 4.1, 0), { color: GREY, material: NEON }, level);
	}

	private buildHandle(text: string, x: number, level: Instance): void {
		const at = (y: number, z: number) => this.scene.place({ x, z }, y);
		const color = text === "CUT" ? RED : IVORY;
		box("HandleFoot", new Vector3(3, 0.6, 2), at(BENCH_TOP + 0.5, -92.6), { color: BLACK }, level);
		box("Handle", new Vector3(0.6, 2.2, 0.6), at(BENCH_TOP + 1.8, -92.6), { color: GREY }, level);
		box("HandleKnob", new Vector3(1.4, 1, 1.4), at(BENCH_TOP + 3.2, -92.6), { color, material: NEON }, level);
		buildSign(text, at(1.6, BENCH.z1 + 0.3), SOUTH, 7.6, level).TextColor3 = color;
	}

	/** Bring the board up to date. Tracks that only moved slide over. */
	public show(): void {
		const { deck } = this;
		const { voice, plan } = deck;
		const from = deck.startsAt();
		if (voice !== undefined) {
			const fresh = this.drawn !== voice;
			this.drawn = voice;
			const shape = plan.voices[voice];
			this.voice.forEach((bar, i) => {
				if (fresh) bar.put(from + VOICE_FROM + i, shape[i] * 0.95);
				else bar.slideTo(from + VOICE_FROM + i);
			});
			if (deck.hasSal()) {
				this.place(this.echoes, deck.echoes(), fresh);
				this.place(this.murmur, deck.murmur(), fresh);
			}
		}
		const strokes = deck.strokes();
		strokes.forEach((at, i) => this.bell[i].put(at));
		const matches = deck.matches();
		this.links.forEach((link, i) => {
			const at = matches[i];
			link.Transparency = at === undefined ? 1 : 0.55;
			if (at !== undefined) {
				link.CFrame = new CFrame(
					this.scene.place({ x: xOf(at), z: FRONT - 0.3 }, (VOICE_Y + BELL_Y) / 2 - 0.6),
				);
			}
		});
		this.count.Text = strokes.size() > 0 ? `BELLS ${matches.size()} OF 3` : "";
		this.count.TextColor3 = deck.isAligned() ? TEAL : IVORY;
		this.lamps.forEach((lamp, call) => {
			lamp.Color = call === deck.bell ? TEAL : call === voice ? AMBER : GREY;
		});
	}

	private place(strokes: ReadonlyArray<Stroke>, at: ReadonlyArray<number>, fresh: boolean): void {
		strokes.forEach((stroke, i) => (fresh ? stroke.put(at[i]) : stroke.slideTo(at[i])));
	}

	/** The reply comes loose and drops onto a track of its own. */
	public cut(): void {
		const at = this.deck.murmur();
		this.murmur.forEach((stroke, i) => {
			stroke.paint(RED);
			stroke.dropTo(at[i] + 2);
		});
		for (const bar of this.voice) bar.paint(GREY);
		for (const link of this.links) link.Transparency = 1;
		this.count.Text = "GOT HIM";
		this.count.TextColor3 = RED;
	}
}
