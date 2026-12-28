/** The decoy: he goes where the noise is. Make some, then drive through the gap he leaves. */

import { saloon } from "server/jobs/drive/car";
import { NpcCar } from "server/jobs/drive/npcCar";
import { ROSA_NAME, TowJob } from "server/jobs/tow/yard";
import { Goal, Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { distance } from "shared/carry/carryRules";
import { EXTRA, isOut } from "shared/jobs/towLayout";
import {
	CATCHES,
	CHASE_SPEED,
	crashAt,
	DECOY_CARS,
	DECOY_REACH,
	DECOY_ROUTES,
	hears,
	Lane,
	LOOKS_FOR,
	LOSES_YOU,
	PATROL_POST,
	PATROL_SPEED,
	PatrolMood,
	planDecoy,
	ROLL_SPEED,
} from "shared/jobs/towRules";
import { Spot } from "shared/world/districtLayout";

const PATROL_NAME = "The night watchman";
const LANES: ReadonlyArray<Lane> = ["left", "right"];
const RUST = Color3.fromRGB(142, 86, 58);
const PATROL_BLUE = Color3.fromRGB(58, 84, 132);
const DOWN: Spot = { x: 0, z: -1 };
const ACROSS: Spot = { x: -1, z: 0 };
/** From post to post, so nobody squeezes past. */
const ACROSS_THE_GATE = new Vector3(5, 6, 21);
/** How often he makes up his mind while he follows somebody. */
const THINKS = 0.45;

export class DecoyJob extends TowJob {
	private readonly plan = planDecoy(this.scene.rng);
	private readonly wrecks = new Map<Lane, NpcCar>();
	private readonly rolled = new Set<Lane>();
	private patrol!: NpcCar;
	private mood: PatrolMood = "post";
	private thinksAt = 0;

	constructor(scene: Scene) {
		super(scene, [EXTRA.bankShut, EXTRA.sideShut, EXTRA.shutterShut]);
	}

	protected furnish(): void {
		const { scene, level } = this;
		for (const lane of LANES) {
			const wreck = new NpcCar(scene, level, saloon(RUST), DECOY_CARS[lane], DOWN);
			wreck.stand();
			this.wrecks.set(lane, wreck);
		}
		this.patrol = new NpcCar(scene, level, saloon(PATROL_BLUE), PATROL_POST, ACROSS, Color3.fromRGB(255, 176, 70));
		this.patrol.stand(ACROSS_THE_GATE);
	}

	public begin(): void {
		this.scene.say(
			ROSA_NAME,
			`He parks right across the gate, but he chases every noise. That wreck on the ${this.plan.first} has no handbrake to speak of.`,
		);
	}

	protected started(): void {
		this.scene.say(PATROL_NAME, "Evening. Nobody drives anything out of here tonight.");
	}

	private wreckNear(here: Spot): Lane | undefined {
		return LANES.find((lane) => !this.rolled.has(lane) && this.scene.near(here, DECOY_CARS[lane], DECOY_REACH));
	}

	private rolls(here: Spot): Chore | undefined {
		const lane = this.wreckNear(here);
		if (lane === undefined) return undefined;
		return { key: `roll ${lane}`, label: "Let the old wreck roll", seconds: 0, done: () => this.roll(lane) };
	}

	protected onFoot(here: Spot): Chore | undefined {
		return this.rolls(here);
	}

	protected atTheWheel(here: Spot): Chore | undefined {
		return math.abs(this.car.speed()) < 6 ? this.rolls(here) : undefined;
	}

	private roll(lane: Lane): void {
		if (this.rolled.has(lane)) return;
		this.rolled.add(lane);
		const { scene } = this;
		scene.say("The wreck", "Creeeak. Rattle. Rattle-rattle-rattle!");
		this.wrecks.get(lane)!.go(DECOY_ROUTES[lane], ROLL_SPEED, () => {
			scene.say("The wreck", "CRASH! ...and one hubcap, for a long time.");
		});
		if (this.mood === "chase") return;
		this.mood = "to noise";
		scene.say(PATROL_NAME, "Hey! HEY! Who's driving that thing?");
		const crash = crashAt(lane);
		this.go({ x: crash.x + (lane === "left" ? 8 : -8), z: crash.z + 6 }, PATROL_SPEED, () => {
			this.mood = "looking";
			scene.say(PATROL_NAME, "Nobody in it. How is there nobody in it?");
			this.later(LOOKS_FOR, () => {
				if (this.mood === "looking") this.goBack();
			});
		});
	}

	private goBack(): void {
		this.mood = "back";
		this.go(PATROL_POST, PATROL_SPEED, () => {
			this.mood = "post";
			// Never on top of a car that is just driving through.
			this.patrol.put(PATROL_POST, ACROSS);
			if (!this.scene.near(this.car.where(), PATROL_POST, 16)) this.patrol.stand(ACROSS_THE_GATE);
			// Out of old cars? They always bring in another.
			if (this.rolled.size() === LANES.size()) this.restock();
		});
	}

	private restock(): void {
		for (const lane of LANES) {
			const wreck = this.wrecks.get(lane)!;
			wreck.put(DECOY_CARS[lane], DOWN);
			wreck.stand();
		}
		this.rolled.clear();
		this.scene.say(PATROL_NAME, "And back where you belong, the pair of you.");
	}

	private go(to: Spot, speed: number, arrived?: () => void): void {
		this.patrol.go([this.patrol.where(), to], speed, arrived);
	}

	/** He follows whoever he heard, and gives up when they are too far. */
	private chase(): void {
		const you = this.car.where();
		const far = distance(this.patrol.where(), you);
		if (far > LOSES_YOU || !this.car.isDriven()) {
			this.scene.say(PATROL_NAME, "Lost him. I never saw a thing. Nobody did.");
			this.goBack();
			return;
		}
		if (far < CATCHES && math.abs(this.car.speed()) < 6) {
			this.scene.say(PATROL_NAME, "Engine off! ...Oh. One of Rosa's. Stay where I can see you.");
			this.goBack();
			return;
		}
		if (far >= CATCHES) this.go(you, CHASE_SPEED);
	}

	protected frame(): void {
		if (os.clock() < this.thinksAt) return;
		this.thinksAt = os.clock() + THINKS;
		if (this.done) return;
		if (this.mood === "chase") this.chase();
		else if (
			this.car.isDriven() &&
			hears(this.mood, distance(this.patrol.where(), this.car.where()), this.car.speed())
		) {
			this.mood = "chase";
			this.scene.say(PATROL_NAME, "I hear you! Stop right there!");
			this.chase();
		}
	}

	public pointed(recruit: Body, at: Spot): string | undefined {
		const lane = this.wreckNear(at);
		if (lane === undefined) return undefined;
		this.later(1.5, () => this.roll(lane));
		return `${recruit.setup.name} leans on the ${lane} wreck`;
	}

	protected cheer(): void {
		const line =
			this.mood === "chase"
				? "He's still behind you! Never mind, he brakes for me."
				: "He never even turned round! Pull up by the lights.";
		this.scene.say(ROSA_NAME, line);
	}

	protected driving(): string {
		if (this.mood === "chase") return "He heard you! The gate is open, outrun him";
		if (this.mood === "post") return "Let a wreck roll, and he'll go and look";
		return "The gate is free. Go!";
	}

	protected route(): Goal {
		if (this.mood === "post") {
			const lane = this.rolled.has(this.plan.first)
				? LANES.find((each) => !this.rolled.has(each))
				: this.plan.first;
			if (lane !== undefined) return { at: DECOY_CARS[lane], label: "Old wreck" };
		}
		if (isOut(this.car.where())) return { at: { x: 0, z: -170 }, label: "The road" };
		return { at: { x: 0, z: -131 }, label: "Main gate" };
	}
}
