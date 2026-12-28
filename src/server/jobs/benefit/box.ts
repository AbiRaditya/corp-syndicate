/** The cashbox: where it is, who has it, and how it gets anywhere without being carried. */

import { Scene } from "server/jobs/scene";
import { Body } from "server/services/FighterService";
import { CASHIER, PEDESTAL_TOP } from "shared/jobs/benefitLayout";
import { Holder } from "shared/jobs/benefitRules";
import { LootItem } from "shared/carry/carryRules";
import { LootAttribute } from "shared/tags";
import { Spot } from "shared/world/districtLayout";

const GOLD = Color3.fromRGB(244, 186, 58);
const GLOW = Color3.fromRGB(255, 206, 110);
export const BOX_SIZE = new Vector3(2.4, 1.8, 1.6);
export const BOX_COLOR = GOLD;

export class CashBox {
	private id: number | undefined;
	private part: BasePart | undefined;
	private flying = false;
	private paid = false;

	constructor(private readonly scene: Scene) {}

	/** Leave it on a stand. That is also where it goes back to when someone loses it. */
	public put(home: Spot, at: Spot = home): void {
		const { scene } = this;
		const { carry } = scene.on;
		this.flying = false;
		this.id = scene.putCase(home, CASHIER, "the cashbox");
		if (at !== home) {
			// Only something that was loaded can be set down elsewhere.
			this.item()!.state = "delivered";
			carry.unload(this.id, scene.world(at));
		}
		this.part = carry.folder
			.GetChildren()
			.find((each): each is BasePart => each.IsA("BasePart") && each.GetAttribute(LootAttribute.Id) === this.id);
		if (this.part === undefined) return;
		this.part.Color = GOLD;
		this.part.Material = Enum.Material.Metal;
		const light = new Instance("PointLight");
		light.Color = GLOW;
		light.Range = 13;
		light.Brightness = 1.4;
		light.Shadows = false;
		light.Parent = this.part;
	}

	private item(): LootItem | undefined {
		return this.id !== undefined ? this.scene.on.carry.board.get(this.id) : undefined;
	}

	public carrier(): Body | undefined {
		const id = this.item()?.carrier;
		return id !== undefined ? this.scene.on.fighters.get(id) : undefined;
	}

	public isRival(body: Body): boolean {
		return this.scene.rivals.includes(body.setup.id);
	}

	public holder(): Holder {
		if (this.paid) return "cashier";
		if (this.flying) return "flying";
		const carrier = this.carrier();
		if (carrier === undefined) return "nobody";
		return this.isRival(carrier) ? "them" : "us";
	}

	/** Where it is, in this place's own studs. */
	public spot(): Spot | undefined {
		const carrier = this.carrier();
		if (carrier !== undefined) return this.scene.spotOf(carrier);
		const item = this.item();
		if (item === undefined || item.state === "delivered") return undefined;
		const { originX, originZ } = this.scene.placement;
		return { x: item.position.x - originX, z: item.position.z - originZ };
	}

	public isFree(): boolean {
		const state = this.item()?.state;
		return state === "home" || state === "dropped";
	}

	/** A rival picks it up. Our own side does that through the button or an order. */
	public give(rival: Body): boolean {
		const item = this.item();
		if (item === undefined || !this.isFree()) return false;
		const ours = item.team;
		item.team = rival.setup.team;
		this.scene.on.carry.takeChore(rival, item.id)?.done();
		item.team = ours;
		return item.carrier === rival.setup.id;
	}

	/** For the Boss, from a little further away than people usually reach. */
	public grab(boss: Body): void {
		const item = this.item();
		if (item === undefined || !this.isFree()) return;
		const from = item.position;
		item.position = this.scene.on.fighters.pointOf(boss);
		const chore = this.scene.on.carry.takeChore(boss, item.id);
		if (chore !== undefined) chore.done();
		else item.position = from;
	}

	/** Out of someone's hands and off the floor, to be sent somewhere. */
	public launch(): void {
		if (this.id === undefined) return;
		this.scene.takeBack(this.id);
		this.id = undefined;
		this.part = undefined;
		this.flying = true;
	}

	public pay(): void {
		this.flying = false;
		this.paid = true;
	}

	/** On its stand it sits up high, where everyone can see it. */
	public step(): void {
		const { part } = this;
		if (part === undefined || this.item()?.state !== "home") return;
		const height = PEDESTAL_TOP + BOX_SIZE.Y / 2;
		if (math.abs(part.Position.Y - height) > 0.1) {
			part.CFrame = new CFrame(part.Position.X, height, part.Position.Z);
		}
	}
}
