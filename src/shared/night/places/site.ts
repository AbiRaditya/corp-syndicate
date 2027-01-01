/** What a raid needs to know about the place where a rival lives. Each of them has a file of their own beside this one. */

import { TrickId } from "shared/night/tricks";
import { High, Place } from "shared/places/place";
import { AlarmPoint, DarkCorner, Gadget, GuardPlan, HidingPlace, WorkClothes } from "shared/watch/plan";
import { Spot } from "shared/world/districtLayout";

/** Where one of your cars waits. Everything goes into its trunk, people as well. */
export interface Berth {
	readonly at: Spot;
	/** The way its nose points. */
	readonly ahead: Spot;
	readonly trunk: Spot;
}

export interface RaidSite {
	readonly place: Place;
	readonly start: Spot;
	readonly facing: Spot;
	readonly car: Berth;
	/** Only with somebody who brings a second one. */
	readonly secondCar: Berth;
	/** Said on the way in: where to look for what. */
	readonly brief: string;
	/** Indoors, where no camera in the street sees anybody who sits in the car by then. */
	readonly unseen: Spot;
	/** What the far end of the place is, for whoever wants them to look there. */
	readonly farEnd: Spot;
	/** Where each prize lies, by its id in rivals.ts. Whatever has to be looked for is missing. */
	readonly lies: Readonly<Record<string, High>>;
	readonly guards: ReadonlyArray<GuardPlan>;
	/** Two who have the night off when somebody raids for the first time. */
	readonly notTheFirstTime: ReadonlyArray<string>;
	/** Who takes money to be somewhere else. */
	readonly bribed: string;
	readonly alarms: ReadonlyArray<AlarmPoint>;
	readonly dark: ReadonlyArray<DarkCorner>;
	readonly hiding: ReadonlyArray<HidingPlace>;
	readonly gadgets: ReadonlyArray<Gadget>;
	/** For whoever has found something to wear. */
	readonly clothes?: WorkClothes;
}

export function guardsOf(
	{ bribed, guards, notTheFirstTime }: RaidSite,
	tricks: ReadonlyArray<TrickId>,
	first: boolean,
): ReadonlyArray<GuardPlan> {
	const paid = tricks.includes("bribe") ? bribed : undefined;
	return guards.filter(({ name }) => name !== paid && !(first && notTheFirstTime.includes(name)));
}

/** Nobody can call anybody over a wire that is cut. */
export function alarmsOf({ alarms }: RaidSite, tricks: ReadonlyArray<TrickId>): ReadonlyArray<AlarmPoint> {
	return tricks.includes("cutters") ? [] : alarms;
}
