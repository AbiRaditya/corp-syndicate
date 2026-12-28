/**
 * How a raid ends on paper. The server writes one RaidOutcome, once. Each
 * family then applies its own side of it, right away or whenever it next
 * comes online, and never twice.
 */

import { FamilyState, Jewel, Keepsake } from "shared/family/familyTypes";
import { fall, findRecruit, remember } from "shared/family/familyRules";
import { applyOutcome } from "shared/family/operations";
import { Fate, RaidSide } from "shared/raid/casualties";
import { Collection, Haul, Quote, valueOf } from "shared/raid/raidEconomy";
import { rememberDefense, rememberRaid } from "shared/raid/raidRules";
import { Rng } from "shared/rng";

const REPORTS_KEPT = 5;
/** How many different rivals a family has to lose nothing to for the Untouchable sign. */
export const UNTOUCHABLE_RIVALS = 5;

export interface Participant {
	/** The recruit's id in their own family. */
	readonly id: number;
	readonly name: string;
	readonly fate: Fate;
	/** Carried a teammate to safety. */
	readonly rescuer: boolean;
}

export interface LogLine {
	/** Seconds into the fight. */
	readonly at: number;
	readonly text: string;
}

export interface Recovery {
	readonly kind: "cash" | "crate" | "jewel";
	/** The recruit who did it. Missing when it was the Boss. */
	readonly hero?: string;
}

export interface RaidOutcome {
	readonly id: string;
	readonly at: number;
	readonly attackerId: number;
	readonly attackerName: string;
	readonly defenderId: number;
	readonly defenderName: string;
	/** Nobody was home when it was locked. */
	readonly offline: boolean;
	readonly revenge: boolean;
	readonly quote: Quote;
	readonly exposed: Haul;
	readonly taken: Haul;
	/** The piece that changed hands, if one did. */
	readonly jewel?: Jewel;
	readonly attackers: ReadonlyArray<Participant>;
	readonly guards: ReadonlyArray<Participant>;
	readonly attackStrength: number;
	readonly districtStrength: number;
	/** Only when nothing got out. */
	readonly collection?: Collection;
	readonly keepsake?: Keepsake;
	readonly recovered: number;
	readonly log: ReadonlyArray<LogLine>;
}

/** The same raid from one side, kept for the Boss to look back at. */
export interface RaidReport extends RaidOutcome {
	readonly role: RaidSide;
	readonly won: boolean;
	/** What the raid did to this family's cash, fee included. */
	readonly net: number;
	/** Until when they may hit back. */
	readonly revengeUntil?: number;
}

function gave(haul: Haul): boolean {
	return valueOf(haul) > 0;
}

function takeJewel(state: FamilyState, id: string): void {
	const index = state.jewelry.findIndex((each) => each.id === id);
	if (index !== -1) state.jewelry.remove(index);
	if (state.shown === id) state.shown = undefined;
}

/** Move this family's side of the goods. Never takes more than they have. */
function moveGoods(state: FamilyState, role: RaidSide, outcome: RaidOutcome): void {
	const { taken, jewel } = outcome;
	if (role === "attacker") {
		state.cash += taken.cash;
		state.crates += taken.crates;
		if (jewel !== undefined && taken.jewelry > 0) state.jewelry.push({ ...jewel, takenAt: outcome.at });
		return;
	}
	state.cash = math.max(0, state.cash - taken.cash);
	state.crates = math.max(0, state.crates - taken.crates);
	if (jewel !== undefined && taken.jewelry > 0) takeJewel(state, jewel.id);
}

function thank(state: FamilyState, outcome: RaidOutcome): void {
	const { collection, keepsake } = outcome;
	if (collection !== undefined) state.cash += collection.total;
	if (keepsake === undefined) return;
	state.album.push(keepsake);
	const hero = outcome.guards.find((each) => each.name === keepsake.hero);
	const recruit = hero !== undefined ? findRecruit(state, hero.id) : undefined;
	if (recruit !== undefined) remember(recruit, `${keepsake.sender} sent a thank-you for saving the block`);
}

export function isUntouchable(state: FamilyState): boolean {
	return state.stopped.size() >= UNTOUCHABLE_RIVALS;
}

