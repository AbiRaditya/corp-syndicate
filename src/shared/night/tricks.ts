/** What can be found on the way to a raid. All of it is gone by morning, so it may be as good as it likes. */

import { StopId } from "shared/night/stops";

export type TrickId =
	| "key"
	| "truck"
	| "bribe"
	| "cutters"
	| "plan"
	| "clothes"
	| "second car"
	| "flares"
	| "sausages"
	| "doctor";
export const TRICK_IDS: ReadonlyArray<TrickId> = [
	"key",
	"truck",
	"bribe",
	"cutters",
	"plan",
	"clothes",
	"second car",
	"flares",
	"sausages",
	"doctor",
];

export interface TrickInfo {
	readonly title: string;
	/** What it does wherever it is used. A rival may say it in their own words. */
	readonly text: string;
	/** Where it turns up. */
	readonly from: ReadonlyArray<StopId>;
}

export const TRICKS: Record<TrickId, TrickInfo> = {
	key: { title: "Back door key", text: "Opens a way in that nobody watches", from: ["tow yard", "double cross"] },
	truck: { title: "Tow truck", text: "Pulls out whatever is in the way. Loudly", from: ["tow yard"] },
	bribe: { title: "A friend inside", text: "One guard takes the night off", from: ["double cross", "payroll"] },
	cutters: { title: "Wire cutters", text: "No bell, no phone. Help comes much later", from: ["payroll", "tow yard"] },
	plan: { title: "Patrol plan", text: "See where everybody walks", from: ["double cross", "payroll"] },
	clothes: { title: "Work clothes", text: "You belong there, from a distance", from: ["payroll"] },
	"second car": { title: "Second car", text: "One more place to load and leave", from: ["tow yard", "double cross"] },
	flares: { title: "Signal flares", text: "Everybody looks the other way, twice", from: ["payroll"] },
	sausages: { title: "Canteen sausages", text: "No dog in town says no", from: ["payroll", "double cross"] },
	doctor: {
		title: "Doctor in the car",
		text: "In the raid, he gets one of you back up",
		from: ["double cross", "tow yard"],
	},
};
/** The trunk is full after this many. */
export const MOST_TRICKS = 3;
