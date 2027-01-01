/**
 * Every model and texture in the game, with where it came from. The files
 * themselves stay out of the project: tools put them in assets/, and without
 * them everything is drawn from plain blocks, as it always was.
 */

import { CrownId } from "shared/places/garageModels";
import { SteelId } from "shared/places/steelworksModels";
import { TowId } from "shared/places/towyardModels";
import { ThingId } from "shared/props/kinds";

type OwnId =
	| "street/lamp"
	| "street/bin"
	| "street/hydrant"
	| "street/bench"
	| "street/phone"
	| "street/crates"
	| "street/pallet"
	| "street/drum"
	| "building/window"
	| "car/van"
	| "hall/safe"
	| "place/clinic"
	| "place/garage front"
	| "place/garage rear"
	| "place/garage side"
	| "place/gym"
	| "place/hall back"
	| "place/hall counter"
	| "place/hall east"
	| "place/hall front"
	| "place/hall roof"
	| "place/hall room"
	| "place/hall side"
	| "place/hall sign"
	| "place/warehouse"
	| "roof/tank"
	| "street/arm"
	| "street/can"
	| "street/post"
	| "street/road"
	| "street/walk"
	| "town/east"
	| "town/north"
	| "town/skyline"
	| "town/south"
	| "town/west"
	| "town/wires"
	| "wall/east"
	| "wall/front left"
	| "wall/front right"
	| "wall/garden"
	| "wall/gate"
	| "wall/lane yard"
	| "wall/lane"
	| "wall/west"
	| "wall/yard east"
	| "wall/yard left"
	| "wall/yard right"
	| "car/sedan"
	| "car/cab"
	| "car/coupe"
	| "car/tow truck"
	| "car/delivery truck"
	| "weapon/bat"
	| "weapon/crowbar"
	| "weapon/pistol"
	| "weapon/shotgun"
	| "weapon/revolver"
	| "weapon/sawnoff"
	| "weapon/knuckles"
	| "loot/cash"
	| "loot/crate"
	| "loot/case"
	| "hall/chair"
	| "hall/stool"
	| "hall/lamp"
	| ToyModelId;

/** What stands at home and answers when it is touched. */
type ToyModelId =
	| "hall/piano"
	| "hall/stove"
	| "hall/telephone"
	| "hall/wastebasket"
	| "hall/camera"
	| "street/news box"
	| "hall/camera flash"
	| "hall/glove"
	| "hall/safe open"
	| "hall/safe door"
	| "hall/cash bundle"
	| "hall/photo frame"
	| "hall/piano bench"
	| "hall/saucer"
	| "hall/switch"
	| "yard/heavy bag"
	| "yard/speed bag"
	| "yard/speed board"
	| "yard/bracket"
	| "street/cat";

/** Models of a whole place come as one list, from the workshop. */
export type ModelId = OwnId | SteelId | TowId | CrownId | PropModelId;
/** One for everything a fight can use. Until it is there, looks.ts has something plain. */
export type PropModelId = `prop/${ThingId}`;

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

/** Whoever adds a model says here where it is from. The credits in the README follow this. */
export const MODELS: Record<OwnId, Credit> = {
	"street/lamp": OWN,
	"street/bin": OWN,
	"street/hydrant": OWN,
	"street/bench": OWN,
	"street/phone": OWN,
	"street/crates": OWN,
	"street/pallet": OWN,
	"street/drum": OWN,
	"building/window": OWN,
	"car/van": OWN,
	"hall/safe": OWN,
	"place/clinic": OWN,
	"place/garage front": OWN,
	"place/garage rear": OWN,
	"place/garage side": OWN,
	"place/gym": OWN,
	"place/hall back": OWN,
	"place/hall counter": OWN,
	"place/hall east": OWN,
	"place/hall front": OWN,
	"place/hall roof": OWN,
	"place/hall room": OWN,
	"place/hall side": OWN,
	"place/hall sign": OWN,
	"place/warehouse": OWN,
	"roof/tank": OWN,
	"street/arm": OWN,
	"street/can": OWN,
	"street/post": OWN,
	"street/road": OWN,
	"street/walk": OWN,
	"town/east": OWN,
	"town/north": OWN,
	"town/skyline": OWN,
	"town/south": OWN,
	"town/west": OWN,
	"town/wires": OWN,
	"wall/east": OWN,
	"wall/front left": OWN,
	"wall/front right": OWN,
	"wall/garden": OWN,
	"wall/gate": OWN,
	"wall/lane yard": OWN,
	"wall/lane": OWN,
	"wall/west": OWN,
	"wall/yard east": OWN,
	"wall/yard left": OWN,
	"wall/yard right": OWN,
	"car/sedan": OWN,
	"car/cab": OWN,
	"car/coupe": OWN,
	"car/tow truck": OWN,
	"car/delivery truck": OWN,
	"weapon/bat": OWN,
	"weapon/crowbar": OWN,
	"weapon/pistol": OWN,
	"weapon/shotgun": OWN,
	"weapon/revolver": OWN,
	"weapon/sawnoff": OWN,
	"weapon/knuckles": OWN,
	"loot/cash": OWN,
	"loot/crate": OWN,
	"loot/case": OWN,
	"hall/chair": OWN,
	"hall/stool": OWN,
	"hall/lamp": OWN,
	"hall/piano": OWN,
	"hall/stove": OWN,
	"hall/telephone": OWN,
	"hall/wastebasket": OWN,
	"hall/camera": OWN,
	"street/news box": OWN,
	"hall/camera flash": OWN,
	"hall/glove": OWN,
	"hall/safe open": OWN,
	"hall/safe door": OWN,
	"hall/cash bundle": OWN,
	"hall/photo frame": OWN,
	"hall/piano bench": OWN,
	"hall/saucer": OWN,
	"hall/switch": OWN,
	"yard/heavy bag": OWN,
	"yard/speed bag": OWN,
	"yard/speed board": OWN,
	"yard/bracket": OWN,
	"street/cat": OWN,
};
