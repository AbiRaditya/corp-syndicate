/** Names the server writes on instances and the client reads back. */

/** CollectionService tag on every loot part. */
export const LOOT_TAG = "Loot";

export const enum LootAttribute {
	Id = "LootId",
	District = "District",
	Kind = "Kind",
	State = "State",
}

/** Player attributes. */
export const DISTRICT_ATTRIBUTE = "District";
export const ROUND_MESSAGE_ATTRIBUTE = "RoundMessage";

/**
 * ReplicatedStorage folder with one record per fighter. State lives here and
 * not on characters, because the client predicts its own character and would
 * fight the server over it.
 */
export const FIGHTERS_FOLDER = "Fighters";
/** ObjectValue inside each record that points at the character. */
export const FIGHTER_BODY = "Body";

export const enum FighterAttribute {
	/** UserId of the Boss this fighter works for, or 0 for a rival. */
	Owner = "Owner",
	/** 0 for the Boss, then 1 and 2 for the crew. */
	Slot = "Slot",
	Name = "Name",
	Team = "Team",
	Health = "Health",
	Weapon = "Weapon",
	Ammo = "Ammo",
	Reloading = "Reloading",
	Down = "Down",
	SittingOut = "SittingOut",
	/** "" , "cash", "crate" or "person". */
	Holding = "Holding",
	VanX = "VanX",
	VanZ = "VanZ",
	/** Someone is carrying this fighter. */
	Carried = "Carried",
	Status = "Status",
	Problem = "Problem",
	/** Where the current order points. Missing when just following. */
	OrderX = "OrderX",
	OrderZ = "OrderZ",
}
