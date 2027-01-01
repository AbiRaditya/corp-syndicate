/** Puts the carry rules into the world: loot parts, people, and who holds them. */

import { Body, FighterService } from "server/services/FighterService";
import { Chore } from "server/services/HandsService";
import { partsOf, drawnSize, wear } from "server/world/Kit";
import { ActionResult, distance, inReach, LootBoard, LootItem, LootKind, Point } from "shared/carry/carryRules";
import { PICKUP_REACH } from "shared/config/balance";
import { Shutter } from "shared/crew/tasks";
import { crateSpots } from "shared/defense/layout";
import { DefensePlan } from "shared/defense/plan";
import { dollars } from "shared/family/familyRules";
import { CRATE_VALUE, JEWELRY_VALUE } from "shared/raid/raidEconomy";
import { LootPile, LootPlace } from "shared/raid/raidRules";
import { FighterAttribute, LootAttribute, LOOT_TAG } from "shared/tags";
import { ModelId } from "shared/world/models";
import { JEWELRY_SPOT, SAFE_SPOTS, Spot, TILL_SPOTS, VAN_DROP } from "shared/world/districtLayout";
import { SITES } from "shared/world/sites";
import { toWorld } from "shared/world/worldMap";

const CollectionService = game.GetService("CollectionService");
const Workspace = game.GetService("Workspace");

const SIZES: Record<LootKind, Vector3> = {
	cash: new Vector3(2.4, 1.8, 1.6),
	crate: new Vector3(3, 3, 3),
	jewel: new Vector3(1.8, 1, 1.4),
};
const COLORS: Record<LootKind, Color3> = {
	cash: Color3.fromRGB(74, 104, 72),
	crate: Color3.fromRGB(176, 124, 66),
	jewel: Color3.fromRGB(236, 182, 44),
};
const MATERIALS: Record<LootKind, Enum.Material> = {
	cash: Enum.Material.Leather,
	crate: Enum.Material.WoodPlanks,
	jewel: Enum.Material.Metal,
};
/** Where a carried item sits, relative to the carrier. */
const HOLD: Record<LootKind, CFrame> = {
	cash: new CFrame(1.6, -0.4, -0.6),
	crate: new CFrame(0, 0.2, -2.6),
	jewel: new CFrame(0, 0.2, -1.8),
};
/** What each looks like once it has a model. The part itself stays, unseen, to be found and carried. */
const LOOKS: Partial<Record<LootKind, ModelId>> = { cash: "loot/cash", crate: "loot/crate" };
const LOCKED = "locked";
/** What a guard counts as theirs to look after. */
const DEAR_WITHIN = 45;

function spotsFor(place: LootPlace, plan: DefensePlan): ReadonlyArray<Spot> {
	if (place === "safe") return SAFE_SPOTS;
	if (place === "jewelry case") return [JEWELRY_SPOT];
	return place === "warehouse" ? crateSpots(plan) : [TILL_SPOTS[place]];
}

function titleOf(pile: LootPile): string {
	if (pile.kind === "cash") return dollars(pile.amount);
	return pile.kind === "crate" ? "the crate" : "the jewelry";
}

/** What the raid or job at one site wants to know. */
export interface SiteWatch {
	/** Loot reached the van. */
	readonly delivered: (itemId: number, pile: LootPile) => void;
	/** Someone was carried to safety, and by whom. */
	readonly saved: (fighterId: string, carrierId: string) => void;
	/** Whether there is room for this. Everything fits when missing. */
	readonly hasRoom?: (person: boolean) => boolean;
	/** The side that may put dropped loot back where it belongs. Nobody can when missing. */
	readonly defending?: string;
	readonly recovered?: (pile: LootPile, fighterId: string) => void;
	/** What a free recruit may bring along without being told: one thing from every place the Boss opens, or what the job is about. */
	readonly fetches?: "source" | "item";
	/** How far from the Boss they go for it. Anywhere when missing. */
	readonly fetchesWithin?: () => number | undefined;
	/** What one can do here with their hands full, instead of putting it down. */
	readonly instead?: (body: Body) => Chore | undefined;
	/** Where the next thing is about to land. */
	readonly arriving?: () => Point | undefined;
	/** Shutters that are stuck, on the way. */
	readonly shutters?: () => ReadonlyArray<Shutter>;
}

