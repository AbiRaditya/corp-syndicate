/**
 * Break the routine: find the wire that runs to the shift bell, then try the
 * bell and the lift. Whichever a Boss keeps is there in the fight.
 */

import { ChapterScene, paintLine } from "server/campaign/chapterScene";
import { BRUNO, BRUNO_JACKET, buildClock, Lift, ringBell } from "server/campaign/garage/bruno";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildLowLever, lightSwitch } from "server/world/JobProps";
import {
	AT_THE_CLOCK,
	BELL_WIRE,
	BRUNO_POST,
	CLOCK,
	FORECOURT,
	GARAGE_LOCK,
	Junction,
	JUNCTIONS,
	KEYS_SPOT,
	LIFT_SWITCH,
	SCOUT_START,
	Wire,
} from "shared/campaign/garageRow";
import { Spot } from "shared/world/districtLayout";

const COLORS: Record<Wire, Color3> = {
	red: Color3.fromRGB(214, 62, 56),
	amber: Color3.fromRGB(246, 178, 50),
	blue: Color3.fromRGB(66, 128, 220),
};
/** What the other two wires turn out to run. */
const SURPRISES: Record<Exclude<Wire, "amber">, readonly [string, string]> = {
	red: ["Radio", "♪ ...and that was the traffic for Ironvale... ♪"],
	blue: ["Ventilator", "Whirrr. Whirrr. A cool breeze, and no bell."],
};
const PREVIEW_SECONDS = 9;

export class RoutineScene extends ChapterScene {
	public readonly start = SCOUT_START;
	public readonly facing: Spot = { x: -1, z: 0 };
	private carded = false;
	private wired = false;
	private bell: Part | undefined;
	private lift: Lift | undefined;
	private readonly boxes = new Map<Wire, Model>();
	private readonly tried = new Set<string>();
	private awayUntil = 0;

	public build(): Instance {
		const level = this.buildStreets(FORECOURT);
		this.bell = buildClock(this.scene, level);
		this.lift = new Lift(this.scene, level);
		for (const { wire, box, path } of JUNCTIONS) {
			paintLine(this.scene, path, COLORS[wire], level);
			const model = buildLowLever(wire.upper(), this.scene.place(box), level);
			this.boxes.set(wire, model);
		}
		return level;
	}

	public begin(): void {
		this.scene.keepCalm();
		this.scene.hire([{ name: BRUNO, weapon: "crowbar", at: BRUNO_POST, jacket: BRUNO_JACKET }]);
		this.scene.say("Rosa", "Here's my old shift card. The clock behind the clinic still takes it.");
	}

	public step(): void {
		if (this.awayUntil === 0 || this.scene.now() < this.awayUntil) return;
		this.awayUntil = 0;
		this.sendBruno(BRUNO_POST);
	}

	private sendBruno(to: Spot): void {
		for (const id of this.scene.rivals) this.scene.on.crew.goHold(id, this.scene.world(to));
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.isDone()) return undefined;
		if (this.near(here, CLOCK)) return this.clockChore();
		if (this.near(here, LIFT_SWITCH)) {
			if (this.tried.has("lift")) return this.keep("lift", "Use the lift");
			return { key: "lift", label: "Raise the lift", seconds: 0.8, done: () => this.tryLift() };
		}
		if (!this.carded || this.wired) return undefined;
		const junction = JUNCTIONS.find(({ box }) => this.near(here, box));
		if (junction === undefined) return undefined;
		return {
			key: `wire ${junction.wire}`,
			label: `Connect the ${junction.wire} wire`,
			seconds: 0.8,
			done: () => this.connect(junction),
		};
	}

	private clockChore(): Chore | undefined {
		if (!this.carded) {
			return { key: "card", label: "Use Rosa's card", seconds: 0.6, done: () => this.useCard() };
		}
		if (!this.wired) return undefined;
		if (this.tried.has("bell")) return this.keep("bell", "Use the bell");
		return { key: "ring", label: "Ring the bell", seconds: 0.6, done: () => this.tryBell() };
	}

	private keep(tactic: string, label: string): Chore {
		return { key: `keep ${tactic}`, label, seconds: 0.5, done: () => this.finish({ tactic }) };
	}

	private useCard(): void {
		this.carded = true;
		this.scene.say("Time clock", "Clunk. The panel opens. A label says: BELL, AMBER WIRE.");
	}

	private connect({ wire }: Junction): void {
		const model = this.boxes.get(wire);
		if (model !== undefined) lightSwitch(model, wire === BELL_WIRE);
		if (wire !== BELL_WIRE) {
			const [who, line] = SURPRISES[wire as "red"];
			this.scene.say(who, line);
			return;
		}
		this.wired = true;
		this.scene.say("Rosa", "That's the bell. Ring it at the clock and see what he does.");
	}

	private tryBell(): void {
		this.tried.add("bell");
		if (this.bell !== undefined) ringBell(this.scene, this.bell);
		this.sendBruno(AT_THE_CLOCK);
		this.awayUntil = this.scene.now() + PREVIEW_SECONDS;
		this.scene.say(BRUNO, "Shift change? Already? Let me see that clock.");
	}

	private tryLift(): void {
		const { level, lift, scene } = this;
		this.tried.add("lift");
		lift?.raise(true);
		const way: ReadonlyArray<Spot> = [KEYS_SPOT, { x: -87, z: -71.5 }, { x: -62, z: -71.5 }, GARAGE_LOCK];
		if (level !== undefined) paintLine(scene, way, COLORS.amber, level, 0.5);
		scene.say("Rosa", "See that? From the booth straight back to my shutter, and nobody can see in.");
	}

	public goal(): Goal | undefined {
		if (!this.carded) return { at: CLOCK, label: "Time clock" };
		if (!this.tried.has("lift") && this.tried.has("bell")) return { at: LIFT_SWITCH, label: "Lift" };
		if (this.wired) return { at: CLOCK, label: "Bell" };
		return { at: LIFT_SWITCH, label: "Lift" };
	}

	public task(): string {
		if (!this.carded) return "Use Rosa's card at the time clock";
		if (this.tried.size() > 0) return "Try the other one, or keep the one you like";
		return this.wired ? "Ring the bell, or raise the lift" : "Follow the amber wire, or raise the lift";
	}
}
