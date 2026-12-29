/**
 * Payroll Run, first run: the case rides an overhead belt. Send it over the
 * sentries' heads to the dock by the car, or bring it down early in the yard
 * and cross behind a moving freight cart.
 */

import { FactoryJob } from "server/jobs/factory";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { buildBelt, buildCart, buildCrate, buildSwitch, lightSwitch } from "server/world/JobProps";
import { Spot } from "shared/world/districtLayout";
import {
	BELT_FORK,
	BELT_HEIGHT,
	BELT_SPEED,
	BELT_START,
	branch,
	BRANCH_SPEED,
	CART_ROUTE,
	CART_SIZE,
	CART_SPEED,
	Ending,
	HEAD_START,
	LANDINGS,
	LATE_SENTRY,
	LINE_SENTRIES,
	SWITCHES,
} from "shared/jobs/lineLayout";

const ENDINGS: ReadonlyArray<Ending> = ["dock", "yard", "bin"];
const LABELS = { dock: "Send it to the dock", yard: "Bring it down early" };

export class LineJob extends FactoryJob {
	public readonly crewFetches = true;
	/** Towards the switches and the belt. */
	public readonly facing: Spot = { x: 0, z: -1 };
	private choice: Ending = "bin";
	private parcel: BasePart | undefined;
	private decided = false;
	private landed = false;
	private readonly switches = new Map<Ending, Model>();
	private cart: Part | undefined;

	protected furnish(level: Instance): void {
		const { scene } = this;
		const at = (point: Vector3) => scene.place({ x: point.X, z: point.Z }, point.Y);
		buildBelt([BELT_START, BELT_FORK].map(at), level);
		for (const ending of ENDINGS) buildBelt(branch(ending).map(at), level);
		this.switches.set("dock", buildSwitch("DOCK", scene.place(SWITCHES.dock), level));
		this.switches.set("yard", buildSwitch("YARD", scene.place(SWITCHES.yard), level));
		this.cart = buildCart(CART_SIZE, scene.place(CART_ROUTE[0], CART_SIZE.Y / 2), level);
	}

	public begin(): void {
		const { scene } = this;
		if (scene.tutorial) scene.keepCalm();
		const names = ["Watchman", "Foreman"];
		scene.hire(
			LINE_SENTRIES.map((at, i) => ({
				name: names[i],
				weapon: i === 0 ? ("fists" as const) : ("bat" as const),
				at,
			})),
		);
		if (!scene.easy) scene.hire([{ name: "Driver", weapon: "crowbar", at: LATE_SENTRY }]);
		const height = CART_SIZE.Y / 2;
		const [from, to] = CART_ROUTE;
		scene.send(this.cart!, [new Vector3(from.x, height, from.z), new Vector3(to.x, height, to.z)], CART_SPEED, {
			shuttle: true,
		});
		scene.say(
			"Dee, night foreman",
			"It's on the belt. Two switches by the wall. Pick one before it gets to the fork.",
		);
		task.delay(HEAD_START, () => this.sendParcel());
	}

	private sendParcel(): void {
		if (this.level?.Parent === undefined) return;
		this.parcel = buildCrate(this.scene.place({ x: BELT_START.X, z: BELT_START.Z }, BELT_HEIGHT), this.level);
		this.scene.send(this.parcel, [BELT_START, BELT_FORK], BELT_SPEED, { arrived: () => this.takeFork() });
	}

	private takeFork(): void {
		const { scene, choice } = this;
		this.decided = true;
		scene.send(this.parcel!, branch(choice), BRANCH_SPEED, { arrived: () => this.land() });
		if (choice === "dock") {
			scene.say("Watchman", "Hey! That's going over the wall!");
			// In the first lesson they stay put until somebody gives an order.
			if (!scene.isCalm()) scene.alert(LANDINGS.dock);
		} else if (choice === "bin")
			scene.say("Dee, night foreman", "Too late. It's in the bin by the truck, inside the yard.");
	}

	private land(): void {
		this.parcel?.Destroy();
		this.parcel = undefined;
		this.landed = true;
		if (this.scene.tutorial) this.scene.wakeUp();
		this.scene.putCase(LANDINGS[this.choice], this.exit());
	}

	public choreFor(boss: Body, here: Spot): Chore | undefined {
		for (const ending of ["dock", "yard"] as const) {
			if (this.decided || this.choice === ending || !this.scene.near(here, SWITCHES[ending], 6)) continue;
			return { key: `switch ${ending}`, label: LABELS[ending], seconds: 0.5, done: () => this.choose(ending) };
		}
		return super.choreFor(boss, here);
	}

	private choose(ending: Ending): void {
		if (this.decided) return;
		this.choice = ending;
		// The first thing anybody does here starts the patrol, an order or a switch.
		if (this.scene.tutorial) this.scene.wakeUp();
		for (const [each, model] of this.switches) lightSwitch(model, each === ending);
	}

	public goal(): Goal | undefined {
		if (this.landed) return undefined;
		if (this.choice !== "bin" || this.decided) return { at: LANDINGS[this.choice], label: "It lands here" };
		return { at: SWITCHES.dock, label: "Switch" };
	}

	public arriving(): Spot | undefined {
		return this.decided && !this.landed ? LANDINGS[this.choice] : undefined;
	}

	public units(): number {
		return this.loaded.size() > 0 ? 1 : 0;
	}

	public task(): string {
		if (this.loaded.size() > 0) return "Get to the car and drive off";
		if (this.landed) return "Get the case to the car";
		if (this.choice === "bin" && !this.decided) return "Throw a switch: the dock, or the yard";
		if (this.choice === "dock") return "Be at the dock when it lands";
		return this.choice === "yard" ? "Go in by the gate and catch it" : "It's in the bin by the truck";
	}
}
