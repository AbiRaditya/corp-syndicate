/** The flat sign for every danger and every trick. Always beside its name, never instead of it. */

import { AnyIcon } from "client/ui/pictures";
import { DangerId } from "shared/night/stops";
import { TrickId } from "shared/night/tricks";

export const DANGER_SIGNS: Record<DangerId, AnyIcon> = {
	guards: "lookout",
	dog: "paw",
	rain: "rain",
	locked: "lock",
	crew: "raid",
	dark: "moon",
	foreman: "revolver",
};

export const TRICK_SIGNS: Record<TrickId, AnyIcon> = {
	key: "key",
	truck: "truck",
	bribe: "people",
	cutters: "cutters",
	plan: "map",
	clothes: "overalls",
	"second car": "car",
	flares: "star",
	sausages: "paw",
	doctor: "bandage",
};
