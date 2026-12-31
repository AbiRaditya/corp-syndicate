/**
 * Every model and texture in the game, with where it came from. The files
 * themselves stay out of the project: tools put them in assets/, and without
 * them everything is drawn from plain blocks, as it always was.
 */

export type ModelId =
	| "street/lamp"
	| "street/bin"
	| "street/hydrant"
	| "street/bench"
	| "street/phone"
	| "street/crates"
	| "street/pallet"
	| "street/drum"
	| "street/sign hall"
	| "street/sign rack"
	| "building/window"
	| "building/hall door"
	| "building/cornice"
	| "building/awning"
	| "building/pipe"
	| "building/fan"
	| "car/alderman"
	| "weapon/bat"
	| "weapon/crowbar"
	| "weapon/pistol"
	| "weapon/shotgun"
	| "loot/cash"
	| "loot/crate"
	| "loot/case"
	| "hall/chair"
	| "hall/stool"
	| "hall/lamp";

export interface Credit {
	/** Who made it. */
	readonly by: string;
	/** What allows us to use it. */
	readonly license: string;
	readonly link?: string;
	/** Not certain enough to open the game with. Replace it, or settle it with its maker, before that. */
	readonly privateOnly?: boolean;
}

const OWN: Credit = { by: "this project", license: "own work" };
const ALDERMAN: Credit = {
	by: "ActsOfDoge on Sketchfab, adapted",
	license: "Sketchfab Free Standard",
	link: "https://sketchfab.com/3d-models/none-bb8076086c284aad8c9ae461ed4361e6",
	privateOnly: true,
};

/** Whoever adds a model says here where it is from. The credits in the README follow this. */
export const MODELS: Record<ModelId, Credit> = {
	"street/lamp": OWN,
	"street/bin": OWN,
	"street/hydrant": OWN,
	"street/bench": OWN,
	"street/phone": OWN,
	"street/crates": OWN,
	"street/pallet": OWN,
	"street/drum": OWN,
	"street/sign hall": OWN,
	"street/sign rack": OWN,
	"building/window": OWN,
	"building/hall door": OWN,
	"building/cornice": OWN,
	"building/awning": OWN,
	"building/pipe": OWN,
	"building/fan": OWN,
	"car/alderman": ALDERMAN,
	"weapon/bat": OWN,
	"weapon/crowbar": OWN,
	"weapon/pistol": OWN,
	"weapon/shotgun": OWN,
	"loot/cash": OWN,
	"loot/crate": OWN,
	"loot/case": OWN,
	"hall/chair": OWN,
	"hall/stool": OWN,
	"hall/lamp": OWN,
};