/** The same rival counts once, however often they come back. */
function noteStopped(state: FamilyState, rivalId: number): void {
	if (!isUntouchable(state) && !state.stopped.includes(rivalId)) state.stopped.push(rivalId);
}

/** Returns undefined when this family has already settled this raid. */
export function settleRaid(state: FamilyState, role: RaidSide, outcome: RaidOutcome, rng: Rng): RaidReport | undefined {
	if (state.paid.includes(outcome.id)) return undefined;
	const won = role === "attacker" ? gave(outcome.taken) : !gave(outcome.taken);
	const people = role === "attacker" ? outcome.attackers : outcome.guards;
	moveGoods(state, role, outcome);
	if (role === "defender") thank(state, outcome);
	if (role === "defender" && won) noteStopped(state, outcome.attackerId);

	for (const each of people) if (each.fate === "fallen") fall(state, each.id, outcome.at);
	const rival = role === "attacker" ? outcome.defenderName : outcome.attackerName;
	applyOutcome(
		state,
		{
			id: outcome.id,
			title: role === "attacker" ? `the raid on ${rival}` : `the raid by ${rival}`,
			progress: "raid",
			lineup: { crew: people.map((each) => each.id), managers: [] },
			minutes: 0,
			pay: { cash: 0, crates: 0 },
			hurt: people
				.filter((each) => each.fate === "rescued" || each.fate === "hurt")
				.map((each) => ({ id: each.id, misses: each.fate === "rescued" ? 1 : 2 })),
			rescuers: people.filter((each) => each.rescuer).map((each) => each.id),
			now: outcome.at,
		},
		rng,
	);

	const kept = valueOf(outcome.exposed) - valueOf(outcome.taken);
	if (role === "attacker" ? won : kept > 0) state.reputation += 1;
	if (role === "attacker") rememberRaid(state.raid, outcome.defenderId, outcome.at);
	else rememberDefense(state.raid, outcome.attackerId, outcome.revenge, outcome.offline, outcome.at);
	const report: RaidReport = {
		...outcome,
		// What the neighbors give is between them and the family they give it to.
		collection: role === "defender" ? outcome.collection : undefined,
		keepsake: role === "defender" ? outcome.keepsake : undefined,
		role,
		won,
		net:
			role === "attacker"
				? outcome.taken.cash - outcome.quote.total
				: (outcome.collection?.total ?? 0) - outcome.taken.cash,
		revengeUntil: role === "defender" ? state.raid.revengeOn[tostring(outcome.attackerId)] : undefined,
	};
	state.reports.push(report);
	while (state.reports.size() > REPORTS_KEPT) state.reports.remove(0);
	state.unread += 1;
	return report;
}

/** Which neighbor writes, and about what. The first thing on the list that happened wins. */
export function keepsakeFor(recovered: ReadonlyArray<Recovery>, familyName: string, at: number): Keepsake {
	const first = (kind: Recovery["kind"]) => recovered.find((each) => each.kind === kind);
	const thanks = (hero: string | undefined) => hero ?? `Everyone at ${familyName}'s`;
	const crate = first("crate");
	if (crate !== undefined) {
		return {
			kind: "ignition key",
			sender: "Rosa, night mechanic at the garage",
			note: `That crate ${crate.hero ?? "you"} brought back had the last part I needed for Mrs. Vega's cab. She made her morning shift. We passed a hat around the block. The key's from me.`,
			at,
			hero: crate.hero,
		};
	}
	const jewel = first("jewel");
	if (jewel !== undefined) {
		return {
			kind: "pocket watch",
			sender: "The neighborhood jeweler",
			note: `${thanks(jewel.hero)} got that piece back in its case without a scratch. My father made watches on this street. This one belongs on your mantel.`,
			at,
			hero: jewel.hero,
		};
	}
	const cash = first("cash");
	if (cash !== undefined) {
		return {
			kind: "framed receipt",
			sender: "The shopkeepers on the block",
			note: `${thanks(cash.hero)} stopped that bag from leaving. It was half our wages in there too. We all signed the receipt.`,
			at,
			hero: cash.hero,
		};
	}
	return {
		kind: "block photograph",
		sender: "The apartments above the shops",
		note: "We watched them drive off with nothing. The kids slept through it. Here's the whole street, and everyone wrote something on the back.",
		at,
	};
}
