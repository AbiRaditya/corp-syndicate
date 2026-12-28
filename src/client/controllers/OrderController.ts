/** Pick a recruit, point at something, confirm. */

import { bind } from "client/input";
import { CombatController } from "client/controllers/CombatController";
import { Hud } from "client/ui/Hud";
import { alliesOf, FighterView, flat, lookAlong, myLoot } from "client/world";
import { describeOrder, orderFromPoint } from "shared/crew/orders";
import { RemoteName, waitForRemote } from "shared/remotes";

const UserInputService = game.GetService("UserInputService");
const Workspace = game.GetService("Workspace");
const COLORS = [Color3.fromRGB(255, 240, 214), Color3.fromRGB(236, 160, 60)];

function createMarker(color: Color3): Part {
	const marker = new Instance("Part");
	marker.Name = "OrderMarker";
	marker.Shape = Enum.PartType.Cylinder;
	marker.Size = new Vector3(0.2, 4, 4);
	marker.Color = color;
	marker.Material = Enum.Material.Neon;
	marker.Transparency = 0.35;
	marker.Anchored = true;
	marker.CanCollide = false;
	marker.CanQuery = false;
	marker.CanTouch = false;
	marker.CastShadow = false;
	return marker;
}

function placeMarker(marker: Part, x: number, y: number, z: number): void {
	marker.CFrame = new CFrame(x, y, z).mul(CFrame.Angles(0, 0, math.rad(90)));
	marker.Parent = Workspace;
}

export class OrderController {
	private selected = 0;
	private fighters: ReadonlyArray<FighterView> = [];
	private readonly orderRemote = waitForRemote(RemoteName.Order);
	private readonly regroupRemote = waitForRemote(RemoteName.Regroup);
	private readonly markers = COLORS.map(createMarker);
	private readonly preview = createMarker(Color3.fromRGB(236, 182, 44));

	constructor(
		private readonly hud: Hud,
		private readonly combat: CombatController,
	) {
		[Enum.KeyCode.One, Enum.KeyCode.Two].forEach((key, index) => {
			bind({ name: `Crew${index + 1}`, key, button: hud.portraits[index].button }, () => this.select(index + 1));
		});
		bind({ name: "Regroup", key: Enum.KeyCode.G, button: hud.regroup }, () => {
			this.close();
			this.regroupRemote.FireServer(0);
		});
		// On a phone, tapping the street itself is quicker than aiming the centre dot.
		UserInputService.TouchTapInWorld.Connect((position, handled) => {
			if (!handled && this.selected !== 0) this.confirm(position);
		});
	}

	public refresh(fighters: ReadonlyArray<FighterView>): void {
		this.fighters = fighters;
		for (const slot of [1, 2]) {
			const recruit = this.recruit(slot);
			this.hud.setCrew(
				slot,
				recruit && {
					name: recruit.name,
					health: recruit.health,
					weapon: recruit.weapon,
					status: recruit.sittingOut ? "Safe, sitting out" : recruit.down ? "Down" : recruit.status,
					problem: recruit.problem,
					selected: this.selected === slot,
					out: recruit.down || recruit.sittingOut,
				},
			);
			const marker = this.markers[slot - 1];
			const order = recruit?.order;
			if (order === undefined || recruit!.down || recruit!.sittingOut) marker.Parent = undefined;
			else placeMarker(marker, order.x, 0.2, order.z);
		}
		if (this.selected !== 0 && !this.canOrder(this.selected)) this.close();
		this.showPreview();
	}

	/** First press selects. Pressing the same recruit again cancels, and calls them back. */
	private select(slot: number): void {
		if (this.selected === slot) {
			this.close();
			this.regroupRemote.FireServer(slot);
			return;
		}
		if (!this.canOrder(slot)) return;
		this.selected = slot;
		this.combat.onConfirm = () => this.confirm(this.combat.pointer());
		this.showPreview();
	}

	private close(): void {
		this.selected = 0;
		this.combat.onConfirm = undefined;
		this.preview.Parent = undefined;
		this.hud.setHint(undefined);
	}

	private confirm(screen: Vector2): void {
		if (this.selected === 0) return;
		this.orderRemote.FireServer(this.selected, this.target(screen));
		this.close();
	}

	private recruit(slot: number): FighterView | undefined {
		return this.fighters.find((each) => each.mine && each.slot === slot);
	}

	private canOrder(slot: number): boolean {
		const recruit = this.recruit(slot);
		return recruit !== undefined && !recruit.down && !recruit.sittingOut;
	}

	private target(screen: Vector2): Vector3 {
		const me = this.recruit(0);
		const seen = lookAlong(screen, me?.model !== undefined ? [me.model] : []);
		// Pointing at a person means the person, not the spot on their jacket.
		for (const each of this.fighters) {
			if (each.model !== undefined && each.root !== undefined && seen.part?.IsDescendantOf(each.model)) {
				return each.root.Position;
			}
		}
		return seen.position;
	}

	private showPreview(): void {
		const recruit = this.selected !== 0 ? this.recruit(this.selected) : undefined;
		if (recruit === undefined) return;
		const at = this.target(this.combat.pointer());
		const loot = myLoot();
		const allies = alliesOf(this.fighters);
		const order = orderFromPoint(recruit.id, flat(at), loot, allies);
		const holdingLoot = recruit.holding === "cash" || recruit.holding === "crate";
		this.hud.setHint(`${recruit.name}: ${describeOrder(order, loot, allies, holdingLoot)}`);
		placeMarker(this.preview, at.X, 0.25, at.Z);
	}
}
