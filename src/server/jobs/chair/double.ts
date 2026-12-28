/** Body double: two sedans exactly alike. The empty one rolls past the watchers, and they follow the wrong car. */

import { saloon } from "server/jobs/drive/car";
import { NpcCar } from "server/jobs/drive/npcCar";
import { BOOKKEEPER, GarageJob } from "server/jobs/chair/garage";
import { Goal, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { distance } from "shared/carry/carryRules";
import { curbOf, DECKS, Ramp, RAMP_NAMES, RAMP_SHUT, RAMPS, TWIN_AT, WALL_Z, RAMP_GAP } from "shared/jobs/chairLayout";
import {
	HOP_REACH,
	HOP_SPEED,
	planDouble,
	TWIN_SPEED,
	twinRoute,
	WATCH_REACH,
	watchersAt,
} from "shared/jobs/chairRules";
import { Spot } from "shared/world/districtLayout";

const WATCHERS = "The watchers";
const GREY = Color3.fromRGB(120, 122, 128);
const TWIN_REACH = 9;
const FOLLOW_SPEED = 19;
const CHASE_SPEED = 28;
const PUZZLED = 5;
const THINKS = 0.45;

type Mood = "watching" | "following" | "puzzled" | "back" | "chasing";

export class DoubleJob extends GarageJob {
	private readonly plan = planDouble(this.scene.rng);
	private twin!: NpcCar;
	private watchers!: NpcCar;
	private mood: Mood = "watching";
	private twinSent = false;
	private outside = false;
	private spotted = false;
	private thinksAt = 0;

	constructor(scene: Scene) {
		super(scene);
	}

	protected furnish(): void {
		const { scene, level, plan } = this;
		this.landmarks([2, 2, 2], ["CLOCK", "ANCHOR", "ROSE"]);
		this.hide(plan.deck);
		this.twin = new NpcCar(scene, level, saloon(Color3.fromRGB(54, 78, 128)), TWIN_AT, { x: 1, z: 0 });
		this.watchers = new NpcCar(
			scene,
			level,
			saloon(GREY),
			watchersAt(plan.deck),
			{ x: 1, z: 0 },
			Color3.fromRGB(255, 90, 70),
		);
		this.twin.stand();
		this.watchers.stand();
		for (const ramp of RAMPS) this.showRamp(ramp, true);
	}

	public begin(): void {
		const sign = ["clock", "anchor", "rose"][this.plan.deck];
		this.scene.say(
			BOOKKEEPER,
			`I'm by the ${sign}, and so are they. Two of them, in a grey car, looking for a blue one.`,
		);
		this.scene.say("Mrs. Vega", "So I brought two blue ones, dear. One has nobody in it and no handbrake.");
	}

	protected started(): void {
		if (!this.twinSent) this.scene.say("Mrs. Vega", "Let the empty one go first. Then watch where they look.");
	}

	private sendTwin(): Chore | undefined {
		if (this.twinSent) return undefined;
		return { key: "twin", label: "Send the empty one rolling", seconds: 0, done: () => this.roll() };
	}

	protected onFoot(here: Spot): Chore | undefined {
		return this.scene.near(here, TWIN_AT, TWIN_REACH) ? this.sendTwin() : undefined;
	}

	protected atTheWheel(here: Spot): Chore | undefined {
		if (this.scene.near(here, TWIN_AT, TWIN_REACH + 4) && math.abs(this.car.speed()) < 6) return this.sendTwin();
		if (this.outside || this.aboard || !this.scene.near(here, curbOf(this.plan.deck), WATCH_REACH))
			return undefined;
		return { key: "flash", label: "Flash the headlights", seconds: 0, done: () => this.flash() };
	}

	private roll(): void {
		if (this.twinSent) return;
		this.twinSent = true;
		const { scene, plan } = this;
		scene.say("The empty sedan", "Creak. And off it goes, very dignified.");
		this.twin.go(twinRoute(TWIN_AT, plan.deck), TWIN_SPEED, () => {
			if (this.mood !== "following") return;
			this.mood = "puzzled";
			scene.say(WATCHERS, "Hands on the... there's nobody in here. There's NOBODY in here.");
			this.later(PUZZLED, () => {
				if (this.mood === "puzzled") this.goBack();
			});
		});
	}

	private goBack(): void {
		this.mood = "back";
		const post = watchersAt(this.plan.deck);
		const { x, z } = this.watchers.where();
		this.watchers.go([{ x, z }, { x: -68, z }, { x: -68, z: post.z }, post], FOLLOW_SPEED, () => {
			this.mood = "watching";
			// There is always another way to make them look.
			this.twinSent = false;
			this.twin.put(TWIN_AT, { x: 1, z: 0 });
			this.twin.stand();
			this.scene.say(WATCHERS, "We saw nothing. Agreed? Agreed.");
		});
	}

	private flash(): void {
		this.car.flash();
		this.outside = true;
		this.comesOut(this.plan.deck);
		if (this.mood === "watching" || this.mood === "back") this.spot();
		else this.scene.say(BOOKKEEPER, "They're gone! Here, along the curb!");
	}

	/** They look the right way at the wrong moment. One way out goes down. */
	private spot(): void {
		if (this.spotted) return;
		this.spotted = true;
		this.mood = "chasing";
		const shut = RAMPS.find((ramp) => ramp !== this.plan.open)!;
		this.later(1.2, () => this.shut(shut));
		this.scene.say(WATCHERS, `THAT'S him! Close ${RAMP_NAMES[shut]}!`);
	}

	private shut(ramp: Ramp): void {
		const { x0, x1 } = RAMP_GAP[ramp];
		if (this.scene.near(this.car.where(), { x: (x0 + x1) / 2, z: WALL_Z }, 14)) return;
		this.stand(RAMP_SHUT[ramp]);
		this.showRamp(ramp, false);
	}

	protected frame(): void {
		const { car, plan, scene } = this;
		if (
			this.mood === "watching" &&
			this.twinSent &&
			distance(this.twin.where(), this.watchers.where()) < WATCH_REACH
		) {
			this.mood = "following";
			scene.say(WATCHERS, "Blue sedan! After it!");
			const route = twinRoute(TWIN_AT, plan.deck);
			const { x, z } = this.watchers.where();
			this.watchers.go(
				[{ x, z }, ...route.filter((_, index) => index >= 3 && index < 5), { x: -66, z: route[5].z }],
				FOLLOW_SPEED,
			);
		}
		if (this.outside && !this.aboard && car.isDriven()) {
			const near = distance(car.where(), curbOf(plan.deck)) <= HOP_REACH;
			if (near && math.abs(car.speed()) <= HOP_SPEED) {
				this.board();
				scene.say(
					BOOKKEEPER,
					this.spotted
						? "They're right behind us! Look for the green lamp!"
						: "Quietly now. Any way out you like.",
				);
			}
		}
		if (os.clock() < this.thinksAt || this.done) return;
		this.thinksAt = os.clock() + THINKS;
		if (this.mood === "chasing" && car.isDriven() && distance(this.watchers.where(), car.where()) > 13) {
			this.watchers.go([this.watchers.where(), car.where()], CHASE_SPEED);
		}
	}

	public pointed(recruit: Body, at: Spot): string | undefined {
		if (this.twinSent || !this.scene.near(at, TWIN_AT, 14)) return undefined;
		this.later(1.5, () => this.roll());
		return `${recruit.setup.name} gives the empty one a push`;
	}

	protected driving(): string {
		if (this.aboard)
			return this.spotted ? "Take the way out with the green lamp" : "Out by the loop or the service exit";
		if (this.outside) return "Roll past the lit curb, slowly";
		if (!this.twinSent) return "Send the empty sedan past the watchers";
		return this.mood === "watching"
			? "Wait until they turn to follow it"
			: "They're gone. Flash your lights at the curb";
	}

	protected route(): Goal {
		if (this.aboard) {
			if (!this.spotted) return this.wayOut();
			const { x0, x1 } = RAMP_GAP[this.plan.open];
			return { at: { x: (x0 + x1) / 2, z: WALL_Z }, label: "Green lamp" };
		}
		if (!this.twinSent) return { at: TWIN_AT, label: "Empty sedan" };
		return { at: curbOf(DECKS[this.plan.deck]), label: "The curb" };
	}
}
