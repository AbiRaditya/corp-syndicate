/** Read-only view of what the server has published about fighters and loot. */

import { LootKind, LootState, Point } from "shared/carry/carryRules";
import { SeenPhase } from "shared/combat/events";
import { GunId, GUNS, WeaponId } from "shared/combat/weapons";
import { MAX_HEALTH } from "shared/config/balance";
import { PlanState } from "shared/crew/commands";
import { AllyOption, LootOption } from "shared/crew/orders";
import {
	PlayerAttribute,
	FIGHTER_BODY,
	FighterAttribute,
	FIGHTERS_FOLDER,
	LootAttribute,
	LOOT_TAG,
	RESIDENT_TAG,
} from "shared/tags";
import { WatchMood, WatchState } from "shared/watch/events";

const CollectionService = game.GetService("CollectionService");
const Players = game.GetService("Players");
const ReplicatedStorage = game.GetService("ReplicatedStorage");
const Workspace = game.GetService("Workspace");

const player = Players.LocalPlayer;
const folder = ReplicatedStorage.WaitForChild(FIGHTERS_FOLDER);

export interface FighterView {
	readonly id: string;
	readonly name: string;
	readonly team: string;
	readonly mine: boolean;
	readonly slot: number;
	readonly health: number;
	readonly maxHealth: number;
	readonly armor: number;
	readonly maxArmor: number;
	/** Raised guard, broken guard or knocked open. */
	readonly phase: SeenPhase;
	/** Light strikes the guard can still stop, of how many. */
	readonly blocks: number;
	readonly maxBlocks: number;
	/** What is left of a rival's balance, as a share. At nothing they are reeling. */
	readonly balance: number;
	readonly weapon: WeaponId;
	/** The gun they carry, drawn or not. */
	readonly gun: GunId | undefined;
	readonly ammo: number;
	readonly reserve: number;
	readonly reloading: boolean;
	readonly down: boolean;
	readonly sittingOut: boolean;
	readonly carried: boolean;
	readonly encounter: number;
	readonly drawn: boolean;
	/** What holding the action button would do. Bosses only. */
	readonly offer: string;
	/** Whether it has to be held down for that. */
	readonly offerHeld: boolean;
	/** How far along the current action is, 0 to 1. */
	readonly progress: number | undefined;
	/** Seconds left to carry them to safety. */
	readonly rescueIn: number | undefined;
	readonly holding: "" | LootKind | "person";
	readonly van: Point | undefined;
	readonly status: string;
	readonly problem: string;
	readonly order: Point | undefined;
	/** What they will do on the signal, and how far they are with getting into place. */
	readonly plan: string | undefined;
	readonly planState: PlanState | undefined;
	/** Seconds they need to pick something up. */
	readonly pickup: number | undefined;
	/** A small gesture that shows who they are. */
	readonly mood: unknown;
	/** How they stand and walk at ease, and what they look at. */
	readonly manner: unknown;
	readonly eyes: unknown;
	/** Somebody on watch: how worried they are, and how sure, from 0 to 1. */
	readonly alert: WatchState | undefined;
	readonly notice: number;
	/** Out of sight in a hiding place. Bosses only. */
	readonly hidden: boolean;
	/** Missing when they are too far away to be loaded. */
	readonly root: BasePart | undefined;
	readonly model: Model | undefined;
}

function pointFrom(x: unknown, z: unknown): Point | undefined {
	return typeIs(x, "number") && typeIs(z, "number") ? { x, z } : undefined;
}

function gunFrom(value: unknown): GunId | undefined {
	return typeIs(value, "string") && value in GUNS ? (value as GunId) : undefined;
}

function secondsUntil(time: unknown): number | undefined {
	return typeIs(time, "number") ? math.max(0, math.ceil(time - Workspace.GetServerTimeNow())) : undefined;
}

function progressOf(doneAt: unknown, seconds: unknown): number | undefined {
	if (!typeIs(doneAt, "number") || !typeIs(seconds, "number") || seconds <= 0) return undefined;
	return math.clamp(1 - (doneAt - Workspace.GetServerTimeNow()) / seconds, 0, 1);
}

