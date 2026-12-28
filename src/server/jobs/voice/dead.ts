/**
 * A Familiar Voice, a return call: a cab crosses the town on the floor while a
 * message goes out in pieces. Switch masts to catch them, or walk into town and
 * mark the one corner that both of them reach.
 */

import { Goal } from "server/jobs/scene";
import { buildToyCab, DepotJob, VEGA } from "server/jobs/voice/depot";
import { AMBER, TEAL } from "server/jobs/voice/wall";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, group } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	alongRoute,
	CAB_SPEED,
	clearView,
	CORNER_SPOTS,
	cornerAt,
	cornerNear,
	CORNERS,
	DeadChannel,
	deadTask,
	FULL_SIGNAL,
	HEAD_START,
	Mast,
	MAST_NAMES,
	MASTS,
	middleOf,
	PIECES,
	planDead,
	ROUTE_LENGTH,
	STOP_SECONDS,
	SWITCH_REACH,
	SWITCH_SPOT,
	TURN_SECONDS,
	wayBetween,
} from "shared/jobs/deadRules";
import { BENCH_TOP, WALL_Z } from "shared/jobs/depotLayout";
import { Spot } from "shared/world/districtLayout";

const NEON = Enum.Material.Neon;
const SOUTH = new Vector3(0, 0, 1);
const DARK = Color3.fromRGB(62, 60, 66);
const IVORY = Color3.fromRGB(232, 224, 204);
const IRON = Color3.fromRGB(58, 60, 66);
const RED = Color3.fromRGB(255, 62, 58);
const MAST_X: Record<Mast, number> = { west: -29, east: 29 };
const COLORS: Record<Mast, Color3> = { west: AMBER, east: TEAL };

interface MastModel {
	readonly bars: ReadonlyArray<Part>;
	readonly beacon: Part;
	readonly halo: Part;
}

export class DeadJob extends DepotJob {
	public readonly leave = "Give Mrs. Vega the message";
	protected readonly vegaAt: Spot = { x: 9, z: -41 };
	protected readonly vegaFaces: Spot = { x: -0.4, z: -1 };
	private readonly channel = new DeadChannel(planDead(this.scene.rng));
	private readonly masts = new Map<Mast, MastModel>();
	private readonly slots = new Array<{ readonly lamp: Part; readonly label: TextLabel }>();
	private cab!: Model;
	private lever!: Part;
	private marker: Model | undefined;
	/** Studs along the way through town. */
	private from = 0;
	private to = 0;
	private leftAt = 0;
	private driving = false;
	private heading: 1 | -1 = 1;
	private listenedAt = 0;

	protected furnish(level: Instance): void {
		const { scene } = this;
		for (const mast of MASTS) this.masts.set(mast, this.buildMast(mast, level));
		CORNERS.forEach(({ color }, corner) => {
			const [r, g, b] = color;
			const paint = Color3.fromRGB(r, g, b);
			const spot = scene.place(CORNER_SPOTS[corner], 0.2);
			const disc = box("Corner", new Vector3(0.12, 7, 7), spot, { color: paint }, level);
			disc.Shape = Enum.PartType.Cylinder;
			disc.CFrame = new CFrame(spot).mul(CFrame.Angles(0, 0, math.rad(90)));
			// What has come through stays on the board, in the color of its corner.
			const x = (corner - 2) * 9.2;
			const slot = (y: number, out: number) => scene.place({ x, z: WALL_Z + out }, y);
			const lamp = box(
				"PieceLamp",
				new Vector3(8.8, 4.6, 0.2),
				slot(9.6, 0.5),
				{ color: DARK, material: NEON },
				level,
			);
			const label = buildSign("...", slot(9.6, 0.8), SOUTH, 8.2, level);
			label.TextWrapped = true;
			this.slots.push({ lamp, label });
		});
		this.buildSwitch(level);
		this.cab = buildToyCab(scene.place(alongRoute(0), 0.2), level);
		this.cab.PivotTo(CFrame.lookAt(scene.place(alongRoute(0), 0.2), scene.place(alongRoute(1), 0.2)));
	}

