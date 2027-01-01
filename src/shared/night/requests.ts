/** What a Boss can ask for on a night. The server reads it with parseNight and trusts nothing else. */

import { RIVAL_IDS, RivalId } from "shared/night/rivals";
import { TRICK_IDS, TrickId } from "shared/night/tricks";

export type NightRequest =
	/** Out of the door, with up to two people. */
	| { readonly kind: "begin"; readonly rival: RivalId; readonly crew: ReadonlyArray<number> }
	/** To one of the two stops on offer, counted from 0. */
	| { readonly kind: "stop"; readonly offer: number }
	| { readonly kind: "trick"; readonly trick: TrickId }
	| { readonly kind: "raid" }
	| { readonly kind: "home" };

const MOST_CREW = 2;

function isCount(value: unknown, most: number): value is number {
	return typeIs(value, "number") && value === math.floor(value) && value >= 0 && value <= most;
}

function readCrew(value: unknown): ReadonlyArray<number> | undefined {
	if (!typeIs(value, "table")) return undefined;
	const crew = new Array<number>();
	for (const [, id] of pairs(value as Record<string, unknown>)) {
		if (crew.size() >= MOST_CREW || !isCount(id, math.huge) || crew.includes(id)) return undefined;
		crew.push(id);
	}
	return crew;
}

export function parseNight(value: unknown): NightRequest | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { kind, rival, crew, offer, trick } = value as Record<string, unknown>;
	if (kind === "raid" || kind === "home") return { kind };
	if (kind === "stop") return isCount(offer, 1) ? { kind, offer } : undefined;
	if (kind === "trick") {
		const known = TRICK_IDS.find((id) => id === trick);
		return known !== undefined ? { kind, trick: known } : undefined;
	}
	if (kind !== "begin") return undefined;
	const who = RIVAL_IDS.find((id) => id === rival);
	const along = readCrew(crew);
	return who !== undefined && along !== undefined ? { kind, rival: who, crew: along } : undefined;
}