export function allFighters(): Array<FighterView> {
	const out = new Array<FighterView>();
	for (const record of folder.GetChildren()) {
		const get = (name: FighterAttribute) => record.GetAttribute(name);
		const model = (record.FindFirstChild(FIGHTER_BODY) as ObjectValue | undefined)?.Value as Model | undefined;
		out.push({
			id: record.Name,
			name: (get(FighterAttribute.Name) as string | undefined) ?? "",
			team: (get(FighterAttribute.Team) as string | undefined) ?? "",
			mine: get(FighterAttribute.Owner) === player.UserId,
			slot: (get(FighterAttribute.Slot) as number | undefined) ?? 0,
			health: (get(FighterAttribute.Health) as number | undefined) ?? 0,
			maxHealth: (get(FighterAttribute.MaxHealth) as number | undefined) ?? MAX_HEALTH,
			armor: (get(FighterAttribute.Armor) as number | undefined) ?? 0,
			maxArmor: (get(FighterAttribute.MaxArmor) as number | undefined) ?? 0,
			phase: (get(FighterAttribute.Phase) as SeenPhase | undefined) ?? "",
			blocks: (get(FighterAttribute.Blocks) as number | undefined) ?? 0,
			maxBlocks: (get(FighterAttribute.MaxBlocks) as number | undefined) ?? 0,
			balance: (get(FighterAttribute.Balance) as number | undefined) ?? 1,
			gun: gunFrom(get(FighterAttribute.Gun)),
			weapon: (get(FighterAttribute.Weapon) as WeaponId | undefined) ?? "fists",
			ammo: (get(FighterAttribute.Ammo) as number | undefined) ?? 0,
			reserve: (get(FighterAttribute.Reserve) as number | undefined) ?? 0,
			reloading: get(FighterAttribute.Reloading) === true,
			down: get(FighterAttribute.Down) === true,
			sittingOut: get(FighterAttribute.SittingOut) === true,
			carried: get(FighterAttribute.Carried) === true,
			encounter: (get(FighterAttribute.Encounter) as number | undefined) ?? 0,
			drawn: get(FighterAttribute.Drawn) === true,
			offer: (get(FighterAttribute.Offer) as string | undefined) ?? "",
			offerHeld: get(FighterAttribute.OfferHeld) === true,
			progress: progressOf(get(FighterAttribute.WorkDoneAt), get(FighterAttribute.WorkSeconds)),
			rescueIn: secondsUntil(get(FighterAttribute.RescueBy)),
			holding: (get(FighterAttribute.Holding) as FighterView["holding"] | undefined) ?? "",
			van: pointFrom(get(FighterAttribute.VanX), get(FighterAttribute.VanZ)),
			status: (get(FighterAttribute.Status) as string | undefined) ?? "",
			problem: (get(FighterAttribute.Problem) as string | undefined) ?? "",
			plan: get(FighterAttribute.Plan) as string | undefined,
			planState: get(FighterAttribute.PlanState) as PlanState | undefined,
			pickup: get(FighterAttribute.Pickup) as number | undefined,
			mood: get(FighterAttribute.Mood),
			manner: get(FighterAttribute.Manner),
			eyes: get(FighterAttribute.Eyes),
			alert: get(FighterAttribute.Alert) as WatchState | undefined,
			notice: (get(FighterAttribute.Notice) as number | undefined) ?? 0,
			hidden: get(FighterAttribute.Hidden) === true,
			order: pointFrom(get(FighterAttribute.OrderX), get(FighterAttribute.OrderZ)),
			root: model?.FindFirstChild("HumanoidRootPart") as BasePart | undefined,
			model,
		});
	}
	return out;
}

/** Everybody at home with nothing to do, for whatever draws bodies. They have no name plate and no fight. */
export function residents(): Array<FighterView> {
	const out = new Array<FighterView>();
	for (const model of CollectionService.GetTagged(RESIDENT_TAG)) {
		if (!model.IsA("Model")) continue;
		out.push({
			...NOBODY,
			id: model.GetFullName(),
			mood: model.GetAttribute(FighterAttribute.Mood),
			manner: model.GetAttribute(FighterAttribute.Manner),
			eyes: model.GetAttribute(FighterAttribute.Eyes),
			root: model.FindFirstChild("HumanoidRootPart") as BasePart | undefined,
			model,
		});
	}
	return out;
}

const NOBODY: FighterView = {
	id: "",
	name: "",
	team: "",
	mine: false,
	slot: 0,
	health: MAX_HEALTH,
	maxHealth: MAX_HEALTH,
	armor: 0,
	maxArmor: 0,
	phase: "",
	blocks: 0,
	maxBlocks: 0,
	balance: 1,
	weapon: "fists",
	gun: undefined,
	ammo: 0,
	reserve: 0,
	reloading: false,
	down: false,
	sittingOut: false,
	carried: false,
	encounter: 0,
	drawn: false,
	offer: "",
	offerHeld: false,
	progress: undefined,
	rescueIn: undefined,
	holding: "",
	van: undefined,
	status: "",
	problem: "",
	order: undefined,
	plan: undefined,
	planState: undefined,
	pickup: undefined,
	mood: undefined,
	manner: undefined,
	eyes: undefined,
	alert: undefined,
	notice: 0,
	hidden: false,
	root: undefined,
	model: undefined,
};

export function flat(position: Vector3): Point {
	return { x: position.X, z: position.Z };
}

