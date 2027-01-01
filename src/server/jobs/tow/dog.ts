/** Duchess. She sleeps by her kennel, hears everybody who runs, and can be bought with a sandwich. */

import { Scene } from "server/jobs/scene";
import { mover } from "server/places/movers";
import { box } from "server/world/JobProps";
import { hasModel } from "server/world/Kit";
import { distance } from "shared/carry/carryRules";
import { ASLEEP, Dog, dogHears, DogMood, FRIEND, heed, RESTLESS, THROW_REACH } from "shared/jobs/tow";
import { CHAIN, DUCHESS } from "shared/places/towyard";
import { TOW_MOVERS, TowId } from "shared/places/towyardModels";
import { Spot } from "shared/world/districtLayout";

const COAT = Color3.fromRGB(126, 92, 62);
const DARK = Color3.fromRGB(62, 46, 38);
const COLLAR = Color3.fromRGB(176, 44, 40);
const BARK_EVERY = 0.7;
/** What the finished Duchess is made of. Her collar, ears and snout belong to what they sit on. */
const DRAWN: Readonly<Record<string, TowId>> = {
	Body: "tow/duchess body",
	Head: "tow/duchess head",
	Tail: "tow/duchess tail",
	Leg: "tow/duchess leg",
};
/** Curled up on her blanket. */
const BLANKET = new CFrame(0, 0.16, 0).mul(CFrame.Angles(0, math.rad(25), 0));
/** Each part of her: size, where it is when she stands, and when she lies down. */
const PARTS: ReadonlyArray<readonly [string, Vector3, Vector3, Vector3, Color3]> = [
	["Body", new Vector3(1.5, 1.5, 3.2), new Vector3(0, 2.1, 0), new Vector3(0, 0.8, 0), COAT],
	["Collar", new Vector3(1.3, 1.3, 0.35), new Vector3(0, 2.8, -1.6), new Vector3(0, 1, -1.7), COLLAR],
	["Head", new Vector3(1.3, 1.25, 1.4), new Vector3(0, 3.3, -2.1), new Vector3(0, 0.9, -2.4), COAT],
	["Snout", new Vector3(0.75, 0.6, 0.8), new Vector3(0, 3, -3.1), new Vector3(0, 0.6, -3.4), DARK],
	["Ear", new Vector3(0.3, 0.8, 0.5), new Vector3(0.7, 3.7, -1.9), new Vector3(0.75, 1, -2.2), DARK],
	["Ear", new Vector3(0.3, 0.8, 0.5), new Vector3(-0.7, 3.7, -1.9), new Vector3(-0.75, 1, -2.2), DARK],
	["Tail", new Vector3(0.35, 0.35, 1.5), new Vector3(0, 2.8, 2.1), new Vector3(0.5, 0.4, 2), DARK],
	["Leg", new Vector3(0.5, 1.5, 0.5), new Vector3(0.5, 0.75, -1.2), new Vector3(0.9, 0.3, -1.4), COAT],
	["Leg", new Vector3(0.5, 1.5, 0.5), new Vector3(-0.5, 0.75, -1.2), new Vector3(-0.9, 0.3, -1.4), COAT],
	["Leg", new Vector3(0.5, 1.5, 0.5), new Vector3(0.5, 0.75, 1.2), new Vector3(0.9, 0.3, 1), COAT],
	["Leg", new Vector3(0.5, 1.5, 0.5), new Vector3(-0.5, 0.75, 1.2), new Vector3(-0.9, 0.3, 1), COAT],
];

export interface Seen {
	readonly at: Spot;
	readonly pace: number;
}

export class Duchess {
	private readonly model = new Instance("Model");
	private readonly parts = new Array<PVInstance>();
	private readonly asleep: Model | undefined;
	private dog: Dog = ASLEEP;
	private drawn: DogMood | undefined;
	private faces: Spot = { x: 0, z: -1 };
	private barkedAt = 0;
	private gone = false;

