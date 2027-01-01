/** Families that are always there to be raided, each at home somewhere in Ironvale, and each with a soft spot. */

import { StopId } from "shared/night/stops";
import { TrickId } from "shared/night/tricks";
import { Landmark } from "shared/ui/city";

export type RivalId = "hale" | "nico";
export const RIVAL_IDS: ReadonlyArray<RivalId> = ["hale", "nico"];

/** Something to carry out. Where it lies is the place's business. */
export interface Prize {
	readonly id: string;
	readonly title: string;
	readonly kind: "cash" | "crate";
	readonly amount: number;
}

export interface RivalInfo {
	readonly title: string;
	readonly boss: string;
	readonly place: Landmark;
	/** Not a stop on the same night. */
	readonly stop: StopId;
	/** What they are known for, in their own voice or somebody else's. */
	readonly text: string;
	readonly guards: number;
	readonly prizes: ReadonlyArray<Prize>;
	/** Once it is loud, this many seconds until more of them arrive, and every time after that. */
	readonly helpAfter: number;
	/** What each trick does here. One that is missing is no use, and is never offered on the way. */
	readonly soft: Partial<Record<TrickId, string>>;
	/** Has to be beaten first. */
	readonly after?: RivalId;
}

export const RIVALS: Record<RivalId, RivalInfo> = {
	hale: {
		title: "Hale & Sons",
		boss: "Old Hale",
		place: "tow yard",
		stop: "tow yard",
		text: "Tows half the town and keeps what falls out of the trunks. No sons. One dog.",
		guards: 4,
		prizes: [
			{ id: "box", title: "The cash box", kind: "cash", amount: 400 },
			{ id: "drawer", title: "The fines", kind: "cash", amount: 250 },
			{ id: "trunk", title: "The shoe box", kind: "cash", amount: 350 },
			{ id: "parts", title: "Engine parts", kind: "crate", amount: 1 },
			{ id: "radios", title: "Car radios", kind: "crate", amount: 1 },
		],
		helpAfter: 60,
		soft: {
			key: "Opens the workshop from the alley",
			bribe: "Stretch goes to see his sister",
			cutters: "The office phone and the bell go quiet",
			plan: "Shows where Hale's men walk",
			"second car": "Waits behind the workshop",
			flares: "Lights up the far end of the yard",
			sausages: "Duchess is yours for the night",
			doctor: "Waits in the car with his bag open",
		},
	},
	nico: {
		title: "The Crown",
		boss: "Nico",
		place: "crown garage",
		stop: "double cross",
		text: "Sells the same secret twice and parks his money on the top deck, where he can see it.",
		guards: 5,
		prizes: [
			{ id: "till", title: "The booth's till", kind: "cash", amount: 300 },
			{ id: "case", title: "Nico's case", kind: "cash", amount: 650 },
			{ id: "trunk", title: "The bag from the trunk", kind: "cash", amount: 450 },
			{ id: "tyres", title: "New tires", kind: "crate", amount: 1 },
			{ id: "tools", title: "The good tools", kind: "crate", amount: 1 },
		],
		helpAfter: 80,
		soft: {
			key: "Opens the staff door to the back stairs",
			truck: "Takes the shutter off the car lift",
			bribe: "Ruby the valet goes dancing, and the back stairs are free",
			cutters: "The booth's phone goes dead",
			plan: "Shows where Nico's people stand",
			clothes: "A porter with a broom. Nobody looks twice",
			"second car": "Waits under the back stairs",
			flares: "Everybody runs to the railing",
			doctor: "Waits in the car with his bag open",
		},
		after: "hale",
	},
};

/** What is there to take, all of it. */
export function haulOf(rival: RivalId): { cash: number; crates: number } {
	const all = { cash: 0, crates: 0 };
	for (const { kind, amount } of RIVALS[rival].prizes) {
		if (kind === "cash") all.cash += amount;
		else all.crates += amount;
	}
	return all;
}
