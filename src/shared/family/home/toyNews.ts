/** What the things at home tell every screen, and the little that a screen may ask back. Everything that stays is a part with a place, and needs no news. */

import { Clipping } from "shared/jobs/deeds";

export type BagId = "heavy" | "speed";

export type ToyNews =
	/** Somebody pressed a key. Whoever did it has heard it already. */
	| { readonly kind: "key"; readonly key: number; readonly by: string; readonly at: Vector3 }
	/** Only for whoever sits at it: the keys come up, or go away. */
	| { readonly kind: "piano"; readonly open: boolean }
	/** One of the family hits a bag. Whoever fights for real is seen doing it already. */
	| { readonly kind: "bag"; readonly bag: BagId; readonly from: Vector3; readonly hard: boolean }
	/** Three, two, one, for whoever is in the picture, and then the light. */
	| { readonly kind: "count"; readonly left: number; readonly at: Vector3 }
	| { readonly kind: "flash"; readonly at: Vector3 }
	/** Only for whoever bought it. */
	| { readonly kind: "ledger"; readonly cuttings: ReadonlyArray<Clipping> };

export type ToyAsk =
	| { readonly kind: "key"; readonly key: number }
	/** Played to the end of the tune. */
	| { readonly kind: "bravo" }
	| { readonly kind: "up" };

export const KEYS = 8;

/** Whatever a screen sends may be anything at all. */
export function readToyAsk(value: unknown): ToyAsk | undefined {
	if (!typeIs(value, "table")) return undefined;
	const { kind, key } = value as Record<string, unknown>;
	if (kind === "up" || kind === "bravo") return { kind };
	if (kind !== "key" || !typeIs(key, "number")) return undefined;
	return key >= 0 && key < KEYS && key === math.floor(key) ? { kind, key } : undefined;
}