export class CarryService {
	public readonly board = new LootBoard([]);
	public readonly folder: Folder;
	private readonly parts = new Map<number, Part>();
	private readonly piles = new Map<number, LootPile>();
	private readonly titles = new Map<number, string>();
	private lastId = 0;
	private readonly watches = new Map<number, SiteWatch>();

	/** Something is in somebody's hands now, or was put down on purpose. */
	public onTaken: (body: Body, itemId: number) => void = () => {};
	public onPutDown: (body: Body, itemId: number) => void = () => {};
	public onLoaded: (body: Body, itemId: number) => void = () => {};

	constructor(private readonly fighters: FighterService) {
		this.folder = new Instance("Folder");
		this.folder.Name = "Loot";
		this.folder.Parent = Workspace;
		fighters.isHolding = (id) => this.board.carriedBy(id) !== undefined;
	}

	/** Lay out what a raid can take. Nobody can touch it until allow() is called. */
	public stock(site: number, piles: ReadonlyArray<LootPile>, plan: DefensePlan): void {
		const used = new Map<LootPlace, number>();
		const placement = SITES[site];
		for (const pile of piles) {
			const index = used.get(pile.place) ?? 0;
			used.set(pile.place, index + 1);
			const spots = spotsFor(pile.place, plan);
			this.put(site, pile, toWorld(placement, spots[index % spots.size()]), toWorld(placement, VAN_DROP));
		}
	}

	/** Leave one thing to be picked up. Nobody can touch it until allow() is called. */
	public put(
		site: number,
		pile: LootPile,
		home: Point,
		van: Point,
		title = titleOf(pile),
		look = LOOKS[pile.kind],
	): number {
		const item = this.board.add({ id: ++this.lastId, district: site, kind: pile.kind, home, van, team: LOCKED });
		this.piles.set(item.id, pile);
		this.parts.set(item.id, this.buildPart(item, pile, title, look));
		this.show(item);
		return item.id;
	}

	public watch(site: number, watch: SiteWatch | undefined): void {
		if (watch === undefined) this.watches.delete(site);
		else this.watches.set(site, watch);
	}

	public watchAt(site: number): SiteWatch | undefined {
		return this.watches.get(site);
	}

	/** Take something out of the van again and leave it beside it. */
	public unload(itemId: number, at: Point): void {
		const item = this.board.unload(itemId, at);
		if (item !== undefined) this.show(item);
	}

	public allow(district: number, team: string | undefined): void {
		this.board.allow(district, team);
	}

	/** Take one thing away for good, wherever it is. */
	public remove(itemId: number): void {
		const item = this.board.all().find((each) => each.id === itemId);
		if (item === undefined || item.fighterId !== undefined) return;
		const carrier = item.carrier !== undefined ? this.fighters.get(item.carrier) : undefined;
		this.board.remove(itemId);
		this.parts.get(itemId)?.Destroy();
		this.parts.delete(itemId);
		this.piles.delete(itemId);
		this.titles.delete(itemId);
		if (carrier !== undefined) this.describeHands(carrier);
	}

	public clear(district: number): void {
		for (const item of [...this.board.all()]) {
			if (item.district !== district) continue;
			if (item.fighterId !== undefined) {
				this.removePerson(item.fighterId);
				continue;
			}
			this.remove(item.id);
		}
	}

	// ── What hands can do ──────────────────────────────────────────────────

	/** What the action button does for this Boss, as far as carrying goes. */
	public choreFor(body: Body): Chore | undefined {
		this.followPeople();
		const held = this.board.carriedBy(body.setup.id);
		if (held !== undefined) {
			return (
				this.loadChore(body) ??
				this.watches.get(body.site)?.instead?.(body) ?? {
					key: `drop:${held.id}`,
					label: "Put down",
					seconds: 0,
					done: () => {
						if (this.forceDrop(body)) this.onPutDown(body, held.id);
					},
				}
			);
		}
		const here = this.fighters.pointOf(body);
		let best: LootItem | undefined;
		for (const item of this.board.all()) {
			if (item.district !== body.site || !this.canTake(body, item)) continue;
			if (best === undefined || distance(here, item.position) < distance(here, best.position)) best = item;
		}
		return best !== undefined ? this.takeChore(body, best.id) : this.recoverChore(body);
	}