/** "away" means the guards are fighting without their Boss. */
export type RaidRole = "attacker" | "defender" | "job" | "takeover" | "last stand" | "away";

/** On the side that keeps loot where it is. */
export function isGuarding(role: RaidRole | undefined): boolean {
	return role === "defender" || role === "last stand" || role === "away";
}

export interface RaidView {
	readonly role: RaidRole;
	readonly phase: "prepare" | "raid";
	readonly rival: string;
	readonly secondsLeft: number;
	readonly site: number;
	/** Where loot and the wounded go. */
	readonly car: Point | undefined;
	/** What to do next, on a job or a takeover. */
	readonly task: string;
	/** Nobody fights here. */
	readonly peaceful: boolean;
	/** Where to go next on a job, and what is there. */
	readonly goal: { readonly at: Point; readonly label: string; readonly height?: number } | undefined;
	/** Which way in raiders have picked, while they can still change it. */
	readonly entry: "street" | "lane" | undefined;
}

/** The raid or job this player is in. */
export function myRaid(): RaidView | undefined {
	const role = player.GetAttribute(PlayerAttribute.RaidRole) as RaidRole | undefined;
	if (role === undefined) return undefined;
	const endsAt = (player.GetAttribute(PlayerAttribute.RaidEndsAt) as number | undefined) ?? 0;
	const goal = pointFrom(player.GetAttribute(PlayerAttribute.GoalX), player.GetAttribute(PlayerAttribute.GoalZ));
	return {
		role,
		phase: player.GetAttribute(PlayerAttribute.RaidPhase) as "prepare" | "raid",
		rival: player.GetAttribute(PlayerAttribute.RaidRival) as string,
		secondsLeft: math.max(0, math.ceil(endsAt - Workspace.GetServerTimeNow())),
		site: player.GetAttribute(PlayerAttribute.RaidSite) as number,
		car: pointFrom(player.GetAttribute(PlayerAttribute.CarX), player.GetAttribute(PlayerAttribute.CarZ)),
		task: (player.GetAttribute(PlayerAttribute.Task) as string | undefined) ?? "",
		peaceful: player.GetAttribute(PlayerAttribute.Peaceful) === true,
		goal:
			goal !== undefined
				? {
						at: goal,
						label: player.GetAttribute(PlayerAttribute.GoalText) as string,
						height: player.GetAttribute(PlayerAttribute.GoalY) as number | undefined,
					}
				: undefined,
		entry: player.GetAttribute(PlayerAttribute.Entry) as "street" | "lane" | undefined,
	};
}

/** Whether people on watch here still think it is a quiet night. Missing where nobody is on watch. */
export function watchMood(): WatchMood | undefined {
	return player.GetAttribute(PlayerAttribute.Watch) as WatchMood | undefined;
}

/** "strip" or "home", between operations. */
export function myWhereabouts(): string {
	return (player.GetAttribute(PlayerAttribute.Where) as string | undefined) ?? "";
}

export function myBalance(): { cash: number; crates: number } {
	return {
		cash: (player.GetAttribute(PlayerAttribute.Cash) as number | undefined) ?? 0,
		crates: (player.GetAttribute(PlayerAttribute.Crates) as number | undefined) ?? 0,
	};
}

export interface LootView extends LootOption {
	readonly amount: number;
	readonly title: string;
	/** Of the thing itself, on whatever floor it lies. */
	readonly height: number;
}

/** The loot in the raid this player is in. */
export function raidLoot(): Array<LootView> {
	const site = player.GetAttribute(PlayerAttribute.RaidSite);
	const out = new Array<LootView>();
	if (site === undefined) return out;
	for (const instance of CollectionService.GetTagged(LOOT_TAG)) {
		if (instance.GetAttribute(LootAttribute.District) !== site) continue;
		out.push({
			id: instance.GetAttribute(LootAttribute.Id) as number,
			kind: instance.GetAttribute(LootAttribute.Kind) as LootKind,
			state: instance.GetAttribute(LootAttribute.State) as LootState,
			amount: instance.GetAttribute(LootAttribute.Amount) as number,
			title: instance.GetAttribute(LootAttribute.Title) as string,
			position: flat((instance as BasePart).Position),
			height: (instance as BasePart).Position.Y,
		});
	}
	return out;
}

/** The two crew the Boss can order about right now: guards when defending, the others otherwise. */
export function commandSlots(): readonly [number, number] {
	const role = player.GetAttribute(PlayerAttribute.RaidRole);
	return role === "defender" || role === "last stand" ? [3, 4] : [1, 2];
}

export { dollars as money } from "shared/family/familyRules";

export function crateCount(crates: number): string {
	return crates === 1 ? "1 crate" : `${crates} crates`;
}