	/** On the bench, in front of the board: five fat bars that show how well this mast hears the cab. */
	private buildMast(mast: Mast, level: Instance): MastModel {
		const at = (x: number, y: number, z = -93.5) => this.scene.place({ x: MAST_X[mast] + x, z }, BENCH_TOP + y);
		const halo = box(
			"MastHalo",
			new Vector3(10, 13.2, 0.3),
			at(0, 7, -94.6),
			{ color: DARK, material: NEON },
			level,
		);
		box("MastBack", new Vector3(9.2, 12.4, 0.4), at(0, 7, -94.2), { color: Color3.fromRGB(26, 25, 28) }, level);
		box("MastPole", new Vector3(0.6, 5, 0.6), at(0, 15.4, -94.4), { color: IRON }, level);
		const beacon = box(
			"MastBeacon",
			new Vector3(1.8, 1.8, 1.8),
			at(0, 17.4, -94.4),
			{ color: DARK, material: NEON },
			level,
		);
		const bars = new Array<Part>();
		for (let i = 0; i < FULL_SIGNAL; i++) {
			const height = 2 + i * 2;
			const size = new Vector3(1.4, height, 0.5);
			bars.push(
				box("SignalBar", size, at((i - 2) * 1.8, 1.4 + height / 2), { color: DARK, material: NEON }, level),
			);
		}
		return { bars, beacon, halo };
	}

	private buildSwitch(level: Instance): void {
		const at = (x: number, y: number) => this.scene.place({ x: SWITCH_SPOT.x + x, z: SWITCH_SPOT.z - 3.2 }, y);
		box("SwitchFoot", new Vector3(5, 0.5, 1.2), at(0, 0.25), { color: IRON }, level);
		for (const mast of MASTS) {
			const x = mast === "west" ? -2 : 2;
			box("SwitchEnd", new Vector3(1, 0.3, 1.2), at(x, 0.6), { color: COLORS[mast], material: NEON }, level);
		}
		this.lever = box("SwitchLever", new Vector3(0.5, 2.6, 0.5), at(0, 1.6), { color: IVORY }, level);
		this.tilt();
	}

	private tilt(): void {
		const at = this.scene.place({ x: SWITCH_SPOT.x, z: SWITCH_SPOT.z - 3.2 }, 0.5);
		const lean = this.channel.active === "west" ? 38 : -38;
		this.lever.CFrame = new CFrame(at).mul(CFrame.Angles(0, 0, math.rad(lean))).mul(new CFrame(0, 1.3, 0));
	}

	public begin(): void {
		const { scene } = this;
		scene.say(
			VEGA,
			"Somebody uses my dead channel. My cab hears one piece on every corner, if the right mast is on.",
		);
		scene.say(VEGA, "Watch the bars. If a corner fills both masts, mark it and I'll stop there for the lot.");
		this.listenedAt = scene.now();
		this.later(HEAD_START, () => this.drive());
	}

	// ── The cab ────────────────────────────────────────────────────────────

	private along(): number {
		if (!this.driving) return this.to;
		const gone = (this.scene.now() - this.leftAt) * CAB_SPEED;
		return this.heading === 1 ? math.min(this.to, this.from + gone) : math.max(this.to, this.from - gone);
	}

	/** On to the marker when it lies ahead, or else to the edge of town. */
	private drive(): void {
		const { scene, channel, heading } = this;
		if (channel.isDone()) return;
		const from = this.along();
		const { marker } = channel;
		const stop = marker !== undefined ? middleOf(marker) : undefined;
		const ahead = stop !== undefined && (stop - from) * heading > 0.1;
		const to = ahead ? stop! : heading === 1 ? ROUTE_LENGTH : 0;
		this.from = from;
		this.to = to;
		this.leftAt = scene.now();
		this.driving = true;
		const way = wayBetween(from, to).map(({ x, z }) => new Vector3(x, 0.2, z));
		scene.send(this.cab, way, CAB_SPEED, { arrived: () => (ahead ? this.pullUp() : this.turnRound()) });
	}

	private turnRound(): void {
		this.driving = false;
		this.heading = this.heading === 1 ? -1 : 1;
		this.later(TURN_SECONDS, () => this.drive());
	}

	private pullUp(): void {
		this.driving = false;
		const { scene, channel } = this;
		const corner = channel.marker;
		this.later(STOP_SECONDS, () => {
			// It was picked up and put somewhere else while she waited.
			if (corner === undefined || channel.marker !== corner) {
				this.drive();
				return;
			}
			const got = channel.stopAtMarker();
			this.marker?.Destroy();
			this.marker = undefined;
			if (got === "whole") {
				this.win(CORNER_SPOTS[corner]);
				return;
			}
			scene.say("The radio", `"${channel.plan.message[corner]}"`);
			if (channel.isDone()) {
				this.win(CORNER_SPOTS[corner]);
				return;
			}
			scene.say(
				VEGA,
				"Only a piece comes through here. I've written it down. Try a corner that fills both masts.",
			);
			this.showBoard();
			this.drive();
		});
	}