	/** Pick up one thing or person within reach. */
	public takeChore(body: Body, itemId: number): Chore | undefined {
		const item = this.board.get(itemId);
		if (item === undefined || !this.canTake(body, item)) return undefined;
		const person = item.fighterId !== undefined ? this.fighters.get(item.fighterId) : undefined;
		const what = person !== undefined ? `Lift ${person.setup.name}` : `Take ${this.titles.get(item.id) ?? "it"}`;
		return {
			key: `take:${item.id}`,
			label: what,
			seconds: person !== undefined ? body.stats.liftSeconds : body.stats.pickupSeconds,
			done: () =>
				this.apply(
					body,
					this.board.take(body.setup.id, item.id, this.fighters.standingAt(body), body.setup.team),
				),
		};
	}

	/** Whether what they hold has no place left where it should go. */
	public isFull(body: Body): boolean {
		const held = this.board.carriedBy(body.setup.id);
		if (held === undefined) return false;
		return this.watches.get(held.district)?.hasRoom?.(held.fighterId !== undefined) === false;
	}

	/** Put what they hold into the van, or bring a teammate to safety. */
	public loadChore(body: Body): Chore | undefined {
		const held = this.board.carriedBy(body.setup.id);
		if (held === undefined || !inReach(this.fighters.standingAt(body), held.van, body.stats.vanReach))
			return undefined;
		const person = held.fighterId !== undefined;
		return {
			key: `load:${held.id}`,
			label: person ? "To safety" : "Load it",
			seconds: body.stats.loadSeconds,
			done: () => {
				const hasRoom = this.watches.get(held.district)?.hasRoom;
				if (hasRoom !== undefined && !hasRoom(person)) return;
				this.apply(
					body,
					this.board.deliver(body.setup.id, this.fighters.standingAt(body), body.stats.vanReach),
				);
			},
		};
	}

	/** A defender puts dropped loot back where it came from. */
	public recoverChore(body: Body): Chore | undefined {
		const watch = this.watches.get(body.site);
		if (watch?.defending !== body.setup.team || this.board.carriedBy(body.setup.id) !== undefined) return undefined;
		const item = this.droppedNear(body.site, this.fighters.pointOf(body));
		if (item === undefined) return undefined;
		return {
			key: `recover:${item.id}`,
			label: `Recover ${this.titles.get(item.id) ?? "it"}`,
			seconds: body.stats.recoverSeconds,
			done: () => {
				const back = this.board.returnHome(item.id);
				if (back === undefined) return;
				this.show(back);
				watch.recovered?.(this.piles.get(item.id)!, body.setup.id);
			},
		};
	}

	/** Where something was before anyone touched it. */
	public placeOf(itemId: number): LootPlace | undefined {
		return this.piles.get(itemId)?.place;
	}

	/** Where the most valuable thing near a place lies, while nobody has touched it. */
	public dearestNear(site: number, at: Point): Point | undefined {
		let best: LootItem | undefined;
		for (const item of this.board.all()) {
			if (item.district !== site || item.state !== "home" || distance(item.position, at) > DEAR_WITHIN) continue;
			if (best === undefined || this.worthOf(item.id) > this.worthOf(best.id)) best = item;
		}
		return best?.position;
	}

	/** What it is worth, in dollars. */
	public worthOf(itemId: number): number {
		const pile = this.piles.get(itemId);
		if (pile === undefined) return 0;
		if (pile.kind === "cash") return pile.amount;
		return pile.kind === "crate" ? CRATE_VALUE : JEWELRY_VALUE;
	}

	private canTake(body: Body, item: LootItem): boolean {
		if (item.state !== "home" && item.state !== "dropped") return false;
		if (item.fighterId === body.setup.id || (item.team !== undefined && item.team !== body.setup.team))
			return false;
		return inReach(this.fighters.standingAt(body), item.position, PICKUP_REACH);
	}

	/** Where this one thing has to go now. */
	public aim(itemId: number, van: Point): void {
		const item = this.board.get(itemId);
		if (item === undefined || (item.van.x === van.x && item.van.z === van.z)) return;
		item.van = van;
		const carrier = item.carrier !== undefined ? this.fighters.get(item.carrier) : undefined;
		if (carrier !== undefined) this.describeHands(carrier);
	}

	/** The van or car has moved, and everything here goes there now. */
	public moveVan(site: number, van: Point): void {
		for (const item of this.board.all()) if (item.district === site) item.van = van;
	}

	/** An order, a choice or leaving: whatever is held is put down here. */
	public forceDrop(body: Body): boolean {
		const item = this.board.release(body.setup.id, this.fighters.standingAt(body));
		if (item === undefined) return false;
		this.show(item);
		this.describeHands(body);
		return true;
	}

