/** One case of The Double Cross: where it is, who has it, and how high it lies. */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { box } from "server/world/JobProps";
import { LootItem } from "shared/carry/carryRules";
import { CAR_LOAD, OFF_THE_GROUND, upperFloor } from "shared/jobs/crossLayout";
import { CaseAt } from "shared/jobs/crossRules";
import { LootAttribute } from "shared/tags";
import { Post, Spot } from "shared/world/districtLayout";

/** Nobody is on a team with this name, so nobody can take it. */
const LOCKED = "locked";
export const AMBER = Color3.fromRGB(255, 170, 48);
export const TEAL = Color3.fromRGB(58, 206, 192);
export const CASE_SIZE = new Vector3(2.4, 1.8, 1.6);

export class Goods {
	/** Nobody can pick it up, although it lies there. */
	public locked = false;
	/** The other crew had their hands on it, so they want it back. */
	public hot = false;
	/** Since when it has been lying about, by server time. */
	public freeSince = 0;
	private id: number | undefined;
	private part: BasePart | undefined;
	private home: Post = { x: 0, y: 0, z: 0 };
	/** Where it was last laid down on purpose. */
	private laid: Post = this.home;
	private elsewhere: "nowhere" | "ours" | "trunk" = "nowhere";
	/** How high the feet were of whoever carried it last. */
	private feet = 0;
	private wasFree = false;

	constructor(
		private readonly scene: Scene,
		public readonly title: string,
		private readonly color: Color3,
		/** A second one strapped on top. */
		private readonly twin?: Color3,
	) {}

	/** Leave it here. This is also where it goes back to when someone is knocked down with it. */
	public put(home: Post): void {
		this.remove();
		this.home = home;
		this.laid = home;
		this.elsewhere = "nowhere";
		this.feet = 0;
		this.id = this.scene.putCase(home, CAR_LOAD, this.title);
		this.freeSince = this.scene.now();
		this.part = this.scene.on.carry.folder
			.GetChildren()
			.find((each): each is BasePart => each.IsA("BasePart") && each.GetAttribute(LootAttribute.Id) === this.id);
		const { part } = this;
		if (part === undefined) return;
		part.Color = this.color;
		const light = new Instance("PointLight");
		light.Color = this.color;
		light.Range = 12;
		light.Brightness = 1.3;
		light.Shadows = false;
		light.Parent = part;
		if (this.twin !== undefined) this.strapOn(part, this.twin);
		this.step();
	}

	private strapOn(part: BasePart, color: Color3): void {
		const top = box("Twin", CASE_SIZE, part.CFrame.mul(new CFrame(0, CASE_SIZE.Y, 0)), {
			color,
			material: Enum.Material.Leather,
		});
		top.Massless = true;
		const weld = new Instance("WeldConstraint");
		weld.Part0 = part;
		weld.Part1 = top;
		weld.Parent = top;
		top.Anchored = false;
		top.Parent = part;
	}

	/** Set it down exactly here, out of whoever's hands it is in. It still belongs where it came from. */
	public lay(at: Post): void {
		const { carry } = this.scene.on;
		const carrier = this.carrier();
		if (carrier !== undefined) carry.forceDrop(carrier);
		const item = this.item();
		if (item === undefined) return;
		// Only something that was loaded can be set down elsewhere.
		item.state = "delivered";
		carry.unload(item.id, this.scene.world(at));
		// Not dropped but put, so nobody tidies it up.
		item.state = "home";
		this.laid = at;
		this.freeSince = this.scene.now();
		this.step();
	}

	private item(): LootItem | undefined {
		return this.id !== undefined ? this.scene.on.carry.board.get(this.id) : undefined;
	}

	public is(itemId: number): boolean {
		return this.id === itemId;
	}

	public carrier(): Body | undefined {
		const id = this.item()?.carrier;
		return id !== undefined ? this.scene.on.fighters.get(id) : undefined;
	}

	public isFree(): boolean {
		const state = this.item()?.state;
		return state === "home" || state === "dropped";
	}

	public where(): CaseAt {
		if (this.elsewhere !== "nowhere") return this.elsewhere;
		const carrier = this.carrier();
		if (carrier !== undefined) return this.scene.rivals.includes(carrier.setup.id) ? "them" : "us";
		return this.isFree() ? "free" : "away";
	}

	/** In this place's own studs. */
	public spot(): Spot | undefined {
		const carrier = this.carrier();
		if (carrier !== undefined) return this.scene.spotOf(carrier);
		const item = this.item();
		if (item === undefined || !this.isFree()) return undefined;
		const { originX, originZ } = this.scene.placement;
		return { x: item.position.x - originX, z: item.position.z - originZ };
	}

	public liesAt(at: Spot): boolean {
		const spot = this.isFree() ? this.spot() : undefined;
		return spot !== undefined && this.scene.near(spot, at, 0.5);
	}

	/** On the gallery or the ramp, where the other crew never goes. */
	public isUpstairs(): boolean {
		return this.isFree() && this.height() > OFF_THE_GROUND + 0.5;
	}

	private height(): number {
		const item = this.item();
		if (item === undefined) return 0;
		if (item.state === "home") {
			const { x, z } = this.scene.world(this.home);
			const atHome = math.abs(item.position.x - x) + math.abs(item.position.z - z) < 0.1;
			return (atHome ? this.home : this.laid).y;
		}
		const spot = this.spot();
		return this.feet > 1 && spot !== undefined ? upperFloor(spot) : 0;
	}

	/** Into these hands, from a little further away than people usually reach. */
	public give(to: Body): boolean {
		const item = this.item();
		if (item === undefined || !this.isFree()) return false;
		const from = item.position;
		item.position = this.scene.on.fighters.pointOf(to);
		item.team = to.setup.team;
		if (this.scene.rivals.includes(to.setup.id)) this.hot = true;
		this.scene.on.carry.takeChore(to, item.id)?.done();
		if (item.carrier === to.setup.id) return true;
		item.position = from;
		return false;
	}

	/** Off the floor and out of everyone's hands. */
	public remove(): void {
		if (this.id !== undefined) this.scene.takeBack(this.id);
		this.id = undefined;
		this.part = undefined;
	}

	public load(car: "ours" | "trunk"): void {
		if (car === "trunk") this.remove();
		this.elsewhere = car;
	}

	/** `falling` is true while its carrier is on the lift: from there it drops to the ground. */
	public step(falling = false): void {
		const item = this.item();
		if (item === undefined) return;
		item.team = this.locked ? LOCKED : this.scene.family.team;
		const carrier = this.carrier();
		if (carrier !== undefined) this.feet = falling ? 0 : carrier.root.Position.Y - 3;
		const free = this.isFree();
		if (free && !this.wasFree) this.freeSince = this.scene.now();
		this.wasFree = free;
		const { part } = this;
		if (part === undefined || !free) return;
		const middle = this.height() + part.Size.Y / 2;
		if (math.abs(part.Position.Y - middle) > 0.05) {
			part.CFrame = new CFrame(part.Position.X, middle, part.Position.Z);
		}
	}
}