	// ── What the button does ───────────────────────────────────────────────

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		const { channel, scene } = this;
		if (channel.isDone()) return undefined;
		if (scene.near(here, SWITCH_SPOT, SWITCH_REACH)) {
			const other = channel.active === "west" ? "east" : "west";
			const label = `Switch to the ${MAST_NAMES[other]} mast`;
			return { key: "switch", label, seconds: 0, done: () => this.flip() };
		}
		const corner = cornerNear(here);
		if (corner === undefined || corner === channel.marker) return undefined;
		const label = `Mark the ${CORNERS[corner].name} corner`;
		return { key: `mark ${corner}`, label, seconds: 0.4, done: () => this.mark(corner) };
	}

	private flip(): void {
		this.channel.flip();
		this.tilt();
		this.showBars();
	}

	private mark(corner: number): void {
		const { scene, channel } = this;
		if (!channel.mark(corner)) return;
		const [r, g, b] = CORNERS[corner].color;
		this.marker?.Destroy();
		const at = (y: number) => scene.place(CORNER_SPOTS[corner], y);
		const paint = Color3.fromRGB(r, g, b);
		this.marker = group(
			"Marker",
			[
				box("MarkerPole", new Vector3(0.4, 8, 0.4), at(4.2), { color: IVORY }),
				box("MarkerFlag", new Vector3(3.4, 2, 0.3), at(7.4).add(new Vector3(1.7, 0, 0)), {
					color: paint,
					material: NEON,
				}),
				box("MarkerFoot", new Vector3(2, 0.4, 2), at(0.4), { color: IRON }),
			],
			this.level,
		);
		scene.say(VEGA, `Got it. I'll stop on the ${CORNERS[corner].name} corner.`);
		// She only has to think again when she is already on her way.
		if (!this.driving) return;
		scene.halt(this.cab);
		this.drive();
	}

	// ── What comes through ─────────────────────────────────────────────────

	protected tick(): void {
		const { channel, scene } = this;
		const now = scene.now();
		const passed = now - this.listenedAt;
		this.listenedAt = now;
		if (channel.isDone()) return;
		this.showBars();
		if (!this.driving) return;
		const got = channel.listen(cornerAt(this.along()), passed);
		if (got === undefined) return;
		scene.say("The radio", `"${channel.plan.message[got]}"`);
		this.showBoard();
		if (channel.isDone()) this.win(SWITCH_SPOT);
	}

	private showBars(): void {
		const { channel } = this;
		const signal = channel.plan.signals[cornerAt(this.along())];
		for (const [mast, { bars, beacon, halo }] of this.masts) {
			const on = mast === channel.active;
			bars.forEach((bar, i) => (bar.Color = i < signal[mast] ? COLORS[mast] : DARK));
			beacon.Color = on ? RED : DARK;
			halo.Color = on ? IVORY : DARK;
		}
	}

	private showBoard(): void {
		const { channel, slots } = this;
		for (let piece = 0; piece < PIECES; piece++) {
			if (!channel.heard.has(piece)) continue;
			const [r, g, b] = CORNERS[piece].color;
			slots[piece].lamp.Color = Color3.fromRGB(r, g, b);
			slots[piece].label.Text = channel.plan.message[piece];
		}
	}

	private win(at: Spot): void {
		const { scene, channel, cab } = this;
		if (this.driving) scene.halt(cab);
		this.driving = false;
		this.finishAt = at;
		this.showBoard();
		for (const [mast, { bars, beacon }] of this.masts) {
			for (const bar of bars) bar.Color = COLORS[mast];
			beacon.Color = RED;
		}
		scene.say("The radio", `"${channel.transcript()}"`);
		scene.say(VEGA, "Every word. My drivers will be there first, and they won't be alone.");
	}

	/** A Lookout sees at once what everyone else has to wait for. */
	public pointed(recruit: Body, at: Spot): string | undefined {
		if (this.channel.isDone() || at.z > SWITCH_SPOT.z || !this.isA(recruit, "lookout")) return undefined;
		return clearView(this.channel);
	}

	public units(): number {
		return this.channel.isDone() ? 1 : 0;
	}

	public task(): string {
		return deadTask(this.channel);
	}

	public goal(): Goal {
		const { channel } = this;
		if (channel.isDone()) return { at: this.exit(), label: VEGA };
		if (channel.marker !== undefined) return { at: CORNER_SPOTS[channel.marker], label: "Marker" };
		return { at: SWITCH_SPOT, label: "Switch" };
	}
}
