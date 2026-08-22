/**
 * Pure formatting/classification helpers for the economy HUD.
 *
 * Kept free of any Roblox API so specs (and the Lune runner) can require
 * them headlessly; the client-side consumer is HudController.
 */

import { techById, TechDef } from "./tech";

/** Affordability verdict for one tech row. */
export type TechState = "OWNED" | "AFFORDABLE" | "LOCKED" | "TOO EXPENSIVE";

export interface TechRowVerdict {
	readonly state: TechState;
	/** Full human label, e.g. `LOCKED (requires Automated Assembly)`. */
	readonly label: string;
	readonly clickable: boolean;
}

/** 0 → "0", 999 → "999", 1500 → "1.5k", 250000 → "250k", 1234567 → "1.2M". */
export function formatCredits(amount: number): string {
	if (amount < 0) return `-${formatCredits(-amount)}`;
	if (amount >= 1_000_000) return scaledWithUnit(amount / 1_000_000, "M");
	if (amount >= 1000) return scaledWithUnit(amount / 1000, "k");
	return tostring(math.floor(amount));
}

function scaledWithUnit(value: number, unit: string): string {
	const rounded = math.floor(value * 10 + 0.5) / 10;
	if (rounded % 1 === 0) return `${tostring(rounded)}${unit}`;
	return `${string.format("%.1f", rounded)}${unit}`;
}

/** Classify one tech entry against owned ids and current banked credits. */
export function classifyTech(def: TechDef, owned: ReadonlySet<string>, banked: number): TechRowVerdict {
	if (owned.has(def.id)) {
		return { state: "OWNED", label: "OWNED", clickable: false };
	}
	const missing = def.requires.filter((id) => !owned.has(id));
	if (missing.size() > 0) {
		const names = missing.map((id) => techById(id)?.name ?? id);
		return { state: "LOCKED", label: `LOCKED (requires ${names.join(", ")})`, clickable: false };
	}
	if (banked >= def.cost) {
		return { state: "AFFORDABLE", label: "AFFORDABLE", clickable: true };
	}
	return { state: "TOO EXPENSIVE", label: "TOO EXPENSIVE", clickable: false };
}

const REASON_TEXT: ReadonlyMap<string, string> = new Map<string, string>([
	["insufficient_credits", "Insufficient credits."],
	["locked_tech", "Tech locked — own the prerequisites first."],
	["requirements", "Prerequisite tech not owned yet."],
	["already_owned", "Already researched."],
	["unknown_tech", "Unknown technology."],
	["unknown_action", "Unknown economy action."],
	["rate", "Slow down — too many requests."],
]);

/** Server reason code → player-facing toast line. */
export function humanizeReason(reason: string | undefined): string {
	if (reason === undefined) return "Request failed.";
	return REASON_TEXT.get(reason) ?? `Request failed: ${reason}`;
}
