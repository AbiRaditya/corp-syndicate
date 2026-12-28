/** Puts the carry rules into the world: loot parts, people, and who holds them. */

import { Body, FighterService } from "server/services/FighterService";
import { ActionResult, LootBoard, LootItem, LootKind, LootSetup } from "shared/carry/carryRules";
import { FighterAttribute, LootAttribute, LOOT_TAG } from "shared/tags";
import { LOOT_SPOTS, VAN_DROP } from "shared/world/districtLayout";
import { PLACEMENTS, toWorld } from "shared/world/worldMap";

const CollectionService = game.GetService("CollectionService");
const Workspace = game.GetService("Workspace");

const SIZES: Record<LootKind, Vector3> = { cash: new Vector3(2.4, 1.8, 1.6), crate: new Vector3(3, 3, 3) };
const COLORS: Record<LootKind, Color3> = { cash: Color3.fromRGB(58, 130, 74), crate: Color3.fromRGB(176, 124, 66) };
/** Where a carried item sits, relative to the carrier. */
const HOLD: Record<LootKind, CFrame> = { cash: new CFrame(1.6, -0.4, -0.6), crate: new CFrame(0, 0.2, -2.6) };

export class CarryService {
	public readonly board: LootBoard;
	public readonly folder: Folder;
	private readonly parts = new Map<number, Part>();
	private nextPersonId = 1000;

	constructor(private readonly fighters: FighterService) {
		const setups = new Array<LootSetup>();
		PLACEMENTS.forEach((placement, district) => {
			for (const spot of LOOT_SPOTS) {
				setups.push({
					id: setups.size() + 1,
					district,
					kind: spot.kind,
					home: toWorld(placement, spot),
					van: toWorld(placement, VAN_DROP),
				});
			}
		});
		this.board = new LootBoard(setups);
		this.folder = new Instance("Folder");
		this.folder.Name = "Loot";
		for (const item of this.board.all()) {
			const kind = item.kind as LootKind;
			const part = new Instance("Part");
			part.Name = kind;
			part.Size = SIZES[kind];
			part.Color = COLORS[kind];
			part.Material = kind === "cash" ? Enum.Material.Fabric : Enum.Material.WoodPlanks;
			part.CanCollide = false;
			part.Massless = true;
			part.SetAttribute(LootAttribute.Id, item.id);
			part.SetAttribute(LootAttribute.District, item.district);
			part.SetAttribute(LootAttribute.Kind, kind);
			this.parts.set(item.id, part);
			this.show(item);
			part.Parent = this.folder;
			CollectionService.AddTag(part, LOOT_TAG);
		}
		this.folder.Parent = Workspace;
		fighters.isHolding = (id) => this.board.carriedBy(id) !== undefined;
	}

	/** The action button. The client sends no target; the server works it out. */
	public act(body: Body): void {
		if (!this.canUseHands(body)) return;
		this.followPeople();
		this.apply(body, this.board.act(body.setup.id, this.fighters.pointOf(body), body.setup.team));
	}

	public take(body: Body, itemId: number): boolean {
		if (!this.canUseHands(body)) return false;
		this.followPeople();
		const result = this.board.take(body.setup.id, itemId, this.fighters.pointOf(body), body.setup.team);
		this.apply(body, result);
		return result.item !== undefined;
	}

	public deliver(body: Body): void {
		if (this.canUseHands(body)) this.apply(body, this.board.deliver(body.setup.id, this.fighters.pointOf(body)));
	}

	/** A shove, a knockdown, an order or leaving: whatever is held falls here. */
	public forceDrop(body: Body): boolean {
		const item = this.board.release(body.setup.id, this.fighters.pointOf(body));
		if (item === undefined) return false;
		this.show(item);
		this.describeHands(body);
		return true;
	}

	/** A downed crew member can now be lifted by their own side. */
	public addPerson(body: Body): void {
		this.board.add({
			id: this.nextPersonId++,
			district: body.setup.district,
			kind: "person",
			home: this.fighters.pointOf(body),
			van: toWorld(PLACEMENTS[body.setup.district], VAN_DROP),
			team: body.setup.team,
			fighterId: body.setup.id,
		});
	}

	public personItem(fighterId: string): LootItem | undefined {
		return this.board.all().find((item) => item.fighterId === fighterId);
	}

	public removePerson(fighterId: string): void {
		const item = this.personItem(fighterId);
		if (item === undefined) return;
		const carrier = item.carrier !== undefined ? this.fighters.get(item.carrier) : undefined;
		this.board.remove(item.id);
		this.fighters.hang(fighterId, undefined);
		if (carrier !== undefined) this.describeHands(carrier);
	}

	public resetDistrict(district: number): void {
		const people = this.board.all().filter((item) => item.district === district && item.kind === "person");
		for (const person of people) this.removePerson(person.fighterId!);
		for (const item of this.board.resetDistrict(district)) this.show(item);
		for (const body of this.fighters.inDistrict(district)) this.describeHands(body);
	}

	/** Someone knocked down can slide a little, so go by where they are now. */
	private followPeople(): void {
		for (const item of this.board.all()) {
			const lying = item.fighterId !== undefined ? this.fighters.get(item.fighterId) : undefined;
			if (lying !== undefined && item.carrier === undefined) item.position = this.fighters.pointOf(lying);
		}
	}

	private canUseHands(body: Body): boolean {
		return body.fighter.downSince === undefined && !body.fighter.sittingOut && body.humanoid.Health > 0;
	}

	private apply(body: Body, result: ActionResult): void {
		const item = result.item;
		if (item === undefined) return;
		this.show(item, body.root);
		if (item.fighterId !== undefined && result.action === "deliver") {
			const saved = this.fighters.get(item.fighterId);
			if (saved !== undefined) {
				saved.fighter.sittingOut = true;
				saved.fighter.downSince = undefined;
				this.fighters.refresh(item.fighterId);
			}
		}
		this.describeHands(body);
	}

	private describeHands(body: Body): void {
		const held = this.board.carriedBy(body.setup.id);
		body.record.SetAttribute(FighterAttribute.Holding, held?.kind ?? "");
		body.record.SetAttribute(FighterAttribute.VanX, held?.van.x);
		body.record.SetAttribute(FighterAttribute.VanZ, held?.van.z);
		this.fighters.refresh(body.setup.id);
	}

	private show(item: LootItem, carrierRoot?: BasePart): void {
		if (item.fighterId !== undefined) {
			this.fighters.hang(item.fighterId, item.state === "carried" ? carrierRoot : undefined, item.position);
			return;
		}
		const part = this.parts.get(item.id)!;
		part.FindFirstChildOfClass("WeldConstraint")?.Destroy();
		part.SetAttribute(LootAttribute.State, item.state);
		part.Transparency = item.state === "delivered" ? 1 : 0;
		if (item.state === "carried" && carrierRoot !== undefined) {
			part.CFrame = carrierRoot.CFrame.mul(HOLD[item.kind as LootKind]);
			const weld = new Instance("WeldConstraint");
			weld.Part0 = carrierRoot;
			weld.Part1 = part;
			weld.Parent = part;
			part.Anchored = false;
			return;
		}
		part.Anchored = true;
		part.CFrame = new CFrame(item.position.x, part.Size.Y / 2, item.position.z);
	}
}
