/** Read-only view of what the server has published about fighters and loot. */

import { LootKind, LootState, Point } from "shared/carry/carryRules";
import { WeaponId } from "shared/combat/weapons";
import { AllyOption, LootOption } from "shared/crew/orders";
import {
	DISTRICT_ATTRIBUTE,
	FIGHTER_BODY,
	FighterAttribute,
	FIGHTERS_FOLDER,
	LootAttribute,
	LOOT_TAG,
} from "shared/tags";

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
	readonly weapon: WeaponId;
	readonly ammo: number;
	readonly reloading: boolean;
	readonly down: boolean;
	readonly sittingOut: boolean;
	readonly carried: boolean;
	readonly holding: "" | LootKind | "person";
	readonly van: Point | undefined;
	readonly status: string;
	readonly problem: string;
	readonly order: Point | undefined;
	/** Missing when they are too far away to be loaded. */
	readonly root: BasePart | undefined;
	readonly model: Model | undefined;
}

function pointFrom(x: unknown, z: unknown): Point | undefined {
	return typeIs(x, "number") && typeIs(z, "number") ? { x, z } : undefined;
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
			weapon: (get(FighterAttribute.Weapon) as WeaponId | undefined) ?? "fists",
			ammo: (get(FighterAttribute.Ammo) as number | undefined) ?? 0,
			reloading: get(FighterAttribute.Reloading) === true,
			down: get(FighterAttribute.Down) === true,
			sittingOut: get(FighterAttribute.SittingOut) === true,
			carried: get(FighterAttribute.Carried) === true,
			holding: (get(FighterAttribute.Holding) as FighterView["holding"] | undefined) ?? "",
			van: pointFrom(get(FighterAttribute.VanX), get(FighterAttribute.VanZ)),
			status: (get(FighterAttribute.Status) as string | undefined) ?? "",
			problem: (get(FighterAttribute.Problem) as string | undefined) ?? "",
			order: pointFrom(get(FighterAttribute.OrderX), get(FighterAttribute.OrderZ)),
			root: model?.FindFirstChild("HumanoidRootPart") as BasePart | undefined,
			model,
		});
	}
	return out;
}

export function flat(position: Vector3): Point {
	return { x: position.X, z: position.Z };
}

/** The loot in the player's own district. */
export function myLoot(): Array<LootOption> {
	const district = player.GetAttribute(DISTRICT_ATTRIBUTE);
	const out = new Array<LootOption>();
	for (const instance of CollectionService.GetTagged(LOOT_TAG)) {
		if (instance.GetAttribute(LootAttribute.District) !== district) continue;
		out.push({
			id: instance.GetAttribute(LootAttribute.Id) as number,
			kind: instance.GetAttribute(LootAttribute.Kind) as LootKind,
			state: instance.GetAttribute(LootAttribute.State) as LootState,
			position: flat((instance as BasePart).Position),
		});
	}
	return out;
}

export function alliesOf(fighters: ReadonlyArray<FighterView>): Array<AllyOption> {
	const out = new Array<AllyOption>();
	for (const each of fighters) {
		if (!each.mine || each.root === undefined) continue;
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
