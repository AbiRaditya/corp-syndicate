/** Names the server writes on instances and the client reads back. */

/** Roblox refuses longer text in an attribute while Server Authority is on. */
export const MOST_TEXT = 50;

/** CollectionService tag on every loot part. */
export const LOOT_TAG = "Loot";

export const enum LootAttribute {
	Id = "LootId",
	District = "District",
	Kind = "Kind",
	State = "State",
	/** Dollars, or 1. */
	Amount = "Amount",
	/** What it is called on screen. */
	Title = "Title",
}

/** What the server tells each player about their own family and raid. */
export const enum PlayerAttribute {
	/** "strip" or "home": where they spend the time between operations. */
	Where = "Where",
	Cash = "Cash",
	Crates = "Crates",
	/** "attacker", "defender", "job", "away" while the guards fight without their Boss, or missing. */
	RaidRole = "RaidRole",
	RaidPhase = "RaidPhase",
	/** Server time at which this phase ends. */
	RaidEndsAt = "RaidEndsAt",
	RaidRival = "RaidRival",
	/** The district being raided, or the job's factory. */
	RaidSite = "RaidSite",
	/** Where the van or getaway car is loaded. */
	CarX = "CarX",
	CarZ = "CarZ",
	/** What to do next on a job. */
	Task = "Task",
	/** Where to go next on a job, and what is there. */
	GoalX = "GoalX",
	GoalZ = "GoalZ",
	GoalY = "GoalY",
	GoalText = "GoalText",
	/** Nobody fights on this job. */
	Peaceful = "Peaceful",
	/** While preparing an attack: "street" or "lane". */
	Entry = "Entry",
	/** They want fights without flashes and shaking. */
	Calm = "Calm",
	/** In a place with people on watch: "quiet" until somebody raises the alarm, and "loud" from then on. */
	Watch = "Watch",
}

/**
 * ReplicatedStorage folder with one record per fighter. State lives here and
 * not on characters, because the client predicts its own character and would
 * fight the server over it.
 */
export const FIGHTERS_FOLDER = "Fighters";
/** ObjectValue inside each record that points at the character. */
export const FIGHTER_BODY = "Body";

/** The part of a face that moves: brows, eyes and mouth, on bones of their own. */
export const FACE_TAG = "Face";
/** Every body the server makes, whoever they are. */
export const PERSON_TAG = "Person";
/** A bag to hit. It turns about its hook on every screen. */
export const BAG_TAG = "Bag";
/** The family's own photograph, drawn on every screen from who is in it. */
export const PHOTOGRAPH_TAG = "FamilyPhotograph";
/** The cat. Where it is and what it does is written on it, and every screen moves its legs. */
export const CAT_TAG = "Cat";
/** Water on the road, and whether there is any right now. */
export const PUDDLE_TAG = "Puddle";
/** Somebody at home with nothing to do. They have a mood too, but no fight. */
export const RESIDENT_TAG = "Resident";

export const enum FighterAttribute {
	/** UserId of the Boss this fighter works for, or 0 for a rival. */
	Owner = "Owner",
	/** 0 for the Boss, 1 and 2 for the crew who come along, 3 and 4 for the guards. */
	Slot = "Slot",
	Name = "Name",
	Team = "Team",
	Health = "Health",
	MaxHealth = "MaxHealth",
	Armor = "Armor",
	MaxArmor = "MaxArmor",
	/** "guard", "broken", "open", or nothing. */
	Phase = "Phase",
	/** Light strikes their guard can still stop, and how many a rested one stops. */
	Blocks = "Blocks",
	MaxBlocks = "MaxBlocks",
	/** Rivals only: what is left of their balance, as a share. */
	Balance = "Balance",
	Weapon = "Weapon",
	Ammo = "Ammo",
	/** Rounds that are not loaded. */
	Reserve = "Reserve",
	/** The gun they were issued, drawn or not. */
	Gun = "Gun",
	Reloading = "Reloading",
	Down = "Down",
	SittingOut = "SittingOut",
	/** "" , "cash", "crate", "jewel" or "person". */
	Holding = "Holding",
	VanX = "VanX",
	VanZ = "VanZ",
	/** Someone is carrying this fighter. */
	Carried = "Carried",
	Status = "Status",
	Problem = "Problem",
	/** The fight they are in, or 0. */
	Encounter = "Encounter",
	/** Set while a Lookout has this rival marked: for whom, until when and where they were last seen. */
	MarkOwner = "MarkOwner",
	MarkUntil = "MarkUntil",
	MarkAt = "MarkAt",
	/** Whether their weapon is out. */
	Drawn = "Drawn",
	/** Bosses only: what holding the action button would do here. */
	Offer = "Offer",
	/** Whether that takes a moment, or happens at once. */
	OfferHeld = "OfferHeld",
	/** Server time at which the current action finishes, and how long it takes in all. */
	WorkDoneAt = "WorkDoneAt",
	WorkSeconds = "WorkSeconds",
	/** Server time by which someone who is down has to be carried to safety. */
	RescueBy = "RescueBy",
	/** Where the current order points. Missing when just following. */
	OrderX = "OrderX",
	OrderZ = "OrderZ",
	/** What they will do on the signal, and whether they are in place: "staging", "ready" or "blocked". */
	Plan = "Plan",
	PlanState = "PlanState",
	/** Seconds they need to pick something up, for whoever thinks about sending them. */
	Pickup = "Pickup",
	/** A small gesture while they have nothing better to do. */
	Mood = "Mood",
	/** How they stand and walk when there is nothing to fight. */
	Manner = "Manner",
	/** Who or what they are looking at, as a place in the world. */
	Eyes = "Eyes",
	/** Somebody on watch: how worried they are, as a WatchState, and how sure, from 0 to 1. */
	Alert = "Alert",
	Notice = "Notice",
	/** Bosses only: out of sight in a hiding place. */
	Hidden = "Hidden",
}

/** Whatever somebody holds while they are at ease, as a part of their body with its kind on it. */
export const PROP = "Prop";
export const CUE_KIND = "cue";
/** On a cue, while its owner is bent over a shot: from the white ball along the way it goes, and the middle of the table. */
export const enum CueAttribute {
	Shot = "Shot",
	Table = "Table",
	/** How they move it, as style.ts writes it. */
	Style = "Style",
}
/** Points at a ball they have their hand on. */
export const TOUCH = "Touch";