	constructor(
		private readonly scene: Scene,
		private readonly level: Instance,
	) {
		if (scene.dangers.includes("dog")) this.dog = RESTLESS;
		this.model.Name = "Duchess";
		for (const [name, size, , , color] of PARTS) {
			const id = DRAWN[name];
			const made = id !== undefined ? mover(TOW_MOVERS, id, new CFrame(), this.model) : undefined;
			const part = made ?? box(name, size, new CFrame(), { color }, this.model);
			if (part.IsA("BasePart") && id === undefined && hasModel("tow/duchess body")) part.Transparency = 1;
			this.parts.push(part);
		}
		const bed = new CFrame(scene.place(DUCHESS)).mul(BLANKET);
		this.asleep = mover(TOW_MOVERS, "tow/duchess asleep", bed, level);
		this.model.Parent = level;
		this.draw();
	}

	public mood(): DogMood {
		return this.dog.mood;
	}

	/** Seconds of barking so far. */
	public barked(): number {
		return this.dog.mood === "barks" ? this.dog.barked : 0;
	}

	public isFriend(): boolean {
		return this.dog.mood === "friend";
	}

	public canBeFed(here: Spot): boolean {
		return !this.gone && !this.isFriend() && distance(here, DUCHESS) < THROW_REACH;
	}

	public feed(): void {
		this.dog = FRIEND;
		this.draw();
	}

	/** An engine right behind the fence wakes anybody. */
	public wake(): void {
		if (!this.isFriend()) this.dog = heed(this.dog, 99, 1);
		this.draw();
	}

	/** Off her chain and into somebody's car. */
	public leave(): void {
		this.gone = true;
		this.model.Parent = undefined;
		this.asleep?.Destroy();
	}

	public step(people: ReadonlyArray<Seen>, seconds: number): void {
		if (this.gone) return;
		let hears = 0;
		let nearest: Seen | undefined;
		for (const each of people) {
			const gap = distance(each.at, DUCHESS);
			hears = math.max(hears, dogHears(gap, each.pace));
			if (nearest === undefined || gap < distance(nearest.at, DUCHESS)) nearest = each;
		}
		const before = this.dog.mood;
		this.dog = heed(this.dog, hears, seconds);
		const now = os.clock();
		if (this.dog.mood !== "sleeps" && nearest !== undefined && distance(nearest.at, DUCHESS) > 1) {
			const gap = distance(nearest.at, DUCHESS);
			this.faces = { x: (nearest.at.x - DUCHESS.x) / gap, z: (nearest.at.z - DUCHESS.z) / gap };
		}
		if (this.dog.mood === "barks" && now - this.barkedAt > BARK_EVERY) {
			this.barkedAt = now;
			this.model.SetAttribute("Bark", this.scene.now());
		}
		if (before !== this.dog.mood || this.dog.mood !== "sleeps") this.draw();
	}

	private draw(): void {
		const { mood } = this.dog;
		const lies = mood === "sleeps";
		if (lies && this.drawn === mood) return;
		this.drawn = mood;
		if (this.asleep !== undefined) {
			// Either the one on the blanket, or the one who has got up. Never both.
			const [seen, unseen] = lies ? [this.asleep, this.model] : [this.model, this.asleep];
			unseen.Parent = undefined;
			seen.Parent = this.level;
			if (lies) return;
		}
		// A chain only goes so far, and she knows exactly how far.
		const lunges = mood === "barks" ? math.min(CHAIN * 0.3, 1 + this.dog.barked * 2) : 0;
		const at = { x: DUCHESS.x + this.faces.x * lunges, z: DUCHESS.z + this.faces.z * lunges };
		const ground = this.scene.place(at);
		const frame = CFrame.lookAt(ground, ground.add(new Vector3(this.faces.x, 0, this.faces.z)));
		const hop = mood === "barks" && os.clock() - this.barkedAt < 0.2 ? 0.5 : 0;
		PARTS.forEach(([name, , stands, rests], index) => {
			// Listening is lying down with the head up.
			const up = !lies && (mood !== "listens" || name === "Head" || name === "Ear" || name === "Snout");
			const low = mood === "listens" && up ? new Vector3(0, -1.5, 0) : new Vector3(0, up ? hop : 0, 0);
			const lying = this.asleep !== undefined && name === "Leg" && !up;
			const turned = lying ? CFrame.Angles(math.pi / 2, 0, 0) : new CFrame();
			this.parts[index].PivotTo(frame.mul(new CFrame((up ? stands : rests).add(low))).mul(turned));
		});
	}
}