	/** Knocked down: loot goes straight back where it came from, and a wounded teammate stays within reach. */
	public loseHold(body: Body, by?: Body): void {
		const held = this.board.carriedBy(body.setup.id);
		if (held === undefined || !this.forceDrop(body) || held.kind === "person") return;
		const back = this.board.returnHome(held.id);
		if (back === undefined) return;
		this.show(back);
		const watch = this.watches.get(held.district);
		const stopped = by !== undefined && watch?.defending === by.setup.team;
		if (stopped) watch?.recovered?.(this.piles.get(held.id)!, by.setup.id);
	}

	/** The nearest dropped loot within this distance. */
	public droppedNear(district: number, at: Point, reach = PICKUP_REACH): LootItem | undefined {
		let best: LootItem | undefined;
		for (const item of this.board.all()) {
			if (item.district !== district || item.kind === "person" || item.state !== "dropped") continue;
			const gap = distance(at, item.position);
			if (gap <= reach && (best === undefined || gap < distance(at, best.position))) best = item;
		}
		return best;
	}

	/** A downed crew member can now be lifted by their own side. */
	public addPerson(body: Body): void {
		this.board.add({
			id: ++this.lastId,
			district: body.site,
			kind: "person",
			home: this.fighters.restOf(body),
			van: body.rescueAt,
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

	private buildPart(item: LootItem, pile: LootPile, title: string, look: ModelId | undefined): Part {
		this.titles.set(item.id, title);
		const part = new Instance("Part");
		part.Name = pile.kind;
		part.Size = SIZES[pile.kind];
		part.Color = COLORS[pile.kind];
		part.Material = MATERIALS[pile.kind];
		part.CanCollide = false;
		part.Massless = true;
		part.SetAttribute(LootAttribute.Id, item.id);
		part.SetAttribute(LootAttribute.District, item.district);
		part.SetAttribute(LootAttribute.Kind, pile.kind);
		part.SetAttribute(LootAttribute.Amount, pile.amount);
		part.SetAttribute(LootAttribute.Title, title);
		// Something of its own comes as large as it was drawn.
		const size = look === LOOKS[pile.kind] ? part.Size : drawnSize(look);
		const made = look !== undefined && size !== undefined ? wear(look, size, part) : undefined;
		if (made !== undefined) made.Parent = part;
		part.Parent = this.folder;
		CollectionService.AddTag(part, LOOT_TAG);
		return part;
	}

	/** The place to reach somebody was picked when they went down. It only changes when they are moved. */
	private followPeople(): void {
		for (const item of this.board.all()) {
			const lying = item.fighterId !== undefined ? this.fighters.get(item.fighterId) : undefined;
			if (lying !== undefined && item.carrier === undefined) item.position = this.fighters.restOf(lying);
		}
	}

	private apply(body: Body, result: ActionResult): void {
		const item = result.item;
		if (item === undefined) return;
		if (result.action === "pickup" && item.fighterId === undefined) this.onTaken(body, item.id);
		const saved =
			item.fighterId !== undefined && result.action === "deliver" ? this.fighters.get(item.fighterId) : undefined;
		if (saved !== undefined) {
			// Before they are set down, so they sit up instead of falling over again.
			saved.fighter.sittingOut = true;
			saved.fighter.downSince = undefined;
		}
		this.show(item, body.root);
		if (saved !== undefined) {
			this.fighters.refresh(saved.setup.id);
			body.proofs.set("responder", saved.setup.name);
			this.watches.get(item.district)?.saved(saved.setup.id, body.setup.id);
		}
		this.describeHands(body);
		const pile = this.piles.get(item.id);
		if (pile !== undefined && result.action === "deliver") this.onLoaded(body, item.id);
		if (pile !== undefined && result.action === "deliver")
			this.watches.get(item.district)?.delivered(item.id, pile);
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
		const part = this.parts.get(item.id);
		if (part === undefined) return;
		part.FindFirstChildOfClass("WeldConstraint")?.Destroy();
		part.SetAttribute(LootAttribute.State, item.state);
		const seen = item.state === "delivered" ? 1 : 0;
		const looks = partsOf(part).filter((each) => each !== part);
		part.Transparency = looks.isEmpty() ? seen : 1;
		for (const each of looks) each.Transparency = seen;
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
		const { x, y = 0, z } = item.position;
		part.CFrame = new CFrame(x, y + part.Size.Y / 2, z);
	}
}
