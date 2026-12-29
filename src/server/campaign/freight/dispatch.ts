/** Rewrite the dispatch: two switches, one empty trolley, and where it stops is the plan. */

import { ChapterScene, paintLine } from "server/campaign/chapterScene";
import { BOXCARS_LOOK, buildFreight, lightDock, OTIS, OTIS_JACKET } from "server/campaign/freight/otis";
import { Goal } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { box, buildLowLever, group, lightSwitch } from "server/world/JobProps";
import { buildSign } from "server/world/WorldBuilder";
import {
	DEPOT,
	EMPTY_DOCK,
	OTIS_ROUNDS,
	railTo,
	SIDINGS,
	Siding,
	sidingFor,
	SWITCH_LEVERS,
	trainFor,
} from "shared/campaign/freightYard";
import { Spot } from "shared/world/districtLayout";

const RAIL = Color3.fromRGB(150, 146, 140);
const LIT = Color3.fromRGB(246, 178, 50);
const DECK = Color3.fromRGB(206, 160, 52);
const SPEED = 20;
const MIDDLE_CAR = 2;
const NAMES: Record<Siding, string> = { wash: "WASH", lamp: "LAMP", bridge: "BRIDGE" };
const OPERATOR = "Crane operator";

export class DispatchScene extends ChapterScene {
	public readonly start: Spot = { x: 70, z: -168 };
	public readonly facing: Spot = { x: -1, z: 0 };
	private readonly turned = [true, this.scene.rng.nextInteger(0, 1) === 0];
	private readonly levers = new Array<Model>();
	private lamps: ReadonlyArray<Part> = [];
	private boxcars: Array<Part> = [];
	private lit: Array<Part> = [];
	private trolley: Model | undefined;
	private parked: Siding | undefined;
	private rolling = false;

	public build(): Instance {
		const level = this.buildStreets([]);
		const { scene } = this;
		this.boxcars = this.solid(trainFor(false), level);
		for (const part of this.boxcars) part.Color = BOXCARS_LOOK;
		this.lamps = buildFreight(scene, level);
		for (const siding of ["wash", "lamp", "bridge"] as const) {
			paintLine(scene, railTo(siding), RAIL, level, 0.5);
			const { x, z } = SIDINGS[siding];
			buildSign(
				NAMES[siding],
				scene.place({ x, z: siding === "bridge" ? z + 4 : z }, 13),
				new Vector3(0, 0, -1),
				8,
				level,
			);
		}
		SWITCH_LEVERS.forEach((at, i) => this.levers.push(buildLowLever(`SWITCH ${i + 1}`, scene.place(at), level)));
		const at = scene.place(DEPOT);
		this.trolley = group(
			"Trolley",
			[
				box("TrolleyDeck", new Vector3(6, 0.8, 12), at.add(new Vector3(0, 1.4, 0)), { color: DECK }),
				box("TrolleyWheels", new Vector3(5, 1, 9), at.add(new Vector3(0, 0.6, 0)), {
					color: Color3.fromRGB(48, 48, 54),
				}),
			],
			level,
		);
		this.trolley.PrimaryPart = undefined;
		this.trolley.WorldPivot = new CFrame(at);
		this.showWay();
		return level;
	}

	public begin(): void {
		const [from, to] = OTIS_ROUNDS;
		this.scene.keepCalm();
		this.scene.hire([{ name: OTIS, weapon: "fists", at: { ...from, y: 0 }, walksTo: to, jacket: OTIS_JACKET }]);
		this.scene.say(OPERATOR, "Here's the switch key. The gold line is where she'll go. Right now that's the wash.");
	}

	private showWay(): void {
		for (const part of this.lit) part.Destroy();
		if (this.level !== undefined) {
			this.lit = paintLine(this.scene, railTo(sidingFor(this.turned)), LIT, this.level, 1);
		}
		this.levers.forEach((lever, i) => lightSwitch(lever, this.turned[i]));
	}

	public choreFor(_boss: Body, here: Spot): Chore | undefined {
		if (this.isDone() || this.rolling) return undefined;
		const { parked } = this;
		if (parked !== undefined && this.near(here, SIDINGS[parked], 9)) {
			return {
				key: `keep ${parked}`,
				label: "Leave it here",
				seconds: 0.5,
				done: () => this.finish({ tactic: parked }),
			};
		}
		if (this.near(here, DEPOT, 9)) {
			if (parked === undefined)
				return { key: "send", label: "Send the trolley", seconds: 0.5, done: () => this.send() };
			return { key: "back", label: "Call it back", seconds: 0.5, done: () => this.callBack() };
		}
		const lever = SWITCH_LEVERS.findIndex((at) => this.near(here, at));
		if (lever < 0) return undefined;
		const done = () => {
			this.turned[lever] = !this.turned[lever];
			if (this.parked === undefined) this.showWay();
		};
		return { key: `switch ${lever} ${this.turned[lever]}`, label: "Throw the switch", seconds: 0.4, done };
	}

	private roll(route: ReadonlyArray<Spot>, arrived: () => void): void {
		if (this.trolley === undefined) return;
		this.rolling = true;
		const points = route.map(({ x, z }) => new Vector3(x, 0, z));
		this.scene.send(this.trolley, points, SPEED, {
			arrived: () => {
				this.rolling = false;
				arrived();
			},
		});
	}

	private send(): void {
		const siding = sidingFor(this.turned);
		if (siding === "bridge") this.clearCar(true);
		this.roll(railTo(siding), () => this.arrive(siding));
	}

	private arrive(siding: Siding): void {
		const { scene } = this;
		if (siding === "wash") {
			scene.say(OPERATOR, "Nice and clean. Wrong siding, though! Here she comes back.");
			this.roll(this.reversed("wash"), () => {});
			return;
		}
		this.parked = siding;
		if (siding === "bridge") {
			scene.say(OPERATOR, "Straight through the train! That saves you the walk round.");
			return;
		}
		lightDock(this.lamps, "empty");
		scene.say(OTIS, "Dock one? There's nothing for dock one! I'd better go and see.");
		this.sendOtis(EMPTY_DOCK);
	}

	private callBack(): void {
		const siding = this.parked;
		if (siding === undefined) return;
		this.parked = undefined;
		if (siding === "lamp") {
			lightDock(this.lamps, undefined);
			this.sendOtis(OTIS_ROUNDS[0]);
		}
		this.roll(this.reversed(siding), () => {
			if (siding === "bridge") this.clearCar(false);
			this.showWay();
		});
	}

	private reversed(siding: Siding): Array<Spot> {
		const out = new Array<Spot>();
		for (const spot of railTo(siding)) out.unshift(spot);
		return out;
	}

	private clearCar(away: boolean): void {
		const car = this.boxcars[MIDDLE_CAR];
		if (car === undefined) return;
		car.CanCollide = !away;
		car.CanQuery = !away;
		car.Transparency = away ? 1 : 0;
	}

	private sendOtis(to: Spot): void {
		for (const id of this.scene.rivals) this.scene.on.crew.goHold(id, this.scene.world(to));
	}

	public goal(): Goal | undefined {
		if (this.parked !== undefined) return { at: SIDINGS[this.parked], label: "Trolley" };
		if (sidingFor(this.turned) === "wash") return { at: SWITCH_LEVERS[0], label: "Switch 1" };
		return { at: DEPOT, label: "Trolley" };
	}

	public task(): string {
		if (this.parked !== undefined) return "Leave it here, or call it back from the depot";
		return "Set the switches, then send the trolley";
	}
}