/** Fighters on this player's side who are in the same fight, or at home together. */
export function alliesOf(fighters: ReadonlyArray<FighterView>): Array<AllyOption> {
	const out = new Array<AllyOption>();
	const encounter = fighters.find((each) => each.mine && each.slot === 0)?.encounter ?? 0;
	for (const each of fighters) {
		if (!each.mine || each.root === undefined || each.encounter !== encounter) continue;
		out.push({
			id: each.id,
			name: each.name,
			position: flat(each.root.Position),
			down: each.down && each.slot !== 0,
			sittingOut: each.sittingOut,
		});
	}
	return out;
}

/** What a screen point is looking at, starting level with the player so nothing behind them counts. */
export function lookAlong(screen: Vector2, ignored: Array<Instance>): { position: Vector3; part?: Instance } {
	const camera = Workspace.CurrentCamera!;
	const ray = camera.ViewportPointToRay(screen.X, screen.Y);
	const root = player.Character?.FindFirstChild("HumanoidRootPart") as BasePart | undefined;
	const skip = root !== undefined ? math.max(0, root.Position.sub(ray.Origin).Dot(ray.Direction)) : 0;
	const origin = ray.Origin.add(ray.Direction.mul(skip));
	const params = new RaycastParams();
	params.FilterType = Enum.RaycastFilterType.Exclude;
	params.FilterDescendantsInstances = ignored;
	const hit = Workspace.Raycast(origin, ray.Direction.mul(300), params);
	return hit !== undefined
		? { position: hit.Position, part: hit.Instance }
		: { position: origin.add(ray.Direction.mul(200)) };
}

const FRIEND = { name: Color3.fromRGB(255, 241, 201), bar: Color3.fromRGB(164, 242, 196), rim: 1.5 };
const RIVAL = { name: Color3.fromRGB(255, 190, 158), bar: Color3.fromRGB(240, 70, 30), rim: 2.5 };

/**
 * Name tags are shared by everyone, so each screen decides for itself who is a rival. They have another color and a
 * thicker rim, because a color alone says nothing to some.
 */
export function colorPlates(fighters: ReadonlyArray<FighterView>): void {
	const encounter = fighters.find((each) => each.mine && each.slot === 0)?.encounter ?? 0;
	for (const each of fighters) {
		const plate = each.model?.FindFirstChild("Plate", true);
		const label = plate?.FindFirstChildOfClass("TextLabel");
		if (plate === undefined || label === undefined) continue;
		const rival = encounter !== 0 && each.encounter === encounter && !each.mine;
		const look = rival ? RIVAL : FRIEND;
		if (label.TextColor3 === look.name) continue;
		label.TextColor3 = look.name;
		const bar = plate.FindFirstChild("Bar", true) as Frame | undefined;
		if (bar !== undefined) bar.BackgroundColor3 = look.bar;
		const line = bar?.Parent?.FindFirstChildOfClass("UIStroke");
		if (line !== undefined) line.Thickness = look.rim;
	}
}

/** Where a name hangs over its head, in studs, and how much room it takes on the screen, in pixels. */
const OVER_HEAD = 1.9;
const NAME_ROOM = new Vector2(92, 27);
/** Names further away than this are small enough to be left alone. */
const STACKED_WITHIN = 70;

/** Names that would lie on each other stand one over the other. The nearest keeps its place. */
export function stackPlates(fighters: ReadonlyArray<FighterView>): void {
	const camera = Workspace.CurrentCamera;
	if (camera === undefined) return;
	const eye = camera.CFrame.Position;
	/** Pixels that one stud takes, one stud away. */
	const scale = camera.ViewportSize.Y / 2 / math.tan(math.rad(camera.FieldOfView / 2));
	const near = new Array<{ readonly plate: BillboardGui; readonly at: Vector3; readonly far: number }>();
	for (const { model } of fighters) {
		const plate = model?.FindFirstChild("Plate", true);
		const head = plate?.Parent;
		if (plate?.IsA("BillboardGui") !== true || head?.IsA("BasePart") !== true) continue;
		const far = head.Position.sub(eye).Magnitude;
		const [at, seen] = camera.WorldToViewportPoint(head.Position.add(new Vector3(0, OVER_HEAD, 0)));
		if (seen && far < STACKED_WITHIN) near.push({ plate, at, far });
	}
	near.sort((a, b) => a.far < b.far);
	const taken = new Array<Vector2>();
	for (const { plate, at, far } of near) {
		let y = at.Y;
		for (const other of taken)
			if (math.abs(other.X - at.X) < NAME_ROOM.X && math.abs(other.Y - y) < NAME_ROOM.Y)
				y = other.Y - NAME_ROOM.Y;
		taken.push(new Vector2(at.X, y));
		const offset = new Vector3(0, OVER_HEAD + ((at.Y - y) * far) / scale, 0);
		if (plate.StudsOffset.sub(offset).Magnitude > 0.05) plate.StudsOffset = offset;
	}
}
